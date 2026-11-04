> # ⚠️ 这是旧版原型（v1 · 研发视角），已归档，不是当前交付物
>
> | | 旧版（本目录） | 当前版本（上一级目录） |
> |---|---|---|
> | 位置 | `prototype/v1-dev-view/` | `prototype/` |
> | 受众 | 研发 / 面试时讲技术细节 | 广告主 / 优化师（商业化外壳） |
> | 页面标题 | 「Kafka 旁路监控台」「配置·熔断·种子数据」等 | 全部业务语言，无底层技术名词 |
> | 事实源 | `docs/requirements-v1-dev.md` | `docs/requirements-v2-commercial.md` |
> | 状态 | **已停止维护**，仅作重构前后对比的存档 | 现行版本 |
>
> 浏览当前产品原型请回上一级打开 [`../index.html`](../index.html)。
>
> 注：`docs/` 目录已被 `.gitignore` 忽略，因此上面提到的事实源文档**不随仓库公开**，
> 本目录内的 `../../docs/*.md` 链接在克隆下来的仓库里会失效 —— 属预期。

---

# RTB 实时竞价广告投放引擎 · 产品原型

> 纯静态原型：**不接后端、不含真实业务逻辑、不引构建工具**，双击 HTML 即可打开。
> 唯一事实源：[`docs/requirements-v1-dev.md`](../../docs/requirements-v1-dev.md)（v1.0，2026-11-02 由后端代码逐条盘点产出）
> 后端基线：`rtb-bidding-engine` @ `perf-mysql-cpm-seed`（本原型全程只读，未修改任何代码/配置/SQL）

---

## 0. 一句话说明（≤100 字，可直接用于简历）

> 基于 RTB 竞价引擎后端的需求文档，产出 10 页可交互静态原型：覆盖「候选检索 → 预算扣减 → 二价计费 → 事件旁路 / 明细落库」全链路，每页可切换 7 种页面状态，每个字段与区块都标注后端证据或「需新增接口」。

---

## 1. 快速开始

```
直接双击 prototype/index.html
```

| 情形 | 说明 |
|---|---|
| 能访问 CDN | Tailwind 生效，排版为最佳状态 |
| 不能访问 CDN（内网 / 断网） | `app.js` 自动探测并启用 `app.css` 内置的 `.no-tw` 降级层 + 左下角提示条；组件（卡片/表格/徽章/告警/代码块/图表）完整可用，仅栅格间距为近似值 |
| 想以 http 方式浏览（可选） | 在本目录执行 `npx serve .` 或 `python -m http.server 8791`；原型不依赖任何后端与跨域配置，`file://` 直接打开即可 |

导航入口在左侧固定栏，按角色分组（演示主链路 / 投放管理 / 数据与对账 / 系统与韧性），每项右侧的圆点即该页的可开发状态。

---

## 2. 页面清单与访问路径

| 文件 | 页面 | 需求文档编号 | 目标用户 | 入口 | 可开发性 |
|---|---|---|---|---|---|
| `index.html` | 项目概览 · 大盘 | P0 + P10 | 面试官 / 演示者 | 默认落地页 | **部分可做**：概览/主张/冲突用现有事实即可；大盘图表需补接口 |
| `bid-simulator.html` | 竞价模拟台 | P1 | 流量方 / SRE | 侧栏「演示主链路」 | **可直接开发**（只需 `POST /bid`） |
| `bid-details.html` | 竞价明细查询 | P9 | 数据分析 | 侧栏「演示主链路」 | **需新增接口**（`GET /admin/bid-log`） |
| `ads.html` | 广告列表 | P2 | 广告主 / 运营 | 侧栏「投放管理」 | **可直接开发** |
| `ads-detail.html` | 广告详情 · 编辑 | P3 + P4 | 广告主 / 运营 | 列表行「详情 / 编辑 / 新建」 | **可直接开发** |
| `targeting.html` | 定向条件配置 | P3 定向编辑器 | 广告主 / 运营 | 侧栏「投放管理」 | **可直接开发**；字典下拉需补接口 |
| `budget.html` | 预算与余额 | P7 | 广告主 / 财务 | 侧栏「投放管理」 | **需新增接口**（`GET /admin/balance`、`POST /admin/budget/reset`） |
| `billing.html` | 计费事件 · 对账 | P8 | 财务 | 侧栏「数据与对账」 | **需新增接口**（`GET /admin/billing-events`、`GET /admin/recon`） |
| `kafka.html` | Kafka 旁路监控台 | P5 | SRE / 演示者 | 侧栏「数据与对账」 | **可直接开发**；落库计数卡与按组暂停需补接口 |
| `system.html` | 配置 · 熔断 · 种子数据 | P6 + P11 | SRE | 侧栏「系统与韧性」 | **部分可做**：actuator 可用；熔断状态/故障注入需补接口 |

