/* =====================================================================
   RTB 广告投放平台 · 商业化原型 —— 唯一数据源
   =====================================================================

   ⚠️ 本文件全部数据为**演示用 mock 数据**，原型不请求任何后端接口。

   每块数据用 _src 标注来源：
     REAL     字段名、枚举、校验规则、公式来自后端代码 / 建表脚本 / 配置
     DERIVED  按真实规则现场算出（出价/预算取自 sql/seed-demo.sql 的取模公式）
     MOCK     后端没有数据源，为演示造的假数据（界面必须标 🔴）

   ------------------------------------------------------------------
   多账户演示的口径说明（务必如实讲）
   ------------------------------------------------------------------
   真实 seed 脚本把 ad.advertiser_id 铺成 (n MOD 50)+1，即 50 个广告主。
   本原型为了演示「登录不同账户看到不同计划」，把参与演示的 9 条计划
   收敛归属到 <b>2 个演示账户</b>：
     - 账户归属（advertiserId = 1 / 2）→ MOCK（人为指定）
     - 计划的人群定向组合              → MOCK（为让 4 个演示场景成立而设计）
     - 出价 bid、日预算 dailyBudget     → DERIVED（仍由 seedRow(n) 公式算出）
   后端目前<b>没有登录与归属校验</b>（见需求文档 §7），因此登录态、
   会话、按账户过滤全部是<b>前端模拟</b>，标记为 🔴。

   刻意不造假的两处：点击量/点击率（无回传接口）、账户余额（无钱包表）。
   ===================================================================== */
