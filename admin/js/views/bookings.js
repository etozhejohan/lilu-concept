/* =====================================================================
   ЛиЛу — админка: «Заявки»
   Входящие заявки с сайта: статусы, поиск, звонок и копирование
   телефона, заметки мастера, экспорт в таблицу, автообновление.
   API: GET bookings.php → {items}; POST bookings.php {action:'update'|'delete', id, status?, note?}
   ===================================================================== */
(function () {
  'use strict';
  var A = window.Admin, L = window.Lilu;
  if (!A || !L || typeof A.view !== 'function') { if (window.console) console.warn('[ЛиЛу] views/bookings.js: нет window.Admin'); return; }
  var h = L.h;

  var STATUS = {
    'new':       { label: 'Новая', tab: 'Новые', icon: 'bell-ring' },
    'confirmed': { label: 'Подтверждена', tab: 'Подтверждённые', icon: 'calendar-check' },
    'done':      { label: 'Выполнена', tab: 'Выполненные', icon: 'badge-check' },
    'cancelled': { label: 'Отменена', tab: 'Отменённые', icon: 'circle-x' }
  };
  var TABS = ['new', 'confirmed', 'done', 'cancelled', 'all'];
  var MOVES = {
    'new':       [{ to: 'confirmed', text: 'Подтвердить', icon: 'calendar-check', primary: true }, { to: 'cancelled', text: 'Отменить', icon: 'x' }],
    'confirmed': [{ to: 'done', text: 'Выполнено', icon: 'check', primary: true }, { to: 'cancelled', text: 'Отменить', icon: 'x' }],
    'done':      [{ to: 'confirmed', text: 'Вернуть в работу', icon: 'undo-2' }],
    'cancelled': [{ to: 'new', text: 'Вернуть в новые', icon: 'undo-2' }]
  };
  var DONE_TOAST = { confirmed: 'Заявка подтверждена', done: 'Отмечено: питомец ушёл красивым', cancelled: 'Заявка отменена', 'new': 'Заявка снова в новых' };

  /* ---------- помощники ---------- */
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  function plural(n, f) { return L.fmt.plural(n, f); }
  function toast(msg, type) { if (A.ui && A.ui.toast) A.ui.toast(msg, type || 'info'); else L.ui.toast(msg, { type: type || 'info' }); }
  function ask(o) { return (A.ui && A.ui.confirm) ? A.ui.confirm(o) : Promise.resolve(window.confirm((o.title || '') + '\n\n' + (o.text || ''))); }
  function norm(s) { return String(s == null ? '' : s).toLowerCase().replace(/ё/g, 'е'); }
  function statusOf(b) { return STATUS[b && b.status] ? b.status : 'new'; }
  function btn(label, icon, cls, onClick, attrs) {
    var b = h('button', Object.assign({ type: 'button', class: 'btn ' + (cls || 'btn--ghost btn--sm') }, attrs || {}));
    b.innerHTML = (icon ? L.icon(icon) : '') + '<span>' + L.esc(label) + '</span>';
    if (onClick) b.addEventListener('click', onClick);
    return b;
  }
  function page(root, o) {
    if (A.ui && A.ui.page) { var pg = A.ui.page(o); root.appendChild(pg.el); return pg; }
    var body = h('div', { class: 'vb-page__body' });
    var el = h('div', { class: 'vb-page' },
      h('header', { class: 'vb-page__head' },
        h('div', null, h('h1', { class: 'vb-page__title', text: o.title }), o.lead ? h('p', { class: 'vb-page__lead', text: o.lead }) : null),
        h('div', { class: 'vb-page__actions' }, o.actions || [])),
      body);
    root.appendChild(el);
    return { el: el, body: body };
  }
  function emptyState(o) {
    if (A.ui && A.ui.empty) {
      var el = A.ui.empty(o);
      if (o.extra && o.extra.length) {
        var more = h('div', { class: 'vb-empty__actions vb-empty__actions--extra' });
        o.extra.forEach(function (x) { more.appendChild(btn(x.text, x.icon || 'plus', 'btn--ghost btn--sm', x.onClick)); });
        el.appendChild(more);
      }
      return el;
    }
    var acts = h('div', { class: 'vb-empty__actions' });
    if (o.action) acts.appendChild(btn(o.action.text, o.action.icon || 'copy', 'btn--primary btn--sm', o.action.onClick));
    (o.extra || []).forEach(function (x) { acts.appendChild(btn(x.text, x.icon || 'plus', 'btn--ghost btn--sm', x.onClick)); });
    return h('div', { class: 'vb-empty' }, h('div', { class: 'vb-empty__icon', html: L.icon(o.icon || 'inbox', { size: 'lg' }) }), h('h3', { class: 'vb-empty__title', text: o.title }), o.text ? h('p', { class: 'vb-empty__text', text: o.text }) : null, acts);
  }
  function ago(iso) {
    var t = new Date(iso).getTime();
    if (!isFinite(t)) return '';
    var sec = Math.max(0, (Date.now() - t) / 1000);
    if (sec < 60) return 'только что';
    var m = Math.floor(sec / 60);
    if (m < 60) return m + ' ' + plural(m, ['минуту', 'минуты', 'минут']) + ' назад';
    var p = L.time.parts(new Date(t)), now = L.time.parts(), hm = pad(p.hh) + ':' + pad(p.mm);
    if (p.iso === now.iso) { var hr = Math.floor(m / 60); return hr + ' ' + plural(hr, ['час', 'часа', 'часов']) + ' назад'; }
    if (p.iso === L.time.addDays(now.iso, -1).iso) return 'вчера в ' + hm;
    return L.fmt.date(iso, { day: 'numeric', month: 'long', year: p.y === now.y ? undefined : 'numeric' }) + ' в ' + hm;
  }
  function fullDate(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return '';
    try { return d.toLocaleString('ru-RU', { timeZone: L.config.tzName, day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return d.toLocaleString('ru-RU'); }
  }
  function wantedWhen(b) {
    if (!b.date && !b.time) return '';
    var s = b.date ? L.fmt.date(b.date, { weekday: 'long', day: 'numeric', month: 'long', year: undefined }) : '';
    return (s + (b.time ? (s ? ', ' : '') + b.time : '')).replace(/^./, function (c) { return c.toUpperCase(); });
  }
  function petLine(b) { return [b.pet, b.breed].filter(Boolean).join(', ').replace(/,\s*(.)/, function (m, c) { return ', ' + c.toLowerCase(); }); }
  function petIcon(b) { var p = norm(b.pet); return p.indexOf('кош') === 0 || p.indexOf('кот') === 0 ? 'cat' : (p.indexOf('соб') === 0 ? 'dog' : 'paw-print'); }
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = h('textarea', { style: { position: 'fixed', left: '-9999px', top: '0' } }); ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy') ? resolve() : reject(new Error('copy')); } catch (e) { reject(e); } finally { ta.remove(); }
    });
  }
  function siteUrl() {
    var u = A.get('seo.siteUrl', '');
    if (u) return u;
    if (/^https?:$/.test(location.protocol)) return location.href.replace(/admin\/.*$/, '').replace(/#.*$/, '');
    return '';
  }
  function fetchItems() {
    return A.api('GET', 'bookings.php').then(function (j) {
      var items = (j && (j.items || j.bookings)) || [];
      return items.slice().sort(function (a, b) { return String(b.createdAt || '').localeCompare(String(a.createdAt || '')); });
    });
  }
  function download(name, text, type) {
    var blob = new Blob([text], { type: type || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = h('a', { href: url, download: name, style: { display: 'none' } });
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
  }
  function toCsv(items) {
    var cols = [
      ['Заявка пришла', function (b) { return fullDate(b.createdAt); }], ['Статус', function (b) { return STATUS[statusOf(b)].label; }],
      ['Имя', 'name'], ['Телефон', 'phone'], ['Питомец', 'pet'], ['Порода', 'breed'], ['Услуга', 'serviceName'],
      ['Желаемая дата', function (b) { return b.date ? L.fmt.date(b.date) : ''; }], ['Время', 'time'], ['Комментарий', 'comment'],
      ['Согласие на напоминания', function (b) { return b.consentAds ? 'да' : 'нет'; }], ['Заметка', 'note']
    ];
    var q = function (v) { v = v == null ? '' : String(v); return /[";\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var lines = [cols.map(function (c) { return q(c[0]); }).join(';')];
    items.forEach(function (b) { lines.push(cols.map(function (c) { return q(typeof c[1] === 'function' ? c[1](b) : b[c[1]]); }).join(';')); });
    return '﻿' + lines.join('\r\n');
  }
  function animateOut(el, done) {
    if (!L.motion.ok || !el.animate) { done(); return; }
    var hgt = el.offsetHeight;
    el.style.overflow = 'hidden';
    var anim = el.animate([
      { height: hgt + 'px', opacity: 1, transform: 'none' },
      { height: hgt + 'px', opacity: 0, transform: 'translateX(48px) rotate(1.5deg)', offset: .55 },
      { height: '0px', opacity: 0, transform: 'translateX(48px) rotate(1.5deg)', marginTop: '0px', marginBottom: '0px', paddingTop: '0px', paddingBottom: '0px' }
    ], { duration: 520, easing: 'cubic-bezier(.65,0,.35,1)' });
    anim.onfinish = done;
  }

  /* ---------- экран ---------- */
  A.view('bookings', {
    title: 'Заявки',
    icon: 'inbox',
    group: 'main',
    order: 2,
    anchor: '#zapis',
    badge: function () {
      return fetchItems().then(function (items) { return items.filter(function (b) { return statusOf(b) === 'new'; }).length; }).catch(function () { return 0; });
    },
    render: function (root) {
      var state = { tab: 'new', q: '', items: [], loaded: false, known: null, busy: false };
      var timers = [];

      var refreshBtn = btn('Обновить', 'refresh-cw', 'btn--ghost btn--sm', function () { load(true); });
      var csvBtn = btn('Скачать таблицу', 'file-down', 'btn--ghost btn--sm', exportCsv);
      var pg = page(root, {
        title: 'Заявки',
        lead: 'Заявки с сайта. Позвоните клиенту, подтвердите время и отметьте, что визит состоялся.',
        actions: [refreshBtn, csvBtn]
      });
      var wrap = h('div', { class: 'vb-bk-wrap' });
      pg.body.appendChild(wrap);

      var tabs = h('div', { class: 'vb-tabs', role: 'tablist', 'aria-label': 'Статус заявок' });
      var tabBtns = {};
      TABS.forEach(function (t) {
        var b = h('button', { type: 'button', class: 'vb-tab', role: 'tab', id: 'vb-bk-tab-' + t, 'aria-controls': 'vb-bk-panel', 'aria-selected': String(t === state.tab), tabindex: t === state.tab ? '0' : '-1' },
          h('span', { class: 'vb-tab__label', text: t === 'all' ? 'Все' : STATUS[t].tab }), h('span', { class: 'vb-tab__count num', text: '0' }));
        b.addEventListener('click', function () { selectTab(t, true); });
        tabBtns[t] = b;
        tabs.appendChild(b);
      });
      tabs.addEventListener('keydown', function (e) {
        var i = TABS.indexOf(state.tab);
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); selectTab(TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length], true); }
        if (e.key === 'Home') { e.preventDefault(); selectTab(TABS[0], true); }
        if (e.key === 'End') { e.preventDefault(); selectTab(TABS[TABS.length - 1], true); }
      });
      var search = h('input', { class: 'input vb-search__input', type: 'search', placeholder: 'Имя, телефон, порода или услуга', 'aria-label': 'Поиск по заявкам', autocomplete: 'off' });
      search.addEventListener('input', L.debounce(function () { state.q = norm(search.value.trim()); renderList(); }, 140));
      wrap.appendChild(h('div', { class: 'vb-toolbar vb-toolbar--bk' }, tabs, h('label', { class: 'vb-search' }, h('span', { class: 'vb-search__icon', html: L.icon('search') }), search)));

      var panel = h('div', { class: 'vb-bk-list', id: 'vb-bk-panel', role: 'tabpanel', 'aria-labelledby': 'vb-bk-tab-' + state.tab, 'aria-live': 'polite', 'aria-busy': 'true' });
      wrap.appendChild(panel);

      function selectTab(t, focus) {
        state.tab = t;
        TABS.forEach(function (x) { tabBtns[x].setAttribute('aria-selected', String(x === t)); tabBtns[x].tabIndex = x === t ? 0 : -1; });
        panel.setAttribute('aria-labelledby', 'vb-bk-tab-' + t);
        if (focus) tabBtns[t].focus();
        renderList();
      }
      function counts() {
        var c = { all: state.items.length };
        Object.keys(STATUS).forEach(function (k) { c[k] = 0; });
        state.items.forEach(function (b) { c[statusOf(b)]++; });
        TABS.forEach(function (t) {
          var el = tabBtns[t].querySelector('.vb-tab__count'), v = String(c[t] || 0);
          if (el.textContent !== v) { el.textContent = v; el.classList.remove('is-bump'); void el.offsetWidth; el.classList.add('is-bump'); }
          tabBtns[t].classList.toggle('has-items', !!c[t]);
        });
        return c;
      }
      function matches(b) {
        if (state.tab !== 'all' && statusOf(b) !== state.tab) return false;
        if (!state.q) return true;
        var digits = state.q.replace(/\D/g, '');
        var hay = norm([b.name, b.pet, b.breed, b.serviceName, b.comment, b.note].join(' '));
        if (hay.indexOf(state.q) !== -1) return true;
        return digits.length >= 3 && String(b.phone || '').replace(/\D/g, '').indexOf(digits) !== -1;
      }

      function skeleton() {
        panel.innerHTML = '';
        for (var i = 0; i < 3; i++) panel.appendChild(h('div', { class: 'vb-skel vb-skel--card', 'aria-hidden': 'true' }, h('span', { class: 'vb-skel__line w40' }), h('span', { class: 'vb-skel__line w70' }), h('span', { class: 'vb-skel__line w55' })));
      }

      function card(b, fresh) {
        var st = statusOf(b);
        var art = h('article', { class: 'vb-bk is-' + st + (fresh ? ' is-fresh' : ''), 'data-id': b.id, 'aria-label': 'Заявка: ' + (b.name || 'без имени') });
        var timeEl = h('time', { class: 'vb-bk__time', datetime: b.createdAt || '', title: fullDate(b.createdAt), 'data-ago': b.createdAt || '', text: ago(b.createdAt) });
        art.appendChild(h('header', { class: 'vb-bk__head' },
          h('h3', { class: 'vb-bk__name', text: b.name || 'Без имени' }),
          h('span', { class: 'vb-status vb-status--' + st, html: L.icon(STATUS[st].icon, { size: 'sm' }) + '<span>' + STATUS[st].label + '</span>' }),
          timeEl));

        var tel = L.links.tel(b.phone || '');
        var contact = h('div', { class: 'vb-bk__contact' },
          h('a', { class: 'vb-bk__phone num', href: tel, text: b.phone || 'Телефон не указан' }),
          h('div', { class: 'vb-bk__contact-actions' },
            h('a', { class: 'btn btn--primary btn--sm', href: tel, html: L.icon('phone') + '<span>Позвонить</span>' }),
            btn('Скопировать', 'copy', 'btn--ghost btn--sm', function () {
              copyText(b.phone || '').then(function () { toast('Телефон скопирован', 'success'); }, function () { toast('Не удалось скопировать. Выделите номер и скопируйте вручную.', 'error'); });
            })));
        art.appendChild(contact);

        var dl = h('dl', { class: 'vb-bk__facts' });
        function fact(icon, term, val, cls) {
          dl.appendChild(h('div', { class: 'vb-bk__fact' + (cls ? ' ' + cls : '') },
            h('dt', { html: L.icon(icon, { size: 'sm' }) + '<span>' + L.esc(term) + '</span>' }),
            h('dd', { text: val })));
        }
        fact(petIcon(b), 'Питомец', petLine(b) || 'Не указан');
        fact('scissors', 'Услуга', b.serviceName || 'Не выбрана, подскажите при звонке');
        var when = wantedWhen(b);
        fact('calendar-clock', 'Когда', when || 'Дата не выбрана, договоритесь при звонке', when ? 'is-when' : '');
        art.appendChild(dl);
        if (b.comment) art.appendChild(h('blockquote', { class: 'vb-bk__comment', text: b.comment }));

        var badges = h('div', { class: 'vb-bk__badges' });
        if (b.consentAds) badges.appendChild(h('span', { class: 'badge badge--mint', html: L.icon('bell', { size: 'sm' }) + 'Согласие на напоминания' }));
        if (b.demo) badges.appendChild(h('span', { class: 'badge badge--sample', text: 'Демо' }));
        if (badges.childNodes.length) art.appendChild(badges);

        /* заметка мастера */
        var noteId = 'vb-note-' + b.id;
        var note = h('textarea', { class: 'input vb-bk__note', id: noteId, rows: '2', maxlength: '1000', placeholder: 'Например: перезвонить после 18:00' });
        note.value = b.note || '';
        var noteState = h('span', { class: 'vb-bk__note-state', 'aria-live': 'polite' });
        var lastNote = note.value;
        function saveNote() {
          if (note.value === lastNote) return;
          var val = note.value; noteState.textContent = 'Сохраняем…';
          A.api('POST', 'bookings.php', { action: 'update', id: b.id, note: val }).then(function () {
            lastNote = val; b.note = val; noteState.textContent = 'Заметка сохранена';
            setTimeout(function () { if (noteState.textContent === 'Заметка сохранена') noteState.textContent = ''; }, 2200);
          }, function (e) { noteState.textContent = ''; toast(e && e.message ? e.message : 'Не удалось сохранить заметку', 'error'); });
        }
        note.addEventListener('input', L.debounce(saveNote, 900));
        note.addEventListener('blur', saveNote);
        var noteWrap = h('div', { class: 'vb-bk__note-wrap field' }, h('label', { class: 'field__label', for: noteId, text: 'Заметка для себя' }), note, noteState);
        if (!note.value) {
          noteWrap.hidden = true;
          var addNote = btn('Добавить заметку', 'pencil', 'btn--ghost btn--sm vb-bk__add-note', function () {
            addNote.remove(); noteWrap.hidden = false; note.focus();
          });
          art.appendChild(addNote);
        }
        art.appendChild(noteWrap);

        /* действия */
        var acts = h('div', { class: 'vb-bk__actions' });
        (MOVES[st] || []).forEach(function (m) {
          acts.appendChild(btn(m.text, m.icon, m.primary ? 'btn--ink btn--sm' : 'btn--ghost btn--sm', function (e) { setStatus(b, m.to, art, e.currentTarget); }));
        });
        acts.appendChild(h('span', { class: 'vb-bk__spacer' }));
        var del = h('button', { type: 'button', class: 'vb-ibtn vb-ibtn--danger', 'aria-label': 'Удалить заявку', title: 'Удалить заявку', html: L.icon('trash-2') });
        del.addEventListener('click', function () { removeBooking(b, art); });
        acts.appendChild(del);
        art.appendChild(acts);
        return art;
      }

      function setStatus(b, to, el, button) {
        if (state.busy) return;
        state.busy = true;
        L.$$('button', el).forEach(function (x) { x.disabled = true; });
        A.api('POST', 'bookings.php', { action: 'update', id: b.id, status: to }).then(function (j) {
          var upd = (j && j.item) || {};
          b.status = upd.status || to;
          if (upd.note != null) b.note = upd.note;
          counts();
          A.emit && A.emit('bookings:changed', { id: b.id, status: b.status });
          if (to === 'done' && A.ui && A.ui.confetti && button) { var r = button.getBoundingClientRect(); A.ui.confetti(r.left + r.width / 2, r.top + r.height / 2); }
          toast(DONE_TOAST[to] || 'Статус изменён', 'success');
          if (state.tab !== 'all' && state.tab !== b.status) {
            animateOut(el, function () { el.remove(); if (!panel.querySelector('.vb-bk')) renderList(); });
          } else {
            var fresh = card(b, false);
            fresh.classList.add('is-flip');
            el.replaceWith(fresh);
          }
        }, function (e) {
          L.$$('button', el).forEach(function (x) { x.disabled = false; });
          toast(e && e.message ? e.message : 'Не получилось изменить статус. Проверьте интернет и попробуйте ещё раз.', 'error');
        }).then(function () { state.busy = false; });
      }

      function removeBooking(b, el) {
        ask({ title: 'Удалить заявку?', text: 'Заявка от «' + (b.name || 'без имени') + '» удалится без возможности восстановления. Удаляйте заявки, когда данные клиента больше не нужны.', ok: 'Удалить', cancel: 'Отмена', danger: true }).then(function (yes) {
          if (!yes) return;
          A.api('POST', 'bookings.php', { action: 'delete', id: b.id }).then(function () {
            state.items = state.items.filter(function (x) { return x.id !== b.id; });
            counts();
            A.emit && A.emit('bookings:changed', { id: b.id, deleted: true });
            toast('Заявка удалена', 'info');
            animateOut(el, function () { el.remove(); if (!panel.querySelector('.vb-bk')) renderList(); });
          }, function (e) { toast(e && e.message ? e.message : 'Не получилось удалить заявку', 'error'); });
        });
      }

      function renderList(freshIds) {
        panel.setAttribute('aria-busy', 'false');
        panel.innerHTML = '';
        if (!state.items.length) {
          var extra = [];
          if (A.mode === 'demo') extra.push({ text: 'Создать тестовую заявку', icon: 'plus', onClick: createTest });
          panel.appendChild(emptyState({
            icon: 'inbox',
            title: 'Заявок пока нет',
            text: 'Когда клиент запишется через сайт, заявка появится здесь, а вам придёт уведомление. Поделитесь ссылкой на сайт в Telegram, MAX и в карточке 2ГИС.',
            action: { text: 'Скопировать ссылку на сайт', icon: 'link', onClick: copySite },
            extra: extra
          }));
          return;
        }
        var list = state.items.filter(matches);
        if (!list.length) {
          panel.appendChild(h('div', { class: 'vb-empty vb-empty--small' },
            h('div', { class: 'vb-empty__icon', html: L.icon(state.q ? 'search' : 'check-check', { size: 'lg' }) }),
            h('h3', { class: 'vb-empty__title', text: state.q ? 'Ничего не нашлось' : (state.tab === 'new' ? 'Новых заявок нет' : 'Здесь пока пусто') }),
            h('p', { class: 'vb-empty__text', text: state.q ? 'Поищите по имени, части телефона или породе.' : (state.tab === 'new' ? 'Все заявки разобраны. Новые появятся здесь сами.' : 'Заявки с этим статусом появятся здесь.') })));
          return;
        }
        list.forEach(function (b, i) {
          var el = card(b, freshIds && freshIds.has(b.id));
          if (L.motion.ok && !freshIds) { el.style.animationDelay = Math.min(i, 8) * 45 + 'ms'; el.classList.add('is-enter'); }
          panel.appendChild(el);
        });
      }

      function load(manual) {
        if (!state.loaded) skeleton();
        if (manual) refreshBtn.classList.add('is-spinning');
        return fetchItems().then(function (items) {
          var fresh = null;
          if (state.known) {
            fresh = new Set();
            items.forEach(function (b) { if (!state.known.has(b.id)) fresh.add(b.id); });
            if (fresh.size) {
              var first = items.filter(function (b) { return fresh.has(b.id); })[0];
              toast(fresh.size === 1 ? ('Новая заявка: ' + (first.name || 'без имени')) : ('Новых заявок: ' + fresh.size), 'success');
              if (navigator.vibrate) { try { navigator.vibrate(120); } catch (e) {} }
              A.emit && A.emit('bookings:changed', { fresh: fresh.size });
            } else fresh = null;
          }
          state.known = new Set(items.map(function (b) { return b.id; }));
          var changed = !state.loaded || fresh || JSON.stringify(items) !== JSON.stringify(state.items);
          state.items = items;
          state.loaded = true;
          counts();
          if (changed) renderList(fresh); else tick();
          if (manual && !fresh) toast(changed ? 'Список обновлён' : 'Новых заявок нет', 'info');
        }, function (e) {
          if (!state.loaded) {
            panel.setAttribute('aria-busy', 'false');
            panel.innerHTML = '';
            panel.appendChild(h('div', { class: 'vb-empty vb-empty--error' },
              h('div', { class: 'vb-empty__icon', html: L.icon('wifi-off', { size: 'lg' }) }),
              h('h3', { class: 'vb-empty__title', text: 'Не удалось загрузить заявки' }),
              h('p', { class: 'vb-empty__text', text: (e && e.message ? e.message + '. ' : '') + 'Проверьте подключение к интернету и нажмите «Повторить».' }),
              btn('Повторить', 'refresh-cw', 'btn--primary btn--sm', function () { load(true); })));
          } else if (manual) toast('Не получилось обновить список', 'error');
        }).then(function () { refreshBtn.classList.remove('is-spinning'); });
      }
      function tick() { L.$$('time[data-ago]', panel).forEach(function (t) { t.textContent = ago(t.getAttribute('data-ago')); }); }

      function exportCsv() {
        if (!state.items.length) { toast('Заявок пока нет, выгружать нечего', 'info'); return; }
        var name = 'zayavki-lilu-' + L.time.parts().iso + '.csv';
        if (typeof A.download === 'function') {
          A.download('bookings.php?format=csv', name);
        } else if (A.mode === 'server') {
          var a = h('a', { href: L.config.apiBase + 'bookings.php?format=csv', download: name, style: { display: 'none' } });
          document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 1000);
        } else if (window.AdminDemoAPI && window.AdminDemoAPI.download) {
          window.AdminDemoAPI.download('bookings.php?format=csv', name).catch(function () { download(name, toCsv(state.items), 'text/csv;charset=utf-8'); });
        } else {
          download(name, toCsv(state.items), 'text/csv;charset=utf-8');
        }
        toast('Таблица заявок скачивается', 'success');
      }
      function copySite() {
        var u = siteUrl();
        if (!u) { toast('Ссылка появится, когда сайт будет размещён на хостинге', 'info'); return; }
        copyText(u).then(function () { toast('Ссылка на сайт скопирована', 'success'); }, function () { toast(u, 'info'); });
      }
      function createTest() {
        var tomorrow = L.time.addDays(L.time.parts().iso, 1).iso;
        var payload = { name: 'Анна (тестовая заявка)', phone: '+7 (900) 000-00-00', pet: 'Собака', breed: 'Шпиц', serviceId: 'dog-mini', serviceName: 'Комплексный груминг: мини-породы', date: tomorrow, time: '12:00', comment: 'Это тестовая заявка демо-режима. Её можно подтвердить, отметить выполненной или удалить.', consentPd: true, consentAds: true, website: '', startedAt: Date.now() - 15000 };
        if (!state.known) state.known = new Set(state.items.map(function (b) { return b.id; }));
        A.api('POST', 'booking.php', payload).catch(function () { return L.forms.submit('booking', payload); }).then(function () {
          return load(); /* load сам покажет «Новая заявка: …» и подсветит карточку */
        }, function (e) { toast(e && e.message ? e.message : 'Не удалось создать тестовую заявку', 'error'); });
      }

      load();
      timers.push(setInterval(function () { if (!document.hidden) load(); }, 60000));
      timers.push(setInterval(tick, 30000));
      var onVis = function () { if (!document.hidden && state.loaded) load(); };
      document.addEventListener('visibilitychange', onVis);

      return function cleanup() {
        timers.forEach(clearInterval);
        document.removeEventListener('visibilitychange', onVis);
      };
    }
  });
})();
