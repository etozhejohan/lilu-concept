/* ЛиЛу, админка — экран «О мастере» (content.about + бегущая строка content.marquee) */
(function () {
  'use strict';

  function build(v) {
    var A = window.Admin, K = window.AdminViewsA;
    var body = K.page(v.container, {
      title: 'О мастере',
      lead: 'Клиенты доверяют питомца человеку. Расскажите о себе просто и тепло, добавьте фото.'
    });

    if (A.get('about.draft')) {
      body.appendChild(K.note('Этот текст написан для примера. Прочитайте его и поправьте под себя: пометка «проверить» снимется, как только вы что-то измените.', { tone: 'warn', icon: 'pencil' }));
    }

    body.appendChild(K.group({ title: 'Текст', icon: 'type' },
      K.f('text', { path: 'about.title', label: 'Заголовок раздела', maxlength: 60, placeholder: 'Кристина, грумер «ЛиЛу»' }),
      K.f('textarea', { path: 'about.text', label: 'О себе', rows: 7, maxlength: 1200, hint: 'Пустая строка начинает новый абзац. Чтобы выделить слова жирным, возьмите их в двойные звёздочки: **так**.' }),
      K.f('text', { path: 'about.signature', label: 'Подпись', maxlength: 30, placeholder: 'Кристина', hint: 'Появится под текстом, как роспись.' })
    ));

    body.appendChild(K.group({ title: 'Фото', icon: 'camera', hint: 'Лучше вертикальное фото, где вы с питомцем. Подойдёт снимок с телефона при дневном свете.' },
      K.f('media', { path: 'about.photo', accept: 'image', label: 'Фото мастера' }),
      K.f('text', { path: 'about.photoAlt', label: 'Описание фото', maxlength: 120, hint: 'Его прочитают незрячим посетителям и увидят поисковики. Например: «Кристина со шпицем после стрижки».' })
    ));

    body.appendChild(K.group({ title: 'Цифры', icon: 'award', hint: 'Только правдивые факты: оценка на картах, сколько лет вы работаете, сколько адресов. До четырёх цифр.' },
      K.f('list', {
        path: 'about.facts', label: 'Факты', addText: 'Добавить цифру', max: 4, sortable: true, collapsed: false,
        itemTitle: function (f) { return f ? ((f.value || '…') + ' ' + (f.label || '')).trim() : 'Цифра'; },
        newItem: function () { return { value: '', label: '' }; },
        render: function (p) {
          return K.row(
            K.f('text', { path: p + '.value', label: 'Число', maxlength: 8, placeholder: '4,7' }),
            K.f('text', { path: p + '.label', label: 'Подпись', maxlength: 48, placeholder: 'средняя оценка на 2ГИС' })
          );
        }
      })
    ));

    body.appendChild(K.group({ title: 'Почему к вам', icon: 'hand-heart', hint: 'Три коротких пункта о том, как вы работаете. Иконку можно выбрать нажатием.' },
      K.f('list', {
        path: 'about.values', label: 'Пункты', addText: 'Добавить пункт', max: 4, sortable: true, collapsed: true,
        itemTitle: function (x) { return (x && x.title) || 'Новый пункт'; },
        newItem: function () { return { icon: 'heart', title: '', text: '' }; },
        render: function (p) {
          return [
            K.iconField({ path: p + '.icon', label: 'Иконка' }),
            K.f('text', { path: p + '.title', label: 'Заголовок', maxlength: 40, placeholder: 'Бережно' }),
            K.f('textarea', { path: p + '.text', label: 'Текст', rows: 2, maxlength: 160 })
          ];
        }
      })
    ));

    body.appendChild(K.group({ title: 'Бегущая строка', icon: 'sparkles', hint: 'Короткие фразы, которые бегут лентой под первым экраном. Нажмите Enter, чтобы добавить фразу; перетащите, чтобы поменять порядок.' },
      K.f('tags', { path: 'marquee.items', label: 'Фразы', placeholder: 'Например: Стрижка когтей' })
    ));
  }

  function register() {
    window.Admin.view('about', {
      title: 'О мастере', icon: 'user-round', group: 'site', order: 20, anchor: '#master',
      render: function (container, ctx) { return window.AdminViewsA.mount(container, ctx, build); }
    });
  }
  if (window.Admin && window.Admin.view) register();
  else document.addEventListener('DOMContentLoaded', function () { if (window.Admin && window.Admin.view) register(); });
})();
