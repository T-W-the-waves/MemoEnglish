/* ============================================================
   默写台 · MomoEnglish — 前端单页应用（原生 JS，无构建依赖）
   ============================================================ */
'use strict';

/* ---------------- 图标 ---------------- */
const I = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
const ICONS = {
  home: I('<path d="M4 11.2 12 4l8 7.2V19a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z"/>'),
  pen: I('<path d="M4 20l1-4.5L16.5 4l3.5 3.5L8.5 19z"/><path d="M14 6.5l3.5 3.5"/>'),
  book: I('<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v15.5H6.5A2.5 2.5 0 0 0 4 21z"/><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H19"/><path d="M8 7.5h7M8 11h5"/>'),
  quiz: I('<rect x="4" y="4" width="16" height="16" rx="3.5"/><path d="M8.2 12.2l2.6 2.6 5-5.2"/>'),
  flame: I('<path d="M12 3.5c.6 3.2 4.5 4.6 4.5 8.8a4.5 4.5 0 0 1-9 0c0-1.7.8-2.7 1.8-3.7.1 1.8.9 2.8 1.8 3.1 0-3.2.3-5.6.9-8.2z"/><path d="M9.8 21h4.4"/>'),
  chart: I('<path d="M4 20h16"/><path d="M7 20v-7M12 20V5M17 20v-10"/>'),
  arrowLeft: I('<path d="M19 12H5M11 6l-6 6 6 6"/>'),
  arrowRight: I('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  speaker: I('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
  refresh: I('<path d="M20 11a8 8 0 0 0-14.7-4M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.7 4M20 20v-4h-4"/>'),
  spark: I('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>'),
  skip: I('<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>')
};

/* ---------------- 模式配置 ---------------- */
const MODES = {
  dictation: {
    name: '默写台', en: 'DICTATION', tint: 'accent', icon: 'pen',
    tag: '看中文写拼写 · 听音拼写 · 例句挖空',
    desc: '最朴素的输出训练：看到中文释义、听到发音、或面对挖空的例句，把单词一个字母不差地敲出来。三种题型轮转，答错的词会带着首字母提示再回来，直到写对为止。',
    points: [
      ['取材', '优先今日队列里的薄弱词、未完成词与顽固词，其余随机补足'],
      ['题型', '看中文拼写 / 听音拼写 / 例句挖空 轮转；提示分两级，看答案记为错'],
      ['回流', '一组结束后，可把拼错的词一键提前回墨墨今日复习']
    ],
    sizes: [6, 10, 15, 20], defaultSize: 10, foot: '约 2–4 分钟'
  },
  context: {
    name: '语境工坊', en: 'IN CONTEXT', tint: 'teal', icon: 'book',
    tag: '语境短文 · 逐空填写 · 先读后写',
    desc: '把一组词放回句子里：读一段连贯的语境，在空格里填入正确的单词。默认使用 Tatoeba 双语例句离线组篇；配置大模型后，会改写成语境更完整的原创短文。',
    points: [
      ['组篇', '默认为离线双语例句；配置 AI 后生成 3–5 句连贯短文，失败自动降级'],
      ['作答', '在句中的空格里直接输入单词，按 Enter 跳到下一空'],
      ['反馈', '全部填完后逐空标红，并在总结里列出每个错词']
    ],
    sizes: [4, 5, 6], defaultSize: 5, foot: '一篇 4–6 空'
  },
  quiz: {
    name: '辨析闯关', en: 'DISCRIMINATION', tint: 'gold', icon: 'quiz',
    tag: '形近拼写 · 中英互辨 · 四选一',
    desc: '不做拼写输出，专练“认得准”：从中文选出唯一正确的拼写（干扰项都是形近的错拼），或从英文选出正确释义。适合快速过词、对抗形近混淆。',
    points: [
      ['形近干扰', '干扰项按换位、缺字母、多字母、替换元音等方式生成，且避开真实单词'],
      ['交替出题', '看中文选拼写 与 看英文选释义 交替出现；键盘 1–4 / A–D 可作答'],
      ['即时纠错', '选错立即标红，并给出音标、释义与例句']
    ],
    sizes: [6, 8, 10, 12], defaultSize: 8, foot: '四选一 · 即时反馈'
  },
  sticky: {
    name: '顽固词攻坚', en: 'STUBBORN WORDS', tint: 'red', icon: 'flame',
    tag: '只取顽固词 · 答对两次才过关 · 连击计分',
    desc: '把墨墨标记为 STICKING 的词、最近反馈为「模糊 / 忘记」的词和你自己练错过的词集中起来，用混合题型连续攻击。每个词要连续答对两次才算过关，中途答错连击清零。',
    points: [
      ['只取硬骨头', 'STICKING 顽固词 ∪ 首答/上次反馈为模糊或忘记 ∪ 本地错词本'],
      ['两次过关', '同一个词连续答对两次才移除；答错后连击清零，改天题型重来'],
      ['连击反馈', '顶部实时显示连击数，一组结束统计最高连击']
    ],
    sizes: [8, 12, 16, 20], defaultSize: 12, foot: '答对两次过关'
  }
};
const MODE_NAMES = { dictation: '默写台', context: '语境工坊', quiz: '辨析闯关', sticky: '顽固词攻坚' };

/* ---------------- 状态 ---------------- */
const SETTING_KEY = 'momo-write-settings-v1';
const S = {
  overview: null, forecast: null, forecastLoading: false, forecastError: '',
  view: 'home', session: null, run: null, lookup: {}, settings: { sizes: {} }, prepSize: {}
};

/* ---------------- 工具 ---------------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function fmtDur(ms) {
  ms = Math.max(0, ms || 0);
  if (ms < 60000) return (ms / 1000).toFixed(1).replace(/\.0$/, '') + ' 秒';
  const m = Math.floor(ms / 60000), s = Math.round((ms % 60000) / 1000);
  return m + ' 分 ' + (s ? s + ' 秒' : '');
}
function fmtWhen(ts) {
  const d = new Date(ts * 1000);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}月${d.getDate()}日 ${p(d.getHours())}:${p(d.getMinutes())}`;
}
function fmtWhenShort(ts) {
  const d = new Date(ts * 1000);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
function defaultSizes() { const o = {}; Object.keys(MODES).forEach(k => { o[k] = MODES[k].defaultSize; }); return o; }
function loadSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTING_KEY) || '{}');
    S.settings = { sizes: Object.assign(defaultSizes(), raw && raw.sizes ? raw.sizes : {}) };
  } catch (e) { S.settings = { sizes: defaultSizes() }; }
}
function saveSettings() { try { localStorage.setItem(SETTING_KEY, JSON.stringify(S.settings)); } catch (e) { /* ignore */ } }

function toast(msg, kind = 'info') {
  const root = $('#toast-root');
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 260); }, kind === 'error' ? 4400 : 3000);
}
function showLoading(title, sub) {
  let el = $('#loading-cover');
  if (!el) { el = document.createElement('div'); el.id = 'loading-cover'; el.className = 'loading-cover'; document.body.appendChild(el); }
  el.innerHTML = `<div class="loading-box"><div class="spinner"></div><b>${esc(title)}</b><span>${esc(sub || '')}</span></div>`;
}
function hideLoading() { const el = $('#loading-cover'); if (el) el.remove(); }

function askModal({ title, body, buttons }) {
  return new Promise((resolve) => {
    const root = $('#overlay-root');
    root.innerHTML = `<div class="overlay"><div class="modal" role="dialog" aria-modal="true"><h3>${esc(title)}</h3><p>${body}</p><div class="modal-actions">${buttons.map((b, i) => `<button class="btn ${b.cls || 'btn-ghost'} btn-sm" data-modal-idx="${i}">${esc(b.label)}</button>`).join('')}</div></div></div>`;
    $$('[data-modal-idx]', root).forEach(btn => btn.addEventListener('click', () => {
      const val = buttons[+btn.dataset.modalIdx].value;
      root.innerHTML = '';
      resolve(val);
    }));
  });
}

async function api(path, opts = {}) {
  let res;
  try {
    res = await fetch(path, {
      method: opts.method || 'GET',
      headers: { 'Content-Type': 'application/json' },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
    });
  } catch (e) { throw new Error('连不上本地服务，请确认 MomoEnglish.py 仍在运行'); }
  let data = null;
  try { data = await res.json(); } catch (e) { throw new Error('服务返回了无法解析的内容'); }
  if (!data.ok) throw new Error(data.error || ('请求失败（' + res.status + '）'));
  return data.data;
}

