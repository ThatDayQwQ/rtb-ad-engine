# RTB 实时竞价广告投放引擎

> 一个面向面试作品集的**全栈**实时竞价（RTB）广告投放平台：后端在严格的毫秒级内完成「候选检索 → 预算扣减 → 二价计费 → 明细落库」，并把计费事件通过 Kafka 旁路投递给统计 / 对账 / 反作弊消费组；前端是一套商业化的广告主投放后台，含独立的演示工具区。
>


---

## 一、技术栈

| 分类 | 选型 |
|---|---|
| 语言 / 框架 | Java 17 · Spring Boot 3.2.5 |
| 投放后台 | Vue 3.5 · TypeScript 5.6 · Vite 5.4 · Element Plus 2.14 · Pinia · ECharts 5.6 |
| 数据库 | MySQL 8.0（8 张表） |
| 缓存 | Redis 7（预算余额 + Lua 原子扣减 / 登录会话 / 大盘空值缓存） |
| 消息 | Kafka 3 单节点 KRaft（`acks=all` + 幂等生产者） |
| 构建 | Maven（后端） / pnpm 12（前端） |
| 部署 | Docker Compose（后端 + 前端 + 三中间件） · GitHub Actions |


---

## 二、架构总览

```
                        ┌──────────── 主链路（同步，SLA 总预算 1000ms）────────────┐
    流量方 ──POST /bid──► BidController
                               │
                               ▼
                          BidService
         ┌─────────────────────┼───────────────────────────────────┐
         ▼                     ▼                                    ▼
  ① 候选检索           ② 预算扣减(Redis)                   ③ 二价计费(Vickrey)
    ad JOIN ad_target     Lua 原子扣减 daily_budget           胜出者 = 首个预算充足候选
    idx_dim_lookup        超时/失败 → 兜底                    成交价 = min(胜出价, 次高价+最小加价)
         │                     │                                    │
         └─────────┬───────────┴────────────────────────────────────┘
                   ▼
             返回竞价结果（hasAd / winner / payPrice / cost）
                   │
         ┌─────────┴──────────────────────────────────────┐
         ▼                                               ▼
   enqueue → BidDetailBuffer                       publish → Kafka topic: bid_event
   （本地有界队列，异步批量落 bid_log）            （acks=all，不可丢）
                                                         │
                                                         ▼
                   ┌──────── Kafka 旁路消费组（M6：至少一次 + 幂等去重）────────┐
                   ▼                          ▼                            ▼
            hourly-preagg            billing-recon               freq-antifraud
            bid_stat_hourly          billing_event               ad_freq
            （小时级聚合）            （计费流水，不可丢）         （频次反作弊）
            共用 processed_event 做幂等去重（INSERT IGNORE (event_id, grp)）
```

**后台侧（同源 8080，14 个 HTTP 接口）**

```
    广告主 ──浏览器 /#/...──► 投放后台 Vue（6 个产品页 + 3 个演示页）
                                    │  authorization: <token>
                                    ▼
        ┌────────────────── Spring Boot :8080 ──────────────────┐
        │  登录 1 · 广告管理 6 · 报表 3 · 演练 3 · 竞价 1         │
        │  单拦截器查 Redis 会话 → UserHolder(ThreadLocal)         │
        └───────┬──────────────────┬──────────────────┬─────────┘
                ▼                  ▼                  ▼
           MySQL 8 张表        Redis(String)      Kafka 3 消费组
           归属校验 / 报表      预算 / 会话 / 缓存    lag 查询 / 暂停
```

**数据分级（本项目最核心的取舍）**
- **计费事件**走 Kafka，至少一次投递 + `processed_event` 幂等去重，**不可丢**。
- **竞价明细**走本地有界队列（`BidDetailBuffer`），可丢、可采样，**绝不阻塞主链路**。
- **报表数据**来自 `bid_stat_hourly` 小时汇总表，不扫 `bid_log` 全量明细；大盘结果在 Redis 做 60s 空值缓存，前端反复刷新不打库。

