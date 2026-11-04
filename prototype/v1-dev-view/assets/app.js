/* RTB 原型 · 共享外壳（导航 / 面包屑 / 状态切换器 / 标签 / 弹窗 / 格式化）
   所有页面通过 RT.boot({...}) 装配；数据一律来自 window.MOCK（mock-data.js）。
   纯前端占位：不发起任何网络请求，不含真实业务逻辑。 */
(function (global) {
  'use strict';

  const RT = {};
  const S = () => window.MOCK.STATUS;

  /* ---------------- 基础工具 ---------------- */
  RT.esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  RT.money = (v, dp) => (v == null ? '<span class="rt-na">—</span>'
    : '<span class="num text-right">' + Number(v).toFixed(dp == null ? 4 : dp) + '</span>');
  RT.int = (v) => (v == null ? '—' : '<span class="num">' + Number(v).toLocaleString('zh-CN') + '</span>');
  RT.null2 = (v, alt) => (v == null || v === '' ? (alt || '<span class="rt-na">null</span>') : RT.esc(v));

  /* ---------------- 标签 / 证据 ---------------- */
  RT.tag = (key, text) => {
    const st = S()[key] || S().done;
    return '<span class="rt-badge ' + st.tone + '"><i class="dot"></i>' + RT.esc(text || st.label) + '</span>';
  };
  RT.badge = (tone, text) => '<span class="rt-badge ' + tone + '">' + RT.esc(text) + '</span>';
  RT.ev = (text) => text ? '<code class="rt-ev">' + RT.esc(text) + '</code>' : '';
  RT.api = (m, p) => '<span class="mono text-[12px] font-semibold text-[#1a4fd6]">' + RT.esc(m) + '</span> ' +
    '<span class="mono text-[12px]">' + RT.esc(p) + '</span>';

  /* ---------------- 侧边栏 + 顶栏 ---------------- */
  RT.boot = function (cfg) {
    RT._started = true;
    const href = location.pathname.split(/[\\/]/).pop() || 'index.html';
    const nav = window.MOCK.NAV;

    const side = document.getElementById('side');
    let html = '' +
      '<div class="flex items-center gap-3 px-5 h-[62px] border-b border-white/10">' +
      '  <div class="rt-brand-mark w-9 h-9 rounded-lg flex items-center justify-center text-white font-bold text-[13px]">RTB</div>' +
      '  <div><div class="text-white text-[13.5px] font-bold leading-tight">实时竞价引擎 · 控制台原型</div>' +
      '  <div class="text-[10.5px] mono" style="color:#8fa0d8">rtb-engine 0.1.0-M0 · perf-mysql-cpm-seed</div></div>' +
      '</div><nav class="px-3 py-4 space-y-5 overflow-y-auto" style="max-height:calc(100vh - 62px)">';

    nav.forEach(g => {
      html += '<div><div class="rt-nav-group uppercase px-2 mb-1.5">' + RT.esc(g.group) +
        '<span style="color:#5f6fa6;font-weight:400"> · ' + RT.esc(g.role) + '</span></div><div class="space-y-0.5">';
      g.items.forEach(it => {
        const on = it.href === href;
        html += '<a class="rt-nav-item' + (on ? ' is-active' : '') + ' flex items-center gap-2.5 px-2.5 py-2 text-[13px]" href="' + it.href + '">' +
          '<span class="rt-nav-ic">' + it.icon + '</span><span class="flex-1">' + RT.esc(it.label) + '</span>' +
          '<span class="text-[10px]" style="color:#7285c2">' + RT.esc(it.page) + '</span>' +
          '<i class="rt-dot rt-dot-' + it.state + '"></i></a>';
      });
      html += '</div></div>';
    });
    html += '<div class="px-2 pt-2 mt-2 border-t border-white/10 space-y-2">' +
      '<div class="text-[10.5px] leading-relaxed" style="color:#7f8fc4">全部为演示用 mock 数据，未连接后端。<br>事实源：docs/requirements-v1-dev.md</div>' +
      '<div class="rt-legend" style="color:#8fa0d8">' +
      '<span><b style="color:#6ee7c8">●</b> 已实现</span><span><b style="color:#f5cf7a">●</b> 部分实现</span><span><b style="color:#f0a8e0">●</b> 需新增接口</span></div></div></nav>';
    side.innerHTML = html;

    // 面包屑
    const crumb = (cfg.crumb || []).map((c, i, a) =>
      (i === a.length - 1)
        ? '<span class="text-[#2a3252] font-semibold">' + RT.esc(c.label) + '</span>'
        : '<a class="text-[#66709a] hover:underline" href="' + (c.href || '#') + '">' + RT.esc(c.label) + '</a>'
    ).join('<span class="rt-crumb-sep mx-2">/</span>');

    const stateSeg = RT.stateSwitcher(cfg.states || ['normal', 'loading', 'empty', 'error']);

    document.getElementById('topbar').innerHTML = '' +
      '<div class="flex items-center gap-3 flex-wrap">' +
      '  <button class="rt-btn sm lg:hidden" id="rt-burger">☰ 导航</button>' +
      '  <div><div class="flex items-center gap-2">' +
      '    <h1 class="text-[17px] font-bold">' + RT.esc(cfg.title) + '</h1>' +
      (cfg.state ? RT.tag(cfg.state) : '') +
      '  </div><div class="text-[12px] mt-0.5">' + crumb + '</div></div>' +
      (cfg.subtitle ? '<div class="rt-hint ml-1">' + RT.esc(cfg.subtitle) + '</div>' : '') +
      '</div>' +
      '<div class="flex items-center gap-2 flex-wrap justify-end">' +
      (stateSeg ? '<div class="text-right"><div class="text-[10px] uppercase tracking-wider text-[#8a93b3] mb-1">页面状态演示</div>' + stateSeg + '</div>' : '') +
      '</div>';

    const burger = document.getElementById('rt-burger');
    if (burger) burger.onclick = () => side.classList.toggle('open');

    /* 状态切换器事件委托（一次绑定，全局生效） */
    const bar = document.getElementById('topbar');
    if (bar && !bar.dataset.segBound) {
      bar.dataset.segBound = '1';
      bar.addEventListener('click', function (e) {
        const b = e.target.closest('#rt-seg button');
        if (b) RT.applyState(b.dataset.st);
      });
    }

    RT.mountLegend(cfg.legend !== false);
    RT.mountFooter(cfg.src);
    if (cfg.onState) RT.onState(cfg.onState);

    /* 默认状态：优先 normal，否则取清单第一项 */
    const first = (cfg.states && cfg.states.length) ? cfg.states[0] : 'normal';
    RT.applyState(cfg.states && cfg.states.indexOf('normal') >= 0 ? 'normal' : first);
  };

  /* ---------------- 页面状态切换器 ---------------- */
  const STATES = [
    { k: 'normal',  t: '正常' },
    { k: 'loading', t: '加载中' },
    { k: 'empty',   t: '空态' },
    { k: 'error',   t: '错误态' },
    { k: 'perm',    t: '未登录/无权限' },
    { k: 'partial', t: '部分实现' },
    { k: 'new',     t: '需新增接口' }
  ];
  RT.stateSwitcher = (allow) => {
    const list = STATES.filter(s => allow.indexOf(s.k) >= 0);
    if (list.length <= 1) return '';
    return '<div class="rt-seg" id="rt-seg">' + list.map((s, i) =>
      '<button data-st="' + s.k + '" class="' + (i === 0 ? 'on' : '') + '">' + s.t + '</button>').join('') + '</div>';
  };
  RT.onState = function (fn) {
    RT._onState = fn;
    /* 关键：若页面在 RT.boot() 之后才注册渲染函数（boot 已经跑过一次 applyState，
       首屏是空的），这里必须立刻补渲染一次。
       此前 4 个页面正是「boot() → onState()」的顺序 ⇒ 双击打开主内容区空白，
       只有点过状态切换器才出现内容，因而被"点击后测量"的检查漏判。 */
    if (RT._started && RT._cur && typeof fn === 'function') {
      try { fn(RT._cur); } catch (e) { console.error('onState render failed', e); }
    }
  };
  RT.applyState = (k) => {
    RT._cur = k;
    document.querySelectorAll('#rt-seg button').forEach(b => b.classList.toggle('on', b.dataset.st === k));
    if (RT._onState) RT._onState(k);
  };
  RT.stateBanner = () => {
    const map = {
      loading: null,
      empty: '<div class="rt-alert info mb-4"><span>ⓘ</span><div><b>空态演示</b>：接口正常返回但命中 0 行 —— <code class="mono">code=0 · data.list=[]</code>。需求文档 §6.2：列表需区分「无数据」与「筛选无结果」。</div></div>',
      error: '<div class="rt-alert err mb-4"><span>⚠</span><div><b>错误态演示</b>：<code class="mono">HTTP 500 · code=500 · msg="服务内部错误"</code>。' +
        '后端在 GlobalExceptionHandler:86-91 刻意不泄漏内部细节，前端仅能展示这一句 + requestId；<a class="underline" href="system.html">错误码字典见系统页</a>。</div></div>',
      perm: '<div class="rt-alert warn mb-4"><span>🔒</span><div><b>未登录 / 权限不足（模拟态）</b>：' +
        '需求文档 §9.5 证实后端<b>没有</b>认证与授权（无 Security 依赖、无拦截器，接口全匿名）⇒ <b>不存在 401/403 分支</b>。' +
        '本状态是「若产品决定加登录」的占位，非当前真实行为 <span class="rt-badge new">需新增</span></div></div>',
      partial: '<div class="rt-alert warn mb-4"><span>◐</span><div><b>部分实现提示</b>：本页有区块依赖「代码里有但有缺口」的能力，已在角上标注 ' + RT.tag('partial') + ' 与缺口原因。</div></div>',
      new: '<div class="rt-alert err mb-4"><span>⚠</span><div><b>需后端补接口</b>：本页展示的数据形态在需求文档 §7 中标为【建议新增】，' +
        '后端<b>当前没有对应接口</b>。前端可先按此契约开发，但上线前必须等接口交付。</div></div>'
    };
    return map[RT._cur] || '';
  };
  RT.is = (k) => RT._cur === k;

  /* ---------------- 通用状态渲染 ---------------- */
  RT.skeleton = (rows, cols) => {
    let h = '';
    for (let r = 0; r < rows; r++) {
      h += '<tr>' + Array.from({ length: cols }).map((_, c) =>
        '<td><div class="rt-sk" style="width:' + (c === 0 ? 42 : 60 + ((r * 7 + c * 13) % 32)) + '%"></div></td>').join('') + '</tr>';
    }
    return h;
  };
  /* text 视为纯文本（转义）；sub 视为可信 HTML（页面内字面量，可含 <code>/<RT.ev()>）。
     契约说明写进 README：调用方若要往 sub 插用户数据，必须先自行 RT.esc。 */
  RT.emptyRow = (cols, text, sub) =>
    '<tr><td colspan="' + cols + '"><div class="rt-empty"><div class="ic">— — —</div>' +
    '<div class="mt-2 text-[13.5px] font-semibold text-[#4a5378]">' + RT.esc(text || '暂无数据') + '</div>' +
    (sub ? '<div class="text-[12px] mt-1">' + sub + '</div>' : '') + '</div></td></tr>';
  RT.errRow = (cols) =>
    '<tr><td colspan="' + cols + '"><div class="rt-empty"><div class="ic">⚠</div>' +
    '<div class="mt-2 text-[13.5px] font-semibold" style="color:#b3261e">服务内部错误</div>' +
    '<div class="text-[12px] mt-1 mono">code=500 · msg="服务内部错误" · 细节仅存在于服务端日志</div></div></td></tr>';

  /* ---------------- 图例条 ---------------- */
  RT.mountLegend = (on) => {
    const el = document.getElementById('legend');
    if (!el || !on) return;
    el.innerHTML = '<div class="rt-card-bd py-3 flex items-center gap-4 flex-wrap">' +
      '<span class="text-[11px] uppercase tracking-wider text-[#8a93b3] font-bold">状态图例</span>' +
      RT.tag('done', '已实现') + '<span class="rt-hint">后端接口/字段真实存在，前端可直接对接</span>' +
      RT.tag('partial') + '<span class="rt-hint">存在但有缺口（数据失真 / 无出口 / 死代码）</span>' +
      RT.tag('new') + '<span class="rt-hint">代码中未发现，需后端补接口</span>' +
      '<span class="flex-1"></span>' + RT.badge('muted', '⌗ 每块右上角为需求文档 / 代码证据定位') + '</div>';
  };

  /* ---------------- 页脚 ---------------- */
  RT.mountFooter = (src) => {
    const el = document.getElementById('foot');
    if (!el) return;
    el.innerHTML = '<div class="pt-3 pb-10 text-[11.5px] text-[#8a93b3] leading-relaxed border-t border-[#e4e8f2] mt-6">' +
      '<div>本页面为<b>静态原型</b>：不连后端、不含业务逻辑、图表为 CSS/SVG 占位。所有数据均为演示用 mock。</div>' +
      '<div class="mt-1">事实源：' + RT.esc(src || 'docs/requirements-v1-dev.md') +
      ' · 后端基线：rtb-bidding-engine @ perf-mysql-cpm-seed（只读）</div></div>';
  };

  /* ---------------- 弹窗 / 抽屉 ---------------- */
  RT.modal = (title, bodyHtml, footHtml) => {
    let mask = document.getElementById('rt-mask');
    if (!mask) {
      mask = document.createElement('div');
      mask.id = 'rt-mask'; mask.className = 'rt-mask';
      mask.addEventListener('click', (e) => { if (e.target === mask) RT.closeModal(); });
      document.body.appendChild(mask);
    }
    mask.innerHTML = '<div class="rt-modal">' +
      '<div class="rt-card-hd"><div class="rt-sec-title flex-1">' + title + '</div>' +
      '<button class="rt-btn sm" onclick="RT.closeModal()">关闭 ✕</button></div>' +
      '<div class="rt-card-bd">' + bodyHtml + '</div>' +
      (footHtml ? '<div class="rt-card-hd" style="border-top:1px solid var(--line-soft);border-bottom:none;justify-content:flex-end">' + footHtml + '</div>' : '') +
      '</div>';
    mask.style.display = 'flex';
  };
  RT.closeModal = () => { const m = document.getElementById('rt-mask'); if (m) m.style.display = 'none'; };

  /* ---------------- 轻提示（原型内唯一的"操作反馈"通道） ---------------- */
  RT.toast = function (msg, tone) {
    let host = document.getElementById('rt-toasts');
    if (!host) {
      host = document.createElement('div');
      host.id = 'rt-toasts';
      host.style.cssText = 'position:fixed;right:18px;bottom:18px;z-index:80;display:flex;flex-direction:column;gap:8px;max-width:460px';
      document.body.appendChild(host);
    }
    const el = document.createElement('div');
    const c = { done: ['#e6f5f0', '#bfe4d8', '#075643'], warn: ['#fdf3e0', '#f0dcae', '#6f4800'],
                err: ['#fdeceb', '#f3cdc9', '#7d221c'], info: ['#eef3ff', '#d2ddf8', '#23408f'] }[tone || 'info'];
    el.style.cssText = 'background:' + c[0] + ';border:1px solid ' + c[1] + ';color:' + c[2] +
      ';font-size:12.5px;line-height:1.7;padding:10px 13px;border-radius:10px;box-shadow:0 6px 22px rgba(16,24,64,.12);' +
      'opacity:0;transform:translateY(6px);transition:.18s ease';
    el.innerHTML = RT.esc(msg);
    host.appendChild(el);
    requestAnimationFrame(function () { el.style.opacity = '1'; el.style.transform = 'none'; });
    setTimeout(function () { el.style.opacity = '0'; el.style.transform = 'translateY(6px)'; setTimeout(function () { el.remove(); }, 220); }, 3800);
  };

  /* ---------------- 卡片壳 ---------------- */
  RT.card = (title, badgesHtml, bodyHtml, opts) => {
    opts = opts || {};
    return '<section class="rt-card mb-5">' +
      '<div class="rt-card-hd"><h2 class="rt-sec-title">' + title + '</h2>' + (badgesHtml || '') +
      (opts.right ? '<span class="flex-1"></span>' + opts.right : '') + '</div>' +
      '<div class="rt-card-bd">' + bodyHtml + '</div></section>';
  };

  /* ---------------- 高亮 JSON ---------------- */
  RT.json = (obj) => {
    let s;
    try { s = JSON.stringify(obj, null, 2); } catch (e) { s = String(obj); }
    return '<pre class="rt-pre">' + RT.esc(s)
      .replace(/&quot;([^&]*?)&quot;(\s*:)/g, '<span class="k">"$1"</span>$2')
      .replace(/:\s(&quot;[^]*?&quot;)/g, ': <span class="s">$1</span>')
      .replace(/:\s(-?\d+\.?\d*)/g, ': <span class="n">$1</span>')
      .replace(/:\s(null)/g, ': <span class="c">null</span>') + '</pre>';
  };

  global.RT = RT;

  /* Tailwind CDN 不可达（离线 / 内网）时启用降级排版层，并给出可见提示。
   * 判定方式：Tailwind 运行时会向 document 注入 <style>；且 body 的 font-family
   * 由 app.css 提供，因此改用「工具类是否生效」做直接探测。 */
  function detectTailwind() {
    const probe = document.createElement('div');
    probe.className = 'flex';
    probe.style.position = 'absolute';
    probe.style.visibility = 'hidden';
    probe.innerHTML = '<span style="display:block;height:20px;width:20px"></span><span style="display:block;height:20px;width:20px"></span>';
    document.body.appendChild(probe);
    const works = getComputedStyle(probe).display === 'flex';
    probe.remove();
    return works;
  }

  function bootTailwindGuard() {
    if (detectTailwind()) return;
    document.documentElement.classList.add('no-tw');
    const tip = document.createElement('div');
    tip.id = 'rt-offline-tip';
    tip.innerHTML = '<b>离线降级模式</b>：Tailwind CDN 不可达，已启用 app.css 内置的布局降级层。'
      + '组件样式（卡片 / 表格 / 徽章 / 图表）完整可用，仅栅格间距为近似值。联网后刷新即为最佳效果。';
    document.body.appendChild(tip);
    setTimeout(function () { tip.remove(); }, 9000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootTailwindGuard);
  } else { bootTailwindGuard(); }
})(window);
