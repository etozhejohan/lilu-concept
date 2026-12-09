/* ЛиЛу, админка — экран «Акции» (content.promos) */
(function () {
  'use strict';

  function untilText(iso) {
    if (!iso) return '';
    var L = window.Lilu, today = L.time.parts().iso;
    if (iso < today) return 'закончилась';
    return 'до ' + L.fmt.date(iso, { year: undefined });
  }

  function build(v) {
    var A = window.Admin, K = window.AdminViewsA, h = K.h;
    var body = K.page(v.container, {
      title: 'Акции',
      lead: 'Раздел «Акции» появляется на сайте сам, когда есть хотя бы одна включённая акция с неистёкшим сроком.'
    });

    var status = K.live('va-promo-status');
    function syncStatus() {
      var items = A.get('promos.items') || [], today = window.Lilu.time.parts().iso;
      var live = items.filter(function (p) { return p && p.enabled && (!p.until || p.until >= today); });
      var always = live.filter(function (p) { return !p.newYearOnly; }).length, ny = live.length - always;
      status.innerHTML = '';
      status.appendChild(h('span', { class: 'va-live__icon', html: K.icon(live.length ? 'circle-check' : 'circle-dot') }));
      status.appendChild(document.createTextNode(
        !live.length ? 'Сейчас на сайте нет действующих акций, поэтому раздел скрыт.' :
        'Действуют: ' + always + ' ' + window.Lilu.fmt.plural(always, ['акция', 'акции', 'акций']) + ' всегда' +
        (ny ? ' и ' + ny + ' — только в новогоднем режиме.' : '.')));
      status.classList.toggle('is-on', !!live.length);
    }
    syncStatus();
    v.watch(window.Lilu.debounce(syncStatus, 150));

    body.appendChild(K.group({ title: 'Раздел', icon: 'percent' },
      K.f('text', { path: 'promos.title', label: 'Заголовок раздела', maxlength: 40 }),
      status
    ));

    body.appendChild(K.group({ title: 'Акции', icon: 'gift', hint: 'Акция «только в новогоднем режиме» видна, когда на сайте идёт снег. Срок действия можно не указывать.' },
      K.f('list', {
        path: 'promos.items', label: 'Список акций', addText: 'Добавить акцию', max: 12, sortable: true, collapsed: true,
        itemTitle: function (x) {
          if (!x) return 'Акция';
          var bits = [];
          if (!x.enabled) bits.push('выключена');
          else if (x.until) bits.push(untilText(x.until));
          if (x.newYearOnly) bits.push('новогодняя');
          return (x.title || 'Новая акция') + (bits.length ? ' (' + bits.join(', ') + ')' : '');
        },
        newItem: function () { return { id: A.uid ? A.uid('p') : 'p-' + Date.now(), title: '', text: '', badge: '', until: '', enabled: true, newYearOnly: false }; },
        render: function (p) {
          return [
            K.f('toggle', { path: p + '.enabled', label: 'Показывать на сайте' }),
            K.f('text', { path: p + '.title', label: 'Название', maxlength: 60, placeholder: 'Скидка на первый визит' }),
            K.f('textarea', { path: p + '.text', label: 'Условия', rows: 3, maxlength: 300, hint: 'Напишите честно и конкретно: на что действует и для кого.' }),
            K.row(
              K.f('text', { path: p + '.badge', label: 'Метка', maxlength: 24, placeholder: 'Декабрь', hint: 'Короткое слово на ярлычке.' }),
              K.f('date', { path: p + '.until', label: 'Действует до', hint: 'Пусто — без срока.' })
            ),
            K.f('toggle', { path: p + '.newYearOnly', label: 'Только в новогоднем режиме', hint: 'Акция появится вместе со снегом и подарками.' })
          ];
        }
      })
    ));

    body.appendChild(K.note('Чтобы акция работала на запись, на её карточке на сайте есть кнопка «Записаться» — в заявке будет указано название акции.', { tone: 'info', icon: 'calendar-check' }));
  }

  function register() {
    window.Admin.view('promos', {
      title: 'Акции', icon: 'percent', group: 'site', order: 60, anchor: '#akcii',
      render: function (container, ctx) { return window.AdminViewsA.mount(container, ctx, build); }
    });
  }
  if (window.Admin && window.Admin.view) register();
  else document.addEventListener('DOMContentLoaded', function () { if (window.Admin && window.Admin.view) register(); });
})();
