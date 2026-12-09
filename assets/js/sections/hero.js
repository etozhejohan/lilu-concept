/* =====================================================================
   ЛиЛу — первый экран (секция hero)
   Фирменная идея «прокрути — и питомец причёсан»: гребень проходит по
   лохматой собачке, и за ним остаётся аккуратная стрижка с бантиком.
   На компьютере гребень ведёт прокрутка (экран закреплён), на телефоне
   и при «без анимации» — палец, мышь или стрелки (role="slider").
   Вокруг плывут мыльные пузыри (canvas), их можно лопать.
   Иллюстрация — собственная, генерируется кодом (seeded random).
   ===================================================================== */
(function () {
  'use strict';
  var L = window.Lilu;
  if (!L) return;

  var VB_W = 480, VB_H = 540;
  var EDGE_MIN = 16, EDGE_MAX = 458;   /* граница «до/после» в единицах viewBox */
  var TOOTH = 34;                      /* длина зубцов гребня */
  var TAU = Math.PI * 2;
  var rt = null;                       /* состояние текущего экземпляра (для destroy) */

  /* ------------------------------------------------------------------
     Мелочи
     ------------------------------------------------------------------ */
  function rng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function f1(n) { return Math.round(n * 10) / 10; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function easeInOut(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }

  /* Неразрывные пробелы: короткие предлоги и союзы держатся за следующее слово,
     короткий хвост («7») — за предыдущее. */
  var SHORT = /(^|[\s«(])(в|во|к|ко|с|со|о|об|у|и|а|на|по|до|за|от|из|не|но|для|без|под|над|при|про)\s/gi;
  function typo(s) {
    s = String(s || '').replace(/\s+/g, ' ').trim();
    s = s.replace(SHORT, '$1$2 ').replace(SHORT, '$1$2 ');
    s = s.replace(/\s(\S{1,3})$/, ' $1');
    return s;
  }
  function words(s) {
    return typo(s).split(' ').map(function (w, i) {
      return '<span class="hero__w" style="--i:' + i + '">' + L.esc(w) + '</span>';
    }).join(' ');
  }

  /* ------------------------------------------------------------------
     Генераторы контуров для иллюстрации
     ------------------------------------------------------------------ */
  /* Аккуратный «облачный» контур (ровная стрижка) */
  function neat(cx, cy, rx, ry, n, amp, rot) {
    rot = rot || 0;
    var pts = [], d;
    for (var i = 0; i < n; i++) {
      var a = rot + i / n * TAU;
      pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
    }
    d = 'M' + f1(pts[0][0]) + ' ' + f1(pts[0][1]);
    for (var j = 0; j < n; j++) {
      var q = pts[(j + 1) % n], am = rot + (j + .5) / n * TAU;
      d += 'Q' + f1(cx + Math.cos(am) * rx * (1 + amp * 2)) + ' ' + f1(cy + Math.sin(am) * ry * (1 + amp * 2)) + ' ' + f1(q[0]) + ' ' + f1(q[1]);
    }
    return d + 'Z';
  }
  /* Лохматый контур: изогнутые пучки шерсти */
  function shaggy(R, cx, cy, rx, ry, n, len, o) {
    o = o || {};
    var rot = o.rot || 0, skewMax = o.skew == null ? .55 : o.skew, inner = o.inner == null ? .06 : o.inner;
    var from = o.from == null ? 0 : o.from, to = o.to == null ? TAU : o.to;
    var base = [];
    for (var i = 0; i < n; i++) base.push({ a: rot + (i + (R() - .5) * .35) / n * TAU, r: 1 - inner * R() });
    function P(a, r) { return [cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r]; }
    function inArc(a) { var x = ((a - from) % TAU + TAU) % TAU; return x <= ((to - from) % TAU + TAU) % TAU || to - from >= TAU - 1e-6; }
    var p0 = P(base[0].a, base[0].r), d = 'M' + f1(p0[0]) + ' ' + f1(p0[1]);
    for (var j = 0; j < n; j++) {
      var A = base[j], B = base[(j + 1) % n];
      var aB = B.a < A.a ? B.a + TAU : B.a, am = (A.a + aB) / 2, span = aB - A.a;
      var b = P(B.a, B.r);
      if (!inArc(am)) { d += 'L' + f1(b[0]) + ' ' + f1(b[1]); continue; }
      var Ln = len * (.45 + R() * .8), skew = (R() - .5) * 2 * skewMax * span;
      var tip = P(am + skew, 1 + Ln), c1 = P(A.a + span * .3 + skew * .25, 1 + Ln * .6), c2 = P(aB - span * .25 + skew * .7, 1 + Ln * .3);
      d += 'Q' + f1(c1[0]) + ' ' + f1(c1[1]) + ' ' + f1(tip[0]) + ' ' + f1(tip[1]);
      d += 'Q' + f1(c2[0]) + ' ' + f1(c2[1]) + ' ' + f1(b[0]) + ' ' + f1(b[1]);
    }
    return d + 'Z';
  }
  /* Торчащие волоски */
  function strands(R, cx, cy, rx, ry, n, len, from, to) {
    from = from == null ? 0 : from; to = to == null ? TAU : to;
    var d = '';
    for (var i = 0; i < n; i++) {
      var a = from + R() * (to - from), r0 = .93 + R() * .1, Ln = len * (.5 + R()), bend = (R() - .5) * .6;
      var p0 = [cx + Math.cos(a) * rx * r0, cy + Math.sin(a) * ry * r0];
      var c = [cx + Math.cos(a + bend) * rx * (r0 + Ln * .6), cy + Math.sin(a + bend) * ry * (r0 + Ln * .6)];
      var p1 = [cx + Math.cos(a + bend * .4) * rx * (r0 + Ln), cy + Math.sin(a + bend * .4) * ry * (r0 + Ln)];
      d += 'M' + f1(p0[0]) + ' ' + f1(p0[1]) + 'Q' + f1(c[0]) + ' ' + f1(c[1]) + ' ' + f1(p1[0]) + ' ' + f1(p1[1]);
    }
    return d;
  }
  /* Колтун: каракулевая спираль */
  function mat(R, cx, cy, s) {
    var d = '', n = 13 + Math.floor(R() * 6), a = R() * TAU;
    for (var k = 0; k <= n; k++) {
      var t = k / n, r = s * (.12 + .88 * t) * (.85 + R() * .3);
      a += .95 + R() * .3;
      d += (k ? 'L' : 'M') + f1(cx + Math.cos(a) * r) + ' ' + f1(cy + Math.sin(a) * r * .8);
    }
    return d;
  }
  /* Четырёхлучевая искорка */
  function star4(x, y, s) {
    var k = s * .26;
    return 'M' + f1(x) + ' ' + f1(y - s) + 'Q' + f1(x + k) + ' ' + f1(y - k) + ' ' + f1(x + s) + ' ' + f1(y) +
      'Q' + f1(x + k) + ' ' + f1(y + k) + ' ' + f1(x) + ' ' + f1(y + s) +
      'Q' + f1(x - k) + ' ' + f1(y + k) + ' ' + f1(x - s) + ' ' + f1(y) +
      'Q' + f1(x - k) + ' ' + f1(y - k) + ' ' + f1(x) + ' ' + f1(y - s) + 'Z';
  }
  /* Лапа-столбик: заливка (замкнутая) и контур без верхней кромки — уходит под грудку */
  function legFill(x, top, bottom, w) {
    var r = w / 2;
    return 'M' + (x - r) + ' ' + top + 'V' + (bottom - r) + 'Q' + (x - r) + ' ' + bottom + ' ' + x + ' ' + bottom +
      'Q' + (x + r) + ' ' + bottom + ' ' + (x + r) + ' ' + (bottom - r) + 'V' + top + 'Z';
  }
  function legLine(x, top, bottom, w) {
    var r = w / 2;
    return 'M' + (x - r) + ' ' + top + 'V' + (bottom - r) + 'Q' + (x - r) + ' ' + bottom + ' ' + x + ' ' + bottom +
      'Q' + (x + r) + ' ' + bottom + ' ' + (x + r) + ' ' + (bottom - r) + 'V' + top;
  }
  /* Чёлка из мягких прядей: заливка без контура сверху, обводка — только по кончикам */
  function bangs(R) {
    var top = 'M146 188Q152 132 240 128Q328 132 334 188', edge = 'M334 188', n = 8, x0 = 334, x1 = 146, w = (x0 - x1) / n;
    for (var i = 0; i < n; i++) {
      var xa = x0 - i * w, xb = xa - w, xm = (xa + xb) / 2 + (R() - .5) * 6, tip = 198 + R() * 16, base = 184 + R() * 6;
      edge += 'Q' + f1(xa - w * .12) + ' ' + f1(tip - 2) + ' ' + f1(xm) + ' ' + f1(tip + 4) + 'Q' + f1(xb + w * .12) + ' ' + f1(tip - 4) + ' ' + f1(xb) + ' ' + f1(i === n - 1 ? 188 : base);
    }
    return { fill: top + edge.slice(edge.indexOf('Q') - 0).replace(/^/, '') + 'Z', line: edge };
  }

  /* ------------------------------------------------------------------
     Иллюстрация: «после» (аккуратная) и «до» (лохматая)
     ------------------------------------------------------------------ */
  var HEAD = { x: 240, y: 206, r: 116 };
  var EYE_L = [197, 214], EYE_R = [283, 214];

  function eyes(cls) {
    function one(c, side) {
      return '<g class="hd-eye hd-eye--' + side + '">' +
        '<circle class="hd-ink" cx="' + c[0] + '" cy="' + c[1] + '" r="15"/>' +
        '<g class="hd-pupil"><circle class="hd-white" cx="' + (c[0] + 4.5) + '" cy="' + (c[1] - 5) + '" r="5.2"/>' +
        '<circle class="hd-white" cx="' + (c[0] - 4.5) + '" cy="' + (c[1] + 5) + '" r="2"/></g></g>';
    }
    return '<g class="hd-eyes ' + cls + '">' + one(EYE_L, 'l') + one(EYE_R, 'r') + '</g>';
  }
  function nose() {
    return '<path class="hd-ink" d="M223 234Q240 226 257 234Q259 243 249 250Q240 256 231 250Q221 243 223 234Z"/>' +
      '<ellipse class="hd-white" cx="234" cy="235" rx="5" ry="2.6" opacity=".85"/>';
  }

  function afterArt() {
    var head = neat(HEAD.x, HEAD.y, HEAD.r, HEAD.r * .96, 28, .032, .05);
    var body = neat(240, 426, 112, 90, 30, .026);
    return '' +
      '<defs><clipPath id="hd-clip-head-a"><path d="' + head + '"/></clipPath>' +
      '<clipPath id="hd-clip-body-a"><path d="' + body + '"/></clipPath></defs>' +
      /* хвост-помпон */
      '<path class="hd-fur hd-line hd-tail" d="' + neat(384, 424, 30, 30, 12, .07) + '"/>' +
      /* тело */
      '<path class="hd-fur hd-line" d="' + body + '"/>' +
      '<ellipse class="hd-shade" cx="240" cy="500" rx="170" ry="54" clip-path="url(#hd-clip-body-a)"/>' +
      /* задние лапки по бокам */
      '<path class="hd-fur hd-line" d="' + neat(150, 474, 52, 40, 16, .04) + '"/>' +
      '<path class="hd-fur hd-line" d="' + neat(330, 474, 52, 40, 16, .04) + '"/>' +
      '<path class="hd-fur hd-line" d="' + neat(140, 506, 30, 13, 10, .05) + '"/>' +
      '<path class="hd-fur hd-line" d="' + neat(340, 506, 30, 13, 10, .05) + '"/>' +
      /* передние лапы выходят из-под грудки */
      '<path class="hd-fur" d="' + legFill(212, 396, 514, 50) + legFill(268, 396, 514, 50) + '"/>' +
      '<path class="hd-stroke" d="' + legLine(212, 396, 514, 50) + legLine(268, 396, 514, 50) + '"/>' +
      '<path class="hd-stroke hd-thin" d="M205 503v8M219 503v8M261 503v8M275 503v8"/>' +
      '<path class="hd-fur-light" d="' + neat(240, 380, 66, 54, 18, .045) + '"/>' +
      /* уши */
      '<path class="hd-fur-2 hd-line" d="' + neat(130, 268, 46, 82, 22, .035) + '" transform="rotate(11 130 268)"/>' +
      '<path class="hd-fur-2 hd-line" d="' + neat(350, 268, 46, 82, 22, .035) + '" transform="rotate(-11 350 268)"/>' +
      /* хохолок и голова */
      '<path class="hd-fur hd-line" d="' + neat(240, 96, 40, 38, 14, .06) + '"/>' +
      '<path class="hd-fur hd-line" d="' + head + '"/>' +
      '<ellipse class="hd-shade" cx="240" cy="318" rx="150" ry="62" clip-path="url(#hd-clip-head-a)"/>' +
      '<path class="hd-shine" d="M165 138Q190 112 226 106"/>' +
      /* мордочка */
      '<path class="hd-fur-light" d="' + neat(240, 252, 60, 45, 20, .03) + '"/>' +
      '<ellipse class="hd-blush" cx="176" cy="250" rx="15" ry="9"/>' +
      '<ellipse class="hd-blush" cx="304" cy="250" rx="15" ry="9"/>' +
      eyes('hd-eyes--after') +
      '<path class="hd-stroke" d="M184 190q12-8 24-4M272 186q12-4 24 4"/>' +
      nose() +
      '<path class="hd-tongue hd-line hd-thin" d="M233 266Q233 284 240 284Q247 284 247 266Z"/>' +
      '<path class="hd-stroke" d="M240 252v9M220 260q10 12 20 1q10 11 20-1"/>' +
      /* бантик */
      '<g class="hd-bowg">' +
        '<path class="hd-bow hd-line" d="M240 112L202 92Q190 106 196 124Q204 138 240 116Z"/>' +
        '<path class="hd-bow hd-line" d="M240 112L278 92Q290 106 284 124Q276 138 240 116Z"/>' +
        '<path class="hd-bow hd-line" d="M232 118L222 146L232 142L236 150L240 122Z"/>' +
        '<path class="hd-bow hd-line" d="M248 118L258 146L248 142L244 150L240 122Z"/>' +
        '<circle class="hd-bow hd-line" cx="240" cy="114" r="9"/>' +
        '<path class="hd-shine hd-shine--thin" d="M206 104q6-6 14-4M274 104q-6-6-14-4"/>' +
      '</g>' +
      /* искорки чистоты */
      '<path class="hd-spark" style="--d:0s" d="' + star4(92, 132, 17) + '"/>' +
      '<path class="hd-spark" style="--d:.8s" d="' + star4(398, 158, 13) + '"/>' +
      '<path class="hd-spark" style="--d:1.5s" d="' + star4(414, 336, 10) + '"/>' +
      '<path class="hd-spark" style="--d:.4s" d="' + star4(70, 330, 11) + '"/>';
  }

  function beforeArt() {
    var R = rng(20261209);
    var head = shaggy(R, HEAD.x, HEAD.y + 2, HEAD.r * 1.02, HEAD.r, 26, .16, { inner: .05, skew: .85 });
    var body = shaggy(R, 240, 428, 118, 94, 28, .14, { inner: .04, skew: .85 });
    var earL = shaggy(R, 130, 284, 50, 96, 18, .2, { inner: .05, skew: .8 });
    var earR = shaggy(R, 350, 284, 50, 96, 18, .2, { inner: .05, skew: .8 });
    var bangsD = bangs(R);
    var specks = '';
    for (var i = 0; i < 18; i++) {
      var a = R() * TAU, rr = R();
      var x = 240 + Math.cos(a) * 120 * rr, y = 400 + Math.sin(a) * 80 * rr;
      if (i < 8) { x = 240 + Math.cos(a) * 95 * rr; y = 200 + Math.sin(a) * 80 * rr; }
      specks += '<circle class="hd-m-speck" cx="' + f1(x) + '" cy="' + f1(y) + '" r="' + f1(1.4 + R() * 1.8) + '"/>';
    }
    return '' +
      /* хвост-метёлка */
      '<path class="hd-m-fur hd-line hd-tail" d="' + shaggy(R, 386, 420, 34, 32, 12, .32, { skew: .9 }) + '"/>' +
      '<path class="hd-m-strand" d="' + strands(R, 386, 420, 34, 32, 8, .35) + '"/>' +
      /* тело */
      '<path class="hd-m-fur hd-line" d="' + body + '"/>' +
      '<path class="hd-m-strand" d="' + strands(R, 240, 424, 126, 98, 26, .14, Math.PI * .9, Math.PI * 2.1) + '"/>' +
      '<path class="hd-m-mat" d="' + mat(R, 178, 420, 18) + mat(R, 304, 404, 16) + '"/>' +
      /* задние лапы и передние, заросшие шерстью */
      '<path class="hd-m-fur hd-line" d="' + shaggy(R, 150, 476, 56, 42, 14, .16, { skew: .8 }) + '"/>' +
      '<path class="hd-m-fur hd-line" d="' + shaggy(R, 330, 476, 56, 42, 14, .16, { skew: .8 }) + '"/>' +
      '<path class="hd-m-fur hd-line" d="' + shaggy(R, 212, 466, 30, 52, 14, .15, { skew: .8 }) + '"/>' +
      '<path class="hd-m-fur hd-line" d="' + shaggy(R, 268, 466, 30, 52, 14, .15, { skew: .8 }) + '"/>' +
      '<path class="hd-m-strand" d="' + strands(R, 212, 472, 30, 48, 6, .22, Math.PI * .1, Math.PI * .9) + strands(R, 268, 472, 30, 48, 6, .22, Math.PI * .1, Math.PI * .9) + '"/>' +
      '<path class="hd-m-mat" d="' + mat(R, 150, 470, 13) + '"/>' +
      /* уши */
      '<path class="hd-m-fur-2 hd-line" d="' + earL + '" transform="rotate(11 130 284)"/>' +
      '<path class="hd-m-fur-2 hd-line" d="' + earR + '" transform="rotate(-11 350 284)"/>' +
      '<path class="hd-m-mat" d="' + mat(R, 120, 312, 14) + mat(R, 362, 300, 13) + '"/>' +
      /* хохолок-взрыв и голова */
      '<path class="hd-m-fur hd-line" d="' + shaggy(R, 240, 98, 44, 40, 14, .38, { skew: .9 }) + '"/>' +
      '<path class="hd-m-fur hd-line" d="' + head + '"/>' +
      '<path class="hd-m-strand" d="' + strands(R, HEAD.x, HEAD.y, HEAD.r, HEAD.r, 30, .2) + '"/>' +
      '<path class="hd-m-mat" d="' + mat(R, 170, 160, 13) + mat(R, 318, 166, 12) + '"/>' +
      /* мордочка */
      '<path class="hd-m-fur-2" d="' + shaggy(R, 240, 256, 60, 44, 18, .1) + '" opacity=".7"/>' +
      eyes('hd-eyes--before') +
      '<path class="hd-m-fur" d="' + bangsD.fill + '"/>' +
      '<path class="hd-stroke" d="' + bangsD.line + '"/>' +
      '<path class="hd-m-strand" d="M184 164q6 16-2 30M222 156q8 20 2 40M262 156q-6 22 4 40M300 166q-8 16 0 30"/>' +
      nose() +
      '<path class="hd-stroke" d="M240 252v8M224 266q16-6 32 0"/>' +
      '<path class="hd-m-strand" d="M184 260q-26-4-44 6M184 270q-22 6-36 20M296 260q26-4 44 6M296 270q22 6 36 20"/>' +
      /* репей и пылинки */
      '<g class="hd-burr"><circle cx="320" cy="388" r="9"/><path d="M320 374v-6M320 402v6M306 388h-6M334 388h6M310 378l-4-4M330 378l4-4M310 398l-4 4M330 398l4 4"/></g>' +
      specks;
  }

  function hatArt() {
    /* Новогодняя шапочка (видна под body.is-newyear). Внешняя группа — место, внутренняя — анимация. */
    return '<g transform="translate(252 104) rotate(-13)"><g class="hd-hat">' +
      '<path class="hd-hat-red hd-line" d="M-60 -6C-50 -62-8-104 40-102C70-100 92-82 98-50L84-44C74-66 58-74 44-64C30-50 46-26 56-6Z"/>' +
      '<path class="hd-hat-shade" d="M-40 -8C-30 -48 0-80 28-88C6-66-6-36-6-8Z"/>' +
      '<rect class="hd-hat-white hd-line" x="-74" y="-16" width="146" height="28" rx="14"/>' +
      '<circle class="hd-hat-white hd-line" cx="94" cy="-44" r="17"/>' +
      '</g></g>';
  }

  function combArt() {
    var teeth = '', y = 58;
    while (y <= 488) { var fine = y < 270; teeth += 'M0 ' + y + 'h-' + (fine ? TOOTH : TOOTH + 3); y += fine ? 13 : 19; }
    return '<g class="hd-comb" transform="translate(' + (EDGE_MIN + TOOTH / 2) + ' 0)"><g class="hd-comb-in" filter="url(#hd-drop)">' +
      '<path class="hd-comb-teeth" d="' + teeth + '"/>' +
      '<rect class="hd-comb-spine" x="0" y="36" width="26" height="468" rx="12"/>' +
      '<rect class="hd-comb-grip" x="3.5" y="42" width="19" height="62" rx="9"/>' +
      '<rect class="hd-comb-grip" x="3.5" y="436" width="19" height="62" rx="9"/>' +
      '<path class="hd-comb-shine" d="M9 118V420"/>' +
      '</g></g>';
  }

  function illustration(c) {
    var h = c.hero || {};
    return '' +
      '<div class="hero__foam" aria-hidden="true"></div>' +
      '<div class="hero__groom" tabindex="0" role="slider" aria-orientation="horizontal" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"' +
        ' aria-label="Гребень: собака до и после груминга. Двигайте стрелками" aria-valuetext="До груминга">' +
        '<svg class="hero__svg" viewBox="0 0 ' + VB_W + ' ' + VB_H + '" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">' +
          '<defs>' +
            '<clipPath id="hd-clip-after" clipPathUnits="userSpaceOnUse"><path class="hd-clip-a" d="M-200 -40H' + EDGE_MIN + 'V580H-200Z"/></clipPath>' +
            '<clipPath id="hd-clip-before" clipPathUnits="userSpaceOnUse"><path class="hd-clip-b" d="M680 -40H' + EDGE_MIN + 'V580H680Z"/></clipPath>' +
            '<linearGradient id="hd-comb-grad" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".55" stop-color="#E4DCEC"/><stop offset="1" stop-color="#BCAFCB"/></linearGradient>' +
            '<filter id="hd-drop" x="-80%" y="-10%" width="260%" height="125%"><feDropShadow dx="2" dy="8" stdDeviation="7" flood-color="#2A1530" flood-opacity=".22"/></filter>' +
          '</defs>' +
          '<ellipse class="hd-shadow" cx="240" cy="514" rx="156" ry="15"/>' +
          '<g class="hd-before" clip-path="url(#hd-clip-before)">' + beforeArt() + '</g>' +
          '<g class="hd-after" clip-path="url(#hd-clip-after)">' + afterArt() + '</g>' +
          hatArt() +
          combArt() +
        '</svg>' +
        '<span class="hero__tag hero__tag--after" aria-hidden="true">' + L.esc(h.afterLabel || 'После') + '</span>' +
        '<span class="hero__tag hero__tag--before" aria-hidden="true">' + L.esc(h.beforeLabel || 'До') + '</span>' +
      '</div>' +
      '<p class="hero__hint" aria-hidden="true"><span class="hero__hint-ico"></span><span class="hero__hint-text"></span></p>';
  }

  function mediaBlock(c) {
    var m = (c.hero && c.hero.media) || {};
    var alt = 'Груминг в салоне «' + ((c.brand && c.brand.name) || 'ЛиЛу') + '»';
    var inner = m.type === 'video'
      ? '<video class="hero__media-el" data-media="' + L.esc(m.src) + '"' + (m.poster ? ' data-media-poster="' + L.esc(m.poster) + '"' : '') + ' muted loop playsinline autoplay preload="metadata" aria-label="' + L.esc(alt) + '"></video>'
      : '<img class="hero__media-el" data-media="' + L.esc(m.src) + '" alt="' + L.esc(alt) + '" fetchpriority="high" decoding="async">';
    return '<div class="hero__foam" aria-hidden="true"></div><div class="hero__media">' + inner + '</div>';
  }

  function stars(value) {
    var v = clamp(Number(value) || 0, 0, 5), full = Math.floor(v), frac = Math.round((v - full) * 100) / 100;
    var row = '';
    for (var i = 0; i < 5; i++) row += L.icon('star', { cls: 'hero__star' });
    return '<span class="hero__stars" style="--int:' + full + ';--frac:' + frac + '" aria-hidden="true">' +
      '<span class="hero__stars-base">' + row + '</span><span class="hero__stars-fill">' + row + '</span></span>';
  }

  /* ------------------------------------------------------------------
     Разметка
     ------------------------------------------------------------------ */
  function render(c) {
    var h = c.hero || {}, ct = c.contacts || {}, r = h.rating || {};
    var media = h.media && (h.media.type === 'image' || h.media.type === 'video') && h.media.src;
    var ratingHtml = '';
    if (r.show !== false && r.value) {
      var count = Number(r.count) || 0;
      var txt = '<b>' + L.esc(L.fmt.rating(r.value)) + '</b> на ' + L.esc(r.source || '2ГИС') +
        (count ? ', ' + count + ' ' + L.fmt.plural(count, ['оценка', 'оценки', 'оценок']) : '');
      var label = 'Рейтинг ' + L.fmt.rating(r.value) + ' из 5 на ' + (r.source || '2ГИС') + (count ? ', ' + count + ' ' + L.fmt.plural(count, ['оценка', 'оценки', 'оценок']) : '');
      ratingHtml = r.link
        ? '<a class="hero__rating" href="' + L.esc(r.link) + '" target="_blank" rel="noopener" aria-label="' + L.esc(label) + ' (откроется в новой вкладке)">' + stars(r.value) + '<span>' + txt + '</span></a>'
        : '<p class="hero__rating" aria-label="' + L.esc(label) + '">' + stars(r.value) + '<span>' + txt + '</span></p>';
    }
    var phone = ct.phone || '', phoneHref = ct.phoneHref || phone;
    var callBtn = phoneHref
      ? '<a class="btn btn--ghost btn--lg hero__call" style="--i:1" href="' + L.esc(L.links.tel(phoneHref)) + '" aria-label="' + L.esc((h.ctaSecondary || 'Позвонить') + ': ' + phone) + '">' +
          L.icon('phone') + '<span class="hero__call-label">' + L.esc(h.ctaSecondary || 'Позвонить') + '</span>' +
          (phone ? '<span class="hero__call-num num">' + L.esc(phone) + '</span>' : '') + '</a>'
      : '';
    return '' +
      '<div class="hero' + (media ? ' hero--media' : '') + '">' +
        '<canvas class="hero__bubbles" aria-hidden="true"></canvas>' +
        '<div class="container hero__grid">' +
          '<div class="hero__copy">' +
            (L.config.staticDemo ? '<p class="hero__concept"><strong>Концепт сайта</strong> · цены и акции для примера</p>' : '') +
            '<h1 class="hero__title">' + words(h.title || '') + '</h1>' +
            (h.lead ? '<p class="hero__lead">' + L.esc(h.lead) + '</p>' : '') +
            '<div class="hero__actions">' +
              '<button class="btn btn--lg hero__book" type="button" data-action="book" data-source="hero" style="--i:0">' + L.icon('calendar-check') + '<span>' + L.esc(h.ctaPrimary || 'Записаться') + '</span></button>' +
              callBtn +
            '</div>' +
            ratingHtml +
          '</div>' +
          '<div class="hero__stage' + (media ? ' hero__stage--media' : '') + '">' +
            (media ? mediaBlock(c) : illustration(c)) +
          '</div>' +
        '</div>' +
      '</div>';
  }

  /* ------------------------------------------------------------------
     Пузыри (canvas)
     ------------------------------------------------------------------ */
  var PALETTE = ['#FF9ACB', '#C7B8FF', '#9BE8DA', '#FFE6A3'];
  var PALETTE_NY = ['#FFFFFF', '#CFE3FF', '#E2B044', '#FFFFFF', '#F3D88E'];

  function makeSprite(pal, rot, ny) {
    var S = 160, c = document.createElement('canvas');
    c.width = c.height = S;
    var g = c.getContext('2d'), r = S / 2 - 2, cx = S / 2;
    var film;
    if (g.createConicGradient) {
      film = g.createConicGradient(rot, cx, cx);
      pal.forEach(function (col, i) { film.addColorStop(i / pal.length, col); });
      film.addColorStop(1, pal[0]);
    } else {
      film = g.createLinearGradient(0, 0, S, S);
      pal.forEach(function (col, i) { film.addColorStop(i / (pal.length - 1), col); });
    }
    g.fillStyle = film; g.beginPath(); g.arc(cx, cx, r, 0, TAU); g.fill();
    /* плёнка видна у края, центр прозрачный */
    g.globalCompositeOperation = 'destination-in';
    var m = g.createRadialGradient(cx, cx, 0, cx, cx, r);
    m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(.58, 'rgba(0,0,0,' + (ny ? .1 : .06) + ')');
    m.addColorStop(.86, 'rgba(0,0,0,' + (ny ? .55 : .42) + ')'); m.addColorStop(1, 'rgba(0,0,0,.95)');
    g.fillStyle = m; g.beginPath(); g.arc(cx, cx, r, 0, TAU); g.fill();
    g.globalCompositeOperation = 'source-over';
    /* тонкий светлый ободок */
    g.lineWidth = 1.6; g.strokeStyle = ny ? 'rgba(160,130,60,.35)' : 'rgba(255,255,255,.7)';
    g.beginPath(); g.arc(cx, cx, r - 1, 0, TAU); g.stroke();
    /* блики */
    var hl = g.createRadialGradient(cx - r * .4, cx - r * .45, 0, cx - r * .4, cx - r * .45, r * .32);
    hl.addColorStop(0, 'rgba(255,255,255,.95)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = hl; g.beginPath(); g.ellipse(cx - r * .4, cx - r * .45, r * .3, r * .17, -.75, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.arc(cx + r * .44, cx + r * .4, r * .055, 0, TAU); g.fill();
    return c;
  }

  function Bubbles(host, canvas, opts) {
    var self = this;
    this.host = host; this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.animated = opts.animated; this.list = []; this.parts = [];
    this.w = 0; this.h = 0; this.dpr = 1; this.pointer = null; this.textRight = 0;
    this.setNY(document.body.classList.contains('is-newyear'));
    this.resize();
    this.seed(true);
    this.onDown = function (e) {
      if (e.target.closest && e.target.closest('a, button, input, select, textarea, [role="slider"]')) return;
      var rect = self.canvas.getBoundingClientRect(), x = e.clientX - rect.left, y = e.clientY - rect.top;
      for (var i = self.list.length - 1; i >= 0; i--) {
        var b = self.list[i];
        if ((x - b.x) * (x - b.x) + (y - b.y) * (y - b.y) <= b.r * b.r * 1.15) { self.pop(i); break; }
      }
    };
    this.onMove = function (e) {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      var rect = self.canvas.getBoundingClientRect();
      self.pointer = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };
    this.onLeave = function () { self.pointer = null; };
    host.addEventListener('pointerdown', this.onDown);
    host.addEventListener('pointermove', this.onMove, { passive: true });
    host.addEventListener('pointerleave', this.onLeave);
    if (!this.animated) this.draw();
  }
  Bubbles.prototype.setNY = function (on) {
    this.ny = on;
    var pal = on ? PALETTE_NY : PALETTE;
    this.sprites = [makeSprite(pal, 0, on), makeSprite(pal, 2.1, on), makeSprite(pal, 4.2, on)];
    if (!this.animated && this.w) this.draw();
  };
  Bubbles.prototype.resize = function () {
    if (!this.list) return; /* уже уничтожен: отложенный ResizeObserver сработал после destroy */
    var r = this.host.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    var sx = this.w ? w / this.w : 1, sy = this.h ? h / this.h : 1;
    this.list.forEach(function (b) { b.bx *= sx; b.x *= sx; b.y *= sy; });
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    this.mobile = w < 760;
    var copy = this.host.querySelector('.hero__copy');
    this.textRight = (copy && !this.mobile) ? copy.getBoundingClientRect().right - r.left : 0;
    var want = this.animated ? (w < 760 ? 8 : w < 1100 ? 12 : 16) : (w < 760 ? 4 : 7);
    while (this.list.length < want) this.list.push(this.spawn(true));
    if (this.list.length > want) this.list.length = want;
    if (!this.animated) this.draw();
  };
  Bubbles.prototype.spawn = function (anywhere) {
    var R = Math.random, w = this.w, h = this.h, big = R() < .12;
    var maxR = this.mobile ? 30 : 44, minR = this.mobile ? 7 : 9;
    var r = big ? maxR * (1.15 + R() * .35) : minR + Math.pow(R(), 1.6) * (maxR - minR);
    var rightBias = !this.mobile && R() < .62;
    var bx = rightBias ? w * (.5 + R() * .5) : R() * w;
    return {
      bx: bx, x: bx, y: anywhere ? R() * h : h + r + R() * 60, r: r,
      vy: -(h / (14 + R() * 10)) * (.7 + (1 - r / 70) * .5),
      vx: 0, ph: R() * TAU, amp: 8 + R() * 22, fr: .35 + R() * .5,
      wob: R() * TAU, sp: Math.floor(R() * 3), a: .75 + R() * .25
    };
  };
  Bubbles.prototype.seed = function () {
    this.list = [];
    var want = this.animated ? (this.w < 760 ? 8 : this.w < 1100 ? 12 : 16) : (this.w < 760 ? 4 : 7);
    for (var i = 0; i < want; i++) this.list.push(this.spawn(true));
  };
  Bubbles.prototype.pop = function (i) {
    var b = this.list[i];
    this.list.splice(i, 1);
    if (this.animated) {
      var n = 9 + Math.round(b.r / 5), pal = this.ny ? PALETTE_NY : PALETTE;
      for (var k = 0; k < n; k++) {
        var a = k / n * TAU + Math.random() * .4, sp = 80 + Math.random() * 160 + b.r * 2;
        this.parts.push({ kind: 'drop', x: b.x + Math.cos(a) * b.r * .8, y: b.y + Math.sin(a) * b.r * .8, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: 0, max: .55 + Math.random() * .35, s: 1.5 + Math.random() * 2.5, c: pal[k % pal.length] });
      }
      this.parts.push({ kind: 'ring', x: b.x, y: b.y, r: b.r, life: 0, max: .38 });
      var self = this;
      setTimeout(function () { if (self.list) self.list.push(self.spawn(false)); }, 700 + Math.random() * 900);
    } else {
      this.list.push(this.spawn(true));
      this.draw();
    }
  };
  Bubbles.prototype.sparkle = function (x, y, n, spread) {
    if (!this.animated) return;
    var pal = this.ny ? ['#FFFFFF', '#E2B044', '#CFE3FF'] : ['#FFFFFF', '#FFC94D', '#FF9ACB', '#C7B8FF', '#9BE8DA'];
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU, sp = 30 + Math.random() * (spread || 90);
      this.parts.push({
        kind: Math.random() < .7 ? 'spark' : 'mini', x: x + (Math.random() - .5) * 10, y: y + (Math.random() - .5) * 10,
        vx: Math.cos(a) * sp * .6 - 12, vy: Math.sin(a) * sp * .6 - 50, life: 0, max: .6 + Math.random() * .6,
        s: 2.5 + Math.random() * 4.5, c: pal[Math.floor(Math.random() * pal.length)], rot: Math.random() * TAU
      });
    }
    if (this.parts.length > 260) this.parts.splice(0, this.parts.length - 260);
  };
  Bubbles.prototype.step = function (dt, t) {
    var w = this.w, h = this.h, p = this.pointer;
    for (var i = 0; i < this.list.length; i++) {
      var b = this.list[i];
      if (p) {
        var dx = b.x - p.x, dy = b.y - p.y, d = Math.sqrt(dx * dx + dy * dy) || 1, R = b.r + 110;
        if (d < R) { var f = (1 - d / R) * 900 * dt; b.vx += dx / d * f; b.y += dy / d * f * .02; }
      }
      b.vx *= Math.pow(.9, dt * 60);
      b.bx += b.vx * dt;
      b.bx = clamp(b.bx, -b.r, w + b.r);
      b.y += b.vy * dt;
      b.x = b.bx + Math.sin(t * b.fr + b.ph) * b.amp;
      if (b.y < -b.r - 20) this.list[i] = this.spawn(false);
    }
    for (var j = this.parts.length - 1; j >= 0; j--) {
      var q = this.parts[j];
      q.life += dt;
      if (q.life >= q.max) { this.parts.splice(j, 1); continue; }
      if (q.kind !== 'ring') {
        q.x += q.vx * dt; q.y += q.vy * dt;
        q.vy += (q.kind === 'drop' ? 520 : -30) * dt;
        q.vx *= Math.pow(.96, dt * 60);
      }
    }
  };
  Bubbles.prototype.draw = function (t) {
    var g = this.ctx, d = this.dpr;
    t = t || 0;
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, this.w, this.h);
    for (var i = 0; i < this.list.length; i++) {
      var b = this.list[i], s = this.sprites[b.sp], wob = this.animated ? Math.sin(t * 2.2 + b.wob) * .035 : 0;
      g.globalAlpha = b.a * (b.x < this.textRight ? .5 : 1);
      g.save(); g.translate(b.x, b.y); g.scale(1 + wob, 1 - wob);
      g.drawImage(s, -b.r, -b.r, b.r * 2, b.r * 2);
      g.restore();
    }
    for (var j = 0; j < this.parts.length; j++) {
      var q = this.parts[j], k = q.life / q.max;
      if (q.kind === 'ring') {
        g.globalAlpha = (1 - k) * .7; g.strokeStyle = this.ny ? '#E2B044' : '#FFFFFF'; g.lineWidth = 2;
        g.beginPath(); g.arc(q.x, q.y, q.r * (1 + k * .6), 0, TAU); g.stroke();
      } else if (q.kind === 'spark') {
        g.globalAlpha = 1 - k; g.fillStyle = q.c;
        var s2 = q.s * (1 - k * .5), kk = s2 * .28;
        g.save(); g.translate(q.x, q.y); g.rotate(q.rot + k * 2);
        g.beginPath(); g.moveTo(0, -s2); g.quadraticCurveTo(kk, -kk, s2, 0); g.quadraticCurveTo(kk, kk, 0, s2);
        g.quadraticCurveTo(-kk, kk, -s2, 0); g.quadraticCurveTo(-kk, -kk, 0, -s2); g.fill();
        g.restore();
      } else {
        g.globalAlpha = (1 - k) * .9; g.fillStyle = q.c;
        g.beginPath(); g.arc(q.x, q.y, q.s * (1 - k * .4), 0, TAU); g.fill();
      }
    }
    g.globalAlpha = 1;
  };
  Bubbles.prototype.destroy = function () {
    this.host.removeEventListener('pointerdown', this.onDown);
    this.host.removeEventListener('pointermove', this.onMove);
    this.host.removeEventListener('pointerleave', this.onLeave);
    this.list = null; this.parts = [];
  };

  /* ------------------------------------------------------------------
     Гребень: прогресс 0…1
     ------------------------------------------------------------------ */
  function edgePaths(e) {
    var pts = [], k = 0;
    for (var y = -40; y <= VB_H + 40; y += 13, k++) pts.push(f1(e + (k % 2 ? 4.5 : -4.5)) + ' ' + y);
    var edge = pts.join('L');
    return {
      a: 'M-200 -40L' + edge + 'L-200 ' + (VB_H + 40) + 'Z',
      b: 'M' + (VB_W + 200) + ' -40L' + edge + 'L' + (VB_W + 200) + ' ' + (VB_H + 40) + 'Z'
    };
  }

  function Groom(el, opts) {
    var self = this;
    this.el = el; this.root = opts.root;
    this.stage = el.querySelector('.hero__groom');
    this.svg = el.querySelector('.hero__svg');
    this.clipA = el.querySelector('.hd-clip-a');
    this.clipB = el.querySelector('.hd-clip-b');
    this.comb = el.querySelector('.hd-comb');
    this.tagA = el.querySelector('.hero__tag--after');
    this.tagB = el.querySelector('.hero__tag--before');
    this.hint = el.querySelector('.hero__hint');
    this.eyes = Array.prototype.slice.call(el.querySelectorAll('.hd-eyes'));
    this.p = -1; this.target = 0; this.anim = null; this.done = false; this.dragging = false; this.touched = false;
    this.applied = -1;

    this.pFromClient = function (cx) {
      var m = self.svg.getScreenCTM();
      if (!m) return self.target;
      var pt = self.svg.createSVGPoint(); pt.x = cx; pt.y = 0;
      var x = pt.matrixTransform(m.inverse()).x;
      return clamp((x - 30 - EDGE_MIN) / (EDGE_MAX - EDGE_MIN), 0, 1);
    };
    this.onDown = function (e) {
      if (e.button > 0) return;
      self.dragging = true; self.anim = null; self.markTouched();
      self.stage.classList.add('is-dragging');
      try { self.stage.setPointerCapture(e.pointerId); } catch (err) {}
      self.setTarget(self.pFromClient(e.clientX));
    };
    this.onMove = function (e) { if (self.dragging) self.setTarget(self.pFromClient(e.clientX)); };
    this.onUp = function () { self.dragging = false; self.stage.classList.remove('is-dragging'); };
    this.onKey = function (e) {
      var k = e.key, v = self.target, map = { ArrowRight: .05, ArrowUp: .05, ArrowLeft: -.05, ArrowDown: -.05, PageUp: .2, PageDown: -.2 };
      if (k in map) v += map[k]; else if (k === 'Home') v = 0; else if (k === 'End') v = 1; else return;
      e.preventDefault(); self.anim = null; self.markTouched(); self.setTarget(clamp(v, 0, 1));
    };
    this.stage.addEventListener('pointerdown', this.onDown);
    this.stage.addEventListener('pointermove', this.onMove);
    this.stage.addEventListener('pointerup', this.onUp);
    this.stage.addEventListener('pointercancel', this.onUp);
    this.stage.addEventListener('lostpointercapture', this.onUp);
    this.stage.addEventListener('keydown', this.onKey);
  }
  Groom.prototype.markTouched = function () {
    if (this.touched) return;
    this.touched = true;
    if (this.hint) this.hint.classList.add('is-hidden');
    this.stage.classList.remove('is-inviting');
  };
  Groom.prototype.setTarget = function (v) {
    this.target = v;
    if (!this.live) this.apply(v);
  };
  Groom.prototype.apply = function (p) {
    if (Math.abs(p - this.applied) < .0004) return;
    var prev = this.applied < 0 ? p : this.applied;
    this.applied = p; this.p = p;
    var e = EDGE_MIN + (EDGE_MAX - EDGE_MIN) * p, ep = edgePaths(e);
    this.clipA.setAttribute('d', ep.a);
    this.clipB.setAttribute('d', ep.b);
    this.comb.setAttribute('transform', 'translate(' + f1(e + TOOTH / 2) + ' 0)');
    if (this.tagA) this.tagA.style.setProperty('--o', clamp((p - .04) * 6, 0, 1).toFixed(3));
    if (this.tagB) this.tagB.style.setProperty('--o', clamp((.96 - p) * 6, 0, 1).toFixed(3));
    var pct = Math.round(p * 100);
    this.stage.setAttribute('aria-valuenow', String(pct));
    this.stage.setAttribute('aria-valuetext', p < .03 ? 'До груминга' : p > .97 ? 'После груминга' : 'Причёсано на ' + pct + '%');
    if (p > .985 && !this.done) { this.done = true; this.celebrate(); }
    else if (p < .6 && this.done) { this.done = false; this.stage.classList.remove('is-done'); }
    if (this.onComb) this.onComb(e, Math.abs(p - prev));
  };
  Groom.prototype.celebrate = function () {
    var st = this.stage;
    st.classList.remove('is-done'); void st.offsetWidth; st.classList.add('is-done');
    if (this.onDone) this.onDone();
  };
  /* Экранные координаты точки из системы viewBox */
  Groom.prototype.toScreen = function (x, y) {
    var m = this.svg.getScreenCTM();
    if (!m) return null;
    var pt = this.svg.createSVGPoint(); pt.x = x; pt.y = y;
    return pt.matrixTransform(m);
  };
  Groom.prototype.tick = function (dt, now) {
    if (this.anim) {
      var a = this.anim, k = clamp((now - a.t0) / a.dur, 0, 1);
      this.target = a.from + (a.to - a.from) * (a.ease || easeInOut)(k);
      if (k >= 1) { this.anim = a.next ? Object.assign(a.next, { t0: now, from: this.target }) : null; if (!this.anim && a.done) a.done(); }
    }
    var kk = this.dragging ? .45 : .16;
    var p = this.p < 0 ? this.target : this.p + (this.target - this.p) * (1 - Math.pow(1 - kk, dt * 60));
    if (Math.abs(p - this.target) < .0005) p = this.target;
    this.apply(p);
  };
  Groom.prototype.play = function (seq, done) {
    /* seq: [{to, dur, ease}] */
    var now = performance.now(), head = null, cur = null;
    seq.forEach(function (s) { var n = { to: s.to, dur: s.dur, ease: s.ease, from: 0, t0: now }; if (!head) head = n; else cur.next = n; cur = n; });
    if (cur) cur.done = done;
    if (head) head.from = this.target;
    this.anim = head;
  };
  Groom.prototype.look = function (px, py) {
    /* зрачки следят за курсором */
    if (!this.eyes.length) return;
    var c = this.toScreen(240, 214);
    if (!c) return;
    var dx = px - c.x, dy = py - c.y, d = Math.sqrt(dx * dx + dy * dy) || 1, m = Math.min(4.5, d / 40);
    var tx = f1(dx / d * m), ty = f1(dy / d * m * .8);
    for (var i = 0; i < this.eyes.length; i++) this.eyes[i].setAttribute('transform', 'translate(' + tx + ' ' + ty + ')');
  };
  Groom.prototype.destroy = function () {
    var s = this.stage;
    s.removeEventListener('pointerdown', this.onDown);
    s.removeEventListener('pointermove', this.onMove);
    s.removeEventListener('pointerup', this.onUp);
    s.removeEventListener('pointercancel', this.onUp);
    s.removeEventListener('lostpointercapture', this.onUp);
    s.removeEventListener('keydown', this.onKey);
  };

  /* ------------------------------------------------------------------
     Жизненный цикл
     ------------------------------------------------------------------ */
  /* Если шапка лежит поверх страницы (fixed/absolute), отступаем на её высоту */
  function headerOffset(root) {
    var hd = document.querySelector('.site-header'), off = 0;
    var cands = hd ? [hd].concat(Array.prototype.slice.call(hd.children)) : [];
    for (var i = 0; i < cands.length; i++) {
      var pos = getComputedStyle(cands[i]).position;
      if (pos === 'fixed' || pos === 'absolute') { off = Math.max(off, cands[i].offsetHeight); }
    }
    root.style.setProperty('--hero-offset', off + 'px');
  }

  function scrollCapable() {
    return !!(L.motion.ok && window.gsap && window.ScrollTrigger && window.matchMedia &&
      window.matchMedia('(min-width: 960px) and (min-height: 620px) and (hover: hover) and (pointer: fine)').matches);
  }

  function setHint(root, mode) {
    var hint = root.querySelector('.hero__hint');
    if (!hint) return;
    var ico = hint.querySelector('.hero__hint-ico'), txt = hint.querySelector('.hero__hint-text');
    if (mode === 'scroll') { ico.innerHTML = L.icon('arrow-down'); txt.textContent = 'Листайте вниз, и гребень всё причешет'; }
    else if (L.motion.fine) { ico.innerHTML = L.icon('move'); txt.textContent = 'Потяните гребень мышью или стрелками'; }
    else { ico.innerHTML = L.icon('move'); txt.textContent = 'Потяните гребень пальцем'; }
  }

  function setup(el) {
    var root = el.querySelector('.hero');
    if (!root) return;
    var motion = L.motion.ok;
    var S = { el: el, root: root, offs: [], raf: 0, running: false, visible: true, last: 0, st: null };
    rt = S;
    root.classList.toggle('is-motion', motion);
    headerOffset(root);

    /* пузыри */
    var canvas = root.querySelector('.hero__bubbles');
    if (canvas && canvas.getContext) S.bubbles = new Bubbles(root, canvas, { animated: motion });

    /* гребень */
    var hasGroom = !!root.querySelector('.hero__groom');
    if (hasGroom) {
      var g = S.groom = new Groom(root, { root: root });
      g.onComb = function (edge, dp) {
        if (!S.bubbles || !motion || dp < .0008) return;
        var m = g.svg.getScreenCTM();
        if (!m) return;
        var cRect = S.bubbles.canvas.getBoundingClientRect();
        var n = Math.min(14, Math.ceil(dp * 140)), x = edge - 8;
        for (var i = 0; i < n; i++) {
          var y = 70 + Math.random() * 420;
          S.bubbles.sparkle(m.a * x + m.c * y + m.e - cRect.left, m.b * x + m.d * y + m.f - cRect.top, 1, 70);
        }
      };
      g.onDone = function () {
        if (!S.bubbles || !motion) return;
        var cRect = S.bubbles.canvas.getBoundingClientRect(), pt = g.toScreen(240, 150);
        if (pt) S.bubbles.sparkle(pt.x - cRect.left, pt.y - cRect.top, 36, 220);
      };

      var natural = root.offsetHeight <= window.innerHeight + 2;
      var mode = (scrollCapable() && natural) ? 'scroll' : 'drag';
      S.mode = mode;
      root.classList.toggle('hero--scroll', mode === 'scroll');
      setHint(root, mode);
      g.live = motion;               /* при анимации прогресс сглаживается в цикле */
      if (!motion) { g.apply(.5); g.target = .5; }
      else g.apply(0);

      if (mode === 'scroll') {
        try { window.gsap.registerPlugin(window.ScrollTrigger); } catch (e) {}
        S.st = window.ScrollTrigger.create({
          trigger: root, start: 'top top',
          end: function () { return '+=' + Math.round(window.innerHeight * 1.1); },
          pin: root, pinSpacing: true, invalidateOnRefresh: true,
          onUpdate: function (self) {
            if (self.progress > .002) { g.anim = null; g.markTouched(); }
            if (!g.dragging) g.target = clamp((self.progress - .06) / .78, 0, 1);
          }
        });
      }
    }

    /* курсор: глаза следят */
    if (motion && L.motion.fine && hasGroom) {
      S.onPointer = function (e) { S.pointer = { x: e.clientX, y: e.clientY }; };
      window.addEventListener('pointermove', S.onPointer, { passive: true });
    }

    /* новогодний режим */
    S.offs.push(L.on('newyear:change', function (on) { if (S.bubbles) S.bubbles.setNY(!!on); }));

    /* размеры */
    if (window.ResizeObserver) {
      S.ro = new ResizeObserver(L.debounce(function () { headerOffset(root); if (S.bubbles) S.bubbles.resize(); }, 120));
      S.ro.observe(root);
    }

    /* цикл анимации: только когда секция видна и вкладка активна */
    function frame(now) {
      S.raf = 0;
      if (!S.running) return;
      var dt = S.last ? Math.min(.05, (now - S.last) / 1000) : .016;
      S.last = now;
      if (S.groom) S.groom.tick(dt, now);
      if (S.pointer && S.groom) { S.groom.look(S.pointer.x, S.pointer.y); }
      if (S.bubbles) { S.bubbles.step(dt, now / 1000); S.bubbles.draw(now / 1000); }
      S.raf = requestAnimationFrame(frame);
    }
    S.start = function () {
      if (!motion || S.running || !S.visible || document.hidden) return;
      S.running = true; S.last = 0; S.raf = requestAnimationFrame(frame);
    };
    S.stop = function () { S.running = false; if (S.raf) cancelAnimationFrame(S.raf); S.raf = 0; };
    S.onVis = function () { if (document.hidden) S.stop(); else S.start(); };
    document.addEventListener('visibilitychange', S.onVis);
    S.unobserve = L.observe(root, function (vis) { S.visible = vis; if (vis) S.start(); else S.stop(); }, { rootMargin: '80px' });
    S.start();

    /* смена режима «без анимации» или размеров окна — пересобрать */
    /* (асинхронно: пересборка внутри emit добавила бы новый обработчик в ту же рассылку) */
    S.offs.push(L.on('motion:change', function () { later(el); }));
    if (window.matchMedia) {
      S.mq = window.matchMedia('(min-width: 960px) and (hover: hover) and (pointer: fine)');
      S.onMq = function () { later(el); };
      if (S.mq.addEventListener) S.mq.addEventListener('change', S.onMq);
    }

    /* вступление */
    intro(root, S);
  }

  function intro(root, S) {
    var g = S.groom;
    function after() {
      if (!g || !L.motion.ok) return;
      if (S.mode === 'scroll') {
        /* приветственное «вжух», если пользователь ещё не прокрутил */
        if (g.target < .01 && !g.touched) {
          g.stage.classList.add('is-inviting');
          g.play([{ to: .24, dur: 650, ease: easeOut }, { to: .015, dur: 900, ease: easeInOut }]);
        }
      } else if (!g.touched) {
        g.play([{ to: .62, dur: 1300, ease: easeInOut }, { to: .3, dur: 900, ease: easeInOut }], function () {
          if (!g.touched) g.stage.classList.add('is-inviting');
        });
      }
    }
    if (!L.motion.ok || L.intro.done) {
      root.classList.remove('is-pre');
      if (L.motion.ok) setTimeout(after, 250);
      return;
    }
    root.classList.add('is-pre');
    L.intro.then(function () {
      if (rt !== S) return;
      root.classList.add('is-intro');
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { root.classList.remove('is-pre'); });
      });
      S.introTimer = setTimeout(function () { root.classList.remove('is-intro'); }, 2200);
      S.afterTimer = setTimeout(after, 1000);
    });
  }

  function teardown() {
    var S = rt;
    if (!S) return;
    rt = null;
    if (S.stop) S.stop();
    clearTimeout(S.introTimer); clearTimeout(S.afterTimer);
    if (S.st) { try { S.st.kill(true); } catch (e) {} }
    if (S.groom) S.groom.destroy();
    if (S.bubbles) S.bubbles.destroy();
    if (S.ro) S.ro.disconnect();
    if (S.unobserve) S.unobserve();
    if (S.onVis) document.removeEventListener('visibilitychange', S.onVis);
    if (S.onPointer) window.removeEventListener('pointermove', S.onPointer);
    if (S.mq && S.onMq && S.mq.removeEventListener) S.mq.removeEventListener('change', S.onMq);
    S.offs.forEach(function (off) { try { off(); } catch (e) {} });
    if (S.root) S.root.classList.remove('hero--scroll', 'is-pre', 'is-intro');
  }

  var laterTimer = 0;
  function later(el) { clearTimeout(laterTimer); laterTimer = setTimeout(function () { rebuild(el); }, 40); }

  function rebuild(el) {
    clearTimeout(laterTimer);
    teardown();
    var c = L.content;
    if (!c || !el.isConnected) return;
    el.innerHTML = render(c);
    L.media.hydrate(el);
    setup(el);
    if (window.ScrollTrigger) window.ScrollTrigger.refresh();
  }

  L.section('hero', {
    render: function (c) { return render(c); },
    init: function (el) { teardown(); setup(el); },
    destroy: function () { clearTimeout(laterTimer); teardown(); }
  });
})();
