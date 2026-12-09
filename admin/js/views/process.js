/* ЛиЛу, админка — экран «Как проходит визит» (content.process) */
(function () {
  'use strict';

  function build(v) {
    var K = window.AdminViewsA;
    var body = K.page(v.container, {
      title: 'Как проходит визит',
      lead: 'Шаги от записи до встречи с чистым питомцем и памятка для хозяев. Снимает волнение перед первым визитом.'
    });

    body.appendChild(K.group({ title: 'Заголовок', icon: 'type' },
      K.f('text', { path: 'process.title', label: 'Заголовок раздела', maxlength: 60 }),
      K.f('textarea', { path: 'process.lead', label: 'Вводный текст', rows: 2, maxlength: 200 })
    ));

    body.appendChild(K.group({ title: 'Шаги', icon: 'list-ordered', hint: 'На сайте шаги идут по порядку и нумеруются сами. Перетащите шаг, чтобы поменять порядок.' },
      K.f('list', {
        path: 'process.steps', label: 'Шаги визита', addText: 'Добавить шаг', max: 8, sortable: true, collapsed: true,
        itemTitle: function (s, i) { return (i + 1) + '. ' + ((s && s.title) || 'Новый шаг'); },
        newItem: function () { return { icon: 'sparkles', title: '', text: '' }; },
        render: function (p) {
          return [
            K.iconField({ path: p + '.icon', label: 'Иконка' }),
            K.f('text', { path: p + '.title', label: 'Название шага', maxlength: 40, placeholder: 'Мытьё и сушка' }),
            K.f('textarea', { path: p + '.text', label: 'Что происходит', rows: 2, maxlength: 200 })
          ];
        }
      })
    ));

    body.appendChild(K.group({ title: 'Как подготовить питомца', icon: 'clipboard-list', hint: 'Короткие советы для хозяев. На сайте их можно отмечать галочками, как список дел.' },
      K.f('text', { path: 'process.prepTitle', label: 'Заголовок памятки', maxlength: 60 }),
      K.lines({ path: 'process.prep', label: 'Советы', itemLabel: 'Совет', placeholder: 'Например: Возьмите поводок или переноску.', addText: 'Добавить совет', max: 10, maxlength: 160 })
    ));
  }

  function register() {
    window.Admin.view('process', {
      title: 'Как проходит визит', icon: 'list-ordered', group: 'site', order: 40, anchor: '#kak-prohodit',
      render: function (container, ctx) { return window.AdminViewsA.mount(container, ctx, build); }
    });
  }
  if (window.Admin && window.Admin.view) register();
  else document.addEventListener('DOMContentLoaded', function () { if (window.Admin && window.Admin.view) register(); });
})();
