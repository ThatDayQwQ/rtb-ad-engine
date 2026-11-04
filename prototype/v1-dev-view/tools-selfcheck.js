/* 原型自检（只读）：
 *  1) 提取每个 HTML 的内联 <script>，用 new Function() 做「解析但不执行」的语法校验
 *  2) 校验 mock-data.js / app.js 可解析
 *  3) 校验硬性约束：HTML 内不得出现内联业务数据数组、不得引第二个 Tailwind 包
 *  4) 校验 RT API 调用都存在 app.js 定义中
 * 用法：node tools-selfcheck.js   （本文件位于 prototype/ 下，用完即删）
 */
const fs = require('fs');
const path = require('path');
const dir = __dirname;

const files = fs.readdirSync(dir).filter(f => f.endsWith('.html')).sort();
const assets = fs.readFileSync(path.join(dir, 'assets/app.js'), 'utf8');
const mock = fs.readFileSync(path.join(dir, 'mock-data.js'), 'utf8');

let fail = 0;
const bad = (f, m) => { console.log('  ✗ ' + f + ' :: ' + m); fail++; };
const ok = (f, m) => console.log('  ✓ ' + f + ' :: ' + m);

// ---- 0. 共享脚本自身可解析 ----
try { new Function(assets); ok('assets/app.js', '语法通过'); }
catch (e) { bad('assets/app.js', e.message); }
try { new Function(mock); ok('mock-data.js', '语法通过'); }
catch (e) { bad('mock-data.js', e.message); }

// ---- 1. 收集 app.js 暴露的 RT 方法 ----
const rtMethods = new Set();
for (const m of assets.matchAll(/RT\.([A-Za-z_$][\w$]*)\s*=/g)) rtMethods.add(m[1]);

// ---- 2. 逐页校验 ----
for (const f of files) {
  const html = fs.readFileSync(path.join(dir, f), 'utf8');
  console.log('\n[' + f + '] ' + (html.length / 1024).toFixed(1) + ' KB');

  // 2a 结构骨架
  ['<html lang="zh-CN">', 'cdn.tailwindcss.com', 'assets/app.css', 'mock-data.js',
   'id="side"', 'id="topbar"', 'id="legend"', 'id="state-banner"', 'id="foot"'].forEach(need => {
    if (!html.includes(need)) bad(f, '缺少骨架要素: ' + need);
  });
  if (!RTorder(html)) bad(f, '脚本顺序应为 app.js → mock-data.js → 页内脚本');
  if (!/@tailwindcss\/browser/.test(html)) { /* ok: 单一 Tailwind 包 */ }
  else bad(f, '不应引入第二个 Tailwind 包');
  // 允许 RT 的局部别名（如 const RTw = window.RT）
  const bootRe = /\b([A-Za-z_$][\w$]*)\.boot\(\s*\{/m;
  const bm = html.match(bootRe);
  if (!bm) bad(f, '未调用 *.boot({...}) 装配外壳');
  const alias = bm ? bm[1] : 'RT';
  if (alias !== 'RT' && !new RegExp('\\b' + alias + '\\s*=\\s*(?:window\\.)?RT\\b').test(html)) {
    bad(f, '别名 ' + alias + '.boot 未见其指向 window.RT 的定义');
  } else if (alias !== 'RT') {
    ok(f, '外壳别名 ' + alias + ' → window.RT');
  }

  // 2b 内联脚本语法
  const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  if (!inline.length) bad(f, '没有页内脚本');
  inline.forEach((code, i) => {
    try { new Function(code); ok(f, '内联脚本 #' + (i + 1) + ' 语法通过（' + code.split('\n').length + ' 行）'); }
    catch (e) { bad(f, '内联脚本 #' + (i + 1) + ' 语法错误 → ' + e.message); }

    // 2c RT API 调用是否存在（接受别名）
    for (const m of code.matchAll(new RegExp('\\b' + alias + '\\.([A-Za-z_$][\\w$]*)\\s*\\(', 'g'))) {
      if (!rtMethods.has(m[1])) bad(f, '调用了 app.js 中不存在的 ' + alias + '.' + m[1] + '()');
    }
    // 2d 数据必须来自 MOCK
    if (/\bMOCK\b|\bM\s*=\s*window\.MOCK/.test(code)) ok(f, '内联脚本 #' + (i + 1) + ' 引用了 MOCK');
    else bad(f, '内联脚本 #' + (i + 1) + ' 未引用 window.MOCK（数据疑似散落硬编码）');

    // 2e 禁止机翻腔 / 占位文案
    if (/lorem ipsum/i.test(code)) bad(f, '出现 Lorem ipsum');
  });

  // 2f 全站禁词
  if (/lorem ipsum/i.test(html)) bad(f, 'HTML 出现 Lorem ipsum');
  // 2g 禁止伪造 P99 数值（只允许标 — 或明确标注缺失）
  const p99 = html.match(/P99[^<\n]{0,40}/g) || [];
  p99.forEach(p => {
    if (/\d+\s*ms/.test(p) && !/无法|缺|404|—|不编造|未采集/.test(p)) bad(f, '疑似伪造 P99 数值: ' + p);
  });
}

function RTorder(html) {
  const a = html.indexOf('assets/app.js');
  const m = html.indexOf('mock-data.js');
  const inl = html.lastIndexOf('<script>');
  return a > -1 && m > -1 && a < m && (inl === -1 || m < inl);
}

console.log('\n=========================================');
console.log(fail === 0 ? '全部通过 ✅  (' + files.length + ' 页)' : '存在 ' + fail + ' 个问题 ❌');
process.exit(fail === 0 ? 0 : 1);
