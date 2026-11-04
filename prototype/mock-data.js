/* =====================================================================
   RTB 广告投放平台 · 商业化原型 —— 唯一数据源
   =====================================================================

   ⚠️ 本文件全部数据为**演示用 mock 数据**，原型不请求任何后端接口。

   每块数据用 _src 标注来源：
     REAL     字段名、枚举、校验规则、公式来自后端代码 / 建表脚本 / 配置
     DERIVED  按真实造数公式现场算出，不是手写假数字
     MOCK     后端没有数据源，为演示造的假数据（界面必须标 🔴）

   刻意不造假的两处：
     1. 点击量 / 点击率：后端没有点击回传接口与表 → 界面标 🔴，数字仅作演示
     2. 账户余额：后端只有「计划级日预算」，没有钱包表 → 标 🔴，显示 —
   ===================================================================== */
(function () {
  'use strict';

  /* ---------- 0. 功能状态 ---------- */
  var ST = {
    done:    { key: 'done',    icon: '🟢', label: '已实现' },
    partial: { key: 'partial', icon: '🟡', label: '部分实现' },
    mock:    { key: 'mock',    icon: '🔴', label: 'Mock 占位' }
  };

  /* ---------- 1. 枚举（REAL） ---------- */
  /* ad.status：1 在投 / 2 暂停 / 3 预算用尽（系统写入） */
  var AD_STATUS = {
    1: { label: '投放中', color: 'ok',    st: 'done' },
    2: { label: '已暂停', color: 'plain', st: 'done' },
    3: { label: '预算用尽', color: 'warn', st: 'partial' }
  };

  /* 地域码（造数脚本取值）→ 展示名 */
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

  /* 表单校验（逐条对齐后端入参校验） */
  var RULES = {
    title:        { max: 128, msg: '计划名称不能为空，长度不超过 128' },
    creativeUrl:  { max: 255, msg: '素材地址不能为空，长度不超过 255' },
    bid:          { min: 0.0001, frac: 4, msg: '出价需大于 0，小数最多 4 位' },
    dailyBudget:  { min: 1, frac: 2, msg: '日预算不小于 1 元，小数最多 2 位' },
    targets:      { msg: '至少选择 1 个定向条件，否则计划不会被任何流量命中' }
  };

  /* ---------- 2. 造数公式（DERIVED，来自 sql/seed-demo.sql） ---------- */
  function seedRow(n) {
    var cat = CATEGORY[n % 8];
    var region = REGIONS[n % 5];
    var age = AGE_BUCKETS[Math.floor(n / 5) % 4];
    var gender = GENDER_MAP[Math.floor(n / 20) % 2 === 0 ? 1 : 2];
    return {
      id: n,
      advertiserId: (n % 50) + 1,
      categoryCode: cat.code, categoryName: cat.name,
      bid: Math.round((0.50 + (n % 20) * 0.10) * 10000) / 10000,
      dailyBudget: BUDGET_TIERS[n % 5],
      region: region, regionName: REGION_NAME[region],
      ageBucket: age, gender: gender
    };
  }
  var NAME_POOL = [
    '618大促-女装主推', '暑期手游首发', '考研网课-精准人群', '信用卡开卡-开屏',
    '生鲜电商-本地生活', '出境游套餐', '新能源车型-线索', '在线问诊-品牌',
    '数码新品首发', '少儿编程体验课', '基金定投-高净值', '家居换新-返场'
  ];
  function resolveAgeBucket(age, explicit) {
    if (explicit) return explicit;
    var m = [[18, 24, '18-24'], [25, 30, '25-30'], [31, 40, '31-40'], [41, 50, '41-50']];
    for (var i = 0; i < m.length; i++) {
      if (age >= m[i][0] && age <= m[i][1]) return m[i][2];
    }
    return null;
  }

  /* ---------- 3. 数据大盘（MOCK：需 1 个聚合接口） ---------- */
  var DASH = {
    _src: 'MOCK（聚合接口待补）',
    updatedAt: '14:06',
    cards: [
      { k: 'cost', label: '今日消耗', value: 128456.37, unit: '元', delta: 12.4, st: 'partial',
        ev: '后端按小时累加的消耗已落库，缺一个聚合查询接口' },
      { k: 'pv', label: '今日展现量', value: 1842093, unit: '次', delta: 8.1, st: 'partial',
        ev: '后端按小时累加的展现已落库，缺聚合查询接口' },
      { k: 'ctr', label: '平均点击率', value: 2.37, unit: '%', delta: -0.31, st: 'mock',
        ev: '后端没有点击回传接口与点击表，此指标暂无真实数据' },
      { k: 'balance', label: '账户余额', value: null, unit: '元', delta: null, st: 'mock',
        ev: '后端只有计划级日预算，没有账户钱包' }
    ],
    trendTitle: '今日消耗趋势',
    hours: (function () { var a = []; for (var h = 0; h < 24; h++) a.push((h < 10 ? '0' + h : h) + ':00'); return a; })(),
    spend: [3120, 1980, 1240, 860, 640, 980, 2340, 5120, 7860, 9420, 10230, 9880,
            8640, 8120, 9260, 10840, 12360, 13980, 14620, 13740, 12080, 9860, 7240, 4980]
  };

  var TOP5 = {
    _src: 'MOCK（聚合接口待补）',
    rows: (function () {
      var ns = [41, 96, 7, 113, 58];
      var vals = [
        { cost: 41860.00, pv: 612400, click: 15480 },
        { cost: 33240.00, pv: 488200, click: 11260 },
        { cost: 28610.00, pv: 402800, click: 9840 },
        { cost: 21360.00, pv: 316400, click: 7620 },
        { cost: 16280.00, pv: 241600, click: 5940 }
      ];
      return ns.map(function (n, i) {
        var r = seedRow(n);
        return Object.assign({}, r, {
          name: NAME_POOL[i],
          cost: vals[i].cost, pv: vals[i].pv, click: vals[i].click,
          ctr: +(vals[i].click / vals[i].pv * 100).toFixed(2),
          cpm: +(vals[i].cost / vals[i].pv * 1000).toFixed(2)
        });
      });
    })()
  };

  /* ---------- 4. 计划管理（REAL：增删改查已实现） ---------- */
  var SEED_NS = [3, 12, 25, 41, 58, 74, 96, 113];
  var CAMPAIGNS = {
    _src: 'REAL（计划字段）+ MOCK（消耗/展现/点击三列）',
    rows: (function () {
      var statusByN = { 74: 2, 113: 3 };
      var fac = [0.94, 0.71, 0.55, 0.88, 0.42, 0.19, 0.63, 0.31];
      return SEED_NS.map(function (n, i) {
        var r = seedRow(n);
        var spent = +(r.dailyBudget * fac[i]).toFixed(2);
        var pv = Math.round(spent / r.bid);
        var click = Math.round(pv * (0.018 + (n % 13) / 1000));
        return Object.assign({}, r, {
          name: NAME_POOL[i],
          creativeUrl: 'https://cdn.example.com/creative/' + n + '.jpg',
          cost: spent, pv: pv, click: click,
          ctr: +(click / pv * 100).toFixed(2),
          status: statusByN[n] || 1,
          updatedAt: '2026-11-03 ' + (10 + (i % 4)) + ':' + (10 + i),
          targets: [
            { dimType: 1, dimValue: r.region },
            { dimType: 2, dimValue: r.ageBucket },
            { dimType: 3, dimValue: r.gender }
          ]
        });
      });
    })(),
    total: 128
  };

  /* 计划新建 / 编辑表单（二级页） */
  var FORM = {
    _src: 'REAL',
    defaults: {
      advertiserId: 42, title: '', creativeUrl: '', categoryCode: 'ecom',
      bid: 0.5, dailyBudget: 5000, status: 1,
      dims: { region: '110000', ageBucket: '25-30', gender: 1, interest: '' }
    }
  };

  /* ---------- 5. 竞价模拟台（REAL：直接对接 /bid 主链路） ---------- */
  var SIM = {
    _src: 'REAL',
    api: 'POST /bid',
    presets: [
      { name: '北京 · 25-30 岁 · 女 · 电商', region: '110000', age: 27, gender: 2, interest: '电商', categoryCode: 'ecom' },
      { name: '上海 · 18-24 岁 · 男 · 游戏', region: '310000', age: 21, gender: 1, interest: '游戏', categoryCode: 'game' },
      { name: '广州 · 31-40 岁 · 男 · 金融', region: '440100', age: 35, gender: 1, interest: '金融', categoryCode: 'finance' }
    ],
    defaultForm: { slotCode: 'news_feed_top', region: '110000', age: 27, gender: 2, interest: '电商', categoryCode: 'ecom' },
    minIncrement: 0.01,
    /* 按参数生成一次竞价回执（演示值，结构对齐后端返回） */
    run: function (f) {
      var seedNum = Number(f.region) % 7 + f.age + f.gender * 3 + (f.slotCode.length);
      var base = Math.round((0.60 + (seedNum % 15) * 0.12) * 10000) / 10000;
      var cands = [0, 1, 2, 3, 4].map(function (k) {
        return {
          rank: k + 1,
          adId: 100 + ((seedNum + k * 37) % 900),
          advertiserId: (seedNum + k * 11) % 50 + 1,
          name: NAME_POOL[(seedNum + k * 3) % NAME_POOL.length],
          bid: Math.round((base - k * 0.08) * 10000) / 10000
        };
      });
      var second = cands[1].bid;
      var raw = Math.round((second + SIM.minIncrement) * 10000) / 10000;
      var pay = Math.min(cands[0].bid, raw);
      return {
        hasAd: true, fallback: false,
        requestId: 'REQ' + (100000 + seedNum * 137).toString(16).toUpperCase().slice(0, 8),
        candidateCnt: 30 + seedNum % 25,
        matchCnt: cands.length,
        winner: cands[0],
        topCandidates: cands,
        payPrice: pay,
        winBid: cands[0].bid,
        secondBid: second,
        capped: raw > cands[0].bid,     /* 是否被自身出价截断 */
        wallMs: 28 + seedNum % 40,
        priceMode: 1
      };
    }
  };

  /* ---------- 6. 竞价明细（明细表已落库，缺查询接口） ---------- */
  var TS_BASE = new Date(2026, 10, 3, 14, 0, 0).getTime();
  function hex32(seed) {
    var h = '0123456789abcdef', s = '';
    for (var j = 0; j < 32; j++) s += h[(seed * 7 + j * 13) % 16];
    return s;
  }
  var BID_DETAILS = {
    _src: 'REAL（列）+ MOCK（行）',
    columns: [
      { k: 'bidAt',        label: '时间' },
      { k: 'requestId',    label: '请求 ID' },
      { k: 'slotCode',     label: '广告位' },
      { k: 'region',       label: '地域' },
      { k: 'age',          label: '年龄' },
      { k: 'gender',       label: '性别' },
      { k: 'candidateCnt', label: '匹配计划数', n: true },
      { k: 'matchCnt',     label: '符合定向数', n: true },
      { k: 'result',       label: '竞价结果' },
      { k: 'adId',         label: '胜出计划' },
      { k: 'winBid',       label: '出价', n: true },
      { k: 'payPrice',     label: '实际扣费', n: true },
      { k: 'costMs',       label: '耗时', n: true }
    ],
    rows: (function () {
      var picks = [
        { n: 3, has: 1 }, { n: 12, has: 1 }, { n: 25, has: 1 }, { n: 41, has: 0 },
        { n: 58, has: 1 }, { n: 74, has: 1 }, { n: 96, has: 0 }, { n: 113, has: 1 },
        { n: 129, has: 1 }, { n: 150, has: 1 }, { n: 167, has: 0 }, { n: 188, has: 1 }
      ];
      return picks.map(function (p, i) {
        var r = seedRow(p.n);
        var second = +(r.bid - 0.07).toFixed(4);
        var pay = p.has ? Math.min(r.bid, +(second + 0.01).toFixed(4)) : null;
        return {
          bidAt: new Date(TS_BASE - i * 4 * 60000),
          requestId: hex32(i + p.n),
          slotCode: SLOT_CODES[i % SLOT_CODES.length].code,
          region: r.region, regionName: r.regionName,
          age: 20 + (i * 3) % 30,
          gender: r.gender === 'male' ? 1 : 2,
          candidateCnt: p.has ? 30 + (i * 7) % 25 : 0,
          matchCnt: p.has ? 3 + (i % 8) : 0,
          hasAd: p.has,
          result: p.has ? 'win' : 'fallback',
          adId: p.has ? r.id : null,
          winBid: p.has ? r.bid : null,
          payPrice: pay,
          costMs: 20 + (i * 13) % 60
        };
      });
    })()
  };

  /* ---------- 7. 花费与账单（合并原「账单中心」+「预算与余额」） ---------- */
  var BILLING = {
    _src: 'REAL（表结构）+ MOCK（数值）',
    cards: [
      { label: '今日消耗', value: 128456.37, unit: '元', st: 'partial', ev: '需聚合查询接口' },
      { label: '昨日消耗', value: 114236.10, unit: '元', st: 'partial', ev: '需聚合查询接口' },
      { label: '本月累计', value: 1836420.55, unit: '元', st: 'partial', ev: '需聚合查询接口' },
      { label: '日预算使用率', value: 68.4, unit: '%', st: 'partial', ev: '预算在计划上，消耗需聚合' }
    ],
    budgets: (function () {
      return CAMPAIGNS.rows.slice(0, 6).map(function (r) {
        var used = r.cost / r.dailyBudget * 100;
        return {
          id: r.id, name: r.name, budget: r.dailyBudget, cost: r.cost,
          used: +used.toFixed(1), left: +(r.dailyBudget - r.cost).toFixed(2),
          status: r.status
        };
      });
    })(),
    columns: [
      { k: 'tsText',  label: '扣费时间' },
      { k: 'eventId', label: '账单编号' },
      { k: 'adId',    label: '计划' },
      { k: 'plan',    label: '计划名称' },
      { k: 'payPrice', label: '扣费金额', n: true }
    ],
    rows: (function () {
      var out = [];
      SEED_NS.forEach(function (n, i) {
        var r = seedRow(n);
        var t = TS_BASE - i * 7 * 60000;
        out.push({
          tsText: new Date(t).toLocaleString('zh-CN', { hour12: false }),
          eventId: 'BILL' + (20261103 + i * 37),
          adId: r.id,
          plan: NAME_POOL[i],
          payPrice: Math.min(r.bid, +(r.bid - 0.06).toFixed(4))
        });
      });
      return out;
    })(),
    totalToday: 128456.37
  };

  /* ---------- 8. 错误文案（REAL） ---------- */
  var ERRORS = {
    list: [
      { code: 400, ui: '请检查填写内容', scene: '参数校验未通过' },
      { code: 404, ui: '该计划不存在或已被删除', scene: '查询不到对应计划' },
      { code: 409, ui: '该计划当前状态不允许此操作', scene: '状态冲突' },
      { code: 500, ui: '系统繁忙，请稍后重试', scene: '服务端异常' }
    ],
    fallback: '未匹配到合适广告，已返回保底广告，本次不扣费'
  };

  /* ---------- 9. 需新增接口（仅 3 个） ---------- */
  var TODO_APIS = [
    { no: 1, name: '数据大盘聚合', api: 'GET /api/report/overview',
      covers: '今日消耗 / 展现量 / 消耗趋势 / 消耗 Top5',
      why: '消耗与展现已按小时落库，缺一个聚合查询' },
    { no: 2, name: '竞价明细查询', api: 'GET /api/bid-details',
      covers: '时间 / 请求 ID / 人群 / 竞价结果 / 扣费',
      why: '明细只写了库，没有任何查询语句' },
    { no: 3, name: '花费与账单查询', api: 'GET /api/billing',
      covers: '消耗汇总 / 计划预算消耗 / 扣费流水',
      why: '扣费流水已落库，缺查询接口' }
  ];

  window.MOCK = {
    ST: ST,
    AD_STATUS: AD_STATUS, REGION_NAME: REGION_NAME, REGIONS: REGIONS,
    CATEGORY: CATEGORY, AGE_BUCKETS: AGE_BUCKETS, GENDER_IN: GENDER_IN,
    SLOT_CODES: SLOT_CODES, BUDGET_TIERS: BUDGET_TIERS, RULES: RULES,
    seedRow: seedRow, resolveAgeBucket: resolveAgeBucket, NAME_POOL: NAME_POOL,
    DASH: DASH, TOP5: TOP5, CAMPAIGNS: CAMPAIGNS, FORM: FORM,
    SIM: SIM, BID_DETAILS: BID_DETAILS, BILLING: BILLING,
    ERRORS: ERRORS, TODO_APIS: TODO_APIS
  };
})();