---

## 三、快速开始

### 环境准备

确保本地开发环境已安装以下软件：

- **JDK 17**（不要用 25：Lombok 1.18.30 与它不兼容，会报大量「找不到符号: 变量 log」）
- Maven 3.9+
- Node.js 18+
- pnpm 12
- MySQL 8.0+
- Redis 7（默认 6379 端口）
- Kafka 3（KRaft 单节点）

> MySQL / Redis / Kafka 本机安装、对接已有实例都可以，**Docker 不是必需的**。只有走下面「🐳 Docker 部署」那条路径时，才需要装 Docker Desktop（建议 ≥ 8GB 内存）来一键起这三个中间件。

### 1. 克隆项目

```bash
git clone https://github.com/ThatDayQwQ/rtb-ad-engine.git
cd rtb-ad-engine
```

### 2. 导入 SQL

本机或已有 MySQL 实例：

```bash
# 不指定库名：all-schema.sql 自带 CREATE DATABASE + USE rtb，
# seed-demo.sql 自带 USE rtb，库不存在时也能一次跑通
mysql -h 127.0.0.1 -P 3306 -uroot -p < sql/all-schema.sql
mysql -h 127.0.0.1 -P 3306 -uroot -p < sql/seed-demo.sql
```

用 Docker Compose 起中间件时，改用容器内执行：

```bash
docker exec -i rtb2-mysql mysql -uroot rtb < sql/all-schema.sql
docker exec -i rtb2-mysql mysql -uroot rtb < sql/seed-demo.sql
```

> `all-schema.sql` 建 8 张表，`seed-demo.sql` 灌 350 条广告 / 1400 条定向 / 2 个演示账户。
> **用 `docker compose up -d` 起中间件时，首次空卷 MySQL 已自动执行这两个脚本，请跳过此步** —— 再导一次 `seed-demo.sql` 会主键冲突（它只 INSERT 不清表）。需要重灌用 `docker compose down -v` 再 `up`。
> `all-schema.sql` 含 `DROP TABLE IF EXISTS`，**不要对已有数据的库执行**；端口与密码按第 3 步 yml 里填的保持一致。

### 3. 在 yml 里配置中间件

新建 `src/main/resources/application-local.yml`（已 gitignore），填入三个中间件的连接坐标：

```yaml
DB_HOST: 127.0.0.1
DB_PORT: 3306
DB_NAME: rtb

spring:
  datasource:
    username: root
    password: ""
  data:
    redis:
      host: 127.0.0.1
      port: 6379
      # password: 1234        # 无密码时保持注释，否则会 NOAUTH
  kafka:
    bootstrap-servers: 127.0.0.1:9092
```

> `DB_HOST` / `DB_PORT` / `DB_NAME` 必须是**顶层 key**，缩进到 `spring:` 下面会变成 `spring.DB_HOST`，`application.yml` 里的 `${DB_HOST}` 占位符就取不到值。
> `application.yml` 的 `password: ${DB_PASSWORD}` **没有默认值**，所以这里必须给 `spring.datasource.password`；本机 MySQL 空密码写 `""`。
> 上面是中间件原生默认端口。**如果中间件用 `docker compose up -d` 起**，改成映射端口 `3307` / `6381` / `29092`（容器内仍是 3306 / 6379 / 9092）。

### 4. 启动

```bash
# 终端 1 · 后端
mvn spring-boot:run -Dspring-boot.run.profiles=local

# 终端 2 · 前端
cd frontend
pnpm install --frozen-lockfile
pnpm dev
```

> 后端 `http://127.0.0.1:8080`，前端 `http://127.0.0.1:5173`。Vite 把 `/admin` `/api` `/bid` `/actuator` 代理到 8080，同源、零 CORS。
> 浏览器用 `13800000001 / 123456`（星野电商）登录；`13900000002 / 123456`（明德数科）用于演示越权 403。
> 验证：`curl http://127.0.0.1:8080/actuator/health`；`POST /bid` 是唯一不需要 token 的业务接口，后台接口需带 `authorization: <token>`。