---

## 3. 页面状态覆盖（原型的核心交付点）

每个页面顶部的「页面状态演示」分段控件可切换以下态，**已用真实浏览器逐态点击验证**：

| 状态 | 呈现 | 依据 |
|---|---|---|
| 正常 | 完整主体 + 真实交互（筛选、弹窗、状态切换） | — |
| 加载中 | `RT.skeleton()` 骨架行/块，覆盖整表或整个表单 | 主链路最坏 ~1s ⇒ 建议 loading 兜底阈值 1500ms |
| 空态 | 区分 **①无数据（表内 0 行）** 与 **②筛选无结果**，文案与 CTA 不同 | `AdAdminService:86`（`total=0` 时不发第二条 SQL） |
| 错误态 | `HTTP 500 · code=500 · msg="服务内部错误"`，并说明"前端拿不到原因"这一约束 | `GlobalExceptionHandler:86-91` |
| 未登录 / 无权限 | **醒目说明这是模拟态**：后端无 Security、无拦截器 ⇒ 真实不存在 401/403 | requirements §9.5 |
| 部分实现 | 列出本页"代码里有但有缺口"的条目与缺口原因 | 三类状态标注 |
| 需新增接口 | 列出本页依赖的缺失接口与预期契约 | requirements §7【建议新增】 |

---

## 4. 页面-接口-数据字段映射表

> 字段名一律为**响应 JSON 的实际 key**（MyBatis `map-underscore-to-camel-case=true`）。

### 4.1 可直接对接后端的页面

| 页面 | 区块 | 接口 | 请求字段 | 响应字段（渲染用） | 状态 |
|---|---|---|---|---|---|
| bid-simulator | 请求表单 | `POST /bid` | `slotCode*` `region*` `age` `ageBucket` `gender` `interests` `categoryCode` | — | 已实现 |
| bid-simulator | 结果徽标 | | | `data.hasAd` `data.fallback` `data.priceMode` | 已实现 |
| bid-simulator | 胜出卡 | | | `data.winner.{adId,advertiserId,title,categoryCode,bid}` + `data.payPrice` | 已实现 |
| bid-simulator | 候选表 | | | `data.candidateCnt` `data.matchCnt` `data.topCandidates[≤10].{adId,advertiserId,title,categoryCode,bid}` | 部分实现（两值恒同、无预算字段） |
| bid-simulator | 延迟 | | 顶层 `wallMs`（**不是** `data.cost`，后者恒 null） | 已实现（但只有总耗时） | 部分实现 |
| ads | 筛选 + 表格 | `GET /admin/ad` | `advertiserId` `status` `titleLike` `pageNum` `pageSize` | `data.list[].{id,advertiserId,title,creativeUrl,categoryCode,bid,dailyBudget,status,createdAt,updatedAt}` `total` `pages` `pageNum` `pageSize` | 已实现 |
| ads | 上下架 | `PUT /admin/ad/{id}/status` | `status`(query) | `{id,status}` | 已实现 |
| ads | 删除 | `DELETE /admin/ad/{id}` | `id` | `{id,deleted}` | 已实现 |
| ads-detail | 回填 | `GET /admin/ad/{id}` | `id` | `data.ad.*`（10 字段） `data.targets[].{dimType,dimValue}` | 已实现 |
| ads-detail | 提交 | `POST /admin/ad` / `PUT /admin/ad/{id}` | `advertiserId` `title` `creativeUrl` `categoryCode` `bid` `dailyBudget` `status` `targets[]` | `{id}` / `{id,updated}` | 已实现 |
| targeting | 定向编辑器 | 同上（作为 `targets[]` 提交） | `dimType`(1~6) `dimValue`(≤64) | 同上 | 已实现 |
| kafka | 暂停 / 恢复 | `POST /admin/consumer/pause\|resume` | 无 | `{status:"paused"/"resumed"}` | 已实现（全局粒度） |
| kafka | lag 表 | `GET /admin/kafka/lag` | `group`（必填） | `data[].{topic,partition,committed,end,lag}` | 已实现 |
| system | 健康 / 指标 | `GET /actuator/health\|info\|metrics` | — | `status` `components` / `names[]` / `measurements[]` | 已实现 |
| system | Prometheus | `GET /actuator/prometheus` | — | — | 部分实现（**实际 404**） |

