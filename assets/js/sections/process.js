/* =====================================================================
   ЛиЛу — секция «Как проходит визит» (агент 6)
   Карточки-полотенца висят на верёвке-гирлянде. Режимы:
   • pin      — desktop (≥1024px, мышь, анимации включены): секция
                закрепляется, лента едет вбок при прокрутке, по верёвке
                шагает пузырь с собачкой, карточки раскачиваются;
   • scroller — широкий экран без закрепления (тач/планшет, reduced-motion):
                нативная горизонтальная прокрутка с кнопками;
   • v        — узкий экран: вертикальная лента, нить прорисовывается
                при прокрутке, шаги загораются по очереди.
   Плюс чек-лист «Как подготовить питомца» (только локально).
   ===================================================================== */
(function () {
  'use strict';
  var L = window.Lilu;
  if (!L) return;

  var CLIP_COLORS = ['var(--c-accent)', 'var(--c-deco-1)', 'var(--c-deco-2)'];
  var CLIP_SVG = '<svg viewBox="0 0 18 56" focusable="false" aria-hidden="true">' +
    '<rect x="2.5" y="0" width="13" height="56" rx="5.5" fill="currentColor"/>' +
    '<path d="M9 5v46" stroke="rgba(255,255,255,.5)" stroke-width="1.4" fill="none"/>' +
    '<circle cx="9" cy="22" r="3.4" fill="#fff" fill-opacity=".9"/></svg>';
  var CHECK_SVG = '<svg viewBox="0 0 24 24" focusable="false" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7"/></svg>';
  var HAT_SVG = '<svg viewBox="0 0 34 28" focusable="false" aria-hidden="true">' +
    '<path d="M4 21C7 11 14 4 23 4c3.6 0 6.2 2.6 6.6 6.2L26 11.4c-1-1.9-2.6-2.9-4.6-2.6C17 9.6 13.2 14.8 12.4 21Z" fill="#C2183F"/>' +
    '<rect x="1.5" y="18.6" width="16" height="6.4" rx="3.2" fill="#fff"/>' +
    '<circle cx="28.4" cy="11.8" r="3.4" fill="#fff"/></svg>';

  var instances = new WeakMap();

  function iconName(n) { return (window.LILU_ICONS && window.LILU_ICONS[n]) ? n : 'paw-print'; }
  function mq(q) { return window.matchMedia ? window.matchMedia(q).matches : false; }
  function hasGsap() { return !!(window.gsap && window.ScrollTrigger); }

  /* ------------------------------------------------------------------
     Разметка
     ------------------------------------------------------------------ */
  function stageHtml(steps) {
    var items = steps.map(function (s, i) {
      return '<li class="process__step" style="--clip:' + CLIP_COLORS[i % CLIP_COLORS.length] + '">' +
        '<span class="process__clip" aria-hidden="true">' + CLIP_SVG + '</span>' +
        '<div class="process__card">' +
          '<div class="process__card-top">' +
            '<span class="process__num" aria-hidden="true">' + (i + 1) + '</span>' +
            '<span class="process__icon" aria-hidden="true">' + L.icon(iconName(s.icon)) + '</span>' +
          '</div>' +
          '<h3 class="process__step-title"><span class="visually-hidden">Шаг ' + (i + 1) + '. </span>' + L.esc(s.title || '') + '</h3>' +
          (s.text ? '<p class="process__step-text">' + L.esc(s.text) + '</p>' : '') +
          '<span class="process__towel" aria-hidden="true"></span>' +
        '</div>' +
      '</li>';
    }).join('');

    return '<div class="process__stage">' +
      '<div class="process__track">' +
        '<svg class="process__rope" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg"></svg>' +
        '<ol class="process__steps" role="list">' + items + '</ol>' +
        '<span class="process__walker" aria-hidden="true">' +
          '<span class="process__walker-bubble">' + L.icon('dog') + '</span>' +
          '<span class="process__walker-hat">' + HAT_SVG + '</span>' +
        '</span>' +
      '</div>' +
    '</div>' +
    '<div class="process__nav" hidden>' +
      '<button class="btn btn--ghost btn--icon btn--sm process__nav-btn" type="button" data-dir="-1" aria-label="Предыдущий шаг">' + L.icon('chevron-left') + '</button>' +
      '<button class="btn btn--ghost btn--icon btn--sm process__nav-btn" type="button" data-dir="1" aria-label="Следующий шаг">' + L.icon('chevron-right') + '</button>' +
    '</div>';
  }

  function prepHtml(p, prep) {
    var items = prep.map(function (t, i) {
      var id = 'process-prep-' + i;
      return '<li><label class="process__tick" for="' + id + '">' +
        '<input class="process__tick-input" type="checkbox" id="' + id + '">' +
        '<span class="process__tick-box" aria-hidden="true">' + CHECK_SVG + '</span>' +
        '<span class="process__tick-text">' + L.esc(t) + '</span>' +
      '</label></li>';
    }).join('');

    return '<div class="container process__prep">' +
      '<div class="process__prep-text" data-reveal="rise">' +
        '<h3 class="process__prep-title" id="process-prep-title">' + L.esc(p.prepTitle || 'Как подготовить питомца') + '</h3>' +
        '<p class="process__prep-lead">Отмечайте пункты, пока собираетесь, и ничего не забудете.</p>' +
      '</div>' +
      '<div class="process__prep-card" data-reveal="comb">' +
        '<div class="process__prep-meta">' +
          '<span class="process__prep-count">Отмечено 0 из ' + prep.length + '</span>' +
          '<span class="process__prep-bar" aria-hidden="true"><i></i></span>' +
        '</div>' +
        '<ul class="process__prep-list" role="list" aria-labelledby="process-prep-title">' + items + '</ul>' +
        '<div class="process__ready" hidden>' +
          '<span class="process__ready-icon" aria-hidden="true">' + L.icon('dog') + '</span>' +
          '<div class="process__ready-text">' +
            '<p class="process__ready-title">Готово! Ждём вас</p>' +
            '<p class="process__ready-sub">Осталось выбрать удобное время.</p>' +
          '</div>' +
          '<button class="btn" type="button" data-action="book" data-source="process">Записаться</button>' +
        '</div>' +
        '<p class="visually-hidden" role="status" aria-live="polite" data-process-live></p>' +
      '</div>' +
    '</div>';
  }

  function render(c) {
    var p = c.process || {};
    var steps = (p.steps || []).filter(function (s) { return s && (s.title || s.text); });
    var prep = (p.prep || []).filter(function (s) { return s && String(s).trim(); });
    if (!steps.length && !prep.length) return false;

    return '<div class="process__pin">' +
        '<div class="container process__head">' +
          '<div class="section__head" data-reveal="rise">' +
            '<h2 id="process-title" class="section__title">' + L.esc(p.title || 'Как проходит визит') + '</h2>' +
            (p.lead ? '<p class="section__lead">' + L.esc(p.lead) + '</p>' : '') +
          '</div>' +
          (steps.length ? '<p class="process__counter" aria-hidden="true">Шаг <span class="process__counter-now">1</span> из ' + steps.length + '</p>' : '') +
        '</div>' +
        (steps.length ? stageHtml(steps) : '') +
      '</div>' +
      (prep.length ? prepHtml(p, prep) : '');
  }

  /* ------------------------------------------------------------------
     Геометрия верёвки
     ------------------------------------------------------------------ */
  function within(el, anc) {
    var x = 0, y = 0, n = el;
    while (n && n !== anc) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
    if (n !== anc) {
      var a = anc.getBoundingClientRect(), b = el.getBoundingClientRect();
      return { x: b.left - a.left, y: b.top - a.top };
    }
    return { x: x, y: y };
  }
  function f1(n) { return (Math.round(n * 10) / 10).toString(); }

  /* Горизонталь: узлы — точки прищепок; между ними верёвка провисает фестонами */
  function geoH(self) {
    var track = self.track, steps = self.steps;
    if (!steps.length) return null;
    var W = track.scrollWidth, H = track.offsetHeight;
    var nodes = steps.map(function (li) {
      var clip = li.querySelector('.process__clip');
      return { x: li.offsetLeft + li.offsetWidth / 2, y: li.offsetTop + (clip ? clip.offsetTop : -44) + 1 };
    });
    var y = nodes[0].y, y0 = Math.max(4, y - 16);
    var span = nodes.length > 1 ? nodes[1].x - nodes[0].x : 340;
    var sag = Math.min(24, span * 0.065);
    var a = nodes[0];
    var d = 'M0 ' + f1(y0) +
      ' C' + f1(a.x * 0.33) + ' ' + f1(y0 + sag * 1.3) + ' ' + f1(a.x * 0.72) + ' ' + f1(a.y + sag * 0.9) + ' ' + f1(a.x) + ' ' + f1(a.y);
    for (var i = 1; i < nodes.length; i++) {
      var p = nodes[i - 1], q = nodes[i], dx = q.x - p.x;
      d += ' C' + f1(p.x + dx * 0.25) + ' ' + f1(p.y + sag * 1.33) + ' ' + f1(q.x - dx * 0.25) + ' ' + f1(q.y + sag * 1.33) + ' ' + f1(q.x) + ' ' + f1(q.y);
    }
    var z = nodes[nodes.length - 1], rest = W - z.x;
    d += ' C' + f1(z.x + rest * 0.28) + ' ' + f1(z.y + sag * 0.9) + ' ' + f1(z.x + rest * 0.67) + ' ' + f1(y0 + sag * 1.3) + ' ' + f1(W) + ' ' + f1(y0);
    return { W: W, H: H, d: d, nodes: nodes, horizontal: true };
  }

  /* Вертикаль: нить вьётся между кружками с номерами */
  function geoV(self) {
    var track = self.track, steps = self.steps;
    if (!steps.length) return null;
    var W = track.offsetWidth, H = track.offsetHeight;
    var nodes = steps.map(function (li) {
      var num = li.querySelector('.process__num');
      var o = within(num, track);
      return { x: o.x + num.offsetWidth / 2, y: o.y + num.offsetHeight / 2 };
    });
    var amp = 15, a = nodes[0];
    var d = 'M' + f1(a.x) + ' ' + f1(Math.max(0, a.y - 26)) + ' L' + f1(a.x) + ' ' + f1(a.y);
    for (var i = 1; i < nodes.length; i++) {
      var p = nodes[i - 1], q = nodes[i], dy = q.y - p.y, s = (i % 2 ? 1 : -1) * amp;
      d += ' C' + f1(p.x + s) + ' ' + f1(p.y + dy * 0.36) + ' ' + f1(q.x + s) + ' ' + f1(q.y - dy * 0.36) + ' ' + f1(q.x) + ' ' + f1(q.y);
    }
    return { W: W, H: H, d: d, nodes: nodes, horizontal: false };
  }

  /* Длина пути, на которой координата axis достигает value (путь монотонен по оси) */
  function lengthAt(path, total, value, axis) {
    var lo = 0, hi = total;
    for (var i = 0; i < 24; i++) {
      var mid = (lo + hi) / 2, pt = path.getPointAtLength(mid);
      if (pt[axis] < value) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  function drawSvg(self, g) {
    var svg = self.svg;
    svg.setAttribute('width', g.W);
    svg.setAttribute('height', g.H);
    svg.setAttribute('viewBox', '0 0 ' + g.W + ' ' + g.H);
    svg.innerHTML =
      '<path class="process__rope-base" d="' + g.d + '"/>' +
      '<path class="process__rope-twist" d="' + g.d + '"/>' +
      '<path class="process__rope-fill" d="' + g.d + '"/>' +
      '<g class="process__bulbs"></g>';
    var base = svg.querySelector('.process__rope-base');
    var total = base.getTotalLength();
    g.path = base;
    g.total = total;
    g.fill = svg.querySelector('.process__rope-fill');
    g.fill.style.strokeDasharray = total + ' ' + total;
    g.nodeLen = g.nodes.map(function (n) {
      return lengthAt(base, total, g.horizontal ? n.x : n.y, g.horizontal ? 'x' : 'y');
    });
    /* Новогодние огоньки вдоль верёвки (видны только под body.is-newyear) */
    var step = g.horizontal ? 56 : 44, out = '', k = 0;
    for (var s = step * 0.6; s < total - 8; s += step) {
      var nearNode = g.nodeLen.some(function (l0) { return Math.abs(l0 - s) < 22; });
      if (nearNode) continue;
      var pt = base.getPointAtLength(s);
      out += '<circle class="process__bulb process__bulb--' + (k % 4) + '" style="--i:' + k + '" cx="' + f1(pt.x) + '" cy="' + f1(pt.y + (g.horizontal ? 7 : 0)) + '" r="4.2"/>';
      k++;
    }
    svg.querySelector('.process__bulbs').innerHTML = out;
    g.walkerW = self.walker ? (self.walker.offsetWidth || 52) : 52;
    g.walkerH = self.walker ? (self.walker.offsetHeight || 52) : 52;
  }

  /* ------------------------------------------------------------------
     Экземпляр секции
     ------------------------------------------------------------------ */
  function Proc(el) {
    var self = this;
    this.el = el;
    this.pinEl = el.querySelector('.process__pin');
    this.track = el.querySelector('.process__track');
    this.stage = el.querySelector('.process__stage');
    this.svg = el.querySelector('.process__rope');
    this.walker = el.querySelector('.process__walker');
    this.nav = el.querySelector('.process__nav');
    this.counter = el.querySelector('.process__counter-now');
    this.steps = L.$$('.process__step', el);
    this.springs = this.steps.map(function (_, i) { return { a: 0, v: 0, f: 0.78 + (i % 3) * 0.14 }; });
    this.cleanups = [];
    this.modeCleanups = [];
    this.mode = null;
    this.live = false;
    this.geo = null;
    this.active = -2;
    this.lastP = 0;
    this.force = 0;
    this.raf = 0;
    this.inView = true;
    this.springsOn = false;
    this.dead = false;

    this.tick = function () {
      self.raf = 0;
      if (!self.springsOn || self.dead) return;
      var moving = false;
      for (var i = 0; i < self.springs.length; i++) {
        var s = self.springs[i];
        s.v = s.v * 0.86 + (self.force * s.f - s.a) * 0.065;
        s.a += s.v;
        if (Math.abs(s.a) > 0.015 || Math.abs(s.v) > 0.015) moving = true;
        self.steps[i].style.transform = 'rotate(' + s.a.toFixed(3) + 'deg)';
      }
      self.force *= 0.9;
      if (Math.abs(self.force) > 0.02) moving = true;
      if (moving && self.inView && !document.hidden) self.raf = requestAnimationFrame(self.tick);
    };

    this.initPrep();

    if (!this.track || !this.steps.length) return;

    var onMq = function () { if (!self.dead) self.setMode(); };
    var queries = ['(min-width: 1024px)', '(hover: hover) and (pointer: fine)', '(min-height: 640px)', '(prefers-reduced-motion: reduce)'];
    if (window.matchMedia) {
      queries.forEach(function (q) {
        var m = window.matchMedia(q);
        if (m.addEventListener) m.addEventListener('change', onMq); else if (m.addListener) m.addListener(onMq);
        self.cleanups.push(function () {
          if (m.removeEventListener) m.removeEventListener('change', onMq); else if (m.removeListener) m.removeListener(onMq);
        });
      });
    }
    this.cleanups.push(L.on('motion:change', onMq));

    if (window.ResizeObserver) {
      var lastW = 0, lastH = 0;
      var ro = new ResizeObserver(L.debounce(function () {
        if (self.dead || !self.track) return;
        var w = self.track.scrollWidth, h = self.track.offsetHeight;
        if (Math.abs(w - lastW) < 1 && Math.abs(h - lastH) < 1) return;
        lastW = w; lastH = h;
        self.relayout();
        if (self.mode === 'pin' && window.ScrollTrigger) window.ScrollTrigger.refresh();
      }, 140));
      ro.observe(this.track);
      this.cleanups.push(function () { ro.disconnect(); });
    }

    this.cleanups.push(L.observe(el, function (vis) {
      self.inView = vis;
      if (vis) self.kick();
    }, { rootMargin: '200px' }));

    var onVis = function () { if (!document.hidden) self.kick(); };
    document.addEventListener('visibilitychange', onVis);
    this.cleanups.push(function () { document.removeEventListener('visibilitychange', onVis); });

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        if (self.dead) return;
        self.relayout();
        if (self.mode === 'pin' && window.ScrollTrigger) window.ScrollTrigger.refresh();
      });
    }

    this.setMode();
  }

  Proc.prototype.pickMode = function () {
    var anim = L.motion.ok && hasGsap();
    if (mq('(min-width: 1024px)')) {
      return (anim && mq('(hover: hover) and (pointer: fine)') && mq('(min-height: 640px)')) ? 'pin' : 'scroller';
    }
    return 'v';
  };

  Proc.prototype.setMode = function (forced) {
    this.teardownMode();
    var mode = forced || this.pickMode();
    this.mode = mode;
    this.live = mode === 'pin' ? true : mode === 'scroller' ? L.motion.ok : (L.motion.ok && hasGsap());
    var el = this.el;
    el.classList.remove('process--pin', 'process--scroller', 'process--v', 'process--h', 'process--live', 'process--static');
    el.classList.add('process--' + mode, this.live ? 'process--live' : 'process--static');
    if (mode !== 'v') el.classList.add('process--h');

    this.relayout();

    if (mode === 'pin') this.setupPin();
    else if (mode === 'scroller') this.setupScroller();
    else if (this.live) this.setupVertical();
    else this.setProgress(1, true);
  };

  Proc.prototype.teardownMode = function () {
    this.modeCleanups.forEach(function (f) { try { f(); } catch (e) { console.error('[ЛиЛу] process', e); } });
    this.modeCleanups = [];
    if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; }
    this.springsOn = false;
    this.force = 0;
    this.springs.forEach(function (s) { s.a = 0; s.v = 0; });
    this.steps.forEach(function (li) { li.style.transform = ''; li.classList.remove('is-active', 'is-passed'); });
    if (this.track) this.track.style.transform = '';
    if (this.walker) this.walker.style.transform = '';
    if (this.stage) { this.stage.removeAttribute('tabindex'); this.stage.removeAttribute('role'); this.stage.removeAttribute('aria-label'); }
    if (this.nav) this.nav.hidden = true;
    this.active = -2;
  };

  Proc.prototype.relayout = function () {
    if (this.dead || !this.track || !this.steps.length || !this.mode) return;
    var g = this.mode === 'v' ? geoV(this) : geoH(this);
    if (!g) return;
    drawSvg(this, g);
    this.geo = g;
    this.setProgress(this.lastP, true);
  };

  Proc.prototype.setProgress = function (p, force) {
    this.lastP = p;
    var g = this.geo;
    if (!g || !g.nodeLen || !g.nodeLen.length) return;
    var first = g.nodeLen[0], last = g.nodeLen[g.nodeLen.length - 1];
    var len = this.live ? first + L.clamp(p, 0, 1) * (last - first) : g.total;
    g.fill.style.strokeDashoffset = String(Math.max(0, g.total - len));
    var idx = -1;
    if (this.live) {
      this.placeWalker(len);
      for (var i = 0; i < g.nodeLen.length; i++) if (len >= g.nodeLen[i] - 3) idx = i;
    }
    this.setActive(idx, force);
  };

  Proc.prototype.placeWalker = function (len) {
    var g = this.geo, w = this.walker;
    if (!g || !w) return;
    var pt = g.path.getPointAtLength(len);
    var ahead = g.path.getPointAtLength(Math.min(g.total, len + 2));
    var ang = Math.atan2(ahead.y - pt.y, ahead.x - pt.x) * 57.29578;
    var x, y, r;
    if (g.horizontal) {
      var bob = Math.abs(Math.sin(len / 15)) * 5;
      x = pt.x - g.walkerW / 2;
      y = pt.y - g.walkerH + 3 - bob;
      r = L.clamp(ang, -28, 28) * 0.7;
    } else {
      x = pt.x - g.walkerW / 2;
      y = pt.y - g.walkerH / 2;
      r = Math.sin(len / 22) * 9;
    }
    w.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) rotate(' + r.toFixed(2) + 'deg)';
  };

  Proc.prototype.setActive = function (idx, force) {
    if (idx === this.active && !force) return;
    var prev = this.active;
    this.active = idx;
    var live = this.live;
    this.steps.forEach(function (li, i) {
      li.classList.toggle('is-active', live && i === idx);
      li.classList.toggle('is-passed', live ? i < idx : true);
    });
    if (this.counter && idx >= 0) this.counter.textContent = String(idx + 1);
    /* Карточка, мимо которой прошла лапка, слегка вздрагивает */
    if (live && this.springsOn && idx > prev && idx >= 0 && this.springs[idx]) {
      this.springs[idx].v -= 0.9;
      this.kick();
    }
  };

  Proc.prototype.kick = function () {
    if (this.raf || !this.springsOn || this.dead || !this.inView || document.hidden) return;
    this.raf = requestAnimationFrame(this.tick);
  };

  /* Касание мышью — карточка качается от направления входа */
  Proc.prototype.bindSwing = function () {
    var self = this;
    this.steps.forEach(function (li, i) {
      var h = function (e) {
        if (e.pointerType && e.pointerType !== 'mouse') return;
        var r = li.getBoundingClientRect();
        var dir = e.clientX < r.left + r.width / 2 ? -1 : 1;
        self.springs[i].v += 1.5 * dir;
        self.kick();
      };
      li.addEventListener('pointerenter', h);
      self.modeCleanups.push(function () { li.removeEventListener('pointerenter', h); });
    });
  };

  /* --- desktop: закреплённая лента --- */
  function headerH() {
    return parseInt(getComputedStyle(document.documentElement).getPropertyValue('--header-h'), 10) || 76;
  }

  Proc.prototype.setupPin = function () {
    var self = this, gsap = window.gsap, ST = window.ScrollTrigger;
    var dist = function () { return Math.max(0, self.track.scrollWidth - self.stage.clientWidth); };
    /* Нечего прокручивать или лента не помещается по высоте под шапкой — обычная горизонтальная прокрутка */
    if (dist() < 40 || this.pinEl.offsetHeight > window.innerHeight - headerH() - 12) { this.setMode('scroller'); return; }
    try { gsap.registerPlugin(ST); } catch (e) {}

    var ctx = gsap.context(function () {
      gsap.to(self.track, {
        x: function () { return -dist(); },
        ease: 'none',
        scrollTrigger: {
          trigger: self.pinEl,
          pin: self.pinEl,
          /* закрепляем, когда лента по центру видимой под шапкой области */
          start: function () { return 'center center+=' + Math.round(headerH() / 2); },
          end: function () { return '+=' + dist(); },
          scrub: 0.7,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          onUpdate: function (st) {
            self.force = L.clamp(-st.getVelocity() * 0.0032, -7, 7);
            self.kick();
          }
        },
        onUpdate: function () { self.setProgress(this.progress()); }
      });
    }, this.el);
    this.modeCleanups.push(function () { ctx.revert(); });

    this.springsOn = true;
    this.bindSwing();
    this.setProgress(0, true);

    /* Высота страницы выше секции может меняться (картинки, шрифты) — пересчитать закрепление */
    if (window.ResizeObserver) {
      var lastBodyH = document.body.offsetHeight;
      var refresh = L.debounce(function () { if (!self.dead && self.mode === 'pin') ST.refresh(); }, 300);
      var bro = new ResizeObserver(function () {
        var h = document.body.offsetHeight;
        if (Math.abs(h - lastBodyH) > 1) { lastBodyH = h; refresh(); }
      });
      bro.observe(document.body);
      this.modeCleanups.push(function () { bro.disconnect(); });
    }
  };

  /* --- широкий экран без закрепления: нативная горизонтальная прокрутка --- */
  Proc.prototype.setupScroller = function () {
    var self = this, stage = this.stage;
    stage.setAttribute('tabindex', '0');
    stage.setAttribute('role', 'region');
    stage.setAttribute('aria-label', 'Шаги визита: прокрутите вбок');
    stage.setAttribute('data-lenis-prevent', '');

    var lastX = stage.scrollLeft, lastT = performance.now();
    var max = function () { return Math.max(0, stage.scrollWidth - stage.clientWidth); };
    var onScroll = function () {
      var m = max(), p = m > 0 ? stage.scrollLeft / m : 0;
      var now = performance.now();
      var v = (stage.scrollLeft - lastX) / Math.max(16, now - lastT) * 1000;
      lastX = stage.scrollLeft; lastT = now;
      if (self.live) { self.force = L.clamp(-v * 0.0032, -7, 7); self.kick(); }
      self.setProgress(p);
      self.updateNav();
    };
    stage.addEventListener('scroll', onScroll, { passive: true });
    this.modeCleanups.push(function () { stage.removeEventListener('scroll', onScroll); stage.removeAttribute('data-lenis-prevent'); });

    var onNav = function (e) {
      var b = e.target.closest('.process__nav-btn');
      if (!b) return;
      var li = self.steps[0];
      var stepW = li ? li.offsetWidth + parseFloat(getComputedStyle(li.parentNode).columnGap || getComputedStyle(li.parentNode).gap || 0) : 360;
      stage.scrollBy({ left: (+b.getAttribute('data-dir')) * stepW, behavior: L.motion.ok ? 'smooth' : 'auto' });
    };
    if (this.nav) {
      this.nav.addEventListener('click', onNav);
      this.modeCleanups.push(function () { self.nav.removeEventListener('click', onNav); });
    }

    if (this.live) { this.springsOn = true; this.bindSwing(); }
    onScroll();
  };

  Proc.prototype.updateNav = function () {
    if (!this.nav) return;
    var stage = this.stage, m = Math.max(0, stage.scrollWidth - stage.clientWidth);
    this.nav.hidden = m < 8;
    var btns = this.nav.querySelectorAll('.process__nav-btn');
    if (btns.length === 2) {
      btns[0].disabled = stage.scrollLeft <= 2;
      btns[1].disabled = stage.scrollLeft >= m - 2;
    }
  };

  /* --- узкий экран: нить прорисовывается при прокрутке --- */
  Proc.prototype.setupVertical = function () {
    var self = this, gsap = window.gsap, ST = window.ScrollTrigger;
    try { gsap.registerPlugin(ST); } catch (e) {}
    var proxy = { p: 0 };
    var ctx = gsap.context(function () {
      gsap.to(proxy, {
        p: 1,
        ease: 'none',
        scrollTrigger: { trigger: self.track, start: 'top 72%', end: 'bottom 62%', scrub: 0.5, invalidateOnRefresh: true },
        onUpdate: function () { self.setProgress(proxy.p); }
      });
    }, this.el);
    this.modeCleanups.push(function () { ctx.revert(); });
    this.setProgress(0, true);
  };

  /* ------------------------------------------------------------------
     Чек-лист «Как подготовить питомца»
     ------------------------------------------------------------------ */
  function pop(box) {
    if (!L.motion.ok || !box) return;
    var p = document.createElement('span');
    p.className = 'process__pop';
    for (var i = 0; i < 8; i++) {
      var d = document.createElement('i');
      d.style.setProperty('--a', (i * 45 + 22) + 'deg');
      p.appendChild(d);
    }
    box.appendChild(p);
    setTimeout(function () { p.remove(); }, 800);
  }

  function celebrate(ready) {
    if (!L.motion.ok || !ready) return;
    var wrap = document.createElement('span');
    wrap.className = 'process__fizz';
    wrap.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < 12; i++) {
      var b = document.createElement('i');
      var size = 8 + Math.round(Math.random() * 18);
      b.style.width = b.style.height = size + 'px';
      b.style.left = (6 + Math.random() * 88) + '%';
      b.style.setProperty('--dx', ((Math.random() - 0.5) * 60).toFixed(0) + 'px');
      b.style.setProperty('--dur', (1.1 + Math.random() * 0.9).toFixed(2) + 's');
      b.style.animationDelay = (Math.random() * 0.35).toFixed(2) + 's';
      wrap.appendChild(b);
    }
    ready.appendChild(wrap);
    setTimeout(function () { wrap.remove(); }, 2600);
  }

  Proc.prototype.initPrep = function () {
    var el = this.el, list = el.querySelector('.process__prep-list');
    if (!list) return;
    var boxes = L.$$('.process__tick-input', list);
    var count = el.querySelector('.process__prep-count');
    var bar = el.querySelector('.process__prep-bar i');
    var ready = el.querySelector('.process__ready');
    var live = el.querySelector('[data-process-live]');
    var update = function () {
      var n = boxes.filter(function (b) { return b.checked; }).length;
      if (count) count.textContent = 'Отмечено ' + n + ' из ' + boxes.length;
      if (bar) bar.style.transform = 'scaleX(' + (boxes.length ? n / boxes.length : 0) + ')';
      var all = boxes.length > 0 && n === boxes.length;
      if (all && ready && ready.hidden) {
        ready.hidden = false;
        celebrate(ready);
        if (live) live.textContent = 'Готово! Ждём вас. Осталось выбрать удобное время.';
      } else if (!all && ready && !ready.hidden) {
        ready.hidden = true;
        if (live) live.textContent = '';
      }
    };
    var onChange = function (e) {
      var b = e.target;
      if (!b.classList || !b.classList.contains('process__tick-input')) return;
      if (b.checked) pop(b.parentNode.querySelector('.process__tick-box'));
      update();
    };
    list.addEventListener('change', onChange);
    this.cleanups.push(function () { list.removeEventListener('change', onChange); });
    update();
  };

  Proc.prototype.destroy = function () {
    this.dead = true;
    this.teardownMode();
    this.cleanups.forEach(function (f) { try { f(); } catch (e) {} });
    this.cleanups = [];
    this.el.classList.remove('process--pin', 'process--scroller', 'process--v', 'process--h', 'process--live', 'process--static');
  };

  L.section('process', {
    className: 'section process',
    render: render,
    init: function (el) {
      var old = instances.get(el);
      if (old) old.destroy();
      instances.set(el, new Proc(el));
    },
    destroy: function (el) {
      var inst = instances.get(el);
      if (inst) { inst.destroy(); instances.delete(el); }
    }
  });
})();
