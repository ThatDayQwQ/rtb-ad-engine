/* =====================================================================
   prototype 自检脚本（开发期质量闸门，非交付物）
   用法：cd prototype && node tools-selfcheck.js
   检查：JS 语法 / 外壳骨架 / RT.boot+渲染注册 / RT与MOCK引用真实性 /
        界面禁词（技术术语）/ 占位文案 / 伪造分位值 / 模板串泄漏
   注意：本文件刻意不使用正则反斜杠转义 —— 一律用 new RegExp(字符串, 标志)，
        避免任何写入环节把反斜杠翻倍而让豁免规则静默失效（曾真实发生过）。
   ===================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = __dirname;
const PAGES = [
  'index.html', 'campaigns.html', 'campaign-form.html', 'login.html',
  'bid-simulator.html', 'bid-details.html', 'billing.html', 'kafka.html'
];

/* 「演示界面」分组是运维 / 面试演示视角，接口名与字段名是页面内容本身。
   BANNED（requirements-v2-commercial.md §8）约束的是广告主客户页，故仅对这组页豁免禁词检查；
   语法 / 骨架 / 渲染注册 / RT 与 MOCK 引用真实性 / 占位文案等检查照常执行。 */
const BANNED_EXEMPT_PAGES = ['kafka.html'];

/* 界面可见文案禁止出现的技术名词（docs/requirements-v2-commercial.md §8） */
const BANNED = [
  'Kafka', 'Redis', 'Lua', 'MySQL', 'Sentinel', 'Hikari', 'Lettuce',
  'MyBatis', 'Tomcat', 'BitSet', 'Topic', 'Consumer', 'Zookeeper',
  'kafka', 'redis', 'lua', 'mysql', 'topic', 'breaker', 'Breaker',
  '熔断', '降级', '幂等', '消费组', '倒排索引', '线程池', '队列容量',
  '消息队列', 'acks', 'socketTimeout', 'MAX_EXECUTION_TIME', 'consumer group'
];

/* 豁免上下文：后端证据位（类名/表名/源码/文档路径允许出现技术词） */
const EVIDENCE_OK = [
  new RegExp('data-[a-z]+="[^"]*"', 'g'),
  new RegExp('title="[^"]*"', 'g'),
  new RegExp('<pre[^>]*>.*?</pre>', 'gs'),
  new RegExp('<code[^>]*>.*?</code>', 'gs'),
  new RegExp('rt-ev[^>]*>.*?</span>', 'gs'),
  new RegExp('/admin/kafka/lag', 'g'),
  new RegExp('docs/requirements-v2-commercial[.]md', 'g'),
  new RegExp('tools-selfcheck[.]js', 'g')
];

const STRIP = [
  new RegExp('<script[^>]*>.*?</script>', 'gs'),
  new RegExp('<style[^>]*>.*?</style>', 'gs'),
  new RegExp('<!--[^-]*-->', 'gs'),
  new RegExp('<!DOCTYPE[^>]*>', 'gi')
];

let fail = 0;
const missing = [];
const problems = {};
function bad(page, msg) {
  console.log('  x ' + page + ' :: ' + msg);
  fail++;
  (problems[page] = problems[page] || []).push(msg);
}

function visibleText(html) {
  let t = html;
  STRIP.forEach(re => { t = t.replace(re, ' '); });
  EVIDENCE_OK.forEach(re => { t = t.replace(re, ' '); });
  return t;
}

/* 取内联脚本 */
const INLINE_RE = new RegExp('<script(?![^>]*[ ]src=)[^>]*>(.*?)</script>', 'gs');

/* 载入 mock-data.js 取真实顶层键 */
const sandbox = { window: {} };
vm.createContext(sandbox);
try {
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'mock-data.js'), 'utf8'), sandbox);
} catch (e) { bad('mock-data.js', '加载失败: ' + e.message); }
const MOCK_KEYS = Object.keys(sandbox.window.MOCK || {});

const RT_OK = ['boot', 'apply', 'is', 'state', 'onState', 'esc', 'num', 'int', 'money', 'yuan',
  'pct', 'dash', 'badge', 'tag', 'dot', 'head', 'legend', 'banner', 'skeleton', 'skeletonBars',
  'emptyBox', 'errBox', 'permBox', 'emptyRow', 'errRow', 'modal', 'closeModal', 'toast',
  'copy', 'kv', 'json', 'me', 'session', 'setSession', 'clearSession', 'openSwitcher', 'accountChip', 'logout', 'NAV', 'DEMO_STATES', 'ST', 'tw', '_cfg', '_cur', '_started', '_states'];