### 4.2 需要补接口才能落地的页面（原型内用 mock 表达信息架构）

| 页面 | 区块 | 期望接口 | 期望字段 | mock 数据源 |
|---|---|---|---|---|
| bid-details | 明细表 | `GET /admin/bid-log` | `bidAt` `slotCode` `region` `age` `gender` `interests` `candidateCnt` `matchCnt` `hasAd` `adId` `advertiserId` `winBid` `payPrice` `costMs` `candidateCost` `billCost` `requestId` | `MOCK.BID_LOG` |
| billing | 计费流水 | `GET /admin/billing-events` | `eventId` `adId` `advertiserId` `payPrice` `ts`(BIGINT ms) `kind` | `MOCK.BILLING` |
| billing | 对账差异 | `GET /admin/recon` | `adId` `advertiserId` `budget` `redisSpent` `billingSum` `diff` `ok` `note` | `MOCK.RECON` |
| budget | 余额表 | `GET /admin/balance` | `adId` `budgetKey` `remain` `spentKey` `spent` `dailyBudget` `status` `ttl` | `MOCK.BUDGET.rows` |
| budget | 重置预算 | `POST /admin/budget/reset` | `{adId,cleared}` | 弹窗内展示契约 |
| kafka | 三组落库计数 | `GET /admin/kafka/counts` | `billingEvent` `bidStatHourly` `adFreq` `processedByGroup[]` | `MOCK.KAFKA.counts` |
| system | 熔断状态 | `GET /admin/breaker` | `[{resource,impl,state}]` | `MOCK.RESILIENCE.breaker` |
| system | 故障注入 | `POST /admin/fault/inject` | `{scenario}` | `MOCK.RESILIENCE.faultScenarios` |
| targeting / ads-detail | 定向字典 | `GET /admin/targeting/values?dimType=` | `[{dimValue,cnt}]` | `MOCK.SEED.REG` / `MOCK.ENUMS` |
| ads | 定向摘要列 | `GET /admin/ads/targets?ids=` | `[{adId,targetCount,cats}]` | 页面内以说明替代（不伪造） |
| index | 小时大盘 | `GET /admin/stats/hourly` | `[{statHour,adId,impressions,spend}]` | `MOCK.HOURLY` |

---

## 5. 「需新增接口」清单（交付给后端）

按实现成本从低到高，括号内为需求文档 §10.3 的成本评估：