(function () {
  'use strict';

  /* ---------- 0. 功能状态 ---------- */
  var ST = {
    done:    { key: 'done',    icon: '🟢', label: '已实现' },
    partial: { key: 'partial', icon: '🟡', label: '部分实现' },
    mock:    { key: 'mock',    icon: '🔴', label: 'Mock 占位' }
  };

  /* ---------- 1. 演示账户（🔴 后端无登录接口，纯前端模拟） ---------- */
  var SESSION_KEY = 'rtb_demo_session';
  var ACCOUNTS = [
    { id: 1, name: '星野电商', industry: '电商 / 旅游 / 游戏',
      phone: '13800000001', password: '123456', color: '#2b5ce6',
      desc: '主推女装大促、生鲜与出境游，人群集中在北京 25-40 岁女性' },
    { id: 2, name: '明德数科', industry: '教育 / 金融 / 健康',
      phone: '13900000002', password: '123456', color: '#00a870',
      desc: '投放问诊、信用卡与课程，出价更高，会在同一人群上压过对手' }
  ];
  function accountOf(id) {
    for (var i = 0; i < ACCOUNTS.length; i++) if (ACCOUNTS[i].id === id) return ACCOUNTS[i];
    return { id: 0, name: '兜底保底广告', color: '#86909c', industry: '系统' };
  }

  /* ---------- 2. 枚举（REAL） ---------- */
  var AD_STATUS = {
    1: { label: '投放中', color: 'ok',    st: 'done' },
    2: { label: '已暂停', color: 'plain', st: 'done' },
    3: { label: '预算用尽', color: 'warn', st: 'partial' }
  };
  var REGION_NAME = { '110000': '北京', '310000': '上海', '440100': '广州', '510100': '成都', '330100': '杭州' };
  var REGIONS = ['110000', '310000', '440100', '510100', '330100'];
  var CATEGORY = [
    { code: 'news', name: '资讯' }, { code: 'game', name: '游戏' },
    { code: 'edu', name: '教育' }, { code: 'finance', name: '金融' },
    { code: 'ecom', name: '电商' }, { code: 'travel', name: '旅游' },
    { code: 'auto', name: '汽车' }, { code: 'health', name: '健康' }
  ];
  var AGE_BUCKETS = ['18-24', '25-30', '31-40', '41-50'];
  var GENDER_IN = { 0: '未知', 1: '男', 2: '女' };
  var GENDER_MAP = { 1: 'male', 2: 'female' };
  var SLOT_CODES = [
    { code: 'news_feed_top', name: '资讯信息流·首屏' },
    { code: 'news_feed_mid', name: '资讯信息流·中插' },
    { code: 'splash_01',     name: '开屏' },
    { code: 'banner_bottom', name: '底部通栏' }
  ];
  var BUDGET_TIERS = [1000, 5000, 10000, 50000, 100000];

  var RULES = {
    title:       { max: 128, msg: '计划名称不能为空，长度不超过 128' },
    creativeUrl: { max: 255, msg: '素材地址不能为空，长度不超过 255' },
    bid:         { min: 0.0001, frac: 4, msg: '出价需大于 0，小数最多 4 位' },
    dailyBudget: { min: 1, frac: 2, msg: '日预算不小于 1 元，小数最多 2 位' },
    targets:     { msg: '至少选择 1 个定向条件，否则计划不会被任何流量命中' }
  };

  /* ---------- 3. 造数公式（DERIVED，来自 sql/seed-demo.sql） ---------- */
  function seedRow(n) {
    var cat = CATEGORY[n % 8];
    return {
      id: n,
      advertiserId: (n % 50) + 1,                       // 真实 seed 口径（本原型不用它）
      categoryCode: cat.code, categoryName: cat.name,
      bid: Math.round((0.50 + (n % 20) * 0.10) * 10000) / 10000,
      dailyBudget: BUDGET_TIERS[n % 5]
    };
  }
  function resolveAgeBucket(age, explicit) {
    if (explicit) return explicit;
    var m = [[18, 24, '18-24'], [25, 30, '25-30'], [31, 40, '31-40'], [41, 50, '41-50']];
    for (var i = 0; i < m.length; i++) {
      if (age >= m[i][0] && age <= m[i][1]) return m[i][2];
    }
    return null;
  }

  /* ---------- 4. 计划池（9 条，分属 2 个演示账户） ----------
     出价与日预算 = DERIVED（seedRow 公式）；账户归属与人群组合 = MOCK（为演示设计）
     设计目标：让 4 个竞价场景分别演示「落败 / 低价赢 / 唯一候选 / 无人可投」 */
  var CAMPAIGN_SPEC = [
    /* 账户 1 · 星野电商 */
    { n: 12, adv: 1, name: '618大促-女装主推',   region: '110000', ageBucket: '25-30', gender: 'female', status: 1, costFrac: 0.864, ctr: 0.0241 },
    { n: 4,  adv: 1, name: '生鲜电商-本地生活',   region: '110000', ageBucket: '25-30', gender: 'female', status: 1, costFrac: 0.234, ctr: 0.0246 },
    { n: 13, adv: 1, name: '出境游套餐-暑期',     region: '110000', ageBucket: '31-40', gender: 'female', status: 1, costFrac: 0.250, ctr: 0.0228 },
    { n: 9,  adv: 1, name: '暑期手游首发',        region: '310000', ageBucket: '18-24', gender: 'female', status: 1, costFrac: 0.413, ctr: 0.0240 },
    /* 账户 2 · 明德数科 */
    { n: 15, adv: 2, name: '在线问诊-品牌曝光',   region: '110000', ageBucket: '25-30', gender: 'female', status: 1, costFrac: 0.780, ctr: 0.0195 },
    { n: 11, adv: 2, name: '信用卡开卡-开屏',     region: '110000', ageBucket: '25-30', gender: 'female', status: 1, costFrac: 0.620, ctr: 0.0212 },
    { n: 2,  adv: 2, name: '少儿编程体验课',      region: '110000', ageBucket: '25-30', gender: 'female', status: 1, costFrac: 0.310, ctr: 0.0255 },
    { n: 10, adv: 2, name: '考研网课-精准人群',   region: '310000', ageBucket: '18-24', gender: 'female', status: 1, costFrac: 0.550, ctr: 0.0208 },
    { n: 3,  adv: 2, name: '基金定投-高净值',     region: '440100', ageBucket: '31-40', gender: 'male',   status: 3, costFrac: 1.000, ctr: 0.0233 }
  ];

  var CAMPAIGNS = {
    _src: '出价/预算 DERIVED；账户归属与人群组合 MOCK',
    rows: CAMPAIGN_SPEC.map(function (s, i) {
      var r = seedRow(s.n);
      var cost = +(r.dailyBudget * s.costFrac).toFixed(2);
      var pv = Math.round(cost / r.bid);                 // 展现量口径 = 广告返回数
      var click = Math.round(pv * s.ctr);
      return {
        id: r.id,
        advertiserId: s.adv,                              // MOCK：演示用归属
        accountName: accountOf(s.adv).name,
        name: s.name,
        categoryCode: r.categoryCode, categoryName: r.categoryName,
        bid: r.bid, dailyBudget: r.dailyBudget,
        creativeUrl: 'https://cdn.example.com/creative/' + r.id + '.jpg',
        region: s.region, regionName: REGION_NAME[s.region],
        ageBucket: s.ageBucket, gender: s.gender,
        status: s.status,
        cost: cost, pv: pv, click: click,
        ctr: +(click / pv * 100).toFixed(2),
        updatedAt: '2026-11-04 0' + (9 + (i % 5)) + ':' + (12 + i * 3),
        targets: [
          { dimType: 1, dimValue: s.region },
          { dimType: 2, dimValue: s.ageBucket },
          { dimType: 3, dimValue: s.gender }
        ]
      };
    }),
    total: 9,
    /* 按账户取计划（对应后端 GET /admin/ad?advertiserId=，🔴 后端尚未做归属校验） */
    forAccount: function (advId) {
      return CAMPAIGNS.rows.filter(function (r) { return r.advertiserId === advId; });
    }
  };

  /* ---------- 5. 竞价引擎（DERIVED：真实跨账户撮合） ----------
     规则对齐后端 BidService + AdMapper.findCandidates：
       · 只有 status=1 的计划参与（WHERE a.status = 1）
       · 按 地域 / 年龄段 / 性别 三维求交；兴趣不参与
       · 类目可选，传了才过滤
       · 出价降序，胜出者 = 第一名，成交价 = min(自身, 次名 + 0.01)
     关键：<b>不按账户过滤</b> —— 二价拍卖必须跨账户竞争 */
  var SIM = {
    _src: '撮合逻辑 DERIVED（对齐后端）；候选出价/预算 DERIVED',
    api: 'POST /bid',
    minIncrement: 0.01,
    presets: [
      { name: '北京 · 25-30 岁 · 女', region: '110000', age: 27, gender: 2, categoryCode: '',
        expect: '5 个候选，星野电商最好的计划会落败' },
      { name: '上海 · 18-24 岁 · 女', region: '310000', age: 21, gender: 2, categoryCode: '',
        expect: '2 个候选，出价高者只多付 1 分钱' },
      { name: '北京 · 31-40 岁 · 女', region: '110000', age: 35, gender: 2, categoryCode: '',
        expect: '唯一候选，按自己的报价收费' },
      { name: '广州 · 31-40 岁 · 男', region: '440100', age: 33, gender: 1, categoryCode: '',
        expect: '0 个候选，返回保底广告且不扣费' }
    ],
    defaultForm: { slotCode: 'news_feed_top', region: '110000', age: 27, gender: 2, categoryCode: '' },

    /* 候选检索：跨全部账户 */
    match: function (f) {
      var bucket = resolveAgeBucket(f.age, null);
      var gender = GENDER_MAP[f.gender];
      return CAMPAIGNS.rows.filter(function (r) {
        if (r.status !== 1) return false;                    // 暂停 / 预算用尽不参与
        if (bucket && r.ageBucket !== bucket) return false;
        if (r.region !== f.region) return false;
        if (r.gender !== gender) return false;
        if (f.categoryCode && r.categoryCode !== f.categoryCode) return false;
        return true;
      }).sort(function (a, b) { return b.bid - a.bid; });
    },

    run: function (f) {
      var pool = SIM.match(f);
      var reqId = 'REQ' + (function () {
        var s = '', hx = '0123456789ABCDEF', seed = (f.region + f.age + f.gender + f.categoryCode).length * 7;
        for (var i = 0; i < 8; i++) s += hx[(seed * (i + 3) + i * 11) % 16];
        return s;
      })();

      /* 无人可投 → 保底广告（对齐 buildFallback：hasAd=1 / priceMode=2 / payPrice=null / 不计费） */
      if (!pool.length) {
        return {
          requestId: reqId, hasAd: true, fallback: true, priceMode: 2,
          payPrice: null, candidateCnt: 0, matchCnt: 0,
          winner: { adId: 999999, advertiserId: 0, name: '兜底保底广告', bid: 0.01 },
          topCandidates: [], winBid: 0.01, secondBid: null, capped: false,
          wallMs: 3
        };
      }

      var cands = pool.map(function (r, i) {
        return {
          rank: i + 1, adId: r.id, advertiserId: r.advertiserId, accountName: r.accountName,
          name: r.name, categoryCode: r.categoryCode, categoryName: r.categoryName,
          bid: r.bid, mine: false
        };
      });
      var w = cands[0];
      var second = cands.length > 1 ? cands[1].bid : w.bid;   // 仅一名候选时次名=自身
      var raw = Math.round((second + SIM.minIncrement) * 10000) / 10000;
      var pay = Math.min(w.bid, raw);
      return {
        requestId: reqId, hasAd: true, fallback: false, priceMode: 1,
        payPrice: pay, candidateCnt: cands.length, matchCnt: cands.length,
        winner: w, topCandidates: cands,
        winBid: w.bid, secondBid: second, capped: raw > w.bid,
        wallMs: 28 + (cands.length * 7) % 40
      };
    }
  };

  /* ---------- 6. 数据大盘（按账户聚合） ---------- */
  var SHAPE = [3120, 1980, 1240, 860, 640, 980, 2340, 5120, 7860, 9420, 10230, 9880,
               8640, 8120, 9260, 10840, 12360, 13980, 14620, 13740, 12080, 9860, 7240, 4980];
  var HOURS = (function () { var a = []; for (var h = 0; h < 24; h++) a.push((h < 10 ? '0' + h : h) + ':00'); return a; })();

  function dashFor(advId) {
    var rows = CAMPAIGNS.forAccount(advId);
    var cost = +rows.reduce(function (s, r) { return s + r.cost; }, 0).toFixed(2);
    var pv = rows.reduce(function (s, r) { return s + r.pv; }, 0);
    var click = rows.reduce(function (s, r) { return s + r.click; }, 0);
    var total = SHAPE.reduce(function (a, b) { return a + b; }, 0);
    return {
      updatedAt: '14:06',
      cards: [
        { k: 'cost', label: '今日消耗', value: cost, unit: '元', delta: advId === 1 ? 12.4 : 6.8, st: 'partial',
          ev: '消耗已按小时落库，缺按账户聚合的查询接口' },
        { k: 'pv', label: '今日展现量', value: pv, unit: '次', delta: advId === 1 ? 8.1 : 4.3, st: 'partial',
          ev: '口径 = 广告返回数，非真实曝光；缺聚合接口' },
        { k: 'ctr', label: '平均点击率', value: +(click / pv * 100).toFixed(2), unit: '%', delta: -0.31, st: 'mock',
          ev: '后端没有点击回传接口，此指标无真实数据源' },
        { k: 'balance', label: '账户余额', value: null, unit: '元', delta: null, st: 'mock',
          ev: '后端只有计划级日预算，没有账户钱包' }
      ],
      trendTitle: '今日消耗趋势',
      hours: HOURS,
      spend: SHAPE.map(function (v) { return Math.round(v / total * cost); }),
      top5: rows.slice().sort(function (a, b) { return b.cost - a.cost; }).slice(0, 5)
    };
  }

  /* ---------- 7. 计划新建 / 编辑表单 ---------- */
  var FORM = {
    _src: 'REAL',
    defaults: {
      title: '', creativeUrl: '', categoryCode: 'ecom',
      bid: 0.5, dailyBudget: 5000, status: 1,
      dims: { region: '110000', ageBucket: '25-30', gender: 1, interest: '' }
    }
  };

  /* ---------- 8. 竞价明细（由竞价引擎真实跑出来，跨全部账户） ---------- */
  var TS_BASE = new Date(2026, 10, 4, 14, 0, 0).getTime();
  function hex32(seed) {
    var h = '0123456789abcdef', s = '';
    for (var j = 0; j < 32; j++) s += h[(seed * 7 + j * 13) % 16];
    return s;
  }
  var DETAIL_SCENARIOS = [
    { region: '110000', age: 27, gender: 2, categoryCode: '',            slot: 0 },
    { region: '110000', age: 28, gender: 2, categoryCode: 'ecom',        slot: 1 },
    { region: '310000', age: 22, gender: 2, categoryCode: '',            slot: 2 },
    { region: '110000', age: 35, gender: 2, categoryCode: '',            slot: 0 },
    { region: '440100', age: 33, gender: 1, categoryCode: '',            slot: 3 },
    { region: '110000', age: 26, gender: 2, categoryCode: 'finance',     slot: 2 },
    { region: '330100', age: 40, gender: 1, categoryCode: '',            slot: 1 },
    { region: '110000', age: 29, gender: 2, categoryCode: 'edu',         slot: 0 },
    { region: '110000', age: 25, gender: 2, categoryCode: 'health',      slot: 3 },
    { region: '310000', age: 20, gender: 1, categoryCode: '',            slot: 1 }
  ];
  var BID_DETAILS = {
    _src: '行数据 DERIVED（由上面的竞价引擎跑出）；列定义 REAL',
    columns: [
      { k: 'bidAt',        label: '时间' },
      { k: 'requestId',    label: '请求 ID' },
      { k: 'slotCode',     label: '广告位' },
      { k: 'region',       label: '地域' },
      { k: 'age',          label: '年龄' },
      { k: 'gender',       label: '性别' },
      { k: 'candidateCnt', label: '匹配计划数', n: true },
      { k: 'result',       label: '竞价结果' },
      { k: 'adId',         label: '胜出计划' },
      { k: 'accountName',  label: '归属账户' },
      { k: 'winBid',       label: '出价', n: true },
      { k: 'payPrice',     label: '实际扣费', n: true },
      { k: 'costMs',       label: '耗时', n: true }
    ],
    rows: DETAIL_SCENARIOS.map(function (sc, i) {
      var f = { slotCode: SLOT_CODES[sc.slot].code, region: sc.region, age: sc.age,
                gender: sc.gender, categoryCode: sc.categoryCode };
      var r = SIM.run(f);
      return {
        bidAt: new Date(TS_BASE - i * 6 * 60000),
        requestId: hex32(i + sc.age),
        slotCode: f.slotCode,
        region: sc.region, regionName: REGION_NAME[sc.region],
        age: sc.age, gender: sc.gender,
        candidateCnt: r.candidateCnt,
        result: r.fallback ? 'fallback' : 'win',
        adId: r.winner.adId === 999999 ? null : r.winner.adId,
        accountName: r.winner.advertiserId === 0 ? '系统保底' : r.winner.accountName,
        advertiserId: r.winner.advertiserId,
        winBid: r.winBid, payPrice: r.payPrice,
        costMs: r.wallMs
      };
    })
  };

  /* ---------- 9. 花费与账单（按账户） ---------- */
  function billingFor(advId) {
    var rows = CAMPAIGNS.forAccount(advId);
    var cost = +rows.reduce(function (s, r) { return s + r.cost; }, 0).toFixed(2);
    var pv = rows.reduce(function (s, r) { return s + r.pv; }, 0);
    var click = rows.reduce(function (s, r) { return s + r.click; }, 0);
    var budget = rows.reduce(function (s, r) { return s + r.dailyBudget; }, 0);
    return {
      cards: [
        { label: '今日消耗', value: cost, unit: '元', st: 'partial', ev: '需按账户聚合的查询接口' },
        { label: '昨日消耗', value: +(cost * 0.889).toFixed(2), unit: '元', st: 'partial', ev: '需聚合接口' },
        { label: '本月累计', value: +(cost * 14.3).toFixed(2), unit: '元', st: 'partial', ev: '需聚合接口' },
        { label: '日预算使用率', value: +(cost / budget * 100).toFixed(1), unit: '%', st: 'partial', ev: '预算在计划上，消耗需聚合' }
      ],
      budgets: rows.map(function (r) {
        var used = r.cost / r.dailyBudget * 100;
        return { id: r.id, name: r.name, budget: r.dailyBudget, cost: r.cost,
                 used: +used.toFixed(1), left: +(r.dailyBudget - r.cost).toFixed(2), status: r.status };
      }),
      bills: rows.slice().sort(function (a, b) { return b.cost - a.cost; }).map(function (r, i) {
        var second = +(r.bid - 0.07).toFixed(4);
        return {
          tsText: new Date(TS_BASE - i * 37 * 60000).toLocaleString('zh-CN', { hour12: false }),
          eventId: 'BILL' + (20261104 + r.id * 7),
          adId: r.id, plan: r.name,
          payPrice: Math.min(r.bid, +(second + SIM.minIncrement).toFixed(4))
        };
      }),
      totalToday: cost, pv: pv, click: click
    };
  }

  /* ---------- 10. 错误文案（REAL） ---------- */
  var ERRORS = {
    list: [
      { code: 400, ui: '请检查填写内容', scene: '参数校验未通过' },
      { code: 401, ui: '登录已过期，请重新登录', scene: '🔴 后端暂无登录接口，此码为前端约定' },
      { code: 403, ui: '无权操作该广告计划', scene: '🔴 后端未做归属校验，此码为前端约定' },
      { code: 404, ui: '该计划不存在或已被删除', scene: '查询不到对应计划' },
      { code: 409, ui: '该计划当前状态不允许此操作', scene: '状态冲突' },
      { code: 500, ui: '系统繁忙，请稍后重试', scene: '服务端异常' }
    ],
    fallback: '未匹配到合适广告，已返回保底广告，本次不扣费'
  };

  /* ---------- 11. 需新增接口 ---------- */
  var TODO_APIS = [
    { no: 1, name: '登录与账户隔离', api: 'POST /admin/login · POST /admin/logout · GET /admin/me',
      covers: '会话签发 + 计划列表按当前账户过滤 + 写接口归属校验',
      st: 'mock', why: '后端目前无登录、无鉴权；advertiserId 由调用方自报，改一个数字即可看到他人计划' },
    { no: 2, name: '数据大盘聚合', api: 'GET /api/report/overview',
      covers: '今日消耗 / 展现量 / 消耗趋势 / 消耗 Top5（按账户）',
      st: 'partial', why: '消耗与展现已按小时落库，缺一个聚合查询' },
    { no: 3, name: '竞价明细查询', api: 'GET /api/bid-details',
      covers: '时间 / 请求 ID / 人群 / 竞价结果 / 扣费',
      st: 'partial', why: '明细只写了库，没有任何查询语句' },
    { no: 4, name: '花费与账单查询', api: 'GET /api/billing',
      covers: '消耗汇总 / 计划预算消耗 / 扣费流水',
      st: 'partial', why: '扣费流水已落库，缺查询接口' }
  ];

  /* ---------- N. Kafka 旁路演练（三个真实接口，数值 MOCK） ----------
     接口路径 / groupId / topic / 分区数 / 字段结构：REAL
       · ConsumerAdminController: pause / resume / lag
       · @KafkaListener(groupId=...) 三个组
       · application.yml: rtb.kafka.topic=bid_event, partitions=3
     committed / end 数值：MOCK（演示用）；lag 与后端一致 = end - committed
     暂停时 end 增长、committed 不动，模拟事件堆积（不引入任何新字段） */
  var KAFKA_DEMO = {
    _src: '接口与字段 REAL；lag 数值 MOCK',
    topic: 'bid_event',
    partitions: 3,
    groups: ['billing-recon', 'hourly-preagg', 'freq-antifraud'],
    lagPausedDelta: 40,
    lagByGroup: {
      'billing-recon': [
        { topic: 'bid_event', partition: 0, committed: 18240, end: 18254 },
        { topic: 'bid_event', partition: 1, committed: 18218, end: 18230 },
        { topic: 'bid_event', partition: 2, committed: 18232, end: 18246 }
      ],
      'hourly-preagg': [
        { topic: 'bid_event', partition: 0, committed: 18238, end: 18249 },
        { topic: 'bid_event', partition: 1, committed: 18220, end: 18226 },
        { topic: 'bid_event', partition: 2, committed: 18228, end: 18240 }
      ],
      'freq-antifraud': [
        { topic: 'bid_event', partition: 0, committed: 18235, end: 18260 },
        { topic: 'bid_event', partition: 1, committed: 18224, end: 18231 },
        { topic: 'bid_event', partition: 2, committed: 18230, end: 18245 }
      ]
    }
  };

  window.MOCK = {
    ST: ST, SESSION_KEY: SESSION_KEY, ACCOUNTS: ACCOUNTS, accountOf: accountOf,
    AD_STATUS: AD_STATUS, REGION_NAME: REGION_NAME, REGIONS: REGIONS,
    CATEGORY: CATEGORY, AGE_BUCKETS: AGE_BUCKETS, GENDER_IN: GENDER_IN, GENDER_MAP: GENDER_MAP,
    SLOT_CODES: SLOT_CODES, BUDGET_TIERS: BUDGET_TIERS, RULES: RULES,
    seedRow: seedRow, resolveAgeBucket: resolveAgeBucket,
    CAMPAIGNS: CAMPAIGNS, FORM: FORM, SIM: SIM,
    dashFor: dashFor, billingFor: billingFor,
    BID_DETAILS: BID_DETAILS, ERRORS: ERRORS, TODO_APIS: TODO_APIS, TS_BASE: TS_BASE,
    KAFKA_DEMO: KAFKA_DEMO
  };
})();
