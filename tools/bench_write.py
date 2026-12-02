#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
竞价明细批量落库吞吐基准。

对比两种写法的吞吐：
  1) 逐条 INSERT —— 每条竞价明细一条 SQL
  2) 批量 INSERT —— 每 batch 条拼成一条多行 SQL

对应代码里的 BidDetailBuffer：本地有界队列攒批（500 条 或 200ms 触发），
底层用 rewriteBatchedStatements=true 把 batchUpdate 改写成多行 INSERT。

注意：这是 MySQL 客户端级测试，不是 JVM 内 batchUpdate 实测（机制等价）。

用法：
  python tools/bench_write.py                # 默认 5000 行 / 500 每批
  python tools/bench_write.py --n 10000 --batch 1000
"""
import argparse
import os
import subprocess
import tempfile
import time

MYSQL = ["mysql", "-h", "192.168.100.128", "-P", "3316", "-uroot", "-p123", "rtb"]
TABLE = "bench_write"

COLS = ("(request_id,ad_id,advertiser_id,slot_code,region,age,gender,interests,"
        "candidate_cnt,match_cnt,has_ad,win_bid,pay_price,cost_ms,"
        "candidate_cost,filter_cost,sort_cost,bill_cost,bid_at)")


def row(i):
    """构造一条与 bid_log 列结构匹配的值。"""
    return ("('r%08d',%d,%d,'slot','110000',28,1,'',5,5,1,1.0,0.91,10,5,1,1,3,NOW(3))"
            % (i, i % 200 + 1, i % 50 + 1))


def sql(stmt, stdin=None):
    if stdin is None:
        return subprocess.run(MYSQL + ["-N", "-e", stmt], capture_output=True, text=True)
    with open(stdin, "rb") as f:
        return subprocess.run(MYSQL, stdin=f, capture_output=True, text=True)


def build_files(n, batch, tmpdir):
    single = os.path.join(tmpdir, "single.sql")
    batchf = os.path.join(tmpdir, "batch.sql")

    with open(single, "w", encoding="utf-8") as f:
        f.write("TRUNCATE %s;\n" % TABLE)
        for i in range(n):
            f.write("INSERT INTO %s %s VALUES %s;\n" % (TABLE, COLS, row(i)))

    with open(batchf, "w", encoding="utf-8") as f:
        f.write("TRUNCATE %s;\n" % TABLE)
        for start in range(0, n, batch):
            vals = ",".join(row(i) for i in range(start, min(start + batch, n)))
            f.write("INSERT INTO %s %s VALUES %s;\n" % (TABLE, COLS, vals))

    return single, batchf


def measure(path, label, n):
    t0 = time.perf_counter()
    r = sql(None, stdin=path)
    dt = time.perf_counter() - t0
    if r.returncode != 0:
        print("  [FAIL] %s: %s" % (label, r.stderr[:200]))
        return None
    rate = n / dt
    print("  %-28s %6.2fs  ->  %9s 行/秒" % (label, dt, format(int(rate), ",")))
    return rate


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=5000, help="总行数（默认 5000）")
    ap.add_argument("--batch", type=int, default=500, help="每批行数（默认 500）")
    args = ap.parse_args()

    print("竞价明细批量落库吞吐基准")
    print("  行数 %d  批量 %d" % (args.n, args.batch))

    # 建表（幂等）
    r = sql("CREATE TABLE IF NOT EXISTS %s LIKE bid_log;" % TABLE)
    if r.returncode != 0:
        print("[FAIL] 建表失败:", r.stderr[:200])
        return

    with tempfile.TemporaryDirectory() as tmpdir:
        single, batchf = build_files(args.n, args.batch, tmpdir)
        r1 = measure(single, "单条 INSERT（每行一条语句）", args.n)
        r2 = measure(batchf, "批量 INSERT（%d 行/语句）" % args.batch, args.n)

    # 清理测试表
    sql("DROP TABLE IF EXISTS %s;" % TABLE)

    summary = {"rows": args.n, "batch_size": args.batch}
    if r1 and r2 and r1 > 0:
        summary.update({
            "single_insert_rows_per_sec": int(r1),
            "batch_insert_rows_per_sec": int(r2),
            "speedup": round(r2 / r1, 1),
        })
        print("\n  吞吐提升: %.1f 倍" % (r2 / r1))
        print("  说明: MySQL 客户端级测试，JVM 侧 batchUpdate 由")
        print("        rewriteBatchedStatements=true 改写成多行 INSERT，机制等价。")

    from test_result import write_result, print_saved
    print_saved(write_result("bench_write", summary))


if __name__ == "__main__":
    main()