1. `GET /admin/targeting/values?dimType=` —— 定向字典（**低：SQL 已写好，`AdMapper.listTargetingValues/countTargetingValues` 无调用方**）
2. `GET /admin/balance?adId=`（建议支持批量） —— 余额查询（**低：`BudgetService.getBalance()` 已实现但无 HTTP 出口**）
3. `GET /admin/kafka/counts` —— 三消费组落库计数（**低：三张表 `COUNT(*)`**；注意 `bid_log` 全表扫）
4. `POST /admin/budget/reset?adId=` —— 重置当日预算（**低：`UNLINK budget/spent:{ad}:{today}`；解锁 `status=3` 的唯一通路**）
5. `GET /admin/stats/hourly?from=&to=&adId=` —— 小时大盘（**低：`bid_stat_hourly` 主键即 `(stat_hour,ad_id)`**）
6. `GET /admin/bid-log` —— 明细分页 + 筛选（**中：需补时间索引或强制窄时间窗**）
7. `GET /admin/billing-events` + `GET /admin/recon` —— 计费流水与对账（**中：`billing_event` 只有主键**）
8. `GET /admin/breaker` —— 熔断状态（**中：需读 Sentinel 内部状态**）
9. `POST /admin/consumer/pause?group=` —— 按组暂停（**低：现实现是 `getAllListenerContainers()` 全量 forEach**）
10. `POST /admin/fault/inject` —— 故障注入（**高：S3/S4 现在要改启动参数或 `DROP INDEX`**）
11. CORS 配置 —— 前后端分离部署的前置条件（**低：当前零配置**）
12. 自定义指标 / 恢复 `cost` 埋点 —— 让 P99 与四段耗时可查（**中：pom 缺 `micrometer-registry-prometheus`**）

> 原型中所有依赖上述接口的区块，均在**卡片右上角**与**页面顶部常驻 alert** 双重标注 `⚠️ 需新增接口`，不会与已实现功能混淆。

---

## 6. 「部分实现」功能清单（有代码，但有缺口）

| 位置 | 缺口 | 根因 |
|---|---|---|
| bid-simulator | `data.cost` 恒为 `null`，只能用顶层 `wallMs` | 分段耗时埋点代码已注释（`BidService:487-494`） |
| bid-simulator / index | **没有 P99、没有实测 QPS** | 缺 `micrometer-registry-prometheus`、全项目无 `MeterRegistry` ⇒ `/actuator/prometheus` 404 |
| bid-simulator | `candidateCnt == matchCnt` 恒成立 | M1 定向过滤已下推 SQL，Java 侧仅拷贝（`BidService:166`） |
| bid-simulator | `topCandidates` 无 `dailyBudget/status` ⇒ 显示不了"前 10 名剩余预算" | `AdInfo` 只有 5 个字段 |
| bid-details | `filterCost` / `sortCost` 恒为 0 | 过滤与排序在 SQL 内完成，不单独计时（`BidService:327-328`） |
| targeting | `interests` 可写入但检索不使用；`dim_type=5/6` 写了永不被查 | `findCandidates` 只 JOIN 三类（FR-B13/B14） |
| ads / ads-detail | `status=3` 改回 1 **不会**恢复投放 | Redis `spent` 仍满 ⇒ 下次扣减又标 3（FR-A14） |
| ads-detail | 改 `dailyBudget` 当天不生效 | 预热 `SETNX` 只播种不覆盖（`warmBudgets:132-137`） |
| ads | `titleLike` 输入的 `%` `_` 被当通配符 | 未转义（FR-A9，非注入问题） |
| kafka | 暂停/恢复是**全局粒度**，不能只停一组 | `getAllListenerContainers().forEach` |
| kafka | 队列 `droppedTotal()/flushedTotal()` 无 HTTP 出口 | 方法存在但未被任何 Controller 引用 |
| system | 配置值是**静态阅读 yml**，非运行时读取 | 未暴露 `/actuator/configprops` |
| 全站 | **无登录、无权限、无数据隔离** | 无 Security 依赖与拦截器；`advertiserId` 只是筛选条件 |

---

## 7. Mock 数据说明

**以下全部为演示用 mock 数据，不是后端真实返回；页面不发起任何网络请求。**
所有 mock 集中在 `mock-data.js`，页面通过 `<script>` 引入，HTML 内不散落业务数据。

