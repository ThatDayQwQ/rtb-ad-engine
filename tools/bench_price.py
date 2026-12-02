#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""二价拍卖降幅测量：真实 seed 候选集下，winner.bid vs payPrice 的差额。"""
import json
import random
import statistics
import time
import urllib.request

APP = "http://192.168.100.128:8080/bid"
import subprocess
def region_age_pairs(k=10):
    """从库里取真实存在的 (地域, 年龄段, 性别) 三元组，保证有候选。"""
    q = ("SELECT r.dim_value, a.dim_value, g.dim_value "
         "FROM ad_target r "
         "JOIN ad_target a ON a.ad_id=r.ad_id AND a.dim_type=2 "
         "JOIN ad_target g ON g.ad_id=r.ad_id AND g.dim_type=3 "
         "WHERE r.dim_type=1 AND g.dim_value IN ('male','female') "
         "GROUP BY r.dim_value,a.dim_value,g.dim_value "
         "ORDER BY COUNT(*) DESC LIMIT %d" % k)
    r = subprocess.run(["mysql","-h","192.168.100.128","-P","3316","-uroot","-p123","rtb","-N","-e",q],
                       capture_output=True, text=True)
    out = []
    age_mid = {"18-24": 21, "25-30": 27, "31-35": 33, "36-40": 38,
               "41-45": 43, "46-50": 48, "51+": 55}
    for line in r.stdout.splitlines():
        parts = line.strip().split("\t")
        if len(parts) == 3:
            out.append((parts[0], age_mid.get(parts[1], 28), 1 if parts[2] == "male" else 2))
    return out

def historical_pairs(k=200):
    """从 bid_log 取真实成功过的 (region, age, gender)，按候选数降序（优先高频快查询）。"""
    q = ("SELECT region, age, gender FROM bid_log "
         "WHERE has_ad=1 AND pay_price IS NOT NULL AND candidate_cnt > 1 "
         "ORDER BY candidate_cnt DESC LIMIT %d" % k)
    r = subprocess.run(["mysql","-h","192.168.100.128","-P","3316","-uroot","-p123","rtb","-N","-e",q],
                       capture_output=True, text=True)
    out = []
    for line in r.stdout.splitlines():
        p = line.strip().split("\t")
        if len(p) == 3:
            try:
                out.append((p[0], int(p[1]), int(p[2])))
            except ValueError:
                pass
    return out

import sys
FROM_DB = "--from-db" in sys.argv

if FROM_DB:
    # 最可靠的数据源：直接从 bid_log 聚合真实落库的竞价值。
    # HTTP 路径在 643 万数据下会触发 MAX_EXECUTION_TIME(800) 超时，
    # 大量请求走兜底，导致样本失真。
    q = ("SELECT win_bid, pay_price FROM bid_log "
         "WHERE has_ad=1 AND pay_price IS NOT NULL AND win_bid>0 AND win_bid>=pay_price")
    r = subprocess.run(["mysql","-h","192.168.100.128","-P","3316","-uroot","-p123","rtb","-N","-e",q],
                       capture_output=True, text=True)
    rows = []
    for line in r.stdout.splitlines():
        p = line.strip().split("\t")
        if len(p) == 2:
            try:
                bid, pay = float(p[0]), float(p[1])
                rows.append({"bid": bid, "pay": pay, "cnt": 0,
                             "disc": (bid - pay) / bid * 100})
            except ValueError:
                pass
    fail = 0
    print("数据源: bid_log 真实落库记录（绕过 HTTP 超时闸门）")
else:
    PAIRS = historical_pairs()
    print("历史成功组合数:", len(PAIRS), PAIRS[:3])
    AGE_FALLBACK = [21, 27, 33, 38, 43, 48, 55]
    N = 400
    rows = []
    fail = 0
    for i in range(N):
        if PAIRS:
            region, age, gender = random.choice(PAIRS)
        else:
            region, age, gender = "110000", random.choice(AGE_FALLBACK), 1
        body = {
            "slotCode": f"pc-{i % 5}",
            "region": region,
            "age": age,
            "gender": gender,
        }
        req = urllib.request.Request(APP, data=json.dumps(body).encode(),
                                     headers={"Content-Type": "application/json"}, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                d = json.loads(r.read().decode())["data"]
        except Exception:
            fail += 1
            continue
        if d.get("fallback") or not d.get("hasAd"):
            continue
        w = d.get("winner") or {}
        bid = float(w.get("bid") or 0)
        pay = float(d.get("payPrice") or 0)
        if bid <= 0:
            continue
        rows.append({"bid": bid, "pay": pay, "cnt": d.get("candidateCnt"),
                     "disc": (bid - pay) / bid * 100})

disc = sorted(x["disc"] for x in rows)
print(f"样本 {len(rows)}（失败 {fail}）")
summary = {"samples": len(rows), "failed": fail}
if rows:
    cnts = sorted(x["cnt"] for x in rows)
    summary.update({
        "avg_winner_bid_yuan": round(statistics.fmean(x["bid"] for x in rows), 4),
        "avg_pay_price_yuan": round(statistics.fmean(x["pay"] for x in rows), 4),
        "avg_discount_pct": round(statistics.fmean(disc), 2),
        "median_discount_pct": round(statistics.median(disc), 2),
        "p25_discount_pct": round(disc[len(disc) // 4], 2),
        "p75_discount_pct": round(disc[len(disc) * 3 // 4], 2),
        "discount_rate_pct": round(sum(1 for x in rows if x["disc"] > 0.01) / len(rows) * 100, 1),
        "candidate_p50": cnts[len(cnts) // 2],
        "candidate_p90": cnts[int(len(cnts) * 0.9)],
    })
    print(f"平均 winner 出价 : {summary['avg_winner_bid_yuan']:.4f} 元")
    print(f"平均成交价       : {summary['avg_pay_price_yuan']:.4f} 元")
    print(f"平均降幅         : {summary['avg_discount_pct']:.2f}%")
    print(f"中位降幅         : {summary['median_discount_pct']:.2f}%")
    print(f"降幅 P25/P75     : {summary['p25_discount_pct']:.2f}% / {summary['p75_discount_pct']:.2f}%")
    print(f"是否降价样本占比 : {summary['discount_rate_pct']:.1f}%")
    print(f"候选集 P50/P90   : {summary['candidate_p50']} / {summary['candidate_p90']}")

from test_result import write_result, print_saved
print_saved(write_result("bench_price", summary, rows[:20]))
