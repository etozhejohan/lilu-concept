/* =====================================================================
   ЛиЛу — секция «Зоотовары» (shop)
   Витрина магазина под полосатым козырьком (козырёк «раскатывается»
   при появлении), живой статус «открыто/закрыто», маршрут, категории
   товаров в мыльных пузырях и быстрый вопрос «Уточнить наличие».
   ===================================================================== */
(function () {
  'use strict';
  var L = window.Lilu;
  if (!L) return;
  var esc = L.esc;

  function findLoc(c, id) {
    var locs = c.locations || [];
    for (var i = 0; i < locs.length; i++) if (locs[i] && locs[i].id === id) return locs[i];
    return locs[1] || locs[0] || null;
  }
  function extLink(href) { return /^https?:/i.test(href) ? ' target="_blank" rel="noopener noreferrer"' : ''; }
  /* Неразрывные пробелы в адресе: «ул. Славы», «1 этаж», «д. 7» не разрываются */
  function nbsp(s) {
    return String(s || '').replace(/(^|\s)(ул|пр|пер|д|корп|стр|мкр|пл|наб)\.\s+/gi, '$1$2. ').replace(/(\d+)\s+(этаж|эт\.)/gi, '$1 $2');
  }

  /* Иллюстрация «полки магазина» — показывается, пока не загружено фото */
  function shelvesSVG() {
    return '<svg class="shop__shelves" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">' +
      '<defs><linearGradient id="shopWall" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF3F9"/><stop offset=".55" stop-color="#F3EEFF"/><stop offset="1" stop-color="#E6FAF5"/></linearGradient></defs>' +
      '<rect width="400" height="300" fill="url(#shopWall)"/>' +
      /* окно-арка на стене */
      '<path d="M300 40a46 46 0 0 1 92 0v84h-92z" fill="#fff" opacity=".75"/>' +
      '<path d="M346 -6v130M300 72h92" stroke="#E8DDF0" stroke-width="3"/>' +
      /* верхняя полка */
      '<rect x="14" y="142" width="272" height="10" rx="5" class="shop__wood"/>' +
      /* мешок корма с лапкой */
      '<path d="M30 142l6-70c1-7 5-10 12-10h40c7 0 11 3 12 10l6 70z" class="shop__fill-accent"/>' +
      '<path d="M44 62c8 7 40 7 48 0" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".7"/>' +
      '<circle cx="68" cy="108" r="10" fill="#fff"/><circle cx="57" cy="92" r="4.5" fill="#fff"/><circle cx="67" cy="87" r="4.5" fill="#fff"/><circle cx="78" cy="89" r="4.5" fill="#fff"/><circle cx="84" cy="99" r="4" fill="#fff"/>' +
      /* флаконы шампуня */
      '<rect x="120" y="88" width="26" height="54" rx="8" class="shop__fill-mint"/><rect x="127" y="76" width="12" height="14" rx="3" class="shop__fill-ink"/>' +
      '<rect x="152" y="100" width="22" height="42" rx="7" class="shop__fill-lilac"/><rect x="158" y="90" width="10" height="12" rx="3" class="shop__fill-ink"/>' +
      '<path d="M124 106h18M156 114h14" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".8"/>' +
      /* банка лакомств */
      '<rect x="186" y="96" width="44" height="46" rx="10" fill="#fff" stroke="#E2D6EA" stroke-width="2"/><rect x="183" y="86" width="50" height="14" rx="5" class="shop__fill-accent"/>' +
      '<path d="M196 116c4-5 9-5 12 0 3-5 8-5 12 0-3 7-9 10-12 13-3-3-9-6-12-13z" class="shop__fill-sun"/>' +
      /* косточка */
      '<path d="M240 130h24a7 7 0 1 1 6 10 7 7 0 1 1-6 2h-24a7 7 0 1 1-6-2 7 7 0 1 1 6-10z" fill="#fff" stroke="#E2D6EA" stroke-width="2"/>' +
      /* нижняя полка */
      '<rect x="14" y="252" width="372" height="10" rx="5" class="shop__wood"/>' +
      /* мяч */
      '<circle cx="54" cy="226" r="26" class="shop__fill-sun"/><path d="M30 218c14 6 34 6 48 0M34 238c12-5 28-5 40 0" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      /* свитер-комбинезон */
      '<path d="M104 196l20-12h28l20 12-8 20-10-4v40h-32v-40l-10 4z" class="shop__fill-lilac"/><path d="M124 184c4 8 24 8 28 0" stroke="#fff" stroke-width="3" fill="none"/><path d="M120 226h36M120 236h36" stroke="#fff" stroke-width="3" opacity=".7"/>' +
      /* коробка с бантом */
      '<rect x="196" y="200" width="60" height="52" rx="6" class="shop__fill-mint"/><rect x="221" y="200" width="10" height="52" fill="#fff" opacity=".85"/>' +
      '<path d="M226 200c-12-14-28-6-14 0zM226 200c12-14 28-6 14 0z" class="shop__fill-accent"/>' +
      /* шлейка */
      '<path d="M282 214c0-18 44-18 44 0v14c0 14-44 14-44 0z" fill="none" class="shop__stroke-accent" stroke-width="7"/><circle cx="304" cy="246" r="6" class="shop__fill-sun"/>' +
      /* мыльные пузыри */
      '<circle cx="356" cy="196" r="14" fill="#fff" opacity=".55"/><circle cx="372" cy="168" r="8" fill="#fff" opacity=".55"/><circle cx="340" cy="160" r="5" fill="#fff" opacity=".6"/>' +
    '</svg>';
  }

  function holidaysNote(loc) {
    if (!loc || !loc.holidays || !loc.holidays.length) return '';
    var today = L.time.parts().iso, limit = L.time.addDays(today, 14).iso;
    var soon = loc.holidays.filter(function (h) { return h && h.date >= today && h.date <= limit; })
      .sort(function (a, b) { return a.date < b.date ? -1 : 1; }).slice(0, 3);
    if (!soon.length) return '';
    return '<ul class="shop__holidays" role="list">' + soon.map(function (h) {
      var r = L.time.range(h.time);
      var when = L.fmt.date(h.date, { year: undefined });
      return '<li>' + esc(when) + ': ' + (r ? esc(h.time.replace('-', '–')) : 'выходной') + (h.note ? ', ' + esc(h.note) : '') + '</li>';
    }).join('') + '</ul>';
  }

  function paintStatus(el, loc) {
    var pill = el.querySelector('.shop__status');
    if (!pill || !loc) return;
    var st = L.time.status(loc);
    if (st.unknown || !st.text) { pill.hidden = true; return; }
    pill.hidden = false;
    pill.classList.toggle('is-open', !!st.open);
    pill.classList.toggle('is-soon', !!st.closingSoon);
    pill.querySelector('.shop__status-text').textContent = st.text;
  }

  function askRow(href, icon, main, sub) {
    return '<li><a class="shop-ask__row" href="' + esc(href) + '"' + extLink(href) + '>' +
      '<span class="shop-ask__icon">' + L.icon(icon) + '</span>' +
      '<span class="shop-ask__label"><span class="shop-ask__main">' + esc(main) + '</span>' + (sub ? '<span class="shop-ask__sub">' + esc(sub) + '</span>' : '') + '</span>' +
      L.icon('chevron-right', { cls: 'shop-ask__chev' }) +
    '</a></li>';
  }

  function openAsk(c, loc) {
    var k = c.contacts || {}, s = c.shop || {}, rows = [];
    if (k.phone2) rows.push(askRow(L.links.tel(k.phone2Href || k.phone2), 'phone', k.phone2, k.phone2Note || 'городской'));
    if (k.phone) rows.push(askRow(L.links.tel(k.phoneHref || k.phone), 'smartphone', k.phone, 'мобильный'));
    if (k.telegram) rows.push(askRow(L.links.telegram(k.telegram), 'telegram', 'Telegram', '@' + String(k.telegram).replace(/^@/, '').replace(/^https?:\/\/t\.me\//, '')));
    if (k.max) rows.push(askRow(L.links.max(k.max), 'message-circle', 'MAX', 'написать в мессенджер'));
    if (k.whatsapp) rows.push(askRow(L.links.whatsapp(k.whatsapp), 'message-square-text', 'WhatsApp', 'написать в мессенджер'));
    var where = loc ? ' в магазине на ' + nbsp(loc.address.replace(/,?\s*\d+\s*этаж.*$/i, '')) : '';
    var html = '<p class="shop-ask__lead">Назовите товар, и мы подскажем, есть ли он' + esc(where) + '.</p>' +
      (rows.length ? '<ul class="shop-ask__list" role="list">' + rows.join('') + '</ul>' : '<p>Контакты появятся здесь, когда их заполнят в админ-панели.</p>');
    L.ui.modal.open({ title: s.cta || 'Уточнить наличие', content: html, className: 'shop-ask' });
  }

  L.section('shop', {
    className: 'section section--alt shop-section',
    render: function (c) {
      var s = c.shop || {};
      var loc = findLoc(c, s.locationId);
      var brand = (c.brand && c.brand.name) || 'ЛиЛу';
      var cats = (s.categories || []).filter(function (x) { return x && (x.title || x.text); });
      if (!s.title && !cats.length && !loc) return false;

      var photo = s.photo
        ? '<img class="shop__photo" data-media="' + esc(s.photo) + '" alt="' + esc('Магазин зоотоваров «' + brand + '»' + (loc ? ', ' + loc.address : '')) + '" loading="lazy" decoding="async">'
        : shelvesSVG();

      var facts = '';
      if (loc) {
        var groups = L.time.groups(loc).map(function (g) {
          return '<span class="shop__hours-row"><span>' + esc(g.days) + '</span> <span class="num">' + esc(g.time) + '</span></span>';
        }).join('');
        var place = [loc.area, loc.city].filter(Boolean).join(', ');
        var ya = L.links.route(loc, 'yandex'), gis = L.links.route(loc, '2gis');
        facts = '<dl class="shop__facts">' +
            '<div class="shop__fact"><dt>' + L.icon('map-pin') + '<span class="visually-hidden">Адрес</span></dt>' +
              '<dd><span class="shop__addr">' + esc(nbsp(loc.address)) + '</span>' + (place ? '<span class="shop__place">' + esc(place) + '</span>' : '') + '</dd></div>' +
            '<div class="shop__fact"><dt>' + L.icon('clock') + '<span class="visually-hidden">Часы работы</span></dt>' +
              '<dd>' + groups + holidaysNote(loc) + '</dd></div>' +
          '</dl>' +
          '<div class="shop__routes">' +
            (ya ? '<a class="btn btn--ghost btn--sm" href="' + esc(ya) + '"' + extLink(ya) + '>' + L.icon('navigation') + '<span>Маршрут в Яндекс Картах</span></a>' : '') +
            (gis ? '<a class="btn btn--ghost btn--sm" href="' + esc(gis) + '"' + extLink(gis) + '>' + L.icon('map') + '<span>Открыть в 2ГИС</span></a>' : '') +
          '</div>';
      }

      var catsHtml = cats.length ? '<ul class="shop__cats" role="list">' + cats.map(function (x, i) {
        return '<li class="shop__cat" style="--i:' + i + '">' +
          '<span class="shop__bubble" aria-hidden="true">' + L.icon(x.icon || 'package', { size: 'lg' }) + '</span>' +
          '<h3 class="shop__cat-title">' + esc(x.title || '') + '</h3>' +
          (x.text ? '<p class="shop__cat-text">' + esc(x.text) + '</p>' : '') +
        '</li>';
      }).join('') + '</ul>' : '';

      return '<div class="container shop">' +
        '<div class="shop__intro">' +
          '<h2 id="shop-title" class="section__title" data-reveal="comb">' + esc(s.title || 'Зоотовары') + '</h2>' +
          (s.lead ? '<p class="section__lead shop__lead">' + esc(s.lead) + '</p>' : '') +
        '</div>' +
        '<div class="shop__body">' +
          '<figure class="shop__window" data-snowcap>' +
            '<span class="shop__awning" aria-hidden="true"><span class="shop__awning-rod"></span><span class="shop__awning-cloth"></span></span>' +
            '<span class="shop__frame">' + photo +
              (loc ? '<span class="shop__status" hidden><span class="shop__dot" aria-hidden="true"></span><span class="shop__status-text"></span></span>' : '') +
            '</span>' +
          '</figure>' +
          '<div class="shop__info">' + facts +
            '<button type="button" class="btn btn--lg shop__cta">' + L.icon('message-circle') + '<span>' + esc(s.cta || 'Уточнить наличие') + '</span></button>' +
          '</div>' +
        '</div>' +
        catsHtml +
      '</div>';
    },
    init: function (el, c) {
      var s = c.shop || {};
      var loc = findLoc(c, s.locationId);
      paintStatus(el, loc);
      el.__shopTimer = setInterval(function () { paintStatus(el, loc); }, 30000);

      var cta = el.querySelector('.shop__cta');
      if (cta) cta.addEventListener('click', function () { openAsk(L.content || c, loc); });

      el.classList.remove('is-armed', 'is-in');
      if (L.motion.ok) {
        var win = el.querySelector('.shop__window');
        el.classList.add('is-armed'); /* козырёк «раскатывается», когда витрина попадает в кадр */
        var stop = null;
        stop = L.observe(win, function (visible) {
          if (!visible) return;
          el.classList.add('is-in');
          if (stop) { stop(); stop = null; el.__shopStop = null; }
        }, { rootMargin: '0px 0px -15% 0px' });
        el.__shopStop = stop;
        el.__shopSafety = setTimeout(function () {
          var r = win.getBoundingClientRect();
          if (r.top < innerHeight && r.bottom > 0) el.classList.add('is-in');
        }, 2500);
      }
    },
    destroy: function (el) {
      clearInterval(el.__shopTimer);
      clearTimeout(el.__shopSafety);
      if (el.__shopStop) { el.__shopStop(); el.__shopStop = null; }
    }
  });
})();