function speak(text) {
  if (!('speechSynthesis' in window)) { toast('当前浏览器不支持语音合成，可以看音标作答', 'info'); return; }
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = 0.92;
    const vs = synth.getVoices().filter(v => /^en/i.test(v.lang));
    if (vs.length) {
      const pref = vs.find(v => /Google US English|Microsoft (Aria|Zira|Jenny|Guy|Davis)|Samantha|Alex/i.test(v.name)) || vs[0];
      u.voice = pref;
    }
    synth.speak(u);
  } catch (e) { /* ignore */ }
}

/* ---------------- 侧边栏 ---------------- */
function renderSidebar() {
  const ov = S.overview;
  const nav = [
    ['home', '总览', 'home'],
    ['dictation', '默写台', 'pen'],
    ['context', '语境工坊', 'book'],
    ['quiz', '辨析闯关', 'quiz'],
    ['sticky', '顽固词攻坚', 'flame'],
    ['skip', '免默写', 'skip'],
    ['dashboard', '学习数据', 'chart']
  ];
  const el = $('#sidebar');
  el.innerHTML = `
    <div class="brand">
      <div class="brand-mark">写</div>
      <div><div class="brand-name">默写台</div><div class="brand-sub">MOMOENGLISH</div></div>
    </div>
    <div class="nav-label">TRAINING</div>
    <nav>
      ${nav.map(([key, label, icon]) => `<button class="nav-item" data-action="nav" data-view="${key}">${ICONS[icon]}<span>${label}</span>${key === 'sticky' && ov ? `<span class="nav-count">${ov.counts.sticky}</span>` : ''}${key === 'skip' && ov ? `<span class="nav-count">${ov.counts.skip_write}</span>` : ''}</button>`).join('')}
    </nav>
    <div class="side-foot">
      <div class="side-status"><i class="dot ${ov && ov.memo.authorized ? '' : 'off'}"></i><span>墨墨 API ${ov && ov.memo.authorized ? '已连接' : '未连接'}</span></div>
      <div class="side-status"><i class="dot ${ov && ov.ai.enabled ? '' : 'off'}"></i><span>${ov && ov.ai.enabled ? 'AI 语境已开启' : 'AI 语境未配置'}</span></div>
      <div class="side-ver">v0.2 · FastAPI · 仅在本机运行</div>
    </div>`;
  activateNav();
}
function activateNav() { $$('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.view === S.view)); }

/* ---------------- 视图切换 ---------------- */
function renderView(view) {
  S.view = view;
  activateNav();
  const main = $('#main');
  if (view === 'dashboard') main.innerHTML = renderDashboard();
  else if (view === 'skip') { main.innerHTML = renderSkipPage(); loadSkipList(); }
  else if (MODES[view]) main.innerHTML = renderPrep(view);
  else main.innerHTML = renderHome();
  window.scrollTo({ top: 0 });
}
function go(view) {
  if (S.session) { toast('正在练习中，先退出当前这组练习', 'info'); return; }
  if (view === 'home' && !S.forecast && !S.forecastLoading) loadForecast(false);
  if (view === 'dashboard' && !S.forecast && !S.forecastLoading) loadForecast(false);
  renderView(view);
}

/* ---------------- 总览 ---------------- */
function renderBars(days, big) {
  if (!days || !days.length) return '';
  const max = Math.max(1, ...days.map(d => d.count || 0));
  return `<div class="bars ${big ? 'big-bars' : ''}">` + days.map((d, i) => {
    const h = d.count == null ? 6 : Math.max(5, Math.round((d.count / max) * 100));
    return `<div class="bar-col ${i === 0 ? 'today' : ''}" title="${esc(d.date)} · ${d.count == null ? '—' : d.count} 词"><span class="bar-val">${d.count == null ? '—' : d.count}</span><div class="bar-track"><i class="bar" style="height:${h}%"></i></div><span class="bar-lab">${esc(d.label)}</span></div>`;
  }).join('') + `</div>`;
}

function forecastCardHtml(f) {
  if (f) {
    return `<div class="card forecast-card">
      <div class="card-head">
        <div><div class="eyebrow">FORECAST</div><h3 class="card-title">未来 7 天复习量</h3></div>
      </div>
      ${renderBars(f.days)}
      <div class="forecast-meta" style="margin-top:12px"><span class="pill">计划总量 ${f.total_plan == null ? '—' : f.total_plan} 词</span><span class="pill">顽固词 ${f.sticky} 个</span></div>
      <button class="link-btn" data-action="nav" data-view="dashboard" style="margin-top:12px">查看学习数据 →</button>
    </div>`;
  }
  if (S.forecastError) {
    return `<div class="card forecast-card">
      <div class="card-head"><div><div class="eyebrow">FORECAST</div><h3 class="card-title">未来 7 天复习量</h3></div></div>
      <div class="empty">预测暂时没有算出来：${esc(S.forecastError)}</div>
      <button class="btn btn-soft btn-sm" data-action="refresh-forecast" style="margin-top:12px;align-self:flex-start">${ICONS.refresh} 再试一次</button>
    </div>`;
  }
  const sk = Array.from({ length: 7 }).map(() => `<div class="bar-col"><span class="bar-val">&nbsp;</span><div class="bar-track"><i class="bar skeleton" style="height:46%"></i></div><span class="bar-lab">&nbsp;</span></div>`).join('');
  return `<div class="card forecast-card">
    <div class="card-head"><div><div class="eyebrow">FORECAST</div><h3 class="card-title">未来 7 天复习量</h3></div></div>
    <div class="bars">${sk}</div>
    <div class="list-sub" style="margin-top:10px">正在按天统计未来复习量…</div>
  </div>`;
}

function sessionRows(sessions, limit) {
  const list = (sessions || []).slice(0, limit);
  if (!list.length) return `<div class="empty">还没有练习记录。从上面的任意一种模式开始第一组吧。</div>`;
  return `<div class="list">` + list.map(s => {
    const acc = s.total ? Math.round(s.correct / s.total * 100) : 0;
    return `<div class="list-row">
      <span class="mode-tag-sm">${esc(MODE_NAMES[s.mode] || s.mode)}</span>
      <div class="grow"><div class="list-main">答对 ${s.correct} / 作答 ${s.total} · 正确率 ${acc}%</div><div class="list-sub">${fmtWhen(s.ts)} · 用时 ${fmtDur(s.duration_ms)}${s.advanced ? ' · 已回流 ' + s.advanced_count + ' 词' : ''}</div></div>
      <span class="pill ${acc >= 80 ? 'green' : acc >= 60 ? 'gold' : 'red'}">${acc}%</span>
    </div>`;
  }).join('') + `</div>`;
}

function errorBookRows(errs, limit) {
  if (!errs || !errs.length) return `<div class="empty">练错的词会自动收进这里，并在下一组优先出题。</div>`;
  return `<div class="list">` + errs.slice(0, limit).map(e => `<div class="list-row">
    <div class="grow"><div class="err-word">${esc(e.spelling)}</div><div class="list-sub">最近错因：${esc(e.last_error_type || '未分类')} · 连对 ${e.correct_streak}</div></div>
    <span class="pill ${e.correct_streak >= 3 ? 'green' : 'red'}">${e.correct_streak >= 3 ? '已攻克' : '错 ' + e.wrong_count + ' 次'}</span>
  </div>`).join('') + `</div>`;
}

function renderHome() {
  const ov = S.overview;
  if (!ov) return '';
  const t = ov.today, c = ov.counts, st = ov.stats;
  const date = new Date();
  const week = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'][date.getDay()];
  const dateLabel = `${date.getMonth() + 1}月${date.getDate()}日 · ${week}`;
  const init = !!(t && t.initialized);
  let title, sub, statsHtml, noteHtml = '';
  if (!t) {
    title = '正在准备今天的训练…';
    sub = '还没有同步数据，点击右上角的刷新按钮从墨墨拉取。';
  } else if (init) {
    title = `今日队列 ${t.count} 词，<br>先把最难的拼出来。`;
    sub = '墨墨今天的学习节奏已同步。默写台会优先出「首答模糊 / 顽固词」，其余随机补足；每组结束可以把错词一键送回墨墨。';
    statsHtml = `<div><span>今日队列</span><b>${t.count}<small>词</small></b></div><div><span>已完成</span><b>${t.done}<small>词</small></b></div><div><span>薄弱词</span><b>${c.weak}<small>个</small></b></div>`;
  } else {
    title = '今日队列还没初始化，<br>先用待复习词开练。';
    sub = '在墨墨 App 里打开一次之后，这里就能切回今日队列。在那之前，我们用「待复习 + 顽固词」保持手感。';
    statsHtml = `<div><span>待复习</span><b>${c.due}<small>词</small></b></div><div><span>顽固词</span><b>${c.sticky}<small>个</small></b></div><div><span>薄弱词</span><b>${c.weak}<small>个</small></b></div>`;
    if (t.note) noteHtml = `<div class="hero-note">${esc(t.note)}</div>`;
  }
  const modeCards = Object.keys(MODES).map(key => {
    const m = MODES[key];
    return `<button class="mode-card t-${m.tint}" data-action="open-mode" data-mode="${key}">
      <div class="mode-icon">${ICONS[m.icon]}</div>
      <div class="mode-name">${m.name}<span class="en">${m.en}</span></div>
      <p class="mode-tag">${m.tag}</p>
      <div class="mode-foot"><span>${m.defaultSize} 题默认 · ${m.foot}</span><span class="mode-arrow">→</span></div>
    </button>`;
  }).join('');
  const todayStr = new Date().toISOString().slice(0, 10);
  return `<div class="page">
    <div class="page-head">
      <div>
        <div class="eyebrow">OVERVIEW · ${dateLabel}</div>
        <h1 class="display">今天，把词写出来。</h1>
        <p class="sub">墨墨负责什么时候复习，默写台负责把它们真正拼对、用出来。</p>
      </div>
      <button class="btn btn-ghost" data-action="sync">${ICONS.refresh} 刷新队列</button>
    </div>

    <div class="hero-grid">
      <section class="hero">
        <div class="eyebrow light">TODAY · ${todayStr}</div>
        <h2 class="hero-title">${title}</h2>
        <p class="hero-sub">${sub}</p>
        ${noteHtml}
        <div class="hero-actions">
          <button class="btn btn-accent" data-action="start" data-mode="dictation">${ICONS.pen} 开始默写</button>
          <button class="btn btn-outline-light" data-action="open-mode" data-mode="sticky">${ICONS.flame} 直接攻坚顽固词</button>
        </div>
        <div class="hero-stats">${statsHtml}</div>
      </section>
      ${forecastCardHtml(S.forecast)}
    </div>

    <div class="section-head"><h2>四种练法</h2><span>同一套取词与错题引擎 · 不同的输出方式</span></div>
    <div class="mode-grid">${modeCards}</div>

    <div class="home-bottom">
      <section class="card card-pad">
        <div class="card-head"><div><div class="eyebrow">RECENT</div><h3 class="card-title">最近训练</h3></div></div>
        ${sessionRows(st.sessions, 5)}
      </section>
      <section class="card card-pad">
        <div class="card-head"><div><div class="eyebrow">ERROR BOOK</div><h3 class="card-title">错词本 · 优先出题</h3></div><span class="pill">${st.error_words} 词</span></div>
        ${errorBookRows(st.error_book, 5)}
      </section>
    </div>
  </div>`;
}

/* ---------------- 模式准备页 ---------------- */
function renderPrep(mode) {
  const m = MODES[mode];
  const ov = S.overview;
  const c = ov ? ov.counts : { sticky: 0, weak: 0, pool: 0, due: 0 };
  const size = S.prepSize[mode] || S.settings.sizes[mode] || m.defaultSize;
  let note;
  if (mode === 'sticky') note = `当前候选来自：${c.sticky} 个 STICKING 顽固词、${c.weak} 个薄弱词，以及本地错词本中的词；不足时从待复习池补足。`;
  else if (mode === 'context') note = ov && ov.ai.enabled ? `AI 语境已开启（${esc(ov.ai.model)}）；如果生成失败会自动降级为 Tatoeba 双语例句组篇。` : '当前未配置大模型，使用离线 Tatoeba 双语例句组篇。在环境变量里配置 MOMO_AI_KEY 后可生成原创短文。';
  else if (mode === 'dictation') note = ov && ov.today && ov.today.initialized ? `今日队列 ${ov.today.count} 词已同步，其中薄弱词 ${ov.today.weak} 个会优先出题。` : '今日队列未初始化，将从待复习词与顽固词中取词。';
  else note = '干扰项由形近错拼与其他词的释义随机组成；键盘 1–4 或 A–D 可直接作答。';
  return `<div class="page"><div class="prep">
    <button class="back-link" data-action="nav" data-view="home">${ICONS.arrowLeft} 返回总览</button>
    <div class="prep-hero">
      <div class="prep-icon t-${m.tint}">${ICONS[m.icon]}</div>
      <div><div class="eyebrow">${m.en}</div><h1>${m.name}</h1></div>
    </div>
    <p class="prep-desc">${m.desc}</p>
    <div class="prep-points">${m.points.map(([k, v]) => `<div class="prep-point"><b>${k}</b><span>${v}</span></div>`).join('')}</div>
    <div class="prep-controls">
      <span class="label">本组题量</span>
      <div class="seg">${m.sizes.map(n => `<button data-action="pick-size" data-mode="${mode}" data-size="${n}" class="${n === size ? 'on' : ''}">${n}</button>`).join('')}</div>
      <button class="btn btn-accent" data-action="start" data-mode="${mode}">开始训练 ${ICONS.arrowRight}</button>
    </div>
    <p class="prep-note">${note}</p>
  </div></div>`;
}

function pickSize(mode, n) {
  S.prepSize[mode] = n;
  S.settings.sizes[mode] = n;
  saveSettings();
  $$(`.seg button[data-mode="${mode}"]`).forEach(b => b.classList.toggle('on', +b.dataset.size === n));
}

/* ---------------- 学习数据 ---------------- */
function renderDashboard() {
  const ov = S.overview;
  if (!ov) return '';
  const st = ov.stats;
  const f = S.forecast || ov.forecast;
  const errTypes = st.error_types || [];
  const totalErr = errTypes.reduce((a, b) => a + b.count, 0);
  const palette = ['var(--red)', 'var(--gold)', 'var(--teal)', 'var(--accent)', 'var(--ink-3)'];
  const typesHtml = errTypes.length ? errTypes.map((t, i) => {
    const pct = totalErr ? Math.round(t.count / totalErr * 100) : 0;
    return `<div class="donut-row"><i class="swatch" style="background:${palette[i % palette.length]}"></i><span class="name">${esc(t.type)}</span><div class="track"><i style="width:${Math.max(4, pct)}%"></i></div><span class="num">${t.count}</span></div>`;
  }).join('') : `<div class="empty">还没有错题数据，练一组就会看到错因分布。</div>`;

  const errRows = st.error_book.length ? st.error_book.slice(0, 24).map(e => `<tr>
      <td class="word">${esc(e.spelling)}</td>
      <td class="num">${e.wrong_count}</td>
      <td class="num">${e.correct_streak}</td>
      <td><span class="tiny-tag">${esc(e.last_error_type || '未分类')}</span></td>
      <td>${e.correct_streak >= 3 ? '<span class="tiny-tag green">已攻克</span>' : '<span class="tiny-tag red">待攻克</span>'}</td>
    </tr>`).join('') : '';
  const sessRows = (st.sessions || []).length ? st.sessions.map(s => {
    const acc = s.total ? Math.round(s.correct / s.total * 100) : 0;
    return `<tr>
      <td>${fmtWhenShort(s.ts)}</td>
      <td><span class="tiny-tag">${esc(MODE_NAMES[s.mode] || s.mode)}</span></td>
      <td class="num">${s.correct}/${s.total}</td>
      <td class="num">${acc}%</td>
      <td class="num">${fmtDur(s.duration_ms)}</td>
      <td>${s.advanced ? '<span class="tiny-tag green">已回流 ' + s.advanced_count + ' 词</span>' : '<span class="tiny-tag">—</span>'}</td>
    </tr>`;
  }).join('') : '';

  return `<div class="page">
    <div class="page-head">
      <div>
        <div class="eyebrow">INSIGHTS</div>
        <h1 class="display">学习数据</h1>
        <p class="sub">本地记录每一次作答；复习量预测来自墨墨学习记录里的下次复习日期。</p>
      </div>
      <button class="btn btn-ghost" data-action="refresh-forecast">${ICONS.refresh} 重新统计预测</button>
    </div>

    <div class="stat-grid">
      <div class="stat-card"><div class="s-label">累计作答</div><div class="s-value">${st.drills}<small>次</small></div><div class="s-sub">含重试的每一次提交</div></div>
      <div class="stat-card"><div class="s-label">平均正确率</div><div class="s-value">${st.accuracy}<small>%</small></div><div class="s-sub">答对 ${st.correct} 次</div></div>
      <div class="stat-card"><div class="s-label">错词本</div><div class="s-value">${st.error_words}<small>词</small></div><div class="s-sub">连续答对 3 次记为已攻克：${st.mastered_words} 词</div></div>
      <div class="stat-card"><div class="s-label">计划总量</div><div class="s-value">${f && f.total_plan != null ? f.total_plan : '—'}<small>词</small></div><div class="s-sub">墨墨学习计划中的全部单词</div></div>
    </div>

    <div class="dash-grid">
      <section class="card dash-card">
        <div class="card-head"><div><div class="eyebrow">NEXT 7 DAYS</div><h3 class="card-title">未来 7 天复习量</h3></div>${f ? `<span class="pill">顽固词 ${f.sticky} 个</span>` : ''}</div>
        ${f ? renderBars(f.days, true) : (S.forecastError ? `<div class="empty">预测失败：${esc(S.forecastError)}</div>` : `<div class="empty">正在统计未来 7 天的复习量…</div>`)}
        <p class="list-sub" style="margin-top:12px">「今天」包含所有已逾期与今天到期的词。柱高按当周最大值归一。</p>
      </section>
      <section class="card dash-card">
        <div class="card-head"><div><div class="eyebrow">ERROR TYPES</div><h3 class="card-title">错因分布</h3></div></div>
        <div class="donut">${typesHtml}</div>
      </section>
    </div>

    <section class="card dash-card" style="margin-bottom:20px">
      <div class="card-head"><div><div class="eyebrow">ERROR BOOK</div><h3 class="card-title">错词本</h3></div><span class="pill">按错误次数排序 · 前 24 个</span></div>
      ${errRows ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>单词</th><th class="num">错误次数</th><th class="num">当前连对</th><th>最近错因</th><th>状态</th></tr></thead><tbody>${errRows}</tbody></table></div>` : `<div class="empty">还没有错词。默写台、语境工坊和辨析闯关里答错的词都会汇总到这里，并在之后的组题中优先出现。</div>`}
    </section>

    <section class="card dash-card">
      <div class="card-head"><div><div class="eyebrow">SESSIONS</div><h3 class="card-title">最近训练记录</h3></div><span class="pill">最近 12 组</span></div>
      ${sessRows ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>时间</th><th>模式</th><th class="num">正确 / 作答</th><th class="num">正确率</th><th class="num">用时</th><th>回流</th></tr></thead><tbody>${sessRows}</tbody></table></div>` : `<div class="empty">还没有练习记录。</div>`}
    </section>

    <p class="page-foot">数据来源：学习进度、今日队列、学习记录与提前复习均来自墨墨开放 API（公测）；释义与音标由有道词典接口补全并缓存在本机；离线词表来自 COCA 译表（mahavivo/english-wordlists）；双语例句来自 Tatoeba（CC-BY 2.0 FR）。所有训练记录只保存在本机 data/momo.db。</p>
  </div>`;
}

/* ---------------- 免默写 ---------------- */
function renderSkipPage() {
  return `<div class="page">
    <div class="page-head">
      <div>
        <div class="eyebrow">NO-DICTATION LIST</div>
        <h1 class="display">免默写词</h1>
        <p class="sub">这些词不再出现在「默写台 / 语境工坊 / 顽固词攻坚」里，免去不必要的拼写练习；「辨析闯关」的选择题仍会保留，维持「认得」即可。随时可以在这里恢复。</p>
      </div>
      <button class="btn btn-ghost" data-action="refresh-skip">${ICONS.refresh} 刷新</button>
    </div>
    <div class="card card-pad" id="skip-list"></div>
    <p class="page-foot">提示：默写时点「免默写」、答对或答错后的反馈里点「免默写 · 不用会写」，或在总结的错词卡上点「免默写」，都能把词加到这里。</p>
  </div>`;
}

async function loadSkipList() {
  const box = $('#skip-list');
  if (!box) return;
  box.innerHTML = `<div class="empty">正在读取免默写词…</div>`;
  try {
    const list = await api('/api/skip-write');
    if (!list.length) {
      box.innerHTML = `<div class="empty">还没有免默写词。在默写中遇到「不用会写」的词，点「免默写」就会收进这里。</div>`;
      return;
    }
    box.innerHTML = `<div class="list">` + list.map(e => `<div class="list-row">
      <div class="grow"><div class="err-word">${esc(e.spelling)}</div><div class="list-sub">${fmtWhen(e.added_at)} 标记</div></div>
      <button class="btn btn-soft btn-sm" data-action="restore-skip" data-spelling="${esc(e.spelling)}">${ICONS.refresh} 恢复默写</button>
    </div>`).join('') + `</div>`;
  } catch (err) {
    box.innerHTML = `<div class="empty">读取失败：${esc(err.message)}</div>`;
  }
}

async function skipWord(spelling, vocId) {
  spelling = (spelling || '').trim().toLowerCase();
  if (!spelling) return;
  try {
    await api('/api/skip-write', { method: 'POST', body: { spelling, voc_id: vocId || '', action: 'add' } });
    toast(`已标记「${spelling}」为免默写，之后不再要求拼写`, 'success');
    refreshOverview(false);
  } catch (e) {
    toast('标记失败：' + e.message, 'error');
    return;
  }
  const run = S.run;
  if (run && run.kind === 'typing' && !run.ended) {
    if (run.timer) { clearTimeout(run.timer); run.timer = null; }
    run.queue = run.queue.filter(i => (i.w.spelling || '').toLowerCase() !== spelling);
    const st = run.state[spelling] || (run.state[spelling] = { streak: 0, wrong: 0, mastered: false });
    if (!st.mastered) { st.mastered = true; run.doneWords++; }
    updateTypingTop();
    if (run.current && (run.current.w.spelling || '').toLowerCase() === spelling) {
      run.current = null;
      nextTyping();
    }
  }
}

async function restoreSkip(spelling) {
  spelling = (spelling || '').trim().toLowerCase();
  try {
    await api('/api/skip-write', { method: 'POST', body: { spelling, action: 'remove' } });
    toast(`已恢复「${spelling}」的默写`, 'success');
    refreshOverview(false);
    loadSkipList();
  } catch (e) {
    toast('操作失败：' + e.message, 'error');
  }
}

/* ---------------- 数据刷新 ---------------- */
async function refreshOverview(doRender) {
  try {
    S.overview = await api('/api/overview');
    if (S.overview.forecast) S.forecast = S.overview.forecast;
  } catch (e) { /* 静默失败，不打断训练 */ }
  if (doRender && !S.session) { renderSidebar(); renderView(S.view); }
}
async function syncNow() {
  showLoading('正在同步墨墨数据…', '拉取今日队列、待复习与顽固词，大约需要 2–4 秒');
  try {
    const res = await api('/api/sync', { method: 'POST', body: {} });
    S.overview = await api('/api/overview');
    S.forecast = S.overview.forecast || S.forecast;
    hideLoading();
    renderSidebar();
    if (!S.session) renderView(S.view);
    toast(res.initialized ? `已同步今日队列：${res.count} 词，薄弱词 ${res.weak} 个` : `今天还没打开墨墨 App：已用 ${res.pool} 个待复习 / 顽固词兜底`, 'success');
    if (!S.forecast) loadForecast(false);
  } catch (e) {
    hideLoading();
    toast('同步失败：' + e.message, 'error');
  }
}
async function loadForecast(force) {
  if (S.forecastLoading) return;
  S.forecastLoading = true;
  S.forecastError = '';
  try {
    const f = await api('/api/forecast' + (force ? '?force=1' : ''));
    S.forecast = f;
    if (S.overview) S.overview.forecast = f;
  } catch (e) {
    S.forecastError = e.message;
  } finally {
    S.forecastLoading = false;
  }
  if (!S.session && (S.view === 'home' || S.view === 'dashboard')) renderView(S.view);
}
async function refreshForecast() {
  if (S.forecastLoading) return;
  const b = $('[data-action="refresh-forecast"]');
  if (b) { b.disabled = true; b.textContent = '统计中…'; }
  await loadForecast(true);
  if (S.forecastError) toast('预测更新失败：' + S.forecastError, 'error');
  else toast('已重新统计未来 7 天复习量', 'success');
}

/* ============================================================
   训练引擎
   ============================================================ */
function showSessionShell(mode) {
  const root = $('#session-root');
  const m = MODES[mode];
  root.innerHTML = `<div class="session">
    <div class="session-top">
      <button class="session-exit" data-action="exit-session">${ICONS.arrowLeft} 退出</button>
      <div class="session-id"><b>${m.name}</b><span>${m.en}</span></div>
      <div class="session-progress" id="sess-progress"><i></i></div>
      <div class="session-count" id="sess-count"></div>
      <div id="sess-combo"></div>
    </div>
    <div class="session-stage" id="sess-stage"></div>
    <div class="session-foot-note" id="sess-foot"></div>
  </div>`;
  root.classList.add('open');
  document.body.classList.add('locked');
}
function closeSession() {
  const root = $('#session-root');
  if (S.run && S.run.timer) clearTimeout(S.run.timer);
  try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
  root.classList.remove('open');
  root.innerHTML = '';
  document.body.classList.remove('locked');
  hideLoading();
  S.session = null; S.run = null; S.lookup = {};
}
function setTop(pct, count, comboHtml) {
  const bar = $('#sess-progress i'); if (bar) bar.style.width = Math.max(0, Math.min(100, pct)) + '%';
  const cnt = $('#sess-count'); if (cnt) cnt.textContent = count || '';
  const cmb = $('#sess-combo'); if (cmb && comboHtml !== undefined) cmb.innerHTML = comboHtml || '';
}

async function startSession(mode, size) {
  if (!MODES[mode]) return;
  const chosen = size || S.prepSize[mode] || S.settings.sizes[mode] || MODES[mode].defaultSize;
  showLoading(mode === 'context' ? '正在准备语境…' : '正在组题…',
    mode === 'context' ? '挑选例句 / 生成短文，并补全音标与释义' : '按薄弱程度抽词，并补全音标释义（首次会稍慢）');
  try {
    const plan = await api('/api/plan', { method: 'POST', body: { mode, size: chosen } });
    hideLoading();
    openPlan(plan, chosen);
  } catch (e) {
    hideLoading();
    toast(e.message || '组题失败', 'error');
  }
}

function openPlan(plan, size) {
  const mode = plan.mode;
  S.session = { mode, size, startedAt: Date.now(), endedAt: 0, answers: [], submitted: false, submitting: false, result: null, plan };
  S.lookup = {};
  if (mode === 'dictation' || mode === 'sticky') {
    plan.words.forEach(w => { S.lookup[w.spelling.toLowerCase()] = w; });
    S.run = {
      kind: 'typing', mode,
      queue: plan.words.map(w => ({ w, qtype: w.qtype, hint: 0, requeue: false })),
      current: null, doneWords: 0, totalWords: plan.words.length, needed: plan.needed || 1,
      state: {}, combo: 0, maxCombo: 0, awaiting: false, qStart: 0, ended: false
    };
    plan.words.forEach(w => { S.run.state[w.spelling] = { streak: 0, wrong: 0, mastered: false }; });
    showSessionShell(mode);
    nextTyping();
  } else if (mode === 'quiz') {
    plan.questions.forEach(q => { S.lookup[q.word.spelling.toLowerCase()] = q.word; });
    S.run = { kind: 'quiz', questions: plan.questions, idx: 0, awaiting: false, qStart: 0, combo: 0, maxCombo: 0, timer: null, ended: false };
    showSessionShell(mode);
    renderQuiz();
  } else if (mode === 'context') {
    plan.words.forEach(w => { S.lookup[w.spelling.toLowerCase()] = w; });
    S.run = { kind: 'context', plan, graded: false, qStart: Date.now(), awaiting: false, ended: false };
    showSessionShell(mode);
    renderContext();
  }
}

function recordAttempt(w, ok, errorType, qtype, elapsedMs) {
  if (!S.session) return;
  S.session.answers.push({
    voc_id: w.voc_id || '', spelling: w.spelling, correct: !!ok, error_type: errorType || '',
    question_type: qtype === 'retry' ? 'meaning' : qtype, elapsed_ms: Math.max(0, Math.min(120000, Math.round(elapsedMs || 0)))
  });
}

/* ---------------- 默写台 / 顽固词攻坚（输入型） ---------------- */
const TYPE_LABEL = {
  meaning: '看中文 · 写出英文拼写',
  listen: '听发音 · 写出英文拼写',
  cloze: '语境填空 · 补全句子',
  retry: '再写一次 · 首字母提示'
};

function maskHtml(word, hint) {
  const n = word.length, show = hint >= 2 ? 3 : 1;
  let out = '';
  for (let i = 0; i < n; i++) {
    out += i < show ? esc(word[i]) : '<span class="dot">·</span>';
    if (i < n - 1) out += ' ';
  }
  return out;
}
function paintMaskHint(item) {
  const w = item.w, n = w.spelling.length, show = item.hint >= 2 ? 3 : 1;
  const prefix = w.spelling.slice(0, Math.min(show, n));
  const el = $('#hint-text');
  if (el) el.innerHTML = `提示：<b>${esc(prefix)}</b> 开头 · 共 <b>${n}</b> 个字母`;
  const btn = $('#btn-hint');
  if (btn) { btn.textContent = `提示 ${item.hint}/2`; btn.disabled = item.hint >= 2; }
}
function applyHint() {
  const run = S.run; if (!run || run.awaiting || !run.current) return;
  const item = run.current;
  if (item.hint >= 2) { toast('提示用完了，可以点「看答案」'); return; }
  item.hint++;
  paintMaskHint(item);
  const mw = $('.mask-word');
  if (mw && item.qtype === 'retry') mw.innerHTML = maskHtml(item.w.spelling, item.hint);
}
function pickQtype(w) {
  const opts = ['meaning', 'listen'];
  if (w.cloze) opts.push('cloze');
  return opts[Math.floor(Math.random() * opts.length)];
}
function requeueWord(w, pos, hint, isContinue) {
  const run = S.run;
  const item = isContinue
    ? { w, qtype: pickQtype(w), hint: 0, requeue: false }
    : { w, qtype: 'retry', hint: Math.max(1, Math.min(2, hint)), requeue: true };
  const idx = Math.max(0, Math.min(pos, run.queue.length));
  run.queue.splice(idx, 0, item);
}
function updateTypingTop() {
  const run = S.run; if (!run) return;
  const pct = run.totalWords ? (run.doneWords / run.totalWords) * 100 : 0;
  setTop(pct, `已过关 ${run.doneWords} / ${run.totalWords}`, run.combo >= 2 ? `<span class="combo">连击 ×${run.combo}</span>` : '');
}

function nextTyping() {
  const run = S.run;
  if (!run || run.ended) return;
  if (!run.queue.length) { endTyping(); return; }
  const item = run.queue.shift();
  run.current = item; run.awaiting = false; run.qStart = Date.now();
  renderTypingQuestion(item);
  updateTypingTop();
}

function renderTypingQuestion(item) {
  const run = S.run, w = item.w, type = item.qtype;
  const stage = $('#sess-stage');
  const flag = w.sticky ? '<span class="q-flag sticky">顽固词</span>' : (w.overdue_days > 0 ? `<span class="q-flag">逾期 ${w.overdue_days} 天</span>` : '');
  let bodyHtml;
  if (type === 'listen') {
    bodyHtml = `<div class="listen-box">
      <button class="speaker-btn" id="btn-speak" aria-label="播放发音">${ICONS.speaker}</button>
      <div class="speaker-meta"><div class="phon">${esc(w.phonetic || '—')}</div><div class="say">点击喇叭再听一遍，写出你听到的单词</div></div>
    </div>`;
  } else if (type === 'cloze' && w.cloze) {
    const sent = esc(w.cloze.sentence).replace('____', '<span class="blank"></span>');
    bodyHtml = `<div class="q-cloze">${sent}</div><div class="q-zh">${esc(w.cloze.zh)}</div>`;
  } else if (type === 'retry') {
    bodyHtml = `<div class="mask-word">${maskHtml(w.spelling, item.hint)}</div>
      <div class="q-hint-line">共 ${w.spelling.length} 个字母 · ${esc(w.translation_short || w.translation)}</div>`;
  } else {
    bodyHtml = `<div class="q-trans">${esc(w.translation_short || w.translation)}</div>`;
  }

  stage.innerHTML = `<div class="q-card" id="q-card">
    <div class="q-head"><div class="q-label">${TYPE_LABEL[type] || TYPE_LABEL.meaning}</div>${flag}</div>
    <div class="q-body">${bodyHtml}</div>
    <div class="answer-row">
      <input id="typing-input" class="answer-input" type="text" placeholder="输入拼写后按 Enter…" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="拼写输入">
      <button class="btn btn-primary" id="btn-check">检查</button>
    </div>
    <div class="hint-row">
      <button class="link-btn" id="btn-hint">提示 ${item.hint}/2</button>
      <button class="link-btn danger" id="btn-giveup">看答案（记为错）</button>
      <button class="link-btn muted skip-word-btn" data-action="skip-word" data-spelling="${esc(w.spelling)}" data-voc-id="${esc(w.voc_id || '')}">${ICONS.skip} 免默写 · 这词不用会写</button>
      <span class="hint-text" id="hint-text"></span>
    </div>
    <div class="feedback" id="feedback"></div>
  </div>`;

  const input = $('#typing-input');
  input.focus();
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (S.run && S.run.awaiting) { const nb = $('#btn-next'); if (nb) nb.click(); }
    else submitTyping(false);
  });
  $('#btn-check').addEventListener('click', () => {
    if (S.run && S.run.awaiting) { const nb = $('#btn-next'); if (nb) nb.click(); }
    else submitTyping(false);
  });
  $('#btn-hint').addEventListener('click', applyHint);
  $('#btn-giveup').addEventListener('click', () => submitTyping(true));
  if (type === 'retry') paintMaskHint(item);
  if (type === 'listen') {
    $('#btn-speak').addEventListener('click', () => speak(w.spelling));
    setTimeout(() => { if (S.run && S.run.current === item && !S.run.awaiting) speak(w.spelling); }, 320);
  }
}