const SKELETON = [
  ['assets/app.css', new RegExp('assets/app[.]css')],
  ['tailwind cdn', new RegExp('cdn[.]tailwindcss[.]com')],
  ['mock-data.js', new RegExp('mock-data[.]js')],
  ['assets/app.js', new RegExp('assets/app[.]js')],
  ['#side-nav', new RegExp('id="side-nav"')],
  ['#topbar', new RegExp('id="topbar"')],
  ['rt-offline-tip', new RegExp('rt-offline-tip')]
];

for (const page of PAGES) {
  const file = path.join(ROOT, page);
  if (!fs.existsSync(file)) { missing.push(page); continue; }
  const html = fs.readFileSync(file, 'utf8');
  const before = fail;
  console.log('\n-- ' + page + ' (' + html.length + ' B)');

  /* 1 内联 JS 语法 */
  const inline = [...html.matchAll(INLINE_RE)].map(m => m[1]);
  if (!inline.length) bad(page, '没有任何内联脚本，页面不会渲染');
  inline.forEach((code, i) => {
    try { new Function(code); } catch (e) { bad(page, '内联脚本 #' + (i + 1) + ' 语法错误: ' + e.message); }
  });

  /* 2 骨架 */
  const STANDALONE = page === 'login.html';
  SKELETON.forEach(([n, re]) => { if (!STANDALONE && !re.test(html)) bad(page, '缺少骨架要素: ' + n); });

  /* 3 boot + 渲染注册 */
  if (!STANDALONE && !new RegExp('RT[.]boot[ (]').test(html)) bad(page, '未调用 RT.boot');
  const bootHasHandler = new RegExp('RT[.]boot[(][{].{0,1500}?onState[ ]*:', 's').test(html);
  const registers = new RegExp('RT[.]onState[ ]*[(]').test(html);
  if (!STANDALONE && !bootHasHandler && !registers) bad(page, '既没在 boot 传 onState，也没调 RT.onState —— 首屏会空白');

  /* 4 引用真实性 + 5 可见文案禁词（扫描内联脚本里的字符串字面量） */
  inline.forEach(code => {
    [...code.matchAll(new RegExp('RT[.]([A-Za-z_$][A-Za-z0-9_$]*)', 'g'))].forEach(m => {
      if (RT_OK.indexOf(m[1]) < 0) bad(page, 'RT.' + m[1] + ' 在 assets/app.js 中不存在');
    });
    [...code.matchAll(new RegExp('M[.]([A-Za-z_$][A-Za-z0-9_$]*)', 'g'))].forEach(m => {
      if (MOCK_KEYS.indexOf(m[1]) < 0) bad(page, 'M.' + m[1] + ' 在 mock-data.js 中不存在');
    });
    /* 字符串字面量视为将呈现在界面上的文案：只查中文业务措辞禁词 */
    const strings = [...code.matchAll(new RegExp("(['\"])((?:(?!\\1)[^\\\\]|\\\\.)*?)\\1", 'g'))]
      .map(m => m[2]).join('\u0000');
    const jsHits = BANNED_EXEMPT_PAGES.includes(page) ? []
      : BANNED.filter(w => new RegExp('[\u4e00-\u9fa5]').test(w) && strings.includes(w));
    if (jsHits.length) bad(page, '界面文案（脚本字面量）出现技术禁词: ' + jsHits.join(', '));
    if (new RegExp('[ ]P9[059][^"]{0,8}[0-9]+([.][0-9]+)?[ ]?(ms|毫秒)').test(strings)) {
      bad(page, '疑似编造分位耗时数值');
    }
  });

  /* 6 禁词（静态可见文案） */
  const vis = visibleText(html);
  const hits = BANNED_EXEMPT_PAGES.includes(page) ? [] : BANNED.filter(w => vis.includes(w));
  if (hits.length) bad(page, '可见文案出现技术禁词: ' + hits.join(', '));

  /* 7 占位与伪造 */
  if (new RegExp('lorem[ ]+ipsum', 'i').test(html)) bad(page, '出现 Lorem ipsum');
  if (new RegExp('TODO|占位文本').test(vis)) bad(page, '出现占位文案');
  if (new RegExp('[ ]P9[059][^<]{0,8}[0-9]+([.][0-9]+)?[ ]?(ms|毫秒)').test(vis)) bad(page, '疑似编造分位耗时');
  if (new RegExp('[{][$][{]').test(vis)) bad(page, '可见文案出现 ${ —— 模板字符串未闭合');

  if (fail === before) console.log('  OK 通过');
}

console.log('\n============================');
if (missing.length) console.log('尚未生成（' + missing.length + '）: ' + missing.join(', '));
console.log(fail === 0
  ? '全部通过 [OK]  (' + (PAGES.length - missing.length) + ' 页)'
  : '发现 ' + fail + ' 项问题 [X]');
if (fail) Object.keys(problems).forEach(p => console.log('  ' + p + ': ' + problems[p].length + ' 项'));
process.exit(fail ? 1 : 0);
