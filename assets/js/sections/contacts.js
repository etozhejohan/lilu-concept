/* =====================================================================
   ЛиЛу — «Как нас найти» (#kontakty) и подвал сайта
   Секции: contacts, footer.
   Карта Яндекса не грузится сама (152-ФЗ, приватность, скорость):
   вместо неё — нарисованная схема Красноярска с пузырями-булавками,
   настоящая карта подгружается только по кнопке «Показать карту».
   ===================================================================== */
(function () {
  'use strict';
  var L = window.Lilu;
  if (!L) return;

  var esc = L.esc;
  var EXT = ' target="_blank" rel="noopener noreferrer"';

  /* ------------------------------------------------------------------
     Общие помощники
     ------------------------------------------------------------------ */
  function isHome() {
    var p = document.body ? document.body.getAttribute('data-page') : '';
    return !p || p === 'home';
  }
  function pageHref(href) {
    if (!href) return '#';
    if (/^(https?:|mailto:|tel:)/.test(href)) return href;
    if (isHome()) return href;
    return href.charAt(0) === '#' ? 'index.html' + href : href;
  }
  function tgHandle(u) {
    u = String(u || '');
    if (/^https?:/.test(u)) { var m = u.match(/t\.me\/([\w]+)/); return m ? '@' + m[1] : 'Написать'; }
    return '@' + u.replace(/^@/, '');
  }
  function plainText(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

  /* Способы связи, общие для секции и подвала */
  function channels(ct) {
    var out = [];
    if (ct.phone) out.push({ key: 'phone', icon: 'phone', title: ct.phone, sub: 'Запись и вопросы', href: L.links.tel(ct.phoneHref || ct.phone) });
    if (ct.phone2) out.push({ key: 'phone2', icon: 'phone-call', title: ct.phone2, sub: ct.phone2Note ? 'Телефон, ' + ct.phone2Note : 'Телефон', href: L.links.tel(ct.phone2Href || ct.phone2) });
    if (ct.telegram) out.push({ key: 'telegram', icon: 'telegram', title: 'Telegram', sub: tgHandle(ct.telegram), href: L.links.telegram(ct.telegram), ext: true });
    if (ct.max) out.push({ key: 'max', icon: 'message-circle', title: 'MAX', sub: 'Написать в мессенджер', href: L.links.max(ct.max), ext: true });
    if (ct.vk) out.push({ key: 'vk', icon: 'users', title: 'ВКонтакте', sub: 'Сообщество салона', href: L.links.vk(ct.vk), ext: true });
    if (ct.whatsapp) out.push({ key: 'whatsapp', icon: 'message-square-text', title: 'WhatsApp', sub: 'Написать в мессенджер', href: L.links.whatsapp(ct.whatsapp), ext: true });
    if (ct.email) out.push({ key: 'email', icon: 'mail', title: ct.email, sub: 'Почта', href: L.links.mail(ct.email) });
    return out;
  }

  function locIcon(loc) {
    var s = (loc.id || '') + ' ' + (loc.kind || '') + ' ' + (loc.title || '');
    if (/shop|товар|магаз/i.test(s)) return 'shopping-bag';
    if (/salon|салон|грум/i.test(s)) return 'scissors';
    return 'map-pin';
  }
  function featureIcon(f) {
    if (/коляс/i.test(f)) return 'baby';
    if (/пандус|инвалид|доступ|маломобил/i.test(f)) return 'accessibility';
    if (/парков|машин|авто/i.test(f)) return 'car';
    if (/карт|оплат|перевод|касс/i.test(f)) return 'receipt';
    return 'check';
  }
  function hasGeo(loc) { return loc && isFinite(parseFloat(loc.lat)) && isFinite(parseFloat(loc.lon)); }

  /* ------------------------------------------------------------------
     Статус «открыто / закрыто»
     ------------------------------------------------------------------ */
  function statusInfo(loc) {
    var s = L.time.status(loc);
    if (!s || s.unknown || !s.text) return null;
    return { cls: s.open ? (s.closingSoon ? 'is-soon' : 'is-open') : 'is-closed', text: s.text };
  }
  function statusHtml(loc, i, extraCls) {
    var s = statusInfo(loc);
    if (!s) return '';
    return '<p class="ct-status ' + s.cls + (extraCls ? ' ' + extraCls : '') + '" data-ct-status="' + i + '">' +
      '<span class="ct-status__dot" aria-hidden="true"></span><span class="ct-status__text">' + esc(s.text) + '</span></p>';
  }
  function refreshStatuses(root, locs) {
    L.$$('[data-ct-status]', root).forEach(function (p) {
      var loc = locs[+p.getAttribute('data-ct-status')];
      var s = loc && statusInfo(loc);
      if (!s) return;
      p.classList.remove('is-open', 'is-soon', 'is-closed');
      p.classList.add(s.cls);
      var t = p.querySelector('.ct-status__text');
      if (t && t.textContent !== s.text) t.textContent = s.text;
    });
  }

  /* ------------------------------------------------------------------
     Часы работы с отметкой «сегодня»
     ------------------------------------------------------------------ */
  function hoursGroups(loc) {
    var sch = loc.schedule || {}, out = [];
    L.time.DAYS.forEach(function (d, i) {
      var t = sch[d] || '', last = out[out.length - 1];
      if (last && last.time === t) last.to = i; else out.push({ from: i, to: i, time: t });
    });
    return out;
  }
  function daysLabel(g) {
    var D = L.time.DAYS, S = L.time.DAY_SHORT;
    if (g.from === g.to) return S[D[g.from]];
    if (g.from === 0 && g.to === 6) return 'Ежедневно';
    return S[D[g.from]] + '–' + S[D[g.to]];
  }
  function hoursHtml(loc) {
    if (!loc.schedule) return '';
    var today = L.time.parts().dow;
    var rows = hoursGroups(loc).map(function (g) {
      var isToday = today >= g.from && today <= g.to;
      return '<div class="ct-hours__row' + (isToday ? ' is-today' : '') + '">' +
        '<dt>' + esc(daysLabel(g)) + (isToday ? '<span class="visually-hidden">, сегодня</span>' : '') + '</dt>' +
        '<dd>' + (g.time ? esc(g.time.replace('-', '–')) : 'выходной') + '</dd></div>';
    }).join('');
    return '<dl class="ct-hours">' + rows + '</dl>';
  }
  function upcomingHolidays(loc, days) {
    var p = L.time.parts(), end = L.time.addDays(p.iso, days || 14).iso;
    return (loc.holidays || []).filter(function (h) { return h && h.date && h.date >= p.iso && h.date <= end; })
      .sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : 0); });
  }
  function holidaysHtml(loc) {
    var list = upcomingHolidays(loc, 14);
    if (!list.length) return '';
    return '<div class="ct-special"><p class="ct-special__title">' + L.icon('calendar-days') + '<span>Особые дни</span></p>' +
      '<ul class="ct-special__list" role="list">' + list.map(function (h) {
        return '<li><span class="ct-special__date">' + esc(L.fmt.date(h.date, { year: undefined })) + '</span> ' +
          '<span class="ct-special__time">' + (h.time ? esc(String(h.time).replace('-', '–')) : 'выходной') + '</span>' +
          (h.note ? '<span class="ct-special__note">' + esc(h.note) + '</span>' : '') + '</li>';
      }).join('') + '</ul></div>';
  }

  /* ------------------------------------------------------------------
     Схема-иллюстрация Красноярска
     Вся геометрия задана в широте/долготе и проецируется в viewBox 600×440,
     поэтому булавки встают на свои места, даже если адреса поменяют в админке.
     ------------------------------------------------------------------ */
  var VB_W = 600, VB_H = 440;
  var B = { lonMin: 92.66, lonMax: 93.10, latMin: 55.975, latMax: 56.155 };
  function px(lon, lat) {
    return [(lon - B.lonMin) / (B.lonMax - B.lonMin) * VB_W, (B.latMax - lat) / (B.latMax - B.latMin) * VB_H];
  }
  function projectLoc(loc) {
    var p = px(parseFloat(loc.lon), parseFloat(loc.lat));
    return { x: L.clamp(p[0], 40, VB_W - 40), y: L.clamp(p[1], 70, VB_H - 24) };
  }
  /* Енисей с юго-запада на северо-восток (схематично) */
  var RIVER_GEO = [[92.60, 55.978], [92.66, 55.984], [92.72, 55.990], [92.78, 55.995], [92.83, 56.001], [92.87, 56.007], [92.91, 56.015], [92.95, 56.026], [92.99, 56.040], [93.04, 56.058], [93.10, 56.080], [93.16, 56.105]];
  var RIVER = RIVER_GEO.map(function (g) { return px(g[0], g[1]); });
  function shiftY(pts, dy) { return pts.map(function (p) { return [p[0], p[1] + dy]; }); }
  var ROADS = [
    [[92.845, 56.020], [92.860, 56.040], [92.880, 56.060], [92.900, 56.080], [92.915, 56.100], [92.930, 56.125], [92.948, 56.170]].map(function (g) { return px(g[0], g[1]); }),
    [[92.60, 56.055], [92.75, 56.060], [92.86, 56.067], [92.97, 56.085], [93.14, 56.100]].map(function (g) { return px(g[0], g[1]); }),
    [[92.79, 56.106], [92.88, 56.112], [92.95, 56.114], [93.12, 56.122]].map(function (g) { return px(g[0], g[1]); }),
    [[92.847, 56.016], [92.850, 56.035], [92.853, 56.060], [92.856, 56.175]].map(function (g) { return px(g[0], g[1]); }),
    shiftY(RIVER, -34),
    shiftY(RIVER, 46)
  ];

  function r1(n) { return Math.round(n * 10) / 10; }
  function smoothPath(pts) {
    var d = 'M' + r1(pts[0][0]) + ',' + r1(pts[0][1]);
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      d += ' C' + r1(p1[0] + (p2[0] - p0[0]) / 6) + ',' + r1(p1[1] + (p2[1] - p0[1]) / 6) + ' ' +
        r1(p2[0] - (p3[0] - p1[0]) / 6) + ',' + r1(p2[1] - (p3[1] - p1[1]) / 6) + ' ' + r1(p2[0]) + ',' + r1(p2[1]);
    }
    return d;
  }
  function distToPoly(x, y, poly) {
    var best = Infinity;
    for (var i = 0; i < poly.length - 1; i++) {
      var ax = poly[i][0], ay = poly[i][1], bx = poly[i + 1][0], by = poly[i + 1][1];
      var dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
      var t = len ? L.clamp(((x - ax) * dx + (y - ay) * dy) / len, 0, 1) : 0;
      var ex = ax + t * dx - x, ey = ay + t * dy - y;
      best = Math.min(best, Math.sqrt(ex * ex + ey * ey));
    }
    return best;
  }
  /* Точка и направление реки при заданном x */
  function riverAt(x) {
    for (var i = 0; i < RIVER.length - 1; i++) {
      var a = RIVER[i], b = RIVER[i + 1];
      if (x >= a[0] && x <= b[0]) {
        var t = (x - a[0]) / (b[0] - a[0]);
        var len = Math.sqrt(Math.pow(b[0] - a[0], 2) + Math.pow(b[1] - a[1], 2));
        return { x: x, y: a[1] + (b[1] - a[1]) * t, tx: (b[0] - a[0]) / len, ty: (b[1] - a[1]) / len };
      }
    }
    return { x: x, y: RIVER[RIVER.length - 1][1], tx: 1, ty: 0 };
  }
  function seeded(seed) { var s = seed % 2147483647; if (s <= 0) s += 2147483646; return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

  function blocksSvg(pins) {
    var rnd = seeded(20261209), out = [];
    var ang = -11 * Math.PI / 180, cos = Math.cos(ang), sin = Math.sin(ang), cx = VB_W / 2, cy = VB_H / 2;
    var row = 0;
    for (var gy = -60; gy < VB_H + 60; gy += 24, row++) {
      for (var gx = -60; gx < VB_W + 60; gx += 32) {
        var ox = gx + (row % 2 ? 16 : 0);
        var dx = ox - cx, dy = gy - cy;
        var x = cx + dx * cos - dy * sin, y = cy + dx * sin + dy * cos;
        if (x < -12 || x > VB_W + 12 || y < -12 || y > VB_H + 12) continue;
        var roll = rnd(), w = 15 + Math.round(rnd() * 11), h = 9 + Math.round(rnd() * 8);
        if (distToPoly(x, y, RIVER) < 27) continue;
        if (pins.some(function (p) { return Math.abs(p.x - x) < 26 && p.y - y < 66 && y - p.y < 16; })) continue;
        if (roll < 0.28) continue;
        out.push('<rect class="ct-art__block' + (roll > 0.9 ? ' ct-art__block--b' : '') + '" x="' + r1(x - w / 2) + '" y="' + r1(y - h / 2) + '" width="' + w + '" height="' + h + '" rx="3" transform="rotate(-11 ' + r1(x) + ' ' + r1(y) + ')"/>');
      }
    }
    return '<g class="ct-art__blocks">' + out.join('') + '</g>';
  }

  function artSvg(pins) {
    var river = smoothPath(RIVER);
    var roads = ROADS.map(smoothPath);
    var parts = [];
    parts.push('<svg class="ct-art" viewBox="0 0 ' + VB_W + ' ' + VB_H + '" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" focusable="false">');
    parts.push('<defs>' +
      '<linearGradient id="ct-river-grad" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#C6E2F5"/><stop offset=".45" stop-color="#C9EEE4"/><stop offset="1" stop-color="#DAD2FF"/></linearGradient>' +
      '<filter id="ct-mist-blur" x="-60%" y="-200%" width="220%" height="500%"><feGaussianBlur stdDeviation="7"/></filter>' +
      '<path id="ct-river" d="' + river + '"/>' +
      '</defs>');
    parts.push('<rect class="ct-art__land" width="' + VB_W + '" height="' + VB_H + '"/>');
    /* Парки и лес */
    [[92.70, 56.030, 30], [92.885, 56.022, 11], [92.935, 56.122, 16], [92.885, 56.048, 13], [92.905, 55.993, 17], [93.05, 56.13, 22], [92.78, 56.135, 18]].forEach(function (g) {
      var p = px(g[0], g[1]);
      parts.push('<circle class="ct-art__park" cx="' + r1(p[0]) + '" cy="' + r1(p[1]) + '" r="' + g[2] + '"/>');
    });
    parts.push(blocksSvg(pins));
    roads.forEach(function (d) { parts.push('<path class="ct-art__road-casing" d="' + d + '"/>'); });
    roads.forEach(function (d) { parts.push('<path class="ct-art__road" d="' + d + '"/>'); });
    /* Енисей: берег, вода, острова, блики */
    parts.push('<use class="ct-art__bank" href="#ct-river" xlink:href="#ct-river"/>');
    parts.push('<use class="ct-art__river" href="#ct-river" xlink:href="#ct-river"/>');
    [[470, 36, 9], [272, 17, 5]].forEach(function (s) {
      var r = riverAt(s[0]), deg = Math.atan2(r.ty, r.tx) * 180 / Math.PI;
      parts.push('<ellipse class="ct-art__island" cx="' + r1(r.x) + '" cy="' + r1(r.y) + '" rx="' + s[1] + '" ry="' + s[2] + '" transform="rotate(' + r1(deg) + ' ' + r1(r.x) + ' ' + r1(r.y) + ')"/>');
    });
    parts.push('<use class="ct-art__glint" href="#ct-river" xlink:href="#ct-river"/>');
    /* Мосты поперёк реки */
    [150, 285, 452].forEach(function (x) {
      var r = riverAt(x), nx = -r.ty, ny = r.tx, h = 27;
      parts.push('<line class="ct-art__bridge" x1="' + r1(r.x - nx * h) + '" y1="' + r1(r.y - ny * h) + '" x2="' + r1(r.x + nx * h) + '" y2="' + r1(r.y + ny * h) + '"/>');
    });
    /* Пар над Енисеем — только в новогоднем режиме: зимой в Красноярске река не замерзает */
    [70, 215, 360, 505].forEach(function (x, i) {
      var r = riverAt(x);
      parts.push('<ellipse class="ct-art__mist" style="--d:' + (-i * 2.3) + 's" cx="' + r1(r.x) + '" cy="' + r1(r.y - 8) + '" rx="64" ry="11" filter="url(#ct-mist-blur)"/>');
    });
    parts.push('<text class="ct-art__river-label" dy="4"><textPath href="#ct-river" xlink:href="#ct-river" startOffset="17%">Енисей</textPath></text>');
    parts.push('<text class="ct-art__river-label ct-art__river-label--ny" dy="4"><textPath href="#ct-river" xlink:href="#ct-river" startOffset="14%">Енисей здесь не замерзает</textPath></text>');
    /* Подписи районов и города */
    var sun = px(92.985, 56.142), center = px(92.765, 56.026);
    parts.push('<text class="ct-art__district" x="' + r1(sun[0]) + '" y="' + r1(sun[1]) + '">Солнечный</text>');
    parts.push('<text class="ct-art__district" x="' + r1(center[0]) + '" y="' + r1(center[1]) + '">Центр</text>');
    parts.push('<text class="ct-art__city" x="' + (VB_W - 18) + '" y="' + (VB_H - 16) + '" text-anchor="end">Красноярск</text>');
    /* Роза ветров */
    parts.push('<g class="ct-art__compass" transform="translate(' + (VB_W - 40) + ' 48)"><circle r="17"/><path d="M0,-11 L5.5,5 L0,1.5 L-5.5,5 Z"/><text y="-23" text-anchor="middle">С</text></g>');
    /* Пунктир между адресами */
    if (pins.length > 1) {
      var a = pins[1], b = pins[0], dx = b.x - a.x, dy = b.y - a.y;
      var d = 'M' + r1(a.x) + ',' + r1(a.y) + ' C' + r1(a.x + dx * 0.12 + 18) + ',' + r1(a.y + dy * 0.42) + ' ' +
        r1(b.x - dx * 0.38) + ',' + r1(b.y - dy * 0.12) + ' ' + r1(b.x) + ',' + r1(b.y);
      parts.push('<path class="ct-art__route" d="' + d + '"/>');
    }
    parts.push('</svg>');
    return parts.join('');
  }

  /* ------------------------------------------------------------------
     Яндекс Карты: адрес виджета
     ------------------------------------------------------------------ */
  var MARKS = ['pm2rdm', 'pm2blm', 'pm2gnm', 'pm2vvm', 'pm2orm'];
  function mapUrl(locs, focus) {
    var geo = locs.filter(hasGeo);
    if (!geo.length) return '';
    var ll, z;
    if (focus != null && hasGeo(locs[focus])) { ll = [parseFloat(locs[focus].lon), parseFloat(locs[focus].lat)]; z = 15; }
    else {
      var lon = 0, lat = 0;
      geo.forEach(function (l) { lon += parseFloat(l.lon); lat += parseFloat(l.lat); });
      ll = [lon / geo.length, lat / geo.length];
      z = geo.length > 1 ? 11 : 15;
    }
    var pt = locs.map(function (l, i) { return hasGeo(l) ? parseFloat(l.lon).toFixed(6) + ',' + parseFloat(l.lat).toFixed(6) + ',' + MARKS[i % MARKS.length] : ''; }).filter(Boolean).join('~');
    return 'https://yandex.ru/map-widget/v1/?ll=' + ll[0].toFixed(6) + '%2C' + ll[1].toFixed(6) + '&z=' + z + '&pt=' + pt;
  }

  /* ------------------------------------------------------------------
     Разметка секции «Как нас найти»
     ------------------------------------------------------------------ */
  function placeCard(loc, i, active) {
    var area = [loc.area, loc.city, loc.zip].filter(Boolean).join(', ');
    var feats = (loc.features || []).filter(Boolean);
    var yRoute = L.links.route(loc, 'yandex'), gRoute = L.links.route(loc, '2gis');
    return '<article class="ct-place' + (i === active ? ' is-active' : '') + '" data-place="' + i + '">' +
      '<div class="ct-place__top">' +
        '<span class="ct-place__icon" aria-hidden="true">' + L.icon(locIcon(loc)) + '</span>' +
        '<div class="ct-place__heading">' +
          '<h3 class="ct-place__title">' + esc(loc.title || loc.kind || 'Адрес') + '</h3>' +
          (loc.kind && loc.kind !== loc.title ? '<p class="ct-place__kind">' + esc(loc.kind) + '</p>' : '') +
        '</div>' +
      '</div>' +
      '<p class="ct-place__addr">' + esc(loc.address || '') + '</p>' +
      (area ? '<p class="ct-place__area">' + esc(area) + '</p>' : '') +
      statusHtml(loc, i) +
      hoursHtml(loc) +
      holidaysHtml(loc) +
      (loc.note ? '<p class="ct-place__note">' + L.icon('info', { size: 'sm' }) + '<span>' + esc(loc.note) + '</span></p>' : '') +
      (feats.length ? '<ul class="ct-feats" role="list">' + feats.map(function (f) { return '<li class="ct-feat">' + L.icon(featureIcon(f), { size: 'sm' }) + '<span>' + esc(f) + '</span></li>'; }).join('') + '</ul>' : '') +
      '<div class="ct-place__actions">' +
        (yRoute ? '<a class="btn btn--sm btn--ink" href="' + esc(yRoute) + '"' + EXT + '>' + L.icon('route') + '<span>Маршрут в Яндекс Картах</span></a>' : '') +
        (gRoute ? '<a class="btn btn--sm btn--ghost" href="' + esc(gRoute) + '"' + EXT + '>' + L.icon('navigation') + '<span>Маршрут в 2ГИС</span></a>' : '') +
        (hasGeo(loc) ? '<button type="button" class="ct-place__locate" data-locate="' + i + '" aria-label="Показать «' + esc(loc.title || loc.address) + '» на схеме">' + L.icon('map-pin') + '<span>На схеме</span></button>' : '') +
      '</div>' +
    '</article>';
  }

  function calloutHtml(loc, i) {
    if (!loc) return '';
    var y = L.links.route(loc, 'yandex');
    return '<span class="ct-callout__icon" aria-hidden="true">' + L.icon(locIcon(loc)) + '</span>' +
      '<span class="ct-callout__text"><b>' + esc(loc.title || loc.kind || '') + '</b><span>' + esc(loc.address || '') + '</span>' +
      statusHtml(loc, i, 'ct-status--mini') + '</span>' +
      (y ? '<a class="ct-callout__route" href="' + esc(y) + '"' + EXT + ' aria-label="Маршрут до адреса ' + esc(loc.address || '') + ' в Яндекс Картах">' + L.icon('route') + '</a>' : '');
  }

  function mapBlock(locs, active) {
    var geoLocs = locs.map(function (l, i) { return hasGeo(l) ? i : -1; }).filter(function (i) { return i >= 0; });
    if (!geoLocs.length) return '';
    var pts = locs.map(function (l) { return hasGeo(l) ? projectLoc(l) : null; });
    var pinsForArt = geoLocs.map(function (i) { return pts[i]; });
    var pins = geoLocs.map(function (i) {
      var l = locs[i], p = pts[i];
      var left = (p.x / VB_W * 100).toFixed(2), top = (p.y / VB_H * 100).toFixed(2);
      var side = p.x > VB_W * 0.5 ? ' ct-pin-wrap--left' : '';
      return '<div class="ct-pin-wrap' + side + (i === active ? ' is-active' : '') + '" style="left:' + left + '%;top:' + top + '%;--i:' + i + '">' +
        '<span class="ct-pin__ring" aria-hidden="true"></span>' +
        '<button type="button" class="ct-pin" data-pin="' + i + '" aria-pressed="' + (i === active ? 'true' : 'false') + '" aria-label="' + esc(plainText((l.title || '') + ', ' + (l.address || ''))) + '">' +
          '<span class="ct-pin__bubble">' + L.icon(locIcon(l)) + '</span>' +
          '<span class="ct-pin__label" aria-hidden="true"><b>' + esc(l.kind || l.title || '') + '</b><small>' + esc(l.address || '') + '</small></span>' +
        '</button>' +
      '</div>';
    }).join('');
    return '<figure class="ct-mapcol" data-reveal="foam">' +
      '<div class="ct-map" data-map role="group" aria-label="Схема: где находятся наши адреса">' +
        '<div class="ct-map__art" aria-hidden="true">' + artSvg(pinsForArt) + '</div>' +
        '<div class="ct-map__pins">' + pins + '</div>' +
        '<div class="ct-map__frame" id="ct-map-frame" data-map-frame hidden></div>' +
      '</div>' +
      '<figcaption class="ct-map__bar">' +
        '<div class="ct-callout" data-callout aria-live="polite">' + calloutHtml(locs[active], active) + '</div>' +
        '<button type="button" class="btn btn--sm btn--ghost ct-map__toggle" data-map-toggle aria-controls="ct-map-frame" aria-expanded="false">' + L.icon('map') + '<span>Показать карту</span></button>' +
      '</figcaption>' +
      '<p class="ct-map__hint">' + L.icon('info', { size: 'sm' }) + '<span>Карта загружается с сервера Яндекса только после нажатия кнопки.</span></p>' +
    '</figure>';
  }

  function reachBlock(ct) {
    var list = channels(ct);
    if (!list.length) return '';
    var main = list[0].key === 'phone' ? list.shift() : null;
    return '<div class="ct-reach" data-reveal="rise">' +
      (main ? '<a class="ct-call" href="' + esc(main.href) + '">' +
        '<span class="ct-call__icon" aria-hidden="true">' + L.icon('phone') + '</span>' +
        '<span class="ct-call__text"><span class="ct-call__label">Позвонить и записаться</span><span class="ct-call__num">' + esc(main.title) + '</span></span>' +
      '</a>' : '') +
      (list.length ? '<ul class="ct-chans" role="list">' + list.map(function (ch) {
        return '<li><a class="ct-chan ct-chan--' + ch.key + '" href="' + esc(ch.href) + '"' + (ch.ext ? EXT : '') + '>' +
          '<span class="ct-chan__icon" aria-hidden="true">' + L.icon(ch.icon) + '</span>' +
          '<span class="ct-chan__text"><b>' + esc(ch.title) + '</b><small>' + esc(ch.sub) + '</small></span></a></li>';
      }).join('') + '</ul>' : '') +
      '<button type="button" class="btn btn--lg ct-reach__book" data-action="book" data-source="contacts">' + L.icon('calendar-check') + '<span>Записаться</span></button>' +
    '</div>';
  }

  /* ------------------------------------------------------------------
     Секция contacts
     ------------------------------------------------------------------ */
  var CS = null; /* состояние смонтированной секции */

  L.section('contacts', {
    className: 'section contacts',
    render: function (c) {
      var ct = c.contacts || {}, locs = (c.locations || []).filter(Boolean);
      if (!locs.length && !channels(ct).length) return false;
      var lead = ct.bookingNote ? String(ct.bookingNote).replace(/[.\s]*$/, '.') : '';
      return '<div class="container">' +
        '<div class="ct-head section__head">' +
          '<h2 id="contacts-title" class="section__title">' + esc(ct.title || 'Как нас найти') + '</h2>' +
          (lead ? '<p class="section__lead">' + esc(lead) + '</p>' : '') +
        '</div>' +
        (locs.length ? '<div class="ct-layout' + (locs.some(hasGeo) ? '' : ' ct-layout--nomap') + '">' +
          '<div class="ct-places" data-reveal="stagger">' + locs.map(function (l, i) { return placeCard(l, i, 0); }).join('') + '</div>' +
          mapBlock(locs, 0) +
        '</div>' : '') +
        reachBlock(ct) +
      '</div>';
    },
    init: function (el, c) {
      var locs = (c.locations || []).filter(Boolean);
      var st = CS = { el: el, locs: locs, active: 0, live: false, focused: false, timers: [], offs: [] };
      var map = el.querySelector('[data-map]');

      function setActive(i, opts) {
        opts = opts || {};
        if (!locs[i]) return;
        st.active = i;
        L.$$('.ct-place', el).forEach(function (card) { card.classList.toggle('is-active', +card.getAttribute('data-place') === i); });
        L.$$('.ct-pin-wrap', el).forEach(function (w) {
          var b = w.querySelector('[data-pin]'), on = +b.getAttribute('data-pin') === i;
          w.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        var co = el.querySelector('[data-callout]');
        if (co) co.innerHTML = calloutHtml(locs[i], i);
        if (st.live && opts.focus) { st.focused = true; loadFrame(); }
      }

      function loadFrame() {
        var frame = el.querySelector('[data-map-frame]');
        var url = mapUrl(locs, st.focused ? st.active : null);
        if (!frame || !url) return;
        var ifr = frame.querySelector('iframe');
        if (!ifr) {
          ifr = document.createElement('iframe');
          ifr.className = 'ct-map__iframe';
          ifr.title = 'Карта: адреса «ЛиЛу» на Яндекс Картах';
          ifr.setAttribute('allowfullscreen', '');
          ifr.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
          ifr.addEventListener('load', function () { map.classList.remove('is-loading'); });
          frame.appendChild(ifr);
        }
        map.classList.add('is-loading');
        ifr.src = url;
      }
      function toggleMap(force) {
        var btn = el.querySelector('[data-map-toggle]'), frame = el.querySelector('[data-map-frame]');
        if (!btn || !frame || !map) return;
        var show = typeof force === 'boolean' ? force : !st.live;
        st.live = show;
        if (show) {
          frame.hidden = false;
          st.focused = false;
          loadFrame();
          map.classList.add('is-live');
        } else {
          map.classList.remove('is-live', 'is-loading');
          frame.replaceChildren();
          frame.hidden = true;
        }
        btn.setAttribute('aria-expanded', show ? 'true' : 'false');
        btn.innerHTML = show ? L.icon('x') + '<span>Скрыть карту</span>' : L.icon('map') + '<span>Показать карту</span>';
      }

      function onClick(e) {
        var t = e.target;
        var pin = t.closest('[data-pin]');
        if (pin) { setActive(+pin.getAttribute('data-pin'), { focus: true }); return; }
        var loc = t.closest('[data-locate]');
        if (loc) {
          setActive(+loc.getAttribute('data-locate'), { focus: true });
          if (map && window.matchMedia && window.matchMedia('(max-width: 900px)').matches) L.scrollTo(map);
          return;
        }
        if (t.closest('[data-map-toggle]')) toggleMap();
      }
      function onOver(e) {
        var card = e.target.closest && e.target.closest('.ct-place');
        L.$$('.ct-pin-wrap', el).forEach(function (w) {
          w.classList.toggle('is-hover', !!card && +w.querySelector('[data-pin]').getAttribute('data-pin') === +card.getAttribute('data-place'));
        });
      }
      function onLeave() { L.$$('.ct-pin-wrap.is-hover', el).forEach(function (w) { w.classList.remove('is-hover'); }); }
      el.addEventListener('click', onClick);
      el.addEventListener('pointerover', onOver);
      el.addEventListener('pointerleave', onLeave);
      st.offs.push(function () {
        el.removeEventListener('click', onClick);
        el.removeEventListener('pointerover', onOver);
        el.removeEventListener('pointerleave', onLeave);
      });

      /* Живой статус: раз в 30 секунд и при возвращении на вкладку */
      var refresh = function () { refreshStatuses(el, locs); };
      st.timers.push(setInterval(refresh, 30000));
      var onVis = function () { if (!document.hidden) refresh(); };
      document.addEventListener('visibilitychange', onVis);
      st.offs.push(function () { document.removeEventListener('visibilitychange', onVis); });

      /* Пузыри-булавки всплывают из реки, когда схема попадает в кадр */
      if (map) {
        if (L.motion.ok) map.classList.add('is-armed');
        st.offs.push(L.observe(map, function (vis) {
          map.classList.toggle('is-visible', vis);
          if (vis) map.classList.add('is-inview');
        }, { threshold: 0.2 }));
      }
    },
    destroy: function (el) {
      if (!CS) return;
      CS.timers.forEach(clearInterval);
      CS.offs.forEach(function (f) { try { f(); } catch (e) {} });
      CS = null;
    }
  });

  /* ------------------------------------------------------------------
     Подвал
     ------------------------------------------------------------------ */
  /* Гребень передней волны (viewBox 1440×140) — для сугробов */
  var CREST = [
    [[0, 64], [180, 20], [360, 18], [540, 48]],
    [[540, 48], [720, 78], [900, 84], [1080, 56]],
    [[1080, 56], [1260, 28], [1350, 30], [1440, 40]]
  ];
  var FRONT_WAVE = 'M0,64 C180,20 360,18 540,48 C720,78 900,84 1080,56 C1260,28 1350,30 1440,40 L1440,141 L0,141 Z';
  var BACK_WAVE = 'M0,72 C240,32 480,32 720,72 C960,112 1200,112 1440,72 C1680,32 1920,32 2160,72 C2400,112 2640,112 2880,72 L2880,141 L0,141 Z';
  function bez(s, t) {
    var u = 1 - t;
    return [
      u * u * u * s[0][0] + 3 * u * u * t * s[1][0] + 3 * u * t * t * s[2][0] + t * t * t * s[3][0],
      u * u * u * s[0][1] + 3 * u * u * t * s[1][1] + 3 * u * t * t * s[2][1] + t * t * t * s[3][1]
    ];
  }
  function driftsSvg() {
    var rnd = seeded(31122026), lumps = [];
    CREST.forEach(function (seg, si) {
      for (var k = 0; k < 6; k++) {
        if (si > 0 && k === 0) continue;
        var p = bez(seg, k / 5);
        var rx = 34 + Math.round(rnd() * 46), ry = 7 + Math.round(rnd() * 7);
        lumps.push('<ellipse cx="' + r1(p[0] + (rnd() - 0.5) * 30) + '" cy="' + r1(p[1] - 3) + '" rx="' + rx + '" ry="' + ry + '"/>');
      }
    });
    return '<g class="site-footer__snow"><path d="' + FRONT_WAVE + '" transform="translate(0 -9)"/>' + lumps.join('') + '</g>';
  }
  function bubblesHtml(n) {
    var out = [];
    for (var i = 0; i < n; i++) {
      var x = (4 + Math.random() * 92).toFixed(1), s = (6 + Math.random() * 16).toFixed(1);
      var d = (7 + Math.random() * 8).toFixed(1), del = (-Math.random() * 15).toFixed(1), dr = (Math.random() * 40 - 20).toFixed(1);
      out.push('<span class="site-footer__bubble" style="--x:' + x + '%;--s:' + s + 'px;--d:' + d + 's;--delay:' + del + 's;--drift:' + dr + 'px"></span>');
    }
    return out.join('');
  }
  function wordmark(c) {
    var name = (c.brand && c.brand.name) || 'ЛиЛу', logo = c.brand && c.brand.logo;
    var href = isHome() ? '#top' : 'index.html';
    if (logo) return '<a class="site-footer__mark site-footer__mark--img" href="' + href + '"' + (isHome() ? '' : ' data-no-scroll') + '><img class="site-footer__logo" data-media="' + esc(logo) + '" alt="' + esc(name + ', на главную') + '" loading="lazy"></a>';
    var letters = Array.from(name).map(function (ch, i, arr) {
      return '<span class="ft-mark__l" aria-hidden="true" style="--i:' + i + ';--n:' + arr.length + '">' + esc(ch) + '</span>';
    }).join('');
    return '<a class="site-footer__mark" href="' + href + '" aria-label="' + esc(name + ', на главную') + '">' + letters + '</a>';
  }

  var FS = null;

  L.section('footer', {
    render: function (c) {
      var ct = c.contacts || {}, legal = c.legal || {}, locs = (c.locations || []).filter(Boolean);
      var nav = (c.nav || []).filter(function (n) { return n && n.title; });
      var year = L.time.parts().y;
      var chans = channels(ct);
      var book = isHome()
        ? '<button type="button" class="btn site-footer__book" data-action="book" data-source="footer">' + L.icon('calendar-check') + '<span>Записаться</span></button>'
        : '<a class="btn site-footer__book" href="index.html#zapis">' + L.icon('calendar-check') + '<span>Записаться</span></a>';
      var req = [
        ['ИНН', L.legal.v(legal.inn, 12)],
        ['ОГРНИП', L.legal.v(legal.ogrnip, 15)]
      ];
      if (legal.registeredBy) req.push(['Зарегистрирован', legal.registeredBy]);
      if (legal.legalAddress) req.push(['Адрес', legal.legalAddress]);
      if (legal.rknNumber) req.push(['Номер в реестре операторов персональных данных', legal.rknNumber]);

      return '' +
        '<div class="site-footer__wave" aria-hidden="true">' +
          '<div class="site-footer__foam">' + bubblesHtml(14) + '</div>' +
          '<svg class="site-footer__back" viewBox="0 0 2880 140" preserveAspectRatio="none" focusable="false"><path d="' + BACK_WAVE + '"/></svg>' +
          '<svg class="site-footer__front" viewBox="0 0 1440 140" preserveAspectRatio="none" focusable="false">' + driftsSvg() + '<path class="site-footer__front-path" d="' + FRONT_WAVE + '"/></svg>' +
        '</div>' +
        '<div class="site-footer__body">' +
          '<div class="container">' +
            '<div class="site-footer__top">' +
              '<div class="site-footer__brand">' +
                wordmark(c) +
                (c.footer && c.footer.note ? '<p class="site-footer__note">' + esc(c.footer.note) + '</p>' : '') +
                book +
              '</div>' +
              (nav.length ? '<nav class="site-footer__col" aria-label="Разделы сайта"><h2 class="site-footer__h">Разделы</h2><ul class="site-footer__list" role="list">' +
                nav.map(function (n) { return '<li><a class="site-footer__link" href="' + esc(pageHref(n.href)) + '">' + esc(n.title) + '</a></li>'; }).join('') +
              '</ul></nav>' : '') +
              (chans.length ? '<div class="site-footer__col"><h2 class="site-footer__h">Связаться</h2><ul class="site-footer__list site-footer__list--contacts" role="list">' +
                chans.map(function (ch) {
                  var label = ch.key === 'telegram' ? 'Telegram ' + ch.sub : ch.title;
                  return '<li><a class="site-footer__link site-footer__link--icon' + (ch.key === 'phone' ? ' site-footer__link--big' : '') + '" href="' + esc(ch.href) + '"' + (ch.ext ? EXT : '') + '>' + L.icon(ch.icon) + '<span>' + esc(label) + '</span></a></li>';
                }).join('') +
              '</ul></div>' : '') +
              (locs.length ? '<div class="site-footer__col"><h2 class="site-footer__h">Адреса</h2><ul class="site-footer__list site-footer__places" role="list">' +
                locs.map(function (l) {
                  var hours = l.schedule ? L.time.groups(l).map(function (g) { return '<small>' + esc(g.days + ' ' + g.time) + '</small>'; }).join('') : '';
                  return '<li><a class="site-footer__place" href="' + esc(pageHref('#kontakty')) + '">' +
                    '<b>' + esc(l.kind || l.title || '') + '</b><span>' + esc(l.address || '') + '</span>' +
                    hours + '</a></li>';
                }).join('') +
              '</ul></div>' : '') +
            '</div>' +
            '<div class="site-footer__legal">' +
              '<div class="site-footer__owner">' +
                '<p class="site-footer__owner-name">' + esc(legal.ownerFull || 'Индивидуальный предприниматель') + '</p>' +
                '<dl class="site-footer__req">' + req.map(function (r) { return '<div><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>'; }).join('') + '</dl>' +
              '</div>' +
              '<ul class="site-footer__docs" role="list">' +
                '<li><a class="site-footer__link" href="privacy.html">Политика обработки персональных данных</a></li>' +
                '<li><a class="site-footer__link" href="consent.html">Согласие на обработку персональных данных</a></li>' +
                '<li><a class="site-footer__link" href="cookies.html">Политика cookie</a></li>' +
                '<li><a class="site-footer__link" href="terms.html">Условия оказания услуг</a></li>' +
                '<li><button type="button" class="site-footer__link site-footer__cookie" data-cookie-settings>' + L.icon('cookie', { size: 'sm' }) + '<span>Настройки cookie</span></button></li>' +
              '</ul>' +
              '<div class="site-footer__fine">' +
                '<p>Информация на сайте не является публичной офертой.</p>' +
                '<p>© ' + year + ' ' + esc((c.brand && c.brand.name) || 'ЛиЛу') + '</p>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>';
    },
    init: function (el) {
      var st = FS = { offs: [], raf: 0 };
      st.offs.push(L.observe(el, function (vis) { el.classList.toggle('is-visible', vis); }, { rootMargin: '120px' }));

      function onClick(e) {
        var b = e.target.closest && e.target.closest('[data-cookie-settings]');
        if (b) { e.preventDefault(); L.emit('cookies:open'); }
      }
      el.addEventListener('click', onClick);
      st.offs.push(function () { el.removeEventListener('click', onClick); });

      /* Буквы словесного знака вздуваются пузырями под курсором */
      var mark = el.querySelector('.site-footer__mark:not(.site-footer__mark--img)');
      if (mark && L.motion.ok && L.motion.fine) {
        var letters = L.$$('.ft-mark__l', mark);
        var cur = letters.map(function () { return 0; }), target = cur.slice(), rects = null, running = false;
        var measure = function () {
          rects = letters.map(function (l) { var r = l.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: Math.max(r.width, 20) }; });
        };
        var tick = function () {
          var moving = false;
          for (var i = 0; i < letters.length; i++) {
            cur[i] += (target[i] - cur[i]) * 0.14;
            if (Math.abs(target[i] - cur[i]) > 0.002) moving = true; else cur[i] = target[i];
            letters[i].style.setProperty('--b', cur[i].toFixed(3));
          }
          if (moving) st.raf = requestAnimationFrame(tick); else running = false;
        };
        var start = function () { if (!running) { running = true; st.raf = requestAnimationFrame(tick); } };
        var onMove = function (e) {
          if (!rects) measure();
          target = rects.map(function (r) {
            var d = Math.sqrt(Math.pow(e.clientX - r.x, 2) + Math.pow((e.clientY - r.y) * 1.3, 2));
            return Math.max(0, 1 - d / (r.w * 2.4));
          });
          start();
        };
        var onLeave = function () { target = target.map(function () { return 0; }); start(); };
        var reset = function () { rects = null; };
        mark.addEventListener('pointerenter', measure);
        mark.addEventListener('pointermove', onMove);
        mark.addEventListener('pointerleave', onLeave);
        window.addEventListener('resize', reset, { passive: true });
        window.addEventListener('scroll', reset, { passive: true });
        st.offs.push(function () {
          mark.removeEventListener('pointerenter', measure);
          mark.removeEventListener('pointermove', onMove);
          mark.removeEventListener('pointerleave', onLeave);
          window.removeEventListener('resize', reset);
          window.removeEventListener('scroll', reset);
          cancelAnimationFrame(st.raf);
        });
      }
    },
    destroy: function () {
      if (!FS) return;
      FS.offs.forEach(function (f) { try { f(); } catch (e) {} });
      cancelAnimationFrame(FS.raf);
      FS = null;
    }
  });
})();