function feedbackHtml(ok, w, opts = {}) {
  const ex = w.example
    ? `<div class="fb-ex">${esc(w.example.en)}<span>${esc(w.example.zh)}</span></div>`
    : (w.cloze ? `<div class="fb-ex">${esc(w.cloze.sentence)}<span>${esc(w.cloze.zh)}</span></div>` : '');
  const trans = esc(w.translation || '').replace(/\n/g, '<br>');
  const skipBtn = `<button class="link-btn skip-word-btn" data-action="skip-word" data-spelling="${esc(w.spelling)}" data-voc-id="${esc(w.voc_id || '')}">${ICONS.skip} 免默写 · 这词不用会写</button>`;
  if (ok) {
    return `<div class="fb correct">
      <div class="fb-title">正确${opts.streakText ? ' · ' + esc(opts.streakText) : ''}</div>
      <div class="fb-word">${esc(w.spelling)}<span class="fb-phon">${esc(w.phonetic || '')}</span></div>
      <div class="fb-line">${trans}</div>${ex}
      <div class="fb-actions">${skipBtn}</div>
    </div>`;
  }
  return `<div class="fb wrong">
    <div class="fb-title">${opts.giveup ? '已记为错 · 答案如下' : (opts.transition === 'retry' ? '拼写不对 · 稍后再试一次' : '回答有误')}</div>
    <div class="fb-word">${esc(w.spelling)}<span class="fb-phon">${esc(w.phonetic || '')}</span></div>
    <div class="fb-line">${trans}</div>${ex}
    <div class="fb-actions">${skipBtn}<button class="btn btn-primary btn-sm" id="btn-next">继续 ${ICONS.arrowRight}</button><span class="kbd-hint">按 Enter 继续</span></div>
  </div>`;
}