---

## 🐳 Docker 部署

```bash
git clone https://github.com/ThatDayQwQ/rtb-ad-engine.git
cd rtb-ad-engine
docker compose --profile full up -d --build
docker compose ps              # 五个服务：mysql / redis / kafka / app / web
```

打开 `http://<服务器IP>` 即可用（`WEB_PORT=80` 是唯一对外开放的端口）。

```bash
docker compose logs -f app     # 后端日志
docker compose logs -f web     # nginx 日志
docker compose down            # 停止，保留数据卷
docker compose down -v         # 停止并删卷（下次 up 会重建表 + 重新灌数）
```

> **默认 `up -d` 只起三个中间件**，`--profile full` 才把后端 app 和前端 web 一起起。
> app 会等 MySQL 建表灌数、Kafka 选主完成（`service_healthy`）后再启动；web 再等 app healthy。
> **首次空卷时 MySQL 自动执行 `sql/all-schema.sql` + `sql/seed-demo.sql`**，不需要手工导 SQL。
> 宿主 80 端口被占用时用 `WEB_PORT=8080 docker compose --profile full up -d --build`。
>
> **五个服务的分工**：
>
> | 服务 | 镜像 | 端口 | 职责 |
> |---|---|---|---|
> | mysql / redis / kafka | 官方镜像 | 仅 `127.0.0.1` | 中间件，不出网 |
> | app | 本仓库 `Dockerfile`（JDK 17 多阶段） | 仅 `127.0.0.1` | Spring Boot，14 个接口 |
> | web | `frontend/Dockerfile`（node 构建 → nginx） | **公网 80** | 托管前端 + 反代 `/admin` `/api` `/bid` `/actuator/health` |
>
> 浏览器只认 nginx 这一个 origin，所以前端 `VITE_API_BASE` 留空走相对路径即可，**同源零 CORS**。
> nginx 只放行 `/actuator/health`，不代理整个 `/actuator/`——后者的 `/env` `/beans` 等端点会泄露数据库地址等敏感配置。

手动构建：

```bash
docker build -t rtb2-app .                 # 后端
docker build -t rtb2-web -f frontend/Dockerfile frontend/   # 前端
docker compose up -d                        # 起中间件，创建 rtb2_default 网络
docker run -d --name rtb2-app-manual --network rtb2_default -p 127.0.0.1:8080:8080 \
  -e DB_HOST=mysql -e DB_PORT=3306 -e DB_NAME=rtb -e DB_USERNAME=root -e DB_PASSWORD= \
  -e REDIS_HOST=redis -e REDIS_PORT=6379 \
  -e KAFKA_BOOTSTRAP_SERVERS=kafka:9092 \
  rtb2-app
```

> 容器之间用 compose 服务名互连（`mysql` / `redis` / `kafka`），不是宿主映射端口。`DB_PASSWORD` 必须给，哪怕是空串。
> compose 里 app 的容器名是 `rtb2-app`，手动 `docker run` 请换个名字避免冲突。
> 前端镜像的构建上下文是 `frontend/` 目录，所以是 `-f frontend/Dockerfile frontend/`，别写成仓库根目录。

---

## 四、核心设计亮点（里程碑）