| 变量 | 内容 | 真实来源 |
|---|---|---|
| `STATUS` `ENUMS` | 状态词汇表、6 类枚举与取值 | `Ad.status` / `TargetItem.dimType` / `TargetingMapper` / `BidEvent.priceMode` |
| `NAV` | 导航信息架构 | requirements §6.1 |
| `TABLES` | 7 张表关键字段与索引 | `sql/all-schema.sql` |
| `APIS` | 23 条接口（现有 14 + 建议 9） | requirements §7 |
| `ERRORS` | 错误码字典 | `GlobalExceptionHandler:44-91` |
| `SEED` | **按 `sql/seed-demo.sql` 取模公式在内存复现的 200 条广告 + 定向三元组 + 速查表** | `seed-demo.sql:54-56,75,83,91,99` + `docs/verify_seed_demo_distribution.py` |
| `ADS` `AD_DETAIL` | 管理端列表与详情 | `entity/Ad.java` 10 字段 + `listTargetsByAdId` |
| `BID_SCENARIOS` | 7 个失败出口 + 1 个 400 的 mock 响应 | `BidService:139-258`、`bench_fallback.py` S1–S4 |
| `BID_LOG` `BILLING` `HOURLY` `BUDGET` `KAFKA` `RECON` | 各表结构的演示数据行 | 对应 DDL 列 |
| `RESILIENCE` | 熔断状态、7 层超时、三级兜底、7 出口、4 场景 | `application.yml:111-163` + 代码常量 |
| `SYSTEM` | 20 项配置、5 份种子数据、3 个中间件、8 项安全 | `application.yml` / `docker-compose.yml` / §9.5 |
| `CONFLICTS` | 9 条代码与文档冲突 | requirements §11 |

### 7.1 三处刻意不伪造的数据

1. **P99 延迟显示 `—`**：后端没有该指标（§11-7），原型宁可留空也不画假曲线。
2. **预算页「已竞次数」不出现在表格里**：后端无任何数据源能给它（`impressions` 与 `ad_freq.cnt` 都是曝光口径），改由 `MOCK.BUDGET.metricsGap.bidCnt` 驱动"数据源缺失"说明。
3. **实测吞吐 / QPS 留空**：本会话未压测，不编造数字。

### 7.2 产品参数（非后端规则）

- `KAFKA.lagAlertThreshold = 1000`：后端与需求文档**都不存在** lag 告警阈值，这是原型为色彩区分假定的产品参数，页面已显式标注「建议新增·产品待定」。
- `KAFKA.pollMs = 2000`：来自需求文档 §6.2 P5 的建议值。

### 7.3 `ts` 字段口径

`MOCK.BILLING[].ts` 是 **BIGINT epoch 毫秒**（与 `billing_event.ts` 一致），`tsText` 是 mock 预格式化的 `Asia/Shanghai` 展示串。真实环境应由前端 `new Date(ts)` 本地化 —— 注意服务端时区固定为 `Asia/Shanghai`（`application.yml:24`），跨时区部署展示值会随浏览器时区变化。

---

## 8. 已知的 RTB 业务陷阱（原型已内置提示，面试时是加分点）

| # | 陷阱 | 原型在哪提示 |
|---|---|---|
| 1 | **seed 数据下二价折扣恒为 0**：同一三元组内 5 条候选 `bid` 完全相同 ⇒ `payPrice = bid` | bid-simulator 结果卡 + 概览「演示数据陷阱」 |
| 2 | **87.5% 的参数组合会走兜底**：每个三元组只有 1 个可用 `categoryCode` | bid-simulator 顶部「演示参数速查表」（可一键回填表单） |
| 3 | `ageBucket=31-40/41-50` 与 `gender=0` 在 seed 下**恒不可达** | 速查表可达性列 + targeting 页「组合可达性体检」 |
| 4 | **关闭兜底会卡死消费组**：空事件 `adId=null` 撞 `ad_freq.ad_id NOT NULL` ⇒ 不 ack ⇒ 无限重投 | bid-simulator 出口卡 + kafka 页因果链 |
| 5 | 兜底广告 `adId=999999` **不在 ad 表**，点它跳详情会 404 | 结果卡徽标 + 跨页约束 |
| 6 | 管理端 CRUD **不在熔断保护范围内**，DB 挂了列表直接 500 | ads 页错误态说明 |
| 7 | `status=3` 的"假恢复" | ads 行 Tooltip + ads-detail 弹窗 + budget 页死结卡 |

