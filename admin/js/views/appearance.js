/* ЛиЛу, админка — экран «Внешний вид»: цвет акцента, название, логотип, подпись в подвале */
(function () {
  'use strict';

  var DEFAULT_ACCENT = '#D4127A';
  function rgb(hex) { var m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex || ''); return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : null; }
  function mix(c, t, k) { return '#' + c.map(function (v, i) { var x = Math.round(v + (t[i] - v) * k); return (x < 16 ? '0' : '') + x.toString(16); }).join(''); }
  function lum(c) { var a = c.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; }
  function contrastWhite(c) { return 1.05 / (lum(c) + 0.05); }

  function build(v) {
    var A = window.Admin, K = window.AdminViewsA, L = window.Lilu, h = K.h;
    var body = K.page(v.container, {
      title: 'Внешний вид',
      lead: 'Фирменный цвет, название и логотип. Всё остальное оформление подстроится само.'
    });

    /* Живой образец */
    var logoBox = h('span', { class: 'va-accent__logo' });
    var sample = h('div', { class: 'va-accent', 'aria-label': 'Образец оформления', role: 'img' },
      h('div', { class: 'va-accent__head' }, logoBox, h('span', { class: 'va-accent__nav', html: '<i></i><i></i><i></i>' })),
      h('div', { class: 'va-accent__body' },
        h('p', { class: 'va-accent__title', text: 'Стрижки собак и кошек' }),
        h('p', { class: 'va-accent__price', html: 'Экспресс-линька <b>от 2 000 ₽</b>' }),
        h('div', { class: 'va-accent__row' },
          h('span', { class: 'va-accent__btn', text: 'Записаться' }),
          h('span', { class: 'va-accent__chip', text: 'Кошки' }),
          h('span', { class: 'va-accent__link', text: 'Подробнее' }))));
    var contrastLine = K.live('va-contrast');

    function sync() {
      var hex = A.get('theme.accent') || '', c = rgb(hex) || rgb(DEFAULT_ACCENT);
      sample.style.setProperty('--va-accent', '#' + c.map(function (x) { return (x < 16 ? '0' : '') + x.toString(16); }).join(''));
      sample.style.setProperty('--va-accent-deep', mix(c, [0, 0, 0], .28));
      sample.style.setProperty('--va-accent-soft', mix(c, [255, 255, 255], .8));
      var cr = contrastWhite(c), crTxt = cr.toFixed(1).replace('.', ',');
      if (cr < 4.5) {
        /* предупреждение о плохом контрасте показывает само поле цвета */
        contrastLine.className = 'va-live va-contrast'; contrastLine.innerHTML = '';
      } else {
        contrastLine.className = 'va-live va-contrast is-ok';
        contrastLine.innerHTML = K.icon('circle-check') + '<span>Текст на кнопках читается хорошо (контраст ' + crTxt + ' : 1).</span>';
      }
      var logo = A.get('brand.logo'), name = A.get('brand.name') || 'ЛиЛу';
      logoBox.innerHTML = '';
      if (logo) { var img = h('img', { alt: '' }); logoBox.appendChild(img); L.media.set(img, logo, 'src'); }
      else logoBox.appendChild(h('span', { class: 'va-accent__word', text: name }));
    }
    sync();
    v.watch(L.debounce(sync, 80));

    body.appendChild(K.group({ title: 'Цвет акцента', icon: 'palette', hint: 'Этим цветом будут кнопки, ссылки и выделения. Готовые цвета: фуксия (фирменный цвет ЛиЛу), ягодный, лаванда, мята, графит.' },
      sample,
      K.f('color', { path: 'theme.accent', label: 'Цвет', presets: ['#D4127A', '#B0124E', '#6B4FD8', '#0B7663', '#2A1530'], resetText: 'Сбросить к фирменной фуксии' }),
      contrastLine,
      K.note('В новогоднем режиме сайт сам переходит на праздничные цвета: клюквенный, хвойный и золотой.', { tone: 'info', icon: 'snowflake' })
    ));

    body.appendChild(K.group({ title: 'Название', icon: 'type' },
      K.row(
        K.f('text', { path: 'brand.name', label: 'Название салона', maxlength: 30, placeholder: 'ЛиЛу' }),
        K.f('text', { path: 'brand.city', label: 'Город', maxlength: 40 })
      ),
      K.f('text', { path: 'brand.descriptor', label: 'Кто вы, в двух словах', maxlength: 60, placeholder: 'груминг-салон для собак и кошек', hint: 'Показывается рядом с названием и в подсказках поисковиков.' })
    ));

    body.appendChild(K.group({ title: 'Логотип', icon: 'image', hint: 'Если логотип не загружать, название будет написано фирменным шрифтом, как в образце выше.' },
      K.f('media', { path: 'brand.logo', accept: 'image', label: 'Файл логотипа', hint: 'Лучше PNG с прозрачным фоном, по ширине от 400 пикселей.' })
    ));

    body.appendChild(K.group({ title: 'Подвал', icon: 'scroll-text' },
      K.f('text', { path: 'footer.note', label: 'Подпись в подвале', maxlength: 80, placeholder: 'Груминг-салон и зоотовары в Красноярске' })
    ));
  }

  function register() {
    window.Admin.view('appearance', {
      title: 'Внешний вид', icon: 'palette', group: 'settings', order: 10,
      render: function (container, ctx) { return window.AdminViewsA.mount(container, ctx, build); }
    });
  }
  if (window.Admin && window.Admin.view) register();
  else document.addEventListener('DOMContentLoaded', function () { if (window.Admin && window.Admin.view) register(); });
})();
