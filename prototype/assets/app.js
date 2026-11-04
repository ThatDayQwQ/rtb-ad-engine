/* =====================================================================
   共享外壳：左侧导航 / 顶栏 / 图例 / 状态徽章 / 页面状态切换
   只放版式与交互，业务数据一律在 ../mock-data.js
   ===================================================================== */
(function () {
  'use strict';

  /* 导航：按使用者分组（方案 A）
     广告主控制台 = 客户日常使用的三页；
     平台工具 = 非广告主功能，供平台侧排查与演示竞价链路。
     计划新建/编辑是二级页，不进导航。 */
  var NAV = [
    { group: '广告主控制台', items: [
      { id: 'index', href: 'index.html', label: '数据大盘' },
      { id: 'campaigns', href: 'campaigns.html', label: '广告计划管理' },
      { id: 'billing', href: 'billing.html', label: '花费与账单' }
    ]},
    { group: '平台工具', note: '非广告主功能 · 供平台侧排查与演示', items: [
      { id: 'bid-simulator', href: 'bid-simulator.html', label: '竞价模拟台' },
      { id: 'bid-details', href: 'bid-details.html', label: '竞价明细' }
    ]}
  ];

  /* 演示模式：正常 / 加载中 / 空态 / 错误态 */
  var DEMO_STATES = [
    { key: 'normal', label: '正常' },
    { key: 'loading', label: '加载中' },
    { key: 'empty', label: '空态' },
    { key: 'error', label: '错误态' }
  ];

  var ST = {
    done:    { cls: 'done',    icon: '🟢', label: '已实现' },
    partial: { cls: 'partial', icon: '🟡', label: '部分实现' },
    mock:    { cls: 'mock',    icon: '🔴', label: 'Mock 占位' }
  };

  /* ---------------- 工具 ---------------- */
  function esc(s) {
    if (s === null || s === undefined) return '';
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function num(v, d) {
    if (v === null || v === undefined || v === '' || isNaN(v)) return '—';
    var s = (d === undefined || d === null) ? String(Number(v)) : Number(v).toFixed(d);
    var p = s.split('.');
    p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return p.join('.');
  }
  function int(v) { return num(v, 0); }
  function money(v, d) { return num(v, d === undefined ? 2 : d); }
  function pct(v, d) {
    if (v === null || v === undefined || isNaN(v)) return '—';
    return Number(v).toFixed(d === undefined ? 2 : d) + '%';
  }

  /* 状态徽章：hover 用一句业务话说明这个功能现在能不能用 */
  function badge(kind, tip, text) {
    var m = ST[kind] || ST.mock;
    var t = tip ? ' data-ev="' + esc(tip) + '"' : '';
    return '<span class="rt-badge ' + m.cls + '"' + t + '>' + m.icon + ' ' + esc(text || m.label) + '</span>';
  }
  function tag(text, cls) {
    return '<span class="rt-badge ' + (cls || 'plain') + '">' + esc(text) + '</span>';
  }

  /* 图例（每页左上角） */
  function legend() {
    return '<div class="rt-legend">' +
      '<span class="rt-legend-t">功能状态</span>' +
      badge('done', '后端已有对应接口，可正常使用') +
      '<span class="rt-hint">可正常使用</span>' +
      badge('partial', '后端有真实数据，但缺一个查询接口') +
      '<span class="rt-hint">数据有，接口待补</span>' +
      badge('mock', '后端暂无该接口或数据，页面为演示') +
      '<span class="rt-hint">演示数据</span>' +
      '</div>';
  }

  /* ---------------- 页面状态占位 ---------------- */
  function skeleton(rows, cols) {
    rows = rows || 6; cols = cols || 4;
    var out = '';
    for (var r = 0; r < rows; r++) {
      out += '<tr>';
      for (var i = 0; i < cols; i++) {
        var w = i === 0 ? '56%' : (i === cols - 1 ? '32%' : '68%');
        out += '<td><div class="rt-sk" style="width:' + w + '"></div></td>';
      }
      out += '</tr>';
    }
    return out;
  }
  function skeletonBars(n) {
    var h = [58, 82, 40, 96, 66, 30, 74, 50];
    var out = '<div style="display:flex;align-items:flex-end;gap:10px;height:170px;padding:8px 4px 0">';
    for (var i = 0; i < (n || 8); i++) {
      out += '<div class="rt-sk" style="flex:1;height:' + h[i % h.length] + '%;border-radius:3px 3px 0 0"></div>';
    }
    return out + '</div>';
  }
  function emptyBox(title, sub, btnLabel, btnId) {
    return '<div class="rt-empty">' +
      '<svg width="72" height="52" viewBox="0 0 72 52" fill="none">' +
      '<rect x="1" y="1" width="70" height="50" rx="6" stroke="#d8dbe0" stroke-dasharray="4 3"/>' +
      '<path d="M12 38l12-14 10 9 8-11 18 16" stroke="#c9cdd4" stroke-width="2" fill="none"/></svg>' +
      '<div class="rt-empty-t">' + esc(title) + '</div>' +
      (sub ? '<div class="rt-empty-s">' + sub + '</div>' : '') +
      (btnLabel ? '<div class="mt12"><button class="rt-btn pri" id="' + esc(btnId || 'rt-empty-btn') + '">' +
        esc(btnLabel) + '</button></div>' : '') +
      '</div>';
  }
  function errBox(title, sub, retryId) {
    return '<div class="rt-empty">' +
      '<svg width="56" height="56" viewBox="0 0 56 56" fill="none">' +
      '<circle cx="28" cy="28" r="26" stroke="#f6c9c5" stroke-width="3"/>' +
      '<path d="M28 15v18" stroke="#d54941" stroke-width="3" stroke-linecap="round"/>' +
      '<circle cx="28" cy="40" r="2.6" fill="#d54941"/></svg>' +
      '<div class="rt-empty-t">' + esc(title) + '</div>' +
      '<div class="rt-empty-s">' + sub + '</div>' +
      '<div class="mt12"><button class="rt-btn" id="' + esc(retryId || 'rt-retry') + '">重新加载</button></div>' +
      '</div>';
  }
  function emptyRow(cols, text, sub) {
    return '<tr><td colspan="' + cols + '" style="text-align:center;padding:38px 12px">' +
      '<div style="font-size:13px;color:#4e5969">' + esc(text) + '</div>' +
      (sub ? '<div class="rt-hint" style="margin-top:6px">' + sub + '</div>' : '') + '</td></tr>';
  }
  function errRow(cols, text) {
    return '<tr><td colspan="' + cols + '" style="text-align:center;padding:32px 12px;color:#a63b34;font-size:13px">' +
      esc(text) + '</td></tr>';
  }

  /* ---------------- 外壳渲染 ---------------- */
  function boot(cfg) {
    var page = cfg.page;
    var states = (cfg.states && cfg.states.length) ? cfg.states
      : DEMO_STATES.map(function (s) { return s.key; });

    var side = '';
    NAV.forEach(function (g) {
      side += '<div class="rt-nav-group">' + esc(g.group) + '</div>';
      /* 「平台工具」分组下加一行定位说明，标清这不是广告主的功能 */
      if (g.note) side += '<div class="rt-nav-note">' + esc(g.note) + '</div>';
      g.items.forEach(function (it) {
        side += '<a class="rt-nav-item' + (it.id === page ? ' on' : '') + '" href="' + it.href + '">' +
          esc(it.label) + '</a>';
      });
    });
    document.getElementById('side-nav').innerHTML = side;

    var opts = DEMO_STATES.filter(function (s) { return states.indexOf(s.key) >= 0; })
      .map(function (s) { return '<option value="' + s.key + '">' + s.label + '</option>'; }).join('');
    document.getElementById('topbar').innerHTML =
      '<div class="rt-crumb">' + esc(cfg.crumb || '') + ' <b>' + esc(cfg.title || '') + '</b></div>' +
      '<div class="rt-top-right">' +
        '<span class="rt-hint">演示模式</span>' +
        '<select class="rt-sel" id="rt-demo-sel" style="width:104px;height:28px">' + opts + '</select>' +
        '<span class="rt-badge plain">优化师 · 演示账户</span>' +
      '</div>';

    var host = document.getElementById(cfg.mount || 'page');
    host.innerHTML = '<div id="rt-legend-slot"></div><div id="rt-state-slot"></div><div id="rt-content"></div>';
    document.getElementById('rt-legend-slot').innerHTML = legend();

    var sel = document.getElementById('rt-demo-sel');
    if (sel) sel.addEventListener('change', function () { apply(sel.value); });

    RT._cfg = cfg; RT._started = true;
    apply(states.indexOf('normal') >= 0 ? 'normal' : states[0]);
  }

  var STATE_META = {
    loading: { cls: 'load',  html: '<span class="rt-spin"></span><span>正在加载数据…</span>' },
    empty:   { cls: 'empty', html: '<b>空态</b><span>当前筛选条件下没有数据</span>' },
    error:   { cls: 'err',   html: '<b>错误态</b><span>数据加载失败，请稍后重试</span>' }
  };

  function apply(s) {
    if (!RT._cfg) return;
    RT._cur = s;
    var sel = document.getElementById('rt-demo-sel');
    if (sel) sel.value = s;
    var slot = document.getElementById('rt-state-slot');
    var m = STATE_META[s];
    if (slot) slot.innerHTML = m ? '<div class="rt-statebar ' + m.cls + '">' + m.html + '</div>' : '';
    if (RT._cfg.onState) RT._cfg.onState(s);
  }

  function onState(fn) {
    RT._cfg.onState = fn;
    if (RT._started && RT._cur) fn(RT._cur);
  }

  function toast(text) {
    var t = document.getElementById('rt-toast');
    if (!t) { t = document.createElement('div'); t.id = 'rt-toast'; t.className = 'rt-toast'; document.body.appendChild(t); }
    t.textContent = text; t.classList.add('on');
    clearTimeout(toast._tm);
    toast._tm = setTimeout(function () { t.classList.remove('on'); }, 2400);
  }

  function modal(title, bodyHtml, footerHtml) {
    var m = document.getElementById('rt-modal-mask');
    if (!m) {
      m = document.createElement('div');
      m.className = 'rt-mask'; m.id = 'rt-modal-mask';
      m.innerHTML = '<div class="rt-modal"><div class="rt-modal-h"><span class="rt-modal-t"></span>' +
        '<button class="rt-modal-x" type="button">×</button></div>' +
        '<div class="rt-modal-b"></div><div class="rt-modal-f"></div></div>';
      document.body.appendChild(m);
      m.addEventListener('click', function (e) { if (e.target === m) closeModal(); });
      m.querySelector('.rt-modal-x').addEventListener('click', closeModal);
    }
    m.querySelector('.rt-modal-t').innerHTML = title;
    m.querySelector('.rt-modal-b').innerHTML = bodyHtml;
    var f = m.querySelector('.rt-modal-f');
    f.innerHTML = footerHtml || '';
    f.style.display = footerHtml ? 'flex' : 'none';
    m.classList.add('on');
  }
  function closeModal() {
    var m = document.getElementById('rt-modal-mask');
    if (m) m.classList.remove('on');
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });

  /* Tailwind 离线检测 */
  function twProbe() {
    var d = document.createElement('div');
    d.className = 'hidden';
    d.style.position = 'absolute'; d.style.width = '0'; d.style.height = '0';
    document.body.appendChild(d);
    var on = getComputedStyle(d).display === 'none';
    d.remove();
    return on;
  }

  window.RT = {
    NAV: NAV, DEMO_STATES: DEMO_STATES, ST: ST,
    esc: esc, num: num, int: int, money: money, pct: pct,
    badge: badge, tag: tag, legend: legend,
    boot: boot, apply: apply, onState: onState,
    is: function (s) { return RT._cur === s; },
    skeleton: skeleton, skeletonBars: skeletonBars,
    emptyBox: emptyBox, errBox: errBox, emptyRow: emptyRow, errRow: errRow,
    toast: toast, modal: modal, closeModal: closeModal,
    _cfg: null, _cur: null, _started: false
  };

  document.addEventListener('DOMContentLoaded', function () {
    if (!twProbe()) {
      document.body.classList.add('no-tw', 'tw-off');
      var tip = document.getElementById('rt-offline-tip');
      if (tip) tip.innerHTML = '当前环境未加载 Tailwind（离线），已启用内置样式，版式仍完整。';
    }
  });
})();