完整清单见 `docs/requirements-v1-dev.md` §11（21 条冲突与待确认）。

---

## 9. 已知限制

1. **未接后端**：所有数据是 mock；按钮不产生真实副作用（提交只弹契约预览）。
2. **无真实权限控制**：`未登录/无权限` 状态是产品决策后的占位，当前后端不存在 401/403。
3. **图表为 CSS/SVG 静态占位**：不引入重型图表库；折线/柱状用 `<svg>` + `.rt-lat`，数据来自 mock。
4. **熔断状态不是实时读数**：`OPEN`/`HALF_OPEN` 只在「部分实现」态出现，并标注为「S4 演练的预期形态」。
5. **P99 与 QPS 留空**：依据 §11-7，后端无埋点。
6. **`mock-data.js` 内的 seed 复现只在 `seed-demo.sql` 数据集下成立**：若改用 `gen_ad_data.py` 的 50 万条数据，速查表整块失效（页面已注明）。
7. **无响应式移动适配**：最低要求是 1280px 不横向滚动、1366px 布局完整；侧栏在 <1180px 收起为抽屉（`☰ 导航` 按钮）。
8. **依赖 CDN**：Tailwind 走 `cdn.tailwindcss.com`，离线时启用降级层（排版为近似值）。

---

## 10. 下一步前端开发建议

### 可直接开工（不需要后端任何改动）

1. **bid-simulator（P1）** —— 一个 `POST /bid` 就够，是演示价值最高的页面。落地时注意：
   - `wallMs` 在**响应外壳顶层**而非 `data` 内
   - 必须处理 `fallback=true`（`payPrice=null` 渲染成"不计费"而不是 0）
   - 表单默认值**不要**给 `gender=0`
2. **ads / ads-detail / targeting（P2/P3/P4）** —— 6 个 CRUD 接口齐全。落地时注意：
   - 编辑必须先 `GET` 详情回填全部必填字段（不支持字段级 PATCH）
   - `targets` 三态要在 UI 上显式表达
   - 素材图必须有 `onerror` 降级
3. **kafka（P5）主体** —— 暂停/恢复/lag 都是真接口。
4. **system（P6）的 actuator 部分**。

### 需先补接口再开发

- **budget（P7）**：阻塞在 `GET /admin/balance`（后端方法已有，只差一层 Controller，成本最低 ⇒ 建议第一个做）。
- **billing（P8）**：需要 `billing-events` + `recon`；对账口径三条规则已写进需求文档 FR-H4，可直接实现。
- **bid-details（P9）**：需要 `GET /admin/bid-log`，且建议同步补时间索引，否则深分页会全表扫。
- **index 的大盘区块（P10）**：需要 `GET /admin/stats/hourly`。
- **system 的熔断卡与故障注入（P11）**：需要 `GET /admin/breaker`、`POST /admin/fault/inject`。

### 建议的技术选型

需求文档未涉及前端栈，本原型不绑定。若接真实后端，最小成本路径是：任一 SPA + 一层 API client；若要走 Spring Boot 同域托管，把文件放进 `src/main/resources/static/` 即可（pom 注释本就承诺了"演示页面托管"，而该目录目前不存在）。跨域部署需先补 CORS。

---

## 11. 文件结构

