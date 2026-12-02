# 测试结果目录

本目录存放 `tools/bench_*.py` 脚本的运行结果，格式参照 `GameBug-Triage/Knowledge/Test_result`：
每个文件 = 一次运行的 `meta + summary + details` JSON，文件名带时间戳。

> 与 `docs/` 不同，本目录**随仓库提交**，面试时可直接出示原始结果。

## 文件清单

| 文件 | 脚本 | 指标 |
|---|---|---|
| `bench_price_*.json` | `bench_price.py --from-db` | 二价降幅（从 bid_log 聚合，7.55%，n=748） |
| `bench_write_*.json` | `bench_write.py` | 批量落库吞吐（552 → 13,742 行/秒，24.9 倍） |
| `bench_budget_A_*.json` | `bench_budget.py A` | 200 并发预算（精确 10 次扣款，spent=1000 分） |
| `bench_idem_all_*.json` | `bench_idem.py all` | 幂等 I1~I4 + 三档 QPS |
| `bench_kafka_latency_*.json` | `bench_kafka_latency.py` | 事件发布→落库延迟（0.08s，轮询粒度 0.2s） |
| `bench_empty_*.json` | `bench_empty.py` | 空广告率（配合兜底开关切服务） |

## 复现命令

```bash
# 前置：VM 上后端已启动，本机可连 192.168.100.128:8080 / 3316 / 6380
python tools/bench_price.py --from-db        # 从 bid_log 聚合，最可靠
python tools/bench_write.py
python tools/bench_budget.py A
python tools/bench_idem.py all
python tools/bench_kafka_latency.py --n 50 --reset
BENCH_TAG=S2_no_candidate_fb_on python tools/bench_empty.py 100 999999
```

## 口径说明

- **二价降幅**：走 `--from-db` 而不是 HTTP，因为在 643 万数据下 HTTP 请求会触发
  `MAX_EXECUTION_TIME(800)` 超时闸门、大量转兜底，样本失真。
- **空广告率**：`bench_empty.py` 只负责发请求统计；兜底开关通过切 systemd 服务
  （`rtb` / `rtb-fboff` / `rtb-fboff-rd` / `rtb-fbon-rd`）实现，脚本本身不切服务。
- **Kafka 延迟**：轮询粒度 0.2s，给出的是上界，实际更快测不出；`--reset` 会清空
  `billing_event` 保证增量精确（测试库专用，慎用）。
- **测试环境**：VMware Ubuntu 25.10，4 vCPU / 3.3 GB，JDK 17 `-Xmx384m`，
  MySQL 9.7.0 / Redis 7.4.7 / Kafka 3.7.0，同机还跑着 Milvus / ES 等服务，**非独占环境**。
