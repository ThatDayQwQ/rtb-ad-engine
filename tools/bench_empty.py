#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""空广告率测量：给定 region 与请求数，统计 hasAd=false 的比例。"""
import json
import sys
import urllib.request

APP = "http://192.168.100.128:8080/bid"
N = int(sys.argv[1]) if len(sys.argv) > 1 else 200
REGION = sys.argv[2] if len(sys.argv) > 2 else "999999"

empty = fb = ok = err = 0
for i in range(N):
    body = {"slotCode": f"empty-{i%5}", "region": REGION, "age": 28, "gender": 1}
    req = urllib.request.Request(APP, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            d = json.loads(r.read().decode())["data"]
        if not d.get("hasAd"):
            empty += 1
        elif d.get("fallback"):
            fb += 1
        else:
            ok += 1
    except Exception:
        err += 1

summary = {"region": REGION, "total": N,
           "empty": empty, "empty_pct": round(empty / N * 100, 2),
           "fallback": fb, "fallback_pct": round(fb / N * 100, 2),
           "normal": ok, "errors": err}
print(f"region={REGION}  请求={N}")
print(f"  hasAd=false(空广告): {empty}  ({summary['empty_pct']:.2f}%)")
print(f"  兜底广告           : {fb}  ({summary['fallback_pct']:.2f}%)")
print(f"  正常竞价           : {ok}  ({ok/N*100:.2f}%)")
print(f"  异常               : {err}")

# 从环境变量取场景标签（ASCII，避免中文文件名跨平台问题）
import os, re
tag = os.environ.get("BENCH_TAG", "unspecified")
tag_ascii = re.sub(r"[^A-Za-z0-9_-]+", "_", tag).strip("_") or "unspecified"
summary["scenario_tag"] = tag
from test_result import write_result, print_saved
print_saved(write_result("bench_empty_" + tag_ascii, summary))
