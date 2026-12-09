/* ЛиЛу, админка — экран «Частые вопросы» (content.faq) */
(function () {
  'use strict';

  function build(v) {
    var K = window.AdminViewsA;
    var body = K.page(v.container, {
      title: 'Частые вопросы',
      lead: 'Ответы на то, что клиенты спрашивают по телефону. Чем больше ответов на сайте, тем меньше звонков с одними и теми же вопросами.'
    });

    body.appendChild(K.group({ title: 'Раздел', icon: 'type' },
      K.f('text', { path: 'faq.title', label: 'Заголовок раздела', maxlength: 60 })
    ));

    body.appendChild(K.group({ title: 'Вопросы и ответы', icon: 'circle-help', hint: 'Отвечайте коротко и по делу. Самые частые вопросы ставьте наверх, перетаскивая их.' },
      K.f('list', {
        path: 'faq.items', label: 'Вопросы', addText: 'Добавить вопрос', max: 30, sortable: true, collapsed: true,
        itemTitle: function (x) { return (x && x.q) || 'Новый вопрос'; },
        newItem: function () { return { q: '', a: '' }; },
        render: function (p) {
          return [
            K.f('text', { path: p + '.q', label: 'Вопрос', maxlength: 140, placeholder: 'Можно ли остаться рядом с питомцем?' }),
            K.f('textarea', { path: p + '.a', label: 'Ответ', rows: 4, maxlength: 900 })
          ];
        }
      })
    ));
  }

  function register() {
    window.Admin.view('faq', {
      title: 'Частые вопросы', icon: 'circle-help', group: 'site', order: 70, anchor: '#voprosy',
      render: function (container, ctx) { return window.AdminViewsA.mount(container, ctx, build); }
    });
  }
  if (window.Admin && window.Admin.view) register();
  else document.addEventListener('DOMContentLoaded', function () { if (window.Admin && window.Admin.view) register(); });
})();
