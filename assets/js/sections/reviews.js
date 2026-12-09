/* =====================================================================
   ЛиЛу — секция «Отзывы» (#otzyvy)
   Оценка с заливкой звёзд, темы отзывов в мыльных пузырях
   (покачиваются и чуть отталкиваются от курсора), карусель
   реплик-пузырей (свайп, перетаскивание, стрелки, точки, клавиатура,
   автопрокрутка с паузой) и форма отзыва в модальном окне.
   ===================================================================== */
(function () {
  'use strict';
  var L = window.Lilu; if (!L) return;

  var AUTO_MS = 6500;          /* интервал автопрокрутки */
  var LONG_TEXT = 340;         /* длиннее — показываем «Читать полностью» */
  var TEXT_MAX = 1000;
  var RATE_WORDS = ['', 'Плохо', 'Так себе', 'Нормально', 'Хорошо', 'Отлично'];

  /* ---------- Мелочи ---------- */
  function starSvg(cls) {
    var p = (window.LILU_ICONS || {}).star || '';
    return '<svg class="' + cls + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + p + '</svg>';
  }
  function starRow(n, extra) {
    var s = '';
    for (var i = 0; i < 5; i++) s += starSvg('rv-star' + (extra ? ' ' + extra : '') + (i < n ? ' is-on' : ''));
    return s;
  }
  function safeUrl(u) { u = String(u || '').trim(); return /^https?:\/\//i.test(u) ? u : ''; }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? n : 0; }
  function rnd(i, salt) { var x = Math.sin((i + 1) * 12.9898 + salt * 78.233) * 43758.5453; return x - Math.floor(x); }
  function isoDate(s) { return /^\d{4}-\d{2}-\d{2}/.test(String(s || '')) ? String(s).slice(0, 10) : ''; }
  function initial(name) { var t = String(name || '').trim(); return t ? t.charAt(0).toUpperCase() : '?'; }
  function ratingLabel(n) { return 'Оценка ' + n + ' из 5'; }

  /* ---------- Разметка: оценка ---------- */
  function scoreHtml(r) {
    var rating = Math.max(0, Math.min(5, num(r.rating)));
    var rc = parseInt(r.ratingCount, 10) || 0;
    var vc = parseInt(r.reviewsCount, 10) || 0;
    var src = r.source ? ' на ' + L.esc(r.source) : '';
    var parts = [];
    if (rc) parts.push(rc + ' ' + L.fmt.plural(rc, ['оценка', 'оценки', 'оценок']));
    if (vc) parts.push(vc + ' ' + L.fmt.plural(vc, ['отзыв', 'отзыва', 'отзывов']));
    var meta = parts.length ? parts.join(' и ') + src : '';
    var link = safeUrl(r.link);
    var full = Math.floor(rating), frac = Math.round((rating - full) * 100) / 100;
    var fill = 'calc(' + full + ' * (var(--s) + var(--g)) + ' + frac + ' * var(--s))';

    var html = '<div class="rv-score" data-reveal="pop">';
    if (rating > 0) {
      html += '<div class="rv-score__main">' +
        '<span class="rv-score__value" aria-hidden="true" data-rv-value="' + rating + '">' + L.fmt.rating(rating) + '</span>' +
        '<span class="rv-stars rv-stars--lg" style="--fill:' + fill + '" aria-hidden="true">' +
          '<span class="rv-stars__row rv-stars__row--base">' + starRow(5) + '</span>' +
          '<span class="rv-stars__row rv-stars__row--fill">' + starRow(5) + '</span>' +
        '</span>' +
        '<span class="visually-hidden">Средняя оценка ' + L.fmt.rating(rating) + ' из 5' + (meta ? ', ' + meta.replace(/ /g, ' ') : '') + '</span>' +
      '</div>';
      if (meta) html += '<p class="rv-score__meta" aria-hidden="true">' + meta + '</p>';
    }
    var actions = '';
    if (link) {
      actions += '<a class="btn btn--ghost" href="' + L.esc(link) + '" target="_blank" rel="noopener">' +
        L.icon('external-link') + '<span>' + (r.source ? 'Читать на ' + L.esc(r.source) : 'Читать все отзывы') + '</span></a>';
    }
    if (r.allowSubmit) {
      actions += '<button class="btn" type="button" data-rv-open>' + L.icon('square-pen') + '<span>Оставить отзыв</span></button>';
    }
    if (actions) html += '<div class="rv-score__actions">' + actions + '</div>';
    html += '</div>';
    return (rating > 0 || actions) ? html : '';
  }

  /* ---------- Разметка: темы-пузыри ---------- */
  function themesHtml(themes) {
    themes = (themes || []).filter(function (t) { return t && String(t).trim(); });
    if (!themes.length) return '';
    var items = themes.map(function (t, i) {
      var len = String(t).length;
      var sz = Math.round(Math.max(132, Math.min(220, 104 + len * 2.8)));
      var oy = Math.round((rnd(i, 1) - 0.5) * 36);
      var dur = (5.6 + rnd(i, 2) * 3.4).toFixed(2);
      var delay = (-rnd(i, 3) * 6).toFixed(2);
      return '<li class="rv-bubble" style="--sz:' + sz + 'px;--oy:' + oy + 'px;--dur:' + dur + 's;--delay:' + delay + 's;--i:' + i + '">' +
        '<span class="rv-bubble__float"><span class="rv-bubble__body"><span class="rv-bubble__text">' + L.esc(t) + '</span></span></span>' +
      '</li>';
    }).join('');
    return '<div class="rv-themes" data-rv-themes>' +
      '<h3 class="visually-hidden">Что отмечают клиенты</h3>' +
      '<ul class="rv-themes__list" role="list">' + items + '</ul>' +
    '</div>';
  }

  /* ---------- Разметка: карточка-реплика ---------- */
  function cardHtml(it, i, total) {
    var rating = Math.max(0, Math.min(5, Math.round(num(it.rating) || 0)));
    var text = String(it.text || '');
    var long = text.length > LONG_TEXT;
    var iso = isoDate(it.date);
    var dateStr = iso ? L.fmt.date(iso) : '';
    var name = it.name ? String(it.name) : 'Клиент салона';
    var avatar;
    if (it.photo) {
      avatar = '<button class="rv-card__avatar rv-card__avatar--photo" type="button" data-rv-photo="' + L.esc(it.id) + '" data-initial="' + L.esc(initial(name)) + '" style="--bp:' + (i * 37 % 100) + '%" aria-label="Фото питомца' + (it.pet ? ': ' + L.esc(it.pet) : '') + ', открыть крупнее">' +
        '<img data-media="' + L.esc(it.photo) + '" alt="" loading="lazy" draggable="false"></button>';
    } else if (it.sample) {
      avatar = '<span class="rv-card__avatar" aria-hidden="true" style="--bp:' + (i * 37 % 100) + '%">' + L.icon('paw-print') + '</span>';
    } else {
      avatar = '<span class="rv-card__avatar" aria-hidden="true" style="--bp:' + (i * 37 % 100) + '%">' + L.esc(initial(name)) + '</span>';
    }
    return '<li class="rv-slide" role="group" aria-roledescription="отзыв" aria-label="' + (i + 1) + ' из ' + total + '" data-index="' + i + '">' +
      '<article class="rv-card' + (it.sample ? ' rv-card--sample' : '') + '">' +
        '<div class="rv-card__bubble" data-snowcap>' +
          '<div class="rv-card__top">' +
            (rating ? '<span class="rv-card__stars" role="img" aria-label="' + ratingLabel(rating) + '">' + starRow(rating, 'rv-star--sm') + '</span>' : '<span></span>') +
            (dateStr ? '<time class="rv-card__date" datetime="' + iso + '">' + L.esc(dateStr) + '</time>' : '') +
          '</div>' +
          '<blockquote class="rv-card__text' + (long ? ' is-long' : '') + '">' + L.text(text, { paragraphs: false }) + '</blockquote>' +
          (long ? '<button class="rv-card__more" type="button" data-rv-more="' + L.esc(it.id) + '">Читать полностью</button>' : '') +
        '</div>' +
        '<footer class="rv-card__author">' + avatar +
          '<span class="rv-card__who"><span class="rv-card__name">' + L.esc(name) + '</span>' +
          (it.pet ? '<span class="rv-card__pet">' + L.esc(it.pet) + '</span>' : '') + '</span>' +
          (it.sample ? '<span class="badge badge--sample">Образец</span>' : '') +
        '</footer>' +
      '</article>' +
    '</li>';
  }

  function emptyCardHtml(allowSubmit) {
    return '<li class="rv-slide" role="group" aria-roledescription="отзыв" aria-label="Пока без отзывов">' +
      '<article class="rv-card rv-card--empty">' +
        '<div class="rv-card__bubble" data-snowcap>' +
          '<p class="rv-card__text">Отзывов на сайте пока нет. Расскажите, как прошёл визит, и ваш отзыв появится здесь после проверки.</p>' +
          (allowSubmit ? '<div><button class="btn btn--soft btn--sm" type="button" data-rv-open>' + L.icon('square-pen') + '<span>Оставить отзыв</span></button></div>' : '') +
        '</div>' +
        '<footer class="rv-card__author"><span class="rv-card__avatar" aria-hidden="true">' + L.icon('paw-print') + '</span>' +
          '<span class="rv-card__who"><span class="rv-card__name">Здесь будет ваше имя</span></span></footer>' +
      '</article></li>';
  }

  function carouselHtml(r) {
    var items = (r.items || []).filter(function (it) { return it && (it.text || it.name); });
    if (!items.length && !r.allowSubmit) return '';
    var slides = items.length
      ? items.map(function (it, i) { return cardHtml(it, i, items.length); }).join('')
      : emptyCardHtml(r.allowSubmit);
    return '<div class="rv-carousel" role="region" aria-roledescription="карусель" aria-label="Отзывы клиентов" data-reveal="comb">' +
      '<h3 class="visually-hidden">Отзывы клиентов</h3>' +
      '<div class="rv-carousel__viewport"><ul class="rv-carousel__track" role="list">' + slides + '</ul></div>' +
      '<div class="rv-carousel__controls">' +
        '<div class="rv-dots" data-rv-dots></div>' +
        '<div class="rv-carousel__nav">' +
          '<button class="btn btn--ghost btn--icon rv-nav rv-nav--pause" type="button" data-rv-pause aria-pressed="false" aria-label="Остановить автопрокрутку">' +
            '<span class="rv-nav__pause">' + L.icon('pause') + '</span><span class="rv-nav__play">' + L.icon('play') + '</span></button>' +
          '<button class="btn btn--ghost btn--icon rv-nav" type="button" data-rv-dir="-1" aria-label="Предыдущий отзыв">' + L.icon('chevron-left') + '</button>' +
          '<button class="btn btn--ghost btn--icon rv-nav" type="button" data-rv-dir="1" aria-label="Следующий отзыв">' + L.icon('chevron-right') + '</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  /* ---------- Оценка: счётчик и заливка звёзд ---------- */
  function initScore(el, cleanups) {
    var stars = el.querySelector('.rv-stars');
    var valueEl = el.querySelector('[data-rv-value]');
    if (!stars || !valueEl || !L.motion.ok) return;
    var target = num(valueEl.getAttribute('data-rv-value'));
    var raf = 0, done = false, stop = null;
    stars.classList.add('is-armed');
    valueEl.textContent = L.fmt.rating(0);
    function run() {
      if (done) return; done = true;
      if (stop) stop();
      stars.classList.add('is-filled');
      var t0 = 0, dur = 1500;
      function tick(t) {
        if (!t0) t0 = t;
        var p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
        valueEl.textContent = L.fmt.rating(Math.round(target * e * 10) / 10);
        if (p < 1) raf = requestAnimationFrame(tick); else raf = 0;
      }
      raf = requestAnimationFrame(tick);
    }
    stop = L.observe(stars, function (inView) { if (inView) run(); }, { threshold: 0.4 });
    if (done && stop) stop();
    cleanups.push(function () { if (stop) stop(); if (raf) cancelAnimationFrame(raf); });
  }

  /* ---------- Темы-пузыри: появление, покачивание, отталкивание от курсора ---------- */
  function initThemes(box, cleanups) {
    var lis = L.$$('.rv-bubble', box);
    if (!lis.length) return;
    var shown = false, stop = null;
    if (L.motion.ok) box.classList.add('is-armed', 'is-live');
    function show() {
      if (shown) return; shown = true;
      lis.forEach(function (li) { li.classList.add('is-in'); });
      if (stop) stop();
    }
    stop = L.observe(box, function (inView) { if (inView) show(); }, { threshold: 0.12 });
    if (shown && stop) stop();
    cleanups.push(function () { if (stop) stop(); });

    if (!L.motion.ok || !L.motion.fine) return;
    var bodies = lis.map(function (li) { return li.querySelector('.rv-bubble__body'); });
    var st = bodies.map(function () { return { x: 0, y: 0, tx: 0, ty: 0 }; });
    var px = 0, py = 0, inside = false, dirty = false, raf = 0;
    function frame() {
      raf = 0;
      var moving = false, live = L.motion.ok;
      bodies.forEach(function (b, i) {
        var s = st[i];
        if (dirty) {
          if (inside && live) {
            var r = b.getBoundingClientRect();
            var cx = r.left + r.width / 2 - s.x, cy = r.top + r.height / 2 - s.y;
            var dx = cx - px, dy = cy - py, d = Math.sqrt(dx * dx + dy * dy) || 1, R = r.width * 0.5 + 90;
            if (d < R) { var f = Math.pow(1 - d / R, 2) * 26; s.tx = dx / d * f; s.ty = dy / d * f; }
            else { s.tx = 0; s.ty = 0; }
          } else { s.tx = 0; s.ty = 0; }
        }
        s.x += (s.tx - s.x) * 0.12; s.y += (s.ty - s.y) * 0.12;
        if (Math.abs(s.tx - s.x) > 0.08 || Math.abs(s.ty - s.y) > 0.08) moving = true;
        else { s.x = s.tx; s.y = s.ty; }
        b.style.transform = (s.x || s.y) ? 'translate3d(' + s.x.toFixed(2) + 'px,' + s.y.toFixed(2) + 'px,0)' : '';
      });
      dirty = false;
      if (moving) raf = requestAnimationFrame(frame);
    }
    function kick() { dirty = true; if (!raf) raf = requestAnimationFrame(frame); }
    function onMove(e) { if (e.pointerType && e.pointerType !== 'mouse') return; px = e.clientX; py = e.clientY; inside = true; kick(); }
    function onLeave() { inside = false; kick(); }
    box.addEventListener('pointermove', onMove, { passive: true });
    box.addEventListener('pointerleave', onLeave);
    cleanups.push(function () {
      box.removeEventListener('pointermove', onMove);
      box.removeEventListener('pointerleave', onLeave);
      if (raf) cancelAnimationFrame(raf);
      bodies.forEach(function (b) { b.style.transform = ''; });
    });
  }

  /* ---------- Карусель ---------- */
  function initCarousel(root, cleanups) {
    var viewport = root.querySelector('.rv-carousel__viewport');
    var track = root.querySelector('.rv-carousel__track');
    var slides = L.$$('.rv-slide', track);
    var dotsWrap = root.querySelector('[data-rv-dots]');
    var prevBtn = root.querySelector('[data-rv-dir="-1"]');
    var nextBtn = root.querySelector('[data-rv-dir="1"]');
    var pauseBtn = root.querySelector('[data-rv-pause]');
    var snaps = [{ o: 0, slide: 0 }], index = 0, offset = 0, max = 0, contentW = 0;
    var drag = null, suppressClick = false, wheelAcc = 0, wheelTimer = 0;
    var elapsed = 0, last = 0, raf = 0, visible = false, userPaused = false, reasons = {};

    function reasonCount() { var n = 0; for (var k in reasons) if (reasons[k]) n++; return n; }
    function enabled() { return L.motion.ok && snaps.length > 1 && !userPaused; }
    function canRun() { return enabled() && !reasonCount() && visible && !document.hidden; }

    function measure() {
      var cs = getComputedStyle(viewport);
      contentW = viewport.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
      var lastSlide = slides[slides.length - 1];
      var trackW = lastSlide ? lastSlide.offsetLeft + lastSlide.offsetWidth : 0;
      max = Math.max(0, Math.round(trackW - contentW));
      var pts = [];
      slides.forEach(function (s, i) {
        var o = Math.min(s.offsetLeft, max);
        if (!pts.length || Math.abs(o - pts[pts.length - 1].o) > 2) pts.push({ o: o, slide: i });
      });
      if (!pts.length) pts.push({ o: 0, slide: 0 });
      var changed = pts.length !== snaps.length;
      snaps = pts;
      if (changed || !dotsWrap.children.length) buildDots();
      index = Math.min(index, snaps.length - 1);
      root.classList.toggle('is-static', snaps.length < 2);
      track.style.height = '';
      setOffset(snaps[index].o, false);
      fitHeight();
      updateUi();
      schedule();
    }

    function buildDots() {
      dotsWrap.innerHTML = snaps.length < 2 ? '' : snaps.map(function (s, i) {
        return '<button class="rv-dot" type="button" data-rv-dot="' + i + '" aria-label="Показать отзыв ' + (s.slide + 1) + '">' +
          '<span class="rv-dot__pill"><span class="rv-dot__fill"></span></span></button>';
      }).join('');
    }

    function setOffset(o, animate) {
      offset = o;
      track.classList.toggle('is-instant', !animate || !L.motion.ok);
      track.style.transform = 'translate3d(' + (-o).toFixed(2) + 'px,0,0)';
      slides.forEach(function (s) {
        var left = s.offsetLeft - o, right = left + s.offsetWidth;
        s.classList.toggle('is-dim', left < -2 || right > contentW + 2);
      });
    }

    /* Высота ленты — по самой высокой из видимых реплик: короткие отзывы не оставляют пустоты */
    function fitHeight() {
      var winL = offset, winR = offset + contentW, maxH = 0;
      slides.forEach(function (s) {
        var l = s.offsetLeft, r = l + s.offsetWidth;
        if (r > winL + 1 && l < winR - 1) maxH = Math.max(maxH, s.offsetHeight);
      });
      if (maxH) track.style.height = Math.ceil(maxH) + 'px';
    }

    function setProgress(p) {
      var dot = dotsWrap.querySelector('.rv-dot.is-active');
      if (dot) dot.style.setProperty('--p', p.toFixed(3));
    }

    function updateUi() {
      L.$$('.rv-dot', dotsWrap).forEach(function (d, i) {
        var on = i === index;
        d.classList.toggle('is-active', on);
        if (on) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current');
        d.style.setProperty('--p', on ? (enabled() ? Math.min(1, elapsed / AUTO_MS).toFixed(3) : '1') : '0');
      });
      if (prevBtn) prevBtn.disabled = index <= 0;
      if (nextBtn) nextBtn.disabled = index >= snaps.length - 1;
      var showPause = L.motion.ok && snaps.length > 1;
      if (pauseBtn) {
        pauseBtn.hidden = !showPause;
        pauseBtn.setAttribute('aria-pressed', userPaused ? 'true' : 'false');
        pauseBtn.setAttribute('aria-label', userPaused ? 'Включить автопрокрутку' : 'Остановить автопрокрутку');
        pauseBtn.classList.toggle('is-paused', userPaused);
      }
    }

    function goTo(i, opts) {
      opts = opts || {};
      i = Math.max(0, Math.min(snaps.length - 1, i));
      index = i;
      setOffset(snaps[i].o, opts.animate !== false);
      fitHeight();
      elapsed = 0;
      updateUi();
    }
    function step(dir, auto) {
      if (auto && index >= snaps.length - 1) { goTo(0, { auto: true }); return; }
      goTo(index + dir, { auto: auto });
    }

    /* Автопрокрутка с прогрессом на активной точке */
    function loop(t) {
      raf = 0;
      if (!canRun()) { last = 0; if (!enabled()) setProgress(1); return; }
      if (last) elapsed += Math.min(100, t - last);
      last = t;
      var p = Math.min(1, elapsed / AUTO_MS);
      setProgress(p);
      if (p >= 1) { elapsed = 0; step(1, true); }
      raf = requestAnimationFrame(loop);
    }
    function schedule() { if (!raf && canRun()) { last = 0; raf = requestAnimationFrame(loop); } else if (!enabled()) setProgress(1); }
    function pause(r) { reasons[r] = true; last = 0; }
    function resume(r) { reasons[r] = false; schedule(); }

    /* Перетаскивание и свайп */
    function onDown(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (snaps.length < 2) return;
      suppressClick = false;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, start: offset, lastX: e.clientX, lastT: performance.now(), v: 0, locked: false };
    }
    function onMove(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.locked) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        if (Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
        drag.locked = true;
        try { viewport.setPointerCapture(e.pointerId); } catch (err) {}
        root.classList.add('is-dragging');
        pause('drag');
      }
      var o = drag.start - dx;
      if (o < 0) o *= 0.35; else if (o > max) o = max + (o - max) * 0.35;
      setOffset(o, false);
      var now = performance.now(), dt = Math.max(1, now - drag.lastT);
      drag.v = drag.v * 0.4 + ((e.clientX - drag.lastX) / dt) * 0.6;
      drag.lastX = e.clientX; drag.lastT = now;
      if (e.cancelable) e.preventDefault();
    }
    function onUp(e) {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      var d = drag; drag = null;
      root.classList.remove('is-dragging');
      if (!d.locked) return;
      suppressClick = true;
      var projected = offset - d.v * 240, best = index, bestDist = Infinity;
      snaps.forEach(function (s, i) { var dist = Math.abs(s.o - projected); if (dist < bestDist) { bestDist = dist; best = i; } });
      var moved = d.lastX - d.x;
      if (best === index && Math.abs(moved) > 40) best = index + (moved < 0 ? 1 : -1);
      goTo(best);
      resume('drag');
    }
    function onCancel(e) { if (drag && drag.locked) { drag = null; root.classList.remove('is-dragging'); goTo(index); resume('drag'); } else drag = null; }
    function onClickCapture(e) { if (suppressClick) { e.preventDefault(); e.stopPropagation(); suppressClick = false; } }

    /* Горизонтальная прокрутка тачпадом */
    function onWheel(e) {
      if (snaps.length < 2 || Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 1) return;
      e.preventDefault(); e.stopPropagation();
      if (!wheelTimer) { wheelAcc = offset; pause('wheel'); }
      wheelAcc = Math.max(-40, Math.min(max + 40, wheelAcc + e.deltaX));
      setOffset(wheelAcc, false);
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(function () {
        wheelTimer = 0;
        var best = 0, bestDist = Infinity;
        snaps.forEach(function (s, i) { var dist = Math.abs(s.o - wheelAcc); if (dist < bestDist) { bestDist = dist; best = i; } });
        goTo(best);
        resume('wheel');
      }, 140);
    }

    /* Клавиатура и фокус */
    function onKey(e) {
      if (e.target.closest('input, textarea, select')) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(index - 1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); goTo(index + 1); }
      else if (e.key === 'Home') { e.preventDefault(); goTo(0); }
      else if (e.key === 'End') { e.preventDefault(); goTo(snaps.length - 1); }
    }
    function onFocusIn(e) {
      pause('focus');
      viewport.scrollLeft = 0;
      var slide = e.target.closest && e.target.closest('.rv-slide');
      if (!slide) return;
      var left = slide.offsetLeft - offset, right = left + slide.offsetWidth;
      if (left >= -2 && right <= contentW + 2) return;
      var want = Math.min(slide.offsetLeft, max), best = 0, bestDist = Infinity;
      snaps.forEach(function (s, i) { var dist = Math.abs(s.o - want); if (dist < bestDist) { bestDist = dist; best = i; } });
      goTo(best);
    }
    function onFocusOut(e) { if (!root.contains(e.relatedTarget)) resume('focus'); }
    function onEnter(e) { if (e.pointerType === 'mouse') pause('hover'); }
    function onLeave(e) { if (e.pointerType === 'mouse') resume('hover'); }
    function onVis() { schedule(); }
    function onScrollReset() { if (viewport.scrollLeft) viewport.scrollLeft = 0; }

    function onControls(e) {
      var dir = e.target.closest('[data-rv-dir]');
      if (dir) { goTo(index + parseInt(dir.getAttribute('data-rv-dir'), 10)); return; }
      var dot = e.target.closest('[data-rv-dot]');
      if (dot) { goTo(parseInt(dot.getAttribute('data-rv-dot'), 10)); return; }
      if (e.target.closest('[data-rv-pause]')) { userPaused = !userPaused; elapsed = 0; updateUi(); schedule(); }
    }

    viewport.addEventListener('pointerdown', onDown);
    viewport.addEventListener('pointermove', onMove);
    viewport.addEventListener('pointerup', onUp);
    viewport.addEventListener('pointercancel', onCancel);
    viewport.addEventListener('lostpointercapture', onUp);
    viewport.addEventListener('click', onClickCapture, true);
    viewport.addEventListener('wheel', onWheel, { passive: false });
    viewport.addEventListener('scroll', onScrollReset);
    viewport.addEventListener('dragstart', function (e) { e.preventDefault(); });
    root.addEventListener('keydown', onKey);
    root.addEventListener('focusin', onFocusIn);
    root.addEventListener('focusout', onFocusOut);
    root.addEventListener('pointerenter', onEnter);
    root.addEventListener('pointerleave', onLeave);
    root.addEventListener('click', onControls);
    document.addEventListener('visibilitychange', onVis);

    var offModalOpen = L.on('modal:open', function () { pause('modal'); });
    var offModalClose = L.on('modal:close', function () { if (!document.querySelector('.l-modal')) resume('modal'); else setTimeout(function () { if (!document.querySelector('.l-modal.is-open')) resume('modal'); }, 400); });
    var offMotion = L.on('motion:change', function () { updateUi(); schedule(); });
    var stopObs = L.observe(root, function (inView) { visible = inView; if (inView) schedule(); }, { threshold: 0.2 });

    var ro = null;
    if (window.ResizeObserver) { ro = new ResizeObserver(L.throttle(measure, 120)); ro.observe(viewport); }
    else window.addEventListener('resize', measure);
    measure();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (track.isConnected) measure(); });

    cleanups.push(function () {
      if (raf) cancelAnimationFrame(raf);
      clearTimeout(wheelTimer);
      viewport.removeEventListener('pointerdown', onDown);
      viewport.removeEventListener('pointermove', onMove);
      viewport.removeEventListener('pointerup', onUp);
      viewport.removeEventListener('pointercancel', onCancel);
      viewport.removeEventListener('lostpointercapture', onUp);
      viewport.removeEventListener('click', onClickCapture, true);
      viewport.removeEventListener('wheel', onWheel);
      viewport.removeEventListener('scroll', onScrollReset);
      root.removeEventListener('keydown', onKey);
      root.removeEventListener('focusin', onFocusIn);
      root.removeEventListener('focusout', onFocusOut);
      root.removeEventListener('pointerenter', onEnter);
      root.removeEventListener('pointerleave', onLeave);
      root.removeEventListener('click', onControls);
      document.removeEventListener('visibilitychange', onVis);
      offModalOpen(); offModalClose(); offMotion(); stopObs();
      if (ro) ro.disconnect(); else window.removeEventListener('resize', measure);
    });
  }

  /* ---------- Модалки: полный текст и фото ---------- */
  function openFull(it) {
    var rating = Math.max(0, Math.min(5, Math.round(num(it.rating) || 0)));
    var iso = isoDate(it.date);
    var html = '<div class="rv-full">' +
      '<div class="rv-full__meta">' +
        (rating ? '<span class="rv-card__stars" role="img" aria-label="' + ratingLabel(rating) + '">' + starRow(rating, 'rv-star--sm') + '</span>' : '') +
        (iso ? '<time class="rv-card__date" datetime="' + iso + '">' + L.esc(L.fmt.date(iso)) + '</time>' : '') +
      '</div>' +
      '<div class="rv-full__text">' + L.text(it.text || '') + '</div>' +
      (it.pet ? '<p class="rv-full__pet">' + L.esc(it.pet) + '</p>' : '') +
    '</div>';
    L.ui.modal.open({ title: it.name || 'Отзыв', content: html, className: 'rv-modal' });
  }
  function openPhoto(it) {
    var caption = [it.name, it.pet].filter(Boolean).join(', ');
    if (L.lightbox && typeof L.lightbox.open === 'function') {
      L.lightbox.open([{ src: it.photo, type: 'image', caption: caption, alt: 'Фото питомца' + (it.pet ? ': ' + it.pet : '') }], 0);
      return;
    }
    L.ui.modal.open({
      bare: true, label: 'Фото питомца', className: 'rv-photo-modal',
      content: '<figure class="rv-photo"><img data-media="' + L.esc(it.photo) + '" alt="' + L.esc('Фото питомца' + (it.pet ? ': ' + it.pet : '')) + '">' +
        (caption ? '<figcaption>' + L.esc(caption) + '</figcaption>' : '') + '</figure>'
    });
  }

  /* ---------- Форма отзыва ---------- */
  function fieldError(name) { return '<p class="field__error" data-err="' + name + '" id="' + name + '-err-{uid}" hidden></p>'; }

  function formHtml(uid) {
    var stars = '';
    for (var i = 1; i <= 5; i++) {
      stars += '<input class="rv-rate__input" type="radio" name="rating" id="' + uid + '-r' + i + '" value="' + i + '">' +
        '<label class="rv-rate__star" for="' + uid + '-r' + i + '" data-v="' + i + '">' + starSvg('rv-rate__svg') +
        '<span class="visually-hidden">' + i + ' из 5: ' + RATE_WORDS[i].toLowerCase() + '</span></label>';
    }
    var html = '<form class="rv-form" novalidate>' +
      '<p class="rv-form__intro">Тестовая форма. Используйте вымышленные имя и контакт. Отзыв сохранится в этом браузере.</p>' +
      '<div class="rv-form__row">' +
        '<div class="field" data-field="name">' +
          '<label class="field__label" for="' + uid + '-name">Имя<span class="req" aria-hidden="true">*</span></label>' +
          '<input class="input" id="' + uid + '-name" name="name" type="text" maxlength="60" autocomplete="off" aria-required="true" aria-describedby="' + uid + '-name-hint name-err-' + uid + '"' + (L.motion.fine ? ' autofocus' : '') + '>' +
          '<span class="field__hint" id="' + uid + '-name-hint">Так будет подписан отзыв</span>' +
          fieldError('name') +
        '</div>' +
        '<div class="field" data-field="pet">' +
          '<label class="field__label" for="' + uid + '-pet">Питомец</label>' +
          '<input class="input" id="' + uid + '-pet" name="pet" type="text" maxlength="80" placeholder="Например, шпиц Буся" autocomplete="off">' +
        '</div>' +
      '</div>' +
      '<div class="field" data-field="contact">' +
        '<label class="field__label" for="' + uid + '-contact">Телефон или e-mail<span class="req" aria-hidden="true">*</span></label>' +
        '<input class="input" id="' + uid + '-contact" name="contact" type="text" maxlength="100" inputmode="email" autocomplete="off" aria-required="true" aria-describedby="' + uid + '-contact-hint contact-err-' + uid + '">' +
        '<span class="field__hint" id="' + uid + '-contact-hint">Не публикуется. Нужен, чтобы связаться с вами, если вы захотите изменить или удалить отзыв</span>' +
        fieldError('contact') +
      '</div>' +
      '<fieldset class="rv-rate" data-field="rating" aria-describedby="rating-err-' + uid + '">' +
        '<legend class="field__label">Оценка<span class="req" aria-hidden="true">*</span></legend>' +
        '<div class="rv-rate__row"><div class="rv-rate__stars" data-rv-rate>' + stars + '</div>' +
        '<span class="rv-rate__word" aria-hidden="true" data-rv-word>Выберите оценку</span></div>' +
        fieldError('rating') +
      '</fieldset>' +
      '<div class="field" data-field="text">' +
        '<div class="rv-form__labelrow"><label class="field__label" for="' + uid + '-text">Отзыв<span class="req" aria-hidden="true">*</span></label>' +
        '<span class="rv-form__count" id="' + uid + '-count">0 / ' + TEXT_MAX + '</span></div>' +
        '<textarea class="input" id="' + uid + '-text" name="text" rows="5" maxlength="' + TEXT_MAX + '" placeholder="Что понравилось, что можно сделать лучше" aria-required="true" aria-describedby="' + uid + '-count text-err-' + uid + '"></textarea>' +
        fieldError('text') +
      '</div>' +
      '<div class="rv-form__consents">' +
        '<div data-field="consentPd"><label class="check"><input type="checkbox" name="consentPd" aria-required="true" aria-describedby="consentPd-err-' + uid + '">' +
          '<span>Даю <a href="consent.html" target="_blank" rel="noopener">согласие на обработку персональных данных</a><span class="req" aria-hidden="true">*</span></span></label>' +
          fieldError('consentPd') + '</div>' +
        '<div data-field="consentPublish"><label class="check"><input type="checkbox" name="consentPublish" aria-required="true" aria-describedby="consentPublish-err-' + uid + '">' +
          '<span>Согласен(на) на <a href="consent-publish.html" target="_blank" rel="noopener">публикацию имени и отзыва на сайте</a><span class="req" aria-hidden="true">*</span></span></label>' +
          fieldError('consentPublish') + '</div>' +
      '</div>' +
      '<div class="rv-form__hp" aria-hidden="true"><label>Сайт<input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>' +
      '<div class="rv-form__alert" role="alert" hidden></div>' +
      '<button class="btn btn--lg btn--block rv-form__submit" type="submit"><span class="rv-form__submit-label">Сохранить тестовый отзыв</span></button>' +
      '<p class="rv-form__policy">На сайте мы покажем только имя, питомца, оценку и текст отзыва. Телефон или e-mail не публикуются. Подробнее в <a href="privacy.html" target="_blank" rel="noopener">политике обработки персональных данных</a>.</p>' +
    '</form>';
    return html.replace(/\{uid\}/g, uid);
  }

  function validate(d) {
    var e = {};
    var name = d.name.trim();
    if (!name) e.name = 'Укажите имя';
    else if (name.length < 2) e.name = 'Имя слишком короткое: нужно хотя бы 2 буквы';
    if (!(d.rating >= 1 && d.rating <= 5)) e.rating = 'Поставьте оценку: от 1 до 5 звёзд';
    var text = d.text.trim();
    if (!text) e.text = 'Напишите пару слов о визите';
    else if (text.length < 10) e.text = 'Отзыв слишком короткий: нужно хотя бы 10 символов';
    else if (text.length > TEXT_MAX) e.text = 'Отзыв длиннее ' + TEXT_MAX + ' символов: сократите его';
    var contact = (d.contact || '').trim();
    if (!contact) e.contact = 'Укажите телефон или e-mail: на сайте он не появится';
    else if (contact.indexOf('@') !== -1 ? !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact) : contact.replace(/\D/g, '').length < 10) e.contact = 'Проверьте телефон или e-mail: похоже, в нём ошибка';
    if (!d.consentPd) e.consentPd = 'Без согласия на обработку данных мы не сможем принять отзыв';
    if (!d.consentPublish) e.consentPublish = 'Отметьте согласие на публикацию: без него отзыв нельзя показать на сайте';
    return e;
  }

  function burst(host) {
    if (!host || !L.motion.ok || !host.animate) return;
    var colors = ['var(--sun)', 'var(--c-accent)', 'var(--lilac)', 'var(--mint)', 'var(--sun)'];
    for (var i = 0; i < 18; i++) {
      var s = document.createElement('span');
      s.className = 'rv-spark';
      s.style.color = colors[i % colors.length];
      s.innerHTML = starSvg('rv-spark__svg');
      host.appendChild(s);
      var ang = (i / 18) * Math.PI * 2 + Math.random() * 0.35, dist = 90 + Math.random() * 120;
      var x = Math.cos(ang) * dist, y = Math.sin(ang) * dist - 20, sc = 0.5 + Math.random() * 0.9, rot = (Math.random() - 0.5) * 540;
      var a = s.animate([
        { transform: 'translate(-50%,-50%) scale(.2) rotate(0deg)', opacity: 1 },
        { transform: 'translate(calc(-50% + ' + (x * 0.7).toFixed(1) + 'px), calc(-50% + ' + (y * 0.7).toFixed(1) + 'px)) scale(' + sc.toFixed(2) + ') rotate(' + (rot * 0.6).toFixed(0) + 'deg)', opacity: 1, offset: 0.55 },
        { transform: 'translate(calc(-50% + ' + x.toFixed(1) + 'px), calc(-50% + ' + (y + 40).toFixed(1) + 'px)) scale(' + (sc * 0.6).toFixed(2) + ') rotate(' + rot.toFixed(0) + 'deg)', opacity: 0 }
      ], { duration: 1100 + Math.random() * 600, easing: 'cubic-bezier(.22,1,.36,1)', delay: Math.random() * 120, fill: 'forwards' });
      a.onfinish = (function (el) { return function () { el.remove(); }; })(s);
    }
  }

  function openForm(c) {
    var contacts = c.contacts || {};
    var uid = L.uid('rvf');
    var startedAt = Date.now();
    var wrap = L.h('div', { class: 'rv-form-wrap', html: formHtml(uid) });
    var m = L.ui.modal.open({ title: 'Оставить отзыв', content: wrap, className: 'rv-modal' });
    var form = wrap.querySelector('form');
    var rateBox = form.querySelector('[data-rv-rate]');
    var word = form.querySelector('[data-rv-word]');
    var textArea = form.querySelector('textarea[name="text"]');
    var counter = form.querySelector('.rv-form__count');
    var alertBox = form.querySelector('.rv-form__alert');
    var submit = form.querySelector('.rv-form__submit');
    var submitLabel = form.querySelector('.rv-form__submit-label');
    var sending = false;

    function current() { var ch = form.querySelector('input[name="rating"]:checked'); return ch ? parseInt(ch.value, 10) : 0; }
    function paintStars(v, hover) {
      L.$$('.rv-rate__star', rateBox).forEach(function (lab) {
        var n = parseInt(lab.getAttribute('data-v'), 10);
        lab.classList.toggle('is-on', n <= v);
        lab.classList.toggle('is-hover', !!hover && n <= v);
      });
      word.textContent = v ? RATE_WORDS[v] : 'Выберите оценку';
      word.classList.toggle('is-set', !!v);
    }
    rateBox.addEventListener('pointerover', function (e) {
      var lab = e.target.closest('.rv-rate__star'); if (!lab || e.pointerType !== 'mouse') return;
      paintStars(parseInt(lab.getAttribute('data-v'), 10), true);
    });
    rateBox.addEventListener('pointerleave', function () { paintStars(current(), false); });
    rateBox.addEventListener('change', function () {
      var v = current(); paintStars(v, false); clearErr('rating');
      var lab = rateBox.querySelector('label[data-v="' + v + '"]');
      if (lab && L.motion.ok) { lab.classList.remove('is-pop'); void lab.offsetWidth; lab.classList.add('is-pop'); }
    });

    function updateCount() {
      var n = textArea.value.length;
      counter.textContent = n + ' / ' + TEXT_MAX;
      counter.classList.toggle('is-near', n > TEXT_MAX - 100);
    }
    textArea.addEventListener('input', updateCount);

    function errEl(name) { return form.querySelector('[data-err="' + name + '"]'); }
    function fieldInputs(name) { return L.$$('[name="' + name + '"]', form); }
    function clearErr(name) {
      var e = errEl(name); if (e) { e.hidden = true; e.textContent = ''; }
      var box = form.querySelector('[data-field="' + name + '"]'); if (box) box.classList.remove('is-invalid');
      fieldInputs(name).forEach(function (i) { i.removeAttribute('aria-invalid'); i.classList.remove('is-invalid'); });
      var chk = box && box.querySelector('.check'); if (chk) chk.classList.remove('is-invalid');
    }
    function showErrors(errs) {
      var order = ['name', 'contact', 'rating', 'text', 'consentPd', 'consentPublish'], first = null;
      order.forEach(function (name) {
        if (!errs[name]) { clearErr(name); return; }
        var e = errEl(name); if (e) { e.textContent = errs[name]; e.hidden = false; }
        var box = form.querySelector('[data-field="' + name + '"]'); if (box) box.classList.add('is-invalid');
        fieldInputs(name).forEach(function (i) { i.setAttribute('aria-invalid', 'true'); if (i.classList.contains('input')) i.classList.add('is-invalid'); });
        var chk = box && box.querySelector('.check'); if (chk) chk.classList.add('is-invalid');
        if (!first) first = name === 'rating' ? (form.querySelector('input[name="rating"]:checked') || form.querySelector('input[name="rating"]')) : fieldInputs(name)[0];
      });
      if (first) { try { first.focus({ preventScroll: false }); } catch (x) { first.focus(); } }
      return !!first;
    }
    form.addEventListener('input', function (e) { if (e.target.name && e.target.name !== 'rating') clearErr(e.target.name); });
    form.addEventListener('change', function (e) { if (e.target.type === 'checkbox') clearErr(e.target.name); });

    function setBusy(on) {
      sending = on;
      submit.disabled = on;
      submit.classList.toggle('is-busy', on);
      submit.setAttribute('aria-busy', on ? 'true' : 'false');
      submitLabel.textContent = on ? 'Сохраняем…' : 'Сохранить тестовый отзыв';
    }
    function phoneLink() {
      if (!contacts.phone) return '';
      return ' Позвоните нам: <a href="' + L.esc(L.links.tel(contacts.phoneHref || contacts.phone)) + '">' + L.esc(contacts.phone) + '</a>.';
    }
    function showAlert(msg) {
      alertBox.innerHTML = '<p>' + L.esc(msg) + phoneLink() + '</p>';
      alertBox.hidden = false;
    }

    function success(res) {
      if (m.closed) return;
      var title = m.panel.querySelector('.l-modal__title');
      if (title) title.textContent = 'Тестовый отзыв сохранён';
      var demo = L.mode === 'demo' || (res && res.demo);
      wrap.innerHTML = '<div class="rv-done" role="status" tabindex="-1">' +
        '<div class="rv-done__art"><span class="rv-done__burst" aria-hidden="true"></span>' + starSvg('rv-done__star') + '</div>' +
        '<p class="rv-done__title">Спасибо!</p>' +
        '<p class="rv-done__text">Его можно открыть в разделе «Отзывы» демо-админки.</p>' +
        (demo ? '<p class="rv-done__demo">' + L.icon('info') + '<span>Демо-режим: отзыв сохранён в этом браузере и виден в админ-панели.</span></p>' : '') +
        '<button class="btn btn--ghost" type="button" data-rv-close>Закрыть</button>' +
      '</div>';
      var done = wrap.querySelector('.rv-done');
      try { done.focus({ preventScroll: true }); } catch (x) {}
      burst(wrap.querySelector('.rv-done__burst'));
      setTimeout(function () { if (!m.closed) burst(wrap.querySelector('.rv-done__burst')); }, 260);
      wrap.querySelector('[data-rv-close]').addEventListener('click', m.close);
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (sending) return;
      alertBox.hidden = true;
      var f = function (n) { return form.elements.namedItem(n); };
      var data = {
        name: f('name').value,
        pet: f('pet').value,
        contact: f('contact').value,
        rating: current(),
        text: f('text').value,
        consentPd: f('consentPd').checked,
        consentPublish: f('consentPublish').checked,
        website: f('website').value
      };
      if (showErrors(validate(data))) return;
      setBusy(true);
      L.forms.submit('review', {
        name: data.name.trim(),
        pet: data.pet.trim(),
        contact: data.contact.trim(),
        text: data.text.trim(),
        rating: data.rating,
        consentPd: true,
        consentPublish: true,
        website: data.website,
        startedAt: startedAt
      }).then(function (res) {
        setBusy(false);
        success(res);
      }, function (err) {
        if (m.closed) return;
        setBusy(false);
        var fields = err && err.data && err.data.fields;
        if (fields && typeof fields === 'object' && Object.keys(fields).length) {
          showErrors(fields);
          if (err.message) showAlert(err.message + '.');
          return;
        }
        var msg = (err && err.status === 429)
          ? ((err && err.message) || 'Слишком много отправок подряд. Попробуйте позже.')
          : 'Не получилось отправить отзыв. Проверьте интернет и попробуйте ещё раз.';
        showAlert(msg);
        L.ui.toast('Не получилось отправить отзыв', { type: 'error' });
      });
    });
    paintStars(0, false);
    updateCount();
  }

  /* ---------- Секция ---------- */
  L.section('reviews', {
    className: 'section reviews-sec',
    render: function (c) {
      var r = c.reviews;
      if (!r) return false;
      var score = scoreHtml(r);
      var themes = themesHtml(r.themes);
      var carousel = carouselHtml(r);
      if (!score && !themes && !carousel) return false;
      return '<div class="container rv">' +
        '<div class="rv__top">' +
          '<div class="section__head rv__head" data-reveal="rise">' +
            '<h2 id="reviews-title" class="section__title">' + L.esc(r.title || 'Отзывы') + '</h2>' +
            (r.lead ? '<p class="section__lead">' + L.esc(r.lead) + '</p>' : '') +
          '</div>' +
          score +
        '</div>' +
        themes +
        carousel +
      '</div>';
    },
    init: function (el, c) {
      var cleanups = el.__rv = [];
      var r = c.reviews || {};
      var byId = {};
      (r.items || []).forEach(function (it) { if (it && it.id != null) byId[String(it.id)] = it; });

      function onClick(e) {
        var t = e.target;
        if (t.closest('[data-rv-open]')) { e.preventDefault(); openForm(c); return; }
        var more = t.closest('[data-rv-more]');
        if (more) { var it = byId[more.getAttribute('data-rv-more')]; if (it) openFull(it); return; }
        var ph = t.closest('[data-rv-photo]');
        if (ph) { var it2 = byId[ph.getAttribute('data-rv-photo')]; if (it2 && it2.photo) openPhoto(it2); }
      }
      el.addEventListener('click', onClick);
      cleanups.push(function () { el.removeEventListener('click', onClick); });

      /* Фото питомца не загрузилось — показываем букву имени вместо значка битой картинки */
      L.$$('.rv-card__avatar--photo img', el).forEach(function (img) {
        function broken() {
          var btn = img.closest('.rv-card__avatar--photo'); if (!btn) return;
          var span = document.createElement('span');
          span.className = 'rv-card__avatar';
          span.setAttribute('aria-hidden', 'true');
          span.style.cssText = btn.style.cssText;
          span.textContent = btn.getAttribute('data-initial') || '';
          btn.replaceWith(span);
        }
        img.addEventListener('error', broken, { once: true });
        if (img.complete && img.getAttribute('src') && !img.naturalWidth) broken();
      });

      var scoreEl = el.querySelector('.rv-score');
      if (scoreEl) initScore(scoreEl, cleanups);
      var themesEl = el.querySelector('[data-rv-themes]');
      if (themesEl) initThemes(themesEl, cleanups);
      var car = el.querySelector('.rv-carousel');
      if (car) initCarousel(car, cleanups);

      var offMotion = L.on('motion:change', function (ok) {
        if (themesEl) themesEl.classList.toggle('is-live', !!ok);
      });
      cleanups.push(offMotion);
    },
    destroy: function (el) {
      (el.__rv || []).forEach(function (fn) { try { fn(); } catch (e) { console.error('[ЛиЛу] отзывы: очистка', e); } });
      el.__rv = null;
    }
  });
})();
