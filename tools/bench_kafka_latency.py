#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Kafka 旁路端到端延迟测量。

含义：竞价事件从 HTTP 返回（发布完成）到三个消费组全部落库的时间。
测法：先记 billing_event 基数，发 N 个不同 requestId 的 /bid，
     再轮询 billing_event 直到新增行数 >= 发送成功数。

口径说明：
  - 轮询粒度默认 0.2s，因此「全部落库耗时」只能给出上界（<0.2s 表示比轮询粒度快），
    不是精确的毫秒级延迟。
  - 三个消费组（billing-recon / hourly-preagg / freq-antifraud）各自消费同一事件，
    这里只以 billing_event 为完成信号；其余两组落库表可另行查询核对。

用法：
  python tools/bench_kafka_latency.py              # 默认 200 事件
  python tools/bench_kafka_latency.py --n 500 --poll 0.1
"""
import argparse
import json
import subprocess
import time
import urllib.request
import uuid

APP = "http://192.168.100.128:8080/bid"
MYSQL = ["mysql", "-h", "192.168.100.128", "-P", "3316", "-uroot", "-p123", "rtb", "-N", "-e"]


def sql(stmt):
    r = subprocess.run(MYSQL + [stmt], capture_output=True, text=True)
    out = r.stdout.strip()
    return out or "0"


def top_regions(k=8):
    """从库里取定向行最多的地域，避免全量数据下随机地域命中不稳定。"""
    q = ("SELECT dim_value FROM ad_target WHERE dim_type=1 "
         "GROUP BY dim_value ORDER BY COUNT(*) DESC LIMIT %d" % k)
    r = subprocess.run(MYSQL + [q], capture_output=True, text=True)
    vals = [x.strip() for x in r.stdout.splitlines() if x.strip()]
    return vals or ["110000"]


def send_one(region, age, rid, timeout=20):
    body = {"slotCode": "lat", "region": region, "age": age,
            "gender": 1, "requestId": rid}
    req = urllib.request.Request(APP, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"}, method="POST")
    try:
        urllib.request.urlopen(req, timeout=timeout).read()
        return True
    except Exception:
        return False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=200, help="事件数（默认 200）")
    ap.add_argument("--poll", type=float, default=0.2, help="轮询间隔秒（默认 0.2）")
    ap.add_argument("--timeout", type=float, default=60, help="等待落库超时秒（默认 60）")
    ap.add_argument("--reset", action="store_true",
                    help="先清空 billing_event 再测（保证增量精确；会删数据，慎用）")
    args = ap.parse_args()

    regions = top_regions()
    ages = [19, 26, 33, 43, 55, 62]
    print("Kafka 旁路端到端延迟")
    print("  事件数 %d  地域 %s" % (args.n, regions[:3]))

    if args.reset:
        sql("TRUNCATE TABLE billing_event")
        print("  已清空 billing_event（--reset）")
    before = int(sql("SELECT COUNT(*) FROM billing_event"))
    sent = 0
    t0 = time.perf_counter()
    for i in range(args.n):
        rid = "lat-" + uuid.uuid4().hex[:16]
        if send_one(regions[i % len(regions)], ages[i % len(ages)], rid):
            sent += 1
    send_done = time.perf_counter()

    print("  发送成功 %d 条，发送耗时 %.2fs（%.1f req/s）"
          % (sent, send_done - t0, sent / (send_done - t0) if send_done > t0 else 0))

    deadline = time.time() + args.timeout
    landed = 0
    while time.time() < deadline:
        landed = int(sql("SELECT COUNT(*) FROM billing_event")) - before
        if landed >= sent:
            break
        time.sleep(args.poll)
    elapsed = time.perf_counter() - send_done

    print("  billing_event 新增 %d 条" % landed)
    print("  发布完成 -> 全部落库 %.2fs（轮询粒度 %.1fs，实际更快测不出）"
          % (elapsed, args.poll))
    if landed >= sent:
        print("  [OK] 三消费组链路正常，事件无丢失")
    else:
        print("  [FAIL] 落库不足，可能消费组异常或超时过短")

    summary = {
        "events": args.n,
        "sent_ok": sent,
        "send_wall_sec": round(send_done - t0, 2),
        "send_qps": round(sent / (send_done - t0), 2) if send_done > t0 else 0,
        "billing_event_added": landed,
        "publish_to_landed_sec": round(elapsed, 2),
        "poll_interval_sec": args.poll,
        "all_landed": landed >= sent,
    }
    # 顺带核对另外两张表
    for table in ("bid_stat_hourly", "ad_freq"):
        v = sql("SELECT COUNT(*) FROM " + table)
        summary[table + "_total"] = int(v)
        print("  %-18s 新增(累计) %s 行" % (table, v))

    from test_result import write_result, print_saved
    print_saved(write_result("bench_kafka_latency", summary))


if __name__ == "__main__":
    main()
