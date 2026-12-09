/* ЛиЛу, админка — экран «Новогодний режим» (content.newYear) */
(function () {
  'use strict';

  var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  function parseMD(s) {
    var m = String(s || '').trim().match(/^(\d{1,2})[-.\/](\d{1,2})$/);
    if (!m) return null;
    var mm = +m[1], dd = +m[2];
    if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
    return { m: mm, d: dd, txt: dd + ' ' + MONTHS[mm - 1], norm: (mm < 10 ? '0' : '') + mm + '-' + (dd < 10 ? '0' : '') + dd };
  }
  function inRange(from, to) {
    var p = window.Lilu.time.parts(), cur = p.m * 100 + p.d, a = from.m * 100 + from.d, b = to.m * 100 + to.d;
    return a <= b ? (cur >= a && cur <= b) : (cur >= a || cur <= b);
  }

  function banner() {
    var K = window.AdminViewsA, h = K.h;
    var snow = h('div', { class: 'va-ny__snow', 'aria-hidden': 'true' });
    for (var i = 0; i < 26; i++) {
      var f = h('i');
      f.style.setProperty('--x', (Math.random() * 100).toFixed(1) + '%');
      f.style.setProperty('--d', (6 + Math.random() * 8).toFixed(2) + 's');
      f.style.setProperty('--delay', (-Math.random() * 12).toFixed(2) + 's');
      f.style.setProperty('--s', (3 + Math.random() * 6).toFixed(1) + 'px');
      f.style.setProperty('--sway', ((Math.random() - .5) * 60).toFixed(0) + 'px');
      snow.appendChild(f);
    }
    var garland = h('div', { class: 'va-ny__garland', 'aria-hidden': 'true' });
    for (var j = 0; j < 14; j++) { var b = h('span'); b.style.setProperty('--i', j); garland.appendChild(b); }
    return h('section', { class: 'va-ny' }, garland, snow,
      h('div', { class: 'va-ny__text' },
        h('span', { class: 'va-ny__icon', html: K.icon('snowflake') }),
        h('div', null,
          h('h2', { class: 'va-ny__title', text: 'Праздник на сайте' }),
          h('p', { class: 'va-ny__lead', text: 'Снег, гирлянда в шапке, шапочка на логотипе, санки с собачками и подарки с вашими акциями. Посетитель включает и выключает праздник снежинкой в шапке сайта.' }))));
  }

  function build(v) {
    var A = window.Admin, K = window.AdminViewsA, L = window.Lilu, h = K.h;
    var body = K.page(v.container, {
      title: 'Новогодний режим',
      lead: 'Праздничное оформление сайта: включается кнопкой-снежинкой или само в выбранные даты.',
      actions: [K.btn('Посмотреть на сайте', { icon: 'external-link', variant: 'primary', onClick: function () { K.openSite('?newyear=1'); } })]
    });
    body.appendChild(banner());

    var datesLine = K.live('va-nydates');
    var fFrom = K.f('text', { path: 'newYear.autoFrom', label: 'Включать с', maxlength: 5, placeholder: '12-01', hint: 'Месяц и день через дефис: 12-01 — это 1 декабря.' });
    var fTo = K.f('text', { path: 'newYear.autoTo', label: 'Выключать после', maxlength: 5, placeholder: '01-14', hint: '01-14 — это 14 января.' });
    var datesBox = K.box('', K.row(fFrom, fTo), datesLine);
    /* при уходе с поля приводим «12.1» или «12/01» к виду «12-01» */
    [[fFrom, 'newYear.autoFrom'], [fTo, 'newYear.autoTo']].forEach(function (pair) {
      var inp = K.inputOf(pair[0]);
      if (!inp) return;
      inp.setAttribute('inputmode', 'numeric');
      inp.addEventListener('blur', function () {
        var p = parseMD(inp.value);
        if (!p || p.norm === inp.value) return;
        inp.value = p.norm;
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        inp.dispatchEvent(new Event('change', { bubbles: true }));
        if (A.get(pair[1]) !== p.norm) A.set(pair[1], p.norm);
      });
    });
    function sync() {
      var mode = A.get('newYear.mode') || 'button';
      datesBox.hidden = mode !== 'auto';
      var a = parseMD(A.get('newYear.autoFrom')), b = parseMD(A.get('newYear.autoTo'));
      if (!a || !b) {
        datesLine.className = 'va-live va-nydates is-warn';
        datesLine.innerHTML = K.icon('triangle-alert') + '<span>Укажите даты в виде ММ-ДД, например 12-01 и 01-14.</span>';
      } else {
        var now = inRange(a, b);
        datesLine.className = 'va-live va-nydates is-ok';
        datesLine.innerHTML = K.icon('calendar-days') + '<span>Снег пойдёт сам с ' + a.txt + ' по ' + b.txt + (now ? '. Сегодня праздник уже идёт.' : '.') + '</span>';
      }
      body.classList.toggle('va-ny-off', mode === 'off');
    }

    body.appendChild(K.group({ title: 'Когда показывать', icon: 'calendar-days' },
      K.choice({
        path: 'newYear.mode', label: 'Режим',
        options: [
          { value: 'off', label: 'Выключен', text: 'Никакого снега и кнопки-снежинки', icon: 'ban' },
          { value: 'button', label: 'По кнопке', text: 'Посетитель сам включает снег снежинкой в шапке', icon: 'snowflake' },
          { value: 'auto', label: 'Сам в даты', text: 'Праздник включён в выбранные дни, кнопка тоже работает', icon: 'calendar-check' }
        ],
        onChange: sync
      }),
      datesBox
    ));
    sync();
    v.watch(L.debounce(sync, 150));

    body.appendChild(K.group({ title: 'Поздравление', icon: 'gift', hint: 'Появляется на карточке с обратным отсчётом до Нового года.' },
      K.f('text', { path: 'newYear.greeting', label: 'Заголовок', maxlength: 60, placeholder: 'С наступающим Новым годом!' }),
      K.f('textarea', { path: 'newYear.text', label: 'Пожелание', rows: 2, maxlength: 160 })
    ));

    body.appendChild(K.group({ title: 'Что будет на сайте', icon: 'sparkles' },
      K.f('toggle', { path: 'newYear.countdown', label: 'Обратный отсчёт до Нового года', hint: 'Карточка с днями и часами по красноярскому времени.' }),
      K.f('toggle', { path: 'newYear.hats', label: 'Шапочки', hint: 'Праздничный колпак на логотипе и собачке на первом экране.' }),
      K.f('toggle', { path: 'newYear.gifts', label: 'Падающие подарки', hint: 'Иногда сверху падает коробка: если её открыть, покажется ваша новогодняя акция.' }),
      K.f('toggle', { path: 'newYear.sound', label: 'Звон колокольчиков', hint: 'Короткий звон, когда посетитель сам включает праздник. Без звука по умолчанию нигде не играет.' })
    ));

    var promos = (A.get('promos.items') || []).filter(function (p) { return p && p.newYearOnly && p.enabled; }).length;
    body.appendChild(K.note(promos
      ? 'Новогодних акций: ' + promos + '. Они появятся на сайте вместе со снегом.'
      : 'Новогодних акций пока нет. Отметьте акцию «Только в новогоднем режиме», и она появится вместе со снегом.', {
      tone: promos ? 'ok' : 'info', icon: 'percent', action: K.goBtn('К акциям', 'promos', 'percent')
    }));
  }

  function register() {
    window.Admin.view('newyear', {
      title: 'Новогодний режим', icon: 'snowflake', group: 'settings', order: 20,
      render: function (container, ctx) { return window.AdminViewsA.mount(container, ctx, build); }
    });
  }
  if (window.Admin && window.Admin.view) register();
  else document.addEventListener('DOMContentLoaded', function () { if (window.Admin && window.Admin.view) register(); });
})();
