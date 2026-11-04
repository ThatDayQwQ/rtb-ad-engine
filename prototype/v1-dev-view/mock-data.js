/* ==========================================================================
 * RTB 实时竞价广告投放引擎 · 原型 mock 数据（集中管理，禁止散落到 HTML）
 * --------------------------------------------------------------------------
 * 唯一事实源：docs/requirements-v1-dev.md（v1.0，2026-11-02）
 * 后端基线：仓库 perf-mysql-cpm-seed 分支代码（只读，未修改）
 *
 * ⚠️ 以下全部为「演示用 mock 数据」，不是后端真实返回，页面不发起任何网络请求。
 * 每个数据块后都标注了需求文档章节 / 代码证据，方便评审逐条追溯。
 * 找不到依据的字段一律不出现（需求文档硬性约束 3）。
 * ========================================================================== */
(function (global) {
  'use strict';

  /* ------------------------------------------------------------------
   * 0. 功能状态词汇表 —— 全站统一（需求文档 §5 三类状态标注）
   * ---------------------------------------------------------------- */
  const STATUS = {
    done:    { label: '已实现',     tone: 'done',    desc: '代码里有、可运行，前端可直接对接' },
    partial: { label: '部分实现',   tone: 'partial', desc: '代码里有，但有缺口或数据失真' },
    new:     { label: '需新增接口', tone: 'new',     desc: '代码中未发现，前端需后端补接口' }
  };

  /* ------------------------------------------------------------------
   * 1. 导航信息架构（需求文档 §6.1 页面清单 + §2 角色）
   *    state 对应需求文档「可开发性」列
   * ---------------------------------------------------------------- */
  const NAV = [
    {
      group: '演示主链路', role: '流量方 / SRE',
      items: [
        { href: 'index.html',          icon: '◧', label: '项目概览 · 大盘',  page: 'P0/P10', state: 'partial' },
        { href: 'bid-simulator.html',  icon: '⚡', label: '竞价模拟台',      page: 'P1',     state: 'done' },
        { href: 'bid-details.html',    icon: '☰', label: '竞价明细 · 查询',  page: 'P9',     state: 'new' }
      ]
    },
    {
      group: '投放管理', role: '广告主 / 运营',
      items: [
        { href: 'ads.html',       icon: '▤', label: '广告列表',   page: 'P2', state: 'done' },
        { href: 'ads-detail.html', icon: '▣', label: '广告详情 · 编辑', page: 'P3/P4', state: 'done' },
        { href: 'targeting.html', icon: '◎', label: '定向条件配置', page: 'P3-定向', state: 'partial' },
        { href: 'budget.html',    icon: '¥', label: '预算与余额',  page: 'P7', state: 'new' }
      ]
    },
    {
      group: '数据与对账', role: '财务 / 数据分析',
      items: [
        { href: 'billing.html', icon: '⇄', label: '计费事件 · 对账', page: 'P8',  state: 'new' },
        { href: 'kafka.html',   icon: '≋', label: 'Kafka 旁路监控台', page: 'P5',  state: 'done' }
      ]
    },
    {
      group: '系统与韧性', role: 'SRE',
      items: [
        { href: 'system.html', icon: '⚙', label: '配置 · 熔断 · 种子数据', page: 'P6/P11', state: 'partial' }
      ]
    }
  ];

  /* ------------------------------------------------------------------
   * 2. 枚举字典（需求文档 §8.2，全部取后端代码口径）
   * ---------------------------------------------------------------- */
  const ENUMS = {
    adStatus: [
      { v: 1, label: '在投',   tone: 'done',    note: '参与候选检索' },
      { v: 2, label: '暂停',   tone: 'muted',   note: '人工下架，检索排除' },
      { v: 3, label: '已耗尽', tone: 'warn',    note: '系统状态，外部不可指定 · BudgetService 扣减失败时写入' }
    ],
    dimType: [
      { v: 1, label: '地域',   hit: true,  note: 'dim_type=1，检索生效' },
      { v: 2, label: '年龄段', hit: true,  note: 'dim_type=2，检索生效' },
      { v: 3, label: '性别',   hit: true,  note: 'dim_type=3，检索生效' },
      { v: 4, label: '兴趣',   hit: false, note: 'FR-B13：仅落库，findCandidates 不 JOIN' },
      { v: 5, label: '系统',   hit: false, note: 'FR-B14：可写入，请求 DTO 无对应字段' },
      { v: 6, label: '设备',   hit: false, note: 'FR-B14：可写入，请求 DTO 无对应字段' }
    ],
    // TargetingMapper.java:21-22（服务端真实产出的 7 桶）
    ageBuckets: ['18-24', '25-30', '31-35', '36-40', '41-45', '46-50', '51+'],
    // TargetingMapper.java:46-50
    genderMap: [
      { code: 1, dim: 'male', label: '男' },
      { code: 2, dim: 'female', label: '女' },
      { code: 0, dim: 'unknown', label: '未知（其余值一律归此）' }
    ],
    /** ad_target.dim_value VARCHAR(64) 与 TargetItem @Size(max=64) 同一口径，全站唯一来源 */
    dimValueMaxLen: 64,
    /** age 校验区间（BidRequest @Min/@Max），供表单与提示共用 */
    ageRange: [0, 120],
    // BidEvent:55 + BidService:395,459
    priceMode: [
      { v: 0, label: '一价', tone: 'muted', note: 'M1 历史值，当前代码任何路径都不产出' },
      { v: 1, label: '二价', tone: 'done',  note: 'Vickrey：min(胜出价, 次高价 + 最小加价)' },
      { v: 2, label: '兜底', tone: 'warn',  note: '不计费，payPrice = null' }
    ],
    groups: [
      { grp: 'billing-recon',   table: 'billing_event',   duty: '计费对账（不可丢）' },
      { grp: 'hourly-preagg',   table: 'bid_stat_hourly', duty: '小时预聚合（可重算）' },
      { grp: 'freq-antifraud',  table: 'ad_freq',         duty: '曝光频次反作弊（维度按 ad_id 简化）' }
    ],
    resources: [
      { name: 'rtb:db:candidates', wraps: 'AdMapper#findCandidates', slow: 800 },
      { name: 'rtb:redis:budget',  wraps: 'BudgetService#deduct',     slow: 100 }
    ]
  };

  /* ------------------------------------------------------------------
   * 3. 数据模型（需求文档 §8.1，7 张表，来自 sql/all-schema.sql）
   * ---------------------------------------------------------------- */
  const TABLES = [
    { name: 'ad', cn: '广告投放单元', keys: 'bid DECIMAL(10,4) 元 · daily_budget DECIMAL(12,2) 元 · status 1/2/3', idx: 'PK(id) · KEY idx_adv(advertiser_id)', loss: '不可丢', src: 'all-schema.sql:46-59' },
    { name: 'ad_target', cn: '定向条件倒排', keys: 'ad_id · dim_type 1~6 · dim_value VARCHAR(64)', idx: 'PK(id) · idx_dim_lookup(dim_type,dim_value,ad_id) · idx_ad_dir(ad_id,dim_type,dim_value)', loss: '不可丢', src: 'all-schema.sql:77-86' },
    { name: 'bid_log', cn: '竞价明细', keys: 'request_id CHAR(32) · 19 列含四段耗时', idx: 'PK(id) · UNIQUE uk_request(request_id)；无时间索引、无分区', loss: '可丢可采样', src: 'all-schema.sql:94-117' },
    { name: 'billing_event', cn: '计费事实', keys: 'event_id VARCHAR(64) · pay_price DECIMAL(12,4) · ts BIGINT ms', idx: 'PK(event_id)', loss: '绝对不能丢', src: 'all-schema.sql:128-135' },
    { name: 'bid_stat_hourly', cn: '小时聚合', keys: 'stat_hour yyyy-MM-dd HH:00 · impressions · spend', idx: 'PK(stat_hour, ad_id) 支撑 upsert', loss: '可重算', src: 'all-schema.sql:146-152' },
    { name: 'processed_event', cn: '消费幂等去重', keys: 'event_id · grp', idx: 'PK(event_id, grp)', loss: '中间态', src: 'all-schema.sql:160-164' },
    { name: 'ad_freq', cn: '曝光频次', keys: 'ad_id · cnt', idx: 'PK(ad_id)', loss: '中间态', src: 'all-schema.sql:174-178' }
  ];

  /* ------------------------------------------------------------------
   * 4. 接口清单（需求文档 §7，23 行 = 现有 14 + 建议新增 9）
   *    每条都是「后端真实存在 / 不存在」的结论，不得增删路径
   * ---------------------------------------------------------------- */
  const APIS = [
    { m: 'POST',   p: '/bid',                        use: '一次竞价',                              auth: '无', st: 'done',    page: 'P1' },
    { m: 'POST',   p: '/admin/ad',                   use: '新建广告（ad + 定向同事务）',             auth: '无', st: 'done',    page: 'P3' },
    { m: 'GET',    p: '/admin/ad/{id}',              use: '详情（含定向）',                          auth: '无', st: 'done',    page: 'P4' },
    { m: 'GET',    p: '/admin/ad',                   use: '列表（筛选 + 分页）',                     auth: '无', st: 'done',    page: 'P2' },
    { m: 'PUT',    p: '/admin/ad/{id}',              use: '更新（定向三态）',                        auth: '无', st: 'done',    page: 'P3' },
    { m: 'DELETE', p: '/admin/ad/{id}',              use: '删除（级联清定向）',                      auth: '无', st: 'done',    page: 'P2' },
    { m: 'PUT',    p: '/admin/ad/{id}/status',       use: '上下架 1↔2',                              auth: '无', st: 'done',    page: 'P2' },
    { m: 'POST',   p: '/admin/consumer/pause',       use: '暂停全部监听容器',                        auth: '无', st: 'done',    page: 'P5' },
    { m: 'POST',   p: '/admin/consumer/resume',      use: '恢复全部监听容器',                        auth: '无', st: 'done',    page: 'P5' },
    { m: 'GET',    p: '/admin/kafka/lag',            use: '消费组 lag 分布',                         auth: '无', st: 'done',    page: 'P5' },
    { m: 'GET',    p: '/actuator/health',            use: '健康检查',                                auth: '无', st: 'done',    page: 'P6' },
    { m: 'GET',    p: '/actuator/info',              use: '应用信息',                                auth: '无', st: 'partial', page: 'P6', note: '未配置内容，可能空对象' },
    { m: 'GET',    p: '/actuator/metrics',           use: '指标清单',                                auth: '无', st: 'done',    page: 'P6' },
    { m: 'GET',    p: '/actuator/prometheus',        use: 'Prometheus 抓取',                         auth: '无', st: 'partial', page: 'P6', note: '配置暴露但缺 micrometer-registry-prometheus ⇒ 实际 404（§11-7）' },
    { m: 'GET',    p: '/admin/balance',              use: '预算余额查询',                            auth: '无', st: 'new',     page: 'P7', note: 'BudgetService.getBalance() 存在但无调用方' },
    { m: 'POST',   p: '/admin/budget/reset',         use: '重置当日预算',                            auth: '无', st: 'new',     page: 'P7' },
    { m: 'GET',    p: '/admin/bid-log',              use: '竞价明细分页查询',                        auth: '无', st: 'new',     page: 'P9' },
    { m: 'GET',    p: '/admin/billing-events',       use: '计费流水查询',                            auth: '无', st: 'new',     page: 'P8' },
    { m: 'GET',    p: '/admin/recon',                use: '对账差异',                                auth: '无', st: 'new',     page: 'P8' },
    { m: 'GET',    p: '/admin/stats/hourly',         use: '小时大盘',                                auth: '无', st: 'new',     page: 'P10' },
    { m: 'GET',    p: '/admin/kafka/counts',         use: '三组落库计数',                            auth: '无', st: 'new',     page: 'P5' },
    { m: 'GET',    p: '/admin/breaker',              use: '熔断器状态',                              auth: '无', st: 'new',     page: 'P11' },
    { m: 'GET',    p: '/admin/targeting/values',     use: '定向候选值字典',                          auth: '无', st: 'new',     page: 'P3', note: 'AdMapper SQL 已写好，无调用方' }
  ];

  /* ------------------------------------------------------------------
   * 5. 错误码字典（需求文档 §7 表尾，GlobalExceptionHandler.java:44-91）
   * ---------------------------------------------------------------- */
  const ERRORS = [
    { http: 400, code: 400, msg: '<field> <约束文案>（分号拼接）', when: '@Valid 失败（body 或 query 绑定）', src: 'GlobalExceptionHandler:50-57' },
    { http: 400, code: 400, msg: '请求体缺失或格式非法', when: '非法 JSON', src: ':59-63' },
    { http: 400, code: 400, msg: '缺少必要参数 <name>', when: '缺 @RequestParam，如 lag 不带 group', src: ':65-70' },
    { http: 400, code: 400, msg: '参数 <name> 类型非法', when: '类型不匹配', src: ':72-77' },
    { http: 400, code: 400, msg: '业务文案', when: 'BizException.badRequest（如 targets 为空）', src: 'BizException:33-35' },
    { http: 404, code: 404, msg: '广告不存在: id=<id>', when: 'BizException.notFound', src: 'AdAdminService:161-163' },
    { http: 405, code: 405, msg: '不支持的请求方法 <METHOD>', when: '如 GET 调 /bid', src: 'GlobalExceptionHandler:79-84' },
    { http: 409, code: 409, msg: '业务文案', when: 'BizException.conflict —— 当前代码无抛出点，前端可保留映射', src: 'BizException:37-40' },
    { http: 500, code: 500, msg: '服务内部错误', when: '其他未捕获异常（细节只进日志）', src: ':86-91' }
  ];

  /* ------------------------------------------------------------------
   * 6. seed-demo.sql 数据复现（需求文档 附录 C）
   *    公式逐条对应 sql/seed-demo.sql 行号，与 docs/verify_seed_demo_distribution.py 同源
   * ---------------------------------------------------------------- */
  const SEED = (() => {
    const REG = ['110000', '310000', '440100', '510100', '330100'];
    const AGE = ['18-24', '25-30', '31-40', '41-50'];      // seed 版 4 桶（≠ 代码 7 桶，§11-2）
    const SEX = ['male', 'female'];
    const CAT = ['news', 'game', 'edu', 'finance', 'ecom', 'travel', 'auto', 'health'];
    const BUD = [1000.00, 5000.00, 10000.00, 50000.00, 100000.00];
    const INT = ['数码科技', '游戏', '教育', '电商', '旅游'];
    const rows = [];
    for (let n = 1; n <= 200; n++) {
      rows.push({
        id: n,
        advertiserId: (n % 50) + 1,                      // seed-demo.sql:51
        region: REG[n % 5],                              // :75
        ageBucket: AGE[Math.floor(n / 5) % 4],           // :83
        gender: SEX[Math.floor(n / 20) % 2],             // :91
        interest: INT[Math.floor(n / 40) % 5],           // :99
        categoryCode: CAT[n % 8],                        // :54
        bid: +(0.50 + (n % 20) * 0.10).toFixed(4),       // :55
        dailyBudget: BUD[n % 5],                         // :56
        status: 1                                        // :57
      });
    }
    const groups = {};
    rows.forEach(r => {
      const k = r.region + '|' + r.ageBucket + '|' + r.gender;
      (groups[k] = groups[k] || []).push(r);
    });
    // 实测结论（附录 C）：同三元组内 5 条候选的 category / bid / budget 完全相同
    const cheatSheet = Object.keys(groups).sort().map(k => {
      const [region, ageBucket, gender] = k.split('|');
      const g = groups[k];
      const code = gender === 'male' ? 1 : 2;
      const reachable = ENUMS.ageBuckets.indexOf(ageBucket) >= 0;   // 31-40/41-50 不可达
      return {
        region, ageBucket, genderCode: code, gender,
        cnt: g.length,
        category: Array.from(new Set(g.map(x => x.categoryCode))).join(','),
        bid: g[0].bid, dailyBudget: g[0].dailyBudget,
        reachable,
        degenerate: new Set(g.map(x => x.bid)).size === 1            // 二价退化（§11-2c）
      };
    });
    return { rows, groups, cheatSheet, REG, CAT, BUD };
  })();

  /* ------------------------------------------------------------------
   * 7. 管理端列表 mock（字段 = entity/Ad.java:18-43，10 列不多不少）
   * ---------------------------------------------------------------- */
  const ADS = [
    { id: 165, advertiserId: 16, title: '创意标题-165', creativeUrl: 'https://cdn.example.com/creative/165.jpg', categoryCode: 'travel', bid: 1.5000, dailyBudget: 1000.00, status: 1, createdAt: '2026-11-01 09:12:04', updatedAt: '2026-11-03 07:55:12' },
    { id: 125, advertiserId: 26, title: '创意标题-125', creativeUrl: 'https://cdn.example.com/creative/125.jpg', categoryCode: 'travel', bid: 1.5000, dailyBudget: 1000.00, status: 1, createdAt: '2026-11-01 09:12:04', updatedAt: '2026-11-01 09:12:04' },
    { id: 85,  advertiserId: 36, title: '创意标题-85',  creativeUrl: 'https://cdn.example.com/creative/85.jpg',  categoryCode: 'travel', bid: 1.5000, dailyBudget: 1000.00, status: 3, createdAt: '2026-10-30 21:03:11', updatedAt: '2026-11-03 08:02:41' },
    { id: 45,  advertiserId: 46, title: '创意标题-45',  creativeUrl: 'https://cdn.example.com/creative/45.jpg',  categoryCode: 'travel', bid: 1.5000, dailyBudget: 1000.00, status: 2, createdAt: '2026-10-30 21:03:11', updatedAt: '2026-11-02 18:20:00' },
    { id: 199, advertiserId: 50, title: '创意标题-199', creativeUrl: 'https://cdn.example.com/creative/199.jpg', categoryCode: 'health', bid: 2.4000, dailyBudget: 100000.00, status: 1, createdAt: '2026-10-29 14:41:52', updatedAt: '2026-10-29 14:41:52' },
    { id: 12,  advertiserId: 13, title: '创意标题-12',  creativeUrl: 'https://cdn.example.com/creative/12.jpg',  categoryCode: 'finance', bid: 1.7000, dailyBudget: 100000.00, status: 1, createdAt: '2026-10-29 14:41:52', updatedAt: '2026-11-02 10:00:09' }
  ];

  // 详情 = { ad, targets }（AdAdminService:75-81 + AdMapper.xml:163-168 按 dimType,dimValue 升序）
  const AD_DETAIL = {
    ad: { id: 85, advertiserId: 36, title: '创意标题-85', creativeUrl: 'https://cdn.example.com/creative/85.jpg', categoryCode: 'travel', bid: 1.5000, dailyBudget: 1000.00, status: 3, createdAt: '2026-10-30 21:03:11', updatedAt: '2026-11-03 08:02:41' },
    targets: [
      { dimType: 1, dimValue: '110000' },
      { dimType: 2, dimValue: '31-35' },
      { dimType: 3, dimValue: 'male' },
      { dimType: 4, dimValue: '数码科技' }
    ]
  };

  /* ------------------------------------------------------------------
   * 8. 竞价模拟场景（响应结构 = BidRequest.Result:50-70，逐字段可追溯）
   *    ⚠️ 每个场景是手工编排的 mock 响应，覆盖 §4.6「7 个失败出口」
   * ---------------------------------------------------------------- */
  const BID_SCENARIOS = [
    {
      key: 'normal', label: '正常胜出（二价）', st: 'done',
      req: { slotCode: 'slot-01', region: '310000', age: 27, gender: 1, categoryCode: 'auto' },
      resp: {
        requestId: '7f3c1a90b6d24e0f8a1c55d92e7b4301', hasAd: true, fallback: false, priceMode: 1,
        payPrice: 1.1100, candidateCnt: 6, matchCnt: 6,
        winner: { adId: 12, advertiserId: 13, title: '数码星辰5G旗舰机', categoryCode: 'auto', bid: 2.3500 },
        cost: null,
        topCandidates: [
          { adId: 12,  advertiserId: 13, title: '数码星辰5G旗舰机',   categoryCode: 'auto', bid: 2.3500 },
          { adId: 110, advertiserId: 11, title: '云栖智行新能源轿车', categoryCode: 'auto', bid: 1.1000 },
          { adId: 88,  advertiserId: 39, title: '极风轮胎焕新季',     categoryCode: 'auto', bid: 0.9500 },
          { adId: 61,  advertiserId: 12, title: '城配物流整车直租',   categoryCode: 'auto', bid: 0.8000 },
          { adId: 47,  advertiserId: 47, title: '车载香氛双十一',     categoryCode: 'auto', bid: 0.6600 },
          { adId: 23,  advertiserId: 24, title: '自驾周边游年卡',     categoryCode: 'auto', bid: 0.5200 }
        ]
      },
      wallMs: 41,
      note: '出价长尾，二价折扣可演示。数据形态取自 tools/gen_ad_data.py（对数正态长尾，:22 候选 P50=138）；seed-demo 下折扣恒为 0，见 §11-2c。'
    },
    {
      key: 'nocand', label: '候选为空 → 兜底（S2）', st: 'done',
      req: { slotCode: 'slot-01', region: '999999', age: 28, gender: 1, categoryCode: 'travel' },
      resp: {
        requestId: '2b91f4d07ac34b52ae180d6f91cc3312', hasAd: true, fallback: true, priceMode: 2, payPrice: null,
        candidateCnt: 0, matchCnt: 0,
        winner: { adId: 999999, advertiserId: 0, title: '兜底保底广告', categoryCode: 'mobile', bid: 0.0100 },
        topCandidates: [], cost: null
      },
      wallMs: 24,
      note: 'BidService:169-173；bench_fallback.py:25 的 S2 场景就是 region 填 999999。兜底 adId=999999 不在 ad 表（FR-G12），禁止跳详情。'
    },
    {
      key: 'exhausted', label: '预算全耗尽 → 兜底 + 后台标 status=3', st: 'done',
      req: { slotCode: 'slot-01', region: '110000', age: 28, gender: 1, categoryCode: 'travel' },
      resp: {
        requestId: 'c04a77e15bd8490f82cc1a5f3e290713', hasAd: true, fallback: true, priceMode: 2, payPrice: null,
        candidateCnt: 0, matchCnt: 0,
        winner: { adId: 999999, advertiserId: 0, title: '兜底保底广告', categoryCode: 'mobile', bid: 0.0100 },
        topCandidates: [], cost: null
      },
      wallMs: 63,
      note: '出口 #6（BidService:254-258）。扣减失败候选进 ExhaustedBuffer，后台 UPDATE ad SET status=3 WHERE status=1 AND id IN(...)。'
    },
    {
      key: 'breaker', label: 'DB 熔断短路（未触达依赖）', st: 'done',
      req: { slotCode: 'slot-01', region: '440100', age: 33, gender: 2, categoryCode: 'finance' },
      resp: {
        requestId: 'ee10b28734c94a76b5f80d2197cc9a14', hasAd: true, fallback: true, priceMode: 2, payPrice: null,
        candidateCnt: 0, matchCnt: 0,
        winner: { adId: 999999, advertiserId: 0, title: '兜底保底广告', categoryCode: 'mobile', bid: 0.0100 },
        topCandidates: [], cost: null
      },
      wallMs: 9,
      note: '出口 #2（BidService:364-367）。wallMs 极小是熔断开闸的特征——根本没打 DB。'
    },
    {
      key: 'timeout', label: 'DB 慢查询超时（S4）', st: 'done',
      req: { slotCode: 'slot-01', region: '510100', age: 45, gender: 1, categoryCode: 'edu' },
      resp: {
        requestId: '41d8a6c2f05e47b9b3a1e8d76c2f0b15', hasAd: true, fallback: true, priceMode: 2, payPrice: null,
        candidateCnt: 0, matchCnt: 0,
        winner: { adId: 999999, advertiserId: 0, title: '兜底保底广告', categoryCode: 'mobile', bid: 0.0100 },
        topCandidates: [], cost: null
      },
      wallMs: 812,
      note: '出口 #3。MAX_EXECUTION_TIME(800) 服务端中断 → error 3024 → 记一次 DB 失败喂熔断（AdMapper.xml:23-27）。'
    },
    {
      key: 'noFallback', label: '兜底关闭 → 真空广告（A/B 对照组）', st: 'partial',
      req: { slotCode: 'slot-01', region: '999999', age: 28, gender: 1 },
      resp: {
        requestId: '9a2b4c6d8e0f1a3b5c7d9e1f3a5b7c9d', hasAd: false, fallback: false, priceMode: 2, payPrice: null,
        candidateCnt: 0, matchCnt: 0, winner: null, topCandidates: [], cost: null
      },
      wallMs: 18,
      note: 'rtb.fallback.enabled=false（BidService:379-389）。⚠️ §11-1：此时事件 adId=null 会撞 ad_freq.ad_id NOT NULL ⇒ 消费组无限重投卡死。'
    },
    {
      key: 'invalid', label: '入参校验失败 400', st: 'done',
      req: { slotCode: '', region: '110000', age: 999, gender: 7 },
      resp: null, http: 400,
      err: { code: 400, msg: 'slotCode 不能为空; age 应在 0~120 之间; gender 只能为 0/1/2' },
      wallMs: null,
      note: 'BidFlowTest:100-120 断言的就是这个形态（code=400 且 msg 含字段名，可直接回填表单）。'
    }
  ];

  /* ------------------------------------------------------------------
   * 9. 竞价明细 mock（列 = bid_log 19 字段；filter_cost/sort_cost 恒 0，FR-F9）
   * ---------------------------------------------------------------- */
  const BID_LOG = [
    { requestId: '7f3c…4301', bidAt: '2026-11-03 08:02:41.213', slotCode: 'slot-01', region: '310000', age: 27, gender: 1, interests: '', candidateCnt: 6, matchCnt: 6, hasAd: 1, adId: 12, advertiserId: 13, winBid: 2.3500, payPrice: 1.1100, costMs: 38, candidateCost: 21, filterCost: 0, sortCost: 0, billCost: 3 },
    { requestId: '2b91…3312', bidAt: '2026-11-03 08:02:40.977', slotCode: 'slot-01', region: '999999', age: 28, gender: 1, interests: '', candidateCnt: 0, matchCnt: 0, hasAd: 1, adId: 999999, advertiserId: 0, winBid: 0.0100, payPrice: null, costMs: 22, candidateCost: 14, filterCost: 0, sortCost: 0, billCost: 0 },
    { requestId: '41d8…0b15', bidAt: '2026-11-03 08:01:12.554', slotCode: 'slot-09', region: '510100', age: 45, gender: 1, interests: '游戏', candidateCnt: 0, matchCnt: 0, hasAd: 1, adId: 999999, advertiserId: 0, winBid: 0.0100, payPrice: null, costMs: 809, candidateCost: 801, filterCost: 0, sortCost: 0, billCost: 0 },
    { requestId: 'c04a…0713', bidAt: '2026-11-03 07:58:03.112', slotCode: 'slot-01', region: '110000', age: 28, gender: 1, interests: '', candidateCnt: 0, matchCnt: 0, hasAd: 1, adId: 999999, advertiserId: 0, winBid: 0.0100, payPrice: null, costMs: 61, candidateCost: 19, filterCost: 0, sortCost: 0, billCost: 34 },
    { requestId: 'ee10…9a14', bidAt: '2026-11-03 07:57:44.001', slotCode: 'slot-02', region: '440100', age: 33, gender: 2, interests: '', candidateCnt: 0, matchCnt: 0, hasAd: 1, adId: 999999, advertiserId: 0, winBid: 0.0100, payPrice: null, costMs: 7, candidateCost: 0, filterCost: 0, sortCost: 0, billCost: 0 },
    { requestId: 'aa51…7c02', bidAt: '2026-11-03 07:55:19.340', slotCode: 'slot-01', region: '330100', age: 22, gender: 2, interests: '电商', candidateCnt: 138, matchCnt: 138, hasAd: 1, adId: 304512, advertiserId: 8871, winBid: 0.4100, payPrice: 0.4000, costMs: 126, candidateCost: 71, filterCost: 0, sortCost: 0, billCost: 12 }
  ];

  /* ------------------------------------------------------------------
   * 9b. 明细查询的时间窗锚点（mock 场景专用约定）
   *     需求文档 §6.2 P9 建议默认「近 1 小时」，但本 mock 的 bidAt 是<b>固定历史时刻</b>；
   *     若按访问者本机时钟计算窗口，会一条不剩 ⇒ 演示必须<b>以数据最新行为锚点</b>。
   *     真实环境应改回本机时钟锚点（后端 bid_at 为 DATETIME(3)，服务端时区 Asia/Shanghai）。
   * ---------------------------------------------------------------- */
  const BID_LOG_META = {
    anchorField: 'bidAt',
    anchor: BID_LOG.map(function (r) { return r.bidAt; }).sort().reverse()[0],
    anchorNote: 'mock 场景以数据最新行为窗口锚点；真实环境以本机时钟为锚点',
    defaultWindowHours: 1
  };

  /* ------------------------------------------------------------------
   * 10. 小时大盘 mock（结构 = bid_stat_hourly: stat_hour/ad_id/impressions/spend）
   * ---------------------------------------------------------------- */
  const HOURLY = {
    hours: ['02:00','03:00','04:00','05:00','06:00','07:00','08:00','09:00','10:00','11:00','12:00','13:00'],
    impressions: [412, 318, 260, 244, 388, 605, 934, 1102, 968, 851, 776, 690],
    spend:       [182.40, 141.05, 112.30, 108.72, 173.66, 268.41, 415.09, 489.72, 431.16, 376.20, 344.85, 302.17],
    fallbackShare: [8, 6, 5, 7, 9, 11, 14, 12, 10, 9, 8, 7]
  };

  /* ------------------------------------------------------------------
   * 11. 计费事件 / 对账 mock（结构 = billing_event:128-135）
   *     ts 与后端一致：BIGINT 的 epoch 毫秒（all-schema.sql:133）
   *     tsText 是预格式化的 Asia/Shanghai 展示串 —— 真实环境应由前端
   *     new Date(ts) 本地化，且服务端 JDBC serverTimezone 已设为该时区
   *     （application.yml:24），跨时区部署时展示值会随浏览器时区变化。
   * ---------------------------------------------------------------- */
  const BILLING_RAW = [
    { eventId: '9d1f…4a01', adId: 12,     advertiserId: 13,   payPrice: 1.1100, ts: 1793664161213, kind: '正常' },
    { eventId: '9d1f…4a02', adId: 304512, advertiserId: 8871, payPrice: 0.4000, ts: 1793663719340, kind: '正常' },
    { eventId: '9d1f…4a03', adId: 999999, advertiserId: 0,    payPrice: null,   ts: 1793664160977, kind: '兜底（不计费）' },
    { eventId: '9d1f…4a04', adId: 999999, advertiserId: 0,    payPrice: null,   ts: 1793663864001, kind: '兜底（不计费）' },
    { eventId: '9d1f…4a05', adId: 88,     advertiserId: 39,   payPrice: 0.8600, ts: 1793662862556, kind: '正常' }
  ];
  const BILLING = BILLING_RAW.map(function (b) {
    return Object.assign({}, b, { tsText: fmtCn(b.ts) });
  });
  /** epoch ms → 'yyyy-MM-dd HH:mm:ss.SSS'（Asia/Shanghai，固定偏移，不依赖浏览器时区） */
  function fmtCn(ms) {
    const d = new Date(ms + 8 * 3600 * 1000);
    const p = function (n, w) { return String(n).padStart(w || 2, '0'); };
    return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate()) + ' ' +
      p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()) + ':' + p(d.getUTCSeconds()) + '.' + p(d.getUTCMilliseconds(), 3);
  }
  const RECON = {
    // 对账口径来源：需求文档 FR-H4（数据库设计说明.md:139-145）
    rules: [
      '「SUM(消耗) > 日预算」的广告数 = 0',
      'Redis spent:{adId}:{今日} / 100 = SUM(billing_event.pay_price)',
      '统计须排除 pay_price IS NULL 或 advertiser_id = 0（兜底事件）——FR-H6'
    ],
    rows: [
      { adId: 12,     advertiserId: 13,   budget: 100000.00, redisSpent: 412.77,  billingSum: 412.77,  diff: 0.00, ok: true },
      { adId: 304512, advertiserId: 8871, budget: 100.00,    redisSpent: 96.40,   billingSum: 96.40,   diff: 0.00, ok: true },
      { adId: 85,     advertiserId: 36,   budget: 1000.00,   redisSpent: 1000.00, billingSum: 1000.00, diff: 0.00, ok: true, note: '已被标 status=3' },
      { adId: 999999, advertiserId: 0,    budget: null,      redisSpent: 0,       billingSum: null,    diff: null, ok: null, note: '兜底广告：不计费，应剔除' }
    ]
  };

  /* ------------------------------------------------------------------
   * 12. 预算看板 mock（Redis key 与单位来自 BudgetService:83-89,165）
   * ---------------------------------------------------------------- */
  const BUDGET = {
    date: '20261103',
    /**
     * 需求文档 §6.2 P7 要求每行含「已竞次数」，但<b>后端没有任何数据源能给出它</b>：
     *   · bid_stat_hourly.impressions 是「曝光/胜出计数」，不是竞价请求次数；
     *   · ad_freq.cnt 同为曝光维度且已简化为按 ad_id 聚合（FR-E11）；
     *   · bid_log 里有 candidate_cnt 但没有「按广告维度的被竞次数」，且该表可丢（FR-F1~F2）。
     * ⇒ 原型一律<b>不伪造</b>该列，用本标记驱动「数据源缺失」提示。
     */
    metricsGap: {
      bidCnt: {
        label: '已竞次数', state: 'new',
        why: '后端无此数据源：impressions / ad_freq.cnt 均为曝光口径，bid_log 明细又可丢，均不等于「该广告被检索并参与计价的次数」',
        fix: '需新增按 ad_id 聚合的竞价参与计数（可由 hourly-preagg 消费组扩一列 bid_cnt 得到）'
      }
    },
    rows: [
      { adId: 12,     budgetKey: 'budget:12:20261103',     remain: 99587.23, spentKey: 'spent:12:20261103',   spent: 412.77,  dailyBudget: 100000.00, status: 1, ttl: '2 天（172800s）' },
      { adId: 304512, budgetKey: 'budget:304512:20261103', remain: 3.60,     spentKey: 'spent:304512:20261103', spent: 96.40,  dailyBudget: 100.00,   status: 1, ttl: '2 天' },
      { adId: 85,     budgetKey: 'budget:85:20261103',     remain: 0.00,     spentKey: 'spent:85:20261103',   spent: 1000.00, dailyBudget: 1000.00,  status: 3, ttl: '2 天' },
      { adId: 900011, budgetKey: 'budget:900011:20261103', remain: 0.00,     spentKey: 'spent:900011:20261103', spent: 1.00,   dailyBudget: 0.01,     status: 3, ttl: '2 天', note: '测试夹具 900011（test-fixtures.sql:20）' }
    ],
    lua: [
      "local bal = redis.call('GET', KEYS[1])",
      "if not bal then",
      "  bal = ARGV[2]",
      "  redis.call('SET', KEYS[1], bal)",
      "  redis.call('SET', KEYS[2], 0)",
      "end",
      "local amt = tonumber(ARGV[1])",
      "local remain = tonumber(bal)",
      "if remain < amt then",
      "  return 0",
      "end",
      "redis.call('DECRBY', KEYS[1], amt)",
      "redis.call('INCRBY', KEYS[2], amt)",
      "return 1"
    ]
  };

  /* ------------------------------------------------------------------
   * 13. Kafka 旁路 mock（结构 = ConsumerAdminController:81-87）
   * ---------------------------------------------------------------- */
  const KAFKA = {
    topic: 'bid_event', partitions: 3, replicas: 1,
    acks: 'all', idempotence: true, retries: 3, ackMode: 'manual_immediate', maxPoll: 500,
    /** 轮询间隔：需求文档 §6.2 P5 的建议值，非后端配置 */
    pollMs: 2000,
    /**
     * lag 告警阈值：需求文档与代码中<b>都不存在</b>此值 ⇒ 属【建议新增·产品待定】。
     * 原型仅用它做「健康 / 积压」的色彩区分，页面必须显式标注这是产品决策项而非既有规则。
     */
    lagAlertThreshold: 1000,
    lagNormal: [
      { topic: 'bid_event', partition: 0, committed: 18240, end: 18254, lag: 14 },
      { topic: 'bid_event', partition: 1, committed: 18108, end: 18119, lag: 11 },
      { topic: 'bid_event', partition: 2, committed: 17992, end: 18004, lag: 12 }
    ],
    lagPaused: [
      { topic: 'bid_event', partition: 0, committed: 18254, end: 21480, lag: 3226 },
      { topic: 'bid_event', partition: 1, committed: 18119, end: 21302, lag: 3183 },
      { topic: 'bid_event', partition: 2, committed: 18004, end: 21174, lag: 3170 }
    ],
    counts: { billingEvent: 41362, bidStatHourly: 1180, adFreq: 2913, processedByGroup: [
      { grp: 'billing-recon', rows: 41362 }, { grp: 'hourly-preagg', rows: 41362 }, { grp: 'freq-antifraud', rows: 41362 }
    ]},
    buffers: [
      { name: 'bid-detail-flusher', cap: 10000, batch: 500, flushMs: 200, dropped: 0, flushed: 41362, lossy: '可丢可采样' },
      { name: 'ad-exhausted-flusher', cap: 10000, batch: 100, flushMs: 50, dropped: 0, flushed: 1180, lossy: '可丢 + 自愈' }
    ]
  };

  /* ------------------------------------------------------------------
   * 14. 熔断 / 超时 / 兜底（值全部来自 application.yml:111-163 + 代码常量）
   * ---------------------------------------------------------------- */
  const RESILIENCE = {
    breaker: [
      { resource: 'rtb:db:candidates', impl: 'sentinel', state: 'CLOSED',   slow: 800, wraps: 'AdMapper#findCandidates', metric: '慢调用比例 > 0.5 · 窗口 1000ms · 最小请求数 5', src: 'application.yml:137 + SentinelRuleConfig:90-99' },
      { resource: 'rtb:redis:budget',  impl: 'sentinel', state: 'CLOSED',   slow: 100, wraps: 'BudgetService#deduct',    metric: '同上', src: 'application.yml:139' },
      { resource: 'rtb:db:candidates', impl: 'sentinel', state: 'OPEN',     slow: 800, wraps: 'AdMapper#findCandidates', metric: 'S4 演练中：DB RT 打满 800ms ⇒ 慢调用比例越 0.5 开闸，冷却 5s', src: 'bench_fallback.py:27', alarm: true },
      { resource: 'rtb:redis:budget',  impl: 'sentinel', state: 'HALF_OPEN',slow: 100, wraps: 'BudgetService#deduct',    metric: '冷却到期放 1 个探活；成功即 CLOSED', src: 'CircuitBreaker:14-16', alarm: true }
    ],
    /**
     * 超时链条。ms = 数值化耗时（毫秒），供相对长度条与 deadline 参考线共用；
     * 注意 800ms 与 1s 是<b>同一次检索的两道闸门</b>（服务端 hint 先命中、客户端 MyBatis 兜底），
     * 不是串联相加。
     */
    timeouts: [
      { layer: '链路总预算',    ms: 1000, value: '1000 ms', role: 'deadline', how: 'deadline = 入链 + rtb.timeout.total-ms，超期即兜底', src: 'application.yml:118 · BidService:132' },
      { layer: 'DB 服务端',     ms: 800,  value: '800 ms',  how: 'SELECT /*+ MAX_EXECUTION_TIME(800) */，超时 err 3024', src: 'AdMapper.xml:29-30' },
      { layer: 'DB 客户端',     ms: 1000, value: '1 s',     how: 'MyBatis timeout="1"（秒级，最小 1s）', src: 'AdMapper.xml:29' },
      { layer: '其他 SQL 默认', ms: 3000, value: '3 s',     how: 'default-statement-timeout', src: 'application.yml:84' },
      { layer: 'JDBC 网络',     ms: 3000, value: '3000 ms', how: 'socketTimeout / connectTimeout', src: 'application.yml:24' },
      { layer: '连接池借出',    ms: 3000, value: '3000 ms', how: 'hikari.connection-timeout（max-pool 20）', src: 'application.yml:30-32' },
      { layer: 'Redis 命令',    ms: 200,  value: '200 ms',  how: 'spring.data.redis.timeout（Lettuce），池 max-wait 200ms', src: 'application.yml:48-49' }
    ],
    fallbackChain: [
      { level: 1, name: 'Redis fallback:ad', detail: '启动 setIfAbsent 播种 FALLBACK_AD_JSON', src: 'BidService:412-438' },
      { level: 2, name: '静态常量 STATIC_FALLBACK', detail: 'adId 999999 / advertiserId 0 / 兜底保底广告 / mobile / 0.01', src: 'BidService:94,440-448' },
      { level: 3, name: '空结果 hasAd=false', detail: '仅 fallback.enabled=false 时（A/B 对照）', src: 'BidService:379-389' }
    ],
    exits: [
      { no: 1, cond: 'rtb.fallback.force=true',                ev: 'BidService:139-143' },
      { no: 2, cond: 'DB 熔断 OPEN（未触达 DB）',               ev: 'BidService:364-367' },
      { no: 3, cond: 'DB 超时 800ms / SQL 异常',                ev: 'BidService:368-373' },
      { no: 4, cond: '候选集为空',                              ev: 'BidService:169-173' },
      { no: 5, cond: 'Redis 熔断 OPEN（放弃全部候选）',          ev: 'BidService:217-220' },
      { no: 6, cond: '全部候选余额不足',                        ev: 'BidService:234-258' },
      { no: 7, cond: '计费循环超 deadline',                     ev: 'BidService:200-202' }
    ],
    faultScenarios: [
      { key: 'S1', name: '正常', how: '服务默认参数', mode: 'normal', action: 'none' },
      { key: 'S2', name: '候选为空', how: 'region 填 999999', mode: 'nocand', action: 'request' },
      { key: 'S3', name: 'Redis 不可达', how: '--spring.data.redis.port=6399', mode: 'normal', action: 'restart' },
      { key: 'S4', name: 'DB 慢查询', how: 'ALTER TABLE ad_target DROP INDEX idx_dim_lookup', mode: 'normal', action: 'ddl' }
    ]
  };

  /* ------------------------------------------------------------------
   * 15. 配置与种子数据（application.yml + docker-compose + SQL）
   * ---------------------------------------------------------------- */
  const SYSTEM = {
    config: [
      { k: 'rtb.timeout.total-ms', v: '1000', note: '链路 SLA 闸门' },
      { k: 'rtb.circuit-breaker.impl', v: 'sentinel', note: '可切 local（自写熔断器，A/B 对照基线）' },
      { k: 'rtb.circuit-breaker.cooldown-ms', v: '5000', note: 'Sentinel timeWindow 只吃秒 → 5s' },
      { k: 'rtb.circuit-breaker.slow-ratio', v: '0.5', note: '慢调用比例阈值' },
      { k: 'rtb.circuit-breaker.min-request-amount', v: '5', note: '样本不足不误开闸' },
      { k: 'rtb.circuit-breaker.stat-interval-ms', v: '1000', note: '统计窗口' },
      { k: 'rtb.circuit-breaker.db-slow-rt-ms', v: '800', note: '与 MAX_EXECUTION_TIME 对齐（200 会误开闸 → 96% 被短路）' },
      { k: 'rtb.circuit-breaker.redis-slow-rt-ms', v: '100', note: '须显著小于 Redis 200ms' },
      { k: 'rtb.circuit-breaker.failure-threshold', v: '5', note: '仅 local 实现使用' },
      { k: 'rtb.fallback.enabled', v: 'true', note: 'false = A/B 对照组（⚠️ §11-1 卡死风险）' },
      { k: 'rtb.fallback.force', v: 'false', note: 'true = 复现依赖全面故障' },
      { k: 'rtb.detail.sync-insert', v: 'false', note: 'true = 退化 M1 基线同步单条 INSERT' },
      { k: 'rtb.kafka.topic', v: 'bid_event', note: 'partitions=3, replicas=1' },
      { k: 'rtb.budget.key-ttl-seconds', v: '172800', note: '预热播种 TTL（2 天）' },
      { k: 'rtb.budget.cleanup.retention-days', v: '2', note: '保留今天 + 昨天' },
      { k: 'rtb.budget.cleanup.cron', v: '0 0 1 * * ?', note: '每天 01:00 SCAN + UNLINK' },
      { k: 'rtb.min-increment', v: '0.01（默认值）', note: '⚠️ application.yml 未定义，靠 @Value 默认（§11-8）' },
      { k: 'server.tomcat.threads.max', v: '200', note: 'min-spare 20 · accept-count 200 · max-connections 8192' },
      { k: 'spring.datasource.hikari.maximum-pool-size', v: '20', note: 'leak-detection-threshold 5000' },
      { k: 'spring.data.redis.lettuce.pool.max-active', v: '32', note: 'max-idle 16 · min-idle 4' }
    ],
    /**
     * 配置分组。分组关系由 application.yml 的 <code>rtb.*</code> 层级决定，是<b>事实</b>而非展示偏好，
     * 故在此单点定义；页面用 CONFIG_GROUPS 的顺序渲染，不要再各自用键名前缀猜。
     */
    configGroupOf: function (key) {
      if (/^rtb\.timeout\./.test(key)) return 'timeout';
      if (/^rtb\.circuit-breaker\./.test(key)) return 'breaker';
      if (/^rtb\.fallback\./.test(key)) return 'fallback';
      if (/^rtb\.detail\./.test(key)) return 'detail';
      if (/^rtb\.kafka\./.test(key)) return 'kafka';
      if (/^rtb\.budget\./.test(key)) return 'budget';
      if (/^rtb\./.test(key)) return 'rtb-other';
      if (/^server\./.test(key)) return 'server';
      if (/^spring\./.test(key)) return 'spring';
      return 'other';
    },
    CONFIG_GROUPS: [
      { k: 'timeout',     label: '超时预算',     ev: 'application.yml:117-118' },
      { k: 'breaker',     label: '熔断（Sentinel）', ev: 'application.yml:119-139' },
      { k: 'fallback',    label: '兜底与 A/B 开关', ev: 'application.yml:140-146' },
      { k: 'detail',      label: '明细写入',     ev: 'application.yml:147-150' },
      { k: 'kafka',       label: 'Kafka 主题',   ev: 'application.yml:151-153' },
      { k: 'budget',      label: '预算与清理',   ev: 'application.yml:154-163' },
      { k: 'rtb-other',   label: '其他 rtb.*（未写进 yml）', ev: 'BidService:67 @Value 默认值' },
      { k: 'server',      label: 'Web 容器',     ev: 'application.yml:1-9' },
      { k: 'spring',      label: '依赖与消费',   ev: 'application.yml:11-74' }
    ],
    seed: [
      { file: 'sql/all-schema.sql', what: '7 张表权威 DDL（含 3 索引）', vol: '—', warn: '含 DROP TABLE，不能跑在有数据的库上' },
      { file: 'sql/seed-demo.sql', what: '轻量演示造数', vol: '200 广告 / 800 定向', warn: '年龄桶与代码不一致（§11-2）；组内 category/bid 恒定（§11-2b/2c）' },
      { file: 'tools/gen_ad_data.py', what: '大规模造数（seed=42 可复现）', vol: '50 万广告 / 643 万定向', warn: '候选 P50=138；需 LOAD DATA LOCAL INFILE，约 3 分钟' },
      { file: 'src/test/resources/test-fixtures.sql', what: '集成测试夹具', vol: '4 广告 / 6 定向', warn: '900001 预算 0.01 用于触发耗尽回写' },
      { file: 'tools/bench_fallback.py', what: '空广告率 A/B 压测', vol: 'S1~S4 四场景', warn: 'A 组需 fallback.enabled=false（⚠️ §11-1）' }
    ],
    middleware: [
      { c: 'rtb2-mysql', img: 'mysql:8.0', key: 'local-infile=1 · buffer-pool 512M · flush-log-at-trx-commit=2 · slow-query-log(0.1s) · max-connections 500', risk: '空密码 + MYSQL_ROOT_HOST=%' },
      { c: 'rtb2-redis', img: 'redis:7-alpine', key: 'appendonly no · save "" · maxmemory 512mb · noeviction', risk: 'noeviction ⇒ 内存满即写被拒，必须靠定时清理 key' },
      { c: 'rtb2-kafka', img: 'apache/kafka:3.7.0', key: 'KRaft 单节点 · ADVERTISED_LISTENERS=localhost:9092 · RF=1 · minISR=1', risk: '单节点副本=1，非生产级容错' }
    ],
    security: [
      { item: '身份认证', state: 'new', detail: '无 spring-boot-starter-security；无拦截器/过滤器（grep 0 命中）⇒ 全部接口匿名可调' },
      { item: '授权 / 数据隔离', state: 'new', detail: 'advertiserId 只是筛选条件，不传即看全量；任何人可改任意广告主的广告' },
      { item: '跨域 CORS', state: 'new', detail: '无 WebMvcConfigurer / @CrossOrigin ⇒ 前后端分离部署会被浏览器拦' },
      { item: 'SQL 注入', state: 'done', detail: 'MyBatis 全量 #{} 参数化；批量用 <foreach>；LIKE 用 CONCAT 参数化' },
      { item: '通配符语义', state: 'partial', detail: 'titleLike 输入的 % 与 _ 会被当通配符（非安全问题，语义偏差）' },
      { item: '错误信息泄漏', state: 'done', detail: '500 统一「服务内部错误」，细节只进日志' },
      { item: '中间件凭据', state: 'partial', detail: '本地演示全部无密码；注释已声明「切勿用于任何非本地环境」' },
      { item: '权限不足状态', state: 'new', detail: '后端不存在 401/403 分支 ⇒ 原型只能以「模拟态」演示，非真实行为' }
    ]
  };

  /* ------------------------------------------------------------------
   * 16. 冲突与待确认（需求文档 §11，评审时必须讲清的坑）
   * ---------------------------------------------------------------- */
  const CONFLICTS = [
    { id: '11-1', level: 'P0', title: 'fallback.enabled=false 会永久卡死消费组', detail: '空广告 ⇒ BidEvent.adId=null，而 ad_freq.ad_id / bid_stat_hourly.ad_id 均 NOT NULL ⇒ 插入报错 ⇒ 不 ack ⇒ 同分区无限重投。bench_fallback.py 的 A 组正是这个模式。', ev: 'BidService:281,379-389 vs all-schema.sql:148,175' },
    { id: '11-2', level: 'P0', title: 'seed 年龄桶与 TargetingMapper 不同名', detail: '代码产 7 桶（含 31-35/36-40/41-45/46-50），seed 灌 4 桶（含 31-40/41-50）⇒ age≥31 恒无候选；gender=0→unknown 命中 0 条。', ev: 'TargetingMapper:21-22,46-50 vs seed-demo.sql:83,91' },
    { id: '11-2b', level: 'P0', title: 'seed 同一三元组内 category/bid/budget 完全相同', detail: 'n 以 40 递增，40%8=40%20=40%5=0 ⇒ 组内恒定。实测 40/40 组；320 种 category 输入中 280 种（87.5%）候选为 0。', ev: 'seed-demo.sql:54-56,63-68 + docs/verify_seed_demo_distribution.py' },
    { id: '11-2c', level: 'P0', title: 'seed 下二价退化成一价（折扣恒 0）', detail: '组内 bid 相同 ⇒ payPrice = min(bid, bid+0.01) = bid。P1 的「二价省了多少」必须显示 0.0000 并解释，否则像坏了。', ev: 'BidService:205-208 + 实测 40/40 组' },
    { id: '11-7', level: 'P1', title: 'P99 主张落不了地', detail: 'pom 注释写「P99 埋点指标出口」，但缺 micrometer-registry-prometheus、无 MeterRegistry、分段耗时埋点已注释 ⇒ /actuator/prometheus 404、Result.cost 恒 null。', ev: 'pom.xml:38 · application.yml:91 · BidService:487-494' },
    { id: '11-11', level: 'P1', title: '4 个 Mapper 方法是死代码', detail: 'countActive / listTargetingValues / countTargetingValues / countHasAd·countAll 全无调用方；注释所称「压测接口」控制器不存在。', ev: 'AdMapper.java:45-69 · BidLogMapper.java:32-37（grep）' },
    { id: '11-10', level: 'P1', title: '「演示页面托管」是空承诺', detail: 'pom 注释称托管演示页，但 src/main/resources 下无 static/、无 templates/。本原型即为此缺口产出。', ev: 'pom.xml:26 + 目录实测' },
    { id: 'Q11', level: 'P1', title: 'age 不传会让整批明细落库失败', detail: 'bid_log.age / gender 均 NOT NULL，但 BidRequest 二者无 @NotNull ⇒ 只传 ageBucket 时 BidLog.age=null ⇒ 该批 batchUpdate 失败、整批丢弃。', ev: 'all-schema.sql:101-102 · BidService:315-316 · BidDetailBuffer:189-200' },
    { id: 'Q14', level: 'P2', title: '演示数据选型待拍板', detail: 'seed 200 条（快但上述 4 条失真）vs gen_ad_data 50 万条（长尾出价可演示二价，导数约 3 分钟）。本原型的 P1 正常场景采用后者形态。', ev: 'docs/requirements-v1-dev.md Q14' }
  ];

  /* ------------------------------------------------------------------
   * 17. 项目级事实（index 概览用；全部可追溯到需求文档统计口径）
   * ---------------------------------------------------------------- */
  const OVERVIEW = {
    stack: ['Java 17', 'Spring Boot 3.2.5', 'MyBatis（手写 SQL）', 'MySQL 8.0', 'Redis 7 + Lua', 'Kafka 3.7 KRaft', 'Sentinel-core 1.8.6', 'Maven'],
    counts: { apiExisting: 14, apiProposed: 9, tables: 7, pages: 11, consumerGroups: 3, breakerResources: 2 },
    tagCounts: { done: 116, partial: 28, new: 35 },   // 需求文档 §5–§7 状态标注实测统计
    pillars: [
      { t: '数据分级', d: '不可丢走 Kafka、可丢走本地有界队列、可自愈走批量回写 —— 按「丢了有没有业务后果」划分，不按性能划分', tag: 'done' },
      { t: '二价拍卖 Vickrey', d: '成交价 = min(胜出价, 次高价 + 0.01)，配合 fall-through 让预算不足的高价者不霸位', tag: 'done' },
      { t: '按依赖分粒度熔断', d: 'DB 与 Redis 各一个 Sentinel 资源，慢调用比例模式，互不牵连；可切自写熔断器出 A/B 数据', tag: 'done' },
      { t: '超时下沉驱动层', d: 'M9 取消应用级线程池：SQL hint 800ms + MyBatis 1s + socketTimeout 3s + Lettuce 200ms', tag: 'done' },
      { t: '证据链方法论 M1…M9', d: '多数配置开关的存在目的是「回退到优化前」以产出 A/B 对照值，不是遗留代码', tag: 'done' },
      { t: '可观测性缺口', d: '无自定义指标、无 P99、队列计数器无出口、熔断状态无查询接口', tag: 'partial' }
    ],
    metrics: [
      { k: '链路 SLA', v: '1000 ms', s: 'done', note: '超过即兜底' },
      { k: 'DB / Redis 超时', v: '800 ms / 200 ms', s: 'done', note: '下沉驱动层' },
      { k: '明细攒批', v: '500 条 或 200 ms', s: 'done', note: '有界队列 1 万' },
      { k: '状态回写', v: '100 条 或 50 ms', s: 'done', note: '批内 Set 去重' },
      { k: 'P99 延迟', v: '—', s: 'new', note: '无埋点，见 §11-7' },
      { k: '实测吞吐 / QPS', v: '—', s: 'new', note: '本会话未压测，不编造数字' }
    ],
    flow: [
      { n: '①', t: '候选检索', d: 'ad JOIN ad_target ×3 · status=1 · ORDER BY bid DESC', tag: 'done' },
      { n: '②', t: '预算预热', d: 'pipeline SETNX + TTL 172800s', tag: 'done' },
      { n: '③', t: '二价计费', d: 'fall-through 逐个 Lua 原子扣减 payPrice', tag: 'done' },
      { n: '④', t: '事件旁路', d: 'Kafka bid_event · acks=all · 3 消费组', tag: 'done' },
      { n: '⑤', t: '明细落库', d: '本地有界队列 500/200ms 批量 INSERT', tag: 'done' }
    ]
  };

  global.MOCK = {
    STATUS, NAV, ENUMS, TABLES, APIS, ERRORS, SEED, ADS, AD_DETAIL,
    BID_SCENARIOS, BID_LOG, BID_LOG_META, HOURLY, BILLING, RECON, BUDGET, KAFKA,
    RESILIENCE, SYSTEM, CONFLICTS, OVERVIEW
  };
})(window);