function submitTyping(giveup) {
  const run = S.run;
  if (!run || !run.current || run.awaiting) return;
  const item = run.current, w = item.w;
  const input = $('#typing-input');
  const raw = input ? input.value.trim() : '';
  if (!giveup && !raw) {
    if (input) { input.classList.remove('shake'); void input.offsetWidth; input.classList.add('shake'); input.focus(); }
    return;
  }
  const ok = !giveup && raw.toLowerCase() === w.spelling.toLowerCase();
  const elapsed = Date.now() - run.qStart;
  run.awaiting = true;
  if (input) { input.disabled = true; input.classList.add(ok ? 'ok' : 'bad'); }
  const check = $('#btn-check'); if (check) check.disabled = true;
  ['btn-hint', 'btn-giveup'].forEach(id => { const b = document.getElementById(id); if (b) b.disabled = true; });
  const st = run.state[w.spelling] || (run.state[w.spelling] = { streak: 0, wrong: 0, mastered: false });
  const errorType = ok ? '' : (giveup ? '不会' : (item.qtype === 'listen' ? '听辨失败' : '拼写错误'));
  recordAttempt(w, ok, errorType, item.qtype, elapsed);
  const fb = $('#feedback');

  if (ok) {
    st.streak++;
    st.mastered = st.streak >= run.needed;
    run.combo++;
    run.maxCombo = Math.max(run.maxCombo, run.combo);
    if (st.mastered) run.doneWords++;
    else requeueWord(w, 2, 0, true);
    fb.innerHTML = feedbackHtml(true, w, { streakText: run.needed > 1 ? `连续答对 ${st.streak}/${run.needed}` : '' });
    updateTypingTop();
    const delay = st.mastered ? (run.queue.length ? 720 : 260) : 1080;
    run.timer = setTimeout(() => { run.timer = null; if (S.run === run) nextTyping(); }, delay);
  } else {
    st.streak = 0;
    st.wrong++;
    run.combo = 0;
    const retryHint = item.requeue ? Math.min(2, item.hint + 1) : 1;
    requeueWord(w, 2, retryHint, false);
    fb.innerHTML = feedbackHtml(false, w, { giveup, transition: 'retry' });
    updateTypingTop();
    const next = $('#btn-next');
    if (next) next.addEventListener('click', () => { if (S.run === run) nextTyping(); });
  }
}

