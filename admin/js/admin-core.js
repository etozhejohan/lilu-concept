/* =====================================================================
   ЛиЛу — ядро админ-панели (window.Admin)
   Контракт: docs/ARCHITECTURE.md, раздел 4.
   Режимы: 'server' (PHP, api/*.php) и 'demo' (без сервера: AdminDemoAPI
   на IndexedDB, пароль «demo»). Экраны не знают, какой режим: всё
   через Admin.api / Admin.set / Admin.save.
   ===================================================================== */
(function () {
  'use strict';

  var L = window.Lilu;
  var A = window.Admin = window.Admin || {};
  if (!L) {
    A.start = function () {
      var app = document.getElementById('adm-app');
      if (app) app.innerHTML = '<div class="adm-fatal"><h1>Админ-панель не запустилась</h1><p>Не загрузился файл assets/js/core.js. Проверьте, что на хостинг загружены все файлы сайта.</p></div>';
    };
    return;
  }

  var $ = L.$, $$ = L.$$, h = L.h, esc = L.esc;
  var icon = function (n, o) { return L.icon(n, o); };
  var hasOwn = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };

  /* ==================================================================
     Состояние
     ================================================================== */
  A.mode = null;                 /* 'server' | 'demo' */
  A.content = null;              /* черновик */
  A.csrf = '';
  A.user = { authed: false, mustChangePassword: false };
  A.version = '1.0.0';

  var savedJSON = '';
  var saving = null;
  var started = false;
  var views = new Map();
  var currentId = null, currentCleanup = null, currentParams = {};
  var els = {};
  var saveState = 'clean';
  var DRAFT_KEY = 'lilu-admin-draft';
  var PREVIEW_KEY = 'lilu-admin-preview';
  var CELEBRATE_KEY = 'lilu-admin-first-save';

  function ls(key, val) {
    try {
      if (val === undefined) return localStorage.getItem(key);
      if (val === null) localStorage.removeItem(key); else localStorage.setItem(key, val);
    } catch (e) { return null; }
    return null;
  }

  /* ==================================================================
     События
     ================================================================== */
  var bus = {};
  A.on = function (evt, fn) { (bus[evt] = bus[evt] || new Set()).add(fn); return function () { A.off(evt, fn); }; };
  A.off = function (evt, fn) { if (bus[evt]) bus[evt].delete(fn); };
  A.emit = function (evt, data) {
    if (!bus[evt]) return;
    Array.from(bus[evt]).forEach(function (fn) {
      try { fn(data); } catch (e) { console.error('[Админка] обработчик «' + evt + '»', e); }
    });
  };
  A.uid = function (prefix) { return L.uid(prefix || 'id'); };

  /* ==================================================================
     API: сервер (CSRF) или эмуляция (демо)
     ================================================================== */
  var METHOD_RE = /^(GET|POST|PUT|PATCH|DELETE)$/i;
  function friendly(err) {
    if (!err) return new Error('Неизвестная ошибка');
    if (err.name === 'AbortError') { var e1 = new Error('Сервер не ответил вовремя. Проверьте интернет и попробуйте ещё раз.'); e1.status = 0; return e1; }
    if (!err.status && (err instanceof TypeError || /fetch|network/i.test(err.message || ''))) {
      var e2 = new Error('Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.'); e2.status = 0; e2.cause = err; return e2;
    }
    return err;
  }
  A.api = function (method, endpoint, body, opts) {
    if (!METHOD_RE.test(String(method || ''))) { opts = body; body = endpoint; endpoint = method; method = (body == null) ? 'GET' : 'POST'; }
    method = String(method).toUpperCase();
    opts = opts || {};
    var p;
    if (A.mode === 'demo') {
      p = window.AdminDemoAPI ? window.AdminDemoAPI.request(method, endpoint, body, opts) : Promise.reject(new Error('Не загрузился файл admin/js/demo-api.js'));
    } else {
      var headers = {};
      if (method !== 'GET' && A.csrf) headers['X-CSRF-Token'] = A.csrf;
      p = L.api.request(method, endpoint, (body == null && method !== 'GET') ? {} : body, { headers: headers, timeout: opts.timeout || 30000 });
    }
    return p.catch(function (err) {
      err = friendly(err);
      if (err.status === 401 && !opts.noAuth) sessionExpired();
      else if (err.status === 403 && A.mode === 'server' && !opts._retry && /csrf|токен/i.test(err.message || '')) {
        return refreshCsrf().then(function () { return A.api(method, endpoint, body, Object.assign({}, opts, { _retry: true })); });
      }
      throw err;
    });
  };
  function refreshCsrf() {
    return L.api.get('auth.php?action=status').then(function (j) { if (j && j.csrf) A.csrf = j.csrf; return j; });
  }
  /* Скачивание файла API (заявки CSV, резервная копия): Admin.download('bookings.php?format=csv') */
  A.download = function (endpoint, filename) {
    if (A.mode === 'demo') {
      return window.AdminDemoAPI.download(endpoint, filename).catch(function (e) { A.ui.toast(e.message, 'error'); return false; });
    }
    var a = h('a', { href: L.config.apiBase + endpoint, download: filename || '', style: 'display:none' });
    document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 500);
    return Promise.resolve(true);
  };

  /* ==================================================================
     Контент: get / set / update / save / discard
     ================================================================== */
  A.get = function (path, def) {
    if (path == null || path === '') return A.content;
    return L.get(A.content, path, def);
  };
  A.set = function (path, value, opts) {
    opts = opts || {};
    if (!A.content || path == null || path === '') return;
    var old = L.get(A.content, path);
    if (old === value && (value === null || typeof value !== 'object')) return;
    L.set(A.content, path, value);
    if (!opts.keepDraft) clearDraftFlag(path);
    touched();
    if (!opts.silent) A.emit('change', { path: path, value: value, old: old });
  };
  A.update = function (path, fn, opts) {
    var cur = L.clone(A.get(path));
    return A.set(path, fn(cur), opts);
  };
  /* Снимает draft:true у непосредственного родителя-объекта изменённого поля */
  function clearDraftFlag(path) {
    var parts = String(path).split('.');
    for (var i = parts.length - 1; i >= 1; i--) {
      var parent = L.get(A.content, parts.slice(0, i).join('.'));
      if (Array.isArray(parent)) continue;
      if (L.isObj(parent)) { if (parent.draft === true) parent.draft = false; return; }
      return;
    }
  }
  A.isDirty = function () { return !!A.content && JSON.stringify(A.content) !== savedJSON; };

  var dirtyTimer = null, autosaveTimer = null;
  function touched() {
    setSaveState('dirty');
    clearTimeout(dirtyTimer);
    dirtyTimer = setTimeout(function () { if (!A.isDirty() && saveState === 'dirty') { setSaveState('clean'); ls(DRAFT_KEY, null); } }, 220);
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(autosaveDraft, 700);
    schedulePreview();
  }
  function autosaveDraft() {
    if (!A.content) return;
    if (!A.isDirty()) { ls(DRAFT_KEY, null); return; }
    ls(DRAFT_KEY, JSON.stringify({ at: Date.now(), mode: A.mode, content: A.content }));
  }

  A.save = function () {
    if (!A.content) return Promise.resolve(false);
    if (saving) return saving;
    setSaveState('saving');
    var payload = L.clone(A.content);
    var stamp = new Date().toISOString();
    payload.meta = Object.assign({}, payload.meta || {}, { updatedAt: stamp });
    saving = A.api('POST', 'content.php', { content: payload }).then(function (res) {
      var upd = (res && res.updatedAt) || stamp;
      payload.meta.updatedAt = upd;
      A.content.meta = Object.assign({}, A.content.meta || {}, { updatedAt: upd });
      savedJSON = JSON.stringify(payload);
      var still = A.isDirty();
      if (!still) ls(DRAFT_KEY, null); else autosaveDraft();
      setSaveState('done');
      setTimeout(function () { if (saveState === 'done') setSaveState(A.isDirty() ? 'dirty' : 'clean'); }, 1700);
      A.ui.toast('Изменения сохранены, сайт обновлён', 'success');
      if (!ls(CELEBRATE_KEY)) { ls(CELEBRATE_KEY, '1'); setTimeout(function () { A.ui.confetti(); }, 180); }
      A.emit('saved', res);
      A.preview.push();
      return true;
    }, function (err) {
      setSaveState('error');
      setTimeout(function () { if (saveState === 'error') setSaveState(A.isDirty() ? 'dirty' : 'clean'); }, 2200);
      if (err && err.status !== 401) A.ui.toast('Не удалось сохранить. ' + (err && err.message ? err.message : ''), 'error');
      else A.ui.toast('Сессия закончилась. Войдите снова — изменения не потеряются.', 'error');
      return false;
    }).then(function (r) { saving = null; return r; });
    return saving;
  };
  A.discard = function () {
    if (!savedJSON) return;
    A.content = JSON.parse(savedJSON);
    ls(DRAFT_KEY, null);
    setSaveState('clean');
    A.emit('change', { path: '', value: A.content, discard: true });
    A.refresh();
    A.preview.push();
  };
  /* Перечитать контент с сервера (после восстановления версии или импорта) */
  A.reload = function () {
    return fetchContent().then(function () {
      ls(DRAFT_KEY, null);
      setSaveState('clean');
      A.emit('change', { path: '', value: A.content, reload: true });
      A.refresh();
      A.preview.push();
      return A.content;
    });
  };
  function fetchContent() {
    return A.api('GET', 'content.php').then(function (j) {
      var c = L.merge(L.clone(window.LILU_DEFAULT || {}), (j && j.content) || {});
      A.content = c;
      savedJSON = JSON.stringify(c);
      return c;
    });
  }

  /* ==================================================================
     Экраны и маршрутизация
     ================================================================== */
  A.view = function (id, def) {
    def = Object.assign({ id: id, title: id, icon: 'circle-dot', group: 'site', order: 100 }, def || {});
    def.id = id;
    views.set(id, def);
    if (started && els.shell) { buildNav(); if (currentId === id) renderRoute({ instant: true }); }
    return def;
  };
  A.views = function () { return sortedViews(); };
  A.go = function (id, params) {
    var q = '';
    if (params && typeof params === 'object') {
      var keys = Object.keys(params).filter(function (k) { return params[k] != null && params[k] !== ''; });
      if (keys.length) q = '?' + keys.map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]); }).join('&');
    }
    var hash = '#/' + id + q;
    if (location.hash === hash) renderRoute({ instant: true }); else location.hash = hash;
  };
  A.refresh = function () { if (els.shell) renderRoute({ instant: true, keepScroll: true }); };
  A.current = function () { return currentId; };

  function sortedViews(group) {
    return Array.from(views.values()).filter(function (v) { return !group || v.group === group; })
      .sort(function (a, b) { return (a.order || 100) - (b.order || 100) || String(a.title).localeCompare(String(b.title), 'ru'); });
  }
  function parseHash() {
    var m = (location.hash || '').match(/^#\/([\w-]+)(?:\?(.*))?$/), params = {};
    if (m && m[2]) m[2].split('&').forEach(function (kv) {
      if (!kv) return;
      var p = kv.split('=');
      try { params[decodeURIComponent(p[0])] = decodeURIComponent((p[1] || '').replace(/\+/g, ' ')); } catch (e) {}
    });
    return { id: m ? m[1] : '', params: params };
  }

  function renderRoute(opts) {
    opts = opts || {};
    if (!els.viewport) return;
    var r = parseHash(), id = r.id;
    if (!views.has(id)) {
      id = views.has('dashboard') ? 'dashboard' : ((sortedViews()[0] || {}).id || '');
    }
    if (currentCleanup) { try { currentCleanup(); } catch (e) { console.error('[Админка] очистка экрана', e); } currentCleanup = null; }
    var scrollY = window.scrollY;
    els.viewport.innerHTML = '';
    if (!id) {
      currentId = null;
      els.viewport.appendChild(A.ui.empty({ icon: 'layout-dashboard', title: 'Экраны ещё не загружены', text: 'Обновите страницу. Если не поможет — проверьте, что папка admin/js/views загружена на хостинг.', action: { text: 'Обновить', icon: 'refresh-cw', onClick: function () { location.reload(); } } }));
      return;
    }
    var def = views.get(id);
    var changed = currentId !== id;
    currentId = id;
    currentParams = r.params;
    var container = h('div', { class: 'adm-view', 'data-view': id });
    if (!opts.instant && L.motion.ok) container.classList.add('is-entering');
    els.viewport.appendChild(container);
    els.view = container;
    try {
      var out = def.render(container, { params: r.params, admin: A, mode: A.mode, view: def, id: id });
      if (out && typeof out.then === 'function') {
        out.then(function (fn) {
          if (typeof fn !== 'function') return;
          if (els.view === container) currentCleanup = fn; else { try { fn(); } catch (e) {} }
          syncPageHead();
        }, function (e) { showViewError(container, def, e); });
      } else if (typeof out === 'function') currentCleanup = out;
    } catch (e) { showViewError(container, def, e); }
    syncPageHead();
    setTimeout(syncPageHead, 60);
    if (container.classList.contains('is-entering')) setTimeout(function () { container.classList.remove('is-entering'); }, 700);
    els.topTitle.textContent = def.title;
    document.title = def.title + ' — админ-панель ЛиЛу';
    setActiveNav(id);
    if (changed && !opts.keepScroll) window.scrollTo(0, 0); else if (opts.keepScroll) window.scrollTo(0, scrollY);
    if (changed) { A.emit('route', { id: id, params: r.params }); A.preview.push(true); refreshBadges(); }
  }
  function syncPageHead() {
    if (!els.shell || !els.view) return;
    els.shell.classList.toggle('has-page-head', !!els.view.querySelector('.adm-page'));
  }
  function showViewError(container, def, e) {
    console.error('[Админка] ошибка экрана «' + (def && def.id) + '»', e);
    container.innerHTML = '';
    container.appendChild(A.ui.empty({
      icon: 'triangle-alert', title: 'Раздел не открылся',
      text: 'Обновите страницу. Если ошибка повторится, сообщите разработчику: «' + (e && e.message ? e.message : 'ошибка') + '».',
      action: { text: 'Обновить страницу', icon: 'refresh-cw', onClick: function () { location.reload(); } }
    }));
  }

  /* Ссылки вида <a href="#/services"> — маршруты админки; ядро сайта их не прокручивает */
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#/"]');
    if (a) a.setAttribute('data-no-scroll', '');
  }, true);

  /* ==================================================================
     UI: тосты, модальные окна, подтверждения, пустые состояния, салют
     ================================================================== */
  A.ui = {};
  A.ui.toast = function (msg, type, opts) {
    if (L.isObj(type)) { opts = type; type = opts.type; }
    opts = opts || {}; type = type || 'info';
    if (!els.toasts || !els.toasts.isConnected) els.toasts = document.body.appendChild(h('div', { class: 'adm-toasts', role: 'status', 'aria-live': 'polite' }));
    var ic = opts.icon || (type === 'success' ? 'circle-check' : type === 'error' ? 'circle-alert' : 'info');
    var t = h('div', { class: 'adm-toast adm-toast--' + type, role: type === 'error' ? 'alert' : null });
    t.appendChild(h('span', { class: 'adm-toast__icon', html: icon(ic) }));
    t.appendChild(h('span', { class: 'adm-toast__text', text: String(msg == null ? '' : msg) }));
    var timer = null, closed = false;
    function close() {
      if (closed) return; closed = true; clearTimeout(timer);
      t.classList.add('is-leaving');
      setTimeout(function () { t.remove(); }, L.motion.ok ? 280 : 0);
    }
    if (opts.action && opts.action.text) {
      var b = h('button', { type: 'button', class: 'adm-toast__action', text: opts.action.text });
      b.addEventListener('click', function () { try { if (opts.action.onClick) opts.action.onClick(); } finally { close(); } });
      t.appendChild(b);
    }
    var x = h('button', { type: 'button', class: 'adm-toast__close', 'aria-label': 'Закрыть уведомление', html: icon('x') });
    x.addEventListener('click', close);
    t.appendChild(x);
    els.toasts.appendChild(t);
    var hold = opts.timeout || (opts.action ? 7000 : (type === 'error' ? 6500 : 4200));
    timer = setTimeout(close, hold);
    t.addEventListener('mouseenter', function () { clearTimeout(timer); });
    t.addEventListener('mouseleave', function () { if (!closed) timer = setTimeout(close, 2000); });
    return { el: t, close: close };
  };

  A.ui.modal = function (o) {
    o = o || {};
    var content = h('div', { class: 'adm-modal__content' });
    if (o.text) content.appendChild(h('p', { class: 'adm-modal__text', html: L.text(o.text, { inline: true }) }));
    if (o.body instanceof Node) content.appendChild(o.body);
    else if (typeof o.body === 'string') content.appendChild(L.frag(o.body));
    var m = null, focusBtn = null;
    if (o.actions && o.actions.length) {
      var bar = h('div', { class: 'adm-modal__actions' });
      o.actions.forEach(function (a) {
        if (!a) return;
        var cls = 'btn' + (a.variant === 'ghost' ? ' btn--ghost' : a.variant === 'danger' ? ' adm-btn--danger' : a.variant === 'soft' ? ' btn--soft' : a.variant === 'ink' ? ' btn--ink' : '');
        var btn = h('button', { type: 'button', class: cls, html: (a.icon ? icon(a.icon) : '') + '<span>' + esc(a.text) + '</span>' });
        if (a.autofocus) { btn.setAttribute('autofocus', ''); focusBtn = btn; }
        btn.addEventListener('click', function () {
          if (typeof a.onClick === 'function') a.onClick(m.close, btn); else m.close();
        });
        bar.appendChild(btn);
      });
      content.appendChild(bar);
    }
    m = L.ui.modal.open({
      title: o.title, content: content, label: o.label,
      className: 'adm-modal' + (o.wide ? ' l-modal--wide' : '') + (o.className ? ' ' + o.className : ''),
      onClose: o.onClose
    });
    if (focusBtn) requestAnimationFrame(function () { try { focusBtn.focus({ preventScroll: true }); } catch (e) {} });
    return { close: m.close, el: m.el, panel: m.panel, body: content };
  };

  A.ui.confirm = function (o) {
    o = o || {};
    return new Promise(function (resolve) {
      var done = false;
      function fin(v, close) { if (done) return; done = true; resolve(v); if (close) close(); }
      A.ui.modal({
        title: o.title || 'Вы уверены?', text: o.text, className: 'adm-confirm' + (o.danger ? ' adm-confirm--danger' : ''),
        onClose: function () { fin(false); },
        actions: [
          { text: o.cancel || 'Отмена', variant: 'ghost', autofocus: !!o.danger, onClick: function (close) { fin(false, close); } },
          { text: o.ok || 'Да', variant: o.danger ? 'danger' : 'primary', icon: o.okIcon || (o.danger ? 'trash-2' : null), autofocus: !o.danger, onClick: function (close) { fin(true, close); } }
        ]
      });
    });
  };

  A.ui.empty = function (o) {
    o = o || {};
    var el = h('div', { class: 'adm-empty' + (o.compact ? ' adm-empty--compact' : '') });
    el.innerHTML =
      '<div class="adm-empty__foam" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>' +
      '<div class="adm-empty__icon" aria-hidden="true">' + icon(o.icon || 'bubbles') + '</div>' +
      (o.title ? '<h3 class="adm-empty__title">' + esc(o.title) + '</h3>' : '') +
      (o.text ? '<p class="adm-empty__text">' + L.text(o.text, { inline: true }) + '</p>' : '');
    if (o.action && o.action.text) {
      var b = h('button', { type: 'button', class: 'btn', html: (o.action.icon ? icon(o.action.icon) : '') + '<span>' + esc(o.action.text) + '</span>' });
      b.addEventListener('click', function (e) { if (o.action.onClick) o.action.onClick(e); });
      el.appendChild(b);
    }
    return el;
  };

  A.ui.page = function (o) {
    o = o || {};
    var el = h('div', { class: 'adm-page' });
    var head = h('header', { class: 'adm-page__head' });
    var txt = h('div', { class: 'adm-page__text' });
    if (o.title) txt.appendChild(h('h2', { class: 'adm-page__title', text: o.title }));
    if (o.lead) txt.appendChild(h('p', { class: 'adm-page__lead', html: L.text(o.lead, { inline: true }) }));
    head.appendChild(txt);
    var acts = (o.actions || []).filter(Boolean);
    if (acts.length) {
      var box = h('div', { class: 'adm-page__actions' });
      acts.forEach(function (n) { box.appendChild(n instanceof Node ? n : document.createTextNode(String(n))); });
      head.appendChild(box);
    }
    el.appendChild(head);
    var body = h('div', { class: 'adm-page__body' });
    el.appendChild(body);
    return { el: el, body: body, head: head };
  };

  /* Мелкие помощники для экранов */
  A.ui.button = function (text, o) {
    o = o || {};
    var cls = 'btn' + (o.variant === 'ghost' ? ' btn--ghost' : o.variant === 'soft' ? ' btn--soft' : o.variant === 'danger' ? ' adm-btn--danger' : o.variant === 'ink' ? ' btn--ink' : '') + (o.size === 'sm' ? ' btn--sm' : '') + (o.cls ? ' ' + o.cls : '');
    var b = h('button', { type: 'button', class: cls, html: (o.icon ? icon(o.icon) : '') + (text ? '<span>' + esc(text) + '</span>' : ''), 'aria-label': text ? null : (o.label || null) });
    if (o.onClick) b.addEventListener('click', o.onClick);
    return b;
  };
  A.ui.skeleton = function (lines) {
    var el = h('div', { class: 'adm-skeleton', 'aria-hidden': 'true' });
    for (var i = 0; i < (lines || 3); i++) el.appendChild(h('span', { style: { width: (60 + ((i * 37) % 40)) + '%' } }));
    return el;
  };

  /* Салют из пузырей, лапок и ленточек */
  A.ui.confetti = function (x, y) {
    if (!L.motion.ok) return;
    var W = window.innerWidth, H = window.innerHeight;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var c = h('canvas', { class: 'adm-confetti', 'aria-hidden': 'true' });
    c.width = W * dpr; c.height = H * dpr;
    document.body.appendChild(c);
    var ctx = c.getContext('2d');
    ctx.scale(dpr, dpr);
    x = x == null ? W / 2 : x; y = y == null ? H * 0.38 : y;
    var colors = ['#D4127A', '#FF9ACB', '#C7B8FF', '#9BE8DA', '#FFE6A3', '#A996FF', '#34C3A6', '#FFC94D'];
    var kinds = ['bubble', 'bubble', 'dot', 'ribbon', 'ribbon', 'paw'];
    var parts = [];
    for (var i = 0; i < 110; i++) {
      var ang = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.35;
      var sp = 6 + Math.random() * 10;
      parts.push({
        x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 2,
        r: 3 + Math.random() * 7, rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3,
        color: colors[(Math.random() * colors.length) | 0], kind: kinds[(Math.random() * kinds.length) | 0],
        life: 0, max: 90 + Math.random() * 60
      });
    }
    function paw(p) {
      ctx.beginPath(); ctx.ellipse(0, p.r * 0.35, p.r * 0.75, p.r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
      [[-0.85, -0.45], [-0.3, -0.95], [0.3, -0.95], [0.85, -0.45]].forEach(function (t) {
        ctx.beginPath(); ctx.arc(t[0] * p.r, t[1] * p.r, p.r * 0.28, 0, Math.PI * 2); ctx.fill();
      });
    }
    var raf = 0;
    function tick() {
      ctx.clearRect(0, 0, W, H);
      var alive = 0;
      parts.forEach(function (p) {
        if (p.life > p.max) return;
        alive++;
        p.life++; p.vy += 0.22; p.vx *= 0.985; p.vy *= 0.985; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
        var a = 1 - Math.max(0, (p.life - p.max * 0.6) / (p.max * 0.4));
        ctx.save(); ctx.globalAlpha = a; ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.color; ctx.strokeStyle = p.color;
        if (p.kind === 'bubble') {
          ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, 0, p.r * 1.3, 0, Math.PI * 2); ctx.stroke();
          ctx.globalAlpha = a * 0.25; ctx.fill(); ctx.globalAlpha = a;
          ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-p.r * 0.45, -p.r * 0.45, p.r * 0.3, 0, Math.PI * 2); ctx.fill();
        } else if (p.kind === 'ribbon') { ctx.fillRect(-p.r, -p.r * 0.3, p.r * 2, p.r * 0.6); }
        else if (p.kind === 'paw') { paw(p); }
        else { ctx.beginPath(); ctx.arc(0, 0, p.r * 0.6, 0, Math.PI * 2); ctx.fill(); }
        ctx.restore();
      });
      if (alive) raf = requestAnimationFrame(tick); else c.remove();
    }
    raf = requestAnimationFrame(tick);
    setTimeout(function () { cancelAnimationFrame(raf); c.remove(); }, 4500);
  };

  /* ==================================================================
     Поля, привязанные к пути черновика
     ================================================================== */
  var F = A.fields = {};
  var seq = 0;
  function fid(o) { return o.id || ('adm-f' + (++seq)); }
  function binder(o) {
    var local = o.value;
    return {
      get: function () { return o.path ? A.get(o.path) : local; },
      set: function (v, setOpts) {
        if (o.path) A.set(o.path, v, setOpts); else local = v;
        if (typeof o.onChange === 'function') { try { o.onChange(v); } catch (e) { console.error(e); } }
      }
    };
  }
  function kids(parent, list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c == null || c === false) continue;
      if (Array.isArray(c)) { kids(parent, c); continue; }
      parent.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return parent;
  }
  /* Каркас поля: подпись, счётчик, подсказка, ошибка */
  function shell(o, id, control, mods) {
    var w = h('div', { class: 'adm-field' + (mods ? ' ' + mods : '') + (o.className ? ' ' + o.className : '') });
    var head = h('div', { class: 'adm-field__head' });
    if (o.label) {
      var lab = h('label', { class: 'adm-field__label', for: id });
      lab.textContent = o.label;
      if (o.required) lab.appendChild(h('span', { class: 'adm-field__req', 'aria-hidden': 'true', text: '*' }));
      head.appendChild(lab);
    }
    w.appendChild(head);
    w.appendChild(control);
    var described = [];
    if (o.hint) { var hid = id + '-hint'; described.push(hid); w.appendChild(h('p', { class: 'adm-field__hint', id: hid, html: L.text(o.hint, { inline: true }) })); }
    var err = h('p', { class: 'adm-field__error', id: id + '-err', hidden: true });
    described.push(err.id);
    w.appendChild(err);
    var focusable = control.matches && control.matches('input,textarea,select,button') ? control : control.querySelector && control.querySelector('input,textarea,select');
    if (focusable) focusable.setAttribute('aria-describedby', described.join(' '));
    w.setError = function (msg) {
      err.hidden = !msg; err.textContent = msg || '';
      w.classList.toggle('is-invalid', !!msg);
      if (focusable) focusable.setAttribute('aria-invalid', msg ? 'true' : 'false');
    };
    w.head = head;
    return w;
  }
  function counter(w, input, max) {
    if (!max) return function () {};
    var c = h('span', { class: 'adm-field__count', 'aria-hidden': 'true' });
    w.head.appendChild(c);
    return function () {
      var n = input.value.length;
      c.textContent = n + '/' + max;
      c.classList.toggle('is-near', n >= max * 0.9);
    };
  }

  F.text = function (o) {
    o = o || {};
    var b = binder(o), id = fid(o), type = o.type || 'text';
    var input = h('input', {
      class: 'input', id: id, type: type, name: o.name || null,
      placeholder: o.placeholder || null, maxlength: o.maxlength || null, required: o.required || null,
      autocomplete: o.autocomplete || 'off', disabled: o.disabled || null, readonly: o.readonly || null,
      inputmode: type === 'tel' ? 'tel' : type === 'email' ? 'email' : type === 'url' ? 'url' : (o.inputmode || null),
      spellcheck: (type === 'text' && o.spellcheck !== false) ? 'true' : 'false'
    });
    var v = b.get(); input.value = v == null ? '' : String(v);
    var w = shell(o, id, input, 'adm-field--text');
    var count = counter(w, input, o.maxlength);
    function validate(final) {
      var val = input.value.trim(), msg = '';
      if (o.required && final && !val) msg = 'Заполните это поле';
      else if (val && type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) msg = 'Похоже, в адресе почты ошибка';
      else if (val && type === 'url' && !/^https?:\/\/\S+$/i.test(val) && final) msg = 'Ссылка должна начинаться с https://';
      else if (val && type === 'tel' && final && val.replace(/\D/g, '').length < 10) msg = 'Похоже, в номере не хватает цифр';
      if (typeof o.validate === 'function') { var r = o.validate(val); if (r) msg = r; }
      w.setError(msg);
      return !msg;
    }
    input.addEventListener('input', function () { b.set(input.value); count(); if (w.classList.contains('is-invalid')) validate(false); });
    input.addEventListener('blur', function () {
      var t = input.value.trim();
      if (t !== input.value) { input.value = t; b.set(t); count(); }
      validate(true);
    });
    count();
    w.input = input;
    return w;
  };

  F.textarea = function (o) {
    o = o || {};
    var b = binder(o), id = fid(o), rows = o.rows || 4;
    var ta = h('textarea', { class: 'input adm-textarea', id: id, rows: rows, placeholder: o.placeholder || null, maxlength: o.maxlength || null, disabled: o.disabled || null });
    var v = b.get(); ta.value = v == null ? '' : String(v);
    var w = shell(o, id, ta, 'adm-field--textarea');
    var count = counter(w, ta, o.maxlength);
    function grow() {
      if (!ta.isConnected) return;
      ta.style.height = 'auto';
      ta.style.height = Math.max(ta.scrollHeight + 2, rows * 24 + 28) + 'px';
    }
    ta.addEventListener('input', function () { b.set(ta.value); count(); grow(); if (o.required && ta.value.trim()) w.setError(''); });
    ta.addEventListener('blur', function () {
      var t = ta.value.replace(/[ \t]+$/gm, '').trim();
      if (t !== ta.value) { ta.value = t; b.set(t); count(); grow(); }
      if (o.required && !t) w.setError('Заполните это поле');
    });
    ta.addEventListener('focus', grow);
    count();
    requestAnimationFrame(function () { requestAnimationFrame(grow); });
    w.input = ta;
    return w;
  };

  F.number = function (o) {
    o = o || {};
    var b = binder(o), id = fid(o);
    var input = h('input', { class: 'input adm-number', id: id, type: 'text', inputmode: (o.step && String(o.step).indexOf('.') !== -1) || (o.step && o.step < 1) ? 'decimal' : 'numeric', autocomplete: 'off', placeholder: o.placeholder || (o.allowEmpty ? 'не указано' : null), disabled: o.disabled || null });
    var v = b.get();
    input.value = (v == null || v === '') ? '' : String(v).replace('.', ',');
    var control = input;
    if (o.suffix || o.prefix) {
      control = h('div', { class: 'adm-affix' });
      if (o.prefix) control.appendChild(h('span', { class: 'adm-affix__pre', text: o.prefix }));
      control.appendChild(input);
      if (o.suffix) control.appendChild(h('span', { class: 'adm-affix__suf', text: o.suffix }));
    }
    var w = shell(o, id, control, 'adm-field--number');
    function parse(s) {
      s = String(s).replace(/\s| /g, '').replace(',', '.');
      if (s === '') return '';
      if (!/^-?\d*\.?\d*$/.test(s) || s === '-' || s === '.') return NaN;
      return Number(s);
    }
    input.addEventListener('input', function () {
      var n = parse(input.value);
      if (n === '') {
        if (o.allowEmpty) { b.set(null); w.setError(''); }
        else w.setError('Введите число');
        return;
      }
      if (isNaN(n)) { w.setError('Только цифры'); return; }
      if (o.min != null && n < o.min) { w.setError('Не меньше ' + o.min); return; }
      if (o.max != null && n > o.max) { w.setError('Не больше ' + o.max); return; }
      w.setError('');
      b.set(n);
    });
    input.addEventListener('blur', function () {
      var n = parse(input.value);
      if (n === '' || isNaN(n)) {
        if (n === '' && o.allowEmpty) { w.setError(''); return; }
        var cur = b.get();
        input.value = (cur == null || cur === '') ? '' : String(cur).replace('.', ',');
        w.setError(n === '' && !o.allowEmpty ? '' : '');
        return;
      }
      var cl = n;
      if (o.min != null) cl = Math.max(o.min, cl);
      if (o.max != null) cl = Math.min(o.max, cl);
      if (cl !== n) { b.set(cl); }
      input.value = String(cl).replace('.', ',');
      w.setError('');
    });
    w.input = input;
    return w;
  };

  F.toggle = function (o) {
    o = o || {};
    var b = binder(o), id = fid(o);
    var w = h('div', { class: 'adm-field adm-field--toggle' + (o.className ? ' ' + o.className : '') });
    var txt = h('div', { class: 'adm-toggle__text' });
    var lab = h('label', { class: 'adm-field__label', for: id, text: o.label || '' });
    txt.appendChild(lab);
    var hid = null;
    if (o.hint) { hid = id + '-hint'; txt.appendChild(h('p', { class: 'adm-field__hint', id: hid, html: L.text(o.hint, { inline: true }) })); }
    var sw = h('button', { type: 'button', class: 'adm-switch', id: id, role: 'switch', 'aria-checked': String(!!b.get()), 'aria-describedby': hid, disabled: o.disabled || null },
      h('span', { class: 'adm-switch__track', 'aria-hidden': 'true' }, h('span', { class: 'adm-switch__knob' })));
    sw.addEventListener('click', function () {
      var val = sw.getAttribute('aria-checked') !== 'true';
      sw.setAttribute('aria-checked', String(val));
      b.set(val);
    });
    w.appendChild(txt); w.appendChild(sw);
    w.input = sw;
    return w;
  };

  F.select = function (o) {
    o = o || {};
    var b = binder(o), id = fid(o);
    var opts = (o.options || []).map(function (x) {
      return (x !== null && typeof x === 'object') ? { value: x.value, label: x.label != null ? String(x.label) : String(x.value) } : { value: x, label: String(x) };
    });
    var sel = h('select', { class: 'input', id: id, disabled: o.disabled || null });
    var cur = b.get();
    var idx = -1;
    opts.forEach(function (op, i) { if (idx === -1 && op.value === cur) idx = i; });
    if (idx === -1) opts.forEach(function (op, i) { if (idx === -1 && String(op.value) === String(cur)) idx = i; });
    if (idx === -1 && cur != null && cur !== '') { opts.push({ value: cur, label: String(cur) }); idx = opts.length - 1; }
    if (idx === -1) sel.appendChild(h('option', { value: '', disabled: '', selected: '', text: o.placeholder || 'Выберите…' }));
    opts.forEach(function (op, i) { sel.appendChild(h('option', { value: String(i), text: op.label })); });
    if (idx !== -1) sel.value = String(idx);
    sel.addEventListener('change', function () { var op = opts[+sel.value]; if (op) b.set(op.value); });
    var w = shell(o, id, sel, 'adm-field--select');
    w.input = sel;
    return w;
  };

  function hexNorm(v) {
    v = String(v || '').trim();
    if (/^#?[0-9a-f]{3}$/i.test(v)) { v = v.replace('#', ''); v = v[0] + v[0] + v[1] + v[1] + v[2] + v[2]; }
    if (/^#?[0-9a-f]{6}$/i.test(v)) return ('#' + v.replace('#', '')).toUpperCase();
    return null;
  }
  function whiteContrast(hex) {
    var m = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex || '');
    if (!m) return 21;
    var lum = [m[1], m[2], m[3]].map(function (x) { var c = parseInt(x, 16) / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
    var Y = 0.2126 * lum[0] + 0.7152 * lum[1] + 0.0722 * lum[2];
    return 1.05 / (Y + 0.05);
  }
  F.color = function (o) {
    o = o || {};
    var b = binder(o), id = fid(o);
    var presets = o.presets || ['#D4127A', '#A10C5C', '#E0457B', '#5B45C9', '#0B7663', '#C2183F', '#2A1530'];
    var box = h('div', { class: 'adm-color' });
    var sw = h('div', { class: 'adm-color__swatches', role: 'group', 'aria-label': 'Готовые цвета' });
    var btns = presets.map(function (c) {
      var bt = h('button', { type: 'button', class: 'adm-color__swatch', style: { background: c }, 'aria-label': 'Цвет ' + c, 'aria-pressed': 'false', 'data-c': c.toUpperCase() });
      bt.addEventListener('click', function () { b.set(c.toUpperCase()); sync(); });
      sw.appendChild(bt);
      return bt;
    });
    var nat = h('input', { type: 'color', class: 'adm-color__native', 'aria-label': 'Выбрать свой цвет' });
    var hex = h('input', { type: 'text', class: 'input adm-color__hex', id: id, maxlength: 7, placeholder: '#D4127A', spellcheck: 'false', autocomplete: 'off' });
    var reset = (o.allowEmpty === false) ? null : h('button', { type: 'button', class: 'adm-color__reset', html: icon('rotate-ccw') + '<span>' + esc(o.resetText || 'Фирменный цвет') + '</span>' });
    var warn = h('p', { class: 'adm-color__warn', hidden: true });
    var row = h('div', { class: 'adm-color__row' }, h('label', { class: 'adm-color__pick', title: 'Свой цвет' }, nat, h('span', { html: icon('palette') })), hex, reset);
    box.appendChild(sw); box.appendChild(row); box.appendChild(warn);
    var w = shell(o, id, box, 'adm-field--color');
    function sync() {
      var v = b.get() || '';
      var n = hexNorm(v);
      if (document.activeElement !== hex) hex.value = v ? (n || v) : '';
      nat.value = (n || presets[0]).toLowerCase();
      btns.forEach(function (bt) { bt.setAttribute('aria-pressed', String(!!n && bt.getAttribute('data-c') === n)); });
      if (reset) reset.classList.toggle('is-active', !v);
      var cr = whiteContrast(n || presets[0]);
      warn.hidden = !(n && cr < 4.5);
      warn.textContent = 'Белый текст на кнопках этого цвета будет читаться плохо. Выберите цвет потемнее.';
    }
    nat.addEventListener('input', function () { var n = hexNorm(nat.value); if (n) { b.set(n); sync(); } });
    hex.addEventListener('input', function () { var n = hexNorm(hex.value); if (n) { w.setError(''); b.set(n); sync(); } });
    hex.addEventListener('blur', function () {
      var raw = hex.value.trim();
      if (!raw) { if (o.allowEmpty !== false) { b.set(''); w.setError(''); } sync(); return; }
      var n = hexNorm(raw);
      if (!n) w.setError('Формат цвета: #RRGGBB, например #D4127A'); else { hex.value = n; w.setError(''); }
    });
    if (reset) reset.addEventListener('click', function () { b.set(''); sync(); });
    sync();
    w.input = hex;
    return w;
  };

  F.date = function (o) {
    o = o || {};
    var b = binder(o), id = fid(o);
    var input = h('input', { class: 'input', id: id, type: 'date', min: o.min || null, max: o.max || null, disabled: o.disabled || null });
    input.value = b.get() || '';
    input.addEventListener('change', function () { b.set(input.value || ''); });
    input.addEventListener('input', function () { b.set(input.value || ''); });
    var w = shell(o, id, input, 'adm-field--date');
    w.input = input;
    return w;
  };
  F.time = function (o) {
    o = o || {};
    var b = binder(o), id = fid(o);
    var input = h('input', { class: 'input', id: id, type: 'time', step: o.step || 300, disabled: o.disabled || null });
    input.value = b.get() || '';
    input.addEventListener('change', function () { b.set(input.value || ''); });
    input.addEventListener('input', function () { b.set(input.value || ''); });
    var w = shell(o, id, input, 'adm-field--time');
    w.input = input;
    return w;
  };

  /* --- Медиа: превью, «Выбрать», «Убрать», перетаскивание файла --- */
  var mediaTypes = {};
  function guessIsVideo(src, accept) {
    if (accept === 'video') return true;
    if (!src) return false;
    if (mediaTypes[src]) return mediaTypes[src] === 'video';
    return /\.(mp4|webm|mov|m4v|ogv)(\?|#|$)/i.test(src);
  }
  F.media = function (o) {
    o = o || {};
    var b = binder(o), id = fid(o), accept = o.accept || 'image';
    var box = h('div', { class: 'adm-media adm-media--' + accept, tabindex: '-1' });
    var thumb = h('div', { class: 'adm-media__thumb' });
    var prog = h('div', { class: 'adm-media__progress', hidden: true }, h('i'), h('span'));
    var pick = h('button', { type: 'button', class: 'btn btn--sm btn--soft', id: id });
    var clear = h('button', { type: 'button', class: 'btn btn--sm btn--ghost', html: icon('trash-2') + '<span>Убрать</span>' });
    var note = h('p', { class: 'adm-media__note' });
    var actions = h('div', { class: 'adm-media__actions' }, pick, clear);
    var side = h('div', { class: 'adm-media__side' }, actions, note);
    box.appendChild(thumb); box.appendChild(prog); box.appendChild(side);
    var w = shell(o, id, box, 'adm-field--media');
    function draw() {
      var src = b.get();
      thumb.innerHTML = '';
      if (!src) {
        thumb.classList.add('is-empty');
        thumb.innerHTML = '<span class="adm-media__ph">' + icon(accept === 'video' ? 'video' : 'image', { size: 'lg' }) + '</span>';
        pick.innerHTML = icon(accept === 'video' ? 'video' : 'image') + '<span>' + (accept === 'video' ? 'Выбрать видео' : accept === 'any' ? 'Выбрать файл' : 'Выбрать фото') + '</span>';
        clear.hidden = true;
        note.textContent = o.emptyText || 'Можно перетащить файл сюда';
        return;
      }
      thumb.classList.remove('is-empty');
      if (guessIsVideo(src, accept)) {
        var v = h('video', { muted: '', playsinline: '', preload: 'metadata' });
        v.muted = true;
        L.media.set(v, src, 'src');
        thumb.appendChild(v);
        thumb.appendChild(h('span', { class: 'adm-media__play', html: icon('play') }));
      } else {
        var img = h('img', { alt: '', loading: 'lazy', decoding: 'async' });
        img.addEventListener('error', function () { thumb.classList.add('is-broken'); });
        L.media.set(img, src, 'src');
        thumb.appendChild(img);
      }
      pick.innerHTML = icon('refresh-cw') + '<span>Заменить</span>';
      clear.hidden = false;
      note.textContent = /^idb:/.test(src) ? 'Файл хранится в этом браузере (демо)' : String(src).split('/').pop();
    }
    function apply(item) {
      if (!item) return;
      if (item.url) mediaTypes[item.url] = item.type;
      b.set(item.url || '');
      draw();
      if (typeof o.onPick === 'function') o.onPick(item);
    }
    pick.addEventListener('click', function () {
      Promise.resolve(A.media.pick({ accept: accept, multiple: false })).then(function (items) {
        if (items && items.length) apply(items[0]);
      }).catch(function (e) { A.ui.toast(e && e.message ? e.message : 'Не удалось выбрать файл', 'error'); });
    });
    clear.addEventListener('click', function () { b.set(''); draw(); });
    ['dragenter', 'dragover'].forEach(function (ev) { box.addEventListener(ev, function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') !== -1) { e.preventDefault(); box.classList.add('is-drop'); } }); });
    ['dragleave', 'drop'].forEach(function (ev) { box.addEventListener(ev, function () { box.classList.remove('is-drop'); }); });
    box.addEventListener('drop', function (e) {
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (!f) return;
      e.preventDefault();
      if (accept === 'image' && !/^image\//.test(f.type)) { A.ui.toast('Здесь нужно фото', 'error'); return; }
      if (accept === 'video' && !/^video\//.test(f.type)) { A.ui.toast('Здесь нужно видео', 'error'); return; }
      prog.hidden = false; setProg(0);
      A.media.upload(f, { onProgress: setProg }).then(function (item) { prog.hidden = true; apply(item); A.ui.toast('Файл загружен', 'success'); }, function (err) { prog.hidden = true; A.ui.toast(err.message, 'error'); });
    });
    function setProg(p) { prog.firstChild.style.width = Math.round(p * 100) + '%'; prog.lastChild.textContent = Math.round(p * 100) + '%'; }
    draw();
    w.input = pick;
    w.redraw = draw;
    return w;
  };

  /* --- Метки: массив строк --- */
  F.tags = function (o) {
    o = o || {};
    var b = binder(o), id = fid(o);
    var box = h('div', { class: 'adm-tags' });
    var list = h('ul', { class: 'adm-tags__list', role: 'list' });
    var input = h('input', { class: 'adm-tags__input', id: id, type: 'text', placeholder: o.placeholder || 'Напишите и нажмите Enter', autocomplete: 'off', maxlength: o.maxlength || null });
    var addBtn = h('button', { type: 'button', class: 'adm-tags__add', 'aria-label': 'Добавить', html: icon('plus') });
    box.appendChild(list);
    box.appendChild(h('div', { class: 'adm-tags__new' }, input, addBtn));
    var w = shell(o, id, box, 'adm-field--tags');
    var sortable = null;
    function arr() { var v = b.get(); return Array.isArray(v) ? v.slice() : []; }
    function render(focusIndex) {
      if (sortable) { sortable.destroy(); sortable = null; }
      list.innerHTML = '';
      var a = arr();
      a.forEach(function (t, i) {
        var li = h('li', { class: 'adm-tag' });
        var txt = h('button', { type: 'button', class: 'adm-tag__text', text: String(t), title: 'Нажмите, чтобы изменить' });
        var del = h('button', { type: 'button', class: 'adm-tag__del', 'aria-label': 'Удалить «' + t + '»', html: icon('x') });
        txt.addEventListener('click', function () { edit(li, i); });
        del.addEventListener('click', function () { var x = arr(); x.splice(i, 1); b.set(x); render(); input.focus(); });
        li.appendChild(txt); li.appendChild(del);
        list.appendChild(li);
      });
      if (!a.length) list.appendChild(h('li', { class: 'adm-tags__empty', text: o.emptyText || 'Пока пусто' }));
      if (window.Sortable && a.length > 1) {
        sortable = window.Sortable.create(list, {
          animation: L.motion.ok ? 180 : 0, draggable: '.adm-tag', filter: '.adm-tag__del, input', preventOnFilter: false, delayOnTouchOnly: true, delay: 150,
          onEnd: function (e) { if (e.oldIndex === e.newIndex) return; var x = arr(); x.splice(e.newIndex, 0, x.splice(e.oldIndex, 1)[0]); b.set(x); render(); }
        });
      }
      if (focusIndex != null) { var n = list.children[focusIndex]; if (n) n.querySelector('.adm-tag__text').focus(); }
    }
    function edit(li, i) {
      var a = arr();
      var inp = h('input', { class: 'adm-tag__edit', type: 'text', value: a[i] });
      li.innerHTML = ''; li.appendChild(inp); inp.focus(); inp.select();
      var done = false;
      function commit(save) {
        if (done) return; done = true;
        var x = arr(), val = inp.value.trim();
        if (save) { if (val) x[i] = val; else x.splice(i, 1); b.set(x); }
        render(save && val ? i : null);
      }
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); commit(true); } else if (e.key === 'Escape') { e.preventDefault(); commit(false); } });
      inp.addEventListener('blur', function () { commit(true); });
    }
    function add(raw) {
      var parts = String(raw || '').split(/\n+/).map(function (s) { return s.trim(); }).filter(Boolean);
      if (!parts.length) return;
      var a = arr();
      parts.forEach(function (p) { if (a.indexOf(p) === -1) a.push(p); });
      b.set(a); render();
    }
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); add(input.value); input.value = ''; }
      else if (e.key === 'Backspace' && !input.value) { var a = arr(); if (a.length) { a.pop(); b.set(a); render(); } }
    });
    input.addEventListener('paste', function (e) {
      var t = (e.clipboardData || window.clipboardData);
      t = t && t.getData('text');
      if (t && /\n/.test(t)) { e.preventDefault(); add(t); }
    });
    addBtn.addEventListener('click', function () { add(input.value); input.value = ''; input.focus(); });
    render();
    w.input = input;
    return w;
  };

  /* --- Список-повторитель: карточки с перетаскиванием --- */
  F.list = function (o) {
    o = o || {};
    var b = binder(o), id = fid(o);
    var opened = new WeakMap();
    var w = h('div', { class: 'adm-field adm-list' + (o.className ? ' ' + o.className : ''), id: id });
    var head = h('div', { class: 'adm-list__head' });
    var countEl = h('span', { class: 'adm-list__count' });
    if (o.label) head.appendChild(h('h4', { class: 'adm-list__label' }, o.label, ' ', countEl));
    w.appendChild(head);
    if (o.hint) w.appendChild(h('p', { class: 'adm-field__hint', html: L.text(o.hint, { inline: true }) }));
    var itemsEl = h('div', { class: 'adm-list__items' });
    w.appendChild(itemsEl);
    var addBtn = h('button', { type: 'button', class: 'adm-list__add', html: icon('plus') + '<span>' + esc(o.addText || 'Добавить') + '</span>' });
    w.appendChild(addBtn);
    var sortable = null, selfSet = false;
    var startOpen = o.collapsed === false;

    function arr() { var v = b.get(); return Array.isArray(v) ? v : []; }
    function write(next) { selfSet = true; b.set(next, { keepDraft: true }); selfSet = false; }
    function titleOf(item, i) {
      var t = '';
      try { t = o.itemTitle ? o.itemTitle(item, i) : (item && (item.title || item.name || item.q)) || ''; } catch (e) { t = ''; }
      t = t == null ? '' : String(t).trim();
      return t || ('Элемент ' + (i + 1));
    }
    function isOpen(item) { return (item && typeof item === 'object' && opened.has(item)) ? opened.get(item) : startOpen; }
    function setOpen(item, v) { if (item && typeof item === 'object') opened.set(item, v); }

    function render(highlight) {
      if (sortable) { sortable.destroy(); sortable = null; }
      itemsEl.innerHTML = '';
      var a = arr();
      a.forEach(function (item, i) { itemsEl.appendChild(card(item, i, a.length, highlight === i)); });
      if (!a.length) itemsEl.appendChild(h('p', { class: 'adm-list__empty', text: o.emptyText || 'Пока ничего нет. Нажмите «' + (o.addText || 'Добавить') + '».' }));
      countEl.textContent = a.length ? '(' + a.length + ')' : '';
      addBtn.hidden = o.max != null && a.length >= o.max;
      if (o.sortable !== false && window.Sortable && a.length > 1) {
        sortable = window.Sortable.create(itemsEl, {
          handle: '.adm-list__handle', draggable: '.adm-list__item', animation: L.motion.ok ? 220 : 0,
          easing: 'cubic-bezier(.22,1,.36,1)', ghostClass: 'is-ghost', chosenClass: 'is-chosen', dragClass: 'is-drag',
          onEnd: function (e) {
            if (e.oldIndex === e.newIndex) return;
            var x = arr().slice();
            x.splice(e.newIndex, 0, x.splice(e.oldIndex, 1)[0]);
            write(x); render(e.newIndex);
          }
        });
      }
    }
    function card(item, i, n, highlight) {
      var itemPath = o.path ? o.path + '.' + i : null;
      var open = isOpen(item);
      var bodyId = id + '-b' + i;
      var el = h('div', { class: 'adm-list__item' + (open ? ' is-open' : '') + (highlight ? ' is-new' : ''), 'data-index': i });
      var hd = h('div', { class: 'adm-list__item-head' });
      var handle = h('button', { type: 'button', class: 'adm-list__handle', 'aria-label': 'Перетащить, чтобы поменять порядок', title: 'Перетащить', html: icon('grip-vertical') });
      if (o.sortable === false || n < 2) handle.hidden = true;
      var tg = h('button', { type: 'button', class: 'adm-list__toggle', 'aria-expanded': String(open), 'aria-controls': bodyId },
        h('span', { class: 'adm-list__num', text: String(i + 1) }),
        h('span', { class: 'adm-list__title', text: titleOf(item, i) }),
        h('span', { class: 'adm-list__chev', html: icon('chevron-down') }));
      if (item && item.draft === true) tg.insertBefore(h('span', { class: 'adm-draft', text: 'проверьте' }), tg.lastChild);
      if (item && item.sample === true) tg.insertBefore(h('span', { class: 'adm-draft adm-draft--sample', text: 'образец' }), tg.lastChild);
      var acts = h('div', { class: 'adm-list__acts' });
      function act(ic, label, fn, disabled) {
        var bt = h('button', { type: 'button', class: 'adm-iconbtn adm-iconbtn--sm', 'aria-label': label, title: label, html: icon(ic), disabled: disabled ? '' : null });
        bt.addEventListener('click', fn);
        acts.appendChild(bt);
        return bt;
      }
      if (o.sortable !== false) {
        act('arrow-up', 'Выше', function () { move(i, i - 1); }, i === 0);
        act('arrow-down', 'Ниже', function () { move(i, i + 1); }, i === n - 1);
      }
      if (o.duplicate !== false && (o.max == null || n < o.max)) act('copy', 'Дублировать', function () { duplicate(i); });
      act('trash-2', 'Удалить', function () { remove(i); }).classList.add('adm-iconbtn--danger');
      hd.appendChild(handle); hd.appendChild(tg); hd.appendChild(acts);
      el.appendChild(hd);
      var body = h('div', { class: 'adm-list__body', id: bodyId, hidden: open ? null : '' });
      el.appendChild(body);
      var filled = false;
      function fill() {
        if (filled) return; filled = true;
        if (typeof o.render !== 'function') return;
        try { kids(body, [o.render(itemPath, item, i)]); }
        catch (e) { console.error('[Админка] список: ошибка карточки', e); body.appendChild(h('p', { class: 'adm-field__error', text: 'Не удалось показать поля этого элемента' })); }
      }
      if (open) fill();
      tg.addEventListener('click', function () {
        var nowOpen = body.hidden;
        if (nowOpen) fill();
        body.hidden = !nowOpen;
        el.classList.toggle('is-open', nowOpen);
        tg.setAttribute('aria-expanded', String(nowOpen));
        setOpen(item, nowOpen);
      });
      el._title = tg.querySelector('.adm-list__title');
      return el;
    }
    function move(from, to) {
      var x = arr().slice();
      if (to < 0 || to >= x.length) return;
      x.splice(to, 0, x.splice(from, 1)[0]);
      write(x); render(to);
      var c = itemsEl.children[to];
      if (c) { var bt = c.querySelector(to < from ? '[aria-label="Выше"]' : '[aria-label="Ниже"]'); (bt && !bt.disabled ? bt : c.querySelector('.adm-list__toggle')).focus(); }
    }
    function duplicate(i) {
      var x = arr().slice();
      var copy = L.clone(x[i]);
      if (copy && typeof copy === 'object') {
        if (typeof copy.id === 'string') copy.id = A.uid(String(copy.id).replace(/-[a-z0-9]{6,}$/i, '').split('-')[0] || 'id');
        if (copy.sample === true) copy.sample = false;
        setOpen(copy, true);
      }
      x.splice(i + 1, 0, copy);
      write(x); render(i + 1);
      A.ui.toast('Копия добавлена', 'success');
    }
    function remove(i) {
      var x = arr().slice();
      var removed = x.splice(i, 1)[0];
      write(x); render();
      A.ui.toast('«' + titleOf(removed, i) + '» удалено', 'info', {
        icon: 'trash-2',
        action: { text: 'Вернуть', onClick: function () { var y = arr().slice(); y.splice(Math.min(i, y.length), 0, removed); write(y); render(i); } }
      });
    }
    addBtn.addEventListener('click', function () {
      var x = arr().slice();
      var item = typeof o.newItem === 'function' ? o.newItem() : {};
      if (item && typeof item === 'object') setOpen(item, true);
      x.push(item);
      write(x); render(x.length - 1);
      var c = itemsEl.children[x.length - 1];
      if (c) {
        try { c.scrollIntoView({ block: 'nearest', behavior: L.motion.ok ? 'smooth' : 'auto' }); } catch (e) {}
        var f = c.querySelector('.adm-list__body input, .adm-list__body textarea, .adm-list__body select');
        if (f) setTimeout(function () { try { f.focus({ preventScroll: true }); } catch (e) {} }, 120);
      }
    });
    var offChange = A.on('change', function (e) {
      if (!w.isConnected) { if (w._mounted) { offChange(); if (sortable) sortable.destroy(); } return; }
      w._mounted = true;
      if (!o.path || selfSet || !e || e.path == null) return;
      if (e.path === o.path || e.discard || e.reload) { render(); return; }
      var pre = o.path + '.';
      if (e.path.indexOf(pre) === 0) {
        var idx = parseInt(e.path.slice(pre.length), 10);
        var c = itemsEl.querySelector(':scope > .adm-list__item[data-index="' + idx + '"]');
        if (c && c._title) c._title.textContent = titleOf(arr()[idx], idx);
      }
    });
    render();
    requestAnimationFrame(function () { if (w.isConnected) w._mounted = true; });
    w.refresh = function () { render(); };
    return w;
  };

  F.group = function (o) {
    if (typeof o === 'string') o = { title: o };
    o = o || {};
    var sec = h('section', { class: 'adm-card' + (o.className ? ' ' + o.className : '') });
    if (o.title || o.hint) {
      var hd = h('header', { class: 'adm-card__head' });
      if (o.icon) hd.appendChild(h('span', { class: 'adm-card__icon', 'aria-hidden': 'true', html: icon(o.icon) }));
      var t = h('div', { class: 'adm-card__titles' });
      if (o.title) t.appendChild(h('h3', { class: 'adm-card__title', text: o.title }));
      if (o.hint) t.appendChild(h('p', { class: 'adm-card__hint', html: L.text(o.hint, { inline: true }) }));
      hd.appendChild(t);
      sec.appendChild(hd);
    }
    var body = h('div', { class: 'adm-card__body' });
    kids(body, Array.prototype.slice.call(arguments, 1));
    sec.appendChild(body);
    sec.body = body;
    return sec;
  };
  F.row = function () { return kids(h('div', { class: 'adm-row' }), Array.prototype.slice.call(arguments)); };

  /* ==================================================================
     Медиа: сжатие, загрузка частями, выбор
     ================================================================== */
  var CHUNK = 2 * 1024 * 1024;
  var IMG_MAX = 20 * 1024 * 1024, VIDEO_MAX = 500 * 1024 * 1024;
  function guessType(name) {
    var ext = String(name || '').split('.').pop().toLowerCase();
    return { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', heic: 'image/heic', heif: 'image/heif', mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime' }[ext] || '';
  }
  function loadBitmap(blob) {
    if (window.createImageBitmap) {
      return createImageBitmap(blob, { imageOrientation: 'from-image' }).catch(function () { return createImageBitmap(blob); }).catch(function () { return loadImgEl(blob); });
    }
    return loadImgEl(blob);
  }
  function loadImgEl(blob) {
    return new Promise(function (resolve, reject) {
      var u = URL.createObjectURL(blob), img = new Image();
      img.onload = function () { resolve(img); setTimeout(function () { URL.revokeObjectURL(u); }, 1000); };
      img.onerror = function () { URL.revokeObjectURL(u); reject(new Error('Браузер не смог открыть это фото. Сохраните его как JPG или PNG и попробуйте снова.')); };
      img.src = u;
    });
  }
  function toBlob(canvas, type, q) { return new Promise(function (r) { canvas.toBlob(r, type, q); }); }
  function resize(src, maxSide, quality) {
    return loadBitmap(src).then(function (bmp) {
      var w = bmp.width || bmp.naturalWidth, hh = bmp.height || bmp.naturalHeight;
      var k = Math.min(1, maxSide / Math.max(w, hh));
      var cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(hh * k));
      var c = document.createElement('canvas'); c.width = cw; c.height = ch;
      var ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bmp, 0, 0, cw, ch);
      if (bmp.close) try { bmp.close(); } catch (e) {}
      return toBlob(c, 'image/webp', quality).then(function (blob) {
        if (blob && blob.type === 'image/webp') return { blob: blob, type: 'image/webp', width: cw, height: ch, srcW: w, srcH: hh };
        var c2 = document.createElement('canvas'); c2.width = cw; c2.height = ch;
        var x2 = c2.getContext('2d'); x2.fillStyle = '#FFFFFF'; x2.fillRect(0, 0, cw, ch); x2.drawImage(c, 0, 0);
        return toBlob(c2, 'image/jpeg', quality).then(function (jb) { return { blob: jb, type: 'image/jpeg', width: cw, height: ch, srcW: w, srcH: hh }; });
      });
    });
  }
  function videoMeta(file) {
    return new Promise(function (resolve) {
      try {
        var u = URL.createObjectURL(file), v = document.createElement('video');
        var done = function (r) { URL.revokeObjectURL(u); resolve(r); };
        v.preload = 'metadata'; v.muted = true;
        v.onloadedmetadata = function () { done({ width: v.videoWidth || 0, height: v.videoHeight || 0, duration: v.duration || 0 }); };
        v.onerror = function () { done({ width: 0, height: 0 }); };
        setTimeout(function () { done({ width: 0, height: 0 }); }, 4000);
        v.src = u;
      } catch (e) { resolve({ width: 0, height: 0 }); }
    });
  }
  function baseName(name) { return String(name || 'file').replace(/\.[^.\\/]+$/, ''); }
  function prepare(file) {
    var type = file.type || guessType(file.name);
    var isImg = /^image\//.test(type), isVid = /^video\//.test(type);
    if (!isImg && !isVid) return Promise.reject(new Error('«' + file.name + '»: можно загрузить фото (JPG, PNG, WebP, GIF) или видео (MP4, WebM, MOV).'));
    if (isVid) {
      if (file.size > VIDEO_MAX) return Promise.reject(new Error('«' + file.name + '» больше 500 МБ. Сожмите видео или загрузите его в VK Видео и вставьте ссылку.'));
      return videoMeta(file).then(function (m) { return { blob: file, name: file.name, type: type, width: m.width, height: m.height, isImg: false }; });
    }
    if (type === 'image/gif' || file.size < 300 * 1024) {
      if (file.size > IMG_MAX) return Promise.reject(new Error('«' + file.name + '» больше 20 МБ.'));
      return loadBitmap(file).then(function (bmp) {
        var r = { blob: file, name: file.name, type: type, width: bmp.width || bmp.naturalWidth || 0, height: bmp.height || bmp.naturalHeight || 0, isImg: true };
        if (bmp.close) try { bmp.close(); } catch (e) {}
        return r;
      }, function () { return { blob: file, name: file.name, type: type, width: 0, height: 0, isImg: true }; });
    }
    return resize(file, 2400, 0.86).then(function (r) {
      var useOrig = r.blob.size >= file.size && /^image\/(jpeg|webp)$/.test(type) && Math.max(r.srcW, r.srcH) <= 2400;
      var out = useOrig
        ? { blob: file, name: file.name, type: type, width: r.srcW, height: r.srcH, isImg: true }
        : { blob: r.blob, name: baseName(file.name) + (r.type === 'image/webp' ? '.webp' : '.jpg'), type: r.type, width: r.width, height: r.height, isImg: true };
      if (out.blob.size > IMG_MAX) throw new Error('«' + file.name + '» слишком большое даже после сжатия.');
      return out;
    });
  }
  function randomHex(n) {
    var a = new Uint8Array(n / 2);
    (window.crypto || window.msCrypto).getRandomValues(a);
    return Array.prototype.map.call(a, function (x) { return (x < 16 ? '0' : '') + x.toString(16); }).join('');
  }
  function sendChunk(fd, onLoaded) {
    return new Promise(function (resolve, reject) {
      var x = new XMLHttpRequest();
      x.open('POST', L.config.apiBase + 'upload.php');
      x.setRequestHeader('Accept', 'application/json');
      if (A.csrf) x.setRequestHeader('X-CSRF-Token', A.csrf);
      x.timeout = 180000;
      x.upload.onprogress = function (e) { if (e.lengthComputable) onLoaded(e.loaded); };
      x.onload = function () {
        var j = null;
        try { j = JSON.parse(x.responseText); } catch (e) {}
        if (x.status >= 200 && x.status < 300 && j && j.ok !== false) { resolve(j); return; }
        var msg = (j && j.error) || (x.status === 413 ? 'Файл слишком большой для настроек хостинга.' : 'Ошибка загрузки (' + x.status + ').');
        var err = new Error(msg); err.status = x.status; err.data = j; reject(err);
      };
      x.onerror = function () { var e = new Error('Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.'); e.status = 0; reject(e); };
      x.ontimeout = function () { var e = new Error('Сервер долго не отвечает. Попробуйте ещё раз.'); e.status = 0; reject(e); };
      x.send(fd);
    });
  }
  function retry(fn, times) {
    return fn().catch(function (err) {
      if (times > 0 && (!err.status || err.status >= 500)) return L.sleep(800).then(function () { return retry(fn, times - 1); });
      throw err;
    });
  }
  function chunked(p, onProgress) {
    var size = p.blob.size, total = Math.max(1, Math.ceil(size / CHUNK)), uid = randomHex(16), i = 0;
    function next() {
      var start = i * CHUNK, end = Math.min(size, start + CHUNK);
      var part = p.blob.slice(start, end, p.type);
      var fd = new FormData();
      fd.append('uploadId', uid); fd.append('index', String(i)); fd.append('total', String(total));
      fd.append('name', p.name); fd.append('size', String(size)); fd.append('type', p.type);
      if (p.width) { fd.append('width', String(p.width)); fd.append('height', String(p.height)); }
      fd.append('chunk', part, p.name);
      return retry(function () { return sendChunk(fd, function (loaded) { onProgress(0.08 + 0.92 * Math.min(1, (start + loaded) / Math.max(1, size))); }); }, 2)
        .then(function (j) {
          i++;
          if (i < total) return next();
          if (!j || !j.item) throw new Error('Сервер не вернул данные о файле.');
          return j.item;
        });
    }
    return next().catch(function (err) { if (err.status === 401) sessionExpired(); throw err; });
  }

  A.media = A.media || {};
  A.media.upload = function (file, opts) {
    opts = opts || {};
    var onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : function () {};
    if (!file) return Promise.reject(new Error('Нет файла'));
    onProgress(0.02);
    return prepare(file).then(function (p) {
      onProgress(0.08);
      if (A.mode === 'demo') {
        var thumbP = p.isImg && p.type !== 'image/gif' && p.blob.size > 120 * 1024 ? resize(p.blob, 520, 0.8).then(function (t) { return t.blob; }).catch(function () { return null; }) : Promise.resolve(null);
        return thumbP.then(function (tb) {
          p.thumbBlob = tb;
          onProgress(0.6);
          return window.AdminDemoAPI.storeFile(p);
        }).then(function (item) { onProgress(1); return item; });
      }
      return chunked(p, onProgress);
    }).then(function (item) {
      if (item && item.url) mediaTypes[item.url] = item.type;
      A.emit('media:changed', { added: item });
      return item;
    });
  };
  A.media.list = function () {
    return A.api('GET', 'media.php').then(function (j) {
      var items = (j && j.items) || [];
      items.forEach(function (it) { if (it && it.url) mediaTypes[it.url] = it.type; });
      return items;
    });
  };
  A.media.typeOf = function (src) { return mediaTypes[src] || (guessIsVideo(src) ? 'video' : 'image'); };
  A.media.accept = function (accept) {
    return accept === 'video' ? 'video/mp4,video/webm,video/quicktime,video/*' : accept === 'any' ? 'image/*,video/*' : 'image/jpeg,image/png,image/webp,image/gif,image/avif,image/*';
  };

  /* Загрузка нескольких файлов с панелью прогресса → Promise<MediaItem[]> */
  A.media.uploadMany = function (files) {
    files = Array.prototype.slice.call(files || []);
    if (!files.length) return Promise.resolve([]);
    var tray = h('div', { class: 'adm-uploads', role: 'status', 'aria-live': 'polite' });
    var title = h('strong', { text: 'Загрузка файлов' });
    var cnt = h('span', { class: 'adm-uploads__count' });
    var close = h('button', { type: 'button', class: 'adm-iconbtn adm-iconbtn--sm', 'aria-label': 'Скрыть', html: icon('x') });
    close.addEventListener('click', function () { tray.remove(); });
    tray.appendChild(h('div', { class: 'adm-uploads__head' }, title, cnt, close));
    var ul = h('ul', { class: 'adm-uploads__list', role: 'list' });
    tray.appendChild(ul);
    document.body.appendChild(tray);
    var rows = files.map(function (f) {
      var bar = h('i');
      var state = h('span', { class: 'adm-up__state', text: 'В очереди' });
      var li = h('li', { class: 'adm-up' }, h('span', { class: 'adm-up__name', text: f.name }), state, h('span', { class: 'adm-up__bar' }, bar));
      ul.appendChild(li);
      return { li: li, bar: bar, state: state };
    });
    var out = [], okN = 0, errN = 0;
    function upd() { cnt.textContent = (okN + errN) + ' из ' + files.length; }
    upd();
    return files.reduce(function (pr, f, i) {
      return pr.then(function () {
        var r = rows[i];
        r.li.classList.add('is-active');
        r.state.textContent = /^image\//.test(f.type) && f.size >= 300 * 1024 ? 'Сжимаю…' : 'Загружаю…';
        return A.media.upload(f, {
          onProgress: function (p) { r.bar.style.width = Math.round(p * 100) + '%'; if (p > 0.08) r.state.textContent = 'Загружаю ' + Math.round(p * 100) + '%'; }
        }).then(function (item) {
          out.push(item); okN++;
          r.li.classList.remove('is-active'); r.li.classList.add('is-done');
          r.state.textContent = 'Готово'; r.bar.style.width = '100%';
        }, function (err) {
          errN++;
          r.li.classList.remove('is-active'); r.li.classList.add('is-error');
          r.state.textContent = err && err.message ? err.message : 'Ошибка';
        }).then(upd);
      });
    }, Promise.resolve()).then(function () {
      title.textContent = errN ? 'Загружено с ошибками' : 'Все файлы загружены';
      tray.classList.add(errN ? 'has-errors' : 'is-done');
      if (!errN) setTimeout(function () { tray.classList.add('is-leaving'); setTimeout(function () { tray.remove(); }, 400); }, 2200);
      return out;
    });
  };

  /* Выбор по умолчанию: системный выбор файла + загрузка (агент медиатеки переопределяет) */
  A.media.pick = function (o) {
    o = o || {};
    return new Promise(function (resolve) {
      var input = h('input', { type: 'file', accept: A.media.accept(o.accept || 'image'), multiple: o.multiple ? '' : null, style: 'position:fixed;left:-9999px;top:0;opacity:0' });
      document.body.appendChild(input);
      var settled = false;
      function fin(v) { if (settled) return; settled = true; input.remove(); resolve(v); }
      input.addEventListener('change', function () {
        var files = Array.prototype.slice.call(input.files || []);
        if (!files.length) { fin(null); return; }
        A.media.uploadMany(files).then(function (items) { fin(items.length ? items : null); });
      });
      input.addEventListener('cancel', function () { fin(null); });
      input.click();
    });
  };

  /* ==================================================================
     Предпросмотр сайта
     ================================================================== */
  var pv = { built: false, open: false, ready: false, device: 'phone', el: null, frame: null, stage: null, box: null, timer: null, ro: null };
  var mqDock = window.matchMedia ? window.matchMedia('(min-width: 1280px)') : { matches: false, addEventListener: function () {} };
  var mqMobile = window.matchMedia ? window.matchMedia('(max-width: 899px)') : { matches: false };
  function previewUrl() { return L.config.assetBase + 'index.html?preview=1'; }
  function buildPreview() {
    if (pv.built) return;
    pv.built = true;
    var seg = h('div', { class: 'adm-seg', role: 'group', 'aria-label': 'Как показать сайт' });
    [['phone', 'smartphone', 'Телефон'], ['desktop', 'monitor', 'Компьютер']].forEach(function (d) {
      var b = h('button', { type: 'button', class: 'adm-seg__btn', 'data-device': d[0], 'aria-pressed': String(pv.device === d[0]), html: icon(d[1]) + '<span>' + d[2] + '</span>' });
      b.addEventListener('click', function () { pv.device = d[0]; $$('.adm-seg__btn', seg).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); layoutPreview(); });
      seg.appendChild(b);
    });
    var reload = h('button', { type: 'button', class: 'adm-iconbtn', 'aria-label': 'Обновить предпросмотр', title: 'Обновить', html: icon('refresh-cw') });
    reload.addEventListener('click', function () { A.preview.refresh(); });
    var ext = h('a', { class: 'adm-iconbtn', href: L.config.assetBase + 'index.html', target: '_blank', rel: 'noopener', 'aria-label': 'Открыть сайт в новой вкладке', title: 'Открыть сайт', html: icon('external-link') });
    var close = h('button', { type: 'button', class: 'adm-iconbtn', 'aria-label': 'Закрыть предпросмотр', title: 'Закрыть', html: icon('x') });
    close.addEventListener('click', function () { A.preview.close(); });
    pv.frame = h('iframe', { title: 'Предпросмотр сайта с несохранёнными изменениями', src: 'about:blank', loading: 'eager' });
    pv.box = h('div', { class: 'adm-preview__device' }, pv.frame);
    pv.stage = h('div', { class: 'adm-preview__stage' }, pv.box);
    pv.el = h('aside', { class: 'adm-preview', 'aria-label': 'Предпросмотр сайта', hidden: '' },
      h('div', { class: 'adm-preview__bar' }, h('strong', { class: 'adm-preview__title', text: 'Предпросмотр' }), seg, reload, ext, close),
      pv.stage,
      h('p', { class: 'adm-preview__note', text: 'Здесь видны несохранённые изменения. На сайте они появятся после сохранения.' }));
    document.body.appendChild(pv.el);
    pv.frame.addEventListener('load', function () {
      if (pv.frame.getAttribute('src') === 'about:blank') return;
      setTimeout(function () { if (!pv.ready) { pv.ready = true; A.preview.push(true); } }, 1500);
    });
    if (window.ResizeObserver) { pv.ro = new ResizeObserver(function () { layoutPreview(); }); pv.ro.observe(pv.stage); }
    window.addEventListener('resize', layoutPreview);
    if (mqDock.addEventListener) mqDock.addEventListener('change', function () { if (pv.open) applyDock(); });
  }
  function applyDock() {
    var docked = pv.open && mqDock.matches;
    document.body.classList.toggle('adm-preview-docked', docked);
    pv.el.classList.toggle('is-overlay', pv.open && !docked);
    document.documentElement.classList.toggle('adm-preview-lock', pv.open && !docked);
    layoutPreview();
  }
  function layoutPreview() {
    if (!pv.open || !pv.stage) return;
    var W = pv.stage.clientWidth, H = pv.stage.clientHeight;
    if (!W || !H) return;
    var phone = pv.device === 'phone' || mqMobile.matches;
    var pad = mqMobile.matches ? 0 : 16;
    var devW = mqMobile.matches ? W : (phone ? 390 : 1280);
    var k = Math.min(1, (W - pad * 2) / devW);
    var boxH = H - pad * 2;
    pv.box.classList.toggle('is-phone', phone && !mqMobile.matches);
    pv.box.style.width = Math.round(devW * k) + 'px';
    pv.box.style.height = Math.round(boxH) + 'px';
    pv.frame.style.width = devW + 'px';
    pv.frame.style.height = Math.round(boxH / k) + 'px';
    pv.frame.style.transform = k < 1 ? 'scale(' + k + ')' : '';
  }
  function schedulePreview() {
    if (!pv.open) return;
    clearTimeout(pv.timer);
    pv.timer = setTimeout(function () { A.preview.push(false); }, 400);
  }
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d || d.type !== 'lilu:preview-ready' || !pv.frame || e.source !== pv.frame.contentWindow) return;
    pv.ready = true;
    A.preview.push(true);
  });
  A.preview = {
    get isOpen() { return pv.open; },
    open: function () {
      buildPreview();
      pv.open = true;
      pv.el.hidden = false;
      if (pv.frame.getAttribute('src') === 'about:blank') { pv.ready = false; pv.frame.setAttribute('src', previewUrl()); }
      requestAnimationFrame(function () { pv.el.classList.add('is-open'); applyDock(); });
      if (els.previewBtn) els.previewBtn.setAttribute('aria-pressed', 'true');
      if (!mqMobile.matches) ls(PREVIEW_KEY, '1');
      A.preview.push(true);
      A.emit('preview', true);
    },
    close: function () {
      if (!pv.built || !pv.open) return;
      pv.open = false;
      pv.el.classList.remove('is-open');
      document.body.classList.remove('adm-preview-docked');
      document.documentElement.classList.remove('adm-preview-lock');
      setTimeout(function () { if (!pv.open) { pv.el.hidden = true; pv.el.classList.remove('is-overlay'); } }, L.motion.ok ? 380 : 0);
      if (els.previewBtn) els.previewBtn.setAttribute('aria-pressed', 'false');
      ls(PREVIEW_KEY, null);
      A.emit('preview', false);
    },
    toggle: function () { if (pv.open) A.preview.close(); else A.preview.open(); },
    refresh: function () {
      if (!pv.built) return;
      pv.ready = false;
      pv.frame.setAttribute('src', previewUrl() + '&t=' + Date.now());
    },
    push: function (withScroll) {
      if (!pv.open || !pv.ready || !pv.frame || !pv.frame.contentWindow || !A.content) return;
      var def = currentId && views.get(currentId);
      var msg = { type: 'lilu:preview', content: L.clone(A.content) };
      if (withScroll && def && def.anchor) msg.scrollTo = def.anchor;
      try { pv.frame.contentWindow.postMessage(msg, '*'); } catch (e) { console.warn('[Админка] предпросмотр', e); }
    }
  };

  /* ==================================================================
     Оболочка: боковое меню, верхняя панель, нижняя навигация
     ================================================================== */
  var GROUPS = [{ key: 'main', title: '' }, { key: 'site', title: 'Сайт' }, { key: 'settings', title: 'Настройки' }];

  function demoNote(cls) {
    return h('div', { class: 'adm-demo ' + (cls || ''), role: 'note' },
      h('span', { class: 'adm-demo__icon', html: icon('info') }),
      h('span', { class: 'adm-demo__text', html: '<strong>Демо-режим:</strong> данные хранятся только в этом браузере' }));
  }

  function buildShell() {
    var app = $('#adm-app');
    app.innerHTML = '';
    var shellEl = h('div', { class: 'adm-shell', 'data-mode': A.mode });
    /* Боковое меню */
    var side = h('aside', { class: 'adm-side', 'aria-label': 'Разделы админ-панели' });
    side.appendChild(h('div', { class: 'adm-side__brand' },
      h('span', { class: 'adm-side__logo', text: (A.get('brand.name') || 'ЛиЛу') }),
      h('span', { class: 'adm-side__sub', text: 'админ-панель' })));
    if (A.mode === 'demo') side.appendChild(demoNote('adm-demo--side'));
    els.nav = h('nav', { class: 'adm-nav', 'aria-label': 'Разделы' });
    side.appendChild(els.nav);
    var openSite = h('a', { class: 'adm-side__link', href: L.config.assetBase + 'index.html', target: '_blank', rel: 'noopener', html: icon('external-link') + '<span>Открыть сайт</span>' });
    var logout = h('button', { type: 'button', class: 'adm-side__link', html: icon('log-out') + '<span>Выйти</span>' });
    logout.addEventListener('click', doLogout);
    side.appendChild(h('div', { class: 'adm-side__foot' }, openSite, logout));
    /* Основная колонка */
    var body = h('div', { class: 'adm-body' });
    var top = h('header', { class: 'adm-top' });
    top.appendChild(h('a', { class: 'adm-top__brand', href: '#/dashboard', 'data-no-scroll': '', 'aria-label': 'Обзор', text: (A.get('brand.name') || 'ЛиЛу') }));
    els.topTitle = h('h1', { class: 'adm-top__title', text: '' });
    top.appendChild(els.topTitle);
    els.status = h('div', { class: 'adm-status', 'aria-live': 'polite' }, h('span', { class: 'adm-status__dot', 'aria-hidden': 'true' }), h('span', { class: 'adm-status__text' }));
    top.appendChild(els.status);
    els.previewBtn = h('button', { type: 'button', class: 'adm-topbtn', 'aria-pressed': 'false', html: icon('eye') + '<span>Предпросмотр</span>' });
    els.previewBtn.addEventListener('click', function () { A.preview.toggle(); });
    top.appendChild(els.previewBtn);
    els.saveBtn = saveButton('adm-save');
    top.appendChild(els.saveBtn);
    body.appendChild(top);
    if (A.mode === 'demo') body.appendChild(demoNote('adm-demo--bar'));
    var main = h('main', { class: 'adm-main', id: 'adm-main', tabindex: '-1' });
    els.viewport = h('div', { class: 'adm-viewport' });
    main.appendChild(els.viewport);
    body.appendChild(main);
    /* Нижняя навигация и плавающее сохранение (мобильные) */
    els.bottom = h('nav', { class: 'adm-bottom', 'aria-label': 'Основные разделы' });
    els.fab = saveButton('adm-fab');
    els.fab.hidden = true;
    shellEl.appendChild(side); shellEl.appendChild(body); shellEl.appendChild(els.bottom); shellEl.appendChild(els.fab);
    app.appendChild(shellEl);
    els.shell = shellEl; els.side = side;
    window.addEventListener('scroll', L.throttle(function () { shellEl.classList.toggle('is-scrolled', window.scrollY > 96); }, 100), { passive: true });
    setSaveState('clean');
  }

  function saveButton(cls) {
    var b = h('button', { type: 'button', class: 'btn ' + cls, 'data-state': 'clean' },
      h('span', { class: 'adm-save__icon', 'aria-hidden': 'true', html:
        '<svg viewBox="0 0 24 24" class="adm-save__svg"><path class="adm-save__disk" d="M5 3h11l3 3v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zM8 3v5h7V3M8 21v-6h8v6" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' +
        '<circle class="adm-save__spin" cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="34 60"/>' +
        '<path class="adm-save__check" d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' }),
      h('span', { class: 'adm-save__label', text: 'Сохранено' }));
    b.addEventListener('click', function () {
      if (saveState === 'saving') return;
      if (!A.isDirty()) { A.ui.toast('Все изменения уже сохранены', 'info', { icon: 'check' }); return; }
      A.save();
    });
    return b;
  }

  var SAVE_LABELS = { clean: 'Сохранено', dirty: 'Сохранить изменения', saving: 'Сохраняю…', done: 'Сохранено', error: 'Сохранить изменения' };
  var STATUS_TEXT = { clean: 'Все изменения сохранены', dirty: 'Есть несохранённые изменения', saving: 'Сохраняю…', done: 'Все изменения сохранены', error: 'Не сохранено, попробуйте ещё раз' };
  function setSaveState(s) {
    saveState = s;
    [els.saveBtn, els.fab].forEach(function (b) {
      if (!b) return;
      b.setAttribute('data-state', s);
      var lab = b.querySelector('.adm-save__label');
      if (lab) lab.textContent = b === els.fab && s === 'dirty' ? 'Сохранить' : SAVE_LABELS[s];
      b.setAttribute('aria-label', SAVE_LABELS[s]);
    });
    if (els.fab) {
      var show = s === 'dirty' || s === 'saving' || s === 'done' || s === 'error';
      if (show) els.fab.hidden = false;
      els.fab.classList.toggle('is-shown', show);
      if (!show) setTimeout(function () { if (!els.fab.classList.contains('is-shown')) els.fab.hidden = true; }, 320);
    }
    if (els.status) {
      els.status.setAttribute('data-state', s);
      els.status.querySelector('.adm-status__text').textContent = STATUS_TEXT[s];
    }
  }

  function buildNav() {
    if (!els.nav) return;
    var active = currentId;
    els.nav.innerHTML = '';
    var known = GROUPS.map(function (g) { return g.key; });
    var extra = [];
    views.forEach(function (v) { if (known.indexOf(v.group) === -1 && extra.indexOf(v.group) === -1) extra.push(v.group); });
    var groups = GROUPS.concat(extra.map(function (k) { return { key: k, title: k }; }));
    els.navIndicator = h('span', { class: 'adm-nav__indicator', 'aria-hidden': 'true' });
    els.nav.appendChild(els.navIndicator);
    groups.forEach(function (g) {
      var list = sortedViews(g.key);
      if (!list.length) return;
      var sec = h('div', { class: 'adm-nav__group' });
      if (g.title) sec.appendChild(h('p', { class: 'adm-nav__title', text: g.title }));
      list.forEach(function (v) { sec.appendChild(navItem(v, 'adm-nav__item')); });
      els.nav.appendChild(sec);
    });
    /* Нижняя панель */
    els.bottom.innerHTML = '';
    function tab(id, ic, label, onClick, href) {
      var el = href ? h('a', { class: 'adm-bottom__item', href: href, 'data-no-scroll': '', 'data-tab': id }) : h('button', { type: 'button', class: 'adm-bottom__item', 'data-tab': id });
      el.innerHTML = '<span class="adm-bottom__icon">' + icon(ic) + '<span class="adm-badge" data-badge-for="' + esc(id) + '" hidden></span></span><span class="adm-bottom__label">' + esc(label) + '</span>';
      if (onClick) el.addEventListener('click', onClick);
      els.bottom.appendChild(el);
    }
    if (views.has('dashboard')) tab('dashboard', views.get('dashboard').icon || 'layout-dashboard', 'Обзор', null, '#/dashboard');
    if (views.has('bookings')) tab('bookings', views.get('bookings').icon || 'inbox', 'Заявки', null, '#/bookings');
    if (sortedViews('site').length) tab('@site', 'layout-grid', 'Сайт', function () { openSheet('site'); });
    if (views.has('media')) tab('media', views.get('media').icon || 'images', 'Медиатека', null, '#/media');
    tab('@more', 'ellipsis', 'Ещё', function () { openSheet('more'); });
    if (active) setActiveNav(active);
    refreshBadges();
  }
  function navItem(v, cls) {
    var a = h('a', { class: cls, href: '#/' + v.id, 'data-no-scroll': '', 'data-view': v.id });
    a.innerHTML = '<span class="adm-nav__icon">' + icon(v.icon || 'circle-dot') + '</span><span class="adm-nav__text">' + esc(v.navTitle || v.title) + '</span><span class="adm-badge" data-badge-for="' + esc(v.id) + '" hidden></span>';
    return a;
  }
  function setActiveNav(id) {
    if (!els.nav) return;
    var activeEl = null;
    $$('.adm-nav__item', els.nav).forEach(function (a) {
      var on = a.getAttribute('data-view') === id;
      if (on) { a.setAttribute('aria-current', 'page'); activeEl = a; } else a.removeAttribute('aria-current');
    });
    moveIndicator(activeEl);
    var v = views.get(id), tabId = id;
    if (v && id !== 'dashboard' && id !== 'bookings' && id !== 'media') tabId = v.group === 'site' ? '@site' : '@more';
    $$('.adm-bottom__item', els.bottom).forEach(function (t) {
      if (t.getAttribute('data-tab') === tabId) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
    });
  }
  function moveIndicator(el) {
    if (!els.navIndicator) return;
    if (!el) { els.navIndicator.style.opacity = '0'; return; }
    els.navIndicator.style.opacity = '1';
    els.navIndicator.style.transform = 'translateY(' + el.offsetTop + 'px)';
    els.navIndicator.style.height = el.offsetHeight + 'px';
  }

  function openSheet(kind) {
    var grid = h('div', { class: 'adm-sheet' });
    var list;
    if (kind === 'site') list = sortedViews('site');
    else list = sortedViews().filter(function (v) { return v.group !== 'site' && ['dashboard', 'bookings', 'media'].indexOf(v.id) === -1; });
    var m = null;
    list.forEach(function (v) {
      var a = navItem(v, 'adm-sheet__item');
      if (v.id === currentId) a.setAttribute('aria-current', 'page');
      a.addEventListener('click', function () { if (m) m.close(); });
      grid.appendChild(a);
    });
    if (kind === 'more') {
      var extras = h('div', { class: 'adm-sheet__extra' });
      var pvb = h('button', { type: 'button', class: 'adm-sheet__item', html: '<span class="adm-nav__icon">' + icon('eye') + '</span><span class="adm-nav__text">Предпросмотр</span>' });
      pvb.addEventListener('click', function () { if (m) m.close(); A.preview.open(); });
      var site = h('a', { class: 'adm-sheet__item', href: L.config.assetBase + 'index.html', target: '_blank', rel: 'noopener', html: '<span class="adm-nav__icon">' + icon('external-link') + '</span><span class="adm-nav__text">Открыть сайт</span>' });
      var out = h('button', { type: 'button', class: 'adm-sheet__item', html: '<span class="adm-nav__icon">' + icon('log-out') + '</span><span class="adm-nav__text">Выйти</span>' });
      out.addEventListener('click', function () { if (m) m.close(); doLogout(); });
      extras.appendChild(pvb); extras.appendChild(site); extras.appendChild(out);
      grid.appendChild(extras);
    }
    m = A.ui.modal({ title: kind === 'site' ? 'Разделы сайта' : 'Ещё', body: grid, className: 'adm-sheet-modal' });
    refreshBadges();
  }

  /* Бейджи меню */
  var badgeTimer = null;
  function setBadge(id, n) {
    n = Number(n) || 0;
    $$('[data-badge-for="' + id + '"]').forEach(function (b) {
      b.hidden = n <= 0;
      b.textContent = n > 99 ? '99+' : String(n);
    });
  }
  function refreshBadges() {
    clearTimeout(badgeTimer);
    badgeTimer = setTimeout(function () {
      views.forEach(function (v) {
        if (typeof v.badge !== 'function') return;
        Promise.resolve().then(function () { return v.badge(); }).then(function (n) { setBadge(v.id, n); }, function () {});
      });
    }, 120);
  }
  A.refreshBadges = refreshBadges;

  function doLogout() {
    var go = function () {
      A.api('POST', 'auth.php?action=logout', {}, { noAuth: true }).catch(function () {}).then(function () {
        A.user.authed = false;
        ls(DRAFT_KEY, null);
        window.removeEventListener('beforeunload', onBeforeUnload);
        location.hash = '';
        location.reload();
      });
    };
    if (A.isDirty()) {
      A.ui.confirm({ title: 'Выйти без сохранения?', text: 'Есть несохранённые изменения. Если выйти сейчас, они пропадут.', ok: 'Выйти', cancel: 'Остаться', danger: true }).then(function (y) { if (y) go(); });
    } else go();
  }

  /* ==================================================================
     Вход: сцена с собачкой, которая закрывает глаза лапами
     ================================================================== */
  function scallop(cx, cy, r, n, bump) {
    var step = Math.PI * 2 / n, chord = 2 * r * Math.sin(step / 2), rr = chord * (bump || 0.62), d = '';
    for (var i = 0; i <= n; i++) {
      var a = -Math.PI / 2 + i * step, x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
      d += (i === 0 ? 'M' : ' A' + rr.toFixed(1) + ' ' + rr.toFixed(1) + ' 0 0 1 ') + x.toFixed(1) + ' ' + y.toFixed(1);
    }
    return d + 'Z';
  }
  function dogSVG() {
    var INK = '#2A1530';
    return '<svg class="adm-dog" viewBox="0 0 320 330" aria-hidden="true" focusable="false">' +
      '<defs><radialGradient id="admDogFur" cx="42%" cy="32%" r="75%"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#F4E4DA"/></radialGradient></defs>' +
      '<ellipse cx="160" cy="324" rx="104" ry="6" fill="rgba(42,21,48,.10)"/>' +
      '<path d="M70 330 C70 262 108 220 160 220 C212 220 250 262 250 330 Z" fill="url(#admDogFur)" stroke="' + INK + '" stroke-width="4"/>' +
      '<g class="adm-dog__ear adm-dog__ear--l"><path d="M92 104 C58 108 44 168 60 204 C72 230 104 222 110 190 C116 160 112 118 92 104 Z" fill="#F2D9CC" stroke="' + INK + '" stroke-width="4" stroke-linejoin="round"/></g>' +
      '<g class="adm-dog__ear adm-dog__ear--r"><path d="M228 104 C262 108 276 168 260 204 C248 230 216 222 210 190 C204 160 208 118 228 104 Z" fill="#F2D9CC" stroke="' + INK + '" stroke-width="4" stroke-linejoin="round"/></g>' +
      '<g class="adm-dog__head">' +
        '<path d="' + scallop(160, 140, 84, 16, 0.6) + '" fill="url(#admDogFur)" stroke="' + INK + '" stroke-width="4" stroke-linejoin="round"/>' +
        '<ellipse cx="160" cy="172" rx="42" ry="31" fill="#FFFFFF"/>' +
        '<ellipse cx="116" cy="166" rx="11" ry="6.5" fill="#FFB3CF" opacity=".65"/><ellipse cx="204" cy="166" rx="11" ry="6.5" fill="#FFB3CF" opacity=".65"/>' +
        '<g class="adm-dog__eyes"><g class="adm-dog__pupils">' +
          '<g class="adm-dog__eye"><circle cx="130" cy="136" r="11.5" fill="' + INK + '"/><circle cx="133.5" cy="131.5" r="3.8" fill="#fff"/><circle cx="127" cy="139.5" r="1.6" fill="#fff"/></g>' +
          '<g class="adm-dog__eye"><circle cx="190" cy="136" r="11.5" fill="' + INK + '"/><circle cx="193.5" cy="131.5" r="3.8" fill="#fff"/><circle cx="187" cy="139.5" r="1.6" fill="#fff"/></g>' +
        '</g></g>' +
        '<path class="adm-dog__brow adm-dog__brow--l" d="M117 121 L139 113" stroke="' + INK + '" stroke-width="3.5" stroke-linecap="round"/>' +
        '<path class="adm-dog__brow adm-dog__brow--r" d="M203 121 L181 113" stroke="' + INK + '" stroke-width="3.5" stroke-linecap="round"/>' +
        '<path d="M148 158 Q160 151 172 158 Q170 170 160 172 Q150 170 148 158 Z" fill="' + INK + '"/>' +
        '<ellipse cx="155" cy="157.5" rx="3.6" ry="2" fill="#fff" opacity=".8"/>' +
        '<path class="adm-dog__mouth adm-dog__mouth--smile" d="M146 181 Q153 189 160 182 Q167 189 174 181" fill="none" stroke="' + INK + '" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path class="adm-dog__tongue" d="M153 185 Q160 201 167 185 Z" fill="#FF7AAE" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>' +
        '<path class="adm-dog__mouth adm-dog__mouth--sad" d="M147 189 Q160 179 173 189" fill="none" stroke="' + INK + '" stroke-width="3.5" stroke-linecap="round"/>' +
        '<g class="adm-dog__bow">' +
          '<path d="M160 60 C146 42 121 44 123 61 C125 78 148 76 160 60 Z" fill="#D4127A" stroke="' + INK + '" stroke-width="3.5" stroke-linejoin="round"/>' +
          '<path d="M160 60 C174 42 199 44 197 61 C195 78 172 76 160 60 Z" fill="#D4127A" stroke="' + INK + '" stroke-width="3.5" stroke-linejoin="round"/>' +
          '<path d="M156 66 L149 83 M164 66 L171 83" stroke="' + INK + '" stroke-width="3.5" stroke-linecap="round"/>' +
          '<circle cx="160" cy="61" r="7.5" fill="#FF5FA8" stroke="' + INK + '" stroke-width="3.5"/>' +
        '</g>' +
      '</g>' +
      '<g class="adm-dog__paw adm-dog__paw--l"><ellipse cx="122" cy="292" rx="30" ry="23" fill="url(#admDogFur)" stroke="' + INK + '" stroke-width="4"/><path d="M109 271 v9 M122 269 v10 M135 271 v9" stroke="' + INK + '" stroke-width="3" stroke-linecap="round"/></g>' +
      '<g class="adm-dog__paw adm-dog__paw--r"><ellipse cx="198" cy="292" rx="30" ry="23" fill="url(#admDogFur)" stroke="' + INK + '" stroke-width="4"/><path d="M185 271 v9 M198 269 v10 M211 271 v9" stroke="' + INK + '" stroke-width="3" stroke-linecap="round"/></g>' +
      '</svg>';
  }
  function bubblesHTML(n) {
    var s = '<div class="adm-bubbles" aria-hidden="true">';
    for (var i = 0; i < n; i++) {
      var size = 14 + ((i * 37) % 58), left = (i * 53) % 100, dur = 9 + ((i * 7) % 9), delay = -((i * 3.1) % 14);
      s += '<i style="--s:' + size + 'px;--x:' + left + '%;--d:' + dur + 's;--dl:' + delay + 's"></i>';
    }
    return s + '</div>';
  }

  var loginOverlay = null;
  /* showLogin({overlay}) → Promise<{password}> после успешного входа */
  function showLogin(opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      var root = h('div', { class: 'adm-login' + (opts.overlay ? ' adm-login--overlay' : ''), role: opts.overlay ? 'dialog' : null, 'aria-modal': opts.overlay ? 'true' : null, 'aria-labelledby': 'adm-login-title' });
      var scene = h('div', { class: 'adm-login__scene' });
      scene.innerHTML = bubblesHTML(16) + '<div class="adm-login__dog">' + dogSVG() + '</div>' +
        '<p class="adm-login__word" aria-hidden="true">' + esc(A.get('brand.name') || (window.LILU_DEFAULT && LILU_DEFAULT.brand && LILU_DEFAULT.brand.name) || 'ЛиЛу') + '</p>';
      var form = h('form', { class: 'adm-login__form', novalidate: '' });
      var passId = 'adm-login-pass';
      form.innerHTML =
        '<p class="adm-login__brand">ЛиЛу <span>админ-панель</span></p>' +
        '<h1 class="adm-login__title" id="adm-login-title">' + (opts.overlay ? 'Войдите снова' : 'Вход в админ-панель') + '</h1>' +
        '<p class="adm-login__lead">' + (opts.overlay ? 'Сессия закончилась. Ваши несохранённые изменения на месте, после входа нажмите «Сохранить изменения».' : 'Здесь вы меняете тексты, цены, фото и видео на сайте салона.') + '</p>' +
        (A.mode === 'demo' ? '<div class="adm-demo adm-demo--login" role="note"><span class="adm-demo__icon">' + icon('info') + '</span><span class="adm-demo__text"><strong>Демо-режим:</strong> данные хранятся только в этом браузере. Пароль: <b>demo</b></span></div>' : '') +
        '<div class="adm-field adm-login__field"><div class="adm-field__head"><label class="adm-field__label" for="' + passId + '">Пароль</label></div>' +
          '<div class="adm-pass"><input class="input" id="' + passId + '" name="password" type="password" autocomplete="current-password" required aria-describedby="adm-login-err adm-login-caps">' +
          '<button type="button" class="adm-pass__toggle" aria-pressed="false" aria-label="Показать пароль" title="Показать пароль">' + icon('eye') + '</button></div>' +
          '<p class="adm-field__hint adm-login__caps" id="adm-login-caps" hidden>Включён Caps Lock</p>' +
          '<p class="adm-field__error" id="adm-login-err" role="alert" hidden></p></div>' +
        '<button class="btn btn--lg btn--block adm-login__submit" type="submit"><span>Войти</span></button>' +
        (opts.overlay ? '' : '<a class="adm-login__back" href="' + esc(L.config.assetBase + 'index.html') + '">' + icon('arrow-left') + '<span>Вернуться на сайт</span></a>');
      root.appendChild(scene);
      root.appendChild(h('div', { class: 'adm-login__panel' }, form));
      if (opts.overlay) { document.body.appendChild(root); loginOverlay = root; document.documentElement.classList.add('no-scroll'); }
      else { var app = $('#adm-app'); app.innerHTML = ''; app.appendChild(root); }

      var input = $('#' + passId, form), toggle = $('.adm-pass__toggle', form), err = $('#adm-login-err', form), caps = $('#adm-login-caps', form);
      var submit = $('.adm-login__submit', form), dogBox = $('.adm-login__dog', scene), pupils = $('.adm-dog__pupils', scene);
      var shown = false, touched = false;
      /* Глаза закрываются, когда человек начал вводить пароль (а не от автофокуса) */
      function mood() {
        var inField = document.activeElement === input || document.activeElement === toggle;
        var hide = inField && (touched || input.value.length > 0);
        root.classList.toggle('is-hiding', hide);
        root.classList.toggle('is-peeking', hide && shown);
      }
      input.addEventListener('pointerdown', function () { touched = true; setTimeout(mood, 0); });
      input.addEventListener('keydown', function (e) { if (e.key !== 'Tab' && e.key !== 'Shift') { touched = true; mood(); } });
      input.addEventListener('focus', mood);
      input.addEventListener('blur', function () { setTimeout(mood, 30); });
      toggle.addEventListener('blur', function () { setTimeout(mood, 30); });
      toggle.addEventListener('click', function () {
        shown = !shown;
        input.type = shown ? 'text' : 'password';
        toggle.setAttribute('aria-pressed', String(shown));
        toggle.setAttribute('aria-label', shown ? 'Скрыть пароль' : 'Показать пароль');
        toggle.title = shown ? 'Скрыть пароль' : 'Показать пароль';
        toggle.innerHTML = icon(shown ? 'eye-off' : 'eye');
        touched = true;
        input.focus();
        mood();
      });
      function capsCheck(e) { if (e.getModifierState) caps.hidden = !e.getModifierState('CapsLock'); }
      input.addEventListener('keydown', capsCheck);
      input.addEventListener('keyup', capsCheck);
      input.addEventListener('input', function () { if (!err.hidden) { err.hidden = true; root.classList.remove('is-sad'); input.classList.remove('is-invalid'); } });
      /* Взгляд следует за курсором */
      function look(e) {
        if (!L.motion.ok || root.classList.contains('is-hiding')) return;
        var r = dogBox.getBoundingClientRect();
        var cx = r.left + r.width / 2, cy = r.top + r.height * 0.42;
        var dx = e.clientX - cx, dy = e.clientY - cy, d = Math.sqrt(dx * dx + dy * dy) || 1;
        var k = Math.min(1, d / 300);
        pupils.style.transform = 'translate(' + (dx / d * 4 * k).toFixed(2) + 'px,' + (dy / d * 3.5 * k).toFixed(2) + 'px)';
      }
      root.addEventListener('pointermove', look);
      var blinkT = setInterval(function () {
        if (!L.motion.ok || root.classList.contains('is-hiding')) return;
        root.classList.add('is-blinking'); setTimeout(function () { root.classList.remove('is-blinking'); }, 160);
      }, 3800);

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var pass = input.value;
        if (!pass) { showErr('Введите пароль.'); input.focus(); return; }
        submit.disabled = true; submit.classList.add('is-loading');
        submit.querySelector('span').textContent = 'Проверяю…';
        A.api('POST', 'auth.php?action=login', { password: pass }, { noAuth: true }).then(function (j) {
          A.csrf = (j && j.csrf) || A.csrf;
          A.user = { authed: true, mustChangePassword: !!(j && j.mustChangePassword) };
          root.classList.remove('is-hiding', 'is-peeking', 'is-sad');
          root.classList.add('is-happy');
          submit.querySelector('span').textContent = 'Добро пожаловать!';
          var rr = dogBox.getBoundingClientRect();
          if (!A.user.mustChangePassword) A.ui.confetti(rr.left + rr.width / 2, rr.top + rr.height * 0.4);
          A.emit('auth', { authed: true });
          setTimeout(function () {
            clearInterval(blinkT);
            if (opts.overlay) {
              root.classList.add('is-leaving');
              setTimeout(function () { root.remove(); loginOverlay = null; document.documentElement.classList.remove('no-scroll'); }, L.motion.ok ? 420 : 0);
            }
            resolve({ password: pass });
          }, L.motion.ok ? 900 : 50);
        }, function (er) {
          submit.disabled = false; submit.classList.remove('is-loading');
          submit.querySelector('span').textContent = 'Войти';
          var msg = er && er.status === 401 ? 'Неверный пароль. Проверьте раскладку клавиатуры и Caps Lock.' : (er && er.message) || 'Не удалось войти.';
          showErr(msg);
          root.classList.remove('is-hiding');
          root.classList.add('is-sad');
          form.classList.remove('is-shake'); void form.offsetWidth; form.classList.add('is-shake');
          setTimeout(function () { input.focus(); input.select(); }, 600);
        });
      });
      function showErr(m) { err.textContent = m; err.hidden = false; input.classList.add('is-invalid'); input.setAttribute('aria-invalid', 'true'); }
      var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      if (!coarse) setTimeout(function () { try { input.focus({ preventScroll: true }); } catch (e) {} }, opts.overlay ? 60 : 400);
    });
  }
  function sessionExpired() {
    if (loginOverlay || !els.shell) return;
    A.user.authed = false;
    A.emit('auth', { authed: false });
    autosaveDraft();
    showLogin({ overlay: true }).then(function () {
      A.ui.toast('Вы снова вошли. Повторите последнее действие.', 'success');
      refreshBadges();
    });
  }

  /* Обязательная смена пароля (пароль по умолчанию) */
  function forcePassword(known) {
    return new Promise(function (resolve) {
      var wrap = h('div', { class: 'adm-force', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'adm-force-title' });
      var form = h('form', { class: 'adm-force__panel', novalidate: '' });
      form.innerHTML =
        '<div class="adm-force__icon">' + icon('key-round', { size: 'lg' }) + '</div>' +
        '<h2 class="adm-force__title" id="adm-force-title">Придумайте свой пароль</h2>' +
        '<p class="adm-force__lead">Сейчас стоит пароль по умолчанию — его знают все, у кого есть инструкция. Замените его, это займёт минуту.</p>' +
        (known ? '' : '<div class="adm-field"><div class="adm-field__head"><label class="adm-field__label" for="adm-fp-cur">Текущий пароль</label></div><input class="input" id="adm-fp-cur" type="password" autocomplete="current-password"></div>') +
        '<div class="adm-field"><div class="adm-field__head"><label class="adm-field__label" for="adm-fp-new">Новый пароль</label></div><input class="input" id="adm-fp-new" type="password" autocomplete="new-password" minlength="8">' +
        '<div class="adm-strength" aria-hidden="true"><i></i></div><p class="adm-field__hint" id="adm-fp-hint">Не короче 8 символов. Удобно взять 3–4 слова: «рыжий шпиц любит пену».</p></div>' +
        '<div class="adm-field"><div class="adm-field__head"><label class="adm-field__label" for="adm-fp-rep">Повторите пароль</label></div><input class="input" id="adm-fp-rep" type="password" autocomplete="new-password"></div>' +
        '<p class="adm-field__error" role="alert" hidden></p>' +
        '<button class="btn btn--lg btn--block" type="submit"><span>Сохранить пароль</span></button>';
      wrap.appendChild(form);
      document.body.appendChild(wrap);
      document.documentElement.classList.add('no-scroll');
      requestAnimationFrame(function () { wrap.classList.add('is-open'); });
      var nw = $('#adm-fp-new', form), rep = $('#adm-fp-rep', form), cur = $('#adm-fp-cur', form), err = $('.adm-field__error', form), bar = $('.adm-strength i', form);
      setTimeout(function () { (cur || nw).focus(); }, 80);
      nw.addEventListener('input', function () {
        var v = nw.value, s = 0;
        if (v.length >= 8) s++; if (v.length >= 12) s++; if (/\d/.test(v) && /\D/.test(v)) s++; if (/\s/.test(v) || v.length >= 16) s++;
        bar.style.width = (s * 25) + '%'; bar.setAttribute('data-s', String(s));
      });
      wrap.addEventListener('keydown', function (e) {
        if (e.key !== 'Tab') return;
        var f = $$('input, button', form), first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      });
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var current = known || (cur && cur.value) || '';
        function bad(m) { err.textContent = m; err.hidden = false; }
        if (!current) return bad('Введите текущий пароль.');
        if (nw.value.length < 8) return bad('Новый пароль должен быть не короче 8 символов.');
        if (nw.value !== rep.value) return bad('Пароли не совпадают.');
        if (nw.value === current) return bad('Новый пароль должен отличаться от старого.');
        var btn = $('button[type="submit"]', form);
        btn.disabled = true;
        A.api('POST', 'auth.php?action=password', { current: current, next: nw.value }).then(function () {
          A.user.mustChangePassword = false;
          wrap.classList.remove('is-open');
          setTimeout(function () { wrap.remove(); document.documentElement.classList.remove('no-scroll'); }, 300);
          A.ui.toast('Пароль изменён. Запишите его в надёжном месте.', 'success');
          resolve(true);
        }, function (er) { btn.disabled = false; bad(er.message || 'Не удалось сменить пароль.'); });
      });
    });
  }

  /* Восстановление черновика после сбоя/закрытия вкладки */
  function checkLocalDraft() {
    var raw = ls(DRAFT_KEY);
    if (!raw) return Promise.resolve(false);
    var d = null;
    try { d = JSON.parse(raw); } catch (e) { ls(DRAFT_KEY, null); return Promise.resolve(false); }
    if (!d || !L.isObj(d.content) || d.mode !== A.mode) { ls(DRAFT_KEY, null); return Promise.resolve(false); }
    var merged = L.merge(L.clone(window.LILU_DEFAULT || {}), d.content);
    if (JSON.stringify(merged) === savedJSON) { ls(DRAFT_KEY, null); return Promise.resolve(false); }
    var when = '';
    try { when = new Date(d.at).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }); } catch (e) {}
    return A.ui.confirm({ title: 'Вернуть несохранённые изменения?', text: 'В этом браузере остались правки' + (when ? ' от ' + when : '') + ', которые не успели сохранить.', ok: 'Вернуть правки', cancel: 'Удалить их', okIcon: 'undo-2' })
      .then(function (yes) {
        if (!yes) { ls(DRAFT_KEY, null); return false; }
        A.content = merged;
        touched();
        A.emit('change', { path: '', value: A.content, reload: true });
        A.refresh();
        A.ui.toast('Правки возвращены. Не забудьте сохранить.', 'info', { icon: 'undo-2' });
        return true;
      });
  }

  function onBeforeUnload(e) {
    if (A.isDirty()) { autosaveDraft(); e.preventDefault(); e.returnValue = ''; return ''; }
  }

  function fatal(err, retry) {
    console.error('[Админка]', err);
    var app = $('#adm-app');
    app.innerHTML = '';
    var box = h('div', { class: 'adm-fatal' });
    box.appendChild(A.ui.empty({
      icon: 'wifi-off', title: 'Не удалось загрузить данные сайта',
      text: (err && err.message ? err.message + ' ' : '') + 'Проверьте интернет и попробуйте ещё раз.',
      action: { text: 'Попробовать снова', icon: 'refresh-cw', onClick: retry || function () { location.reload(); } }
    }));
    app.appendChild(box);
  }

  /* ==================================================================
     Запуск
     ================================================================== */
  function detectMode() {
    if (L.config.staticDemo || !/^https?:$/.test(location.protocol)) return Promise.resolve({ mode: 'demo' });
    return L.api.get('auth.php?action=status', { timeout: 6000 }).then(function (j) {
      if (j && typeof j.authed === 'boolean') return { mode: 'server', status: j };
      return { mode: 'demo' };
    }, function (err) {
      if (err && err.status && err.data && err.data.ok === false && err.status !== 404) return { mode: 'server', status: { authed: false }, error: err };
      return { mode: 'demo' };
    });
  }
  function demoStatus() { return window.AdminDemoAPI.request('GET', 'auth.php?action=status').then(function (j) { return { mode: 'demo', status: j }; }); }

  A.start = function () {
    if (started) return;
    started = true;
    var loginInfo = null;
    detectMode().then(function (st) {
      A.mode = st.mode;
      document.documentElement.setAttribute('data-admin-mode', A.mode);
      document.body.classList.toggle('adm--demo', A.mode === 'demo');
      return A.mode === 'demo' ? demoStatus() : st;
    }).then(function (st) {
      var s = (st && st.status) || {};
      if (s.authed) {
        A.csrf = s.csrf || '';
        A.user = { authed: true, mustChangePassword: !!s.mustChangePassword };
        return null;
      }
      return showLogin();
    }).then(function (info) {
      loginInfo = info;
      return fetchContent();
    }).then(function () {
      buildShell();
      buildNav();
      renderRoute({ instant: true });
      window.addEventListener('hashchange', function () { renderRoute(); });
      window.addEventListener('beforeunload', onBeforeUnload);
      window.addEventListener('resize', L.debounce(function () { setActiveNav(currentId); }, 120));
      document.addEventListener('keydown', function (e) {
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 's' || e.key === 'S' || e.key === 'ы' || e.key === 'Ы')) { e.preventDefault(); if (A.isDirty()) A.save(); else A.ui.toast('Все изменения уже сохранены', 'info', { icon: 'check' }); }
      });
      ['bookings:changed', 'reviews:changed', 'saved', 'media:changed'].forEach(function (ev) { A.on(ev, refreshBadges); });
      setInterval(function () { if (!document.hidden && A.user.authed) refreshBadges(); }, 60000);
      if (ls(PREVIEW_KEY) && mqDock.matches) A.preview.open();
      return checkLocalDraft();
    }).then(function () {
      if (A.user.mustChangePassword) return forcePassword(loginInfo && loginInfo.password);
    }).then(function () {
      refreshBadges();
      A.emit('ready', { mode: A.mode });
    }).catch(function (err) { fatal(err); });
  };
})();
