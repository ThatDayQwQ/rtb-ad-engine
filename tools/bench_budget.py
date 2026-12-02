#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
预算预扣验证脚本（针对 VM 上运行的后端 + docker 中间件）

场景 A：并发请求接近预算上限 —— 验证不会超扣
场景 B：同一请求重复提交 —— 验证是否存在请求级幂等

依赖：仅标准库 + 本机可直连 VM 的 8080 / 3316 / 6380
"""
import json
import socket
import subprocess
import sys
import threading
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

APP = "http://192.168.100.128:8080"
MYSQL = ["mysql", "-h", "192.168.100.128", "-P", "3316", "-uroot", "-p123", "rtb", "-N", "-e"]
REDIS = ("192.168.100.128", 6380, "1234")

AD_ID = 990001
BUDGET_YUAN = 10.00
BID_YUAN = 1.00
DATE = time.strftime("%Y%m%d")
BUDGET_KEY = f"budget:{AD_ID}:{DATE}"
SPENT_KEY = f"spent:{AD_ID}:{DATE}"

PAYLOAD = json.dumps({
    "slotCode": "bench", "region": "999001", "age": 28, "gender": 1
}).encode()


# ---------------- Redis ----------------
def _enc(a):
    b = a.encode()
    return b"$%d\r\n%s\r\n" % (len(b), b)


def _read_reply(s):
    """读一条 RESP 回复（足够处理 简单字符串/错误/整数/批量字符串）"""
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
    return rest  # +OK / :1 / -ERR


def redis_exec(*args):
    """同一连接内完成 AUTH + 命令，避免 AUTH 与命令分离导致 NOAUTH"""
    s = socket.create_connection(REDIS[:2], 5)
    s.settimeout(5)
    s.sendall(b"*2\r\n" + _enc("AUTH") + _enc(REDIS[2]))
    _read_reply(s)
    s.sendall(b"*%d\r\n" % len(args) + b"".join(_enc(a) for a in args))
    r = _read_reply(s)
    s.close()
    return r


def redis_get(key):
    return redis_exec("GET", key)


def redis_del(*keys):
    return redis_exec("DEL", *keys)


# ---------------- MySQL ----------------
def sql(stmt):
    r = subprocess.run(MYSQL + [stmt], capture_output=True, text=True)
    if r.returncode != 0:
        print("SQL ERROR:", r.stderr[:200])
    return r.stdout.strip()


def reset_all():
    """复位广告状态、清 Redis 预算、清该广告的计费/明细记录"""
    redis_del(BUDGET_KEY, SPENT_KEY)
    sql(f"UPDATE ad SET status=1 WHERE id={AD_ID}")
    sql(f"DELETE FROM billing_event WHERE ad_id={AD_ID}")
    sql(f"DELETE FROM bid_stat_hourly WHERE ad_id={AD_ID}")
    sql(f"DELETE FROM bid_log WHERE ad_id={AD_ID}")
    print(f"  复位后 budget={redis_get(BUDGET_KEY)} spent={redis_get(SPENT_KEY)}")


# ---------------- HTTP ----------------
def one_bid(timeout=30):
    req = urllib.request.Request(APP + "/bid", data=PAYLOAD,
                                 headers={"Content-Type": "application/json"}, method="POST")
    t0 = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = json.loads(resp.read().decode())
        ms = (time.perf_counter() - t0) * 1000
        d = body.get("data") or {}
        w = d.get("winner") or {}
        return {
            "ok": True,
            "hasAd": d.get("hasAd"),
            "fallback": d.get("fallback"),
            "winner": w.get("adId"),
            "payPrice": d.get("payPrice"),
            "ms": ms,
        }
    except Exception as e:
        return {"ok": False, "err": type(e).__name__, "ms": (time.perf_counter() - t0) * 1000}


def run_concurrent(n):
    """用 Barrier 让 n 个线程尽量同时发出"""
    barrier = threading.Barrier(n)

    def task():
        barrier.wait()
        return one_bid()

    with ThreadPoolExecutor(max_workers=n) as pool:
        futs = [pool.submit(task) for _ in range(n)]
        return [f.result() for f in futs]


def summarize(results):
    ok = [r for r in results if r.get("ok")]
    win = [r for r in ok if r.get("winner") == AD_ID]
    fb = [r for r in ok if r.get("fallback")]
    other = [r for r in ok if not r.get("fallback") and r.get("winner") not in (AD_ID, None)]
    lat = sorted(r["ms"] for r in results)
    n = len(lat)

    def pct(q):
        return lat[min(n - 1, max(0, int(n * q / 100 + 0.999999) - 1))]

    return {
        "total": n,
        "http_ok": len(ok),
        "success_win": len(win),
        "fallback": len(fb),
        "other_winner": len(other),
        "fail": n - len(ok),
        "p50": pct(50), "p95": pct(95), "p99": pct(99),
        "max": lat[-1],
    }


def report(tag, stats, wait=4.0, budget_yuan=None):
    time.sleep(wait)  # 等 Kafka 消费 + ExhaustedBuffer 刷盘
    budget = redis_get(BUDGET_KEY)
    spent = redis_get(SPENT_KEY)
    be = sql(f"SELECT COUNT(*) FROM billing_event WHERE ad_id={AD_ID}")
    bl = sql(f"SELECT COUNT(*) FROM bid_log WHERE ad_id={AD_ID}")
    st = sql(f"SELECT status FROM ad WHERE id={AD_ID}")

    print(f"\n{'='*66}")
    print(f"【{tag}】")
    print(f"{'-'*66}")
    print(f"请求总数            : {stats['total']}")
    print(f"HTTP 正常           : {stats['http_ok']}   失败 {stats['fail']}")
    print(f"命中测试广告(成功扣款): {stats['success_win']}")
    print(f"走兜底              : {stats['fallback']}")
    print(f"命中其他广告        : {stats['other_winner']}")
    print(f"延迟 ms             : P50={stats['p50']:.1f}  P95={stats['p95']:.1f}  "
          f"P99={stats['p99']:.1f}  max={stats['max']:.1f}")
    print(f"{'-'*66}")
    print(f"Redis budget        : {budget} 分")
    print(f"Redis spent         : {spent} 分")
    print(f"billing_event 行数  : {be}")
    print(f"bid_log 行数        : {bl}")
    print(f"ad.status           : {st}")
    print(f"{'-'*66}")

    # 判定
    spent_i = int(spent) if spent else 0
    be_i = int(be) if be else 0
    budget_i = int(budget) if budget else 0
    limit = budget_yuan if budget_yuan is not None else BUDGET_YUAN
    print(f"预算消耗            : {spent_i/100:.2f} 元 / {limit:.2f} 元")
    print(f"是否超扣            : {'[FAIL] 超扣' if spent_i > limit*100 else '[OK] 未超扣'}")
    print(f"是否负余额          : {'[FAIL] 负数' if budget_i < 0 else '[OK] 非负'}")
    print(f"余额与流水一致性    : spent={spent_i}分  billing_event={be_i}行  "
          f"{'[OK] 一致' if spent_i == be_i * int(BID_YUAN*100) else '[?] 不一致'}")
    print(f"{'='*66}")
    return {"spent": spent_i, "billing": be_i, "budget": budget_i, "status": st}


def main():
    which = sys.argv[1] if len(sys.argv) > 1 else "A"
    from test_result import write_result, print_saved
    result = None

    if which == "A":
        print(">>> 场景 A：200 并发抢 10 元预算（单价 1 元）")
        reset_all()
        time.sleep(1)
        t0 = time.perf_counter()
        res = run_concurrent(200)
        wall = time.perf_counter() - t0
        st = summarize(res)
        print(f"总墙钟 {wall:.2f}s  吞吐≈{200/wall:.1f} req/s")
        result = report("A · 并发 200 抢 10 元预算", st)
        result.update({"wall_sec": round(wall, 2), "qps": round(200 / wall, 1), "scenario": "A"})

    elif which == "B1":
        print(">>> 场景 B1：同一报文串行重复提交 10 次")
        reset_all()
        time.sleep(1)
        res = [one_bid() for _ in range(10)]
        st = summarize(res)
        result = report("B1 · 串行重复提交 10 次", st)
        result["scenario"] = "B1"

    elif which == "B2":
        print(">>> 场景 B2：同一报文 10 并发同时提交")
        reset_all()
        time.sleep(1)
        res = run_concurrent(10)
        st = summarize(res)
        result = report("B2 · 10 并发重复提交同一报文", st)
        result["scenario"] = "B2"

    elif which == "C":
        print(">>> 场景 C：50 并发，预算 100 元（额度充足，只验证并发正确性）")
        sql(f"UPDATE ad SET daily_budget=100.00 WHERE id={AD_ID}")
        reset_all()
        time.sleep(1)
        res = run_concurrent(50)
        st = summarize(res)
        result = report("C · 50 并发 / 100 元预算", st, budget_yuan=100.0)
        result["scenario"] = "C"
        sql(f"UPDATE ad SET daily_budget={BUDGET_YUAN} WHERE id={AD_ID}")

    if result:
        print_saved(write_result("bench_budget_" + which, result))


if __name__ == "__main__":
    main()
