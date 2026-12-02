#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""测试脚本公共工具：统一把指标写成 Test_result 风格的 JSON。

每个结果文件包含：
  - meta    : 测试名、时间、环境、目标
  - summary : 扁平的关键指标（ QPS / P50 / 扣款次数 ... ）
  - details : 明细样本（可选）

文件名格式：{script}_{YYYYMMDD_HHMMSS}.json
"""
import json
import os
import time
from datetime import datetime

RESULT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "result")


def write_result(script, summary, details=None, meta=None):
    """写一份结果 JSON，返回文件路径。"""
    os.makedirs(RESULT_DIR, exist_ok=True)
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    path = os.path.join(RESULT_DIR, "%s_%s.json" % (script, ts))

    payload = {
        "meta": {
            "script": script,
            "recorded_at": datetime.now().isoformat(timespec="seconds"),
            "target": "http://192.168.100.128:8080",
            "dataset": "ad=500000 / ad_target=6435539",
            "environment": "VMware Ubuntu 25.10, 4 vCPU / 3.3GB RAM, JDK17 -Xmx384m, "
                           "MySQL 9.7.0 / Redis 7.4.7 / Kafka 3.7.0",
        },
        "summary": summary,
        "details": details or [],
    }
    if meta:
        payload["meta"].update(meta)

    with open(path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
    return path


def print_saved(path):
    print("\n[result] 已保存: %s" % os.path.relpath(path))
