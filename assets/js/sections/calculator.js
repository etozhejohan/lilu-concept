/* =====================================================================
   ЛиЛу — калькулятор стоимости (секция «calculator», контейнер #raschet)
   Единственный источник цен — content.services. Тексты — content.calculator.
   Шаги: питомец → основная услуга → дополнительно → итог.
   «Пенометр»: флакон шампуня наполняется пеной пропорционально сумме
   (в новогоднем режиме превращается в снежный шар).
   ===================================================================== */
(function () {
  'use strict';
  var L = window.Lilu;
  if (!L) return;

  var PETS = [
    { key: 'dog', label: 'Собака', icon: 'dog', gen: 'собак' },
    { key: 'cat', label: 'Кошка', icon: 'cat', gen: 'кошек' }
  ];
  var NBSP = ' ';
  /* Выбор посетителя переживает повторный render (предпросмотр в админке) */
  var state = { pet: '', main: '', addons: [] };
  var inst = null;

  /* ------------------------------------------------------------------
     Данные
     ------------------------------------------------------------------ */
  function petInfo(key) { for (var i = 0; i < PETS.length; i++) { if (PETS[i].key === key) return PETS[i]; } return null; }
  function num(v) { if (v === null || v === undefined || v === '') return null; var n = Number(v); return isFinite(n) ? n : null; }
  function sid(id) { return String(id == null ? '' : id).replace(/[^\w-]/g, '_'); }
  function fmtRub(n) { return L.fmt.number(Math.round(n)) + NBSP + '₽'; }

  function allItems(c) {
    var out = [];
    ((c && c.services && c.services.categories) || []).forEach(function (cat) {
      ((cat && cat.items) || []).forEach(function (it) { if (it && it.id && it.name) out.push(it); });
    });
    return out;
  }
  function kindOf(it) { return it.kind === 'addon' ? 'addon' : 'main'; }
  function fits(it, pet) { var p = it.pet || 'any'; return p === 'any' || p === pet; }
  function forPet(items, pet, kind) { return items.filter(function (it) { return kindOf(it) === kind && fits(it, pet); }); }
  function find(list, id) { for (var i = 0; i < list.length; i++) { if (list[i].id === id) return list[i]; } return null; }

  function sanitizeState(items) {
    if (!petInfo(state.pet)) { state.pet = ''; state.main = ''; state.addons = []; return; }
    var mains = forPet(items, state.pet, 'main'), adds = forPet(items, state.pet, 'addon');
    if (state.main && !find(mains, state.main)) state.main = '';
    state.addons = state.addons.filter(function (id) { return !!find(adds, id); });
  }

  /* Шкала флакона: максимум возможной суммы для любого питомца, округлённый до «красивого» шага */
  function scaleOf(items) {
    var max = 0;
    PETS.forEach(function (p) {
      var mains = forPet(items, p.key, 'main').map(function (i) { return num(i.price); }).filter(function (v) { return v !== null; });
      var adds = forPet(items, p.key, 'addon').map(function (i) { return num(i.price); }).filter(function (v) { return v !== null; });
      var total = (mains.length ? Math.max.apply(null, mains) : 0) + adds.reduce(function (s, v) { return s + v; }, 0);
      if (total > max) max = total;
    });
    if (!max) max = 5000;
    var step = max <= 2000 ? 500 : (max <= 6000 ? 1000 : (max <= 15000 ? 2500 : 5000));
    return { max: Math.ceil((max * 1.04) / step) * step, step: step };
  }

  function compute(items) {
    var pet = state.pet;
    var main = pet ? find(forPet(items, pet, 'main'), state.main) : null;
    var adds = pet ? forPet(items, pet, 'addon').filter(function (it) { return state.addons.indexOf(it.id) !== -1; }) : [];
    var mainPrice = main ? num(main.price) : null;
    var addSum = adds.reduce(function (s, a) { return s + (num(a.price) || 0); }, 0);
    var addFrom = adds.some(function (a) { return a.from && (num(a.price) || 0) > 0; });
    var mainUnknown = !!(main && mainPrice === null);
    return {
      main: main, adds: adds, addSum: addSum, addFrom: addFrom, mainUnknown: mainUnknown,
      total: (mainPrice || 0) + addSum,
      from: !!((main && main.from && mainPrice) || addFrom),
      any: !!(main || adds.length)
    };
  }

  function estimateText(r) {
    if (r.mainUnknown) {
      var note = (r.main && r.main.priceNote) || 'по договорённости';
      return note + (r.addSum > 0 ? ' + ' + (r.addFrom ? 'от ' : '') + fmtRub(r.addSum) + ' за доп. услуги' : '');
    }
    return (r.from ? 'от ' : '') + fmtRub(r.total);
  }

  /* ------------------------------------------------------------------
     Разметка
     ------------------------------------------------------------------ */
  function waitMsg(text) {
    return '<p class="calc__wait">' + L.icon('paw-print') + '<span>' + L.esc(text) + '</span></p>';
  }

  function petCard(p, items) {
    var n = items.filter(function (it) { return fits(it, p.key); }).length;
    return '<label class="calc__pet">' +
      '<input class="calc__input" type="radio" name="calc-pet" value="' + p.key + '"' + (state.pet === p.key ? ' checked' : '') + '>' +
      '<span class="calc__pet-card">' +
        '<span class="calc__pet-check" aria-hidden="true">' + L.icon('check') + '</span>' +
        '<span class="calc__pet-icon" aria-hidden="true">' + L.icon(p.icon) + '</span>' +
        '<span class="calc__pet-name">' + p.label + '</span>' +
        '<span class="calc__pet-count">' + n + ' ' + L.fmt.plural(n, ['услуга', 'услуги', 'услуг']) + '</span>' +
      '</span>' +
    '</label>';
  }

  function mainList(c, items, animate) {
    if (!state.pet) return waitMsg('Сначала выберите питомца, и здесь появятся подходящие услуги.');
    var p = petInfo(state.pet), list = forPet(items, state.pet, 'main');
    if (!list.length) {
      var ct = (c && c.contacts) || {};
      return '<div class="calc__empty">' +
        '<p>Для ' + p.gen + ' услуги пока не добавлены.</p>' +
        (ct.phone ? '<p>Позвоните, и мастер всё подскажет: <a href="' + L.esc(L.links.tel(ct.phoneHref || ct.phone)) + '">' + L.esc(ct.phone) + '</a></p>' : '') +
      '</div>';
    }
    return '<div class="calc__options">' + list.map(function (it, i) {
      var id = 'calc-m-' + sid(it.id);
      var labelled = id + '-n ' + id + '-p' + (it.duration ? ' ' + id + '-t' : '');
      return '<label class="calc__opt' + (animate ? ' calc__enter' : '') + '" style="--i:' + i + '">' +
        '<input class="calc__input" type="radio" name="calc-main" value="' + L.esc(it.id) + '"' + (state.main === it.id ? ' checked' : '') +
          ' aria-labelledby="' + labelled + '"' + (it.desc ? ' aria-describedby="' + id + '-d"' : '') + '>' +
        '<span class="calc__opt-card">' +
          '<span class="calc__radio" aria-hidden="true"></span>' +
          '<span class="calc__opt-text">' +
            '<span class="calc__opt-name" id="' + id + '-n">' + L.esc(it.name) + '</span>' +
            (it.popular ? '<span class="calc__pop">' + L.icon('bow') + 'Часто выбирают</span>' : '') +
            (it.desc ? '<span class="calc__opt-desc" id="' + id + '-d">' + L.esc(it.desc) + '</span>' : '') +
          '</span>' +
          '<span class="calc__opt-meta">' +
            '<span class="calc__opt-price" id="' + id + '-p">' + L.esc(L.fmt.price(it)) + '</span>' +
            (it.duration ? '<span class="calc__opt-dur" id="' + id + '-t">' + L.icon('clock') + '<span>' + L.esc(it.duration) + '</span></span>' : '') +
          '</span>' +
        '</span>' +
      '</label>';
    }).join('') + '</div>';
  }

  function addonList(c, items, animate) {
    if (!state.pet) return waitMsg('Дополнительные услуги появятся после выбора питомца.');
    var p = petInfo(state.pet), list = forPet(items, state.pet, 'addon');
    if (!list.length) return '<p class="calc__wait calc__wait--plain">Дополнительных услуг для ' + p.gen + ' пока нет.</p>';
    return '<div class="calc__addons">' + list.map(function (it, i) {
      var id = 'calc-a-' + sid(it.id);
      return '<label class="calc__addon' + (animate ? ' calc__enter' : '') + '" style="--i:' + i + '">' +
        '<input class="calc__input" type="checkbox" name="calc-addon" value="' + L.esc(it.id) + '"' + (state.addons.indexOf(it.id) !== -1 ? ' checked' : '') +
          (it.desc ? ' aria-describedby="' + id + '-d"' : '') + '>' +
        '<span class="calc__addon-row">' +
          '<span class="calc__box" aria-hidden="true">' + L.icon('check') + '</span>' +
          '<span class="calc__addon-text">' +
            '<span class="calc__addon-name">' + L.esc(it.name) + '</span>' +
            (it.desc ? '<span class="calc__addon-desc" id="' + id + '-d">' + L.esc(it.desc) + '</span>' : '') +
          '</span>' +
          '<span class="calc__addon-price">' + L.esc(L.fmt.price(it)) + '</span>' +
        '</span>' +
      '</label>';
    }).join('') + '</div>';
  }

  function stepHtml(n, key, title, hint, body, waiting) {
    return '<fieldset class="calc__step' + (waiting ? ' is-waiting' : '') + '" data-step="' + key + '">' +
      '<legend class="calc__legend">' +
        '<span class="calc__num" aria-hidden="true">' + n + '</span>' +
        '<span class="calc__legend-title">' + title + '</span>' +
        (hint ? '<span class="calc__legend-hint">' + hint + '</span>' : '') +
      '</legend>' + body +
    '</fieldset>';
  }

  function pumpSvg() {
    return '<svg class="calc__pump" viewBox="0 0 84 46" aria-hidden="true" focusable="false">' +
      '<g class="calc__pump-top">' +
        '<path class="calc__pump-spout" d="M31 10H15.5a5 5 0 0 0-5 5v1.5"/>' +
        '<rect class="calc__pump-stem" x="38" y="16" width="9" height="14" rx="2"/>' +
        '<rect class="calc__pump-head" x="29" y="4" width="27" height="12" rx="5"/>' +
        '<path class="calc__pump-snow" d="M28.5 6.5c.6-3.6 4.6-4.9 7.4-2.8 1.6-2.9 6.6-3.2 8.6-.4 2.4-2.4 7-1.6 8 1.5 2.4-.6 4.6 1 4.3 3.2-.4 1.6-27.9 1.4-28.3-1.5z"/>' +
      '</g>' +
      '<rect class="calc__pump-collar" x="19" y="29" width="47" height="17" rx="6"/>' +
    '</svg>';
  }

  function meterHtml(sc, brand) {
    var ticks = '', n = Math.max(1, Math.round(sc.max / sc.step));
    for (var i = 1; i <= n; i++) {
      var v = i * sc.step, bottom = 5 + 85 * (v / sc.max);
      var label = (n <= 6 || i % 2 === 0 || i === n) ? L.fmt.number(v) : '';
      ticks += '<span class="calc__tick' + (label ? '' : ' calc__tick--minor') + '" style="bottom:' + bottom.toFixed(2) + '%">' + (label ? '<span>' + label + '</span>' : '') + '</span>';
    }
    return '<div class="calc__meter" aria-hidden="true">' +
      pumpSvg() +
      '<div class="calc__bottle"><canvas class="calc__canvas"></canvas><span class="calc__label">' + L.esc(brand) + '</span></div>' +
      '<div class="calc__scale">' + ticks + '</div>' +
    '</div>';
  }

  function summaryHtml(k, sc, brand) {
    return '<aside class="calc__summary" aria-labelledby="calc-sum-title" data-reveal="foam" data-snowcap>' +
      '<div class="calc__summary-top">' +
        meterHtml(sc, brand) +
        '<div class="calc__total">' +
          '<h3 id="calc-sum-title" class="calc__sum-title"><span class="calc__num" aria-hidden="true">4</span>Итого</h3>' +
          '<p class="calc__amount is-empty" data-calc="amount"><span class="calc__from" data-calc="from" hidden>от' + NBSP + '</span><span class="calc__value" data-calc="value">0</span><span class="calc__rub">' + NBSP + '₽</span></p>' +
          '<p class="calc__unknown" data-calc="unknown" hidden></p>' +
          '<p class="calc__duration" data-calc="duration" hidden>' + L.icon('clock') + '<span data-calc="duration-text"></span></p>' +
          '<p class="calc__prompt" data-calc="prompt">Выберите питомца и услугу</p>' +
        '</div>' +
      '</div>' +
      '<ul class="calc__picked" role="list" data-calc="picked"></ul>' +
      (k.note ? '<p class="calc__note">' + L.icon('info') + '<span>' + L.esc(k.note) + '</span></p>' : '') +
      '<div class="calc__actions">' +
        '<button class="btn btn--lg btn--block calc__book" type="button" data-calc="book">' + L.icon('calendar-check') + '<span>Записаться с этим расчётом</span></button>' +
        '<button class="btn btn--ghost btn--sm calc__reset" type="button" data-calc="reset" disabled>' + L.icon('rotate-ccw') + '<span>Сбросить</span></button>' +
      '</div>' +
      '<p class="calc__hint" data-calc="hint" role="status"></p>' +
      '<p class="visually-hidden" data-calc="live" aria-live="polite"></p>' +
    '</aside>';
  }

  /* ------------------------------------------------------------------
     Пенометр (canvas)
     ------------------------------------------------------------------ */
  function createMeter(canvas, host) {
    var ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
    if (!ctx) return null;
    var W = 0, H = 0, s = 1;
    var level = 0, target = 0, vel = 0, boost = 0, t = 0;
    var bubbles = [], flakes = [], residue = [], pops = [];
    var raf = 0, last = 0, visible = true, alive = true, spawnAcc = 0;
    var ny = document.body.classList.contains('is-newyear');
    var pal = readPal();
    var ro = null, unobs = null, MAXP = 80, TAU = Math.PI * 2;

    /* Цвет шампуня: акцент, разбавленный пеной, переходит в радужную плёнку */
    function readPal() {
      var acc = '';
      try { acc = getComputedStyle(host).getPropertyValue('--c-accent').trim(); } catch (e) { acc = ''; }
      var m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(acc), top = '#EC94C3';
      if (m) {
        top = '#' + [m[1], m[2], m[3]].map(function (h) {
          var v = Math.round(parseInt(h, 16) + (255 - parseInt(h, 16)) * 0.55);
          return (v < 16 ? '0' : '') + v.toString(16);
        }).join('');
      }
      return { top: top, mid: '#C7B8FF', bot: '#9BE8DA' };
    }
    function rnd(a, b) { return a + Math.random() * (b - a); }
    function hash(i) { var x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
    function running() { return alive && visible && !document.hidden && L.motion.ok; }

    function resize() {
      var r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      W = r.width; H = r.height; s = W / 80;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!raf) draw();
    }

    function surf(l) { return H - (0.05 + 0.85 * l) * H; }
    function amp() { return (1 + Math.min(7, Math.abs(vel) * H * 0.04)) * s * (ny ? 0.45 : 1); }
    function wy(x, base, a) { var k = (x / W) * TAU; return base + Math.sin(k * 1.1 + t * 2.1) * a + Math.sin(k * 2.7 - t * 1.4) * a * 0.45; }
    function capThick(lv) { return Math.max(2.4 * s, (3 + lv * 11 + boost * 12) * s * (ny ? 1.3 : 1)); }

    function spawnBubble(delay) {
      if (bubbles.length >= MAXP) return;
      bubbles.push({ x: rnd(0.16, 0.84) * W, y: H + 4 * s, r: rnd(1.3, 3.4) * s, vy: rnd(24, 52) * s, ph: rnd(0, TAU), d: delay || 0 });
    }
    function spawnFlake(delay) {
      if (flakes.length >= MAXP) return;
      flakes.push({ x: rnd(0.08, 0.92) * W, y: -3 * s, r: rnd(0.9, 2.4) * s, vy: rnd(12, 26) * s, sw: rnd(4, 10) * s, ph: rnd(0, TAU), d: delay || 0 });
    }
    function spawnResidue(y1, y2) {
      var n = Math.min(16, 3 + Math.round(Math.abs(y2 - y1) / (5 * s)));
      for (var i = 0; i < n; i++) {
        var left = Math.random() < 0.5;
        residue.push({ x: (left ? rnd(0.06, 0.17) : rnd(0.83, 0.94)) * W, y: rnd(Math.min(y1, y2), Math.max(y1, y2)), r: rnd(1.6, 3.8) * s, vy: rnd(4, 12) * s });
      }
      if (residue.length > MAXP) residue.splice(0, residue.length - MAXP);
    }

    function setMode(on) {
      ny = on;
      bubbles.length = flakes.length = residue.length = pops.length = 0;
      pal = readPal();
      boost = Math.max(boost, 0.4);
      if (!raf) draw();
    }

    function update(dt) {
      t += dt;
      var cur = document.body.classList.contains('is-newyear');
      if (cur !== ny) setMode(cur);
      var acc = (target - level) * 40 - vel * 8.5;           /* пружина: лёгкий «всплеск» уровня */
      vel += acc * dt; level += vel * dt;
      if (level < -0.02) { level = -0.02; vel = 0; }
      boost *= Math.pow(0.4, dt);
      var rate = ny ? 1.6 + target * 3 : (target > 0.01 ? 1 + target * 3.2 : 0.35);
      spawnAcc += rate * dt;
      while (spawnAcc >= 1) { spawnAcc -= 1; if (ny) spawnFlake(0); else spawnBubble(0); }
      var lv = Math.max(0, level), base = surf(lv), a = amp(), cap = capThick(lv), i, p, sy;
      for (i = bubbles.length - 1; i >= 0; i--) {
        p = bubbles[i];
        if (p.d > 0) { p.d -= dt; continue; }
        p.y -= p.vy * dt; p.vy += 10 * s * dt;
        p.sx = p.x + Math.sin(t * 3 + p.ph) * 1.3 * s;
        sy = wy(p.sx, base, a);
        if (p.y - p.r <= sy) { pops.push({ x: p.sx, y: sy, r: p.r, k: 0 }); bubbles.splice(i, 1); }
      }
      for (i = flakes.length - 1; i >= 0; i--) {
        p = flakes[i];
        if (p.d > 0) { p.d -= dt; continue; }
        p.y += p.vy * dt;
        p.sx = p.x + Math.sin(t * 1.7 + p.ph) * p.sw;
        if (p.y + p.r >= wy(p.sx, base, a) - cap * 0.45) flakes.splice(i, 1);
      }
      for (i = residue.length - 1; i >= 0; i--) {
        p = residue[i];
        p.y += p.vy * dt; p.vy += 5 * s * dt;
        if (p.y + p.r >= wy(p.x, base, a) - cap * 0.5) residue.splice(i, 1);
      }
      for (i = pops.length - 1; i >= 0; i--) { pops[i].k += dt * 3.2; if (pops[i].k >= 1) pops.splice(i, 1); }
    }

    function bubble(x, y, r) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
      ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fill();
      ctx.lineWidth = Math.max(0.6, 0.75 * s); ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.stroke();
      if (r > 1.8 * s) { ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.22, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.fill(); }
    }
    function flake(x, y, r, rot) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = '#FFFFFF'; ctx.fill();
      if (r > 1.8 * s) {
        ctx.beginPath();
        for (var k = 0; k < 3; k++) {
          var an = k * 1.0472 + rot;
          ctx.moveTo(x + Math.cos(an) * r * 2.1, y + Math.sin(an) * r * 2.1);
          ctx.lineTo(x - Math.cos(an) * r * 2.1, y - Math.sin(an) * r * 2.1);
        }
        ctx.lineWidth = 0.8; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.stroke();
      }
    }
    function glint(x, y, r, al) {
      ctx.save(); ctx.globalAlpha = al; ctx.fillStyle = '#E2B044';
      ctx.beginPath(); ctx.moveTo(x, y - r);
      ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r);
      ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r);
      ctx.fill(); ctx.restore();
    }

    function drawCap(base, a, cap, live) {
      var n = Math.max(9, Math.round(W / (5 * s))), x, i, layer, yy;
      ctx.beginPath();
      for (x = 0; x <= W + 2; x += 2) { yy = wy(x, base, a) - cap * 0.32; if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy); }
      for (x = W + 2; x >= 0; x -= 2) ctx.lineTo(x, wy(x, base, a) + 1.5 * s);
      ctx.closePath();
      ctx.fillStyle = ny ? '#FFFFFF' : 'rgba(255,255,255,.92)'; ctx.fill();
      for (layer = 0; layer < 2; layer++) {
        for (i = 0; i < n; i++) {
          var h1 = hash(i * 1.7 + layer * 13.3), h2 = hash(i * 3.1 + 7 + layer * 5.9);
          var cx = (i + 0.5) * W / n + (h1 - 0.5) * (W / n) * 0.9;
          var rr = (2.1 + h2 * 3.2) * s * (0.7 + Math.min(1, cap / (12 * s)) * 0.45) * (layer ? 0.92 : 1.1) * (ny ? 1.15 : 1);
          var cy = wy(cx, base, a) - cap * (layer ? 0.42 : 0.72) * (0.55 + h1 * 0.6) + (live ? Math.sin(t * 1.5 + i * 1.3 + layer * 2) * 0.45 * s : 0);
          ctx.beginPath(); ctx.arc(cx, cy, rr, 0, TAU);
          if (ny) {
            ctx.fillStyle = layer ? '#FFFFFF' : '#DCE8F7'; ctx.fill();
          } else {
            ctx.fillStyle = layer ? 'rgba(255,255,255,.97)' : 'rgba(248,240,255,.95)'; ctx.fill();
            ctx.lineWidth = 0.7 * s; ctx.strokeStyle = layer ? 'rgba(199,184,255,.55)' : 'rgba(255,154,203,.42)'; ctx.stroke();
            if (layer && rr > 2.5 * s) {
              ctx.beginPath(); ctx.arc(cx, cy, rr * 0.62, 3.6, 4.6);
              ctx.strokeStyle = 'rgba(126,214,196,.9)'; ctx.lineWidth = 0.8 * s; ctx.stroke();
            }
          }
        }
      }
    }

    function draw() {
      if (!W || !H) return;
      var live = running();
      ctx.clearRect(0, 0, W, H);
      var lv = Math.max(0, level), base = surf(lv), a = live ? amp() : 0.8 * s * (ny ? 0.5 : 1), cap = capThick(lv), x, i, p;
      if (!live) t = t || 0.6;
      /* жидкость / снег */
      ctx.beginPath(); ctx.moveTo(0, H);
      for (x = 0; x <= W + 2; x += 2) ctx.lineTo(x, wy(x, base, a));
      ctx.lineTo(W, H); ctx.closePath();
      var g = ctx.createLinearGradient(0, base - cap, 0, H);
      if (ny) { g.addColorStop(0, '#FFFFFF'); g.addColorStop(1, '#C9DCF3'); ctx.globalAlpha = 1; }
      else { g.addColorStop(0, pal.top); g.addColorStop(0.55, pal.mid); g.addColorStop(1, pal.bot); ctx.globalAlpha = 0.86; }
      ctx.fillStyle = g; ctx.fill(); ctx.globalAlpha = 1;
      if (!ny) {
        var sh = ctx.createLinearGradient(0, 0, W, 0);
        sh.addColorStop(0, 'rgba(255,255,255,.34)'); sh.addColorStop(0.45, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(255,255,255,.2)');
        ctx.fillStyle = sh; ctx.fill();
      }
      /* пузыри в жидкости */
      if (!ny) {
        if (live) {
          for (i = 0; i < bubbles.length; i++) { p = bubbles[i]; if (p.d <= 0) bubble(p.sx || p.x, p.y, p.r); }
        } else {
          var depth = H - base;
          if (depth > 12 * s) for (i = 0; i < 7; i++) bubble(W * (0.18 + hash(i + 9) * 0.64), base + depth * (0.2 + hash(i + 4) * 0.7), (1.3 + hash(i + 2) * 2.3) * s);
        }
      }
      /* пена, сползающая по стенкам */
      for (i = 0; i < residue.length; i++) {
        p = residue[i];
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU);
        ctx.fillStyle = ny ? '#FFFFFF' : 'rgba(255,255,255,.9)'; ctx.fill();
        if (!ny) { ctx.lineWidth = 0.6 * s; ctx.strokeStyle = 'rgba(199,184,255,.5)'; ctx.stroke(); }
      }
      /* шапка пены / сугроб */
      drawCap(base, a, cap, live);
      /* снежинки и искры */
      if (ny) {
        if (live) {
          for (i = 0; i < flakes.length; i++) { p = flakes[i]; if (p.d <= 0) flake(p.sx || p.x, p.y, p.r, t * 0.6 + p.ph); }
        } else {
          var top = base - cap;
          for (i = 0; i < 9; i++) { var fy = top * (0.08 + hash(i + 21) * 0.84); if (fy < top - 4 * s) flake(W * (0.12 + hash(i + 33) * 0.76), fy, (0.9 + hash(i + 7) * 1.5) * s, hash(i) * 3); }
        }
        for (i = 0; i < 4; i++) {
          var gx = W * (0.15 + hash(i * 5.3 + 1) * 0.7), gyy = wy(gx, base, a) - cap * (0.25 + hash(i + 3) * 0.55);
          var al = live ? (Math.sin(t * 2.4 + i * 1.9) + 1) / 2 : 0.7;
          glint(gx, gyy, 2.3 * s * (0.6 + al * 0.6), al);
        }
      }
      /* лопнувшие пузыри */
      for (i = 0; i < pops.length; i++) {
        p = pops[i];
        ctx.beginPath(); ctx.arc(p.x, p.y - 1, p.r * (1 + p.k * 1.8), 0, TAU);
        ctx.strokeStyle = 'rgba(255,255,255,' + ((1 - p.k) * 0.9).toFixed(3) + ')'; ctx.lineWidth = 0.8 * s; ctx.stroke();
      }
    }

    function frame(now) {
      raf = 0;
      if (!running()) { last = 0; draw(); return; }
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      update(dt); draw();
      raf = requestAnimationFrame(frame);
    }
    function kick() {
      if (!alive) return;
      if (running()) { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } return; }
      if (!L.motion.ok) { level = target; vel = 0; boost = 0; bubbles.length = flakes.length = residue.length = pops.length = 0; }
      var cur = document.body.classList.contains('is-newyear');
      if (cur !== ny) { ny = cur; pal = readPal(); }
      draw();
    }
    function setTarget(v, instant) {
      v = Math.max(0, Math.min(1, v || 0));
      var d = v - target;
      target = v;
      if (instant || !L.motion.ok) { level = v; vel = 0; boost = 0; kick(); return; }
      if (d > 0.0005) {
        var n = Math.min(36, Math.round(8 + d * 110));
        for (var i = 0; i < n; i++) { if (ny) spawnFlake(i * 0.03); else spawnBubble(i * 0.025); }
        boost = Math.min(1.3, boost + d * 2.6);
      } else if (d < -0.0005) {
        spawnResidue(surf(Math.max(0, level)), surf(v));
      }
      kick();
    }
    function themeChanged() { setMode(document.body.classList.contains('is-newyear')); kick(); }
    function onVis() { kick(); }
    function destroy() {
      alive = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      if (ro) ro.disconnect(); else window.removeEventListener('resize', resize);
      if (unobs) unobs();
      document.removeEventListener('visibilitychange', onVis);
    }

    if (window.ResizeObserver) { ro = new ResizeObserver(function () { resize(); }); ro.observe(canvas); }
    else window.addEventListener('resize', resize);
    unobs = L.observe(host.querySelector('.calc__meter') || canvas, function (v) { visible = v; kick(); }, { rootMargin: '80px' });
    document.addEventListener('visibilitychange', onVis);
    resize();

    return { setTarget: setTarget, kick: kick, themeChanged: themeChanged, destroy: destroy };
  }

  /* ------------------------------------------------------------------
     Поведение
     ------------------------------------------------------------------ */
  function q(sel) { return inst ? inst.el.querySelector(sel) : null; }

  /* Сумма «прокручивается» к новому значению. Время — по часам, а не по кадрам:
     на загруженной странице анимация не отстаёт, а таймер гарантирует точный итог. */
  function tweenNumber(el, to, instant) {
    if (!inst) return;
    if (inst.numRaf) { cancelAnimationFrame(inst.numRaf); inst.numRaf = 0; }
    clearTimeout(inst.numT);
    var from = inst.shown || 0;
    function finish() {
      if (!inst) return;
      if (inst.numRaf) { cancelAnimationFrame(inst.numRaf); inst.numRaf = 0; }
      el.textContent = L.fmt.number(to); inst.shown = to;
    }
    if (instant || !L.motion.ok || from === to) { finish(); return; }
    var dur = 650, t0 = (window.performance && performance.now) ? performance.now() : Date.now();
    function step(now) {
      if (!inst) return;
      var p = Math.min(1, Math.max(0, (now - t0) / dur)), e = 1 - Math.pow(1 - p, 3);
      var v = from + (to - from) * e;
      inst.shown = v;
      el.textContent = L.fmt.number(p < 1 ? Math.round(v / 10) * 10 : to);
      if (p < 1) inst.numRaf = requestAnimationFrame(step); else { inst.numRaf = 0; inst.shown = to; }
    }
    inst.numRaf = requestAnimationFrame(step);
    inst.numT = setTimeout(finish, dur + 150);
  }

  function replay(el, cls) {
    if (!el || !L.motion.ok) return;
    el.classList.remove(cls);
    void el.getBoundingClientRect();
    el.classList.add(cls);
  }

  function puffs(host) {
    if (!host || !L.motion.ok) return;
    for (var i = 0; i < 7; i++) {
      var sp = document.createElement('span');
      sp.className = 'calc__puff';
      var an = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.15, d = 34 + Math.random() * 30;
      sp.style.setProperty('--dx', (Math.cos(an) * d).toFixed(1) + 'px');
      sp.style.setProperty('--dy', (Math.sin(an) * d).toFixed(1) + 'px');
      sp.style.setProperty('--sz', (6 + Math.random() * 10).toFixed(1) + 'px');
      sp.style.animationDelay = (i * 25) + 'ms';
      host.appendChild(sp);
      setTimeout(function (n) { return function () { n.remove(); }; }(sp), 1200);
    }
  }

  function renderLists(animate) {
    var animateOk = animate && L.motion.ok;
    var main = q('[data-list="main"]'), adds = q('[data-list="addons"]');
    if (main) main.innerHTML = mainList(inst.c, inst.items, animateOk);
    if (adds) adds.innerHTML = addonList(inst.c, inst.items, animateOk);
    ['main', 'addons'].forEach(function (k) {
      var st = q('[data-step="' + k + '"]');
      if (st) st.classList.toggle('is-waiting', !state.pet);
    });
  }

  function renderPicked(r, instant) {
    var el = q('[data-calc="picked"]');
    if (!el) return;
    var prev = inst.prevPicked || [], ids = [], rows = [];
    function row(it, isMain) {
      var isNew = !instant && prev.indexOf(it.id) === -1;
      ids.push(it.id);
      return '<li class="calc__picked-item' + (isMain ? ' is-main' : '') + (isNew ? ' is-new' : '') + '">' +
        '<span>' + L.esc(it.name) + '</span><span class="calc__picked-price">' + L.esc(L.fmt.price(it)) + '</span></li>';
    }
    if (r.main) rows.push(row(r.main, true));
    r.adds.forEach(function (a) { rows.push(row(a, false)); });
    var p = petInfo(state.pet);
    var head = p ? '<li class="calc__picked-pet">' + L.icon(p.icon) + '<span>' + p.label + '</span></li>' : '';
    el.innerHTML = rows.length ? head + rows.join('') : head + '<li class="calc__picked-empty">Пока ничего не выбрано</li>';
    inst.prevPicked = ids;
  }

  function announce(r) {
    clearTimeout(inst.liveT);
    inst.liveT = setTimeout(function () {
      if (!inst) return;
      var live = q('[data-calc="live"]');
      if (!live) return;
      var txt = '';
      if (r.mainUnknown) {
        txt = 'Итого: ' + ((r.main && r.main.priceNote) || 'по договорённости') +
          (r.addSum > 0 ? ', плюс ' + (r.addFrom ? 'от ' : '') + L.fmt.number(r.addSum) + ' рублей за дополнительные услуги' : '') + '.';
      } else if (r.any) {
        txt = 'Итого: ' + (r.from ? 'от ' : '') + L.fmt.number(r.total) + ' рублей' + (r.main && r.main.duration ? ', время ' + r.main.duration : '') + '.';
      }
      live.textContent = txt;
    }, 450);
  }

  function refresh(instant) {
    if (!inst) return;
    var r = compute(inst.items);
    var amount = q('[data-calc="amount"]'), value = q('[data-calc="value"]'), from = q('[data-calc="from"]');
    var unknown = q('[data-calc="unknown"]'), dur = q('[data-calc="duration"]'), durText = q('[data-calc="duration-text"]');
    var prompt = q('[data-calc="prompt"]'), reset = q('[data-calc="reset"]');

    if (r.mainUnknown) {
      amount.hidden = true;
      unknown.hidden = false;
      unknown.innerHTML = '<span class="calc__unknown-main">' + L.esc((r.main && r.main.priceNote) || 'по договорённости') + '</span>' +
        (r.addSum > 0 ? '<span class="calc__unknown-extra">+ ' + (r.addFrom ? 'от ' : '') + L.esc(fmtRub(r.addSum)) + ' за дополнительные услуги</span>' : '');
    } else {
      amount.hidden = false;
      unknown.hidden = true;
      amount.classList.toggle('is-empty', !r.any);
      from.hidden = !r.from;
      tweenNumber(value, r.total, instant);
      if (!instant && r.total !== inst.lastTotal) replay(amount, 'is-bump');
    }
    var d = r.main && r.main.duration;
    dur.hidden = !d;
    durText.textContent = d ? 'Время: ' + d : '';
    prompt.hidden = r.any;
    prompt.textContent = state.pet ? 'Выберите услугу' : 'Выберите питомца и услугу';
    reset.disabled = !(state.pet || r.any);
    renderPicked(r, instant);

    var lvl = Math.min(1, (r.mainUnknown ? r.addSum : r.total) / inst.sc.max);
    if (inst.meter) inst.meter.setTarget(lvl, instant);
    if (!instant && r.total > (inst.lastTotal || 0)) replay(q('.calc__pump'), 'is-press');
    inst.lastTotal = r.total;
    if (!instant) announce(r);
  }

  function setHint(msg) {
    var h = q('[data-calc="hint"]');
    if (!h) return;
    h.textContent = msg || '';
    clearTimeout(inst.hintT);
    if (msg) inst.hintT = setTimeout(function () { if (inst) { var x = q('[data-calc="hint"]'); if (x) x.textContent = ''; } }, 5000);
  }

  function nudge(stepKey, msg) {
    var st = q('[data-step="' + stepKey + '"]');
    if (stepKey === 'main' && st && !st.querySelector('input')) st = q('[data-step="addons"]') || st;
    setHint(msg);
    if (!st) return;
    replay(st, 'is-shake');
    var first = st.querySelector('input');
    var rect = st.getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > window.innerHeight) L.scrollTo(st);
    if (first) { try { first.focus({ preventScroll: true }); } catch (e) { first.focus(); } }
  }

  function onChange(e) {
    var t = e.target;
    if (!inst || !t || !t.name) return;
    if (t.name === 'calc-pet') {
      var changed = state.pet !== t.value;
      state.pet = t.value;
      sanitizeState(inst.items);
      if (changed) {
        renderLists(true);
        var icon = t.parentNode && t.parentNode.querySelector('.calc__pet-icon');
        replay(icon, 'is-hop');
        puffs(icon);
      }
    } else if (t.name === 'calc-main') {
      state.main = t.value;
    } else if (t.name === 'calc-addon') {
      var i = state.addons.indexOf(t.value);
      if (t.checked && i === -1) state.addons.push(t.value);
      if (!t.checked && i !== -1) state.addons.splice(i, 1);
    } else return;
    setHint('');
    refresh(false);
  }

  function onBook() {
    if (!inst) return;
    var r = compute(inst.items);
    if (!state.pet) { nudge('pet', 'Сначала выберите питомца.'); return; }
    if (!r.any) { nudge('main', 'Выберите услугу, чтобы записаться с расчётом.'); return; }
    var p = petInfo(state.pet), names = [];
    if (r.main) names.push(r.main.name);
    r.adds.forEach(function (a) { names.push(a.name); });
    L.emit('booking:open', {
      serviceId: r.main ? r.main.id : '',
      pet: p.label,
      note: 'Расчёт на сайте: ' + names.join(', ') + ', ориентировочно ' + estimateText(r),
      source: 'calculator'
    });
    /* Запасной путь: если форма записи не открылась, ведём к разделу записи */
    setTimeout(function () {
      if (!document.querySelector('.l-modal') && document.getElementById('zapis')) L.scrollTo('#zapis');
    }, 160);
  }

  function onReset() {
    if (!inst) return;
    state.pet = ''; state.main = ''; state.addons = [];
    L.$$('input[name="calc-pet"]', inst.el).forEach(function (i) { i.checked = false; });
    renderLists(false);
    setHint('');
    refresh(false);
    var form = q('.calc__form'), first = q('input[name="calc-pet"]');
    if (form && form.getBoundingClientRect().top < 0) L.scrollTo(form);
    if (first) { try { first.focus({ preventScroll: true }); } catch (e) { first.focus(); } }
  }

  /* ------------------------------------------------------------------
     Регистрация секции
     ------------------------------------------------------------------ */
  L.section('calculator', {
    className: 'section calc',
    render: function (c) {
      var items = allItems(c);
      if (!items.length) return false;
      sanitizeState(items);
      var k = c.calculator || {}, sc = scaleOf(items);
      var brand = (c.brand && c.brand.name) || 'ЛиЛу';
      return '<div class="container">' +
        '<div class="section__head calc__head" data-reveal="rise">' +
          '<h2 id="calculator-title" class="section__title">' + L.esc(k.title || 'Сколько это будет стоить') + '</h2>' +
          (k.lead ? '<p class="section__lead">' + L.esc(k.lead) + '</p>' : '') +
        '</div>' +
        '<div class="calc__layout">' +
          '<form class="calc__form" novalidate>' +
            stepHtml(1, 'pet', 'Кто у вас?', '', '<div class="calc__pets">' + PETS.map(function (p) { return petCard(p, items); }).join('') + '</div>', false) +
            stepHtml(2, 'main', 'Основная услуга', '', '<div class="calc__list" data-list="main">' + mainList(c, items, false) + '</div>', !state.pet) +
            stepHtml(3, 'addons', 'Дополнительно', 'можно выбрать несколько', '<div class="calc__list" data-list="addons">' + addonList(c, items, false) + '</div>', !state.pet) +
          '</form>' +
          summaryHtml(k, sc, brand) +
        '</div>' +
      '</div>';
    },
    init: function (el, c) {
      if (inst) this.destroy();
      var items = allItems(c);
      inst = { el: el, c: c, items: items, sc: scaleOf(items), offs: [], shown: 0, numRaf: 0, liveT: 0, hintT: 0, prevPicked: [], lastTotal: 0, meter: null };
      var form = el.querySelector('.calc__form');
      if (form) {
        form.addEventListener('change', onChange);
        form.addEventListener('submit', function (e) { e.preventDefault(); });
      }
      var book = el.querySelector('[data-calc="book"]'), reset = el.querySelector('[data-calc="reset"]');
      if (book) book.addEventListener('click', onBook);
      if (reset) reset.addEventListener('click', onReset);
      inst.meter = createMeter(el.querySelector('.calc__canvas'), el);
      inst.offs.push(L.on('newyear:change', function () { if (inst && inst.meter) inst.meter.themeChanged(); }));
      inst.offs.push(L.on('content:change', function () { if (inst && inst.meter) inst.meter.themeChanged(); }));
      inst.offs.push(L.on('motion:change', function () { if (inst && inst.meter) inst.meter.kick(); }));
      refresh(true);
    },
    destroy: function () {
      if (!inst) return;
      inst.offs.forEach(function (off) { try { off(); } catch (e) {} });
      if (inst.meter) inst.meter.destroy();
      if (inst.numRaf) cancelAnimationFrame(inst.numRaf);
      clearTimeout(inst.numT);
      clearTimeout(inst.liveT);
      clearTimeout(inst.hintT);
      inst = null;
    }
  });
})();