- **候选检索**：`ad JOIN ad_target` 在 SQL 内完成定向过滤与出价排序；`MAX_EXECUTION_TIME(800)` 把超时下沉到 MySQL 服务端，M1 刻意保留全表扫描作为慢基线。
- **二价竞价（Vickrey）**：成交价 = min(胜出者出价, 次高出价 + 最小加价 0.01 元)，出价等于广告主真实意愿，避免一价拍卖的博弈性压价。
- **超时 + 独立熔断 + 兜底**：总预算 1000ms（DB 800ms / Redis 200ms）；DB、Redis 各自独立熔断器（慢调用比例模式，互不影响）；任何依赖故障统一收敛到「兜底广告」，绝不返回空。
- **预算防超投**：一段 14 行 Lua 脚本把「读余额 → 校验 → `DECRBY` → `INCRBY`」收进 Redis 单线程原子执行，金额统一以「分」存储避免浮点误差；`status=3` 由有界队列异步回写。
- **请求级幂等**：`requestId` 经 Redis `SET NX` 占位 + `payloadHash` 校验，重复提交回放首次结果（响应头 `X-Idempotent-Replay: true`），同 key 不同报文返回 409；不传 `requestId` 的旧调用行为不变。幂等判定放在 Controller 层，`BidService` 与计费链路零改动。
- **Kafka 旁路三消费组**：`hourly-preagg` / `billing-recon` / `freq-antifraud` 分别做聚合、计费流水、反作弊；手动提交位点 + `processed_event` 幂等去重，保证「至少一次 + 最终只生效一次」。
- **竞价明细异步批量落库**：`BidDetailBuffer` 使用本地有界队列（容量 1 万，攒 500 条 **或** 200ms 触发一次 `batchUpdate`）。
- **登录与归属校验**：手机号 + 密码换 UUID token，会话以 JSON String 存 Redis（30 分钟 TTL，每次请求滑动续期）；单拦截器注入 `ThreadLocal`，`AdAdminService` 的 create/page 用会话值**覆盖**入参，detail/update/delete/changeStatus 比对**库里那行**的归属，不符返回 403。
- **三个只读查询 + 空值缓存**：大盘 / 竞价明细 / 账单；`bid_stat_hourly` 无 `advertiser_id` 列，一律「先查 `ad.id` 集合 → `ad_id IN (...)`」聚合，明细用 `(bid_at,id)` 游标翻页不 `OFFSET`；大盘缓存查不到也写 `{}`，TTL 60s + 随机抖动防穿透与雪崩。
- **商业化投放后台**：Vue 3 + Element Plus 搭的桌面工作台，登录 / 数据大盘 / 广告计划 / 花费与账单接真实接口，竞价模拟台与 Kafka 演练单独成区；除布局容器、`el-*` 薄包装和 ECharts 包装外不手写基础组件。

---

## 五、实测指标

> 测试环境：VMware 虚拟机 4 vCPU / 3.3 GB RAM / Ubuntu 25.10；JDK 17（`-Xmx384m`）；
> MySQL 9.7.0 · Redis 7.4.7 · Kafka 3.7.0（Docker）。该机同时运行其他服务，**非独占环境**。
> 每个数字都有对应的 `result/*.json` 原始结果与 `tools/bench_*.py` 复现脚本。

| 指标 | 实测值 |
|---|---|
| 数据规模 | 500,000 条广告 / 6,435,539 条定向（`gen_ad_data.py`，seed=42） |
| 候选检索索引收益 | 同缓存状态 A/B：P50 **756.7 ms → 36.7 ms（约 20.6 倍）**，候选集 P50=113 |
| 二价拍卖降幅 | 平均 **12.02%**（中位 9.80%，n=300，0 兜底） |
| 预算并发不超扣 | 200 并发抢 10 元 → 精确 **10 次扣款 / 1000 分**，余额非负 |
| 请求级幂等 | 同一 `requestId` 重复 10 次 → **1 次扣款 + 9 次回放** |
| 空广告率 | 候选为空 / Redis 不可达：**100% → 0%** |
| Kafka 旁路落库 | 发布完成 → 三消费组全部落库 **0.08 s** |
| 批量落库吞吐 | **552 → 13,742 行/秒（24.9 倍）** |
| QPS（有效竞价） | 1/8/32 并发 = **15.7 / 36.3 / 42.9**，P99 114/454/982 ms |

> 复现：`python tools/bench_price.py --from-db`、`bench_budget.py A`、`bench_idem.py all`、
> `bench_write.py`、`bench_kafka_latency.py --n 50 --reset`；索引收益用 `tools/bench_candidates.sql`。
> 完整报告与口径说明见 `result/README.md`。
