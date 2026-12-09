/* ЛиЛу, админка — экран «Поиск и соцсети» (content.seo) */
(function () {
  'use strict';

  function cut(s, n) { s = String(s || '').trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; }
  function host(u) {
    if (!u) return '';
    try { return new URL(/^https?:\/\//.test(u) ? u : 'https://' + u).host.replace(/^www\./, ''); } catch (e) { return String(u).replace(/^https?:\/\//, '').split('/')[0]; }
  }

  function meter(len, good, max) {
    var K = window.AdminViewsA, h = K.h;
    var state = !len ? 'empty' : len <= good ? 'ok' : len <= max ? 'warn' : 'bad';
    var pct = Math.min(100, Math.round(len / max * 100));
    return h('span', { class: 'va-meter is-' + state },
      K.vars(h('span', { class: 'va-meter__bar' }), { '--w': pct + '%', '--g': Math.round(good / max * 100) + '%' }),
      h('span', { class: 'va-meter__txt', text: len + ' из ' + good }));
  }

  function build(v) {
    var A = window.Admin, K = window.AdminViewsA, L = window.Lilu, h = K.h;
    var body = K.page(v.container, {
      title: 'Поиск и соцсети',
      lead: 'Как сайт выглядит в Яндексе и когда ссылкой делятся в мессенджерах.'
    });

    /* Живой сниппет поисковой выдачи */
    var snTitle = h('span', { class: 'va-snippet__title' });
    var snUrl = h('span', { class: 'va-snippet__url' });
    var snDesc = h('span', { class: 'va-snippet__desc' });
    var snMeters = h('div', { class: 'va-snippet__meters' });
    var snippet = h('div', { class: 'va-snippet', 'aria-live': 'polite' },
      h('div', { class: 'va-snippet__head' },
        h('span', { class: 'va-snippet__fav', html: K.icon('paw-print') }),
        h('span', { class: 'va-snippet__site' }, h('span', { class: 'va-snippet__name', text: '' }), snUrl)),
      snTitle, snDesc);

    /* Карточка ссылки в мессенджере */
    var shImg = h('div', { class: 'va-share__img media-ph', html: K.icon('image', { size: 'lg' }) + '<span>Картинка для соцсетей</span>' });
    var shTitle = h('span', { class: 'va-share__title' });
    var shDesc = h('span', { class: 'va-share__desc' });
    var shHost = h('span', { class: 'va-share__host' });
    var share = h('div', { class: 'va-share' }, h('div', { class: 'va-share__bubble' }, h('span', { class: 'va-share__link', text: '' }), h('div', { class: 'va-share__card' }, shHost, shTitle, shDesc, shImg)));

    var lastImg = null;
    function sync() {
      var s = A.get('seo') || {}, name = A.get('brand.name') || 'ЛиЛу';
      var hst = host(s.siteUrl) || 'адрес-сайта.рф';
      snippet.querySelector('.va-snippet__name').textContent = name;
      snUrl.textContent = hst;
      snTitle.textContent = cut(s.title, 70) || 'Заголовок страницы';
      snDesc.textContent = cut(s.description, 165) || 'Описание сайта появится здесь.';
      snMeters.innerHTML = '';
      snMeters.appendChild(h('span', { class: 'va-meter-row' }, h('span', { text: 'Заголовок' }), meter(String(s.title || '').length, 60, 90)));
      snMeters.appendChild(h('span', { class: 'va-meter-row' }, h('span', { text: 'Описание' }), meter(String(s.description || '').length, 160, 250)));
      shHost.textContent = hst;
      shTitle.textContent = cut(s.title, 80) || name;
      shDesc.textContent = cut(s.description, 120);
      share.querySelector('.va-share__link').textContent = 'https://' + hst + '/';
      var img = s.ogImage || '';
      if (img !== lastImg) {
        lastImg = img;
        var old = shImg.querySelector('img'); if (old) old.remove();
        if (img) {
          var el = h('img', { alt: '', loading: 'lazy' });
          el.addEventListener('load', function () { shImg.classList.add('has-img'); });
          el.addEventListener('error', function () { shImg.classList.remove('has-img'); el.remove(); });
          shImg.appendChild(el);
          L.media.set(el, img, 'src');
        } else shImg.classList.remove('has-img');
      }
    }
    sync();
    v.watch(L.debounce(sync, 120));

    body.appendChild(K.group({ title: 'Как сайт выглядит в поиске', icon: 'search', hint: 'Примерно так Яндекс покажет сайт в результатах поиска.' },
      snippet, snMeters,
      K.f('text', { path: 'seo.title', label: 'Заголовок страницы', maxlength: 90, hint: 'До 60 символов — тогда поисковик покажет его целиком. Начните с главного: кто вы и где.' }),
      K.f('textarea', { path: 'seo.description', label: 'Описание', rows: 3, maxlength: 250, hint: 'До 160 символов: услуги, район, телефон.' })
    ));

    body.appendChild(K.group({ title: 'Ссылка в мессенджерах', icon: 'share-2', hint: 'Так ссылка на сайт выглядит, когда её отправляют в Telegram, MAX или ВКонтакте.' },
      share,
      K.f('media', { path: 'seo.ogImage', accept: 'image', label: 'Картинка для соцсетей', hint: 'Лучше 1200×630 пикселей: горизонтальная, с названием салона или питомцем после стрижки.' })
    ));

    body.appendChild(K.group({ title: 'Адрес сайта', icon: 'globe' },
      K.f('text', { path: 'seo.siteUrl', label: 'Адрес сайта', type: 'url', maxlength: 120, placeholder: 'https://lilu-grooming.ru', hint: 'Полный адрес с https://. Нужен для ссылок в соцсетях, карты сайта и документов.' })
    ));

    var fVerify = K.f('text', { path: 'seo.yandexVerification', label: 'Код подтверждения Яндекс Вебмастера', maxlength: 300, hint: 'В Вебмастере выберите способ «Мета-тег» и вставьте сюда код или весь тег целиком — лишнее уберётся само.' });
    var fMetrika = K.f('text', { path: 'seo.metrikaId', label: 'Номер счётчика Яндекс Метрики', maxlength: 12, hint: 'Только цифры. Метрика включается только у посетителей, которые согласились на cookie для статистики.' });
    body.appendChild(K.group({ title: 'Яндекс', icon: 'chart-line', hint: 'Необязательно, но полезно: Вебмастер показывает, как сайт находят, а Метрика — сколько людей заходит.' }, fVerify, fMetrika));

    /* Нормализация при уходе с поля: из мета-тега берём только код, в номере счётчика оставляем цифры */
    function normalizeOnBlur(field, path, fn) {
      var inp = K.inputOf(field);
      if (!inp) return;
      if (path === 'seo.metrikaId') inp.setAttribute('inputmode', 'numeric');
      inp.addEventListener('blur', function () {
        var clean = fn(inp.value);
        if (clean === inp.value) return;
        inp.value = clean;
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        inp.dispatchEvent(new Event('change', { bubbles: true }));
        if (A.get(path) !== clean) A.set(path, clean);
      });
    }
    normalizeOnBlur(fVerify, 'seo.yandexVerification', function (s) { var m = String(s).match(/content=["']([^"']+)["']/); return (m ? m[1] : String(s)).trim(); });
    normalizeOnBlur(fMetrika, 'seo.metrikaId', function (s) { return String(s).replace(/\D/g, ''); });
  }

  function register() {
    window.Admin.view('seo', {
      title: 'Поиск и соцсети', icon: 'search', group: 'settings', order: 40,
      render: function (container, ctx) { return window.AdminViewsA.mount(container, ctx, build); }
    });
  }
  if (window.Admin && window.Admin.view) register();
  else document.addEventListener('DOMContentLoaded', function () { if (window.Admin && window.Admin.view) register(); });
})();
