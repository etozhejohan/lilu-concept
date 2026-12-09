/* =====================================================================
   ЛиЛу — админка: «Услуги и цены»
   Категории и услуги прайса, перетаскивание, перенос между категориями,
   проверка придуманных цен (draft), поиск, массовое изменение цен.
   Данные: Admin.content.services (см. assets/js/content-default.js).
   ===================================================================== */
(function () {
  'use strict';
  var A = window.Admin, L = window.Lilu;
  if (!A || !L || typeof A.view !== 'function') { if (window.console) console.warn('[ЛиЛу] views/services.js: нет window.Admin'); return; }
  var h = L.h;

  var PET = [{ value: 'dog', label: 'Собаки' }, { value: 'cat', label: 'Кошки' }, { value: 'any', label: 'Все питомцы' }];
  var KIND = [{ value: 'main', label: 'Основная услуга' }, { value: 'addon', label: 'Дополнительная' }];
  var PET_SHORT = { dog: 'Собаки', cat: 'Кошки', any: '' };
  var CAT_ICONS = ['dog', 'cat', 'sparkles', 'scissors', 'comb', 'bath', 'hairdryer', 'bubbles', 'tooth', 'bow', 'paw-print', 'droplets', 'heart', 'gift', 'bone', 'star'];
  var BASE = 'services.categories';

  /* ---------- мелкие помощники ---------- */
  function norm(s) { return String(s == null ? '' : s).toLowerCase().replace(/ё/g, 'е'); }
  function toast(msg, type) { if (A.ui && A.ui.toast) A.ui.toast(msg, type || 'info'); else L.ui.toast(msg, { type: type || 'info' }); }
  function ask(o) { return (A.ui && A.ui.confirm) ? A.ui.confirm(o) : Promise.resolve(window.confirm((o.title || '') + '\n\n' + (o.text || ''))); }
  function btn(label, icon, cls, onClick, attrs) {
    var b = h('button', Object.assign({ type: 'button', class: 'btn ' + (cls || 'btn--ghost btn--sm') }, attrs || {}));
    b.innerHTML = (icon ? L.icon(icon) : '') + '<span>' + L.esc(label) + '</span>';
    if (onClick) b.addEventListener('click', onClick);
    return b;
  }
  function ibtn(icon, label, onClick, cls) {
    var b = h('button', { type: 'button', class: 'vb-ibtn' + (cls ? ' ' + cls : ''), 'aria-label': label, title: label, html: L.icon(icon) });
    if (onClick) b.addEventListener('click', onClick);
    return b;
  }
  function row() { var kids = Array.prototype.slice.call(arguments); return (A.fields && A.fields.row) ? A.fields.row.apply(null, kids) : h('div', { class: 'vb-row' }, kids); }
  function group(opts) { var kids = Array.prototype.slice.call(arguments, 1); return (A.fields && A.fields.group) ? A.fields.group.apply(null, [opts].concat(kids)) : h('section', { class: 'vb-card' }, h('h2', { class: 'vb-card__title', text: opts.title }), kids); }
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
    if (A.ui && A.ui.empty) return A.ui.empty(o);
    var act = o.action ? btn(o.action.text, o.action.icon || 'plus', 'btn--primary btn--sm', o.action.onClick) : null;
    return h('div', { class: 'vb-empty' }, h('div', { class: 'vb-empty__icon', html: L.icon(o.icon || 'sparkles', { size: 'lg' }) }), h('h3', { class: 'vb-empty__title', text: o.title }), o.text ? h('p', { class: 'vb-empty__text', text: o.text }) : null, act);
  }
  function mark(text, q) {
    var esc = L.esc(text || '');
    if (!q) return esc;
    var src = String(text || ''), n = norm(src), i = n.indexOf(q);
    if (i === -1) return esc;
    return L.esc(src.slice(0, i)) + '<mark>' + L.esc(src.slice(i, i + q.length)) + '</mark>' + L.esc(src.slice(i + q.length));
  }
  function cats() { var c = A.get(BASE, []); return Array.isArray(c) ? c : []; }
  function itemPath(ci, ii) { return BASE + '.' + ci + '.items.' + ii; }
  function countLabel(n) { return n + ' ' + L.fmt.plural(n, ['услуга', 'услуги', 'услуг']); }
  function draftCount() { var n = 0; cats().forEach(function (c) { (c.items || []).forEach(function (it) { if (it && it.draft) n++; }); }); return n; }
  function newId(prefix) { return A.uid ? A.uid(prefix) : L.uid(prefix); }
  function round(v, step) { return step ? Math.max(step, Math.round(v / step) * step) : Math.round(v); }

  /* ---------- массовое изменение цен ---------- */
  function openBulk(rerender) {
    var all = cats();
    var st = { dir: 1, pct: 10, step: 50, scope: 'all' };
    var body = h('div', { class: 'vb-bulk' });
    var scope = h('select', { class: 'input', id: 'vb-bulk-scope' });
    scope.appendChild(h('option', { value: 'all', text: 'Все услуги' }));
    all.forEach(function (c, ci) { scope.appendChild(h('option', { value: String(ci), text: c.title || ('Категория ' + (ci + 1)) })); });
    var pct = h('input', { class: 'input', type: 'number', min: '1', max: '200', step: '1', value: '10', id: 'vb-bulk-pct', inputmode: 'numeric' });
    function seg(name, options, cur, on) {
      var wrap = h('div', { class: 'vb-seg', role: 'radiogroup', 'aria-label': name });
      options.forEach(function (o) {
        var b = h('button', { type: 'button', class: 'vb-seg__btn', role: 'radio', 'aria-checked': String(o.value === cur), text: o.label });
        b.addEventListener('click', function () { L.$$('.vb-seg__btn', wrap).forEach(function (x) { x.setAttribute('aria-checked', 'false'); }); b.setAttribute('aria-checked', 'true'); on(o.value); });
        wrap.appendChild(b);
      });
      return wrap;
    }
    var dirSeg = seg('Направление', [{ value: 1, label: 'Повысить' }, { value: -1, label: 'Понизить' }], 1, function (v) { st.dir = v; preview(); });
    var stepSeg = seg('Округление', [{ value: 50, label: 'До 50 ₽' }, { value: 100, label: 'До 100 ₽' }, { value: 0, label: 'Без округления' }], 50, function (v) { st.step = v; preview(); });
    var table = h('div', { class: 'vb-bulk__table', role: 'table', 'aria-label': 'Было и стало' });
    var summary = h('p', { class: 'vb-bulk__summary', 'aria-live': 'polite' });

    function changes() {
      var out = [], p = Math.max(0, Math.min(200, Number(st.pct) || 0)) / 100;
      all.forEach(function (c, ci) {
        if (st.scope !== 'all' && String(ci) !== st.scope) return;
        (c.items || []).forEach(function (it, ii) {
          var v = Number(it.price);
          if (it.price === null || it.price === '' || !isFinite(v) || v <= 0) return;
          var nv = round(v * (1 + st.dir * p), st.step);
          if (nv < 0) nv = 0;
          out.push({ ci: ci, ii: ii, item: it, from: v, to: nv });
        });
      });
      return out;
    }
    function preview() {
      var ch = changes();
      table.innerHTML = '';
      table.appendChild(h('div', { class: 'vb-bulk__tr vb-bulk__tr--head', role: 'row' },
        h('span', { role: 'columnheader', text: 'Услуга' }), h('span', { role: 'columnheader', text: 'Было' }), h('span', { role: 'columnheader', text: 'Стало' })));
      ch.forEach(function (x) {
        var diff = x.to - x.from;
        table.appendChild(h('div', { class: 'vb-bulk__tr', role: 'row' },
          h('span', { role: 'cell', class: 'vb-bulk__name' }, x.item.name, h('small', { text: (all[x.ci] && all[x.ci].title) || '' })),
          h('span', { role: 'cell', class: 'vb-bulk__old num', text: L.fmt.price(Object.assign({}, x.item, { price: x.from })) }),
          h('span', { role: 'cell', class: 'vb-bulk__new num' + (diff > 0 ? ' is-up' : diff < 0 ? ' is-down' : ''), text: L.fmt.price(Object.assign({}, x.item, { price: x.to })) })));
      });
      if (!ch.length) table.appendChild(h('p', { class: 'vb-muted', text: 'Нет услуг с указанной ценой.' }));
      var changed = ch.filter(function (x) { return x.to !== x.from; }).length;
      summary.textContent = changed ? ('Изменится ' + changed + ' ' + L.fmt.plural(changed, ['цена', 'цены', 'цен']) + '. Услуги без цены и «в подарок» не меняются.') : 'Цены не изменятся.';
      return ch;
    }
    scope.addEventListener('change', function () { st.scope = scope.value; preview(); });
    pct.addEventListener('input', function () { st.pct = pct.value; preview(); });

    body.appendChild(h('div', { class: 'vb-bulk__controls' },
      h('div', { class: 'field' }, h('label', { class: 'field__label', for: 'vb-bulk-scope', text: 'Какие услуги' }), scope),
      h('div', { class: 'field' }, h('span', { class: 'field__label', text: 'Что сделать' }), dirSeg),
      h('div', { class: 'field' }, h('label', { class: 'field__label', for: 'vb-bulk-pct', text: 'На сколько процентов' }), h('div', { class: 'vb-suffix' }, pct, h('span', { text: '%' }))),
      h('div', { class: 'field' }, h('span', { class: 'field__label', text: 'Округление' }), stepSeg)));
    body.appendChild(summary);
    body.appendChild(table);
    preview();

    function apply(close) {
      var ch = preview().filter(function (x) { return x.to !== x.from; });
      if (!ch.length) { close(); return; }
      var next = L.clone(cats());
      ch.forEach(function (x) { next[x.ci].items[x.ii].price = x.to; });
      A.set(BASE, next);
      close();
      rerender();
      toast('Цены изменены у ' + ch.length + ' ' + L.fmt.plural(ch.length, ['услуги', 'услуг', 'услуг']) + '. Сохраните изменения, чтобы они появились на сайте.', 'success');
    }
    if (A.ui && A.ui.modal) {
      A.ui.modal({ title: 'Изменить цены', body: body, wide: true, actions: [
        { text: 'Отмена', variant: 'ghost', onClick: function (close) { close(); } },
        { text: 'Применить', variant: 'primary', onClick: apply }
      ] });
    } else {
      var m;
      var foot = h('div', { class: 'vb-modal-actions' },
        btn('Отмена', null, 'btn--ghost', function () { m.close(); }),
        btn('Применить', 'check', 'btn--primary', function () { apply(function () { m.close(); }); }));
      body.appendChild(foot);
      m = L.ui.modal.open({ title: 'Изменить цены', content: body, className: 'l-modal--wide' });
    }
    setTimeout(function () { try { pct.focus(); pct.select(); } catch (e) {} }, 80);
  }

  /* ---------- экран ---------- */
  A.view('services', {
    title: 'Услуги и цены',
    icon: 'tags',
    group: 'site',
    order: 30,
    anchor: '#ceny',
    render: function (root) {
      var state = { q: '', onlyDraft: false, open: new Set(), collapsed: new Set(), lastAdded: null };
      var sortables = [], rows = [];

      var pg = page(root, {
        title: 'Услуги и цены',
        lead: 'Прайс на сайте собирается отсюда. Калькулятор и форма записи берут услуги из этого же списка.',
        actions: [
          btn('Изменить цены', 'percent', 'btn--ghost btn--sm', function () { openBulk(renderList); }),
          btn('Добавить категорию', 'plus', 'btn--soft btn--sm', addCategory)
        ]
      });
      var wrap = h('div', { class: 'vb-svc' });
      pg.body.appendChild(wrap);

      /* панель поиска */
      var search = h('input', { class: 'input vb-search__input', type: 'search', placeholder: 'Найти услугу', 'aria-label': 'Найти услугу', autocomplete: 'off' });
      var draftChip = h('button', { type: 'button', class: 'chip vb-draft-chip', 'aria-pressed': 'false' });
      var toolbar = h('div', { class: 'vb-toolbar' },
        h('label', { class: 'vb-search' }, h('span', { class: 'vb-search__icon', html: L.icon('search') }), search),
        draftChip);
      wrap.appendChild(toolbar);
      var listEl = h('div', { class: 'vb-svc__list' });
      wrap.appendChild(listEl);
      wrap.appendChild(h('p', { class: 'vb-hint', html: L.icon('info') + '<span>Цены с отметкой «Проверьте цену» придуманы для показа сайта. Исправьте их или нажмите «Цена верна».</span>' }));

      /* тексты раздела */
      wrap.appendChild(group({ title: 'Тексты раздела', icon: 'type', hint: 'Заголовок и пояснения над прайсом и под ним.' },
        A.fields.text({ path: 'services.title', label: 'Заголовок', maxlength: 80 }),
        A.fields.textarea({ path: 'services.lead', label: 'Подзаголовок', rows: 2, maxlength: 240 }),
        A.fields.textarea({ path: 'services.note', label: 'Примечание под прайсом', rows: 2, maxlength: 240, hint: 'Например: «Информация на сайте не является публичной офертой».' })));

      search.addEventListener('input', L.debounce(function () { state.q = norm(search.value.trim()); renderList(); }, 140));
      draftChip.addEventListener('click', function () { state.onlyDraft = !state.onlyDraft; renderList(); });

      function updateDraftChip() {
        var n = draftCount();
        draftChip.setAttribute('aria-pressed', String(state.onlyDraft));
        draftChip.classList.toggle('is-active', state.onlyDraft);
        draftChip.classList.toggle('is-clear', !n);
        if (!n) { state.onlyDraft = false; draftChip.innerHTML = L.icon('badge-check') + '<span>Все цены проверены</span>'; draftChip.disabled = true; return; }
        draftChip.disabled = false;
        draftChip.innerHTML = L.icon('triangle-alert') + '<span>' + n + ' ' + L.fmt.plural(n, ['цена ждёт', 'цены ждут', 'цен ждут']) + ' проверки</span>';
      }

      /* --- структура --- */
      function setCats(next) { A.set(BASE, next); renderList(); }
      function addCategory() {
        var next = L.clone(cats());
        var c = { id: newId('cat'), title: 'Новая категория', icon: 'sparkles', items: [] };
        next.push(c);
        state.q = ''; search.value = ''; state.onlyDraft = false;
        A.set(BASE, next);
        renderList();
        var el = listEl.querySelector('[data-cat-id="' + c.id + '"]');
        if (el) { el.scrollIntoView({ behavior: L.motion.ok ? 'smooth' : 'auto', block: 'center' }); var inp = el.querySelector('.vb-cat__title'); if (inp) { inp.focus(); inp.select(); } pulse(el); }
      }
      function addItem(ci) {
        var next = L.clone(cats()), c = next[ci];
        if (!c) return;
        var pet = c.id === 'cats' ? 'cat' : (c.id === 'dogs' ? 'dog' : 'any');
        var it = { id: newId('svc'), name: 'Новая услуга', desc: '', price: null, from: false, priceNote: '', duration: '', pet: pet, kind: 'main', popular: false };
        c.items = c.items || [];
        c.items.push(it);
        state.open.add(it.id); state.collapsed.delete(c.id); state.lastAdded = it.id;
        state.q = ''; search.value = ''; state.onlyDraft = false;
        setCats(next);
      }
      function removeItem(ci, ii) {
        var it = cats()[ci].items[ii];
        ask({ title: 'Удалить услугу?', text: '«' + (it.name || 'Без названия') + '» пропадёт из прайса, калькулятора и формы записи.', ok: 'Удалить', cancel: 'Отмена', danger: true }).then(function (yes) {
          if (!yes) return;
          var next = L.clone(cats());
          next[ci].items.splice(ii, 1);
          state.open.delete(it.id);
          setCats(next);
          toast('Услуга удалена', 'info');
        });
      }
      function duplicate(ci, ii) {
        var next = L.clone(cats()), src = next[ci].items[ii];
        var copy = L.clone(src); copy.id = newId('svc'); copy.name = (src.name || 'Услуга') + ' (копия)';
        next[ci].items.splice(ii + 1, 0, copy);
        state.open.add(copy.id); state.lastAdded = copy.id;
        setCats(next);
      }
      function moveItem(ci, ii, delta) {
        var next = L.clone(cats()), arr = next[ci].items, j = ii + delta;
        if (j < 0 || j >= arr.length) return;
        arr.splice(j, 0, arr.splice(ii, 1)[0]);
        var id = arr[j].id;
        setCats(next);
        var b = listEl.querySelector('[data-item-id="' + id + '"] [data-move="' + delta + '"]');
        if (b && !b.disabled) b.focus();
      }
      function moveToCategory(ci, ii, toCi) {
        var next = L.clone(cats());
        var it = next[ci].items.splice(ii, 1)[0];
        next[toCi].items = next[toCi].items || [];
        next[toCi].items.push(it);
        state.collapsed.delete(next[toCi].id); state.lastAdded = it.id;
        setCats(next);
        toast('Услуга перенесена в «' + (next[toCi].title || 'категорию') + '»', 'success');
      }
      function removeCategory(ci) {
        var c = cats()[ci], n = (c.items || []).length;
        ask({ title: 'Удалить категорию?', text: n ? ('В категории «' + c.title + '» ' + countLabel(n) + '. Они будут удалены вместе с ней.') : ('Категория «' + c.title + '» пустая.'), ok: 'Удалить', cancel: 'Отмена', danger: true }).then(function (yes) {
          if (!yes) return;
          var next = L.clone(cats()); next.splice(ci, 1); setCats(next); toast('Категория удалена', 'info');
        });
      }
      function pulse(el) { if (!el) return; el.classList.remove('is-pulse'); void el.offsetWidth; el.classList.add('is-pulse'); }

      /* --- строки --- */
      function summaryInto(r) {
        var it = A.get(itemPath(r.ci, r.ii));
        if (!it) return;
        r.name.innerHTML = mark(it.name || 'Без названия', state.q);
        r.price.textContent = L.fmt.price(it);
        r.price.classList.toggle('is-note', !(Number(it.price) > 0));
        r.dur.textContent = it.duration || '';
        r.dur.hidden = !it.duration;
        r.meta.innerHTML = '';
        var cat = cats()[r.ci] || {}, implied = cat.id === 'dogs' ? 'dog' : (cat.id === 'cats' ? 'cat' : '');
        if (it.kind === 'addon') r.meta.appendChild(h('span', { class: 'vb-tag', text: 'Дополнительная' }));
        if (PET_SHORT[it.pet] && it.pet !== implied) r.meta.appendChild(h('span', { class: 'vb-tag', text: PET_SHORT[it.pet] }));
        if (it.popular) r.meta.appendChild(h('span', { class: 'vb-tag vb-tag--pop', html: L.icon('star', { size: 'sm' }) + 'Популярная' }));
        r.li.classList.toggle('is-draft', !!it.draft);
        r.draft.hidden = !it.draft;
        if (r.ok) r.ok.hidden = !it.draft;
        if (r.live) r.live.textContent = L.fmt.price(it);
      }

      function buildEditor(r, ci, ii, it) {
        var p = itemPath(ci, ii), list = cats();
        var ed = r.editor;
        ed.innerHTML = '';
        var live = h('strong', { class: 'num', text: L.fmt.price(it) });
        r.live = live;
        ed.appendChild(A.fields.text({ path: p + '.name', label: 'Название', maxlength: 90, required: true }));
        ed.appendChild(A.fields.textarea({ path: p + '.desc', label: 'Что входит', rows: 2, maxlength: 320, hint: 'Короткое описание под названием.' }));
        ed.appendChild(row(
          A.fields.number({ path: p + '.price', label: 'Цена, ₽', min: 0, max: 1000000, step: 50, allowEmpty: true, suffix: '₽', hint: 'Оставьте пустым, если цену называет мастер.' }),
          A.fields.text({ path: p + '.priceNote', label: 'Вместо цены', placeholder: 'по договорённости', maxlength: 40, hint: 'Показывается, если цена пустая или 0.' })));
        ed.appendChild(row(
          A.fields.toggle({ path: p + '.from', label: 'Писать «от» перед ценой' }),
          A.fields.toggle({ path: p + '.popular', label: 'Популярная услуга', hint: 'На сайте рядом появится отметка.' })));
        ed.appendChild(row(
          A.fields.text({ path: p + '.duration', label: 'Длительность', placeholder: '1,5–2 ч', maxlength: 30 }),
          A.fields.select({ path: p + '.pet', label: 'Для кого', options: PET }),
          A.fields.select({ path: p + '.kind', label: 'Тип', options: KIND, hint: 'Дополнительные услуги в калькуляторе выбирают галочкой.' })));
        ed.appendChild(h('p', { class: 'vb-live' }, h('span', { text: 'На сайте: ' }), live));

        /* действия */
        var okBtn = btn('Цена верна', 'check', 'btn--soft btn--sm', function () {
          A.set(p + '.draft', false);
          summaryInto(r); updateDraftChip();
          toast('Отметка «Проверьте цену» снята', 'success');
        });
        r.ok = okBtn; okBtn.hidden = !it.draft;
        var moveSel = h('select', { class: 'input vb-move', 'aria-label': 'Переместить в категорию' });
        moveSel.appendChild(h('option', { value: '', text: 'Переместить в категорию…' }));
        list.forEach(function (c, k) { if (k !== ci) moveSel.appendChild(h('option', { value: String(k), text: c.title || ('Категория ' + (k + 1)) })); });
        moveSel.disabled = list.length < 2;
        moveSel.addEventListener('change', function () { if (moveSel.value !== '') moveToCategory(ci, ii, Number(moveSel.value)); });
        var n = (list[ci].items || []).length;
        var up = ibtn('arrow-up', 'Поднять выше', function () { moveItem(ci, ii, -1); }); up.setAttribute('data-move', '-1'); up.disabled = ii === 0;
        var down = ibtn('arrow-down', 'Опустить ниже', function () { moveItem(ci, ii, 1); }); down.setAttribute('data-move', '1'); down.disabled = ii === n - 1;
        ed.appendChild(h('div', { class: 'vb-item__actions' },
          okBtn, moveSel,
          h('span', { class: 'vb-item__spacer' }),
          up, down,
          ibtn('copy', 'Дублировать', function () { duplicate(ci, ii); }),
          ibtn('trash-2', 'Удалить услугу', function () { removeItem(ci, ii); }, 'vb-ibtn--danger')));
      }

      function renderItem(cat, ci, it, ii, sortableOn) {
        var id = it.id || ('i' + ci + '-' + ii);
        var edId = 'vb-ed-' + id;
        var li = h('li', { class: 'vb-item', 'data-item-id': id });
        var name = h('span', { class: 'vb-item__name' });
        var meta = h('span', { class: 'vb-item__meta' });
        var dur = h('span', { class: 'vb-item__dur' });
        var price = h('span', { class: 'vb-item__price num' });
        var draft = h('span', { class: 'badge vb-badge-draft', html: L.icon('triangle-alert', { size: 'sm' }) + 'Проверьте цену' });
        var toggle = h('button', { type: 'button', class: 'vb-item__toggle', 'aria-expanded': 'false', 'aria-controls': edId },
          h('span', { class: 'vb-item__text' }, name, meta),
          h('span', { class: 'vb-leader', 'aria-hidden': 'true' }),
          h('span', { class: 'vb-item__right' }, draft, dur, price),
          h('span', { class: 'vb-item__chev', html: L.icon('chevron-down') }));
        var handle = h('span', { class: 'vb-handle', title: 'Перетащите, чтобы поменять порядок', html: L.icon('grip-vertical') });
        handle.hidden = !sortableOn;
        var line = h('div', { class: 'vb-item__row' }, handle, toggle);
        var editor = h('div', { class: 'vb-item__editor', id: edId, role: 'region', 'aria-label': 'Редактирование услуги' });
        editor.hidden = true;
        li.appendChild(line); li.appendChild(editor);
        var r = { li: li, ci: ci, ii: ii, name: name, meta: meta, dur: dur, price: price, draft: draft, editor: editor, toggle: toggle, ok: null, live: null };
        rows.push(r);
        summaryInto(r);

        function setOpen(open, focus) {
          if (open) { buildEditor(r, ci, ii, it); state.open.add(id); }
          else { state.open.delete(id); r.live = null; r.ok = null; }
          li.classList.toggle('is-open', open);
          toggle.setAttribute('aria-expanded', String(open));
          editor.hidden = !open;
          if (open && L.motion.ok && window.gsap) window.gsap.fromTo(editor, { height: 0, opacity: 0 }, { height: 'auto', opacity: 1, duration: .38, ease: 'power3.out', clearProps: 'height' });
          if (open && focus) { var f = editor.querySelector('input,textarea,select'); if (f) setTimeout(function () { f.focus(); if (f.select && state.lastAdded === id) f.select(); }, 60); }
        }
        toggle.addEventListener('click', function () { setOpen(!li.classList.contains('is-open'), true); });
        if (state.open.has(id)) setOpen(true, state.lastAdded === id);
        if (state.lastAdded === id) { setTimeout(function () { li.scrollIntoView({ behavior: L.motion.ok ? 'smooth' : 'auto', block: 'center' }); pulse(li); }, 30); }
        return li;
      }

      function renderCategory(cat, ci, matches, filtering) {
        var id = cat.id || ('c' + ci);
        var collapsed = state.collapsed.has(id) && !filtering;
        var sec = h('section', { class: 'vb-cat' + (collapsed ? ' is-collapsed' : ''), 'data-cat-id': id, 'aria-label': cat.title || 'Категория' });
        var title = h('input', { class: 'vb-cat__title', type: 'text', value: cat.title || '', maxlength: '40', 'aria-label': 'Название категории', placeholder: 'Название категории' });
        title.addEventListener('input', function () { A.set(BASE + '.' + ci + '.title', title.value); });
        var iconBtn = h('button', { type: 'button', class: 'vb-cat__icon', 'aria-label': 'Сменить иконку категории', 'aria-expanded': 'false', html: L.icon(cat.icon || 'sparkles') });
        var picker = h('div', { class: 'vb-icons', role: 'radiogroup', 'aria-label': 'Иконка категории' });
        picker.hidden = true;
        CAT_ICONS.forEach(function (nm) {
          var b = h('button', { type: 'button', class: 'vb-icons__btn', role: 'radio', 'aria-checked': String(nm === cat.icon), 'aria-label': nm, html: L.icon(nm) });
          b.addEventListener('click', function () {
            A.set(BASE + '.' + ci + '.icon', nm);
            iconBtn.innerHTML = L.icon(nm);
            L.$$('.vb-icons__btn', picker).forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); });
            picker.hidden = true; iconBtn.setAttribute('aria-expanded', 'false'); iconBtn.focus();
          });
          picker.appendChild(b);
        });
        iconBtn.addEventListener('click', function () { var o = picker.hidden; picker.hidden = !o; iconBtn.setAttribute('aria-expanded', String(o)); });
        var collapseBtn = ibtn(collapsed ? 'chevron-down' : 'chevron-up', collapsed ? 'Развернуть категорию' : 'Свернуть категорию', function () {
          if (state.collapsed.has(id)) state.collapsed.delete(id); else state.collapsed.add(id);
          renderList();
        });
        collapseBtn.setAttribute('aria-expanded', String(!collapsed));
        var catHandle = h('span', { class: 'vb-handle vb-cat__handle', title: 'Перетащите категорию', html: L.icon('grip-vertical') });
        catHandle.hidden = filtering;
        sec.appendChild(h('header', { class: 'vb-cat__head' },
          catHandle, iconBtn, title,
          h('span', { class: 'vb-cat__count', text: countLabel((cat.items || []).length) }),
          collapseBtn,
          ibtn('trash-2', 'Удалить категорию', function () { removeCategory(ci); }, 'vb-ibtn--danger')));
        sec.appendChild(picker);
        if (!collapsed) {
          var ol = h('ol', { class: 'vb-items', 'data-ci': String(ci), role: 'list' });
          matches.forEach(function (x) { ol.appendChild(renderItem(cat, ci, x.it, x.ii, !filtering)); });
          if (!matches.length) ol.appendChild(h('li', { class: 'vb-items__empty', text: 'В категории пока нет услуг.' }));
          sec.appendChild(ol);
          if (!filtering) sec.appendChild(btn('Добавить услугу', 'plus', 'btn--ghost btn--sm vb-cat__add', function () { addItem(ci); }));
        }
        return sec;
      }

      function destroySortables() { sortables.forEach(function (s) { try { s.destroy(); } catch (e) {} }); sortables = []; }
      function initSortables(filtering) {
        if (filtering || !window.Sortable) return;
        L.$$('.vb-items', listEl).forEach(function (ol) {
          var ci = Number(ol.getAttribute('data-ci'));
          sortables.push(window.Sortable.create(ol, {
            handle: '.vb-handle', draggable: '.vb-item', animation: 220, easing: 'cubic-bezier(.22,1,.36,1)',
            ghostClass: 'is-ghost', chosenClass: 'is-chosen', dragClass: 'is-drag',
            onEnd: function (e) {
              if (e.oldDraggableIndex === e.newDraggableIndex) return;
              var next = L.clone(cats()), arr = next[ci].items;
              arr.splice(e.newDraggableIndex, 0, arr.splice(e.oldDraggableIndex, 1)[0]);
              setCats(next);
            }
          }));
        });
        sortables.push(window.Sortable.create(listEl, {
          handle: '.vb-cat__handle', draggable: '.vb-cat', animation: 260, easing: 'cubic-bezier(.22,1,.36,1)',
          ghostClass: 'is-ghost', chosenClass: 'is-chosen',
          onEnd: function (e) {
            if (e.oldDraggableIndex === e.newDraggableIndex) return;
            var next = L.clone(cats());
            next.splice(e.newDraggableIndex, 0, next.splice(e.oldDraggableIndex, 1)[0]);
            setCats(next);
          }
        }));
      }

      function renderList() {
        destroySortables();
        rows = [];
        listEl.innerHTML = '';
        var list = cats(), q = state.q, shown = 0;
        var filtering = !!q || state.onlyDraft;
        list.forEach(function (cat, ci) {
          var matches = (cat.items || []).map(function (it, ii) { return { it: it, ii: ii }; }).filter(function (x) {
            if (!x.it) return false;
            if (state.onlyDraft && !x.it.draft) return false;
            if (!q) return true;
            return norm(x.it.name).indexOf(q) !== -1 || norm(x.it.desc).indexOf(q) !== -1;
          });
          if (filtering && !matches.length) return;
          shown += matches.length;
          listEl.appendChild(renderCategory(cat, ci, matches, filtering));
        });
        if (!list.length) {
          listEl.appendChild(emptyState({ icon: 'tags', title: 'Прайс пока пустой', text: 'Создайте категорию, например «Собаки», и добавьте в неё услуги.', action: { text: 'Добавить категорию', onClick: addCategory } }));
        } else if (filtering && !shown) {
          listEl.appendChild(emptyState({ icon: 'search', title: 'Ничего не нашлось', text: state.onlyDraft ? 'Непроверенных цен не осталось.' : 'Проверьте написание или поищите по другому слову.' }));
        }
        updateDraftChip();
        initSortables(filtering);
        state.lastAdded = null;
      }

      var onChange = function (e) {
        var p = e && e.path ? String(e.path) : '';
        if (p && p.indexOf('services.categories') !== 0 && p !== 'services') return;
        if (p === BASE || p === 'services') return; /* структурные изменения перерисовывает сам экран */
        rows.forEach(summaryInto);
        updateDraftChip();
      };
      var off = A.on ? A.on('change', onChange) : null;

      renderList();

      return function cleanup() {
        destroySortables();
        if (typeof off === 'function') off(); else if (A.off) A.off('change', onChange);
      };
    }
  });
})();