function endTyping() {
  const run = S.run;
  if (!run || run.ended) return;
  run.ended = true;
  showSummary();
}

/* ---------------- 辨析闯关 ---------------- */
function renderQuiz() {
  const run = S.run;
  const q = run.questions[run.idx];
  run.awaiting = false; run.qStart = Date.now();
  const stage = $('#sess-stage');
  const isForm = q.kind === 'form';
  const promptHtml = isForm
    ? `<div class="q-prompt-trans">${esc(q.prompt)}</div>`
    : `<div class="q-prompt-big">${esc(q.prompt)}</div>`;
  stage.innerHTML = `<div class="q-card">
    <div class="q-head"><div class="q-label">${esc(q.label)}</div><div class="q-flag">第 ${run.idx + 1} / ${run.questions.length} 题</div></div>
    <div class="q-body">
      ${promptHtml}
      <div class="q-hint-line">${esc(q.sub || '')}</div>
      <div class="options" id="options" style="margin-top:20px">
        ${q.options.map((o, i) => `<button class="opt ${isForm ? 'serif' : ''}" data-opt="${i}" style="animation-delay:${i * 45}ms"><span class="key">${'ABCD'[i]}</span><span>${esc(o)}</span></button>`).join('')}
      </div>
    </div>
    <div class="feedback" id="feedback"></div>
  </div>`;
  $$('#options .opt').forEach(btn => btn.addEventListener('click', () => answerQuiz(+btn.dataset.opt)));
  setTop(run.questions.length ? (run.idx / run.questions.length) * 100 : 0,
    `第 ${run.idx + 1} / ${run.questions.length} 题`,
    run.combo >= 2 ? `<span class="combo">连击 ×${run.combo}</span>` : '');
}

