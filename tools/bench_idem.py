#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
幂等改造验证 + QPS 压测（针对 VM 上的后端）

场景：
  I1  串行重复 10 次（同 requestId）        → 期望 1 次扣款 + 9 次回放
  I2  10 并发重复（同 requestId）           → 期望 1 次扣款
  I3  同 requestId + 不同报文               → 期望 409
  I4  不带 requestId 重复 10 次（兼容性）   → 期望 10 次扣款（旧行为不变）
  Q   不同 requestId，多并发档位测 QPS/延迟
"""
import json
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
import uuid
from concurrent.futures import ThreadPoolExecutor

APP = "http://192.168.100.128:8080"
MYSQL = ["mysql", "-h", "192.168.100.128", "-P", "3316", "-uroot", "-p123", "rtb", "-N", "-e"]
REDIS = ("192.168.100.128", 6380, "1234")

AD_ID = 990001
BUDGET_YUAN = 10.00
DATE = time.strftime("%Y%m%d")
BUDGET_KEY = f"budget:{AD_ID}:{DATE}"
SPENT_KEY = f"spent:{AD_ID}:{DATE}"

BASE = {"slotCode": "bench", "region": "999001", "age": 28, "gender": 1}


# ---------- Redis ----------
def _enc(a):
    b = a.encode()
    return b"$%d\r\n%s\r\n" % (len(b), b)


def _read(s):
    buf = b""
    while b"\r\n" not in buf:
        buf += s.recv(1)
    line = buf.decode(errors="replace").strip()
    t, rest = line[0], line[1:]
    if t == "$":
        n = int(rest)
        if n < 0:
            return None
        data = b""
        while len(data) < n + 2:
            data += s.recv(n + 2 - len(data))
        return data[:n].decode(errors="replace")
    return rest


def redis_exec(*args):
    s = socket.create_connection(REDIS[:2], 5)
    s.settimeout(5)
    s.sendall(b"*2\r\n" + _enc("AUTH") + _enc(REDIS[2]))
    _read(s)
    s.sendall(b"*%d\r\n" % len(args) + b"".join(_enc(a) for a in args))
    r = _read(s)
    s.close()
    return r


def sql(stmt):
    r = subprocess.run(MYSQL + [stmt], capture_output=True, text=True)
    return r.stdout.strip()


def reset():
    redis_exec("DEL", BUDGET_KEY, SPENT_KEY)
    sql(f"UPDATE ad SET status=1 WHERE id={AD_ID}")
    sql(f"DELETE FROM billing_event WHERE ad_id={AD_ID}")
    sql(f"DELETE FROM bid_log WHERE ad_id={AD_ID}")
    sql(f"DELETE FROM bid_stat_hourly WHERE ad_id={AD_ID}")


def state():
    time.sleep(3)
    return {
        "spent": redis_exec("GET", SPENT_KEY),
        "budget": redis_exec("GET", BUDGET_KEY),
        "billing": sql(f"SELECT COUNT(*) FROM billing_event WHERE ad_id={AD_ID}"),
        "bidlog": sql(f"SELECT COUNT(*) FROM bid_log WHERE ad_id={AD_ID}"),
    }


# ---------- HTTP ----------
def one_bid(request_id=None, extra=None, timeout=30):
    body = dict(BASE)
    if extra:
        body.update(extra)
    if request_id:
        body["requestId"] = request_id
    data = json.dumps(body).encode()
    req = urllib.request.Request(APP + "/bid", data=data,
                                 headers={"Content-Type": "application/json"}, method="POST")
    t0 = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            payload = json.loads(resp.read().decode())
            replay = resp.headers.get("X-Idempotent-Replay") == "true"
            code = resp.status
        ms = (time.perf_counter() - t0) * 1000
        d = payload.get("data") or {}
        return {"http": code, "ok": True, "winner": (d.get("winner") or {}).get("adId"),
                "fallback": d.get("fallback"), "replay": replay,
                "rid": d.get("requestId"), "ms": ms}
    except urllib.error.HTTPError as e:
        ms = (time.perf_counter() - t0) * 1000
        try:
            b = json.loads(e.read().decode())
            msg = b.get("msg")
        except Exception:
            msg = ""
        return {"http": e.code, "ok": False, "msg": msg, "ms": ms}
    except Exception as e:
        return {"http": 0, "ok": False, "msg": type(e).__name__, "ms": (time.perf_counter() - t0) * 1000}


def concurrent(n, fn):
    barrier = threading.Barrier(n)

    def task(i):
        barrier.wait()
        return fn(i)

    with ThreadPoolExecutor(max_workers=n) as p:
        return list(p.map(task, range(n)))


def brief(res):
    return {
        "total": len(res),
        "http200": sum(1 for r in res if r.get("http") == 200),
        "http409": sum(1 for r in res if r.get("http") == 409),
        "charged": sum(1 for r in res if r.get("winner") == AD_ID and not r.get("replay")),
        "replay": sum(1 for r in res if r.get("replay")),
        "fallback": sum(1 for r in res if r.get("fallback")),
    }


def show(tag, res, st):
    b = brief(res)
    spent = int(st["spent"]) if st["spent"] else 0
    billing = int(st["billing"]) if st["billing"] else 0
    print(f"\n{'='*64}")
    print(f"【{tag}】")
    print(f"  请求 {b['total']}  HTTP200={b['http200']}  HTTP409={b['http409']}")
    print(f"  首次命中 {b['charged']} 次   幂等回放 {b['replay']} 次   兜底 {b['fallback']} 次")
    print(f"  真实扣款 {spent // 100} 次（spent/100，单价 1 元）")
    print(f"  Redis spent = {spent} 分   billing_event = {billing} 条")
    print(f"  一致性: {'[OK] spent == billing×100' if spent == billing * 100 else '[FAIL] 不一致'}")
    print(f"{'='*64}")
    return {"charged": b["charged"], "replay": b["replay"], "409": b["http409"],
            "spent": spent, "billing": billing}


def scenario_i1():
    print(">>> I1 串行重复 10 次，同 requestId")
    reset(); time.sleep(1)
    rid = "idem-" + uuid.uuid4().hex[:16]
    res = [one_bid(rid) for _ in range(10)]
    return show("I1 串行重复 10 次（同 requestId）", res, state())


def scenario_i2():
    print(">>> I2 10 并发重复，同 requestId")
    reset(); time.sleep(1)
    rid = "idem-" + uuid.uuid4().hex[:16]
    res = concurrent(10, lambda i: one_bid(rid))
    return show("I2 10 并发重复（同 requestId）", res, state())


def scenario_i3():
    print(">>> I3 同 requestId + 不同报文")
    reset(); time.sleep(1)
    rid = "idem-" + uuid.uuid4().hex[:16]
    r1 = one_bid(rid, {"region": "999001"})
    r2 = one_bid(rid, {"region": "999002"})   # 不同报文，同 key
    st = state()
    print(f"\n  第1次: http={r1.get('http')} winner={r1.get('winner')}")
    print(f"  第2次: http={r2.get('http')} msg={r2.get('msg')}")
    print(f"  期望第2次 409 → {'[OK]' if r2.get('http') == 409 else '[FAIL]'}")
    return {"first": r1.get("http"), "second": r2.get("http"), "msg": r2.get("msg")}


def scenario_i4():
    print(">>> I4 不带 requestId，重复 10 次（向后兼容）")
    reset(); time.sleep(1)
    res = [one_bid(None) for _ in range(10)]
    return show("I4 不带 requestId × 10（旧行为）", res, state())


def scenario_q():
    print(">>> Q QPS 压测（每次不同 requestId，模拟正常流量）")
    # 预算调大，避免测到一半预算耗尽转兜底（那样测的是兜底路径不是计费路径）
    sql(f"UPDATE ad SET daily_budget=1000000.00 WHERE id={AD_ID}")
    levels = [1, 8, 32]
    total = 200
    rows = []
    for c in levels:
        reset(); time.sleep(0.5)
        keys = ["q-" + uuid.uuid4().hex[:20] for _ in range(total)]
        t0 = time.perf_counter()
        res = concurrent_batch(c, total, lambda i: one_bid(keys[i]))
        wall = time.perf_counter() - t0
        lat = sorted(r["ms"] for r in res)

        def pct(q):
            return lat[min(len(lat) - 1, max(0, int(len(lat) * q / 100 + 0.999999) - 1))]

        b = brief(res)
        rows.append((c, total / wall, pct(50), pct(95), pct(99), b["http200"], b["http409"]))
        print(f"  concurrency={c:<3} QPS={total/wall:7.1f}  P50={pct(50):7.1f}ms  "
              f"P95={pct(95):7.1f}ms  P99={pct(99):7.1f}ms  HTTP200={b['http200']} 409={b['http409']}")
    sql(f"UPDATE ad SET daily_budget={BUDGET_YUAN} WHERE id={AD_ID}")
    return rows


def concurrent_batch(workers, n, fn):
    with ThreadPoolExecutor(max_workers=workers) as p:
        return list(p.map(fn, range(n)))


if __name__ == "__main__":
    from test_result import write_result, print_saved
    which = sys.argv[1] if len(sys.argv) > 1 else "all"
    results = {}
    if which in ("I1", "all"):
        results["I1"] = scenario_i1()
    if which in ("I2", "all"):
        results["I2"] = scenario_i2()
    if which in ("I3", "all"):
        results["I3"] = scenario_i3()
    if which in ("I4", "all"):
        results["I4"] = scenario_i4()
    if which in ("Q", "all"):
        rows = scenario_q()
        q_summary = []
        for c, qps, p50, p95, p99, ok, cf in rows:
            q_summary.append({"concurrency": c, "qps": round(qps, 1),
                              "p50_ms": round(p50, 1), "p95_ms": round(p95, 1),
                              "p99_ms": round(p99, 1), "http200": ok, "http409": cf})
        results["Q"] = q_summary

    if results:
        print_saved(write_result("bench_idem_" + which, results))
