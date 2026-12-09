/* =====================================================================
   ЛиЛу — новогодний режим (модуль `newyear`)
   Включается кнопкой-снежинкой в шапке (событие `newyear:toggle`).
   Снег на canvas с параллаксом и ветром, иней при включении, вихрь искр,
   перезвон колокольчиков (Web Audio), гирлянда на шапке, шапочки
   на [data-ny-hat], сугробы на [data-snowcap], сани с двумя хаски,
   отсчёт до Нового года по Красноярску, падающие подарки с акцией,
   искристый след курсора, «снежный шар» при встряхивании телефона.
   При !Lilu.motion.ok — только неподвижное праздничное оформление.
   ===================================================================== */
(function () {
  'use strict';
  var L = window.Lilu;
  if (!L) return;

  /* ---------------------------------------------------------------
     Хранилище выбора посетителя
     --------------------------------------------------------------- */
  var LS_KEY = 'lilu:ny', LS_AT = 'lilu:ny-at', LS_SOUND = 'lilu:ny-sound', SS_CARD = 'lilu:ny-card';
  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
  function ssGet(k) { try { return window.sessionStorage.getItem(k); } catch (e) { return null; } }
  function ssSet(k, v) { try { window.sessionStorage.setItem(k, v); } catch (e) {} }

  var TAU = Math.PI * 2;
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  function center(el) { var r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  function isHome() { var p = document.body && document.body.getAttribute('data-page'); return !p || p === 'home'; }

  /* ---------------------------------------------------------------
     Состояние
     --------------------------------------------------------------- */
  var state = {
    inited: false,
    active: false,
    cfg: cfgOf(null),
    cfgKey: '',
    ac: null,            /* AbortController слушателей текущего включения */
    timers: [],          /* setTimeout текущего включения */
    intervals: [],       /* setInterval текущего включения */
    leaving: [],         /* элементы, которые «уходят» после выключения */
    leaveTimer: 0,
    pendingToggle: null,
    gift: null,
    sleigh: null,
    shake: false
  };

  /* Последнее касание — для точки, откуда вылетают искры, и для проверки жеста */
  var lastPointer = { x: 0, y: 0, t: -1e9 }, lastGesture = -1e9;
  window.addEventListener('pointerdown', function (e) { lastPointer = { x: e.clientX, y: e.clientY, t: now() }; lastGesture = now(); }, { capture: true, passive: true });
  window.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') lastGesture = now(); }, true);
  function isGesture() {
    if (navigator.userActivation && typeof navigator.userActivation.isActive === 'boolean') return navigator.userActivation.isActive;
    return now() - lastGesture < 1500;
  }

  function cfgOf(c) {
    var n = (c && c.newYear) || {};
    var md = /^\d{2}-\d{2}$/;
    return {
      mode: (n.mode === 'off' || n.mode === 'auto' || n.mode === 'button') ? n.mode : 'button',
      autoFrom: md.test(n.autoFrom || '') ? n.autoFrom : '12-01',
      autoTo: md.test(n.autoTo || '') ? n.autoTo : '01-14',
      greeting: n.greeting || 'С наступающим Новым годом!',
      text: n.text || '',
      sound: n.sound !== false,
      countdown: n.countdown !== false,
      hats: n.hats !== false,
      gifts: n.gifts !== false
    };
  }
  function inRange(from, to) {
    var p = L.time.parts(), md = pad2(p.m) + '-' + pad2(p.d);
    return from <= to ? (md >= from && md <= to) : (md >= from || md <= to);
  }
  function urlForce() {
    var m = /[?&]newyear=(0|1)(?:&|#|$)/.exec(location.search);
    return m ? m[1] === '1' : null;
  }
  function storedChoice() {
    var v = lsGet(LS_KEY);
    if (v !== '1' && v !== '0') return null;
    var at = lsGet(LS_AT);
    if (at) { var age = Date.now() - Date.parse(at); if (isFinite(age) && age > 60 * 864e5) return null; } /* выбор старше 60 дней забываем */
    return v === '1';
  }
  function desired(cfg) {
    var f = urlForce();
    if (f !== null) return f;               /* ?newyear=1 — для админки, даже если режим выключен */
    if (cfg.mode === 'off') return false;
    var s = storedChoice();
    if (s !== null) return s;
    return cfg.mode === 'auto' ? inRange(cfg.autoFrom, cfg.autoTo) : false;
  }

  function later(fn, ms) { var id = setTimeout(function () { var i = state.timers.indexOf(id); if (i !== -1) state.timers.splice(i, 1); fn(); }, ms); state.timers.push(id); return id; }
  function cancelLater(id) { if (!id) return; clearTimeout(id); var i = state.timers.indexOf(id); if (i !== -1) state.timers.splice(i, 1); }
  function every(fn, ms) { var id = setInterval(fn, ms); state.intervals.push(id); return id; }
  function clearTimers() {
    state.timers.forEach(clearTimeout); state.timers = [];
    state.intervals.forEach(clearInterval); state.intervals = [];
  }
  function listen(target, type, fn, opts) {
    if (!state.ac) return;
    var o = Object.assign({ signal: state.ac.signal }, opts || {});
    target.addEventListener(type, fn, o);
  }

  /* Положение «хозяина» для абсолютных украшений */
  function ensurePositioned(el) {
    if (getComputedStyle(el).position === 'static') { el.style.position = 'relative'; el.setAttribute('data-ny-pos', ''); }
  }
  function restorePositioned(el) {
    if (!el || !el.hasAttribute('data-ny-pos')) return;
    if (el.querySelector(':scope > .ny-hat, :scope > .ny-cap, :scope > .ny-garland')) return;
    el.style.position = '';
    el.removeAttribute('data-ny-pos');
  }

  /* ---------------------------------------------------------------
     Спрайты (рисуются один раз)
     --------------------------------------------------------------- */
  var SPR = null;
  function mk(size, draw) { var c = document.createElement('canvas'); c.width = c.height = size; var g = c.getContext('2d'); draw(g, size); return c; }
  function mkSpark(color, glow) {
    return mk(48, function (g, s) {
      var r = s / 2;
      var gr = g.createRadialGradient(r, r, 0, r, r, r);
      gr.addColorStop(0, glow); gr.addColorStop(.35, glow.replace(/[\d.]+\)$/, '.35)')); gr.addColorStop(1, glow.replace(/[\d.]+\)$/, '0)'));
      g.fillStyle = gr; g.beginPath(); g.arc(r, r, r, 0, TAU); g.fill();
      g.translate(r, r); g.fillStyle = color;
      g.beginPath();
      for (var i = 0; i < 8; i++) {
        var a = i * Math.PI / 4, rr = i % 2 ? 3.4 : 15;
        g.lineTo(Math.cos(a - Math.PI / 2) * rr, Math.sin(a - Math.PI / 2) * rr);
      }
      g.closePath(); g.fill();
      g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(0, 0, 2.6, 0, TAU); g.fill();
    });
  }
  function sprites() {
    if (SPR) return SPR;
    SPR = {
      /* снежок: блик сверху-слева, голубоватая тень снизу — виден и на светлом, и на тёмном фоне */
      flake: mk(64, function (g, s) {
        var r = s / 2;
        var halo = g.createRadialGradient(r, r + 2, r * .55, r, r + 2, r);
        halo.addColorStop(0, 'rgba(150,178,218,.38)'); halo.addColorStop(1, 'rgba(150,178,218,0)');
        g.fillStyle = halo; g.beginPath(); g.arc(r, r + 2, r - 1, 0, TAU); g.fill();
        var gr = g.createRadialGradient(r * .78, r * .7, 0, r, r, r * .78);
        gr.addColorStop(0, 'rgba(255,255,255,1)');
        gr.addColorStop(.5, 'rgba(250,252,255,1)');
        gr.addColorStop(.82, 'rgba(214,227,245,1)');
        gr.addColorStop(1, 'rgba(184,204,234,.95)');
        g.fillStyle = gr; g.beginPath(); g.arc(r, r, r * .74, 0, TAU); g.fill();
      }),
      star: mk(64, function (g, s) {
        var r = s / 2;
        g.translate(r, r); g.lineCap = 'round'; g.lineJoin = 'round';
        [['rgba(112,146,192,.5)', 5.4], ['#FFFFFF', 2.6]].forEach(function (st) {
          g.strokeStyle = st[0]; g.lineWidth = st[1];
          for (var i = 0; i < 6; i++) {
            g.save(); g.rotate(i * Math.PI / 3); g.beginPath();
            g.moveTo(0, 0); g.lineTo(0, -27);
            g.moveTo(0, -11); g.lineTo(-7.5, -18.5); g.moveTo(0, -11); g.lineTo(7.5, -18.5);
            g.moveTo(0, -19); g.lineTo(-4.6, -24); g.moveTo(0, -19); g.lineTo(4.6, -24);
            g.stroke(); g.restore();
          }
        });
        g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(0, 0, 3.4, 0, TAU); g.fill();
      }),
      spark: {
        gold: mkSpark('#E9B949', 'rgba(242,193,78,.9)'),
        cran: mkSpark('#E0284F', 'rgba(224,40,79,.85)'),
        ice: mkSpark('#6FA8EA', 'rgba(111,168,234,.85)'),
        white: mkSpark('#FFFFFF', 'rgba(140,176,226,.9)')
      }
    };
    return SPR;
  }
  var SPARK_PALETTE = ['gold', 'gold', 'cran', 'ice', 'white'];
  var CONFETTI = ['#C2183F', '#E2B044', '#0E5A45', '#6FA8EA', '#D4127A', '#FFFFFF'];

  /* ---------------------------------------------------------------
     Снег: canvas на весь экран + частицы (искры, конфетти, след)
     --------------------------------------------------------------- */
  var Snow = {
    c: null, g: null, W: 0, H: 0, dpr: 1,
    flakes: [], parts: [], hooks: new Set(),
    raf: 0, last: 0, running: false, animated: false,
    wind: 0, windT: 0, windNext: 0, gust: 0, sy: 0,
    ptr: { x: -1e4, y: -1e4, vx: 0, vy: 0, t: -1e9 },
    swirlUntil: 0, fade: 1, melting: false, onMelted: null,

    start: function (animated) {
      this.stopLoop();
      this.animated = animated;
      this.melting = false; this.fade = 1; this.onMelted = null;
      if (!this.c) {
        this.c = document.createElement('canvas');
        this.c.className = 'ny-snow';
        this.c.setAttribute('aria-hidden', 'true');
        document.body.appendChild(this.c);
        this.g = this.c.getContext('2d');
      }
      this.resize(true);
      var self = this;
      requestAnimationFrame(function () { if (self.c) self.c.classList.add('is-on'); });
      if (animated) this.run(); else this.drawStatic();
    },
    density: function () {
      var area = this.W * this.H, mobile = this.W < 700;
      var n = Math.round(area / (mobile ? 10500 : 8600));
      return this.animated ? clamp(n, 24, 190) : clamp(Math.round(n * .35), 10, 60);
    },
    resize: function (force) {
      if (!this.c) return;
      var W = window.innerWidth, H = window.innerHeight;
      if (!force && W === this.W && Math.abs(H - this.H) < 120) return;   /* адресная строка мобильного браузера */
      /* снег мягкий — чёткость 2× не нужна, а пикселей вдвое меньше */
      var lowEnd = (navigator.hardwareConcurrency || 8) <= 4 && W < 700;
      this.dpr = Math.min(window.devicePixelRatio || 1, lowEnd ? 1.25 : 1.5);
      this.W = W; this.H = H;
      this.c.width = Math.round(W * this.dpr); this.c.height = Math.round(H * this.dpr);
      var want = this.density();
      while (this.flakes.length < want) this.flakes.push(this.makeFlake(true));
      if (this.flakes.length > want) this.flakes.length = want;
      for (var i = 0; i < this.flakes.length; i++) { var f = this.flakes[i]; if (f.x > W + 20) f.x = rand(0, W); if (f.y > H + 20) f.y = rand(0, H); }
      if (!this.animated) this.drawStatic();
    },
    makeFlake: function (anywhere) {
      var r = Math.random(), d = r < .46 ? .35 : r < .82 ? .65 : 1;
      var star = d > .4 && Math.random() < (d === 1 ? .42 : .22);
      var s = d === .35 ? rand(2.8, 4.6) : d === .65 ? rand(4.8, 8) : rand(7.5, 12.5);
      if (star) s *= 1.6;
      return {
        x: rand(-10, this.W + 10), y: anywhere ? rand(-20, this.H) : rand(-60, -12),
        d: d, s: s, star: star,
        vy: (15 + 34 * d) * rand(.8, 1.25), amp: (6 + 16 * d) * rand(.6, 1.2),
        ph: rand(0, TAU), phs: rand(.5, 1.5), rot: rand(0, TAU), rs: star ? rand(-.9, .9) : 0,
        a: (.5 + .46 * d) * rand(.85, 1), ex: 0, ey: 0
      };
    },
    run: function () {
      if (this.running || !this.c) return;
      this.running = true;
      this.last = now();
      this.sy = window.scrollY || window.pageYOffset || 0;
      var self = this;
      var loop = function (t) {
        if (!self.running) return;
        self.raf = requestAnimationFrame(loop);
        var dt = Math.min(.05, Math.max(0, (t - self.last) / 1000));
        self.last = t;
        self.step(dt, t);
        self.draw(t);
      };
      this.raf = requestAnimationFrame(loop);
    },
    stopLoop: function () { this.running = false; if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; },
    step: function (dt, t) {
      var W = this.W, H = this.H, i, f;
      var sy = window.scrollY || window.pageYOffset || 0, dy = sy - this.sy;
      this.sy = sy;
      if (Math.abs(dy) > H * .8) dy = 0;          /* прыжок по якорю — без параллакса */
      var sv = dt > 0 ? dy / dt : 0;
      this.gust += (clamp(sv * .05, -70, 70) - this.gust) * Math.min(1, dt * 3);
      if (t > this.windNext) { this.windT = rand(-18, 18); this.windNext = t + rand(3000, 6500); }
      this.wind += (this.windT - this.wind) * Math.min(1, dt * .6);

      var p = this.ptr, pAct = t - p.t < 900, R = 120, R2 = R * R;
      var swirl = t < this.swirlUntil, cx = W / 2, cy = H / 2;
      var damp = Math.exp(-dt * 2.2);
      var fall = this.melting ? 2.6 : 1;
      for (i = 0; i < this.flakes.length; i++) {
        f = this.flakes[i];
        f.ph += f.phs * dt;
        var vx = this.wind * (.5 + f.d) + Math.sin(f.ph) * f.amp * .6 + this.gust * .35 * f.d;
        f.y -= dy * (.12 + .34 * f.d);
        if (pAct) {
          var ddx = f.x - p.x, ddy = f.y - p.y, q = ddx * ddx + ddy * ddy;
          if (q < R2) {
            var dist = Math.sqrt(q) || 1, k = 1 - dist / R;
            f.ex += ((ddx / dist) * 520 + p.vx * .9) * k * dt * f.d;
            f.ey += ((ddy / dist) * 520 + p.vy * .9) * k * dt * f.d;
          }
        }
        if (swirl) {
          var tx = -(f.y - cy), ty = f.x - cx, tl = Math.sqrt(tx * tx + ty * ty) || 1;
          f.ex += (tx / tl) * 420 * dt; f.ey += (ty / tl) * 420 * dt - 60 * dt;
        }
        f.ex *= damp; f.ey *= damp;
        f.x += (vx + f.ex) * dt;
        f.y += (f.vy * fall + f.ey) * dt;
        f.rot += f.rs * dt;
        if (f.y > H + 24) { if (this.melting) { f.a = 0; } else { f.y = rand(-50, -12); f.x = rand(-10, W + 10); f.ex = f.ey = 0; } }
        else if (f.y < -70 && !swirl) { f.y += H + 90; }
        if (f.x < -24) f.x = W + 20; else if (f.x > W + 24) f.x = -20;
      }
      if (this.melting) {
        this.fade -= dt / 1.1;
        if (this.fade <= 0) { this.fade = 0; var cb = this.onMelted; this.onMelted = null; this.destroy(); if (cb) cb(); return; }
      }
      /* частицы */
      for (i = this.parts.length - 1; i >= 0; i--) {
        var pt = this.parts[i];
        pt.life -= dt;
        if (pt.life <= 0) { this.parts.splice(i, 1); continue; }
        var dr = Math.exp(-dt * pt.drag);
        pt.vx *= dr; pt.vy = pt.vy * dr + pt.g * dt;
        pt.x += pt.vx * dt; pt.y += pt.vy * dt;
        pt.rot += pt.spin * dt;
        if (pt.kind === 'confetti') pt.flip += dt * pt.flipS;
      }
      var self = this;
      this.hooks.forEach(function (h) { try { h(dt, t); } catch (e) { self.hooks.delete(h); console.error('[ЛиЛу] новогодний эффект', e); } });
    },
    draw: function (t) {
      var g = this.g, dpr = this.dpr, S = sprites(), i, f;
      if (!g) return;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, this.c.width, this.c.height);
      var fade = Math.max(0, this.fade);
      for (i = 0; i < this.flakes.length; i++) {
        f = this.flakes[i];
        if (f.a <= 0) continue;
        g.globalAlpha = f.a * fade;
        var s = f.s;
        if (f.star) {
          var cs = Math.cos(f.rot) * dpr, sn = Math.sin(f.rot) * dpr;
          g.setTransform(cs, sn, -sn, cs, f.x * dpr, f.y * dpr);
          g.drawImage(S.star, -s / 2, -s / 2, s, s);
        } else {
          g.setTransform(dpr, 0, 0, dpr, 0, 0);
          g.drawImage(S.flake, f.x - s / 2, f.y - s / 2, s, s);
        }
      }
      for (i = 0; i < this.parts.length; i++) {
        var p = this.parts[i], a = clamp(p.life / p.max, 0, 1);
        if (p.kind === 'confetti') {
          g.globalAlpha = Math.min(1, a * 1.6) * fade;
          var c2 = Math.cos(p.rot) * dpr, s2 = Math.sin(p.rot) * dpr;
          g.setTransform(c2, s2, -s2, c2, p.x * dpr, p.y * dpr);
          g.fillStyle = p.color;
          var hh = p.h * Math.abs(Math.cos(p.flip));
          g.fillRect(-p.w / 2, -hh / 2, p.w, Math.max(.6, hh));
        } else {
          var tw = p.tw ? (.55 + .45 * Math.sin(t * .022 + p.seed)) : 1;
          g.globalAlpha = Math.pow(a, .7) * tw * fade;
          var sz = p.s * (.55 + .45 * a);
          g.setTransform(dpr, 0, 0, dpr, 0, 0);
          g.drawImage(S.spark[p.spr], p.x - sz / 2, p.y - sz / 2, sz, sz);
        }
      }
      g.globalAlpha = 1;
      g.setTransform(1, 0, 0, 1, 0, 0);
    },
    drawStatic: function () {
      if (!this.g) return;
      this.draw(0);
    },
    add: function (p) {
      if (!this.running) return;
      if (this.parts.length > 650) this.parts.shift();
      this.parts.push(p);
    },
    sparkle: function (x, y, o) {
      if (!this.running) return;
      o = o || {};
      var life = o.life || rand(.6, 1);
      this.add({
        kind: 'spark', x: x, y: y,
        vx: o.vx != null ? o.vx : rand(-30, 30), vy: o.vy != null ? o.vy : rand(-30, 30),
        g: o.g != null ? o.g : 40, drag: o.drag != null ? o.drag : 1.4,
        life: life, max: life, s: o.s || rand(7, 13),
        spr: o.spr || pick(SPARK_PALETTE), tw: o.tw !== false, seed: rand(0, 100), rot: 0, spin: 0
      });
    },
    vortex: function (x, y, n) {
      for (var i = 0; i < (n || 90); i++) {
        var a = rand(0, TAU), sp = rand(150, 520), dir = Math.random() < .5 ? 1 : -1;
        var vx = Math.cos(a) * sp * .55 - Math.sin(a) * sp * .8 * dir, vy = Math.sin(a) * sp * .55 + Math.cos(a) * sp * .8 * dir;
        this.sparkle(x, y, { vx: vx, vy: vy, g: 70, drag: 2.1, life: rand(.9, 1.7), s: rand(8, 16) });
      }
    },
    confetti: function (x, y, n) {
      for (var i = 0; i < (n || 70); i++) {
        var a = rand(-Math.PI * .95, -Math.PI * .05), sp = rand(220, 560);
        this.add({ kind: 'confetti', x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 520, drag: 1.6,
          life: rand(1.4, 2.4), max: 2.4, w: rand(5, 9), h: rand(8, 13), color: pick(CONFETTI),
          rot: rand(0, TAU), spin: rand(-8, 8), flip: rand(0, TAU), flipS: rand(6, 14) });
      }
      for (var j = 0; j < 30; j++) this.sparkle(x, y, { vx: rand(-260, 260), vy: rand(-320, 40), g: 160, drag: 1.8, life: rand(.7, 1.3), s: rand(8, 14) });
    },
    swirl: function () {
      var t = now(), cx = this.W / 2, cy = this.H / 2;
      this.swirlUntil = t + 2600;
      for (var i = 0; i < this.flakes.length; i++) {
        var f = this.flakes[i], tx = -(f.y - cy), ty = f.x - cx, tl = Math.sqrt(tx * tx + ty * ty) || 1;
        f.ex += (tx / tl) * rand(120, 280); f.ey += (ty / tl) * rand(120, 280) - rand(120, 320) * f.d;
      }
    },
    melt: function (animated, cb) {
      if (!this.c) { if (cb) cb(); return; }
      this.hooks.clear();
      if (!animated || !this.running) { this.destroy(); if (cb) cb(); return; }
      this.melting = true; this.onMelted = cb;
    },
    destroy: function () {
      this.stopLoop();
      this.hooks.clear();
      this.flakes = []; this.parts = [];
      this.melting = false; this.fade = 1; this.onMelted = null;
      if (this.c) { this.c.remove(); this.c = null; this.g = null; }
      this.W = this.H = 0;
    }
  };

  /* ---------------------------------------------------------------
     Звук: колокольчики (Web Audio), «Jingle Bells» — общественное достояние
     --------------------------------------------------------------- */
  var AC = null, NOISE = null;
  function audio() {
    if (AC) return AC;
    var C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    try { AC = new C(); } catch (e) { AC = null; }
    return AC;
  }
  function soundAllowed() { return state.cfg.sound && lsGet(LS_SOUND) !== '0' && L.motion.ok; }
  function bell(ac, out, f, t, len, vol) {
    [[1, 1], [2.01, .3], [2.76, .2], [5.4, .08], [8.93, .035]].forEach(function (p) {
      var o = ac.createOscillator(), g = ac.createGain(), dec = len * (p[0] > 2 ? .45 : 1);
      o.type = 'sine'; o.frequency.value = f * p[0];
      g.gain.setValueAtTime(.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(.0002, vol * p[1]), t + .006);
      g.gain.exponentialRampToValueAtTime(.0001, t + dec);
      o.connect(g); g.connect(out);
      o.start(t); o.stop(t + dec + .05);
    });
  }
  function jingleBurst(ac, out, t, n) {
    if (!NOISE) {
      NOISE = ac.createBuffer(1, Math.floor(ac.sampleRate * .2), ac.sampleRate);
      var d = NOISE.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    for (var k = 0; k < n; k++) {
      var src = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain(), st = t + k * .038 + Math.random() * .012;
      src.buffer = NOISE; bp.type = 'bandpass'; bp.frequency.value = rand(6800, 9800); bp.Q.value = 7;
      g.gain.setValueAtTime(.0001, st); g.gain.exponentialRampToValueAtTime(.07, st + .003); g.gain.exponentialRampToValueAtTime(.0001, st + .11);
      src.connect(bp); bp.connect(g); g.connect(out);
      src.start(st); src.stop(st + .13);
    }
  }
  function graph(ac, level) {
    var out = ac.createGain(), dl = ac.createDelay(1), fb = ac.createGain(), wet = ac.createGain();
    out.gain.value = level; dl.delayTime.value = .21; fb.gain.value = .26; wet.gain.value = .32;
    out.connect(ac.destination); out.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(ac.destination);
    return { out: out, done: function (sec) { setTimeout(function () { try { out.disconnect(); dl.disconnect(); fb.disconnect(); wet.disconnect(); } catch (e) {} }, sec * 1000); } };
  }
  function playJingle() {
    var ac = audio(); if (!ac) return;
    try {
      if (ac.state === 'suspended') ac.resume();
      var G = graph(ac, .16), q = .17, t = ac.currentTime + .05, start = t;
      var E5 = 659.25, G5 = 783.99, C5 = 523.25, D5 = 587.33;
      [[E5, 1], [E5, 1], [E5, 2], [E5, 1], [E5, 1], [E5, 2], [E5, 1], [G5, 1], [C5, 1.5], [D5, .5], [E5, 3]].forEach(function (n) {
        bell(ac, G.out, n[0], t, Math.max(.45, n[1] * q * 2.2), .5);
        jingleBurst(ac, G.out, t, n[1] >= 2 ? 4 : 2);
        t += n[1] * q;
      });
      G.done(t - start + 2.6);
    } catch (e) {}
  }
  function playChime() {
    var ac = audio(); if (!ac) return;
    try {
      if (ac.state === 'suspended') ac.resume();
      var G = graph(ac, .14), t = ac.currentTime + .03;
      [1046.5, 1318.5, 1568, 2093].forEach(function (f, i) { bell(ac, G.out, f, t + i * .075, .9, .45); });
      jingleBurst(ac, G.out, t, 5);
      G.done(2.4);
    } catch (e) {}
  }

  /* ---------------------------------------------------------------
     Иней от краёв экрана
     --------------------------------------------------------------- */
  function frostBurst() {
    var W = window.innerWidth, H = window.innerHeight;
    var haze = L.h('div', { class: 'ny-frost', 'aria-hidden': 'true' });
    var cv = document.createElement('canvas');
    cv.className = 'ny-frost-crystals'; cv.setAttribute('aria-hidden', 'true');
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    document.body.appendChild(haze); document.body.appendChild(cv);
    var g = cv.getContext('2d');
    g.scale(dpr, dpr); g.lineCap = 'round';
    var segs = crystals(W, H);
    requestAnimationFrame(function () { haze.classList.add('is-in'); });
    var t0 = now(), dur = 1050, i = 0;
    function frame(t) {
      if (!cv.isConnected) return;
      var p = Math.min(1, (t - t0) / dur);
      while (i < segs.length && segs[i].t <= p) {
        var s = segs[i++];
        g.strokeStyle = 'rgba(126,160,206,.3)'; g.lineWidth = s.w + 1.4;
        g.beginPath(); g.moveTo(s.x1, s.y1); g.lineTo(s.x2, s.y2); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = s.w;
        g.beginPath(); g.moveTo(s.x1, s.y1); g.lineTo(s.x2, s.y2); g.stroke();
      }
      if (p < 1) requestAnimationFrame(frame);
      else {
        setTimeout(function () { haze.classList.add('is-out'); cv.classList.add('is-out'); }, 380);
        setTimeout(function () { haze.remove(); cv.remove(); }, 1500);
      }
    }
    requestAnimationFrame(frame);
  }
  function crystals(W, H) {
    var segs = [], per = 2 * (W + H), n = Math.round(clamp(per / 38, 30, 120)), reach = clamp(Math.min(W, H) * .32, 120, 300);
    function grow(x, y, ang, len, depth, dist) {
      var steps = Math.max(2, Math.round(len / 9)), px = x, py = y, st = len / steps;
      for (var s = 1; s <= steps; s++) {
        var a = ang + rand(-.14, .14), nx = px + Math.cos(a) * st, ny = py + Math.sin(a) * st;
        dist += st;
        segs.push({ x1: px, y1: py, x2: nx, y2: ny, t: clamp(dist / reach, 0, 1) * rand(.92, 1.04), w: Math.max(.6, 1.5 - depth * .45) });
        if (depth < 2 && s > 1 && Math.random() < .42) {
          var side = Math.random() < .5 ? -1 : 1;
          grow(nx, ny, ang + side * Math.PI / 3, len * (1 - s / steps) * .55 + 6, depth + 1, dist);
        }
        px = nx; py = ny;
      }
    }
    for (var i = 0; i < n; i++) {
      var p = rand(0, per), x, y, ang;
      if (p < W) { x = p; y = 0; ang = Math.PI / 2; }
      else if (p < W + H) { x = W; y = p - W; ang = Math.PI; }
      else if (p < 2 * W + H) { x = 2 * W + H - p; y = H; ang = -Math.PI / 2; }
      else { x = 0; y = per - p; ang = 0; }
      var nearCorner = Math.min(x, W - x) < W * .14 && Math.min(y, H - y) < H * .2;
      var len = rand(40, 120) * (nearCorner ? 1.7 : 1) * clamp(Math.min(W, H) / 800, .6, 1.3);
      grow(x, y, ang + rand(-.55, .55), len, 0, 0);
    }
    segs.sort(function (a, b) { return a.t - b.t; });
    return segs;
  }

  /* ---------------------------------------------------------------
     Гирлянда по нижнему краю шапки
     --------------------------------------------------------------- */
  var BULBS = [['#E0284F', 'rgba(224,40,79,.5)'], ['#F2C14E', 'rgba(242,193,78,.55)'], ['#2FB27D', 'rgba(47,178,125,.5)'], ['#5FA8FF', 'rgba(95,168,255,.5)'], ['#FF4FA6', 'rgba(255,79,166,.5)']];
  function addGarland() {
    var header = document.querySelector('.site-header');
    if (!header || header.querySelector(':scope > .ny-garland')) return;
    ensurePositioned(header);
    var gar = L.h('div', { class: 'ny-garland', 'aria-hidden': 'true' });
    var ov = getComputedStyle(header);
    if (ov.overflowY === 'hidden' || ov.overflowY === 'clip' || ov.overflow === 'hidden') gar.classList.add('is-inside');
    header.appendChild(gar);
    layoutGarland(gar);
    gar.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.ny-bulb');
      if (!b || b.classList.contains('is-off')) return;
      var halo = gar.querySelector('.ny-halo[data-i="' + b.getAttribute('data-i') + '"]');
      b.classList.add('is-off'); if (halo) halo.classList.add('is-off');
      setTimeout(function () {
        b.classList.remove('is-off'); b.classList.add('is-relit'); if (halo) halo.classList.remove('is-off');
        if (Snow.running) { var c = center(b); for (var i = 0; i < 12; i++) Snow.sparkle(c.x, c.y + 4, { vx: rand(-120, 120), vy: rand(-140, 40), g: 220, drag: 2, life: rand(.4, .8), s: rand(6, 11), spr: pick(['gold', 'white']) }); }
        setTimeout(function () { b.classList.remove('is-relit'); }, 700);
      }, 850);
    });
  }
  function layoutGarland(gar) {
    var w = gar.clientWidth || (gar.parentNode && gar.parentNode.clientWidth) || window.innerWidth;
    if (!w) return;
    var span = w < 700 ? 66 : 96, n = Math.max(3, Math.round(w / span)), seg = w / n, sag = w < 700 ? 9 : 12, y0 = 2;
    var d = 'M0 ' + y0, bulbs = '', glow = ['', '', '', '', ''], k = 0;
    for (var i = 0; i < n; i++) {
      var x0 = i * seg, xc = x0 + seg / 2, x1 = x0 + seg;
      d += ' Q' + xc.toFixed(1) + ' ' + (y0 + sag * 2) + ' ' + x1.toFixed(1) + ' ' + y0;
      [.3, .7].forEach(function (tt) {
        var u = 1 - tt, col = BULBS[k % BULBS.length], grp = k % BULBS.length;
        var bx = u * u * x0 + 2 * u * tt * xc + tt * tt * x1, by = u * u * y0 + 2 * u * tt * (y0 + sag * 2) + tt * tt * y0;
        var dx = 2 * u * (xc - x0) + 2 * tt * (x1 - xc), dyy = 2 * u * (sag * 2) + 2 * tt * (-sag * 2);
        var rot = Math.atan2(dyy, dx) * 180 / Math.PI;
        bulbs += '<span class="ny-bulb" data-i="' + k + '" style="left:' + bx.toFixed(1) + 'px;top:' + (by + 1).toFixed(1) + 'px;--b:' + col[0] + ';--i:' + k + ';--r:' + rot.toFixed(1) + 'deg"></span>';
        glow[grp] += '<i class="ny-halo" data-i="' + k + '" style="left:' + bx.toFixed(1) + 'px;top:' + (by + 10).toFixed(1) + 'px;--g:' + col[1] + '"></i>';
        k++;
      });
    }
    /* свечение собрано в 5 цветовых групп: «бегущий огонь», как у настоящей гирлянды, и всего 5 анимируемых слоёв */
    gar.innerHTML = '<svg class="ny-garland__wire" width="' + Math.round(w) + '" height="34" viewBox="0 0 ' + Math.round(w) + ' 34" preserveAspectRatio="none" focusable="false"><path d="' + d + '"/></svg>' +
      glow.map(function (h, g) { return '<span class="ny-garland__glow" style="--k:' + g + '">' + h + '</span>'; }).join('') + bulbs;
  }

  /* ---------------------------------------------------------------
     Шапочки Деда Мороза на [data-ny-hat]
     --------------------------------------------------------------- */
  var HAT_SVG = '<svg viewBox="0 0 64 58" xmlns="http://www.w3.org/2000/svg" focusable="false">' +
    '<path d="M7 45C9 28 19 13 35 9c9-2 17 2 20 10 1.5 4 1.2 8-.2 11-1.4-4.6-4.6-7.6-8.8-7.3-6.4.5-9.6 8.1-10 22.3Z" fill="#C2183F"/>' +
    '<path d="M35 9c9-2 17 2 20 10 1.5 4 1.2 8-.2 11-1.4-4.6-4.6-7.6-8.8-7.3-3.1.2-5.5 2.2-7.1 6C40 21 38.5 13.6 35 9Z" fill="#8E0F2D" opacity=".55"/>' +
    '<path d="M14 25c4-8 10-13 17-15" stroke="#fff" stroke-opacity=".35" stroke-width="2.4" fill="none" stroke-linecap="round"/>' +
    '<circle cx="55.5" cy="32" r="6.4" fill="#fff"/><circle cx="55.5" cy="32" r="6.4" fill="none" stroke="#B9CBE3" stroke-width="1.2"/>' +
    '<rect x="2" y="41" width="44" height="13" rx="6.5" fill="#fff"/>' +
    '<rect x="2" y="41" width="44" height="13" rx="6.5" fill="none" stroke="#B9CBE3" stroke-width="1.2"/>' +
    '<path d="M7 47.5h4m6 1.5h4m6-1.5h4m6 1h4" stroke="#C9D7EA" stroke-width="1.6" stroke-linecap="round"/></svg>';
  function addHats() {
    if (!state.cfg.hats) return;
    L.$$('[data-ny-hat]').forEach(function (el) {
      if (el instanceof SVGElement || el.querySelector(':scope > .ny-hat')) return;
      ensurePositioned(el);
      var r = el.getBoundingClientRect();
      var size = clamp((r.height || 28) * 1.05, 18, 64);
      var hat = L.h('span', { class: 'ny-hat', 'aria-hidden': 'true', html: HAT_SVG });
      hat.style.setProperty('--ny-hat', size.toFixed(1) + 'px');
      /* логотип в закреплённой шапке у самого края экрана — шапочка не должна уходить за верхний край */
      var top = -.44 * size;
      if (r.top >= 0 && r.top < 140 && r.top + top < 3) {
        /* поля шапки ложатся на верх заглавной буквы (≈24% высоты строки), а не закрывают её */
        var capTop = r.height * .24;
        size = clamp(Math.min(size * .76, (capTop + 3 + r.top - 2) / .9), 18, 40);
        hat.style.setProperty('--ny-hat', size.toFixed(1) + 'px');
        top = capTop + 3 - .9 * size;
        hat.style.top = top.toFixed(1) + 'px';
      }
      el.appendChild(hat);
    });
  }

  /* ---------------------------------------------------------------
     Сугробы на [data-snowcap]
     --------------------------------------------------------------- */
  function capPath(w) {
    var n = clamp(Math.round(w / 24), 3, 16), step = 100 / n, d = 'M0 13 C0 9 2 7 ' + (step * .5).toFixed(1) + ' ' + rand(4, 7).toFixed(1);
    for (var i = 1; i <= n; i++) {
      var x = Math.min(100, i * step), top = rand(1.5, 6.5);
      var cx = x - step * .5;
      d += ' S' + cx.toFixed(1) + ' ' + top.toFixed(1) + ' ' + x.toFixed(1) + ' ' + (i === n ? 9 : rand(4, 7.5)).toFixed(1);
    }
    d += ' C100 11 100 13 98 13';
    /* пара капелек, свисающих за край */
    var drips = Math.max(1, Math.round(n / 4));
    var xs = [];
    for (var j = 0; j < drips; j++) xs.push(rand(10, 90));
    xs.sort(function (a, b) { return b - a; });
    xs.forEach(function (x) { d += ' L' + (x + 2.2).toFixed(1) + ' 13 Q' + x.toFixed(1) + ' 16.5 ' + (x - 2.2).toFixed(1) + ' 13'; });
    d += ' L2 13 Z';
    return '<svg viewBox="0 0 100 16" preserveAspectRatio="none" focusable="false"><path d="' + d + '" fill="#fff"/></svg>';
  }
  function addCaps() {
    L.$$('[data-snowcap]').forEach(function (el) {
      if (el instanceof SVGElement || el.querySelector(':scope > .ny-cap')) return;
      var w = el.offsetWidth;
      if (w < 36) return;
      ensurePositioned(el);
      var cap = L.h('span', { class: 'ny-cap', 'aria-hidden': 'true', html: capPath(w) });
      cap.style.setProperty('--ny-cap-delay', rand(0, 5).toFixed(2) + 's');
      el.appendChild(cap);
    });
  }

  function decorate() {
    if (!state.active) return;
    addGarland(); addHats(); addCaps();
  }

  /* Убрать все украшения (анимированно или сразу) */
  function undecorate(animated) {
    var hosts = [];
    L.$$('.ny-hat, .ny-cap, .ny-garland').forEach(function (el) {
      if (el.parentNode) hosts.push(el.parentNode);
      if (!animated) { el.remove(); return; }
      if (el.classList.contains('ny-cap')) {
        var tr = getComputedStyle(el).transform;
        el.style.animation = 'none';
        el.style.transform = tr === 'none' ? '' : tr;
        void el.offsetWidth;
      }
      el.classList.add(el.classList.contains('ny-cap') ? 'is-melting' : 'is-leaving');
      state.leaving.push(el);
    });
    if (!animated) hosts.forEach(restorePositioned);
    return hosts;
  }

  /* ---------------------------------------------------------------
     Карточка: поздравление и отсчёт до Нового года (время Красноярска)
     --------------------------------------------------------------- */
  var mqSmall = window.matchMedia ? window.matchMedia('(max-width: 700px)') : null;
  var Card = {
    el: null, srMin: -1, celebrated: false, miniTimer: 0,
    show: function (expanded) {
      if (this.el || !state.cfg.countdown || ssGet(SS_CARD) === 'closed') return;
      var cfg = state.cfg, self = this;
      var el = L.h('aside', { class: 'ny-card', 'aria-label': 'Новогоднее поздравление' });
      el.innerHTML =
        '<div class="ny-card__sky" aria-hidden="true">' + new Array(9).join('<i></i>') + '</div>' +
        '<div class="ny-card__body">' +
          '<p class="ny-card__greet"></p>' +
          '<div class="ny-card__count" aria-hidden="true"></div>' +
          '<p class="ny-card__sr visually-hidden"></p>' +
          (cfg.text ? '<p class="ny-card__text">' + L.esc(cfg.text) + '</p>' : '') +
          '<p class="ny-card__hint" hidden>' + L.icon('smartphone', { size: 'sm' }) + '<span>Встряхните телефон, и снег закружится</span></p>' +
          (cfg.sound ? '<button type="button" class="ny-card__sound" aria-pressed="false"><span class="ny-card__sound-ic"></span><span class="ny-card__sound-tx">Без звука</span></button>' : '') +
        '</div>' +
        '<button type="button" class="ny-card__close" aria-label="Скрыть поздравление">' + L.icon('x') + '</button>' +
        '<button type="button" class="ny-card__mini" aria-label="Показать новогоднее поздравление">' + L.icon('snowflake') + '<span class="ny-card__mini-tx"></span><span class="ny-card__mini-sub"> до Нового года</span></button>';
      document.body.appendChild(el);
      this.el = el;
      this.srMin = -1;
      this.syncSound();
      this.syncHint();
      el.querySelector('.ny-card__close').addEventListener('click', function () { ssSet(SS_CARD, 'closed'); self.hide(true); });
      el.querySelector('.ny-card__mini').addEventListener('click', function () { self.expand(); });
      var sb = el.querySelector('.ny-card__sound');
      if (sb) sb.addEventListener('click', function () {
        var mutedNow = lsGet(LS_SOUND) === '0';
        lsSet(LS_SOUND, mutedNow ? '1' : '0');
        self.syncSound();
        if (mutedNow && L.motion.ok) playChime();
      });
      el.addEventListener('mouseenter', function () { self.hover = true; cancelLater(self.miniTimer); self.miniTimer = 0; });
      el.addEventListener('mouseleave', function () { self.hover = false; if (!el.classList.contains('is-mini')) self.scheduleMini(3500); });
      this.tick();
      every(function () { self.tick(); }, 1000);
      /* после загрузки страницы — сразу значком, чтобы не закрывать первый экран; по кнопке — развёрнуто на несколько секунд */
      if (expanded) this.scheduleMini(); else el.classList.add('is-mini');
    },
    scheduleMini: function (ms) {
      var self = this, small = mqSmall && mqSmall.matches;
      cancelLater(this.miniTimer); this.miniTimer = 0;
      this.miniTimer = later(function () {
        self.miniTimer = 0;
        var ae = document.activeElement, kb = false;
        try { kb = !!(self.el && ae && self.el.contains(ae) && ae.matches(':focus-visible')); } catch (e) { kb = false; }
        if (!self.el || self.hover || kb) { if (self.el && !self.hover) self.scheduleMini(3000); return; }
        self.el.classList.add('is-mini');
      }, ms || (small ? 5000 : 9000));
    },
    expand: function () {
      var el = this.el;
      if (!el) return;
      var mini = el.querySelector('.ny-card__mini'), kb = false;
      try { kb = mini.matches(':focus-visible'); } catch (e) {}
      el.classList.remove('is-mini');
      el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
      /* фокус с клавиатуры не теряем: переводим его на крестик развёрнутой карточки */
      var close = el.querySelector('.ny-card__close');
      if (kb && close) { try { close.focus({ preventScroll: true }); } catch (e) {} }
      this.scheduleMini();
    },
    syncSound: function () {
      var sb = this.el && this.el.querySelector('.ny-card__sound');
      if (!sb) return;
      var muted = lsGet(LS_SOUND) === '0';
      sb.setAttribute('aria-pressed', muted ? 'true' : 'false');
      sb.querySelector('.ny-card__sound-ic').innerHTML = L.icon(muted ? 'volume-x' : 'volume-2', { size: 'sm' });
    },
    syncHint: function () {
      var h = this.el && this.el.querySelector('.ny-card__hint');
      if (h) h.hidden = !state.shake;
    },
    tick: function () {
      var el = this.el;
      if (!el) return;
      var p = L.time.parts(), cfg = state.cfg;
      var greet = el.querySelector('.ny-card__greet'), box = el.querySelector('.ny-card__count'), sr = el.querySelector('.ny-card__sr'), mini = el.querySelector('.ny-card__mini-tx');
      var sub = el.querySelector('.ny-card__mini-sub');
      if (p.m === 1) {
        if (greet.textContent !== 'С Новым годом!') { greet.textContent = 'С Новым годом!'; mini.textContent = 'С Новым годом!'; sub.hidden = true; sr.textContent = ''; }
        box.innerHTML = ''; el.classList.add('is-holiday');
        if (!this.celebrated && Snow.running && document.visibilityState === 'visible') { this.celebrated = true; fireworks(); }
        return;
      }
      el.classList.remove('is-holiday');
      if (greet.textContent !== cfg.greeting) greet.textContent = cfg.greeting;
      var target = Date.parse((p.y + 1) + '-01-01T00:00:00+07:00'), diff = Math.max(0, target - Date.now());
      var days = Math.floor(diff / 864e5), hrs = Math.floor(diff / 36e5) % 24, mins = Math.floor(diff / 6e4) % 60, secs = Math.floor(diff / 1e3) % 60;
      if (days > 92) { box.innerHTML = ''; mini.textContent = cfg.greeting; sub.hidden = true; return; }
      sub.hidden = false;
      var units = [[days, ['день', 'дня', 'дней']], [hrs, ['час', 'часа', 'часов']], [mins, ['минута', 'минуты', 'минут']], [secs, ['секунда', 'секунды', 'секунд']]];
      if (!box.firstChild) {
        box.innerHTML = '<span class="ny-card__label">До Нового года</span><span class="ny-card__units">' + units.map(function () { return '<span class="ny-unit"><b></b><small></small></span>'; }).join('') + '</span>';
      }
      var cells = box.querySelectorAll('.ny-unit');
      units.forEach(function (u, i) {
        var b = cells[i].firstChild, s = cells[i].lastChild, v = i ? pad2(u[0]) : String(u[0]);
        if (b.textContent !== v) b.textContent = v;
        var lbl = L.fmt.plural(u[0], u[1]);
        if (s.textContent !== lbl) s.textContent = lbl;
      });
      var mt = days > 0 ? days + ' ' + L.fmt.plural(days, ['день', 'дня', 'дней']) : pad2(hrs) + ':' + pad2(mins) + ':' + pad2(secs);
      if (!days) sub.hidden = true;
      if (mini.textContent !== mt) mini.textContent = mt;
      var minuteKey = days * 1440 + hrs * 60 + mins;
      if (this.srMin === -1 || (minuteKey !== this.srMin && minuteKey % 10 === 0)) {
        this.srMin = minuteKey;
        sr.textContent = 'До Нового года ' + days + ' ' + L.fmt.plural(days, ['день', 'дня', 'дней']) + ' и ' + hrs + ' ' + L.fmt.plural(hrs, ['час', 'часа', 'часов']) + '.';
      }
    },
    hide: function (animated) {
      var el = this.el;
      if (!el) return;
      this.el = null; this.hover = false;
      cancelLater(this.miniTimer); this.miniTimer = 0;
      if (!animated) { el.remove(); return; }
      el.classList.add('is-leaving');
      state.leaving.push(el);
      setTimeout(function () { el.remove(); }, 450);
    }
  };

  function fireworks() {
    var W = Snow.W, H = Snow.H;
    for (var b = 0; b < 6; b++) {
      (function (b) {
        later(function () {
          if (!Snow.running) return;
          var x = rand(W * .15, W * .85), y = rand(H * .12, H * .45), col = pick(['gold', 'cran', 'ice', 'white']);
          for (var i = 0; i < 46; i++) { var a = TAU * i / 46, sp = rand(140, 260); Snow.sparkle(x, y, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 120, drag: 1.5, life: rand(1, 1.6), s: rand(8, 13), spr: col }); }
        }, b * 650);
      })(b);
    }
  }

  /* ---------------------------------------------------------------
     Сани с двумя хаски (оригинальный рисунок)
     --------------------------------------------------------------- */
  function husky(x, y, scarf) {
    return '<g transform="translate(' + x + ' ' + y + ')"><g class="ny-husky">' +
      '<g class="ny-husky__legs ny-husky__legs--b"><path d="M14 17 L11 29 M19 17 L18 29" stroke="#2E3A52" stroke-width="3.6" stroke-linecap="round"/></g>' +
      '<g class="ny-husky__legs ny-husky__legs--f"><path d="M39 17 L42 29 M44 16 L48 28" stroke="#2E3A52" stroke-width="3.6" stroke-linecap="round"/></g>' +
      '<path d="M7 9C1 6 1-1 6-3c3-1 5 1 4 4-1 2-3 2-3 5" fill="none" stroke="#3B4A63" stroke-width="4.2" stroke-linecap="round"/>' +
      '<ellipse cx="27" cy="12" rx="20" ry="8.6" fill="#3B4A63"/>' +
      '<path d="M16 15c6 4 16 5 25 1" fill="none" stroke="#EEF3FA" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M40 7c3-5 7-8 12-7 4 1 7 4 9 7l4 1c1 1 1 3-1 3l-6 1c-3 3-8 4-13 3Z" fill="#3B4A63"/>' +
      '<path d="M53 6c2 0 5 2 6 4l-7 1c-2 0-3-2-2-3Z" fill="#EEF3FA"/>' +
      '<path d="M45 1 47-7 51 0Z M50 0 54-7 56 1Z" fill="#3B4A63"/>' +
      '<circle cx="54.5" cy="4" r="1.2" fill="#fff"/><circle cx="64.2" cy="8.4" r="1.5" fill="#1C1236"/>' +
      (scarf ? '<path d="M41 10c3 3 7 4 11 3l1 3c-4 2-9 1-13-2Z" fill="#C2183F"/><path d="M44 14 41 21l3 1 3-6" fill="#C2183F"/>' : '') +
      '</g></g>';
  }
  var SLEIGH_SVG = '<svg viewBox="0 0 270 92" xmlns="http://www.w3.org/2000/svg" focusable="false">' +
    '<path d="M92 50C125 47 150 46 186 46M92 55C112 56 124 57 134 55" fill="none" stroke="#E2B044" stroke-width="1.8" stroke-linecap="round"/>' +
    husky(118, 42, false) + husky(184, 30, true) +
    '<g class="ny-sled">' +
      '<path d="M8 66H86c9 0 13-6 13-12" fill="none" stroke="#E2B044" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M18 66v-6M70 66v-6" stroke="#E2B044" stroke-width="3" stroke-linecap="round"/>' +
      '<path d="M14 61 22 40h52c9 0 13 7 11 13l-4 8Z" fill="#C2183F"/>' +
      '<path d="M22 40h52c4 0 7 2 9 5H20Z" fill="#8E0F2D" opacity=".55"/>' +
      '<path d="M30 54h40" stroke="#E2B044" stroke-width="2" stroke-linecap="round"/>' +
      '<path d="M30 41C24 27 36 13 49 15c12 2 17 15 11 26Z" fill="#B57A3C"/>' +
      '<path d="M36 22c4-4 12-5 18 0" stroke="#8C5A2B" stroke-width="2" fill="none" stroke-linecap="round"/>' +
      '<path d="M41 16c-4-6-10-4-9 0 1 3 6 2 9 0Zm2 0c4-6 10-4 9 0-1 3-6 2-9 0Z" fill="#E2B044"/>' +
      '<rect x="60" y="30" width="13" height="11" rx="1.5" fill="#0E5A45"/><path d="M66.5 30v11M60 35.5h13" stroke="#E2B044" stroke-width="1.6"/>' +
      '<rect x="18" y="31" width="11" height="10" rx="1.5" fill="#5FA8FF"/><path d="M23.5 31v10" stroke="#fff" stroke-width="1.6"/>' +
    '</g></svg>';

  function flySleigh() {
    if (!state.active || !Snow.running || document.hidden || !L.motion.ok) return;
    if (state.sleigh) return;
    var W = Snow.W || window.innerWidth, H = Snow.H || window.innerHeight, mobile = W < 700;
    var sw = mobile ? 150 : 240, sh = sw * 92 / 270, ltr = state.sleighDir = !state.sleighDir;
    var el = L.h('div', { class: 'ny-sleigh' + (ltr ? '' : ' is-rtl'), 'aria-hidden': 'true', html: SLEIGH_SVG });
    el.style.width = sw + 'px';
    document.body.appendChild(el);
    var P0 = { x: -sw * .7, y: H * rand(.3, .44) }, P1 = { x: W * .5, y: H * rand(-.04, .1) }, P2 = { x: W + sw * .7, y: H * rand(.1, .26) };
    if (!ltr) { P0.x = W + sw * .7; P2.x = -sw * .7; }
    var dur = mobile ? 5.2 : 6.8, t = 0, acc = 0;
    var hook = function (dt) {
      t += dt / dur;
      if (t >= 1 || !el.isConnected) { Snow.hooks.delete(hook); el.remove(); state.sleigh = null; return; }
      var u = 1 - t;
      var x = u * u * P0.x + 2 * u * t * P1.x + t * t * P2.x, y = u * u * P0.y + 2 * u * t * P1.y + t * t * P2.y;
      var tx = 2 * u * (P1.x - P0.x) + 2 * t * (P2.x - P1.x), ty = 2 * u * (P1.y - P0.y) + 2 * t * (P2.y - P1.y);
      var a = ltr ? Math.atan2(ty, tx) : Math.atan2(-ty, -tx);
      a = clamp(a, -.3, .3);
      el.style.transform = 'translate3d(' + (x - sw / 2).toFixed(1) + 'px,' + (y - sh / 2).toFixed(1) + 'px,0) rotate(' + a.toFixed(3) + 'rad)';
      acc += dt;
      var tl = Math.sqrt(tx * tx + ty * ty) || 1, ux = tx / tl, uy = ty / tl;
      while (acc > .028) {
        acc -= .028;
        var rx = x - ux * sw * .44, ry = y - uy * sw * .44 + sh * .2;
        Snow.sparkle(rx + rand(-6, 6), ry + rand(-5, 5), { vx: -ux * rand(10, 40) + rand(-12, 12), vy: rand(8, 40), g: 30, drag: .9, life: rand(.9, 1.5), s: rand(7, 13), spr: pick(['gold', 'gold', 'white', 'ice']) });
      }
    };
    state.sleigh = el;
    Snow.hooks.add(hook);
  }
  function scheduleSleigh(first) {
    later(function () { flySleigh(); scheduleSleigh(false); }, first ? first : rand(42000, 50000));
  }

  /* ---------------------------------------------------------------
     Подарки с неба
     --------------------------------------------------------------- */
  var GIFT_SVG = '<svg viewBox="0 0 80 112" xmlns="http://www.w3.org/2000/svg" focusable="false">' +
    '<g class="ny-gift__chute">' +
      '<path d="M6 30C6 12 22 2 40 2s34 10 34 28c-5-4-10-4-14 0-4-4-11-4-15 0-4-4-11-4-15 0-4-4-10-4-14 0Z" fill="#FFFFFF"/>' +
      '<path d="M26 30C25 15 31 4 40 2c9 2 15 13 14 28-4-4-10-4-14 0-4-4-10-4-14 0Z" fill="#C2183F"/>' +
      '<path d="M6 30C6 12 22 2 40 2s34 10 34 28" fill="none" stroke="#B9CBE3" stroke-width="1.2"/>' +
      '<path d="M7 31 24 58M73 31 56 58M33 30l5 28M47 30l-5 28" stroke="#8C9AB4" stroke-width="1" fill="none"/>' +
    '</g>' +
    '<rect x="20" y="66" width="40" height="40" rx="4" fill="#C2183F"/>' +
    '<path d="M20 70h40" stroke="#8E0F2D" stroke-opacity=".4" stroke-width="3"/>' +
    '<rect x="36" y="66" width="8" height="40" fill="#E2B044"/>' +
    '<g class="ny-gift__lid">' +
      '<rect x="17" y="57" width="46" height="11" rx="3" fill="#D82148"/>' +
      '<rect x="36" y="57" width="8" height="11" fill="#F0C65A"/>' +
      '<path d="M40 57c-6-9-16-8-15-2 1 4 9 4 15 2Zm0 0c6-9 16-8 15-2-1 4-9 4-15 2Z" fill="#F0C65A"/>' +
      '<circle cx="40" cy="57" r="3" fill="#E2B044"/>' +
    '</g></svg>';

  function firstNyPromo() {
    var items = L.get(L.content, 'promos.items') || [], today = L.time.parts().iso;
    for (var i = 0; i < items.length; i++) {
      var p = items[i];
      if (p && p.enabled !== false && p.newYearOnly && (!p.until || p.until >= today)) return p;
    }
    return null;
  }
  function openGiftModal() {
    var promo = firstNyPromo(), cfg = state.cfg, home = isHome();
    var title = promo ? promo.title : cfg.greeting;
    var wrap = L.h('div', { class: 'ny-giftbox' });
    var html = '<div class="ny-giftbox__art" aria-hidden="true">' + L.icon('gift', { size: 'lg' }) + '</div>';
    if (promo && promo.badge) html += '<p class="ny-giftbox__badge"><span class="badge">' + L.esc(promo.badge) + '</span></p>';
    html += '<p class="ny-giftbox__text">' + L.esc(promo ? (promo.text || '') : (cfg.text || 'Спасибо, что вы с нами. Ждём вас и вашего питомца в «ЛиЛу».')) + '</p>';
    if (promo && promo.until) html += '<p class="ny-giftbox__until">Действует до ' + L.esc(L.fmt.date(promo.until, { year: undefined })) + '</p>';
    var note = 'Новогодний подарок' + (promo ? ': ' + promo.title : '');
    html += home
      ? '<a class="btn btn--primary btn--block ny-giftbox__cta" href="#zapis" data-action="book" data-note="' + L.esc(note) + '" data-source="newyear-gift">Записаться</a>'
      : '<a class="btn btn--primary btn--block ny-giftbox__cta" href="index.html#zapis">Записаться</a>';
    wrap.innerHTML = html;
    var m = L.ui.modal.open({ title: title, content: wrap, className: 'ny-gift-modal' });
    var cta = wrap.querySelector('.ny-giftbox__cta');
    if (cta && home) cta.addEventListener('click', function () { m.close(); });
  }
  function dropGift() {
    if (!state.active || !Snow.running || document.hidden || !L.motion.ok || !state.cfg.gifts) return;
    if (state.gift || document.querySelector('.l-modal')) return;
    var W = Snow.W || window.innerWidth, H = Snow.H || window.innerHeight, mobile = W < 700;
    var gw = mobile ? 58 : 72, gh = gw * 112 / 80;
    var b = L.h('button', { type: 'button', class: 'ny-gift', 'aria-label': 'Открыть подарок', html: GIFT_SVG });
    b.style.width = gw + 'px';
    document.body.appendChild(b);
    state.gift = b;
    var x0 = rand(W * .12, W * .88 - gw), y = -gh - 10, vy = rand(55, 72), ph = rand(0, TAU), opened = false;
    var hook = function (dt) {
      if (!b.isConnected) { Snow.hooks.delete(hook); if (state.gift === b) state.gift = null; return; }
      ph += dt * 1.35; y += vy * dt;
      var sx = x0 + Math.sin(ph) * 26, rot = Math.sin(ph + .7) * 7;
      b.style.transform = 'translate3d(' + sx.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) rotate(' + rot.toFixed(2) + 'deg)';
      if (y > H + 10) { Snow.hooks.delete(hook); b.remove(); if (state.gift === b) state.gift = null; }
    };
    Snow.hooks.add(hook);
    b.addEventListener('click', function () {
      if (opened) return;
      opened = true;
      Snow.hooks.delete(hook);
      b.classList.add('is-open');
      var c = center(b);
      Snow.confetti(c.x, c.y, 80);
      if (soundAllowed()) playChime();
      setTimeout(function () { openGiftModal(); b.classList.add('is-gone'); }, 520);
      setTimeout(function () { b.remove(); if (state.gift === b) state.gift = null; }, 1000);
    });
  }
  function scheduleGift(first) {
    later(function () { dropGift(); scheduleGift(0); }, first || rand(40000, 70000));
  }

  /* ---------------------------------------------------------------
     Встряхивание телефона: «снежный шар»
     --------------------------------------------------------------- */
  var lastShake = 0, shakeHits = 0, shakeT = 0, lastAcc = null;
  function onMotion(e) {
    var a = e.acceleration && e.acceleration.x != null ? e.acceleration : e.accelerationIncludingGravity;
    if (!a || a.x == null) return;
    var t = now(), mag;
    if (e.acceleration && e.acceleration.x != null) mag = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
    else { if (!lastAcc) { lastAcc = { x: a.x, y: a.y, z: a.z }; return; } mag = Math.abs(a.x - lastAcc.x) + Math.abs(a.y - lastAcc.y) + Math.abs(a.z - lastAcc.z); lastAcc = { x: a.x, y: a.y, z: a.z }; }
    if (mag > 15) {
      if (t - shakeT > 700) shakeHits = 0;
      shakeHits++; shakeT = t;
      if (shakeHits >= 2 && t - lastShake > 1600) { lastShake = t; shakeHits = 0; Snow.swirl(); if (navigator.vibrate) { try { navigator.vibrate(30); } catch (er) {} } }
    }
  }
  function canShake() {
    return !!window.DeviceMotionEvent && (('ontouchstart' in window) || (navigator.maxTouchPoints || 0) > 0);
  }
  function enableShake(withGesture) {
    if (!canShake() || !L.motion.ok) return;
    var add = function () {
      if (!state.ac) return;
      listen(window, 'devicemotion', onMotion, { passive: true });
      state.shake = true; Card.syncHint();
    };
    if (typeof window.DeviceMotionEvent.requestPermission === 'function') {
      if (!withGesture) return;  /* iOS: спрашиваем разрешение только в ответ на нажатие */
      try {
        window.DeviceMotionEvent.requestPermission().then(function (r) { if (r === 'granted') add(); }, function () {});
      } catch (e) {}
    } else add();
  }

  /* ---------------------------------------------------------------
     Включение / выключение
     --------------------------------------------------------------- */
  function finishLeaving() {
    if (state.leaveTimer) { clearTimeout(state.leaveTimer); state.leaveTimer = 0; }
    var hosts = [];
    state.leaving.forEach(function (el) { if (el.parentNode) hosts.push(el.parentNode); el.remove(); });
    state.leaving = [];
    hosts.forEach(restorePositioned);
    if (Snow.melting) Snow.destroy();
  }

  function build(opts) {
    finishLeaving();
    state.ac = window.AbortController ? new AbortController() : null;
    var motion = L.motion.ok;
    sprites();
    Snow.start(motion);
    listen(window, 'resize', L.debounce(function () {
      Snow.resize(false);
      var gar = document.querySelector('.site-header > .ny-garland');
      if (gar) layoutGarland(gar);
    }, 160));
    listen(document, 'visibilitychange', function () {
      if (document.hidden) Snow.stopLoop();
      else if (state.active && Snow.animated && Snow.c) Snow.run();
    });
    var go = function () {
      if (!state.active) return;
      decorate();
      Card.show(!opts.initial);
    };
    if (opts.initial) L.intro.then(go); else go();
    every(function () { if (state.active) decorate(); }, 4000);

    if (motion) {
      if (!opts.initial) {
        frostBurst();
        var o = state.origin || { x: window.innerWidth / 2, y: 40 };
        Snow.vortex(o.x, o.y, 100);
      }
      listen(window, 'pointermove', function (e) {
        var p = Snow.ptr, t = now(), dt = Math.max(.008, (t - p.t) / 1000);
        if (t - p.t < 200) { p.vx = clamp((e.clientX - p.x) / dt, -1600, 1600); p.vy = clamp((e.clientY - p.y) / dt, -1600, 1600); } else { p.vx = p.vy = 0; }
        var moved = Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y);
        p.x = e.clientX; p.y = e.clientY; p.t = t;
        if (L.motion.fine && e.pointerType === 'mouse' && moved > 6 && t - (p.lastSpark || 0) > 26) {
          p.lastSpark = t;
          Snow.sparkle(e.clientX + rand(-3, 3), e.clientY + rand(-3, 3), { vx: rand(-25, 25), vy: rand(10, 50), g: 60, drag: 1.2, life: rand(.45, .8), s: rand(6, 11) });
        }
      }, { passive: true });
      scheduleSleigh(opts.initial ? 4200 : 1500);
      if (state.cfg.gifts) scheduleGift(opts.initial ? 20000 : 12000);
      enableShake(!!opts.gesture);
    }
    if (opts.user && opts.gesture && soundAllowed()) playJingle();
  }

  function teardown(animated) {
    if (state.ac) { state.ac.abort(); state.ac = null; }
    clearTimers();
    state.shake = false;
    Snow.hooks.clear();
    if (state.gift) { state.gift.remove(); state.gift = null; }
    if (state.sleigh) { var s = state.sleigh; s.classList.add('is-leaving'); state.leaving.push(s); state.sleigh = null; }
    L.$$('.ny-frost, .ny-frost-crystals').forEach(function (el) { el.remove(); });
    Card.hide(animated);
    var hosts = undecorate(animated);
    if (animated) {
      Snow.melt(true, null);
      state.leaveTimer = setTimeout(function () {
        state.leaveTimer = 0;
        state.leaving.forEach(function (el) { el.remove(); });
        state.leaving = [];
        hosts.forEach(restorePositioned);
      }, 1200);
    } else {
      Snow.destroy();
      finishLeaving();
    }
  }

  function setActive(on, opts) {
    opts = opts || {};
    on = !!on;
    if (on === state.active) {
      document.body.classList.toggle('is-newyear', on);
      if (opts.initial) L.emit('newyear:change', on);
      return;
    }
    state.active = on;
    document.body.classList.toggle('is-newyear', on);
    if (on) build(opts); else teardown(L.motion.ok && !opts.instant);
    L.emit('newyear:change', on);
  }

  function originFrom(p) {
    if (p && typeof p.x === 'number' && typeof p.y === 'number') return { x: p.x, y: p.y };
    if (p && typeof p.clientX === 'number' && (p.clientX || p.clientY)) return { x: p.clientX, y: p.clientY };
    var el = null;
    if (p && p.nodeType === 1) el = p;
    else if (p && p.el && p.el.nodeType === 1) el = p.el;
    else if (p && p.currentTarget && p.currentTarget.nodeType === 1) el = p.currentTarget;
    else if (p && p.target && p.target.nodeType === 1) el = p.target;
    if (el && el.getClientRects().length) return center(el);
    if (now() - lastPointer.t < 1500) return { x: lastPointer.x, y: lastPointer.y };
    var ae = document.activeElement;
    if (ae && ae !== document.body && ae.closest && ae.closest('.site-header') && ae.getClientRects().length) return center(ae);
    var t = document.querySelector('[data-ny-toggle]') || document.querySelector('.site-header [aria-pressed]');
    if (t && t.getClientRects().length) return center(t);
    var h = document.querySelector('.site-header');
    if (h && h.getClientRects().length) { var r = h.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
    return { x: window.innerWidth / 2, y: 40 };
  }

  function toggle(payload) {
    if (!state.inited) { state.pendingToggle = payload || true; return; }
    if (state.cfg.mode === 'off' && urlForce() === null) return;
    var next = !state.active;
    lsSet(LS_KEY, next ? '1' : '0');
    lsSet(LS_AT, new Date().toISOString());
    state.origin = originFrom(payload);
    setActive(next, { user: true, gesture: isGesture() });
  }

  /* ---------------------------------------------------------------
     Подписки
     --------------------------------------------------------------- */
  /* До отрисовки секций: класс на body ставим заранее, чтобы секции сразу рисовались в праздничном виде */
  function preApply(c) {
    state.cfg = cfgOf(c);
    if (document.body) document.body.classList.toggle('is-newyear', desired(state.cfg));
  }
  L.on('content:ready', preApply);
  L.on('content:change', preApply);
  L.on('newyear:toggle', toggle);
  L.on('sections:rendered', function () { if (state.active) decorate(); });
  L.on('motion:change', function () {
    if (!state.active) return;
    teardown(false);
    state.active = false;
    setActive(true, { initial: true });
  });

  L.module('newyear', {
    init: function (c) {
      state.inited = true;
      state.cfg = cfgOf(c);
      state.cfgKey = JSON.stringify((c && c.newYear) || {});
      setActive(desired(state.cfg), { initial: true });
      if (state.pendingToggle) { var p = state.pendingToggle; state.pendingToggle = null; toggle(p === true ? null : p); }
    },
    update: function (c) {
      var key = JSON.stringify((c && c.newYear) || {});
      state.cfg = cfgOf(c);
      var want = desired(state.cfg);
      if (want !== state.active) setActive(want, { initial: true });
      else if (state.active && key !== state.cfgKey) {
        /* поменялись тексты или галочки — пересобираем праздник без звука и инея */
        teardown(false);
        state.active = false;
        setActive(true, { initial: true });
      } else document.body.classList.toggle('is-newyear', state.active);
      state.cfgKey = key;
    }
  });

  /* Внешний интерфейс */
  L.newYear = {
    get active() { return state.active; },
    toggle: function (origin) { toggle(origin); },
    set: function (on) { if (!!on !== state.active) toggle(null); },
    _debug: function () {
      return {
        active: state.active, timers: state.timers.length, intervals: state.intervals.length, leaving: state.leaving.length,
        running: Snow.running, flakes: Snow.flakes.length, parts: Snow.parts.length, hooks: Snow.hooks.size,
        canvases: document.querySelectorAll('canvas').length,
        nodes: document.querySelectorAll('.ny-snow,.ny-frost,.ny-frost-crystals,.ny-garland,.ny-hat,.ny-cap,.ny-card,.ny-gift,.ny-sleigh').length
      };
    }
  };
})();