function answerQuiz(idx) {
  const run = S.run;
  if (!run || run.kind !== 'quiz' || run.awaiting) return;
  const q = run.questions[run.idx];
  if (idx < 0 || idx >= q.options.length) return;
  run.awaiting = true;
  const ok = idx === q.answer_index;
  const elapsed = Date.now() - run.qStart;
  const errType = ok ? '' : (q.kind === 'form' ? '拼写混淆' : '词义混淆');
  recordAttempt(q.word, ok, errType, q.kind, elapsed);
  if (ok) { run.combo++; run.maxCombo = Math.max(run.maxCombo, run.combo); } else run.combo = 0;
  const btns = $$('#options .opt');
  btns.forEach((b, i) => {
    b.disabled = true;
    if (i === q.answer_index) b.classList.add('correct');
    else if (i === idx) b.classList.add('wrong');
    else b.classList.add('dim');
  });
  const w = q.word;
  const fb = $('#feedback');
  fb.innerHTML = `<div class="fb ${ok ? 'correct' : 'wrong'}">
    <div class="fb-title">${ok ? '回答正确' : '正确答案已标出'}</div>
    <div class="fb-word">${esc(w.spelling)}<span class="fb-phon">${esc(w.phonetic || '')}</span></div>
    <div class="fb-line">${esc(w.translation || '').replace(/\n/g, '<br>')}</div>
    ${w.example ? `<div class="fb-ex">${esc(w.example.en)}<span>${esc(w.example.zh)}</span></div>` : ''}
  </div>`;
  setTop(((run.idx + 1) / run.questions.length) * 100, `第 ${run.idx + 1} / ${run.questions.length} 题 · ${ok ? '正确' : '错误'}`,
    run.combo >= 2 ? `<span class="combo">连击 ×${run.combo}</span>` : '');
  const delay = ok ? 820 : 1800;
  run.timer = setTimeout(() => { if (S.run === run) nextQuiz(); }, delay);
}
function nextQuiz() {
  const run = S.run;
  if (!run || run.kind !== 'quiz') return;
  if (run.timer) { clearTimeout(run.timer); run.timer = null; }
  run.idx++;
  if (run.idx >= run.questions.length) {
    if (run.ended) return;
    run.ended = true;
    showSummary();
    return;
  }
  renderQuiz();
}

