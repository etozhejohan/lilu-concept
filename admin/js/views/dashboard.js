/* =====================================================================
   ЛиЛу, админка — экран «Обзор» + общий набор помощников для экранов
   агента 18 (window.AdminViewsA). Помощники используются только внутри
   render(), поэтому порядок подключения файлов экранов не важен.
   ===================================================================== */
(function () {
  'use strict';
  var L = window.Lilu;
  if (!L) return;

  /* ------------------------------------------------------------------
     Общий набор помощников
     ------------------------------------------------------------------ */
  var K = window.AdminViewsA = window.AdminViewsA || {};
  var h = L.h, esc = L.esc;
  K.h = h; K.esc = esc;

  K.icon = function (name, opts) { return L.icon(name, opts); };
  /* CSS-переменные на элемент (Object.assign(style) их не ставит) */
  K.vars = function (el, vars) { Object.keys(vars || {}).forEach(function (k) { el.style.setProperty(k, String(vars[k])); }); return el; };
  K.A = function () { return window.Admin; };

  /* Подписка на изменения черновика: fn вызывается на любое изменение. Возвращает отписку. */
  K.onChange = function (fn) {
    var A = window.Admin;
    if (!A || !A.on) return function () {};
    var off = A.on('change', fn);
    return function () {
      if (typeof off === 'function') { try { off(); } catch (e) {} }
      else if (A.off) { try { A.off('change', fn); } catch (e) {} }
    };
  };

  /* Монтирование экрана: build(v) получает {container, ctx, body, watch, cleanup, rebuild}.
     Возвращает функцию очистки для Admin.view.render. */
  K.mount = function (container, ctx, build) {
    var offs = [];
    function clear() { offs.splice(0).forEach(function (f) { try { f(); } catch (e) {} }); }
    function run() {
      clear();
      container.innerHTML = '';
      var v = {
        container: container,
        ctx: ctx,
        cleanup: function (fn) { offs.push(fn); },
        /* watch(fn): fn() при каждом изменении черновика, пока экран открыт */
        watch: function (fn) {
          var off = K.onChange(function (d) { if (!container.isConnected) return; try { fn(d); } catch (e) { console.error('[ЛиЛу админка]', e); } });
          offs.push(off);
          return off;
        },
        rebuild: function () {
          var y = window.scrollY, sc = container.closest && container.closest('[data-scroll]');
          var sy = sc ? sc.scrollTop : 0;
          run();
          window.scrollTo(0, y);
          if (sc) sc.scrollTop = sy;
        }
      };
      try { build(v); }
      catch (e) {
        console.error('[ЛиЛу админка] экран не открылся', e);
        container.appendChild(K.note('Этот экран не открылся из-за ошибки. Обновите страницу; если не поможет, напишите разработчику.', { tone: 'warn' }));
      }
    }
    run();
    return clear;
  };

  /* Шапка экрана: возвращает элемент-тело, в который добавляются группы */
  K.page = function (container, opts) {
    var A = window.Admin, p = null;
    try { if (A && A.ui && A.ui.page) p = A.ui.page(opts); } catch (e) { p = null; }
    if (!p || !p.el) {
      var el = h('div', { class: 'va-page' },
        h('div', { class: 'va-page__head' },
          h('div', null, h('h1', { class: 'va-page__title', text: opts.title || '' }), opts.lead ? h('p', { class: 'va-page__lead', text: opts.lead }) : null),
          h('div', { class: 'va-page__actions' }, opts.actions || [])
        ));
      var body = h('div', { class: 'va-page__body' });
      el.appendChild(body);
      p = { el: el, body: body };
    }
    container.appendChild(p.el);
    var body2 = p.body || p.el;
    body2.classList.add('va-body');
    return body2;
  };

  /* Поле ядра админки или простой запасной вариант */
  K.f = function (type, opts) {
    var A = window.Admin, F = A && A.fields;
    if (F && typeof F[type] === 'function') {
      try { return F[type](opts); } catch (e) { console.error('[ЛиЛу админка] поле', type, e); }
    }
    return K.fallbackField(type, opts);
  };
  K.group = function (opts) {
    var kids = Array.prototype.slice.call(arguments, 1).filter(Boolean);
    var A = window.Admin, F = A && A.fields;
    if (F && typeof F.group === 'function') {
      try { return F.group.apply(F, [opts].concat(kids)); } catch (e) { console.error(e); }
    }
    var sec = h('section', { class: 'va-group' },
      h('header', { class: 'va-group__head' },
        opts.icon ? h('span', { class: 'va-group__icon', html: K.icon(opts.icon) }) : null,
        h('div', null, h('h2', { class: 'va-group__title', text: opts.title || '' }), opts.hint ? h('p', { class: 'va-group__hint', text: opts.hint }) : null)
      ));
    kids.forEach(function (k) { sec.appendChild(k); });
    return sec;
  };
  K.row = function () {
    var kids = Array.prototype.slice.call(arguments).filter(Boolean);
    var A = window.Admin, F = A && A.fields;
    if (F && typeof F.row === 'function') {
      try { return F.row.apply(F, kids); } catch (e) { console.error(e); }
    }
    return h('div', { class: 'va-row' }, kids);
  };
  /* Обёртка, которую можно прятать: K.when(fn, ...nodes) — показывает, пока fn() истинна (обновлять — box.sync()) */
  K.box = function (cls) {
    var kids = Array.prototype.slice.call(arguments, 1).filter(Boolean);
    return h('div', { class: 'va-box' + (cls ? ' ' + cls : '') }, kids);
  };

  K.fallbackField = function (type, o) {
    var A = window.Admin;
    o = o || {};
    var id = 'va-' + Math.random().toString(36).slice(2, 9);
    var wrap = h('div', { class: 'adm-field field' });
    var val = A.get(o.path);
    var input;
    if (type === 'toggle') {
      input = h('input', { type: 'checkbox', id: id });
      input.checked = !!val;
      input.addEventListener('change', function () { A.set(o.path, input.checked); });
      wrap.appendChild(h('label', { class: 'check', for: id }, input, h('span', { text: o.label || '' })));
      if (o.hint) wrap.appendChild(h('p', { class: 'adm-field__hint field__hint', text: o.hint }));
      return wrap;
    }
    if (o.label) wrap.appendChild(h('label', { class: 'adm-field__label field__label', for: id, text: o.label }));
    if (type === 'textarea') { input = h('textarea', { class: 'input', id: id, rows: o.rows || 4 }); input.value = val == null ? '' : val; }
    else if (type === 'select') {
      input = h('select', { class: 'input', id: id });
      (o.options || []).forEach(function (op) {
        var v = typeof op === 'object' ? op.value : op, t = typeof op === 'object' ? op.label : op;
        var opt = h('option', { value: v, text: t }); if (String(v) === String(val)) opt.selected = true; input.appendChild(opt);
      });
    } else {
      var t = type === 'number' ? 'number' : type === 'date' ? 'date' : type === 'time' ? 'time' : type === 'color' ? 'color' : (o.type || 'text');
      input = h('input', { class: 'input', id: id, type: t, placeholder: o.placeholder || '' });
      if (o.min != null) input.min = o.min; if (o.max != null) input.max = o.max; if (o.step != null) input.step = o.step;
      if (o.maxlength) input.maxLength = o.maxlength;
      input.value = val == null ? '' : val;
    }
    input.addEventListener('input', function () {
      var v = input.value;
      if (type === 'number') v = v === '' ? (o.allowEmpty ? null : 0) : Number(v);
      A.set(o.path, v);
    });
    if (type === 'select') input.addEventListener('change', function () { A.set(o.path, input.value); });
    wrap.appendChild(input);
    if (o.hint) wrap.appendChild(h('p', { class: 'adm-field__hint field__hint', text: o.hint }));
    return wrap;
  };

  /* Подсказка-плашка */
  K.note = function (text, opts) {
    opts = opts || {};
    var tone = opts.tone || 'info';
    var icon = opts.icon || (tone === 'warn' ? 'triangle-alert' : tone === 'ok' ? 'circle-check' : 'info');
    var n = h('div', { class: 'va-note va-note--' + tone, role: tone === 'warn' ? 'note' : null },
      h('span', { class: 'va-note__icon', html: K.icon(icon) }),
      h('div', { class: 'va-note__text', html: opts.html ? text : esc(text) }));
    if (opts.action) n.appendChild(opts.action);
    return n;
  };

  K.btn = function (text, opts) {
    opts = opts || {};
    var b = h('button', {
      type: 'button',
      class: 'btn btn--sm ' + (opts.variant ? 'btn--' + opts.variant : 'btn--ghost') + (opts.cls ? ' ' + opts.cls : ''),
      html: (opts.icon ? K.icon(opts.icon) : '') + '<span>' + esc(text) + '</span>',
      'aria-label': opts.label || null
    });
    if (opts.onClick) b.addEventListener('click', opts.onClick);
    return b;
  };
  K.go = function (view) { var A = window.Admin; if (A && A.go) A.go(view); };
  K.goBtn = function (text, view, icon) { return K.btn(text, { icon: icon || 'arrow-right', onClick: function () { K.go(view); } }); };
  K.openSite = function (suffix) {
    var w = window.open('../index.html' + (suffix || ''), '_blank');
    if (w) { try { w.opener = null; } catch (e) {} }
  };
  K.previewBtn = function () {
    return K.btn('Предпросмотр', {
      icon: 'eye',
      onClick: function () {
        var A = window.Admin;
        if (A && A.preview && A.preview.open) A.preview.open(); else K.openSite('');
      }
    });
  };

  K.toast = function (msg, type) { var A = window.Admin; if (A && A.ui && A.ui.toast) A.ui.toast(msg, type); else L.ui.toast(msg, { type: type }); };

  /* --- Подписи и даты --- */
  K.timeAgo = function (iso) {
    if (!iso) return '';
    var d = new Date(iso), diff = (Date.now() - d.getTime()) / 1000;
    if (isNaN(diff)) return '';
    if (diff < 60) return 'только что';
    var m = Math.round(diff / 60);
    if (m < 60) return m + ' ' + L.fmt.plural(m, ['минуту', 'минуты', 'минут']) + ' назад';
    var hr = Math.round(m / 60);
    if (hr < 24) return hr + ' ' + L.fmt.plural(hr, ['час', 'часа', 'часов']) + ' назад';
    var dd = Math.round(hr / 24);
    if (dd === 1) return 'вчера';
    if (dd < 7) return dd + ' ' + L.fmt.plural(dd, ['день', 'дня', 'дней']) + ' назад';
    return L.fmt.date(iso, { year: undefined });
  };

  /* Плавный счёт чисел */
  K.countUp = function (el, to, opts) {
    opts = opts || {};
    var dec = opts.decimals || 0;
    var fmt = function (v) { return dec ? v.toFixed(dec).replace('.', ',') : L.fmt.number(Math.round(v)); };
    if (!L.motion.ok || !isFinite(to)) { el.textContent = isFinite(to) ? fmt(to) : '—'; return; }
    var start = performance.now(), dur = opts.duration || 900;
    function tick(now) {
      var t = Math.min(1, (now - start) / dur), e = 1 - Math.pow(1 - t, 3);
      el.textContent = fmt(to * e);
      if (t < 1 && el.isConnected) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  };

  /* --- Выбор иконки --- */
  K.ICONS = {
    'scissors': 'Ножницы', 'comb': 'Расчёска', 'hairdryer': 'Фен', 'bath': 'Ванна', 'shower-head': 'Душ',
    'droplets': 'Капли', 'droplet': 'Капля', 'bubbles': 'Пузыри', 'wind': 'Ветерок', 'sparkles': 'Блеск',
    'sparkle': 'Искорка', 'wand-sparkles': 'Волшебство', 'bow': 'Бантик', 'ribbon': 'Лента', 'paw-print': 'Лапка',
    'footprints': 'Следы', 'dog': 'Собака', 'cat': 'Кошка', 'bone': 'Косточка', 'tooth': 'Зуб', 'ear': 'Ухо',
    'heart': 'Сердце', 'hand-heart': 'Забота', 'heart-handshake': 'Знакомство', 'smile': 'Улыбка', 'thumbs-up': 'Отлично',
    'star': 'Звезда', 'award': 'Награда', 'badge-check': 'Проверено', 'shield-check': 'Безопасность', 'crown': 'Корона',
    'gem': 'Кристалл', 'clock': 'Часы', 'timer': 'Таймер', 'calendar': 'Календарь', 'calendar-check': 'Запись',
    'phone': 'Телефон', 'message-circle': 'Сообщение', 'map-pin': 'Адрес', 'gift': 'Подарок', 'tag': 'Ценник',
    'package': 'Коробка', 'shopping-bag': 'Покупки', 'store': 'Магазин', 'feather': 'Пёрышко', 'leaf': 'Листик',
    'flower-2': 'Цветок', 'sun': 'Солнце', 'snowflake': 'Снежинка', 'tree-pine': 'Ёлка', 'candy-cane': 'Леденец',
    'santa-hat': 'Колпак', 'ornament': 'Ёлочный шар', 'party-popper': 'Праздник', 'cake': 'Торт', 'users': 'Люди',
    'baby': 'Малыш', 'circle-help': 'Вопрос', 'info': 'Справка', 'check': 'Галочка'
  };
  K.iconChoices = function () {
    var have = window.LILU_ICONS || {};
    return Object.keys(K.ICONS).filter(function (n) { return have[n]; });
  };
  K.pickIcon = function (current) {
    var A = window.Admin;
    return new Promise(function (resolve) {
      var chosen = null, settled = false, m = null;
      function finish() { if (settled) return; settled = true; resolve(chosen); }
      var search = h('input', { class: 'input va-iconpick__search', type: 'search', placeholder: 'Найти: ножницы, лапка, подарок…', 'aria-label': 'Поиск иконки' });
      var grid = h('div', { class: 'va-iconpick__grid', role: 'listbox', 'aria-label': 'Иконки' });
      function draw() {
        var q = search.value.trim().toLowerCase();
        grid.innerHTML = '';
        K.iconChoices().filter(function (n) { return !q || K.ICONS[n].toLowerCase().indexOf(q) !== -1 || n.indexOf(q) !== -1; }).forEach(function (n) {
          var b = h('button', { type: 'button', class: 'va-iconpick__opt' + (n === current ? ' is-current' : ''), role: 'option', 'aria-selected': n === current ? 'true' : 'false', title: K.ICONS[n] },
            h('span', { class: 'va-iconpick__glyph', html: K.icon(n) }), h('span', { class: 'va-iconpick__label', text: K.ICONS[n] }));
          b.addEventListener('click', function () { chosen = n; if (m && m.close) m.close(); finish(); });
          grid.appendChild(b);
        });
        if (!grid.children.length) grid.appendChild(h('p', { class: 'va-muted', text: 'Ничего не нашлось. Попробуйте другое слово.' }));
      }
      search.addEventListener('input', draw);
      grid.addEventListener('keydown', function (e) {
        var opts = Array.prototype.slice.call(grid.querySelectorAll('.va-iconpick__opt'));
        var i = opts.indexOf(document.activeElement);
        if (i === -1) return;
        var cols = Math.max(1, Math.round(grid.clientWidth / (opts[0].offsetWidth || 90)));
        var map = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols };
        if (map[e.key] != null) { e.preventDefault(); var t = opts[Math.max(0, Math.min(opts.length - 1, i + map[e.key]))]; if (t) t.focus(); }
      });
      draw();
      var body = h('div', { class: 'va-iconpick' }, search, grid);
      if (A && A.ui && A.ui.modal) {
        m = A.ui.modal({ title: 'Выберите иконку', body: body, onClose: finish, actions: [{ text: 'Отмена', variant: 'ghost', onClick: function (close) { close(); } }] });
      } else {
        m = L.ui.modal.open({ title: 'Выберите иконку', content: body, onClose: finish });
      }
      setTimeout(function () { try { search.focus(); } catch (e) {} }, 80);
    });
  };
  K.iconField = function (o) {
    var A = window.Admin;
    var id = 'va-ic-' + Math.random().toString(36).slice(2, 8);
    var btn = h('button', { type: 'button', class: 'va-iconpick__btn', id: id, 'aria-haspopup': 'dialog' });
    function paint() {
      var v = A.get(o.path) || '';
      btn.innerHTML = '<span class="va-iconpick__glyph">' + (v ? K.icon(v) : K.icon('plus')) + '</span>' +
        '<span class="va-iconpick__name">' + esc(v ? (K.ICONS[v] || v) : 'Выбрать иконку') + '</span>' + K.icon('chevron-down', { cls: 'va-iconpick__chev' });
    }
    paint();
    btn.addEventListener('click', function () {
      K.pickIcon(A.get(o.path)).then(function (n) {
        if (!n) return;
        A.set(o.path, n); paint();
        btn.classList.remove('is-bump'); void btn.offsetWidth; btn.classList.add('is-bump');
        try { btn.focus(); } catch (e) {}
      });
    });
    return h('div', { class: 'adm-field field va-iconfield' },
      h('label', { class: 'adm-field__label field__label', for: id, text: o.label || 'Иконка' }), btn,
      o.hint ? h('p', { class: 'adm-field__hint field__hint', text: o.hint }) : null);
  };

  /* --- Список строк (массив строк: пункты памятки и т.п.) --- */
  K.lines = function (o) {
    var A = window.Admin;
    var list = h('div', { class: 'va-lines' });
    var wrap = h('div', { class: 'adm-field field va-lines-field' },
      o.label ? h('p', { class: 'adm-field__label field__label', text: o.label }) : null,
      o.hint ? h('p', { class: 'adm-field__hint field__hint', text: o.hint }) : null, list);
    function arr() { var a = A.get(o.path); return Array.isArray(a) ? a.slice() : []; }
    function save(a) { A.set(o.path, a); }
    function draw(focus) {
      list.innerHTML = '';
      var a = arr();
      a.forEach(function (s, i) {
        var inp = h('input', { class: 'input', type: 'text', placeholder: o.placeholder || '', 'aria-label': (o.itemLabel || 'Пункт') + ' ' + (i + 1), maxlength: o.maxlength || 200 });
        inp.value = s == null ? '' : s;
        inp.addEventListener('input', function () { var b = arr(); b[i] = inp.value; save(b); });
        inp.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') { e.preventDefault(); var b = arr(); b.splice(i + 1, 0, ''); save(b); draw(i + 1); }
          if (e.key === 'Backspace' && inp.value === '' && arr().length > 1) { e.preventDefault(); var c = arr(); c.splice(i, 1); save(c); draw(Math.max(0, i - 1)); }
        });
        var up = h('button', { type: 'button', class: 'va-iconbtn', 'aria-label': 'Поднять пункт ' + (i + 1), html: K.icon('arrow-up'), disabled: i === 0 ? true : null });
        var down = h('button', { type: 'button', class: 'va-iconbtn', 'aria-label': 'Опустить пункт ' + (i + 1), html: K.icon('arrow-down'), disabled: i === a.length - 1 ? true : null });
        var del = h('button', { type: 'button', class: 'va-iconbtn va-iconbtn--danger', 'aria-label': 'Удалить пункт ' + (i + 1), html: K.icon('trash-2') });
        up.addEventListener('click', function () { var b = arr(); var t = b[i - 1]; b[i - 1] = b[i]; b[i] = t; save(b); draw(i - 1); });
        down.addEventListener('click', function () { var b = arr(); var t = b[i + 1]; b[i + 1] = b[i]; b[i] = t; save(b); draw(i + 1); });
        del.addEventListener('click', function () {
          var b = arr(), removed = b.splice(i, 1)[0]; save(b); draw(Math.min(i, b.length - 1));
          K.toast('Пункт удалён' + (removed ? ': «' + String(removed).slice(0, 40) + '»' : ''), 'info');
        });
        var row = h('div', { class: 'va-lines__row' }, h('span', { class: 'va-lines__dot', 'aria-hidden': 'true' }), inp, h('div', { class: 'va-lines__tools' }, up, down, del));
        list.appendChild(row);
        if (focus === i) setTimeout(function () { inp.focus(); }, 0);
      });
      var full = o.max && a.length >= o.max;
      var add = K.btn(o.addText || 'Добавить пункт', { icon: 'plus', variant: 'soft', cls: 'va-lines__add' });
      if (full) add.disabled = true;
      add.addEventListener('click', function () { var b = arr(); b.push(''); save(b); draw(b.length - 1); });
      list.appendChild(add);
    }
    draw();
    return wrap;
  };

  /* --- Карточки-переключатели (радио) --- */
  K.choice = function (o) {
    var A = window.Admin;
    var name = 'va-ch-' + Math.random().toString(36).slice(2, 8);
    var cur = A.get(o.path);
    var fs = h('fieldset', { class: 'va-choice' + (o.cls ? ' ' + o.cls : '') }, h('legend', { class: 'adm-field__label field__label', text: o.label || '' }));
    var grid = h('div', { class: 'va-choice__grid' });
    (o.options || []).forEach(function (op) {
      var inp = h('input', { type: 'radio', name: name, value: op.value, class: 'va-choice__input' });
      if (String(op.value) === String(cur)) inp.checked = true;
      inp.addEventListener('change', function () { if (inp.checked) { A.set(o.path, op.value); if (o.onChange) o.onChange(op.value); } });
      grid.appendChild(h('label', { class: 'va-choice__opt' }, inp,
        op.icon ? h('span', { class: 'va-choice__icon', html: K.icon(op.icon) }) : null,
        h('span', { class: 'va-choice__text' }, h('span', { class: 'va-choice__title', text: op.label }), op.text ? h('span', { class: 'va-choice__desc', text: op.text }) : null),
        h('span', { class: 'va-choice__mark', html: K.icon('check') })));
    });
    fs.appendChild(grid);
    if (o.hint) fs.appendChild(h('p', { class: 'adm-field__hint field__hint', text: o.hint }));
    return fs;
  };

  /* --- Переключатель (свой, для нестандартных мест) --- */
  K.switcher = function (opts) {
    var inp = h('input', { type: 'checkbox', class: 'va-switch__input', 'aria-label': opts.label || null });
    inp.checked = !!opts.checked;
    if (opts.onChange) inp.addEventListener('change', function () { opts.onChange(inp.checked); });
    var lab = h('label', { class: 'va-switch' + (opts.cls ? ' ' + opts.cls : '') }, inp, h('span', { class: 'va-switch__track', 'aria-hidden': 'true' }, h('span', { class: 'va-switch__thumb' })), opts.text ? h('span', { class: 'va-switch__text', text: opts.text }) : null);
    lab.input = inp;
    return lab;
  };

  /* Живая строка-пояснение под полем */
  K.live = function (cls) { return h('p', { class: 'va-live' + (cls ? ' ' + cls : ''), 'aria-live': 'polite' }); };

  /* Найти input внутри поля ядра (для inputmode, blur-нормализации) */
  K.inputOf = function (node) { return node && node.querySelector ? node.querySelector('input, textarea, select') : null; };

  /* Названия разделов сайта и соответствующие экраны админки */
  K.SECTIONS = {
    hero: { name: 'Первый экран', icon: 'house', view: 'hero', desc: 'Заголовок, кнопки записи, рейтинг' },
    marquee: { name: 'Бегущая строка', icon: 'sparkles', view: 'about', desc: 'Короткие фразы об услугах' },
    about: { name: 'О мастере', icon: 'user-round', view: 'about', desc: 'Фото, текст, цифры' },
    services: { name: 'Услуги и цены', icon: 'tag', view: 'services', desc: 'Прайс по категориям' },
    calculator: { name: 'Калькулятор стоимости', icon: 'wand-sparkles', view: 'services', desc: 'Считает цену по прайсу' },
    process: { name: 'Как проходит визит', icon: 'list-ordered', view: 'process', desc: 'Шаги и памятка' },
    gallery: { name: 'Работы мастера', icon: 'image', view: 'gallery', desc: 'Фото и «до и после»' },
    video: { name: 'Видео', icon: 'video', view: 'video', desc: 'Ролики из салона' },
    reviews: { name: 'Отзывы', icon: 'star', view: 'reviews', desc: 'Рейтинг и отзывы клиентов' },
    promos: { name: 'Акции', icon: 'percent', view: 'promos', desc: 'Видны, если есть действующие' },
    shop: { name: 'Зоотовары', icon: 'store', view: 'shop', desc: 'Магазин на Красной Армии' },
    faq: { name: 'Частые вопросы', icon: 'circle-help', view: 'faq', desc: 'Вопросы и ответы' },
    booking: { name: 'Онлайн-запись', icon: 'calendar-check', view: 'booking', desc: 'Форма заявки' },
    contacts: { name: 'Контакты и карта', icon: 'map-pin', view: 'contacts', desc: 'Адреса, часы, карта' }
  };

  /* ------------------------------------------------------------------
     Экран «Обзор»
     ------------------------------------------------------------------ */
  function greeting() {
    var hh = L.time.parts().hh;
    if (hh >= 5 && hh < 12) return 'Доброе утро';
    if (hh >= 12 && hh < 18) return 'Добрый день';
    if (hh >= 18 && hh < 23) return 'Добрый вечер';
    return 'Доброй ночи';
  }
  function todayLine(c) {
    var p = L.time.parts(), s = '';
    try {
      s = new Date(p.iso + 'T12:00:00+07:00').toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', timeZone: L.config.tzName });
      s = s.charAt(0).toUpperCase() + s.slice(1);
    } catch (e) { s = p.iso; }
    var locs = (c && c.locations) || [];
    var salon = locs.filter(function (l) { return l && l.id === 'salon'; })[0] || locs[0];
    var st = salon ? L.time.status(salon) : null;
    return { date: s, status: st && st.text ? 'Салон: ' + st.text.charAt(0).toLowerCase() + st.text.slice(1) + '.' : '', open: st && st.open };
  }

  function safe(p) { return p.then(function (j) { return j; }, function () { return null; }); }

  /* Все места с draft:true → [{path, label, view, icon, preview}] */
  function collectDrafts(c) {
    var out = [];
    function walk(o, path) {
      if (Array.isArray(o)) { o.forEach(function (x, i) { walk(x, path ? path + '.' + i : String(i)); }); return; }
      if (!o || typeof o !== 'object') return;
      if (o.draft === true) out.push(describe(path, o));
      Object.keys(o).forEach(function (k) { if (o[k] && typeof o[k] === 'object') walk(o[k], path ? path + '.' + k : k); });
    }
    walk(c, '');
    return out;
  }
  function describe(path, o) {
    var m;
    if ((m = path.match(/^services\.categories\.\d+\.items\.\d+$/))) return { path: path, icon: 'tag', view: 'services', name: o.name || 'услуга', label: 'Цена: ' + (o.name || 'услуга'), detail: L.fmt.price(o) };
    if (path === 'about') return { path: path, icon: 'user-round', view: 'about', label: 'Текст о мастере', detail: String(o.text || '').slice(0, 70) + '…' };
    if (/^faq\.items\.\d+$/.test(path)) return { path: path, icon: 'circle-help', view: 'faq', label: 'Вопрос: ' + (o.q || ''), detail: String(o.a || '').slice(0, 70) };
    if (/^promos\.items\.\d+$/.test(path)) return { path: path, icon: 'percent', view: 'promos', label: 'Акция: ' + (o.title || ''), detail: o.text || '' };
    if (/^shop\.categories\.\d+$/.test(path)) return { path: path, icon: 'store', view: 'shop', label: 'Зоотовары: ' + (o.title || ''), detail: o.text || '' };
    if (path === 'legal') return { path: path, icon: 'scroll-text', view: 'legal', label: 'Юридическая информация', detail: 'ИНН, ОГРНИП и данные ИП' };
    var top = path.split('.')[0], sec = K.SECTIONS[top];
    return { path: path, icon: (sec && sec.icon) || 'circle-dot', view: (sec && sec.view) || 'dashboard', label: (sec ? sec.name : 'Раздел') + (o.title || o.name ? ': ' + (o.title || o.name) : ''), detail: '' };
  }

  function bookingsByDay(items) {
    var today = L.time.parts().iso, days = [];
    for (var i = 13; i >= 0; i--) days.push({ iso: L.time.addDays(today, -i).iso, n: 0 });
    var idx = {}; days.forEach(function (d, i) { idx[d.iso] = i; });
    (items || []).forEach(function (b) {
      if (!b || !b.createdAt) return;
      var iso = L.time.parts(new Date(b.createdAt)).iso;
      if (idx[iso] != null) days[idx[iso]].n++;
    });
    return days;
  }
  function shortDate(iso) {
    try { return new Date(iso + 'T12:00:00+07:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', timeZone: L.config.tzName }).replace('.', ''); }
    catch (e) { return iso.slice(5); }
  }
  function sparkline(days) {
    var W = 320, H = 96, pad = 8, max = Math.max(1, Math.max.apply(null, days.map(function (d) { return d.n; })));
    var pts = days.map(function (d, i) { return [pad + i * (W - pad * 2) / (days.length - 1), H - pad - (d.n / max) * (H - pad * 2 - 8)]; });
    var line = 'M' + pts.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' L');
    // сглаживание: кривые Безье по средним точкам
    var smooth = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
    for (var i = 1; i < pts.length; i++) {
      var p0 = pts[i - 1], p1 = pts[i], cx = (p0[0] + p1[0]) / 2;
      smooth += ' C' + cx.toFixed(1) + ' ' + p0[1].toFixed(1) + ' ' + cx.toFixed(1) + ' ' + p1[1].toFixed(1) + ' ' + p1[0].toFixed(1) + ' ' + p1[1].toFixed(1);
    }
    var area = smooth + ' L' + pts[pts.length - 1][0].toFixed(1) + ' ' + (H - pad) + ' L' + pts[0][0].toFixed(1) + ' ' + (H - pad) + ' Z';
    var total = days.reduce(function (s, d) { return s + d.n; }, 0);
    var best = days.reduce(function (b, d) { return d.n > b.n ? d : b; }, days[0]);
    var gid = 'va-g-' + Math.random().toString(36).slice(2, 7);
    var dots = pts.map(function (p, i) {
      return '<circle class="va-spark__dot' + (i === pts.length - 1 ? ' is-last' : '') + '" cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="' + (i === pts.length - 1 ? 4.5 : 2.6) + '" style="--i:' + i + '"><title>' + esc(shortDate(days[i].iso)) + ': ' + days[i].n + '</title></circle>';
    }).join('');
    var label = 'Заявки за 14 дней: всего ' + total + (total ? ', больше всего ' + best.n + ' — ' + shortDate(best.iso) : '');
    void line;
    return '<svg class="va-spark" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(label) + '" preserveAspectRatio="none">' +
      '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--c-accent)" stop-opacity=".28"/><stop offset="1" stop-color="var(--c-accent)" stop-opacity="0"/></linearGradient></defs>' +
      '<line class="va-spark__base" x1="' + pad + '" x2="' + (W - pad) + '" y1="' + (H - pad) + '" y2="' + (H - pad) + '"/>' +
      '<path class="va-spark__area" d="' + area + '" fill="url(#' + gid + ')"/>' +
      '<path class="va-spark__line" d="' + smooth + '" pathLength="1"/>' + dots + '</svg>';
  }

  function ring(pct) {
    var r = 52, c = 2 * Math.PI * r;
    return '<svg class="va-ring" viewBox="0 0 120 120" aria-hidden="true">' +
      '<circle class="va-ring__track" cx="60" cy="60" r="' + r + '"/>' +
      '<circle class="va-ring__bar" cx="60" cy="60" r="' + r + '" style="--c:' + c.toFixed(2) + ';--p:' + pct + '"/></svg>';
  }

  function buildDashboard(v) {
    var A = window.Admin, c = A.content || {};
    var t = todayLine(c);
    var name = (A.get('about.signature') || 'Кристина').trim() || 'Кристина';
    var body = K.page(v.container, { title: 'Обзор', lead: 'Главное о сайте и заявках на сегодня.' });
    var dash = h('div', { class: 'va-dash' });
    body.appendChild(dash);

    /* Приветствие */
    var hello = h('section', { class: 'va-card va-hello' },
      h('div', { class: 'va-hello__bubbles', 'aria-hidden': 'true', html: '<i></i><i></i><i></i><i></i><i></i>' }),
      h('div', { class: 'va-hello__text' },
        h('p', { class: 'va-hello__date', text: t.date }),
        h('h2', { class: 'va-hello__title', text: greeting() + ', ' + name }),
        t.status ? h('p', { class: 'va-hello__status' + (t.open ? ' is-open' : ''), html: '<span class="va-dot" aria-hidden="true"></span>' + esc(t.status) }) : null));
    dash.appendChild(hello);

    /* Карточки-показатели */
    function stat(id, icon, title, view) {
      var num = h('span', { class: 'va-stat__num', text: '…' });
      var sub = h('span', { class: 'va-stat__sub', text: 'загружаем' });
      var b = h('button', { type: 'button', class: 'va-card va-stat va-stat--' + id, 'aria-label': title },
        h('span', { class: 'va-stat__icon', html: K.icon(icon) }),
        h('span', { class: 'va-stat__body' }, h('span', { class: 'va-stat__title', text: title }), num, sub),
        h('span', { class: 'va-stat__go', html: K.icon('arrow-right') }));
      b.addEventListener('click', function () { K.go(view); });
      b.num = num; b.sub = sub;
      return b;
    }
    var sBook = stat('book', 'inbox', 'Новые заявки', 'bookings');
    var sRev = stat('rev', 'star', 'Отзывы на модерации', 'reviews');
    var sMed = stat('med', 'images', 'Фото и видео', 'media');
    var stats = h('div', { class: 'va-stats' }, sBook, sRev, sMed);
    dash.appendChild(stats);

    /* График + готовность */
    var chartBody = h('div', { class: 'va-chart__plot', html: '<div class="va-skel" style="height:96px"></div>' });
    var chartTotal = h('p', { class: 'va-chart__total', text: '' });
    var chart = h('section', { class: 'va-card va-chart' },
      h('header', { class: 'va-card__head' }, h('h2', { class: 'va-card__title', text: 'Заявки за 14 дней' }), chartTotal),
      chartBody,
      h('div', { class: 'va-chart__axis' }, h('span', { text: shortDate(L.time.addDays(L.time.parts().iso, -13).iso) }), h('span', { text: 'сегодня' })));

    var ringBox = h('div', { class: 'va-ready__ring', html: ring(0) + '<span class="va-ready__pct">0%</span>' });
    var readyList = h('ul', { class: 'va-ready__list', role: 'list' });
    var readyTitle = h('h2', { class: 'va-card__title', text: 'Сайт готов к запуску' });
    var readySub = h('p', { class: 'va-ready__sub', text: 'Проверяем…' });
    var ready = h('section', { class: 'va-card va-ready' },
      h('div', { class: 'va-ready__top' }, ringBox, h('div', null, readyTitle, readySub)), readyList);
    var leftCol = h('div', { class: 'va-col' }, chart);
    dash.appendChild(h('div', { class: 'va-split' }, leftCol, ready));

    /* Быстрые действия */
    var nyOn = (A.get('newYear.mode') || 'button') !== 'off';
    function qa(icon, title, text, onClick, cls) {
      var b = h('button', { type: 'button', class: 'va-qa' + (cls ? ' ' + cls : '') },
        h('span', { class: 'va-qa__icon', html: K.icon(icon) }),
        h('span', { class: 'va-qa__text' }, h('span', { class: 'va-qa__title', text: title }), h('span', { class: 'va-qa__desc', text: text })));
      b.addEventListener('click', onClick);
      return b;
    }
    leftCol.appendChild(h('section', { class: 'va-card va-quick' },
      h('header', { class: 'va-card__head' }, h('h2', { class: 'va-card__title', text: 'Быстрые действия' })),
      h('div', { class: 'va-quick__grid' },
        qa('camera', 'Добавить фото', 'Загрузить с телефона или компьютера', function () { K.go('media'); }),
        qa('tag', 'Изменить цены', 'Прайс по собакам, кошкам и процедурам', function () { K.go('services'); }),
        qa('snowflake', nyOn ? 'Новогодний режим' : 'Включить новогодний режим', nyOn ? 'Снег, гирлянда и праздничные акции' : 'Снег и гирлянда на сайте', function () { K.go('newyear'); }, 'va-qa--ny'),
        qa('external-link', 'Открыть сайт', 'Посмотреть, как его видят клиенты', function () { K.openSite(''); }))));

    /* Что проверить (черновики) */
    var draftsBox = h('section', { class: 'va-card va-drafts' });
    dash.appendChild(draftsBox);
    function drawDrafts() {
      var list = collectDrafts(A.content || {});
      draftsBox.innerHTML = '';
      draftsBox.appendChild(h('header', { class: 'va-card__head' },
        h('h2', { class: 'va-card__title', html: 'Что проверить ' + (list.length ? '<span class="va-count">' + list.length + '</span>' : '') }),
        h('p', { class: 'va-card__lead', text: list.length ? 'Эти тексты и цены придуманы, чтобы показать, как будет выглядеть сайт. Проверьте их: пометка снимется сама, когда вы что-то измените, или нажмите «Всё верно».' : 'Все тексты и цены проверены. Отлично!' })));
      if (!list.length) { draftsBox.appendChild(h('div', { class: 'va-drafts__done', html: K.icon('badge-check') + '<span>Проверять нечего</span>' })); return; }
      var ul = h('ul', { class: 'va-drafts__list', role: 'list' });
      var svc = list.filter(function (d) { return d.view === 'services'; });
      var rows = list;
      if (svc.length > 2) {
        rows = [{
          group: true, icon: 'tag', view: 'services', paths: svc.map(function (d) { return d.path; }),
          label: 'Цены в прайсе: ' + svc.length + ' ' + L.fmt.plural(svc.length, ['позиция', 'позиции', 'позиций']),
          detail: svc.slice(0, 3).map(function (d) { return d.name; }).join(', ') + (svc.length > 3 ? ' и другие' : '')
        }].concat(list.filter(function (d) { return d.view !== 'services'; }));
      }
      rows.forEach(function (d, i) {
        var ok = h('button', { type: 'button', class: 'va-iconbtn va-iconbtn--ok', 'aria-label': (d.group ? 'Все цены верны: ' : 'Всё верно: ') + d.label, title: d.group ? 'Все цены верны' : 'Всё верно', html: K.icon(d.group ? 'check-check' : 'check') });
        ok.addEventListener('click', function () {
          function mark(paths) {
            paths.forEach(function (p) { A.set(p + '.draft', false); });
            li.classList.add('is-leaving');
            setTimeout(drawDrafts, L.motion.ok ? 320 : 0);
            K.toast(paths.length > 1 ? 'Цены отмечены как проверенные. Сохраните изменения, чтобы обновить сайт.' : 'Отмечено как проверенное. Сохраните изменения, чтобы обновить сайт.', 'success');
          }
          if (!d.group) { mark([d.path]); return; }
          var ask = A.ui && A.ui.confirm ? A.ui.confirm({ title: 'Все цены верны?', text: 'Отметьте так, только если сверили каждую из ' + d.paths.length + ' позиций со своим прайсом. Поправить цену можно в разделе «Услуги и цены».', ok: 'Да, все верны', cancel: 'Проверить по одной' }) : Promise.resolve(true);
          ask.then(function (yes) { if (yes) mark(d.paths); else K.go('services'); });
        });
        var open = h('button', { type: 'button', class: 'va-drafts__open' },
          h('span', { class: 'va-drafts__icon', html: K.icon(d.icon) }),
          h('span', { class: 'va-drafts__text' }, h('span', { class: 'va-drafts__label', text: d.label }), d.detail ? h('span', { class: 'va-drafts__detail', text: d.detail }) : null),
          h('span', { class: 'va-drafts__go', html: K.icon('chevron-right') }));
        open.addEventListener('click', function () { K.go(d.view); });
        var li = K.vars(h('li', { class: 'va-drafts__item' }, open, ok), { '--i': Math.min(i, 12) });
        ul.appendChild(li);
      });
      draftsBox.appendChild(ul);
    }
    drawDrafts();

    /* Последние заявки */
    var recent = h('section', { class: 'va-card va-recent' },
      h('header', { class: 'va-card__head' }, h('h2', { class: 'va-card__title', text: 'Последние заявки' }), K.goBtn('Все заявки', 'bookings', 'inbox')));
    var recentList = h('div', { class: 'va-recent__list', html: '<div class="va-skel"></div><div class="va-skel"></div>' });
    recent.appendChild(recentList);
    leftCol.appendChild(recent);

    /* Данные с сервера (или демо) */
    var api = function (m, e) { return A.api ? safe(A.api(m, e)) : Promise.resolve(null); };
    Promise.all([
      api('GET', 'bookings.php'), api('GET', 'reviews.php'), api('GET', 'media.php'),
      api('GET', 'settings.php'), api('GET', 'auth.php?action=status')
    ]).then(function (r) {
      if (!v.container.isConnected) return;
      var bookings = r[0] && Array.isArray(r[0].items) ? r[0].items : null;
      var reviews = r[1] && Array.isArray(r[1].items) ? r[1].items : null;
      var media = r[2] && Array.isArray(r[2].items) ? r[2].items : null;
      var settings = r[3] && r[3].settings ? r[3].settings : null;
      var auth = r[4] || null;

      /* показатели */
      if (bookings) {
        var nNew = bookings.filter(function (b) { return (b.status || 'new') === 'new'; }).length;
        var weekAgo = Date.now() - 7 * 86400000;
        var nWeek = bookings.filter(function (b) { return b.createdAt && new Date(b.createdAt).getTime() >= weekAgo; }).length;
        K.countUp(sBook.num, nNew);
        sBook.sub.textContent = 'за неделю: ' + nWeek;
        if (nNew) sBook.classList.add('is-hot');
      } else { sBook.num.textContent = '—'; sBook.sub.textContent = 'не удалось загрузить'; }
      if (reviews) {
        var nPend = reviews.filter(function (x) { return !x.status || x.status === 'pending'; }).length;
        K.countUp(sRev.num, nPend);
        sRev.sub.textContent = nPend ? 'ждут вашего решения' : 'новых нет';
        if (nPend) sRev.classList.add('is-hot');
      } else { sRev.num.textContent = '—'; sRev.sub.textContent = 'не удалось загрузить'; }
      if (media) {
        var nImg = media.filter(function (m) { return m.type === 'image'; }).length, nVid = media.filter(function (m) { return m.type === 'video'; }).length;
        K.countUp(sMed.num, media.length);
        sMed.sub.textContent = nImg + ' ' + L.fmt.plural(nImg, ['фото', 'фото', 'фото']) + ', ' + nVid + ' ' + L.fmt.plural(nVid, ['видео', 'видео', 'видео']);
      } else { sMed.num.textContent = '—'; sMed.sub.textContent = 'не удалось загрузить'; }

      /* график */
      var days = bookingsByDay(bookings || []);
      var total = days.reduce(function (s, d) { return s + d.n; }, 0);
      chartBody.innerHTML = sparkline(days);
      chartTotal.textContent = total ? total + ' ' + L.fmt.plural(total, ['заявка', 'заявки', 'заявок']) : 'пока пусто';
      chartBody.classList.toggle('is-empty', !total);
      if (!total) chartBody.appendChild(h('p', { class: 'va-chart__empty', html: K.icon('bubbles') + '<span>Заявки появятся здесь, как только клиенты начнут записываться через сайт.</span>' }));
      requestAnimationFrame(function () { chart.classList.add('is-drawn'); });

      /* последние заявки */
      recentList.innerHTML = '';
      var latest = (bookings || []).slice().sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); }).slice(0, 3);
      if (!latest.length) {
        recentList.appendChild(h('p', { class: 'va-muted', text: bookings ? 'Заявок пока нет. Проверьте форму записи на сайте: отправьте тестовую заявку и посмотрите, как она появится здесь.' : 'Не удалось загрузить заявки.' }));
      } else latest.forEach(function (b) {
        var when = [b.date ? L.fmt.date(b.date, { year: undefined }) : '', b.time || ''].filter(Boolean).join(', ');
        var row = h('button', { type: 'button', class: 'va-recent__item' },
          h('span', { class: 'va-recent__avatar', text: String(b.name || '?').trim().charAt(0).toUpperCase() }),
          h('span', { class: 'va-recent__main' },
            h('span', { class: 'va-recent__name', text: (b.name || 'Без имени') + (b.pet ? ', ' + String(b.pet).toLowerCase() : '') }),
            h('span', { class: 'va-recent__meta', text: [b.serviceName || 'услуга не выбрана', when].filter(Boolean).join('. ') })),
          h('span', { class: 'va-recent__ago', text: K.timeAgo(b.createdAt) }),
          (b.status || 'new') === 'new' ? h('span', { class: 'badge', text: 'новая' }) : null);
        row.addEventListener('click', function () { K.go('bookings'); });
        recentList.appendChild(row);
      });

      /* готовность */
      var cc = A.content || {};
      var legalMissing = L.legal.missing(cc.legal);
      var svcDrafts = 0;
      ((cc.services && cc.services.categories) || []).forEach(function (cat) { (cat.items || []).forEach(function (it) { if (it && it.draft) svcDrafts++; }); });
      var galleryN = ((cc.gallery && cc.gallery.items) || []).filter(function (g) { return g && g.src; }).length;
      var videoN = ((cc.video && cc.video.items) || []).filter(function (x) { return x && x.src; }).length;
      var realReviews = ((cc.reviews && cc.reviews.items) || []).filter(function (x) { return x && !x.sample; }).length;
      var notify = null;
      if (settings && settings.notify) {
        var n = settings.notify;
        notify = !!((n.email && n.email.enabled && n.email.to) || (n.telegram && n.telegram.enabled && n.telegram.token && n.telegram.chatId) || (n.max && n.max.enabled && n.max.token && n.max.chatId));
      }
      var locs0 = (cc.locations || [])[0] || {};
      var hasSchedule = !!(locs0.schedule && Object.keys(locs0.schedule).some(function (k) { return L.time.range(locs0.schedule[k]); }));
      var checks = [
        { ok: !!(cc.contacts && cc.contacts.phone && locs0.address), title: 'Телефон и адрес', text: (cc.contacts && cc.contacts.phone && locs0.address) ? 'Клиенты смогут позвонить и приехать' : 'Укажите в «Контактах и часах»', view: 'contacts' },
        { ok: hasSchedule, title: 'Часы работы', text: hasSchedule ? 'По ним сайт предлагает время записи' : 'Без часов клиент не выберет время', view: 'contacts' },
        { ok: !legalMissing.length, title: 'ИНН и ОГРНИП', text: legalMissing.length ? 'Закон требует указать их на сайте' : 'Указаны в подвале и документах', view: 'legal' },
        { ok: svcDrafts === 0, title: 'Цены проверены', text: svcDrafts ? 'Осталось проверить: ' + svcDrafts : 'Прайс актуален', view: 'services' },
        { ok: !(cc.about && cc.about.draft), title: 'Текст о мастере', text: (cc.about && cc.about.draft) ? 'Прочитайте и поправьте под себя' : 'Проверен', view: 'about' },
        { ok: !!(cc.about && cc.about.photo), title: 'Фото мастера', text: (cc.about && cc.about.photo) ? 'Загружено' : 'Клиентам важно видеть, кто будет стричь питомца', view: 'about' },
        { ok: galleryN >= 3, title: 'Фото работ', text: galleryN >= 3 ? 'Загружено: ' + galleryN : 'Загрузите хотя бы 3 (сейчас ' + galleryN + ')', view: 'gallery' },
        { ok: videoN >= 1, title: 'Видео', text: videoN ? 'Роликов: ' + videoN : 'Добавьте хотя бы один ролик', view: 'video' },
        { ok: realReviews >= 1, title: 'Настоящие отзывы', text: realReviews ? 'Опубликовано: ' + realReviews : 'Сейчас на сайте образцы', view: 'reviews' },
        { ok: notify, unknown: notify === null, title: 'Уведомления о заявках', text: notify ? 'Настроены' : (notify === null ? 'Не удалось проверить' : 'Почта, Telegram или MAX'), view: 'settings' },
        { ok: !!(cc.seo && cc.seo.siteUrl), title: 'Адрес сайта', text: (cc.seo && cc.seo.siteUrl) ? cc.seo.siteUrl : 'Нужен для ссылок в соцсетях', view: 'seo' }
      ];
      if (A.mode !== 'demo') {
        var must = auth ? !!auth.mustChangePassword : (A.user ? !!A.user.mustChangePassword : null);
        checks.splice(checks.length - 1, 0, { ok: must === false, unknown: must === null, title: 'Пароль сменён', text: must === false ? 'Используется ваш пароль' : 'Замените пароль по умолчанию', view: 'settings' });
      }
      var counted = checks.filter(function (x) { return !x.unknown; });
      var done = counted.filter(function (x) { return x.ok; }).length;
      var pct = counted.length ? Math.round(done / counted.length * 100) : 0;
      ringBox.innerHTML = ring(L.motion.ok ? 0 : pct) + '<span class="va-ready__pct">' + (L.motion.ok ? 0 : pct) + '%</span>';
      var pctEl = ringBox.querySelector('.va-ready__pct'), bar = ringBox.querySelector('.va-ring__bar');
      requestAnimationFrame(function () { requestAnimationFrame(function () { if (bar) bar.style.setProperty('--p', pct); }); });
      if (L.motion.ok) {
        var st = performance.now();
        (function tick(now) { var tt = Math.min(1, (now - st) / 1100), e = 1 - Math.pow(1 - tt, 3); pctEl.textContent = Math.round(pct * e) + '%'; if (tt < 1 && pctEl.isConnected) requestAnimationFrame(tick); })(st);
      }
      readyTitle.textContent = pct >= 100 ? 'Сайт полностью готов' : 'Сайт готов на ' + pct + '%';
      readySub.textContent = pct >= 100 ? 'Можно рассказывать клиентам!' : 'Осталось шагов: ' + (counted.length - done);
      ready.classList.toggle('is-complete', pct >= 100);
      readyList.innerHTML = '';
      checks.slice().sort(function (a, b) { return (a.ok ? 1 : 0) - (b.ok ? 1 : 0); }).forEach(function (x, i) {
        var li = h('li', { class: 'va-ready__item' + (x.ok ? ' is-ok' : '') + (x.unknown ? ' is-unknown' : '') },
          h('span', { class: 'va-ready__mark', html: K.icon(x.ok ? 'circle-check' : x.unknown ? 'circle-help' : 'circle-dot') }),
          h('span', { class: 'va-ready__txt' }, h('span', { class: 'va-ready__t', text: x.title }), h('span', { class: 'va-ready__d', text: x.text })));
        if (!x.ok) {
          var fix = h('button', { type: 'button', class: 'btn btn--sm btn--soft va-ready__fix', html: '<span>Исправить</span>', 'aria-label': 'Исправить: ' + x.title });
          fix.addEventListener('click', function () { K.go(x.view); });
          li.appendChild(fix);
        }
        K.vars(li, { '--i': i });
        readyList.appendChild(li);
      });
      if (pct >= 100 && A.ui && A.ui.confetti && !sessionStorage.getItem('lilu:va-ready-confetti')) {
        try { sessionStorage.setItem('lilu:va-ready-confetti', '1'); } catch (e) {}
        var rr = ringBox.getBoundingClientRect(); A.ui.confetti(rr.left + rr.width / 2, rr.top + rr.height / 2);
      }
    });

    /* Обновлять список проверки при изменениях */
    v.watch(L.debounce(function () { if (v.container.isConnected) drawDrafts(); }, 250));
  }

  function register() {
    window.Admin.view('dashboard', {
      title: 'Обзор', icon: 'layout-dashboard', group: 'main', order: 1,
      render: function (container, ctx) { return K.mount(container, ctx, buildDashboard); }
    });
  }
  if (window.Admin && window.Admin.view) register();
  else document.addEventListener('DOMContentLoaded', function () { if (window.Admin && window.Admin.view) register(); });
})();
