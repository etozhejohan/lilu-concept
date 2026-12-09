/* =====================================================================
   ЛиЛу — секция «Работы мастера» (#raboty)
   • Сравнение «до/после»: гребень-ручка «расчёсывает» шерсть — слева
     аккуратный результат, справа исходное состояние. Мышь, палец,
     клавиатура (role="slider"). Без фото — своя SVG-пара: лохматая
     кошка → стрижка «под льва» с бантиком.
   • Живая мозаика работ: раскладка «по кратчайшей колонке», фильтры
     с анимацией перестановки (FLIP), всплытие плиток пузырями при
     первом показе, наклон и «пенная» маска при наведении.
   • Глобальный лайтбокс: Lilu.lightbox.open(items, index) и событие
     'lightbox:open'. Фото, видео-файлы и VK/Rutube/YouTube.
   ===================================================================== */
(function () {
  'use strict';
  var L = window.Lilu;
  if (!L) return;

  var ALL = 'Все';
  var ASPECTS = [0.8, 1.25, 1, 0.76, 1.3, 0.9, 1.15, 0.82, 1.05, 1.35];
  var INK = '#2A1530';
  var EASE_OUT = 'cubic-bezier(.22, 1, .36, 1)';
  var EASE_SPRING = 'cubic-bezier(.34, 1.56, .64, 1)';
  var esc = L.esc;
  var seq = 0;
  var controllers = [];

  function motion() { return L.motion.ok; }
  function fine() { return L.motion.fine; }

  /* ------------------------------------------------------------------
     Генераторы SVG
     ------------------------------------------------------------------ */
  function f1(n) { return Math.round(n * 10) / 10; }
  function rng(seed) {
    var s = seed % 2147483647; if (s <= 0) s += 2147483646;
    return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; };
  }
  /* Взъерошенный контур: впадины на эллипсе, вершины прядей — контрольные точки наружу */
  function tuftPath(cx, cy, rx, ry, n, amp, seed) {
    var r = rng(seed), a0 = r() * Math.PI * 2, v = [], p = [], i;
    for (i = 0; i < n; i++) {
      var t = a0 + (i / n) * Math.PI * 2, kv = 0.93 + r() * 0.07;
      v.push([cx + Math.cos(t) * rx * kv, cy + Math.sin(t) * ry * kv]);
      var tp = a0 + ((i + 0.5 + (r() - 0.5) * 0.6) / n) * Math.PI * 2, kp = 1 + amp * (0.4 + r() * 0.95);
      p.push([cx + Math.cos(tp) * rx * kp, cy + Math.sin(tp) * ry * kp]);
    }
    var d = 'M' + f1(v[0][0]) + ' ' + f1(v[0][1]);
    for (i = 0; i < n; i++) {
      var q = p[i], w = v[(i + 1) % n];
      d += 'Q' + f1(q[0]) + ' ' + f1(q[1]) + ' ' + f1(w[0]) + ' ' + f1(w[1]);
    }
    return d + 'Z';
  }
  /* Ровные «фестоны» — аккуратно уложенная шерсть */
  function scallopPath(cx, cy, r0, n, k) {
    k = k || 1.15;
    var pts = [], i;
    for (i = 0; i < n; i++) {
      var t = (i / n) * Math.PI * 2 - Math.PI / 2;
      pts.push([cx + Math.cos(t) * r0, cy + Math.sin(t) * r0]);
    }
    var ar = f1(r0 * Math.sin(Math.PI / n) * k);
    var d = 'M' + f1(pts[0][0]) + ' ' + f1(pts[0][1]);
    for (i = 1; i <= n; i++) { var q = pts[i % n]; d += 'A' + ar + ' ' + ar + ' 0 0 1 ' + f1(q[0]) + ' ' + f1(q[1]); }
    return d + 'Z';
  }
  /* Колтун — маленькая спираль */
  function spiral(cx, cy, r) {
    var d = 'M' + f1(cx + r) + ' ' + f1(cy), rr = r, sign = -1;
    for (var i = 0; i < 4; i++) {
      var nr = rr * 0.7, ar = f1((rr + nr) / 2);
      d += 'A' + ar + ' ' + ar + ' 0 0 1 ' + f1(cx + sign * nr) + ' ' + f1(cy);
      rr = nr; sign = -sign;
    }
    return d;
  }
  /* Четырёхлучевая искорка */
  function star(x, y, s) {
    return 'M' + x + ' ' + (y - s) + 'Q' + x + ' ' + y + ' ' + (x + s) + ' ' + y + 'Q' + x + ' ' + y + ' ' + x + ' ' + (y + s) +
      'Q' + x + ' ' + y + ' ' + (x - s) + ' ' + y + 'Q' + x + ' ' + y + ' ' + x + ' ' + (y - s) + 'Z';
  }
  function bubble(x, y, r) {
    return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="#fff" fill-opacity=".28" stroke="#fff" stroke-width="3"/>' +
      '<path d="M' + f1(x - r * 0.62) + ' ' + f1(y - r * 0.05) + 'A' + f1(r * 0.62) + ' ' + f1(r * 0.62) + ' 0 0 1 ' + f1(x - r * 0.05) + ' ' + f1(y - r * 0.62) + '" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>';
  }

  var EARS =
    '<path d="M326 198L334 86L394 164Z"/><path d="M474 198L466 86L406 164Z"/>';
  var EARS_IN =
    '<path d="M338 178L341 112L380 160Z"/><path d="M462 178L459 112L420 160Z"/>';
  var NOSE = '<path d="M391 268Q400 263 409 268Q405 277 400 279Q395 277 391 268Z" fill="#F3A9C6" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>';

  /* До: лохматая кошка с колтунами, недовольно щурится */
  function catBefore(id) {
    var tangles = [[318, 420, 13], [470, 448, 11], [414, 500, 12], [356, 474, 9], [500, 390, 9], [292, 360, 8]]
      .map(function (t) { return '<path d="' + spiral(t[0], t[1], t[2]) + '"/>'; }).join('');
    var furLines = [
      'M300 392q12 -14 6 -30', 'M332 330q8 16 -2 30', 'M466 330q-10 16 0 32', 'M500 430q14 6 20 24', 'M282 450q-12 10 -10 28',
      'M380 520q6 -14 20 -16', 'M440 384q-6 14 4 26', 'M520 360q10 -10 8 -26'
    ].map(function (d) { return '<path d="' + d + '"/>'; }).join('');
    var loose = [
      'M162 176q14 -12 28 -2q12 9 24 -4', 'M604 142q10 -12 24 -6q12 6 22 -6', 'M640 336q12 -8 22 2q10 9 20 -2',
      'M150 372q14 -8 24 4q8 10 20 0', 'M214 520q12 -10 24 -2', 'M676 236q8 -12 20 -8'
    ].map(function (d) { return '<path d="' + d + '"/>'; }).join('');
    return '<svg class="gallery-art" viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">' +
      '<defs><radialGradient id="gb' + id + '" cx="50%" cy="38%" r="78%"><stop offset="0" stop-color="#F7F3F9"/><stop offset="1" stop-color="#D6CCDF"/></radialGradient></defs>' +
      '<rect width="800" height="600" fill="url(#gb' + id + ')"/>' +
      '<g fill="none" stroke="' + INK + '" stroke-opacity=".28" stroke-width="3" stroke-linecap="round">' + loose + '</g>' +
      '<ellipse cx="400" cy="552" rx="230" ry="20" fill="' + INK + '" opacity=".09"/>' +
      '<g stroke="' + INK + '" stroke-width="4" stroke-linejoin="round">' +
        '<path d="' + tuftPath(585, 466, 94, 42, 26, 0.5, 7) + '" transform="rotate(-30 585 466)" fill="#CBBDD8"/>' +
        '<path d="' + tuftPath(400, 426, 152, 126, 46, 0.34, 11) + '" fill="#D3C6DF"/>' +
        '<path d="' + tuftPath(356, 540, 36, 18, 12, 0.4, 5) + '" fill="#DCD1E6"/>' +
        '<path d="' + tuftPath(444, 540, 36, 18, 12, 0.4, 9) + '" fill="#DCD1E6"/>' +
        '<g fill="#D3C6DF">' + EARS + '</g>' +
      '</g>' +
      '<g fill="#F3A9C6">' + EARS_IN + '</g>' +
      '<g fill="none" stroke="' + INK + '" stroke-opacity=".5" stroke-width="2.6" stroke-linecap="round">' + tangles + furLines + '</g>' +
      '<path d="' + tuftPath(400, 238, 122, 106, 42, 0.3, 23) + '" fill="#D9CDE4" stroke="' + INK + '" stroke-width="4" stroke-linejoin="round"/>' +
      /* глаза: прищур */
      '<g stroke="' + INK + '" stroke-width="3" stroke-linejoin="round">' +
        '<path d="M338 246Q360 230 382 246Q360 260 338 246Z" fill="#F4E3A0"/>' +
        '<path d="M418 246Q440 230 462 246Q440 260 418 246Z" fill="#F4E3A0"/>' +
      '</g>' +
      '<ellipse cx="362" cy="249" rx="4.5" ry="7.5" fill="' + INK + '"/><ellipse cx="438" cy="249" rx="4.5" ry="7.5" fill="' + INK + '"/>' +
      '<path d="M333 247Q360 224 387 247Z" fill="#D9CDE4"/><path d="M413 247Q440 224 467 247Z" fill="#D9CDE4"/>' +
      '<g fill="none" stroke="' + INK + '" stroke-linecap="round">' +
        '<path d="M336 247L384 247M416 247L464 247" stroke-width="3.5"/>' +
        '<path d="M346 196Q362 222 352 256M358 194Q376 218 370 238M452 200Q440 216 446 236" stroke-width="2.5"/>' +
      '</g>' +
      NOSE +
      '<g fill="none" stroke="' + INK + '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M400 279L400 286M386 295Q393 287 400 286Q407 287 414 295"/>' +
        '<path d="M332 276Q302 268 270 277M332 284Q300 289 274 303M334 291Q312 305 296 323M468 276Q498 268 530 277M468 284Q500 289 526 303M466 291Q488 305 504 323" stroke-width="2.2"/>' +
      '</g>' +
    '</svg>';
  }

  /* После: стрижка «под льва» — грива, сапожки, помпон на хвосте, бантик */
  function catAfter(id) {
    var maneMarks = '';
    for (var i = 0; i < 18; i++) {
      var t = (i / 18) * Math.PI * 2 + 0.17, r1 = 112, x = 400 + Math.cos(t) * r1, y = 238 + Math.sin(t) * r1;
      if (y > 300 && Math.abs(x - 400) < 60) continue;
      var tx = -Math.sin(t) * 9, ty = Math.cos(t) * 9;
      maneMarks += '<path d="M' + f1(x - tx) + ' ' + f1(y - ty) + 'Q' + f1(x + Math.cos(t) * 8) + ' ' + f1(y + Math.sin(t) * 8) + ' ' + f1(x + tx) + ' ' + f1(y + ty) + '"/>';
    }
    return '<svg class="gallery-art" viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">' +
      '<defs><radialGradient id="ga' + id + '" cx="50%" cy="40%" r="78%"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#FAD9E8"/></radialGradient></defs>' +
      '<rect width="800" height="600" fill="url(#ga' + id + ')"/>' +
      bubble(150, 440, 30) + bubble(668, 470, 20) + bubble(128, 250, 13) + bubble(690, 110, 16) +
      '<g fill="#FFC94D">' +
        '<path d="' + star(232, 166, 18) + '"/><path d="' + star(580, 136, 24) + '"/><path d="' + star(606, 290, 12) + '"/>' +
        '<path d="' + star(214, 384, 14) + '"/><path d="' + star(664, 216, 10) + '"/>' +
      '</g>' +
      '<ellipse cx="400" cy="552" rx="230" ry="20" fill="' + INK + '" opacity=".08"/>' +
      /* хвост с помпоном */
      '<path d="M492 514C560 530 614 490 612 402" fill="none" stroke="' + INK + '" stroke-width="27" stroke-linecap="round"/>' +
      '<path d="M492 514C560 530 614 490 612 402" fill="none" stroke="#F7EFF8" stroke-width="19" stroke-linecap="round"/>' +
      '<g stroke="' + INK + '" stroke-width="4" stroke-linejoin="round">' +
        '<path d="' + scallopPath(612, 390, 27, 11, 1.2) + '" fill="#D3C6DF"/>' +
        /* тело и задние лапы */
        '<ellipse cx="330" cy="500" rx="48" ry="40" fill="#F7EFF8"/><ellipse cx="470" cy="500" rx="48" ry="40" fill="#F7EFF8"/>' +
        '<path d="M334 318C300 372 286 466 314 534L486 534C514 466 500 372 466 318Z" fill="#F7EFF8"/>' +
        '<path d="' + scallopPath(300, 532, 19, 9, 1.2) + '" fill="#D3C6DF"/><path d="' + scallopPath(500, 532, 19, 9, 1.2) + '" fill="#D3C6DF"/>' +
        /* передние лапы в «сапожках» */
        '<rect x="348" y="404" width="32" height="128" rx="16" fill="#F7EFF8"/><rect x="420" y="404" width="32" height="128" rx="16" fill="#F7EFF8"/>' +
        '<path d="' + scallopPath(364, 530, 23, 10, 1.2) + '" fill="#D3C6DF"/><path d="' + scallopPath(436, 530, 23, 10, 1.2) + '" fill="#D3C6DF"/>' +
        /* грива */
        '<path d="' + scallopPath(400, 238, 130, 20, 1.22) + '" fill="#D3C6DF"/>' +
      '</g>' +
      '<g fill="none" stroke="' + INK + '" stroke-opacity=".35" stroke-width="2.5" stroke-linecap="round">' + maneMarks + '</g>' +
      '<g fill="#E8DEEF" stroke="' + INK + '" stroke-width="4" stroke-linejoin="round">' + EARS + '</g>' +
      '<g fill="#F3A9C6">' + EARS_IN + '</g>' +
      '<ellipse cx="400" cy="242" rx="92" ry="84" fill="#E8DEEF" stroke="' + INK + '" stroke-width="4"/>' +
      '<ellipse cx="346" cy="278" rx="15" ry="8" fill="#F3A9C6" opacity=".65"/><ellipse cx="454" cy="278" rx="15" ry="8" fill="#F3A9C6" opacity=".65"/>' +
      '<g fill="none" stroke="' + INK + '" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M340 252Q358 232 376 252M424 252Q442 232 460 252" stroke-width="4.5"/>' +
        '<path d="M400 279L400 285M386 287Q393 296 400 285Q407 296 414 287" stroke-width="3"/>' +
        '<path d="M332 276L272 268M332 284L270 287M334 292L276 305M468 276L528 268M468 284L530 287M466 292L524 305" stroke-width="2.2"/>' +
      '</g>' +
      NOSE +
      /* бантик (цвет — акцент сайта, в новогоднем режиме — клюквенный) */
      '<g class="acc" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round">' +
        '<path d="M396 342L380 374L392 368L398 378Z"/><path d="M404 342L420 374L408 368L402 378Z"/>' +
        '<path d="M400 334C384 314 352 314 354 334C352 354 384 354 400 334Z"/>' +
        '<path d="M400 334C416 314 448 314 446 334C448 354 416 354 400 334Z"/>' +
        '<circle cx="400" cy="334" r="10"/>' +
      '</g>' +
      '<path d="M364 326Q372 320 380 326" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="3" stroke-linecap="round"/>' +
    '</svg>';
  }

  /* Ручка-гребень: крупные зубцы сверху, частые — снизу, как у настоящего гребня грумера */
  function combSvg(id) {
    var teeth = '';
    for (var i = 0; i < 6; i++) teeth += '<rect x="34" y="' + (10 + i * 10.5) + '" width="' + (i % 2 ? 16 : 19) + '" height="5" rx="2.5"/>';
    for (var j = 0; j < 9; j++) teeth += '<rect x="34" y="' + (74 + j * 6.6) + '" width="' + (j % 2 ? 14 : 17) + '" height="3.4" rx="1.7"/>';
    return '<svg class="gallery-ba__comb" viewBox="0 0 56 140" aria-hidden="true" focusable="false">' +
      '<defs><pattern id="gc' + id + '" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="10" fill="#fff"/></pattern></defs>' +
      '<g class="acc" stroke="' + INK + '" stroke-width="1.6">' + teeth + '</g>' +
      '<rect class="acc" x="18" y="3" width="18" height="134" rx="9" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<rect class="gallery-ba__cane" x="18" y="3" width="18" height="134" rx="9" fill="url(#gc' + id + ')"/>' +
      '<rect x="22.5" y="12" width="4" height="48" rx="2" fill="#fff" opacity=".6"/>' +
    '</svg>';
  }

  /* Заглушки мозаики: линейные силуэты на радужной плёнке */
  function phArt(kind) {
    var s = ' stroke="' + INK + '" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"';
    var W = 'rgba(255,255,255,.62)', W2 = 'rgba(255,255,255,.86)';
    var body;
    if (kind === 'cat') {
      body = '<path d="M60 100L64 42L100 74" fill="' + W + '"' + s + '/><path d="M140 100L136 42L100 74" fill="' + W + '"' + s + '/>' +
        '<ellipse cx="100" cy="114" rx="54" ry="46" fill="' + W2 + '"' + s + '/>' +
        '<path d="M70 108Q82 98 94 108Q82 118 70 108ZM106 108Q118 98 130 108Q118 118 106 108Z" fill="' + INK + '"/>' +
        '<path d="M94 124Q100 120 106 124Q103 130 100 131Q97 130 94 124Z" fill="#F3A9C6"' + s + ' stroke-width="2.5"/>' +
        '<path d="M100 131L100 136M91 139Q96 145 100 136Q104 145 109 139M58 122L32 116M58 130L30 134M142 122L168 116M142 130L170 134" fill="none"' + s + ' stroke-width="2.6"/>';
    } else if (kind === 'bubbles') {
      body = '<circle cx="84" cy="116" r="46" fill="rgba(255,255,255,.4)"' + s + '/>' +
        '<circle cx="146" cy="68" r="25" fill="rgba(255,255,255,.4)"' + s + '/>' +
        '<circle cx="150" cy="146" r="14" fill="rgba(255,255,255,.4)"' + s + '/>' +
        '<path d="M56 108A30 30 0 0 1 80 84M132 62A15 15 0 0 1 144 52" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>';
    } else if (kind === 'bow') {
      body = '<path d="M94 108L76 152L92 144L100 158Z" fill="' + W + '"' + s + '/><path d="M106 108L124 152L108 144L100 158Z" fill="' + W + '"' + s + '/>' +
        '<path d="M100 100C80 70 36 70 40 100C36 130 80 130 100 100Z" fill="' + W2 + '"' + s + '/>' +
        '<path d="M100 100C120 70 164 70 160 100C164 130 120 130 100 100Z" fill="' + W2 + '"' + s + '/>' +
        '<circle cx="100" cy="100" r="12" fill="' + W2 + '"' + s + '/>';
    } else {
      body = '<path d="' + scallopPath(100, 106, 64, 18, 1.25) + '" fill="' + W + '"' + s + '/>' +
        '<path d="M60 74L66 30L94 58" fill="' + W2 + '"' + s + '/><path d="M140 74L134 30L106 58" fill="' + W2 + '"' + s + '/>' +
        '<ellipse cx="100" cy="112" rx="44" ry="40" fill="' + W2 + '"' + s + '/>' +
        '<circle cx="84" cy="105" r="4.5" fill="' + INK + '"/><circle cx="116" cy="105" r="4.5" fill="' + INK + '"/>' +
        '<path d="M95 140Q100 154 105 140" fill="#F3A9C6"' + s + ' stroke-width="2.5"/>' +
        '<path d="M93 121Q100 117 107 121Q104 128 100 128Q96 128 93 121Z" fill="' + INK + '"/>' +
        '<path d="M100 128L100 134M90 135Q95 142 100 134Q105 142 110 135" fill="none"' + s + ' stroke-width="3"/>';
    }
    return '<svg class="gallery__ph-art" viewBox="0 0 200 200" aria-hidden="true" focusable="false">' + body + '</svg>';
  }

  /* ------------------------------------------------------------------
     Лайтбокс (глобальный)
     ------------------------------------------------------------------ */
  var VIDEO_EXT = /\.(mp4|webm|mov|m4v|ogv)(\?|#|$)/i;
  function normalizeItems(items) {
    return (items || []).map(function (it) {
      if (typeof it === 'string') it = { src: it };
      it = it || {};
      var src = it.src || it.url || it.thumb || '';
      if (!src) return null;
      var em = L.embed && L.embed.parse ? L.embed.parse(src) : null;
      var kind = 'image';
      if (em && em.provider !== 'file') kind = 'embed';
      else if (it.type === 'video' || VIDEO_EXT.test(src) || /^data:video/.test(src)) kind = 'video';
      return { src: src, kind: kind, embed: em, poster: it.poster || '', caption: it.caption || it.title || '', alt: it.alt || it.caption || it.title || '' };
    }).filter(Boolean);
  }

  var activeLb = null;
  function openLightbox(rawItems, startIndex) {
    var items = normalizeItems(rawItems);
    if (!items.length) return null;
    if (activeLb) activeLb.close();
    var n = items.length, index = -1, cur = null, drag = null, suppressClick = false;

    var stage = L.h('div', { class: 'gallery-lb__stage' });
    var prev = L.h('button', { class: 'gallery-lb__nav gallery-lb__nav--prev', type: 'button', 'aria-label': 'Предыдущее фото', html: L.icon('chevron-left', { size: 'lg' }) });
    var next = L.h('button', { class: 'gallery-lb__nav gallery-lb__nav--next', type: 'button', 'aria-label': 'Следующее фото', html: L.icon('chevron-right', { size: 'lg' }) });
    var cap = L.h('p', { class: 'gallery-lb__caption' });
    var count = L.h('span', { class: 'gallery-lb__count num', 'aria-hidden': 'true' });
    var live = L.h('p', { class: 'visually-hidden', 'aria-live': 'polite' });
    var bar = L.h('div', { class: 'gallery-lb__bar' }, cap, count);
    var root = L.h('div', { class: 'gallery-lb' + (n < 2 ? ' is-single' : '') }, stage, prev, next, bar, live);

    function slide(item) {
      var fig = L.h('figure', { class: 'gallery-lb__slide' });
      var box = L.h('div', { class: 'gallery-lb__media is-loading' });
      if (item.kind === 'image') {
        var img = L.h('img', { alt: item.alt || 'Работа мастера «ЛиЛу»', draggable: 'false', decoding: 'async' });
        img.addEventListener('load', function () { box.classList.remove('is-loading'); });
        img.addEventListener('error', function () { box.classList.remove('is-loading'); box.classList.add('is-broken'); });
        L.media.set(img, item.src, 'src');
        box.appendChild(img);
      } else if (item.kind === 'video') {
        var v = L.h('video', { controls: '', playsinline: '', preload: 'metadata' });
        v.addEventListener('loadedmetadata', function () { box.classList.remove('is-loading'); });
        v.addEventListener('error', function () { box.classList.remove('is-loading'); });
        if (item.poster) L.media.set(v, item.poster, 'poster');
        L.media.set(v, item.src, 'src');
        box.classList.add('is-video');
        box.appendChild(v);
      } else {
        var f = L.h('iframe', {
          src: item.embed.embedUrl, title: item.caption || 'Видео', loading: 'lazy',
          allow: 'autoplay; encrypted-media; fullscreen; picture-in-picture; screen-wake-lock',
          allowfullscreen: '', referrerpolicy: 'strict-origin-when-cross-origin'
        });
        f.addEventListener('load', function () { box.classList.remove('is-loading'); });
        box.classList.add('is-video');
        box.appendChild(f);
      }
      fig.appendChild(box);
      return fig;
    }
    function preload(i) {
      var it = items[(i % n + n) % n];
      if (!it || it.kind !== 'image') return;
      L.media.resolve(it.src).then(function (u) { if (u) { var im = new Image(); im.decoding = 'async'; im.src = u; } });
    }
    function go(i, dir, fromDx) {
      i = (i % n + n) % n;
      if (i === index && cur) return;
      L.$$('.gallery-lb__slide:not(.is-current)', stage).forEach(function (el) { el.remove(); });
      var old = cur;
      index = i;
      cur = slide(items[i]);
      cur.classList.add('is-current');
      stage.appendChild(cur);
      var it = items[i];
      cap.textContent = it.caption || '';
      cap.hidden = !it.caption;
      count.textContent = n > 1 ? (i + 1) + ' из ' + n : '';
      live.textContent = (it.kind === 'image' ? 'Фото ' : 'Видео ') + (i + 1) + ' из ' + n + (it.caption ? '. ' + it.caption : '');
      if (n > 1) { preload(i + 1); preload(i - 1); }
      if (!old) return;
      old.classList.remove('is-current');
      if (motion() && dir && old.animate) {
        var w = stage.clientWidth || 600;
        var out = old.animate([
          { transform: 'translate3d(' + (fromDx || 0) + 'px,0,0)', opacity: 1 },
          { transform: 'translate3d(' + (-dir * w * 0.4) + 'px,0,0) scale(.96)', opacity: 0 }
        ], { duration: 380, easing: EASE_OUT, fill: 'forwards' });
        out.onfinish = function () { old.remove(); };
        cur.animate([
          { transform: 'translate3d(' + (dir * w * 0.4) + 'px,0,0) scale(.96)', opacity: 0 },
          { transform: 'none', opacity: 1 }
        ], { duration: 460, easing: EASE_OUT });
      } else {
        old.remove();
      }
    }

    prev.addEventListener('click', function () { go(index - 1, -1); });
    next.addEventListener('click', function () { go(index + 1, 1); });

    /* Свайп влево/вправо — листать, вниз — закрыть */
    stage.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.target.closest('video, iframe, button')) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, axis: '', t: Date.now() };
    });
    stage.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id || !cur) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.axis) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        drag.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
        try { stage.setPointerCapture(e.pointerId); } catch (er) { /* нет захвата */ }
        root.classList.add('is-dragging');
      }
      drag.dx = dx; drag.dy = dy;
      if (drag.axis === 'x') cur.style.transform = 'translate3d(' + (n > 1 ? dx : dx * 0.25) + 'px,0,0)';
      else if (dy > 0) {
        cur.style.transform = 'translate3d(0,' + dy + 'px,0) scale(' + Math.max(0.85, 1 - dy / 1200) + ')';
        root.style.setProperty('--lb-fade', String(Math.max(0.35, 1 - dy / 420)));
      }
    });
    function endDrag(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var d = drag; drag = null;
      root.classList.remove('is-dragging');
      if (!d.axis || !cur) return;
      suppressClick = true; setTimeout(function () { suppressClick = false; }, 60);
      var v = Math.abs(d.axis === 'x' ? d.dx : d.dy) / Math.max(1, Date.now() - d.t);
      var el = cur;
      if (d.axis === 'x' && n > 1 && (Math.abs(d.dx) > 70 || v > 0.55)) {
        el.style.transform = '';
        go(index + (d.dx < 0 ? 1 : -1), d.dx < 0 ? 1 : -1, d.dx);
        return;
      }
      if (d.axis === 'y' && (d.dy > 130 || (d.dy > 40 && v > 0.6))) { api.close(); return; }
      var from = el.style.transform;
      el.style.transform = '';
      root.style.removeProperty('--lb-fade');
      if (motion() && el.animate && from) el.animate([{ transform: from }, { transform: 'none' }], { duration: 300, easing: EASE_SPRING });
    }
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);
    stage.addEventListener('click', function (e) {
      if (suppressClick) return;
      if (e.target === stage || e.target.classList.contains('gallery-lb__slide')) api.close();
    });

    var modal = L.ui.modal.open({
      className: 'gallery-lb-modal',
      label: 'Просмотр работ мастера',
      content: root,
      onClose: function () { if (activeLb === api) activeLb = null; }
    });
    modal.el.addEventListener('keydown', function (e) {
      if (e.target && /^(VIDEO|INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); if (n > 1) go(index + 1, 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); if (n > 1) go(index - 1, -1); }
    });
    var api = {
      close: function () { modal.close(); },
      go: function (i) { go(i, i > index ? 1 : -1); },
      get index() { return index; }
    };
    activeLb = api;
    go(Math.max(0, Math.min(n - 1, startIndex || 0)), 0);
    return api;
  }
  L.lightbox = { open: openLightbox, close: function () { if (activeLb) activeLb.close(); } };
  L.on('lightbox:open', function (d) { if (d && d.items) openLightbox(d.items, d.index || 0); });

  /* ------------------------------------------------------------------
     Сравнение «до/после»
     ------------------------------------------------------------------ */
  function pairLayers(pair, id) {
    pair = pair || {};
    if (pair.before && pair.after) {
      var cap = pair.caption ? ': ' + pair.caption : '';
      return {
        photo: true,
        after: '<img data-media="' + esc(pair.after) + '" alt="' + esc('После груминга' + cap) + '" draggable="false" decoding="async">',
        before: '<img data-media="' + esc(pair.before) + '" alt="' + esc('До груминга' + cap) + '" draggable="false" decoding="async">'
      };
    }
    return {
      photo: false,
      after: '<div class="gallery-ba__art" role="img" aria-label="Иллюстрация: та же кошка после стрижки «под льва», с бантиком">' + catAfter(id) + '</div>',
      before: '<div class="gallery-ba__art" role="img" aria-label="Иллюстрация: лохматая кошка с колтунами до груминга">' + catBefore(id) + '</div>'
    };
  }

  function Compare(fig, pairs, labels) {
    var stage = L.$('.gallery-ba__stage', fig);
    var handle = L.$('.gallery-ba__handle', fig);
    var capEl = L.$('.gallery-ba__text', fig);
    var p = 50, dragging = false, pending = null, raf = 0, introDone = false, touched = false, off = [];

    function setP(v) {
      p = L.clamp(v, 0, 100);
      fig.style.setProperty('--p', p.toFixed(2) + '%');
      handle.style.transform = 'translate3d(' + (p / 100 * stage.clientWidth).toFixed(1) + 'px,0,0)';
      var r = Math.round(p);
      handle.setAttribute('aria-valuenow', String(r));
      handle.setAttribute('aria-valuetext', '«' + labels.after + '» показано на ' + r + '%');
      fig.classList.toggle('is-near-start', p < 17);
      fig.classList.toggle('is-near-end', p > 83);
    }
    function touch() {
      if (!touched) { touched = true; fig.classList.add('is-touched'); }
      stopIntro();
    }
    function fromEvent(e) {
      var r = stage.getBoundingClientRect();
      if (r.width) setP((e.clientX - r.left) / r.width * 100);
    }
    function startDrag(e) {
      dragging = true;
      fig.classList.add('is-dragging');
      try { stage.setPointerCapture(e.pointerId); } catch (er) { /* нет захвата */ }
      fromEvent(e);
    }
    function onDown(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      var onHandle = !!e.target.closest('.gallery-ba__handle');
      if (e.pointerType === 'mouse' || onHandle) {
        e.preventDefault();
        touch();
        if (onHandle) handle.focus({ preventScroll: true });
        startDrag(e);
      } else {
        /* палец: ждём, куда пойдёт жест — горизонталь тянет гребень, вертикаль прокручивает страницу */
        pending = { id: e.pointerId, x: e.clientX, y: e.clientY };
      }
    }
    function onMove(e) {
      if (dragging) { fromEvent(e); return; }
      if (!pending || e.pointerId !== pending.id) return;
      var dx = e.clientX - pending.x, dy = e.clientY - pending.y;
      if (Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) { pending = null; touch(); startDrag(e); }
      else if (Math.abs(dy) > 10) pending = null;
    }
    function onUp(e) {
      if (pending && e.type === 'pointerup' && e.pointerId === pending.id) { touch(); animateTo(pctOf(e)); }
      pending = null;
      if (!dragging) return;
      dragging = false;
      fig.classList.remove('is-dragging');
    }
    function pctOf(e) { var r = stage.getBoundingClientRect(); return r.width ? (e.clientX - r.left) / r.width * 100 : p; }
    function onKey(e) {
      var step = e.shiftKey ? 10 : 5, v = null;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') v = p - step;
      else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') v = p + step;
      else if (e.key === 'PageDown') v = p - 20;
      else if (e.key === 'PageUp') v = p + 20;
      else if (e.key === 'Home') v = 0;
      else if (e.key === 'End') v = 100;
      if (v === null) return;
      e.preventDefault(); touch(); setP(v);
    }
    function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
    function tween(points, durs, done) {
      cancelAnimationFrame(raf);
      var seg = 0, t0 = performance.now();
      (function step(now) {
        if (!L.motion.ok) { setP(points[points.length - 1]); if (done) done(); return; }
        var k = Math.min(1, (now - t0) / durs[seg]);
        setP(points[seg] + (points[seg + 1] - points[seg]) * ease(k));
        if (k >= 1) { seg++; t0 = now; if (seg >= durs.length) { raf = 0; if (done) done(); return; } }
        raf = requestAnimationFrame(step);
      })(t0);
    }
    function animateTo(v) {
      if (!motion()) { setP(v); return; }
      tween([p, L.clamp(v, 0, 100)], [380]);
    }
    function stopIntro() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }
    /* «Привет»: гребень прочёсывает шерсть туда и обратно */
    function intro() {
      if (introDone || touched || !motion()) return;
      introDone = true;
      tween([p, 84, 18, 50], [900, 1100, 750]);
    }
    function showPair(i, animate) {
      var pair = pairs[i] || {};
      var lay = pairLayers(pair, ++seq);
      L.$('.gallery-ba__layer--after', fig).innerHTML = lay.after;
      L.$('.gallery-ba__layer--before', fig).innerHTML = lay.before;
      fig.classList.toggle('is-art', !lay.photo);
      if (capEl) { capEl.textContent = pair.caption || ''; capEl.hidden = !pair.caption; }
      L.media.hydrate(fig);
      L.$$('.gallery-ba__pair', fig.parentNode).forEach(function (b, k) { b.setAttribute('aria-pressed', k === i ? 'true' : 'false'); });
      if (animate && motion()) {
        if (stage.animate) stage.animate([{ opacity: 0.35, transform: 'scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: EASE_OUT });
        tween([p, 74, 50], [500, 600]);
      } else setP(50);
    }

    stage.addEventListener('pointerdown', onDown);
    stage.addEventListener('pointermove', onMove);
    stage.addEventListener('pointerup', onUp);
    stage.addEventListener('pointercancel', onUp);
    stage.addEventListener('lostpointercapture', function () { if (dragging) { dragging = false; fig.classList.remove('is-dragging'); } });
    stage.addEventListener('dragstart', function (e) { e.preventDefault(); });
    handle.addEventListener('keydown', onKey);
    L.$$('.gallery-ba__pair', fig.parentNode).forEach(function (b) {
      b.addEventListener('click', function () { touch(); showPair(+b.getAttribute('data-i'), true); });
    });

    var ro = 'ResizeObserver' in window ? new ResizeObserver(function () { setP(p); }) : null;
    if (ro) ro.observe(stage); else { var onR = function () { setP(p); }; window.addEventListener('resize', onR); off.push(function () { window.removeEventListener('resize', onR); }); }
    off.push(L.observe(stage, function (vis) { if (vis) intro(); }, { threshold: 0.55 }));
    off.push(L.on('motion:change', function () { if (!motion()) { stopIntro(); setP(p); } }));

    setP(50);
    return {
      destroy: function () {
        stopIntro();
        if (ro) ro.disconnect();
        off.forEach(function (f) { try { f(); } catch (e) { /* уже снято */ } });
      }
    };
  }

  /* ------------------------------------------------------------------
     Мозаика работ с фильтрами
     ------------------------------------------------------------------ */
  function Mosaic(root, items) {
    var grid = L.$('.gallery__grid', root);
    var chips = L.$$('.gallery__chip', root);
    var countEl = L.$('.gallery__count', root);
    var live = L.$('.gallery__live', root);
    var tiles = L.$$('.gallery__tile', grid).map(function (li, i) {
      return { li: li, inner: li.firstElementChild, frame: li.firstElementChild.firstElementChild, item: items[i], aspect: ASPECTS[i % ASPECTS.length], visible: true, pos: null };
    });
    var filter = ALL, lastW = 0, awaiting = false, off = [], timers = [];

    function matches(t) { return filter === ALL || (t.item.tag || '') === filter; }
    function metrics(w) {
      var cols = w >= 1060 ? 4 : (w >= 680 ? 3 : 2);
      var gap = w >= 1060 ? 18 : (w >= 680 ? 14 : 10);
      return { cols: cols, gap: gap, colW: (w - gap * (cols - 1)) / cols };
    }
    function currentXY(el) {
      var m = getComputedStyle(el).transform;
      if (!m || m === 'none') return null;
      var v = m.match(/matrix(3d)?\(([^)]+)\)/);
      if (!v) return null;
      var a = v[2].split(',').map(parseFloat);
      return v[1] ? [a[12], a[13]] : [a[4], a[5]];
    }
    function layout(animate) {
      var W = grid.clientWidth;
      if (!W) return;
      lastW = W;
      var m = metrics(W), heights = [];
      for (var c = 0; c < m.cols; c++) heights.push(0);
      var anim = animate && motion() && !!grid.animate;
      var entering = 0, visibleCount = 0;
      if (anim) { grid.classList.add('is-animating'); timers.push(setTimeout(function () { grid.classList.remove('is-animating'); }, 700)); }

      tiles.forEach(function (t) {
        var show = matches(t);
        if (!show) {
          if (t.visible) {
            t.visible = false;
            t.li.setAttribute('inert', '');
            t.li.setAttribute('aria-hidden', 'true');
            t.li.classList.add('is-leaving');
            t.inner.getAnimations().forEach(function (a) { a.cancel(); });
            if (anim) {
              var a = t.inner.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.55)' }], { duration: 300, easing: 'cubic-bezier(.4,0,.8,.4)', fill: 'forwards' });
              a.onfinish = function () { if (!t.visible) t.li.classList.add('is-out'); };
            } else t.li.classList.add('is-out');
          } else if (!t.li.classList.contains('is-out') && !anim) t.li.classList.add('is-out');
          return;
        }
        visibleCount++;
        var col = 0;
        for (var k = 1; k < m.cols; k++) if (heights[k] < heights[col] - 0.5) col = k;
        var x = col * (m.colW + m.gap), y = heights[col], h = m.colW / t.aspect;
        heights[col] += h + m.gap;
        var wasVisible = t.visible, from = anim && wasVisible ? currentXY(t.li) : null;
        t.li.getAnimations().forEach(function (a) { a.cancel(); });
        t.li.style.width = m.colW.toFixed(2) + 'px';
        t.li.style.height = h.toFixed(2) + 'px';
        t.li.style.transform = 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0)';
        if (!wasVisible) {
          t.visible = true;
          t.li.removeAttribute('inert');
          t.li.removeAttribute('aria-hidden');
          t.li.classList.remove('is-out', 'is-leaving');
          t.inner.getAnimations().forEach(function (a) { a.cancel(); });
          if (anim) {
            t.inner.animate([{ opacity: 0, transform: 'scale(.55) translateY(18px)' }, { opacity: 1, transform: 'none' }],
              { duration: 620, delay: 120 + entering * 55, easing: EASE_SPRING, fill: 'backwards' });
            entering++;
          }
        } else if (from && (Math.abs(from[0] - x) > 0.5 || Math.abs(from[1] - y) > 0.5)) {
          t.li.animate([{ transform: 'translate3d(' + from[0] + 'px,' + from[1] + 'px,0)' }, { transform: t.li.style.transform }],
            { duration: 680, easing: EASE_OUT });
        }
        t.pos = [x, y];
      });
      var H = Math.max(0, Math.max.apply(null, heights) - m.gap);
      grid.style.height = H.toFixed(1) + 'px';
      return visibleCount;
    }
    function setFilter(f, fromUser) {
      if (f === filter) return;
      if (awaiting) finishEntrance(true);
      filter = f;
      chips.forEach(function (c) { c.setAttribute('aria-pressed', c.getAttribute('data-filter') === f ? 'true' : 'false'); });
      var shown = layout(fromUser);
      var txt = shown + ' ' + L.fmt.plural(shown, ['работа', 'работы', 'работ']);
      if (countEl) countEl.textContent = txt;
      if (live) live.textContent = 'Показано: ' + txt;
    }
    /* Первое появление: плитки всплывают, как пузыри, сверху вниз */
    function finishEntrance(instant) {
      if (!awaiting) return;
      awaiting = false;
      if (instant) { grid.classList.remove('is-awaiting'); return; }
      var order = tiles.filter(function (t) { return t.visible; }).sort(function (a, b) { return (a.pos[1] - b.pos[1]) || (a.pos[0] - b.pos[0]); });
      order.forEach(function (t, i) { t.inner.style.setProperty('--d', (i * 0.07).toFixed(2) + 's'); });
      grid.classList.add('is-entering');
      requestAnimationFrame(function () { grid.classList.remove('is-awaiting'); });
      timers.push(setTimeout(function () {
        grid.classList.remove('is-entering');
        tiles.forEach(function (t) { t.inner.style.removeProperty('--d'); });
      }, 900 + order.length * 70));
    }

    chips.forEach(function (c) { c.addEventListener('click', function () { setFilter(c.getAttribute('data-filter'), true); }); });

    /* Наклон и блик плёнки за курсором */
    grid.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse' || !fine() || !motion()) return;
      var li = e.target.closest('.gallery__tile');
      if (!li) return;
      var fr = li.querySelector('button.gallery__frame');
      if (!fr) return;
      var r = li.getBoundingClientRect();
      var px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
      fr.style.setProperty('--ry', (px * 9).toFixed(2) + 'deg');
      fr.style.setProperty('--rx', (-py * 7).toFixed(2) + 'deg');
      fr.style.setProperty('--mx', ((px + 0.5) * 100).toFixed(1) + '%');
      fr.style.setProperty('--my', ((py + 0.5) * 100).toFixed(1) + '%');
    });
    grid.addEventListener('pointerout', function (e) {
      var li = e.target.closest('.gallery__tile');
      if (!li || (e.relatedTarget && li.contains(e.relatedTarget))) return;
      var fr = li.querySelector('.gallery__frame');
      if (fr) { fr.style.setProperty('--rx', '0deg'); fr.style.setProperty('--ry', '0deg'); }
    });

    /* Открытие фото в лайтбоксе — только видимые настоящие фото */
    grid.addEventListener('click', function (e) {
      var btn = e.target.closest('button.gallery__frame');
      if (!btn) return;
      var list = tiles.filter(function (t) { return t.visible && (t.item.src || t.item.thumb); });
      var idx = list.findIndex(function (t) { return t.frame === btn; });
      openLightbox(list.map(function (t) {
        return { src: t.item.src || t.item.thumb, type: t.item.type || 'image', caption: t.item.caption || '', alt: t.item.alt || t.item.caption || '' };
      }), Math.max(0, idx));
    });

    layout(false);
    var initial = tiles.filter(function (t) { return t.visible; }).length;
    if (countEl) countEl.textContent = initial + ' ' + L.fmt.plural(initial, ['работа', 'работы', 'работ']);

    if (motion() && 'IntersectionObserver' in window) {
      awaiting = true;
      grid.classList.add('is-awaiting');
      off.push(L.observe(grid, function (vis) { if (vis) finishEntrance(false); }, { rootMargin: '0px 0px -12% 0px' }));
    }

    /* Перекладка — в следующем кадре: layout меняет высоту сетки, а менять наблюдаемый размер
       внутри обработчика ResizeObserver нельзя (ошибка «loop completed with undelivered notifications») */
    var roRaf = 0;
    var ro = 'ResizeObserver' in window ? new ResizeObserver(function () {
      if (roRaf) return;
      roRaf = requestAnimationFrame(function () {
        roRaf = 0;
        if (Math.abs(grid.clientWidth - lastW) > 0.5) layout(false);
      });
    }) : null;
    off.push(function () { if (roRaf) cancelAnimationFrame(roRaf); });
    if (ro) ro.observe(grid);
    else { var onR = L.debounce(function () { layout(false); }, 120); window.addEventListener('resize', onR); off.push(function () { window.removeEventListener('resize', onR); }); }
    off.push(L.on('motion:change', function () { if (!motion()) finishEntrance(true); }));

    return {
      destroy: function () {
        if (ro) ro.disconnect();
        timers.forEach(clearTimeout);
        off.forEach(function (f) { try { f(); } catch (e) { /* уже снято */ } });
      }
    };
  }

  /* ------------------------------------------------------------------
     Разметка секции
     ------------------------------------------------------------------ */
  function tileHtml(it, i) {
    var src = it.thumb || it.src || '';
    var tag = it.tag || '';
    var label = it.alt || it.caption || (tag ? 'Работа мастера, ' + tag.toLowerCase() : 'Работа мастера «ЛиЛу»');
    var inner;
    if (src) {
      inner = '<button class="gallery__frame" type="button" aria-label="' + esc('Открыть фото: ' + label) + '">' +
        '<img data-media="' + esc(src) + '" alt="' + esc(label) + '" loading="lazy" decoding="async" draggable="false">' +
        '<span class="gallery__sheen" aria-hidden="true"></span>' +
        '<span class="gallery__look" aria-hidden="true">' + L.icon('eye') + 'Смотреть</span>' +
      '</button>';
    } else {
      var bx = [12, 78, 40, 90, 22, 64, 50, 8][i % 8], by = [20, 70, 88, 30, 52, 10, 64, 40][i % 8];
      inner = '<div class="gallery__frame media-ph is-ph" role="img" aria-label="' + esc('Место для фото' + (tag ? ': ' + tag.toLowerCase() : '')) + '" style="--bx:' + bx + '%;--by:' + by + '%">' +
        phArt(it.placeholder || 'dog') +
        '<span class="gallery__ph-note">Фото появится здесь</span>' +
      '</div>';
    }
    return '<li class="gallery__tile"><div class="gallery__inner">' + inner + '</div></li>';
  }

  function render(c) {
    var g = c.gallery || {};
    var items = Array.isArray(g.items) ? g.items.filter(Boolean) : [];
    var pairs = Array.isArray(g.beforeAfter) ? g.beforeAfter.filter(Boolean) : [];
    if (!items.length && !pairs.length) return false;
    var labels = { before: (c.hero && c.hero.beforeLabel) || 'До', after: (c.hero && c.hero.afterLabel) || 'После' };

    var html = '<div class="container">';

    /* Верх: заголовок + сравнение */
    html += '<div class="gallery__top' + (pairs.length ? '' : ' is-solo') + '">' +
      '<div class="gallery__aside">' +
        '<h2 id="gallery-title" class="section__title" data-reveal="rise">' + esc(g.title || 'Работы мастера') + '</h2>' +
        (g.lead ? '<p class="section__lead" data-reveal="rise" data-reveal-delay="0.12">' + esc(g.lead) + '</p>' : '') +
        (pairs.length ? '<p class="gallery__how">' + L.icon('comb') + '<span>Слева — ' + esc(labels.after.toLowerCase()) + ' груминга, справа — ' + esc(labels.before.toLowerCase()) + '.</span></p>' : '') +
      '</div>';
    if (pairs.length) {
      var id = ++seq;
      var lay = pairLayers(pairs[0], id);
      html += '<div class="gallery__ba">' +
        '<figure class="gallery-ba' + (lay.photo ? '' : ' is-art') + '" data-reveal="foam" style="--p:50%">' +
          '<span class="gallery-ba__foam" aria-hidden="true"><i class="gallery-ba__bubble"></i><i class="gallery-ba__bubble"></i><i class="gallery-ba__bubble"></i></span>' +
          '<div class="gallery-ba__stage">' +
            '<div class="gallery-ba__layer gallery-ba__layer--before">' + lay.before + '</div>' +
            '<div class="gallery-ba__layer gallery-ba__layer--after">' + lay.after + '</div>' +
            '<span class="gallery-ba__label gallery-ba__label--after" aria-hidden="true">' + esc(labels.after) + '</span>' +
            '<span class="gallery-ba__label gallery-ba__label--before" aria-hidden="true">' + esc(labels.before) + '</span>' +
            '<div class="gallery-ba__handle" role="slider" tabindex="0" aria-orientation="horizontal" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"' +
              ' aria-label="' + esc('Сравнение: ' + labels.after.toLowerCase() + ' и ' + labels.before.toLowerCase() + ' груминга') + '">' +
              '<span class="gallery-ba__line" aria-hidden="true"></span>' +
              combSvg(id) +
              '<span class="gallery-ba__tip" aria-hidden="true">Потяните</span>' +
            '</div>' +
          '</div>' +
          '<figcaption class="gallery-ba__caption">' +
            '<span class="gallery-ba__text"' + (pairs[0].caption ? '' : ' hidden') + '>' + esc(pairs[0].caption || '') + '</span>' +
            (pairs.length > 1 ? '<span class="gallery-ba__pairs" role="group" aria-label="Пары до и после">' +
              pairs.map(function (p, i) {
                var t = p.caption ? (p.caption.length > 26 ? p.caption.slice(0, 25) + '…' : p.caption) : 'Работа ' + (i + 1);
                return '<button type="button" class="chip gallery-ba__pair" data-i="' + i + '" aria-pressed="' + (i === 0 ? 'true' : 'false') + '">' + esc(t) + '</button>';
              }).join('') + '</span>' : '') +
          '</figcaption>' +
        '</figure>' +
      '</div>';
    }
    html += '</div>';

    /* Низ: фильтры + мозаика */
    if (items.length) {
      var counts = {};
      items.forEach(function (it) { var t = it.tag || ''; counts[t] = (counts[t] || 0) + 1; });
      var filters = [ALL].concat((Array.isArray(g.filters) ? g.filters : []).filter(function (f) { return f && f !== ALL && counts[f]; }));
      html += '<div class="gallery__bar" data-reveal="rise">' +
        (filters.length > 1 ? '<div class="gallery__filters" role="group" aria-label="Фильтр работ">' +
          filters.map(function (f) {
            var n = f === ALL ? items.length : counts[f];
            return '<button type="button" class="chip gallery__chip" data-filter="' + esc(f) + '" aria-pressed="' + (f === ALL ? 'true' : 'false') + '">' +
              esc(f) + ' <span class="gallery__chip-n" aria-hidden="true">' + n + '</span></button>';
          }).join('') + '</div>' : '<span></span>') +
        '<span class="gallery__count" aria-hidden="true"></span>' +
        '<p class="gallery__live visually-hidden" aria-live="polite"></p>' +
      '</div>' +
      '<ul class="gallery__grid" role="list">' + items.map(tileHtml).join('') + '</ul>';
    }
    html += '</div>';
    return html;
  }

  L.section('gallery', {
    className: 'section gallery',
    render: render,
    init: function (el, c) {
      var g = c.gallery || {};
      var items = Array.isArray(g.items) ? g.items.filter(Boolean) : [];
      var pairs = Array.isArray(g.beforeAfter) ? g.beforeAfter.filter(Boolean) : [];
      var labels = { before: (c.hero && c.hero.beforeLabel) || 'До', after: (c.hero && c.hero.afterLabel) || 'После' };
      var fig = L.$('.gallery-ba', el);
      if (fig && pairs.length) controllers.push(Compare(fig, pairs, labels));
      if (items.length && L.$('.gallery__grid', el)) controllers.push(Mosaic(el, items));
    },
    destroy: function () {
      controllers.forEach(function (ctl) { try { ctl.destroy(); } catch (e) { console.error('[ЛиЛу] галерея: destroy', e); } });
      controllers = [];
    }
  });
})();