/* ---------------- 语境工坊 ---------------- */
function renderContext() {
  const run = S.run, plan = run.plan;
  const isAI = plan.source === 'ai';
  const byBlank = {};
  plan.words.forEach(w => { byBlank[w.blank] = w; });
  const blocksHtml = plan.blocks.map(b => {
    const parts = b.en.split(/(\{\{\d+\}\})/g).map(p => {
      const m = p.match(/^\{\{(\d+)\}\}$/);
      if (!m) return esc(p);
      const k = +m[1];
      const w = byBlank[k];
      const width = Math.max(4, (w && w.spelling.length) || b.width || 6);
      return `<input class="blank-input" data-blank="${k}" size="${width}" style="width:${width + 2}ch" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="第 ${k} 空">`;
    }).join('');
    return `<div class="ctx-block"><p class="ctx-en">${parts}</p>${b.zh ? `<p class="ctx-zh">${esc(b.zh)}</p>` : ''}</div>`;
  }).join('');
  const aiModel = (S.overview && S.overview.ai && S.overview.ai.model) || '大模型';
  const stage = $('#sess-stage');
  stage.innerHTML = `<div class="ctx-card">
    <div class="ctx-meta">
      <span class="eyebrow">${isAI ? 'AI 语境短文' : '双语例句组篇'}</span>
      <span class="pill ${isAI ? 'teal' : ''}">${isAI ? '由 ' + esc(aiModel) + ' 生成' : '离线 · Tatoeba 例句'}</span>
      ${plan.ai_error ? `<span class="pill gold">${esc(plan.ai_error)}</span>` : ''}
      <span class="pill">${plan.blocks.length} 空</span>
    </div>
    <h2 class="ctx-title">${esc(plan.title)}</h2>
    <div class="ctx-blocks">${blocksHtml}</div>
    <div class="ctx-actions">
      <button class="btn btn-primary" id="btn-ctx-check">检查答案</button>
      <span class="ctx-fix" id="ctx-fix"></span>
    </div>
    <div class="feedback" id="feedback"></div>
  </div>`;
  setTop(0, `共 ${plan.blocks.length} 空`, '');
  const foot = $('#sess-foot'); if (foot) foot.textContent = '按 Enter 跳到下一空，最后一空按 Enter 直接检查。';
  const inputs = $$('.blank-input');
  inputs.forEach((inp, i) => inp.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (S.run && S.run.graded) { finishContext(); return; }
    if (i < inputs.length - 1) inputs[i + 1].focus(); else gradeContext();
  }));
  if (inputs[0]) inputs[0].focus();
  $('#btn-ctx-check').addEventListener('click', gradeContext);
}

function gradeContext() {
  const run = S.run;
  if (!run || run.kind !== 'context' || run.graded) return;
  const plan = run.plan;
  const byBlank = {};
  plan.words.forEach(w => { byBlank[w.blank] = w; });
  const inputs = $$('.blank-input');
  const elapsed = Date.now() - run.qStart;
  let correct = 0;
  run.graded = true;
  inputs.forEach(inp => {
    const k = +inp.dataset.blank;
    const w = byBlank[k];
    const b = plan.blocks.find(x => x.blank === k) || { answers: [] };
    const val = inp.value.trim().toLowerCase();
    const accept = (b.answers || []).concat([w.spelling]).map(x => String(x).toLowerCase());
    const ok = val !== '' && accept.includes(val);
    inp.disabled = true;
    inp.classList.add(ok ? 'ok' : 'bad');
    if (!ok && b.answers && b.answers[0]) {
      inp.insertAdjacentHTML('afterend', `<span class="ctx-answer">${esc(b.answers[0])}</span>`);
    }
    if (ok) correct++;
    recordAttempt(w, ok, ok ? '' : (val === '' ? '未作答' : '拼写错误'), 'cloze', elapsed / Math.max(1, inputs.length));
  });
  const fix = $('#ctx-fix');
  if (fix) fix.innerHTML = `答对 <b>${correct}</b> / ${inputs.length} 空`;
  const btn = $('#btn-ctx-check');
  if (btn) { btn.textContent = '查看总结 '; btn.addEventListener('click', finishContext); }
  const fb = $('#feedback');
  if (fb) {
    fb.innerHTML = `<div class="fb ${correct === inputs.length ? 'correct' : 'wrong'}">
      <div class="fb-title">${correct === inputs.length ? '全部填对' : '填写完成'}</div>
      <div class="fb-line">${correct === inputs.length ? '整段语境都写对了，点击「查看总结」结束这一组，或者直接按 Enter。' : '填错或留空的空已标红。点击「查看总结」可以看到每个错词的完整拼写与释义。'}</div>
    </div>`;
  }
  setTop(100, `已检查 · 答对 ${correct} / ${inputs.length} 空`, '');
  const foot = $('#sess-foot'); if (foot) foot.textContent = '按 Enter 或点击「查看总结」继续。';
}
function finishContext() {
  const run = S.run;
  if (!run || run.kind !== 'context') return;
  if (!run.graded) gradeContext();
  if (run.ended) return;
  run.ended = true;
  showSummary();
}

/* ---------------- 总结与回流 ---------------- */
function showSummary() {
  const s = S.session;
  if (!s) return;
  const run = S.run;
  const attempts = s.answers;
  const correctAtt = attempts.filter(a => a.correct).length;
  const totalAtt = attempts.length;
  const acc = totalAtt ? Math.round((correctAtt / totalAtt) * 100) : 0;
  s.endedAt = Date.now();
  const wrongSet = [];
  attempts.forEach(a => { if (!a.correct && !wrongSet.includes(a.spelling)) wrongSet.push(a.spelling); });
  const wrongCards = wrongSet.map(sp => {
    const w = S.lookup[sp] || { spelling: sp, translation: '', translation_short: '', phonetic: '' };
    return `<div class="wrong-item"><div class="wi-word">${esc(w.spelling)}<span>${esc(w.phonetic || '')}</span></div><div class="wi-trans">${esc(w.translation_short || w.translation || '')}</div>
      <button class="link-btn skip-word-btn" data-action="skip-word" data-spelling="${esc(w.spelling)}" data-voc-id="${esc(w.voc_id || '')}">${ICONS.skip} 免默写 · 这词不用会写</button></div>`;
  }).join('');
  let headline, subline;
  if (totalAtt === 0) { headline = '这组没有作答'; subline = '离开得太早了，下次从第一题开始吧。'; }
  else if (acc === 100) { headline = '全对，干净利落。'; subline = '这组词已经过关。要不要再来一组，或者回到墨墨继续推进？'; }
  else if (acc >= 75) { headline = '大部分都写出来了。'; subline = '剩下的错词已经进了本地错词本，下一组会优先出现。'; }
  else { headline = '错词有点多，正好重点收拾。'; subline = '错词已记入错词本；把它们提前回墨墨今天再刷一遍，记忆会更牢。'; }
  const stage = $('#sess-stage');
  stage.innerHTML = `<div class="summary-card">
    <div class="summary-head">
      <div class="ring" style="--p:${acc}"><b>${acc}<small>%</small></b></div>
      <div>
        <div class="eyebrow">SESSION SUMMARY</div>
        <div class="summary-title">${headline}</div>
        <div class="summary-sub">${subline}</div>
      </div>
    </div>
    <div class="summary-stats">
      <div><span>作答次数</span><b>${totalAtt}</b></div>
      <div><span>正确</span><b>${correctAtt}</b></div>
      <div><span>错词</span><b>${wrongSet.length}</b></div>
      <div><span>用时</span><b>${fmtDur(s.endedAt - s.startedAt)}</b></div>
      ${run && run.kind === 'typing' && run.maxCombo >= 2 ? `<div><span>最高连击</span><b>×${run.maxCombo}</b></div>` : ''}
    </div>
    ${wrongSet.length ? `<div class="summary-sec"><div class="summary-sec-title">需要再攻克的词（${wrongSet.length}）</div><div class="wrong-list">${wrongCards}</div></div>` : ''}
    <div class="summary-cta" id="summary-cta"></div>
    <div class="advance-result" id="advance-result"></div>
  </div>`;
  setTop(100, '本组完成', '');
  const foot = $('#sess-foot'); if (foot) foot.textContent = '';
  renderSummaryCta();
}

