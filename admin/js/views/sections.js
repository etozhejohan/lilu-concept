/* ЛиЛу, админка — экран «Разделы сайта»: порядок (sections.order) и видимость (sections.hidden) */
(function () {
  'use strict';

  function build(v) {
    var A = window.Admin, K = window.AdminViewsA, L = window.Lilu, h = K.h;
    var DEF = (window.LILU_DEFAULT && window.LILU_DEFAULT.sections && window.LILU_DEFAULT.sections.order) || Object.keys(K.SECTIONS);

    function order() {
      var seen = {}, o = (A.get('sections.order') || []).filter(function (id) { return typeof id === 'string' && !seen[id] && (seen[id] = true); });
      DEF.forEach(function (id) { if (!seen[id]) { o.push(id); seen[id] = true; } });  /* новые разделы — в конец */
      return o;
    }
    function hidden() { var x = A.get('sections.hidden'); return Array.isArray(x) ? x.slice() : []; }

    var body = K.page(v.container, {
      title: 'Разделы сайта',
      lead: 'Порядок разделов на главной странице и что показывать. Перетащите раздел за ручку или используйте стрелки.'
    });

    var warn = h('div', { class: 'va-sort__warn', 'aria-live': 'polite' });
    var list = h('ol', { class: 'va-sort', role: 'list' });

    function syncWarn() {
      var hid = hidden(), msgs = [];
      if (hid.indexOf('booking') !== -1) msgs.push('Скрыта «Онлайн-запись»: клиенты смогут записаться только по телефону и в мессенджерах.');
      if (hid.indexOf('contacts') !== -1) msgs.push('Скрыты «Контакты и карта»: адрес останется только в подвале.');
      if (hid.indexOf('services') !== -1) msgs.push('Скрыты «Услуги и цены»: калькулятор тоже не сможет посчитать стоимость.');
      warn.innerHTML = '';
      msgs.forEach(function (m) { warn.appendChild(K.note(m, { tone: 'warn' })); });
    }

    function rects() { var r = {}; Array.prototype.forEach.call(list.children, function (li) { r[li.getAttribute('data-id')] = li.getBoundingClientRect().top; }); return r; }
    function flip(before) {
      if (!before || !L.motion.ok) return;
      Array.prototype.forEach.call(list.children, function (li) {
        var id = li.getAttribute('data-id'), was = before[id];
        if (was == null) return;
        var dy = was - li.getBoundingClientRect().top;
        if (!dy) return;
        li.style.transition = 'none';
        li.style.transform = 'translateY(' + dy + 'px)';
        requestAnimationFrame(function () {
          li.style.transition = 'transform .42s cubic-bezier(.22,1,.36,1)';
          li.style.transform = '';
        });
      });
    }
    function move(id, dir, focusSel) {
      var o = order(), i = o.indexOf(id), j = i + dir;
      if (i < 0 || j < 0 || j >= o.length) return;
      var before = rects();
      o.splice(j, 0, o.splice(i, 1)[0]);
      A.set('sections.order', o);
      draw();
      flip(before);
      var li = list.querySelector('[data-id="' + id + '"]');
      var btn = li && li.querySelector(focusSel);
      if (btn && !btn.disabled) btn.focus(); else if (li) { var any = li.querySelector('button:not([disabled])'); if (any) any.focus(); }
    }

    function draw() {
      var o = order(), hid = hidden();
      list.innerHTML = '';
      o.forEach(function (id, i) {
        var meta = K.SECTIONS[id] || { name: id, icon: 'circle-dot', view: null, desc: '' };
        var isHidden = hid.indexOf(id) !== -1;
        var li;
        var sw = K.switcher({
          checked: !isHidden, text: isHidden ? 'Скрыт' : 'Показан', label: 'Показывать раздел «' + meta.name + '»',
          onChange: function (on) {
            var x = hidden().filter(function (z) { return z !== id; });
            if (!on) x.push(id);
            A.set('sections.hidden', x);
            li.classList.toggle('is-hidden', !on);
            var t = li.querySelector('.va-switch__text'); if (t) t.textContent = on ? 'Показан' : 'Скрыт';
            syncWarn();
          }
        });
        var up = h('button', { type: 'button', class: 'va-iconbtn va-sort__up', 'aria-label': 'Поднять «' + meta.name + '»', html: K.icon('arrow-up'), disabled: i === 0 ? true : null });
        var down = h('button', { type: 'button', class: 'va-iconbtn va-sort__down', 'aria-label': 'Опустить «' + meta.name + '»', html: K.icon('arrow-down'), disabled: i === o.length - 1 ? true : null });
        up.addEventListener('click', function () { move(id, -1, '.va-sort__up'); });
        down.addEventListener('click', function () { move(id, 1, '.va-sort__down'); });
        var edit = meta.view ? h('button', { type: 'button', class: 'va-iconbtn', 'aria-label': 'Изменить раздел «' + meta.name + '»', title: 'Изменить', html: K.icon('pencil') }) : null;
        if (edit) edit.addEventListener('click', function () { K.go(meta.view); });
        li = h('li', { class: 'va-sort__item' + (isHidden ? ' is-hidden' : ''), 'data-id': id },
          h('span', { class: 'va-sort__handle', title: 'Перетащите', html: K.icon('grip-vertical') }),
          h('span', { class: 'va-sort__num', text: String(i + 1) }),
          h('span', { class: 'va-sort__icon', html: K.icon(meta.icon) }),
          h('span', { class: 'va-sort__text' }, h('span', { class: 'va-sort__name', text: meta.name }), meta.desc ? h('span', { class: 'va-sort__desc', text: meta.desc }) : null),
          h('span', { class: 'va-sort__tools' }, up, down, edit, sw));
        K.vars(li, { '--i': i });
        list.appendChild(li);
      });
      syncWarn();
    }
    draw();

    var sortable = null;
    if (window.Sortable) {
      sortable = window.Sortable.create(list, {
        handle: '.va-sort__handle', animation: L.motion.ok ? 220 : 0, easing: 'cubic-bezier(.22,1,.36,1)',
        ghostClass: 'is-ghost', chosenClass: 'is-chosen', dragClass: 'is-drag',
        onEnd: function () {
          var ids = Array.prototype.map.call(list.children, function (li) { return li.getAttribute('data-id'); });
          A.set('sections.order', ids);
          draw();
          K.toast('Порядок изменён. Сохраните, чтобы он появился на сайте.', 'info');
        }
      });
      v.cleanup(function () { try { sortable.destroy(); } catch (e) {} });
    }

    body.appendChild(K.group({ title: 'Главная страница', icon: 'layout-grid', hint: 'Шапка и подвал всегда на своих местах. Скрытый раздел не удаляется: включите его, и он вернётся со всем содержимым.' },
      h('div', { class: 'va-sort__frame' },
        h('div', { class: 'va-sort__cap', html: K.icon('menu') + '<span>Шапка сайта</span>' }),
        list,
        h('div', { class: 'va-sort__cap', html: K.icon('scroll-text') + '<span>Подвал с контактами и документами</span>' })),
      warn,
      h('div', { class: 'va-sort__reset' }, K.btn('Вернуть как было', {
        icon: 'rotate-ccw',
        onClick: function () {
          var go = function () {
            var before = rects();
            A.set('sections.order', DEF.slice());
            A.set('sections.hidden', []);
            draw(); flip(before);
            K.toast('Порядок и видимость разделов вернулись к исходным', 'success');
          };
          if (A.ui && A.ui.confirm) A.ui.confirm({ title: 'Вернуть исходный порядок?', text: 'Все разделы снова станут видимыми и встанут по местам, как было при запуске сайта.', ok: 'Вернуть', cancel: 'Отмена' }).then(function (ok) { if (ok) go(); });
          else go();
        }
      })))
    );

    body.appendChild(K.note('Раздел «Акции» появляется на сайте только тогда, когда есть действующая акция, даже если он включён здесь.', { tone: 'info', icon: 'percent' }));
  }

  function register() {
    window.Admin.view('sections', {
      title: 'Разделы сайта', icon: 'layout-grid', group: 'settings', order: 30,
      render: function (container, ctx) { return window.AdminViewsA.mount(container, ctx, build); }
    });
  }
  if (window.Admin && window.Admin.view) register();
  else document.addEventListener('DOMContentLoaded', function () { if (window.Admin && window.Admin.view) register(); });
})();