```
prototype/
├── index.html              P0 概览 + P10 大盘
├── bid-simulator.html      P1 竞价模拟台
├── bid-details.html        P9 竞价明细查询
├── ads.html                P2 广告列表
├── ads-detail.html         P3 编辑 + P4 详情
├── targeting.html          P3 定向条件配置
├── budget.html             P7 预算与余额
├── billing.html            P8 计费事件与对账
├── kafka.html              P5 Kafka 旁路监控台
├── system.html             P6 配置 + P11 韧性演练
├── mock-data.js            全部 mock 数据（唯一数据源）
├── assets/
│   ├── app.css             设计令牌 + 组件样式 + 离线降级层
│   └── app.js              共享外壳（导航/面包屑/状态切换器/标签/弹窗/格式化）
├── tools-selfcheck.js      开发期检查（node tools-selfcheck.js：语法 / 骨架 / RT API / 禁词），非交付必需
└── README.md               本文件
```

---

## 12. 验收记录（真实浏览器实测，非目视）

用 Playwright + Chromium 对 10 页逐一执行，结果如下：

| 页面 | 首屏渲染字符 | 卡片 | 证据标签 | 状态切换器 | console/page 错误 |
|---|---|---|---|---|---|
| index.html | 4739 | 8 | 10 | 7 | 0 |
| bid-simulator.html | 3855 | 5 | 5 | 7 | 0 |
| bid-details.html | 4672 | 6 | 25 | 6 | 0 |
| ads.html | 2558 | 2 | 3 | 7 | 0 |
| ads-detail.html | 4039 | 6 | 5 | 7 | 0 |
| targeting.html | 8087 | 5 | 21 | 6 | 0 |
| budget.html | 6761 | 7 | 36 | 6 | 0 |
| billing.html | 5021 | 6 | 18 | 6 | 0 |
| kafka.html | 6314 | 7 | 37 | 6 | 0 |
| system.html | 10170 | 8 | 64 | 7 | 0 |

- **首屏无空白**：10/10 页在不点击的情况下即渲染完整主体。
- **状态往返一致**：切到其它状态再切回「正常」，内容长度与首屏完全相等（10/10）。
- **1280px 无横向滚动**：10/10 页 `documentElement.scrollWidth === 1280`，越界元素 0。
- **错误总数 0**：无 `console.error`、无未捕获异常、无失败请求（素材图默认不发起网络请求，仅在点击「试加载」时演示降级）。
- **交互链路实测通过**：速查表回填表单（20 个按钮）→ 清空必填项触发 400 文案 → 发起竞价出结果（候选表 6 行 / `wallMs` / P99 显示 `—`）→ 切兜底场景出「不存在于 ad 表，禁止跳详情」→ 连发 20 行 → 弹窗开关；列表筛选 12 行 → 空态 1 行 → 重置回 12 行；`status=3` 页签命中 2 行。

### 验证过程中修掉的 6 个真实缺陷

| # | 缺陷 | 影响 | 修法 |
|---|---|---|---|
| 1 | `app.js` 渲染了状态切换器但**从未绑定点击** | 全站状态演示不可用 | 在 `#topbar` 做一次性事件委托 |
| 2 | `RT.boot` 默认 `applyState('normal')`，页面清单无 `normal` 时选中态丢失 | 切换器无高亮 | 回落到 `states[0]` |
| 3 | `RT.onState` 在 `boot` 之后注册时不补渲染 | **双击打开首屏空白**（4 页中招），必须点一下状态才出内容 | 注册时若已 boot 则立刻渲染一次 |
| 4 | `RT.emptyRow` 把 `sub` 参数 `RT.esc()` 掉 | 3 页空态文案显示成可见的 `<code>` 标签 | `text` 转义、`sub` 视为可信 HTML |
| 5 | `ads-detail.html` 右栏表格 + 定宽列撑破 1280 | 文档级横向滚动 1326px | 表格包 `.rt-scroll-x` + 栅格加 `min-w-0` |
| 6 | `status=3` 放进只有 1/2 的下拉 | 首屏与交互后提交体不一致（少 15 字符），语义误导 | 编辑态不表达 3，并在旁说明「不传 ⇒ `<set>` 跳过 ⇒ 库里仍是 3」 |

> 缺陷 3 值得注意：它**骗过了第一版检查**，因为那次检查是「先点状态切换器、再测量」。首屏零点击测量才是有效证据。