function currentWrongSet() {
  const s = S.session; const out = [];
  if (!s) return out;
  s.answers.forEach(a => { if (!a.correct && !out.includes(a.spelling)) out.push(a.spelling); });
  return out;
}

function renderSummaryCta() {
  const s = S.session;
  const box = $('#summary-cta');
  if (!s || !box) return;
  const wrongSet = currentWrongSet();
  const ar = $('#advance-result');
  const foot = $('#sess-foot');

  if (s.result) {
    box.innerHTML = `<button class="btn btn-primary" data-action="again">再来一组</button><button class="btn btn-ghost" data-action="home">返回总览</button>`;
    if (ar) {
      if (s.result.advance_requested) {
        if (s.result.advance_ok) {
          ar.className = 'advance-result show ok';
          ar.innerHTML = `<b>已回流墨墨</b> · ${esc(s.result.advance_message)}`;
        } else {
          ar.className = 'advance-result show fail';
          ar.innerHTML = `<b>没有回流成功</b> · ${esc(s.result.advance_message || '未知原因')}<br>错词仍然保存在本地错词本里，下次练习会优先出现。`;
        }
      } else if (wrongSet.length) {
        ar.className = 'advance-result show info';
        ar.innerHTML = `本次没有回流墨墨，${wrongSet.length} 个错词已记入本地错词本，下一组会优先出题。`;
      } else if (ar) {
        ar.className = 'advance-result';
        ar.innerHTML = '';
      }
    }
    if (foot) foot.textContent = '';
    return;
  }

  if (wrongSet.length) {
    box.innerHTML = `<button class="btn btn-accent" data-action="advance" id="btn-advance">${ICONS.refresh} 把 ${wrongSet.length} 个错词提前回墨墨</button>
      <button class="btn btn-ghost" data-action="skip">先不回流</button>
      <button class="btn btn-ghost" data-action="again">再来一组</button>
      <button class="btn btn-ghost" data-action="home">返回总览</button>`;
    if (foot) foot.textContent = '回流会调用墨墨「提前复习」，把这几个词放回今天的队列（需要墨墨等级 10 级）。';
  } else {
    box.innerHTML = `<button class="btn btn-primary" data-action="again">再来一组</button><button class="btn btn-ghost" data-action="home">返回总览</button>`;
    if (foot) foot.textContent = '';
  }
}

async function submitSession(action) {
  const s = S.session;
  if (!s) throw new Error('没有进行中的练习');
  if (s.submitted) return s.result;
  if (s.submitting) throw new Error('正在保存，请稍候');
  s.submitting = true;
  try {
    const res = await api('/api/finish', {
      method: 'POST',
      body: {
        mode: s.mode, action: action || 'none',
        duration_ms: (s.endedAt || Date.now()) - s.startedAt,
        total: s.answers.length, answers: s.answers
      }
    });
    s.submitted = true; s.submitting = false; s.result = res;
    return res;
  } catch (e) {
    s.submitting = false;
    throw e;
  }
}

async function onAdvance() {
  const s = S.session;
  if (!s || s.submitted || s.submitting) return;
  const btn = $('#btn-advance');
  if (btn) { btn.disabled = true; btn.textContent = '正在回流…'; }
  try {
    await submitSession('advance');
    renderSummaryCta();
    refreshOverview(false);
  } catch (e) {
    renderSummaryCta();
    toast(e.message || '回流失败', 'error');
  }
}
async function onSkip() {
  const s = S.session;
  if (!s || s.submitted || s.submitting) return;
  $$('#summary-cta .btn').forEach(b => { b.disabled = true; });
  try { await submitSession('none'); } catch (e) { toast(e.message || '保存失败', 'error'); }
  renderSummaryCta();
  refreshOverview(false);
}
async function onAgain() {
  const s = S.session;
  if (!s) return;
  const mode = s.mode, size = s.size;
  if (!s.submitted) {
    try { await submitSession('none'); } catch (e) { toast(e.message || '保存失败', 'error'); return; }
  }
  closeSession();
  refreshOverview(false);
  startSession(mode, size);
}
async function onBackHome() {
  const s = S.session;
  if (!s) return;
  if (!s.submitted) {
    try { await submitSession('none'); } catch (e) { toast(e.message || '保存失败', 'error'); return; }
  }
  closeSession();
  await refreshOverview(false);
  renderSidebar();
  renderView('home');
}

async function exitSession() {
  const s = S.session;
  if (!s) return;
  if (s.submitted) {
    closeSession(); await refreshOverview(false); renderSidebar(); renderView('home'); return;
  }
  if (!s.answers.length) {
    closeSession();
    renderView(S.view);
    return;
  }
  const val = await askModal({
    title: '现在退出这组练习？',
    body: `已经作答 ${s.answers.length} 次。退出前会保存记录，但不会自动回流墨墨；已答错的词仍会记入本地错词本。`,
    buttons: [
      { label: '继续练习', value: 'stay', cls: 'btn-primary' },
      { label: '退出并保存', value: 'save', cls: 'btn-ghost' }
    ]
  });
  if (val !== 'save') return;
  try { await submitSession('none'); } catch (e) { toast(e.message || '保存失败', 'error'); return; }
  closeSession();
  await refreshOverview(false);
  renderSidebar();
  renderView('home');
}

/* ============================================================
   全局交互与启动
   ============================================================ */
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const act = el.dataset.action;
  if (act === 'nav') go(el.dataset.view);
  else if (act === 'open-mode') go(el.dataset.mode);
  else if (act === 'pick-size') pickSize(el.dataset.mode, +el.dataset.size);
  else if (act === 'start') startSession(el.dataset.mode);
  else if (act === 'sync') syncNow();
  else if (act === 'exit-session') exitSession();
  else if (act === 'advance') onAdvance();
  else if (act === 'skip') onSkip();
  else if (act === 'again') onAgain();
  else if (act === 'home') onBackHome();
  else if (act === 'refresh-forecast') refreshForecast();
  else if (act === 'skip-word') skipWord(el.dataset.spelling, el.dataset.vocId);
  else if (act === 'restore-skip') restoreSkip(el.dataset.spelling);
  else if (act === 'refresh-skip') loadSkipList();
});

window.addEventListener('keydown', (e) => {
  const run = S.run;
  if (!run) return;
  if (run.kind === 'quiz') {
    const k = e.key.toLowerCase();
    let idx = -1;
    if ('1234'.includes(k)) idx = +k - 1;
    if ('abcd'.includes(k)) idx = 'abcd'.indexOf(k);
    if (!run.awaiting && idx >= 0 && idx < 4) { e.preventDefault(); answerQuiz(idx); return; }
    if (run.awaiting && e.key === 'Enter') { e.preventDefault(); nextQuiz(); }
  } else if (run.kind === 'typing') {
    if (run.awaiting && e.key === 'Enter') {
      const nb = $('#btn-next');
      if (nb) { e.preventDefault(); nb.click(); }
    }
  } else if (run.kind === 'context') {
    if (run.graded && e.key === 'Enter') { e.preventDefault(); finishContext(); }
  }
});

async function init() {
  loadSettings();
  renderSidebar();
  try {
    S.overview = await api('/api/overview');
  } catch (e) {
    $('#main').innerHTML = `<div class="boot">连不上本地服务：${esc(e.message)}<br>请重新运行 python MomoEnglish.py</div>`;
    return;
  }
  if (S.overview.memo && S.overview.memo.error) toast('墨墨凭证读取失败：' + S.overview.memo.error, 'error');
  if (!S.overview.today) {
    showLoading('正在准备今天的数据…', '今天还没有同步过，正在从墨墨拉取今日队列');
    try {
      await api('/api/sync', { method: 'POST', body: {} });
      S.overview = await api('/api/overview');
    } catch (e) {
      toast('同步失败：' + e.message, 'error');
    }
    hideLoading();
  }
  S.forecast = S.overview.forecast || null;
  S.view = 'home';
  renderSidebar();
  renderView('home');
  if (!S.forecast) loadForecast(false);
}

document.addEventListener('DOMContentLoaded', init);
