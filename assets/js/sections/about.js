/* =====================================================================
   ЛиЛу — «Пенная лента» (секция marquee) и «О мастере» (секция about).
   Агент №3.

   marquee: волнистая лента фирменного цвета, по которой бегут услуги.
            Скорость и наклон текста зависят от скорости прокрутки
            (как шерсть на ветру от фена), при прокрутке вверх лента
            разворачивается, при наведении — плавно останавливается.
   about:   фото мастера в «дышащей» пенной маске с радужной плёнкой,
            подпись с лентой-бантиком, которая прорисовывается сама,
            факты — бирки на провисающей ленте: падают, раскачиваются
            и отзываются на движение курсора, цифры считаются от нуля.
   ===================================================================== */
(function () {
  'use strict';
  var L = window.Lilu;
  if (!L) return;
  var esc = L.esc;

  /* ------------------------------------------------------------------
     Общие помощники
     ------------------------------------------------------------------ */
  function hasIcon(name) { return !!(window.LILU_ICONS && window.LILU_ICONS[name]); }

  /* Один раз вызвать fn, когда узел заметно показался на экране */
  function onceVisible(node, fn, opts) {
    if (!('IntersectionObserver' in window)) { fn(); return function () {}; }
    var done = false;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting && !done) { done = true; io.disconnect(); fn(); }
      });
    }, opts || { threshold: 0.35, rootMargin: '0px 0px -8% 0px' });
    io.observe(node);
    return function () { io.disconnect(); };
  }

  /* «4,7» → {prefix:'', value:4.7, decimals:1, sep:',', suffix:''}; «10+» → суффикс «+» */
  function parseNum(str) {
    var s = String(str == null ? '' : str).trim();
    var m = s.match(/^([^\d]*?)(\d[\d\s  ]*(?:[.,]\d+)?)(.*)$/);
    if (!m) return null;
    var raw = m[2].replace(/[\s  ]+$/, '');
    var dec = raw.match(/[.,](\d+)$/);
    var intPart = dec ? raw.slice(0, raw.length - dec[0].length) : raw;
    var value = parseFloat(intPart.replace(/[\s  ]/g, '') + (dec ? '.' + dec[1] : ''));
    if (!isFinite(value)) return null;
    return {
      prefix: m[1],
      suffix: m[2].slice(raw.length) + m[3],
      value: value,
      decimals: dec ? dec[1].length : 0,
      sep: dec ? dec[0].charAt(0) : ',',
      grouped: /[\s  ]/.test(intPart)
    };
  }
  function fmtNum(p, v) {
    var parts = Math.max(0, v).toFixed(p.decimals).split('.');
    var int = parts[0];
    if (p.grouped || int.length > 4) int = int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return p.prefix + int + (p.decimals ? p.sep + parts[1] : '') + p.suffix;
  }

  /* ==================================================================
     1. ПЕННАЯ ЛЕНТА (marquee)
     ================================================================== */
  function sepHtml(i) {
    return '<span class="marquee__sep">' +
      '<span class="marquee__sep-reg">' + L.icon(i % 2 ? 'paw-print' : 'bubbles') + '</span>' +
      '<span class="marquee__sep-ny">' + L.icon('snowflake') + '</span>' +
    '</span>';
  }

  L.section('marquee', {
    className: 'marquee',
    render: function (c) {
      var items = ((c.marquee && c.marquee.items) || [])
        .map(function (s) { return String(s == null ? '' : s).trim(); })
        .filter(Boolean);
      if (!items.length) return false;
      var group = items.map(function (t, i) {
        return '<span class="marquee__item">' + esc(t) + '</span>' + sepHtml(i);
      }).join('');
      return '' +
        '<div class="marquee__band">' +
          '<span class="marquee__wave marquee__wave--top" aria-hidden="true"></span>' +
          '<div class="marquee__body">' +
            '<ul class="visually-hidden" aria-label="Услуги салона">' +
              items.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') +
            '</ul>' +
            '<div class="marquee__viewport" aria-hidden="true">' +
              '<div class="marquee__track"><div class="marquee__group">' + group + '</div></div>' +
            '</div>' +
          '</div>' +
          '<span class="marquee__wave marquee__wave--bottom" aria-hidden="true"></span>' +
        '</div>';
    },

    init: function (el) {
      var st = el.__liluMarquee = { raf: 0, offs: [], running: false, visible: false };
      var band = el.querySelector('.marquee__band');
      var viewport = el.querySelector('.marquee__viewport');
      var track = el.querySelector('.marquee__track');
      var group = el.querySelector('.marquee__group');
      if (!band || !viewport || !track || !group) return;

      var x = 0, groupW = 0, dir = 1, dirS = 1, vel = 0, velTarget = 0, skew = 0, hover = 1;
      var lastY = window.scrollY, lastScrollT = 0, lastT = 0;

      function baseSpeed() { return window.innerWidth < 700 ? 34 : 48; } /* пикс./с */

      function clearClones() {
        while (track.children.length > 1) track.removeChild(track.lastChild);
      }
      function measure() {
        if (!L.motion.ok) return;
        clearClones();
        groupW = group.getBoundingClientRect().width;
        if (!groupW) return;
        var need = Math.ceil((viewport.clientWidth || window.innerWidth) / groupW) + 1;
        for (var i = 0; i < need; i++) track.appendChild(group.cloneNode(true));
        x = x % groupW;
        if (x > 0) x -= groupW;
      }

      function frame(now) {
        st.raf = 0;
        if (!st.running) return;
        var dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 0.016;
        lastT = now;
        if (now - lastScrollT > 90) velTarget *= Math.pow(0.02, dt);      /* затухание после остановки прокрутки */
        vel += (velTarget - vel) * Math.min(1, dt * 7);
        hover += ((st.hovered ? 0 : 1) - hover) * Math.min(1, dt * 5);
        dirS += (dir - dirS) * Math.min(1, dt * 4);                        /* плавный разворот */
        var speed = (baseSpeed() + Math.min(Math.abs(vel), 3200) * 0.24) * hover;
        x -= dirS * speed * dt;
        if (groupW > 0) {
          while (x <= -groupW) x += groupW;
          while (x > 0) x -= groupW;
        }
        var skewTarget = L.clamp(vel * 0.0042, -9, 9) * hover;            /* буквы «клонятся» по ветру */
        skew += (skewTarget - skew) * Math.min(1, dt * 9);
        track.style.transform = 'translate3d(' + x.toFixed(2) + 'px,0,0) skewX(' + skew.toFixed(2) + 'deg)';
        st.raf = requestAnimationFrame(frame);
      }
      function start() {
        if (st.running || !L.motion.ok || document.hidden) return;
        st.running = true; lastT = 0;
        st.raf = requestAnimationFrame(frame);
      }
      function stop() {
        st.running = false;
        if (st.raf) cancelAnimationFrame(st.raf);
        st.raf = 0;
      }

      function onScroll() {
        var now = performance.now(), y = window.scrollY;
        var dtS = lastScrollT ? Math.max(8, now - lastScrollT) : 16;
        var v = ((y - lastY) / dtS) * 1000;
        if (Math.abs(y - lastY) > 2) dir = y > lastY ? 1 : -1;            /* прокрутка вверх разворачивает ленту */
        if (now - lastScrollT > 250) v *= 0.3;                             /* первый толчок после паузы — мягче */
        v = L.clamp(v, -5000, 5000);                                       /* прыжок по якорю — не ураган */
        velTarget = velTarget * 0.4 + v * 0.6;
        lastY = y; lastScrollT = now;
      }
      function onEnter(e) { if (!e || e.pointerType === 'mouse') st.hovered = true; }
      function onLeave() { st.hovered = false; }
      function onVis() { if (document.hidden) stop(); else if (st.visible) start(); }

      function apply() {
        if (L.motion.ok) {
          el.classList.remove('marquee--static');
          measure();
          if (st.visible) start();
        } else {
          stop();
          el.classList.add('marquee--static');
          clearClones();
          track.style.transform = '';
        }
      }

      window.addEventListener('scroll', onScroll, { passive: true });
      band.addEventListener('pointerenter', onEnter);
      band.addEventListener('pointerleave', onLeave);
      document.addEventListener('visibilitychange', onVis);
      st.offs.push(function () {
        window.removeEventListener('scroll', onScroll);
        band.removeEventListener('pointerenter', onEnter);
        band.removeEventListener('pointerleave', onLeave);
        document.removeEventListener('visibilitychange', onVis);
      });

      st.offs.push(L.observe(el, function (vis) {
        st.visible = vis;
        el.classList.toggle('is-paused', !vis);
        if (vis) start(); else stop();
      }, { rootMargin: '80px' }));

      if ('ResizeObserver' in window) {
        var rt = 0, lastW = 0;
        var ro = new ResizeObserver(function () {
          var w = viewport.clientWidth;
          if (w === lastW) return;
          lastW = w;
          clearTimeout(rt); rt = setTimeout(measure, 120);
        });
        ro.observe(viewport);
        st.offs.push(function () { ro.disconnect(); clearTimeout(rt); });
      }
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (el.__liluMarquee === st) measure(); });

      st.offs.push(L.on('motion:change', apply));
      apply();
    },

    destroy: function (el) {
      var st = el.__liluMarquee;
      if (!st) return;
      st.running = false;
      if (st.raf) cancelAnimationFrame(st.raf);
      st.offs.forEach(function (off) { try { off(); } catch (e) {} });
      el.classList.remove('marquee--static', 'is-paused');
      el.__liluMarquee = null;
    }
  });

  /* ==================================================================
     2. О МАСТЕРЕ (about)
     ================================================================== */
  var ICON_ANIM = {
    scissors: 'snip', bow: 'sway', ribbon: 'sway', gift: 'sway',
    'hand-heart': 'beat', heart: 'beat', 'heart-handshake': 'beat',
    'message-circle': 'talk', 'message-square-heart': 'talk', 'message-square-text': 'talk',
    sparkles: 'twinkle', sparkle: 'twinkle', star: 'twinkle', 'wand-sparkles': 'twinkle',
    bath: 'bob', 'shower-head': 'bob', droplets: 'bob', comb: 'snip', hairdryer: 'talk', dog: 'bob', cat: 'bob', 'paw-print': 'bob'
  };

  /* Пузыри вокруг фото: размер, позиция, длительность всплытия */
  var BUBBLES = [
    { s: '3.4rem', x: '-6%', y: '8%', d: '7.5s', l: '-1s' },
    { s: '1.5rem', x: '4%', y: '-4%', d: '6s', l: '-3s' },
    { s: '2.3rem', x: '88%', y: '70%', d: '8.5s', l: '-2s' },
    { s: '1.1rem', x: '96%', y: '58%', d: '5.5s', l: '-4s' },
    { s: '1.8rem', x: '78%', y: '-3%', d: '9s', l: '-5s' }
  ];

  function signHtml(name) {
    return '' +
      '<p class="about__sign">' +
        '<span class="about__sign-name">' + esc(name) +
          '<svg class="about__sign-swoosh" viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden="true" focusable="false">' +
            '<path pathLength="1" d="M2 15C40 37 118 41 168 27C183 23 193 19 199 15"/>' +
          '</svg>' +
          '<svg class="about__sign-bow" viewBox="0 0 80 80" aria-hidden="true" focusable="false">' +
            '<path class="b1" pathLength="1" d="M40 30C26 8 6 14 12 30C16 40 30 38 40 30"/>' +
            '<path class="b2" pathLength="1" d="M40 30C54 8 74 14 68 30C64 40 50 38 40 30"/>' +
            '<path class="b3" pathLength="1" d="M40 30C36 44 30 58 20 72"/>' +
            '<path class="b4" pathLength="1" d="M40 30C44 44 52 56 62 70"/>' +
            '<circle class="about__sign-knot" cx="40" cy="30" r="4.6"/>' +
          '</svg>' +
        '</span>' +
      '</p>';
  }

  function factsHtml(facts) {
    return '' +
      '<div class="about__facts">' +
        '<svg class="about__rope" aria-hidden="true" focusable="false"></svg>' +
        '<ul class="about__tags" role="list">' +
          facts.map(function (f, i) {
            var value = String(f.value == null ? '' : f.value).trim();
            return '<li class="about__tag" style="--i:' + i + '" data-value="' + esc(value) + '">' +
              '<span class="about__tag-card">' +
                (value ? '<span class="about__tag-num" aria-hidden="true">' + esc(value) + '</span><span class="visually-hidden">' + esc(value) + ' </span>' : '') +
                (f.label ? '<span class="about__tag-label">' + esc(f.label) + '</span>' : '') +
              '</span>' +
            '</li>';
          }).join('') +
        '</ul>' +
      '</div>';
  }

  function valuesHtml(values) {
    return '' +
      '<ul class="about__values" role="list" data-reveal="stagger">' +
        values.map(function (v) {
          var icon = v.icon && hasIcon(v.icon) ? v.icon : 'sparkles';
          return '<li class="about__value" data-anim="' + (ICON_ANIM[icon] || 'bob') + '">' +
            '<span class="about__vicon" aria-hidden="true">' + L.icon(icon) + '</span>' +
            '<div class="about__vbody">' +
              (v.title ? '<h3 class="about__vtitle">' + esc(v.title) + '</h3>' : '') +
              (v.text ? '<p class="about__vtext">' + esc(v.text) + '</p>' : '') +
            '</div>' +
          '</li>';
        }).join('') +
      '</ul>';
  }

  /* Лента между бирками: провисает между крючками, к краям поднимается */
  function ropePath(pts, W) {
    var f = function (n) { return Math.round(n * 10) / 10; };
    var y0 = pts[0].y;
    var all = [{ x: 0, y: y0 - 10 }].concat(pts, [{ x: W, y: y0 - 10 }]);
    var d = 'M' + f(all[0].x) + ' ' + f(all[0].y);
    for (var i = 1; i < all.length; i++) {
      var a = all[i - 1], b = all[i], dx = Math.abs(b.x - a.x);
      if (dx < 1) continue;
      var sag = Math.min(26, Math.max(5, dx * 0.12));
      d += ' Q' + f((a.x + b.x) / 2) + ' ' + f(Math.max(a.y, b.y) + sag * 2) + ' ' + f(b.x) + ' ' + f(b.y);
    }
    return d;
  }

  /* Маятник с затуханием (градусы, градусы/с) */
  var SPRING = 38, DAMP = 2.4, MAX_ANGLE = 20;

  function setupFacts(facts, st, anim) {
    var svg = facts.querySelector('.about__rope');
    st.tags = [].slice.call(facts.querySelectorAll('.about__tag')).map(function (li) {
      return { el: li, a: 0, v: 0, num: li.querySelector('.about__tag-num'), value: li.getAttribute('data-value') || '' };
    });
    if (!st.tags.length) return;

    function layout() {
      var W = facts.clientWidth, H = facts.clientHeight;
      if (!W || !H) return;
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      svg.setAttribute('width', W);
      svg.setAttribute('height', H);
      var rows = [];
      st.tags.forEach(function (t) {
        var p = { x: t.el.offsetLeft + t.el.offsetWidth / 2, y: t.el.offsetTop };
        var row = null;
        for (var i = 0; i < rows.length; i++) if (Math.abs(rows[i].y - p.y) < 10) { row = rows[i]; break; }
        if (!row) rows.push(row = { y: p.y, pts: [] });
        row.pts.push(p);
      });
      var html = '', k = 0;
      rows.forEach(function (r, ri) {
        r.pts.sort(function (a, b) { return a.x - b.x; });
        var d = ropePath(r.pts, W);
        html += '<path class="about__rope-main" pathLength="1" style="--d:' + (ri * 0.2).toFixed(2) + 's" d="' + d + '"/>';
        html += '<path class="about__rope-shine" pathLength="1" style="--d:' + (ri * 0.2).toFixed(2) + 's" d="' + d + '"/>';
        r.pts.forEach(function (p) {
          html += '<circle class="about__rope-knot" style="--k:' + k++ + '" cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="3.8"/>';
        });
      });
      svg.innerHTML = html;
    }
    st.layout = layout;
    layout();

    var raf = 0;
    if ('ResizeObserver' in window) {
      st.ro = new ResizeObserver(function () {
        if (raf) return;
        raf = requestAnimationFrame(function () { raf = 0; layout(); });
      });
      st.ro.observe(facts);
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (st.layout) layout(); });

    if (!anim) { facts.classList.add('is-in'); st.tags.forEach(function (t) { t.el.classList.add('is-in'); }); return; }

    /* Подготовка: цифры с нуля */
    st.tags.forEach(function (t) {
      var p = parseNum(t.value);
      if (t.num && p) t.num.textContent = fmtNum(p, 0);
    });

    function physStep(now) {
      st.physRaf = 0;
      var dt = Math.min(0.033, (now - (st.lastT || now)) / 1000 || 0.016);
      st.lastT = now;
      var active = false;
      st.tags.forEach(function (t) {
        var acc = -SPRING * t.a - DAMP * t.v;
        t.v += acc * dt;
        t.a += t.v * dt;
        if (t.a > MAX_ANGLE) { t.a = MAX_ANGLE; t.v *= -0.35; }
        else if (t.a < -MAX_ANGLE) { t.a = -MAX_ANGLE; t.v *= -0.35; }
        if (Math.abs(t.a) < 0.03 && Math.abs(t.v) < 0.08) { t.a = 0; t.v = 0; t.el.style.rotate = ''; }
        else { active = true; t.el.style.rotate = t.a.toFixed(3) + 'deg'; }
      });
      if (active) st.physRaf = requestAnimationFrame(physStep);
    }
    function wake() {
      if (!st.physRaf && L.motion.ok) { st.lastT = performance.now(); st.physRaf = requestAnimationFrame(physStep); }
    }
    st.wake = wake;

    function countUp(t) {
      var p = parseNum(t.value);
      if (!t.num || !p) return;
      var t0 = performance.now(), dur = 1300;
      function step(now) {
        st.rafs.delete(id);
        var k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
        t.num.textContent = k >= 1 ? t.value : fmtNum(p, p.value * e);
        if (k < 1) { id = requestAnimationFrame(step); st.rafs.add(id); }
      }
      var id = requestAnimationFrame(step);
      st.rafs.add(id);
    }

    /* Появление: лента прорисовывается, бирки падают по очереди и раскачиваются */
    st.offs.push(onceVisible(facts, function () {
      facts.classList.add('is-in');
      st.tags.forEach(function (t, i) {
        st.timers.push(setTimeout(function () {
          t.el.classList.add('is-in');
          t.a = (i % 2 ? 1 : -1) * (9 + Math.random() * 6);
          t.v = (i % 2 ? -1 : 1) * 20;
          wake();
          countUp(t);
        }, 520 + i * 150));
      });
    }));

    /* Курсор задевает бирки — они качаются в сторону движения */
    var lastPX = null;
    function onMove(e) {
      if (!L.motion.ok) return;
      var r = facts.getBoundingClientRect();
      var px = e.clientX - r.left, py = e.clientY - r.top;
      if (lastPX === null) { lastPX = px; return; }
      var dx = px - lastPX;
      lastPX = px;
      if (Math.abs(dx) < 0.6) return;
      st.tags.forEach(function (t) {
        if (!t.el.classList.contains('is-in')) return;
        var left = t.el.offsetLeft - 8, right = left + t.el.offsetWidth + 16;
        var top = t.el.offsetTop + 12, bottom = t.el.offsetTop + t.el.offsetHeight + 8;
        if (px < left || px > right || py < top || py > bottom) return;
        var lever = L.clamp((py - t.el.offsetTop) / (t.el.offsetHeight || 1), 0.2, 1);
        t.v += L.clamp(-dx * 3.4 * (0.4 + lever), -150, 150);
        wake();
      });
    }
    function onLeave() { lastPX = null; }
    function onTap(e) {
      var li = e.target.closest && e.target.closest('.about__tag');
      if (!li || !L.motion.ok) return;
      st.tags.forEach(function (t) { if (t.el === li) { t.v += (Math.random() < 0.5 ? -1 : 1) * (70 + Math.random() * 40); } });
      wake();
    }
    facts.addEventListener('pointermove', onMove);
    facts.addEventListener('pointerleave', onLeave);
    facts.addEventListener('click', onTap);
    st.offs.push(function () {
      facts.removeEventListener('pointermove', onMove);
      facts.removeEventListener('pointerleave', onLeave);
      facts.removeEventListener('click', onTap);
    });
  }

  function stopAll(st) {
    if (st.physRaf) cancelAnimationFrame(st.physRaf);
    st.physRaf = 0;
    st.rafs.forEach(function (id) { cancelAnimationFrame(id); });
    st.rafs.clear();
    st.timers.forEach(function (t) { clearTimeout(t); });
    st.timers = [];
  }

  /* Отключили движение на лету — показываем всё в конечном виде */
  function finalize(el, st) {
    stopAll(st);
    el.classList.remove('about--anim');
    var sign = el.querySelector('.about__sign');
    if (sign) sign.classList.add('is-drawn');
    var facts = el.querySelector('.about__facts');
    if (facts) facts.classList.add('is-in');
    (st.tags || []).forEach(function (t) {
      t.a = 0; t.v = 0;
      t.el.style.rotate = '';
      t.el.classList.add('is-in');
      if (t.num) t.num.textContent = t.value;
    });
  }

  L.section('about', {
    className: 'section about',
    render: function (c) {
      var a = c.about || {};
      var facts = (a.facts || []).filter(function (f) { return f && (String(f.value || '').trim() || String(f.label || '').trim()); });
      var values = (a.values || []).filter(function (v) { return v && (v.title || v.text); });
      var name = String(a.signature || '').trim();
      var phText = name === 'Кристина' ? 'Здесь будет фото Кристины' : 'Здесь будет фото мастера';

      var media = a.photo
        ? '<img class="about__img" data-media="' + esc(a.photo) + '" alt="' + esc(a.photoAlt || a.title || '') + '" loading="lazy" decoding="async">'
        : '<div class="about__ph media-ph" role="img" aria-label="' + esc(phText) + '">' +
            '<span class="about__ph-icon">' + L.icon('scissors', { size: 'lg' }) + '</span>' +
            '<span class="about__ph-text">' + esc(phText) + '</span>' +
          '</div>';

      var bubbles = BUBBLES.map(function (b) {
        return '<span class="about__bubble" style="--s:' + b.s + ';--x:' + b.x + ';--y:' + b.y + ';--d:' + b.d + ';--l:' + b.l + '"></span>';
      }).join('');

      return '' +
        '<div class="container">' +
          '<div class="about__grid">' +
            '<figure class="about__photo" data-reveal="foam">' +
              '<div class="about__frame" data-snowcap>' +
                '<div class="about__media">' + media + '</div>' +
              '</div>' +
              '<span class="about__bubbles" aria-hidden="true">' + bubbles + '</span>' +
            '</figure>' +
            '<div class="about__body">' +
              '<h2 id="about-title" class="section__title about__title" data-reveal="comb">' + esc(a.title || '') + '</h2>' +
              (a.text ? '<div class="about__text" data-reveal="rise">' + L.text(a.text) + '</div>' : '') +
              (name ? signHtml(name) : '') +
              (facts.length ? factsHtml(facts) : '') +
            '</div>' +
          '</div>' +
          (values.length ? valuesHtml(values) : '') +
        '</div>';
    },

    init: function (el) {
      var st = el.__liluAbout = { offs: [], rafs: new Set(), timers: [], tags: [], physRaf: 0, ro: null };
      var anim = L.motion.ok;
      if (anim) el.classList.add('about--anim');

      /* Пена «дышит» только на экране */
      st.offs.push(L.observe(el, function (vis) { el.classList.toggle('about--paused', !vis); }, { rootMargin: '120px' }));

      var sign = el.querySelector('.about__sign');
      if (sign) {
        if (anim) st.offs.push(onceVisible(sign, function () { sign.classList.add('is-drawn'); }));
        else sign.classList.add('is-drawn');
      }

      var facts = el.querySelector('.about__facts');
      if (facts) setupFacts(facts, st, anim);

      st.offs.push(L.on('motion:change', function (ok) { if (!ok) finalize(el, st); }));
    },

    destroy: function (el) {
      var st = el.__liluAbout;
      if (!st) return;
      stopAll(st);
      if (st.ro) st.ro.disconnect();
      st.offs.forEach(function (off) { try { off(); } catch (e) {} });
      st.layout = null;
      el.classList.remove('about--anim', 'about--paused');
      el.__liluAbout = null;
    }
  });
})();
