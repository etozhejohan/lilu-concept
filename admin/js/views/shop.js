/* ЛиЛу, админка — экран «Зоотовары» (content.shop) */
(function () {
  'use strict';

  function build(v) {
    var A = window.Admin, K = window.AdminViewsA;
    var body = K.page(v.container, {
      title: 'Зоотовары',
      lead: 'Раздел о магазине: что в нём продаётся и где он находится. Адрес и часы работы берутся из «Контактов и часов».'
    });

    var locs = (A.get('locations') || []).map(function (l) { return { value: l.id, label: (l.kind || l.title || 'Адрес') + ': ' + (l.address || '') }; });

    body.appendChild(K.group({ title: 'Текст и фото', icon: 'store' },
      K.f('text', { path: 'shop.title', label: 'Заголовок раздела', maxlength: 60 }),
      K.f('textarea', { path: 'shop.lead', label: 'Текст', rows: 3, maxlength: 300 }),
      K.f('media', { path: 'shop.photo', accept: 'image', label: 'Фото магазина', hint: 'Витрина или полки с товарами. Если не загрузить, будет красивая заглушка.' }),
      K.f('text', { path: 'shop.cta', label: 'Текст кнопки', maxlength: 30, placeholder: 'Уточнить наличие', hint: 'Кнопка предлагает позвонить или написать в мессенджер.' })
    ));

    body.appendChild(K.group({ title: 'Адрес магазина', icon: 'map-pin' },
      locs.length ? K.f('select', { path: 'shop.locationId', label: 'Какой адрес показать', options: locs }) : K.note('Сначала добавьте адрес в «Контактах и часах».', { tone: 'warn' }),
      K.goBtn('Изменить адрес и часы', 'contacts', 'clock')
    ));

    body.appendChild(K.group({ title: 'Что есть в магазине', icon: 'shopping-bag', hint: 'Категории товаров с иконками. Хватит трёх-четырёх.' },
      K.f('list', {
        path: 'shop.categories', label: 'Категории', addText: 'Добавить категорию', max: 8, sortable: true, collapsed: true,
        itemTitle: function (x) { return (x && x.title) || 'Новая категория'; },
        newItem: function () { return { icon: 'package', title: '', text: '' }; },
        render: function (p) {
          return [
            K.iconField({ path: p + '.icon', label: 'Иконка' }),
            K.f('text', { path: p + '.title', label: 'Название', maxlength: 40, placeholder: 'Корма и лакомства' }),
            K.f('textarea', { path: p + '.text', label: 'Пояснение', rows: 2, maxlength: 140 })
          ];
        }
      })
    ));
  }

  function register() {
    window.Admin.view('shop', {
      title: 'Зоотовары', icon: 'store', group: 'site', order: 65, anchor: '#zootovary',
      render: function (container, ctx) { return window.AdminViewsA.mount(container, ctx, build); }
    });
  }
  if (window.Admin && window.Admin.view) register();
  else document.addEventListener('DOMContentLoaded', function () { if (window.Admin && window.Admin.view) register(); });
})();
