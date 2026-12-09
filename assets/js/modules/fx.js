/* =====================================================================
   ЛиЛу — глобальные эффекты: Lilu.module('fx')
   • заставка «пена» (≤ 1,2 с; повторно в сессии — быстрое исчезновение)
   • плавная прокрутка Lenis (колесо мыши на компьютере) + ScrollTrigger
   • появления [data-reveal]: foam | comb | pop | rise | stagger
   • «пенная» заливка кнопок от точки курсора, магнитные кнопки
   • курсор: чернильная точка + пузырь, подпись из data-cursor, следы лапок
   • панель «Удобное чтение» (событие 'a11y:toggle')
   • кнопка «Наверх» с кольцом прогресса и полоса прогресса прокрутки
   ===================================================================== */
(function () {
  'use strict';

  var L = window.Lilu;
  var doc = document, html = doc.documentElement, win = window;
  if (!L) { var p0 = doc.querySelector('.fx-preloader'); if (p0) p0.remove(); return; }

  var KEY_A11Y = 'lilu:a11y';
  var KEY_INTRO = 'lilu:intro';
  var now = function () { return (win.performance && performance.now) ? performance.now() : Date.now(); };
  var raf = win.requestAnimationFrame ? win.requestAnimationFrame.bind(win) : function (f) { return setTimeout(function () { f(now()); }, 16); };
  var caf = win.cancelAnimationFrame ? win.cancelAnimationFrame.bind(win) : clearTimeout;
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };

  function lsGet(k) { try { return win.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { win.localStorage.setItem(k, v); } catch (e) { /* приватный режим */ } }
  function ssGet(k) { try { return win.sessionStorage.getItem(k); } catch (e) { return null; } }
  function ssSet(k, v) { try { win.sessionStorage.setItem(k, v); } catch (e) { /* приватный режим */ } }
  function mq(q) { return !!(win.matchMedia && win.matchMedia(q).matches); }
  function finePointer() { return mq('(hover: hover) and (pointer: fine)'); }
  function osReducedMotion() { return mq('(prefers-reduced-motion: reduce)'); }
  function motionOn() { return L.motion.ok; }
  function el(tag, cls, html_) { var e = doc.createElement(tag); if (cls) e.className = cls; if (html_ != null) e.innerHTML = html_; return e; }

  /* =================================================================
     1. «Удобное чтение»: настройки применяются сразу при загрузке модуля
     ================================================================= */
  var A11Y_DEF = { font: 'normal', contrast: false, motion: true };
  var a11y = readA11y();
  function readA11y() {
    var s = { font: A11Y_DEF.font, contrast: A11Y_DEF.contrast, motion: A11Y_DEF.motion };
    try {
      var j = JSON.parse(lsGet(KEY_A11Y) || 'null');
      if (j && typeof j === 'object') {
        if (j.font === 'lg' || j.font === 'xl' || j.font === 'normal') s.font = j.font;
        s.contrast = j.contrast === true;
        s.motion = j.motion !== false;
      }
    } catch (e) { /* испорченная запись — берём умолчания */ }
    return s;
  }
  function applyA11yClasses() {
    html.classList.toggle('a11y-font-lg', a11y.font === 'lg');
    html.classList.toggle('a11y-font-xl', a11y.font === 'xl');
    html.classList.toggle('a11y-contrast', !!a11y.contrast);
    html.classList.toggle('a11y-no-motion', !a11y.motion);
  }
  applyA11yClasses();

  function setA11y(patch) {
    var before = { font: a11y.font, contrast: a11y.contrast, motion: a11y.motion };
    Object.keys(patch).forEach(function (k) { a11y[k] = patch[k]; });
    applyA11yClasses();
    lsSet(KEY_A11Y, JSON.stringify(a11y));
    syncPanel();
    if (before.font !== a11y.font) refreshLayout();
    if (before.contrast !== a11y.contrast) updateCursor();
    if (before.motion !== a11y.motion) L.emit('motion:change', L.motion.ok);
    L.emit('a11y:change', { font: a11y.font, contrast: a11y.contrast, motion: a11y.motion });
  }

  function refreshLayout() {
    raf(function () {
      if (win.ScrollTrigger) { try { win.ScrollTrigger.refresh(); } catch (e) { /* нет триггеров */ } }
      if (L.lenis && L.lenis.resize) L.lenis.resize();
      updateScrollUI();
    });
  }

  /* =================================================================
     2. Заставка: стартует сразу, до загрузки контента
     ================================================================= */
  var pre = { el: doc.querySelector('.fx-preloader'), t0: 0, initAt: 0, leaving: false, quick: false, timers: [] };

  function preStart() {
    var p = pre.el;
    if (!p) return;
    if (L.preview || html.classList.contains('is-preview')) return; /* в предпросмотре заставку убирает ядро */
    if (!motionOn()) { preRemove(); L.intro.finish(); return; }
    if (L.config.staticDemo || ssGet(KEY_INTRO) === '1') {
      pre.quick = true;
      p.classList.add('fx-pre--quick');
      pre.timers.push(setTimeout(preExit, 420));
      return;
    }
    var liquid = preBuild(p);
    void p.offsetWidth; /* начальное состояние до запуска анимации */
    p.classList.add('is-filling');
    /* отсчёт — от фактического старта анимации (поток может быть занят загрузкой) */
    var onStart = function () {
      if (pre.t0) return;
      pre.t0 = now();
      pre.timers.push(setTimeout(function () { if (pre.initAt) preExit(); }, 620));
      pre.timers.push(setTimeout(preExit, 700));
    };
    if (liquid) liquid.addEventListener('animationstart', onStart, { once: true });
    pre.timers.push(setTimeout(onStart, 450));   /* стили не применились — всё равно уходим вовремя */
  }
  function preBuild(p) {
    var mark = p.querySelector('.fx-preloader__mark');
    if (!mark) return null;
    var ex = mark.querySelector('.fx-pre__liquid');
    if (ex) return ex;
    var word = (mark.textContent || '').trim() || 'ЛиЛу';
    mark.textContent = '';
    var base = el('span', 'fx-pre__base'); base.textContent = word;
    var liquid = el('span', 'fx-pre__liquid');
    var fill = el('span', 'fx-pre__fill'); fill.textContent = word;
    liquid.appendChild(fill);
    var bubbles = el('span', 'fx-pre__bubbles');
    [[24, .2, .06, -.05], [54, .32, .16, .08], [80, .14, .28, -.04]].forEach(function (b) {
      var i = el('i', 'fx-pre__bubble');
      i.style.cssText = '--x:' + b[0] + '%;--s:' + b[1] + 'em;--d:' + b[2] + 's;--sx:' + b[3] + 'em';
      bubbles.appendChild(i);
    });
    mark.appendChild(base); mark.appendChild(liquid); mark.appendChild(bubbles);
    return liquid;
  }
  function preOnInit() {
    pre.initAt = now();
    if (!pre.el || pre.leaving) return;
    if (pre.quick) { preExit(); return; }
    if (pre.t0 && now() - pre.t0 >= 620) preExit();
  }
  function preExit() {
    if (pre.leaving) return;
    pre.leaving = true;
    pre.timers.forEach(clearTimeout); pre.timers = [];
    var p = pre.el;
    if (!p || !p.isConnected) { pre.el = null; L.intro.finish(); return; }
    ssSet(KEY_INTRO, '1');
    p.classList.add('is-leaving');
    L.intro.finish();
    setTimeout(preRemove, pre.quick ? 260 : 480);
  }
  function preRemove() {
    if (pre.el && pre.el.parentNode) pre.el.parentNode.removeChild(pre.el);
    pre.el = null;
  }
  preStart();

  /* =================================================================
     3. Плавная прокрутка Lenis (только колесо мыши на компьютере)
     ================================================================= */
  var lenisTick = null, lenisRaf = 0;
  function enableLenis() {
    if (L.lenis || !win.Lenis || !finePointer() || L.preview || !motionOn()) return;
    try {
      var lenis = new win.Lenis({ lerp: 0.11, smoothWheel: true, syncTouch: false, wheelMultiplier: 1, touchMultiplier: 1, autoRaf: false });
      L.lenis = lenis;
      if (win.ScrollTrigger) lenis.on('scroll', win.ScrollTrigger.update);
      if (win.gsap && win.gsap.ticker) {
        lenisTick = function (t) { lenis.raf(t * 1000); };
        win.gsap.ticker.add(lenisTick);
        win.gsap.ticker.lagSmoothing(0);
      } else {
        var loop = function (t) { if (L.lenis !== lenis) return; lenis.raf(t); lenisRaf = raf(loop); };
        lenisRaf = raf(loop);
      }
      if (html.classList.contains('no-scroll')) lenis.stop();
    } catch (e) {
      console.error('[ЛиЛу] плавная прокрутка не запустилась', e);
      L.lenis = null;
    }
  }
  function disableLenis() {
    var lenis = L.lenis;
    if (!lenis) return;
    L.lenis = null;
    if (lenisTick && win.gsap && win.gsap.ticker) { win.gsap.ticker.remove(lenisTick); win.gsap.ticker.lagSmoothing(500, 33); }
    lenisTick = null;
    if (lenisRaf) { caf(lenisRaf); lenisRaf = 0; }
    try { lenis.destroy(); } catch (e) { /* уже уничтожен */ }
  }

  /* =================================================================
     4. Появления [data-reveal]
     ================================================================= */
  var DUR = { rise: 0.95, foam: 1.0, pop: 0.78, comb: 1.05 };
  var rv = { io: null, observed: new Set(), queue: [], flushBound: false, mo: null, scanTimer: 0 };

  function revealOn() { return html.classList.contains('fx-ready'); }
  function revealType(node) {
    var t = node.getAttribute('data-reveal');
    if (t === 'stagger') return 'stagger';
    return DUR[t] ? t : 'rise';
  }
  function enableReveal() {
    if (L.preview || !('IntersectionObserver' in win) || !win.MutationObserver) { disableReveal(); return; }
    html.classList.add('fx-ready');
    if (!rv.io) rv.io = new IntersectionObserver(onIntersect, { rootMargin: '0px 0px -8% 0px', threshold: 0 });
    if (!rv.flushBound) { rv.flushBound = true; L.intro.then(flushQueue); }
    startMO();
    scan();
  }
  function disableReveal() {
    html.classList.remove('fx-ready');
    if (rv.io) { rv.io.disconnect(); rv.io = null; }
    rv.observed.clear();
    rv.queue = [];
    stopMO();
    Array.prototype.forEach.call(doc.querySelectorAll('[data-reveal]'), markRevealed);
  }
  function markRevealed(n) {
    if (n._fxT) { clearTimeout(n._fxT); n._fxT = 0; }
    n.classList.remove('is-revealing');
    n.classList.add('is-revealed');
  }
  function prepare(n) {
    var d = parseFloat(n.getAttribute('data-reveal-delay'));
    d = isFinite(d) && d > 0 ? Math.min(d, 3) : 0;
    n.style.setProperty('--reveal-delay', d + 's');
    if (n.getAttribute('data-reveal') === 'stagger') {
      var i = 0;
      Array.prototype.forEach.call(n.children, function (ch) {
        if (ch.hasAttribute('data-reveal')) return;
        ch.style.setProperty('--reveal-delay', (d + Math.min(i, 14) * 0.08).toFixed(2) + 's');
        i++;
      });
    }
  }
  function scan() {
    if (!revealOn() || !rv.io) return;
    rv.observed.forEach(function (n) { if (!n.isConnected) { rv.io.unobserve(n); rv.observed.delete(n); } });
    Array.prototype.forEach.call(doc.querySelectorAll('[data-reveal]'), function (n) {
      if (rv.observed.has(n) || n.classList.contains('is-revealed') || n.classList.contains('is-revealing')) return;
      prepare(n);
      rv.observed.add(n);
      rv.io.observe(n);
    });
  }
  function scheduleScan() {
    if (rv.scanTimer) return;
    rv.scanTimer = setTimeout(function () { rv.scanTimer = 0; scan(); }, 60);
  }
  function onIntersect(entries) {
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      var n = en.target;
      if (rv.io) rv.io.unobserve(n);
      rv.observed.delete(n);
      if (L.intro.done) reveal(n); else rv.queue.push(n);
    });
  }
  function flushQueue() {
    var q = rv.queue; rv.queue = [];
    q.sort(function (a, b) { return (a.compareDocumentPosition(b) & 4) ? -1 : 1; });
    q.forEach(function (n, i) {
      if (!n.isConnected) return;
      if (!n.hasAttribute('data-reveal-delay') && n.getAttribute('data-reveal') !== 'stagger') n.style.setProperty('--reveal-delay', (Math.min(i, 8) * 0.07).toFixed(2) + 's');
      reveal(n);
    });
  }
  function staggerDuration(n) {
    var mx = 0, d = DUR[n.getAttribute('data-reveal-child')] || DUR.rise;
    Array.prototype.forEach.call(n.children, function (ch) {
      if (ch.hasAttribute('data-reveal')) return;
      var v = parseFloat(ch.style.getPropertyValue('--reveal-delay')) || 0;
      if (v > mx) mx = v;
    });
    return mx + d;
  }
  function reveal(n) {
    if (!n || n.classList.contains('is-revealed') || n.classList.contains('is-revealing')) return;
    if (!revealOn()) { markRevealed(n); return; }
    var type = revealType(n);
    var delay = parseFloat(n.style.getPropertyValue('--reveal-delay')) || 0;
    var total = type === 'stagger' ? staggerDuration(n) : DUR[type] + delay;
    n.classList.add('is-revealing');
    n._fxT = setTimeout(function () { n._fxT = 0; markRevealed(n); }, Math.ceil(total * 1000) + 80);
  }
  function startMO() {
    if (rv.mo || !win.MutationObserver) return;
    rv.mo = new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var m = muts[i];
        if (m.type === 'attributes') { scheduleScan(); return; }
        var add = m.addedNodes;
        for (var j = 0; j < add.length; j++) {
          var n = add[j];
          if (n.nodeType === 1 && (n.hasAttribute('data-reveal') || (n.firstElementChild && n.querySelector('[data-reveal]')))) { scheduleScan(); return; }
        }
      }
    });
    rv.mo.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-reveal'] });
  }
  function stopMO() { if (rv.mo) { rv.mo.disconnect(); rv.mo = null; } }
  /* Фокус с клавиатуры на ещё не показанном элементе — показываем сразу */
  function onFocusIn(e) {
    if (!revealOn()) return;
    var n = e.target;
    while (n && n.closest) {
      var r = n.closest('[data-reveal]:not(.is-revealed):not(.is-revealing)');
      if (!r) break;
      if (rv.io) rv.io.unobserve(r);
      rv.observed.delete(r);
      r.style.setProperty('--reveal-delay', '0s');
      reveal(r);
      n = r.parentElement;
    }
  }

  /* =================================================================
     5. Кнопки: точка «пенной» заливки (--x/--y) и магнитное притяжение
     ================================================================= */
  var canTranslate = !!(win.CSS && CSS.supports && CSS.supports('translate', '1px 1px'));
  var mag = { map: new Map(), current: null, running: false };
  function magAllowed() { return canTranslate && motionOn() && finePointer(); }

  function setBtnOrigin(btn, e) {
    var r = btn.getBoundingClientRect();
    btn.style.setProperty('--x', Math.round(e.clientX - r.left) + 'px');
    btn.style.setProperty('--y', Math.round(e.clientY - r.top) + 'px');
  }
  function magTarget(n, tx, ty) {
    var s = mag.map.get(n);
    if (!s) { s = { x: 0, y: 0, tx: 0, ty: 0 }; mag.map.set(n, s); }
    s.tx = tx; s.ty = ty;
    if (!mag.running) { mag.running = true; raf(magLoop); }
  }
  function magLoop() {
    mag.map.forEach(function (s, n) {
      s.x += (s.tx - s.x) * 0.16;
      s.y += (s.ty - s.y) * 0.16;
      var settled = Math.abs(s.tx - s.x) < 0.05 && Math.abs(s.ty - s.y) < 0.05;
      if (settled && s.tx === 0 && s.ty === 0) { n.style.translate = ''; mag.map.delete(n); return; }
      n.style.translate = s.x.toFixed(2) + 'px ' + s.y.toFixed(2) + 'px';
    });
    if (mag.map.size) raf(magLoop); else mag.running = false;
  }
  function magReleaseAll(immediate) {
    mag.current = null;
    mag.map.forEach(function (s, n) {
      if (immediate) { n.style.translate = ''; mag.map.delete(n); } else { s.tx = 0; s.ty = 0; }
    });
    if (!immediate && mag.map.size && !mag.running) { mag.running = true; raf(magLoop); }
  }
  function magMove(e) {
    var m = e.target && e.target.closest ? e.target.closest('.btn--lg, [data-magnetic]') : null;
    if (m && m.closest('.l-modal, .fx-a11y')) m = null;
    if (m !== mag.current) { if (mag.current) magTarget(mag.current, 0, 0); mag.current = m; }
    if (!m) return;
    var r = m.getBoundingClientRect();
    var k = parseFloat(m.getAttribute('data-magnetic'));
    if (!isFinite(k) || k <= 0) k = 0.25;
    var dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    magTarget(m, clamp(dx * k, -12, 12), clamp(dy * k * 1.2, -10, 10));
  }

  /* =================================================================
     6. Курсор: точка + пузырь, подпись data-cursor, следы лапок
     ================================================================= */
  var NATIVE_SEL = 'input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="color"]):not([type="file"]):not([type="image"]), textarea, select, [contenteditable]:not([contenteditable="false"])';
  var INTER_SEL = 'a[href], button, [role="button"], [role="tab"], [role="switch"], [role="slider"], [role="option"], label, summary, input[type="checkbox"], input[type="radio"], input[type="range"], input[type="button"], input[type="submit"], .chip, [tabindex]:not([tabindex="-1"])';
  /* собственный рисунок лапки: подушечка и четыре пальчика (смотрит вверх) */
  var PAW_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 13.2c-2.9 0-5.6 2.6-5.6 5.1 0 1.7 1.3 2.4 2.7 2.4 1.1 0 1.9-.5 2.9-.5s1.8.5 2.9.5c1.4 0 2.7-.7 2.7-2.4 0-2.5-2.7-5.1-5.6-5.1z"/><ellipse cx="5.9" cy="10.6" rx="1.9" ry="2.4" transform="rotate(-22 5.9 10.6)"/><ellipse cx="9.5" cy="6.6" rx="2" ry="2.6" transform="rotate(-8 9.5 6.6)"/><ellipse cx="14.5" cy="6.6" rx="2" ry="2.6" transform="rotate(8 14.5 6.6)"/><ellipse cx="18.1" cy="10.6" rx="1.9" ry="2.4" transform="rotate(22 18.1 10.6)"/></svg>';
  var cur = null;

  function cursorAllowed() { return motionOn() && finePointer() && !a11y.contrast && !html.classList.contains('a11y-contrast') && !L.preview; }
  function updateCursor() { if (cursorAllowed()) enableCursor(); else disableCursor(); }
  function enableCursor() {
    if (cur || !doc.body) return;
    var root = el('div', 'fx-cursor', '<div class="fx-cursor__ring"><div class="fx-cursor__scale"><span class="fx-cursor__film"></span></div><span class="fx-cursor__label"></span></div><div class="fx-cursor__dot"></div>');
    root.setAttribute('aria-hidden', 'true');
    var paws = el('div', 'fx-paws'); paws.setAttribute('aria-hidden', 'true');
    doc.body.appendChild(paws);
    doc.body.appendChild(root);
    cur = {
      root: root, ring: root.querySelector('.fx-cursor__ring'), dot: root.querySelector('.fx-cursor__dot'), label: root.querySelector('.fx-cursor__label'),
      paws: paws, pool: [], poolIdx: 0, side: 1, lastPaw: 0, lastX: 0, lastY: 0, lastT: 0,
      x: -100, y: -100, rx: -100, ry: -100, visible: false, running: false, scrollTick: false
    };
    html.classList.add('fx-has-cursor');
  }
  function disableCursor() {
    if (!cur) return;
    cur.root.remove(); cur.paws.remove();
    cur = null;
    html.classList.remove('fx-has-cursor');
  }
  function curShow(v) {
    if (!cur || cur.visible === v) return;
    cur.visible = v;
    cur.root.classList.toggle('is-visible', v);
  }
  function curKick() { if (cur && !cur.running) { cur.running = true; raf(curLoop); } }
  function curLoop() {
    var c = cur;
    if (!c) return;
    c.rx += (c.x - c.rx) * 0.2;
    c.ry += (c.y - c.ry) * 0.2;
    c.ring.style.transform = 'translate3d(' + c.rx.toFixed(2) + 'px,' + c.ry.toFixed(2) + 'px,0)';
    if (Math.abs(c.x - c.rx) < 0.1 && Math.abs(c.y - c.ry) < 0.1) { c.running = false; return; }
    raf(curLoop);
  }
  function curMove(e) {
    var c = cur;
    if (!c) return;
    if (e.pointerType && e.pointerType !== 'mouse') { curShow(false); return; }
    c.x = e.clientX; c.y = e.clientY;
    c.dot.style.transform = 'translate3d(' + c.x + 'px,' + c.y + 'px,0)';
    if (!c.visible) { c.rx = c.x; c.ry = c.y; curHover(e.target); curShow(true); }
    curPaw(e);
    curKick();
  }
  function curHover(t) {
    var c = cur;
    if (!c || !t || t.nodeType !== 1) return;
    if (t.tagName === 'IFRAME') { curShow(false); return; }
    var native = !!t.closest(NATIVE_SEL);
    var lab = t.closest('[data-cursor]');
    var text = lab ? (lab.getAttribute('data-cursor') || '').trim() : '';
    var inter = !!lab || !!t.closest(INTER_SEL);
    c.root.classList.toggle('is-native', native);
    c.root.classList.toggle('is-hover', inter && !native);
    c.root.classList.toggle('is-label', !!text && !native);
    if (text && c.label.textContent !== text) c.label.textContent = text;
  }
  function curPaw(e) {
    var c = cur, t = now();
    var dt = t - (c.lastT || t), dx = e.clientX - c.lastX, dy = e.clientY - c.lastY;
    c.lastT = t; c.lastX = e.clientX; c.lastY = e.clientY;
    if (!dt || dt > 120) return;
    var speed = Math.sqrt(dx * dx + dy * dy) / dt; /* пикс/мс */
    if (speed < 1.5 || t - c.lastPaw < 150) return;
    c.lastPaw = t;
    spawnPaw(e.clientX, e.clientY, Math.atan2(dy, dx));
  }
  function spawnPaw(x, y, ang) {
    var c = cur;
    if (!c) return;
    var p = c.pool[c.poolIdx];
    if (!p) { p = el('span', 'fx-paw', PAW_SVG); c.paws.appendChild(p); c.pool[c.poolIdx] = p; }
    c.poolIdx = (c.poolIdx + 1) % 10;
    c.side = -c.side;
    var px = x + Math.cos(ang + Math.PI / 2) * 7 * c.side - Math.cos(ang) * 14;
    var py = y + Math.sin(ang + Math.PI / 2) * 7 * c.side - Math.sin(ang) * 14;
    var base = 'translate3d(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px,0) rotate(' + (ang * 180 / Math.PI + 90).toFixed(1) + 'deg)';
    if (p.animate) {
      if (p._a) p._a.cancel();
      p._a = p.animate([
        { opacity: 0, transform: base + ' scale(.5)' },
        { opacity: 0.5, transform: base + ' scale(1)', offset: 0.14 },
        { opacity: 0, transform: base + ' scale(.94)' }
      ], { duration: 1100, easing: 'ease-out', fill: 'forwards' });
    }
  }
  function curScrollCheck() {
    if (!cur || !cur.visible || cur.scrollTick) return;
    cur.scrollTick = true;
    raf(function () {
      if (!cur) return;
      cur.scrollTick = false;
      var t = doc.elementFromPoint(cur.x, cur.y);
      if (t) curHover(t);
    });
  }

  /* =================================================================
     7. Панель «Удобное чтение»
     ================================================================= */
  var panel = null, panelOpen = false, panelReturn = null, panelClosedAt = -1e9;

  function buildPanel() {
    if (panel) return panel;
    var ex = doc.getElementById('fx-a11y');
    if (ex) ex.remove();
    panel = el('div', 'fx-a11y');
    panel.id = 'fx-a11y';
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'false');
    panel.setAttribute('aria-labelledby', 'fx-a11y-title');
    panel.setAttribute('data-lenis-prevent', '');
    panel.innerHTML =
      '<div class="fx-a11y__head">' +
        '<h2 class="fx-a11y__title" id="fx-a11y-title">Удобное чтение</h2>' +
        '<button type="button" class="fx-a11y__close" aria-label="Закрыть">' + L.icon('x') + '</button>' +
      '</div>' +
      '<fieldset class="fx-a11y__group">' +
        '<legend class="fx-a11y__legend">Размер текста</legend>' +
        '<div class="fx-a11y__seg">' +
          '<label class="fx-a11y__opt"><input type="radio" name="fx-a11y-font" value="normal"><span><b aria-hidden="true">А</b>Обычный</span></label>' +
          '<label class="fx-a11y__opt"><input type="radio" name="fx-a11y-font" value="lg"><span><b aria-hidden="true">А</b>Крупный</span></label>' +
          '<label class="fx-a11y__opt"><input type="radio" name="fx-a11y-font" value="xl"><span><b aria-hidden="true">А</b>Очень крупный</span></label>' +
        '</div>' +
      '</fieldset>' +
      '<button type="button" class="fx-a11y__switch" role="switch" aria-checked="false" data-key="contrast" aria-labelledby="fx-a11y-c-t" aria-describedby="fx-a11y-c-h">' +
        '<span class="fx-a11y__sw-text"><span class="fx-a11y__sw-title" id="fx-a11y-c-t">Высокий контраст</span><span class="fx-a11y__sw-hint" id="fx-a11y-c-h">Чёрный текст на белом фоне</span></span>' +
        '<span class="fx-switch" aria-hidden="true"></span>' +
      '</button>' +
      '<button type="button" class="fx-a11y__switch" role="switch" aria-checked="true" data-key="motion" aria-labelledby="fx-a11y-m-t" aria-describedby="fx-a11y-m-h">' +
        '<span class="fx-a11y__sw-text"><span class="fx-a11y__sw-title" id="fx-a11y-m-t">Анимации</span><span class="fx-a11y__sw-hint" id="fx-a11y-m-h">Плавная прокрутка, пузыри и движение</span></span>' +
        '<span class="fx-switch" aria-hidden="true"></span>' +
      '</button>' +
      '<div class="fx-a11y__foot">' +
        '<p class="fx-a11y__note">Настройки сохранятся на этом устройстве.</p>' +
        '<button type="button" class="btn btn--ghost btn--sm fx-a11y__reset">Сбросить</button>' +
      '</div>';
    doc.body.appendChild(panel);

    panel.querySelector('.fx-a11y__close').addEventListener('click', function () { closePanel(true); });
    Array.prototype.forEach.call(panel.querySelectorAll('input[name="fx-a11y-font"]'), function (r) {
      r.addEventListener('change', function () { if (r.checked) setA11y({ font: r.value }); });
    });
    Array.prototype.forEach.call(panel.querySelectorAll('.fx-a11y__switch'), function (b) {
      b.addEventListener('click', function () {
        if (b.disabled) return;
        var key = b.getAttribute('data-key'), p = {};
        p[key] = !a11y[key];
        setA11y(p);
      });
    });
    panel.querySelector('.fx-a11y__reset').addEventListener('click', function () {
      setA11y({ font: A11Y_DEF.font, contrast: A11Y_DEF.contrast, motion: A11Y_DEF.motion });
      var c = panel.querySelector('input[value="normal"]');
      if (c) c.focus({ preventScroll: true });
    });
    panel.addEventListener('focusout', function (e) {
      if (panelOpen && e.relatedTarget && !panel.contains(e.relatedTarget)) closePanel(false);
    });
    return panel;
  }
  function syncPanel() {
    if (!panel) return;
    Array.prototype.forEach.call(panel.querySelectorAll('input[name="fx-a11y-font"]'), function (r) { r.checked = r.value === a11y.font; });
    var c = panel.querySelector('[data-key="contrast"]');
    c.setAttribute('aria-checked', a11y.contrast ? 'true' : 'false');
    var m = panel.querySelector('[data-key="motion"]'), os = osReducedMotion();
    m.disabled = os;
    m.setAttribute('aria-checked', (!os && a11y.motion) ? 'true' : 'false');
    panel.querySelector('#fx-a11y-m-h').textContent = os ? 'Отключены настройками устройства' : 'Плавная прокрутка, пузыри и движение';
  }
  function setExpanded(open) {
    Array.prototype.forEach.call(doc.querySelectorAll('[aria-controls="fx-a11y"]'), function (b) { b.setAttribute('aria-expanded', open ? 'true' : 'false'); });
  }
  function openPanel() {
    buildPanel();
    panelReturn = doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : null;
    syncPanel();
    panel.hidden = false;
    void panel.offsetWidth;
    panel.classList.add('is-open');
    panelOpen = true;
    html.classList.add('a11y-panel-open');
    setExpanded(true);
    doc.addEventListener('keydown', onPanelKey, true);
    doc.addEventListener('pointerdown', onPanelOutside, true);
    var first = panel.querySelector('input[name="fx-a11y-font"]:checked') || panel.querySelector('input, button');
    setTimeout(function () { if (panelOpen && first) first.focus({ preventScroll: true }); }, 40);
    L.emit('a11y:panel', { open: true });
  }
  function closePanel(returnFocus) {
    if (!panelOpen) return;
    panelOpen = false;
    panelClosedAt = now();
    panel.classList.remove('is-open');
    html.classList.remove('a11y-panel-open');
    setExpanded(false);
    doc.removeEventListener('keydown', onPanelKey, true);
    doc.removeEventListener('pointerdown', onPanelOutside, true);
    var p = panel;
    setTimeout(function () { if (!panelOpen) p.hidden = true; }, motionOn() ? 320 : 0);
    if (returnFocus && panelReturn && panelReturn.isConnected && panelReturn.focus) {
      try { panelReturn.focus({ preventScroll: true }); } catch (e) { /* элемент исчез */ }
    }
    panelReturn = null;
    L.emit('a11y:panel', { open: false });
  }
  function togglePanel() {
    if (panelOpen) { closePanel(true); return; }
    if (now() - panelClosedAt < 350) return; /* тот же клик, что закрыл панель снаружи */
    openPanel();
  }
  function onPanelKey(e) {
    if (e.key === 'Escape' && panelOpen) { e.preventDefault(); e.stopPropagation(); closePanel(true); }
  }
  function onPanelOutside(e) {
    if (panelOpen && panel && !panel.contains(e.target)) closePanel(false);
  }
  L.on('a11y:toggle', togglePanel);

  /* =================================================================
     8. Кнопка «Наверх» и полоса прогресса
     ================================================================= */
  var progBar = null, topBtn = null, topRing = null, topVisible = false, scrollTicking = false;

  function buildProgress() {
    var ex = doc.querySelector('.fx-progress');
    if (ex) { progBar = ex.querySelector('.fx-progress__bar'); return; }
    var w = el('div', 'fx-progress', '<div class="fx-progress__bar"></div>');
    w.setAttribute('aria-hidden', 'true');
    doc.body.appendChild(w);
    progBar = w.firstChild;
  }
  function buildTop() {
    var ex = doc.querySelector('.fx-top');
    if (ex) { topBtn = ex; topRing = ex.querySelector('.fx-top__progress'); return; }
    var b = el('button', 'fx-top',
      '<svg class="fx-top__ring" viewBox="0 0 56 56" aria-hidden="true" focusable="false">' +
        '<defs><linearGradient id="fx-top-film" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0" class="fx-top__s1"/><stop offset=".38" class="fx-top__s2"/><stop offset=".7" class="fx-top__s3"/><stop offset="1" class="fx-top__s4"/>' +
        '</linearGradient></defs>' +
        '<circle class="fx-top__track" cx="28" cy="28" r="26"/>' +
        '<circle class="fx-top__progress" cx="28" cy="28" r="26" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/>' +
      '</svg>' + L.icon('arrow-up'));
    b.type = 'button';
    b.setAttribute('aria-label', 'Наверх');
    b.addEventListener('click', function () {
      L.scrollTo('#top');
      var m = doc.getElementById('main');
      if (m) { try { m.focus({ preventScroll: true }); } catch (e) { /* нет фокуса */ } }
    });
    doc.body.appendChild(b);
    topBtn = b;
    topRing = b.querySelector('.fx-top__progress');
  }
  function onScroll() {
    if (scrollTicking) return;
    scrollTicking = true;
    raf(updateScrollUI);
  }
  function updateScrollUI() {
    scrollTicking = false;
    var y = win.pageYOffset || html.scrollTop || 0;
    var max = Math.max(1, (html.scrollHeight || doc.body.scrollHeight) - win.innerHeight);
    var p = clamp(y / max, 0, 1);
    if (progBar) progBar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
    if (topBtn) {
      if (topRing) topRing.style.strokeDashoffset = (100 - p * 100).toFixed(2);
      var show = y > win.innerHeight * 2;
      if (show !== topVisible) { topVisible = show; topBtn.classList.toggle('is-visible', show); }
    }
    curScrollCheck();
  }

  /* =================================================================
     9. Общие обработчики
     ================================================================= */
  function onPointerOver(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var b = t.closest('.btn');
    if (b && !(e.relatedTarget && b.contains(e.relatedTarget))) setBtnOrigin(b, e);
    if (cur && (!e.pointerType || e.pointerType === 'mouse')) curHover(t);
  }
  function onPointerOut(e) {
    var t = e.target;
    if (t && t.closest) {
      var b = t.closest('.btn');
      if (b && !(e.relatedTarget && b.contains(e.relatedTarget))) setBtnOrigin(b, e);
    }
    if (!e.relatedTarget) { /* курсор ушёл за пределы окна */
      if (cur) curShow(false);
      if (mag.current) { magTarget(mag.current, 0, 0); mag.current = null; }
    }
  }
  function onPointerDown(e) {
    var t = e.target;
    if (t && t.closest) { var b = t.closest('.btn'); if (b) setBtnOrigin(b, e); }
    if (cur && e.pointerType === 'mouse') cur.root.classList.add('is-down');
    if (cur && e.pointerType && e.pointerType !== 'mouse') curShow(false);
  }
  function onPointerUp() { if (cur) cur.root.classList.remove('is-down'); }
  function onPointerMove(e) {
    if (cur) curMove(e);
    if ((!e.pointerType || e.pointerType === 'mouse') && magAllowed()) magMove(e);
  }

  function setupMotion() {
    if (motionOn()) enableReveal();
    else { disableReveal(); magReleaseAll(true); }
    if (motionOn() && finePointer() && !L.preview) enableLenis(); else disableLenis();
    updateCursor();
  }
  function onMotionChange() {
    setupMotion();
    syncPanel();
    refreshLayout();
  }

  var inited = false;
  function bindGlobal() {
    win.addEventListener('scroll', onScroll, { passive: true });
    win.addEventListener('resize', onScroll, { passive: true });
    doc.addEventListener('pointerover', onPointerOver, { passive: true });
    doc.addEventListener('pointerout', onPointerOut, { passive: true });
    doc.addEventListener('pointerdown', onPointerDown, { passive: true });
    doc.addEventListener('pointerup', onPointerUp, { passive: true });
    doc.addEventListener('pointermove', onPointerMove, { passive: true });
    doc.addEventListener('focusin', onFocusIn, true);
    win.addEventListener('blur', function () { if (cur) curShow(false); });
    L.on('sections:rendered', function () { scan(); });
    L.on('motion:change', onMotionChange);
    if (win.matchMedia) {
      var fine = win.matchMedia('(hover: hover) and (pointer: fine)');
      var onFine = function () { setupMotion(); };
      if (fine.addEventListener) fine.addEventListener('change', onFine); else if (fine.addListener) fine.addListener(onFine);
    }
  }

  function init() {
    if (inited) { update(); return; }
    inited = true;
    preOnInit();
    buildProgress();
    buildTop();
    bindGlobal();
    setupMotion();
    updateScrollUI();
    refreshLayout();
  }
  function update() { scheduleScan(); }

  L.module('fx', { init: init, update: update });
})();
