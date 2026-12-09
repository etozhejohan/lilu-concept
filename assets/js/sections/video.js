/* =====================================================================
   ЛиЛу — секция «Видео из салона» (контейнер #video)
   Лента вертикальных роликов 9:16: заглушки, постеры, беззвучное
   превью при наведении, «тёплый воздух фена», модальный плеер.
   Чужие плееры (VK Видео, Rutube, YouTube) подгружаются только после
   клика посетителя — до этого никаких запросов на сторонние серверы.
   ===================================================================== */
(function () {
  'use strict';
  var L = window.Lilu;
  if (!L) return;

  var ICON_PLAY = '<svg class="icon video__play-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8 5.6v12.8c0 .8.9 1.3 1.6.9l10-6.4c.6-.4.6-1.4 0-1.8l-10-6.4C8.9 4.3 8 4.8 8 5.6Z"/></svg>';
  var RING = '<svg class="video__ring" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><circle cx="50" cy="50" r="47" pathLength="100"/></svg>';

  /* Тёплый воздух фена: фен выглядывает слева, потоки воздуха и марево бегут вправо */
  var AIR = '<span class="video__air" aria-hidden="true">' +
      '<span class="video__shimmer"></span>' +
      '<svg class="video__gust" viewBox="0 0 120 120" preserveAspectRatio="none" focusable="false">' +
        '<path d="M2 34c18-8 30 8 48 0s30-10 48-2 16 6 20 4"/>' +
        '<path d="M2 60c16-6 32 9 50 1s30-9 46-1 16 5 20 3"/>' +
        '<path d="M2 86c18-7 30 7 48 0s30-10 48-3 16 6 20 4"/>' +
      '</svg>' +
      '<span class="video__dryer">' + L.icon('hairdryer') + '</span>' +
    '</span>';

  function items(c) {
    var v = (c && c.video) || {};
    return Array.isArray(v.items) ? v.items.filter(function (x) { return x && typeof x === 'object'; }) : [];
  }

  function duration(sec) {
    if (!sec || !isFinite(sec)) return '';
    sec = Math.round(sec);
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function isVertical(item, emb) {
    if (!emb) return true;
    if (emb.provider === 'file') return true;
    return /shorts|clip/i.test(item.src || '');
  }

  function wave(pos) {
    return '<svg class="video__wave video__wave--' + pos + '" viewBox="0 0 1440 64" preserveAspectRatio="none" aria-hidden="true" focusable="false">' +
      '<path d="M0 64V34c96-12 196-20 300-14 128 8 220 30 360 26 150-4 238-30 380-30 140 0 260 18 400 28v20Z"/>' +
      '<circle cx="96" cy="26" r="5"/><circle cx="112" cy="26.1" r="8"/><circle cx="131" cy="26.2" r="11"/><circle cx="150" cy="23.2" r="7"/><circle cx="165" cy="21.2" r="4"/>' +
      '<circle cx="470" cy="38.8" r="4"/><circle cx="486" cy="41.7" r="7"/><circle cx="505" cy="44.9" r="10"/><circle cx="524" cy="44.8" r="6"/>' +
      '<circle cx="880" cy="29.1" r="6"/><circle cx="898" cy="28.3" r="9"/><circle cx="918" cy="24.5" r="5"/>' +
      '<circle cx="1090" cy="19" r="5"/><circle cx="1108" cy="21.4" r="9"/><circle cx="1128" cy="23.6" r="12"/><circle cx="1148" cy="22.5" r="7"/><circle cx="1163" cy="22.1" r="4"/>' +
      '<circle cx="1318" cy="36.2" r="6"/><circle cx="1336" cy="39.3" r="9"/><circle cx="1354" cy="39.1" r="5"/>' +
      '<circle class="o" cx="184" cy="9" r="3.5"/><circle class="o" cx="452" cy="25" r="3"/><circle class="o" cx="938" cy="11" r="3.5"/><circle class="o" cx="1182" cy="7" r="3"/><circle class="o" cx="1374" cy="25" r="3"/>' +
      '</svg>';
  }

  function bubbles() {
    var spec = [[3, 22, 18, -4], [52, 14, 15, -9], [61, 40, 24, -13], [70, 18, 17, -5], [79, 30, 21, -16], [87, 12, 13, -2], [93, 44, 26, -10], [97, 18, 16, -7]];
    return spec.map(function (b) {
      return '<i style="--x:' + b[0] + '%;--s:' + b[1] + 'px;--d:' + b[2] + 's;--delay:' + b[3] + 's"></i>';
    }).join('');
  }

  function card(item, i) {
    var title = item.title || 'Видео';
    var emb = item.src ? L.embed.parse(item.src) : null;
    var style = ' style="--i:' + i + '"';

    if (!emb) {
      return '<li class="video__item"' + style + '>' +
        '<div class="video__card video__card--empty" data-snowcap>' +
          '<span class="video__media video__ph media-ph">' +
            '<span class="video__ph-perf" aria-hidden="true"></span>' +
            '<span class="video__ph-icon">' + L.icon('film', { size: 'lg' }) + '</span>' +
            '<span class="video__ph-text">Видео скоро появится</span>' +
          '</span>' +
          '<span class="video__meta"><span class="video__title">' + L.esc(title) + '</span></span>' +
        '</div>' +
      '</li>';
    }

    var provider = L.embed.label[emb.provider] || 'Видео';
    var poster, badge = '';
    if (item.poster) {
      poster = '<img class="video__poster" data-media="' + L.esc(item.poster) + '" alt="" loading="lazy" decoding="async" draggable="false">';
      if (emb.provider !== 'file') badge = '<span class="video__badge">' + L.esc(provider) + '</span>';
    } else if (emb.provider === 'file') {
      poster = '<video class="video__poster video__poster--frame" muted playsinline preload="none" tabindex="-1" aria-hidden="true" disablepictureinpicture></video>';
    } else {
      poster = '<span class="video__poster video__poster--brand">' + L.icon('film', { size: 'lg' }) + '<span>' + L.esc(provider) + '</span></span>';
    }
    if (emb.provider === 'file') badge = '<span class="video__badge video__badge--time" hidden></span>';

    var label = 'Смотреть видео «' + title + '»' + (emb.provider !== 'file' ? ', ' + provider : '');
    return '<li class="video__item' + (isVertical(item, emb) ? '' : ' video__item--wide') + '"' + style + '>' +
      '<button type="button" class="video__card" data-index="' + i + '" aria-label="' + L.esc(label) + '" data-snowcap>' +
        '<span class="video__media">' +
          '<span class="video__layer">' + poster + '</span>' +
          AIR +
          '<span class="video__play" aria-hidden="true"><span class="video__cap"></span>' + ICON_PLAY + RING + '</span>' +
          badge +
        '</span>' +
        '<span class="video__meta"><span class="video__title">' + L.esc(title) + '</span></span>' +
      '</button>' +
    '</li>';
  }

  /* ------------------------------------------------------------------
     Модальный плеер
     ------------------------------------------------------------------ */
  function openPlayer(item) {
    var emb = item && item.src ? L.embed.parse(item.src) : null;
    if (!emb) return;
    var title = item.title || 'Видео';
    var provider = L.embed.label[emb.provider] || 'Видео';
    var vertical = isVertical(item, emb);

    var fig = L.h('figure', { class: 'video-player ' + (vertical ? 'video-player--vertical' : 'video-player--wide') });
    var frame = L.h('div', { class: 'video-player__frame is-loading' });
    var media;

    if (emb.provider === 'file') {
      media = L.h('video', { class: 'video-player__video', controls: true, playsinline: true, preload: 'auto', autofocus: true });
      if (item.poster) L.media.set(media, item.poster, 'poster');
      var done = function () { frame.classList.remove('is-loading'); };
      media.addEventListener('loadeddata', done, { once: true });
      media.addEventListener('error', done, { once: true });
      media.addEventListener('loadedmetadata', function () {
        var w = media.videoWidth, h = media.videoHeight;
        if (!w || !h) return;
        var r = w / h;
        frame.style.setProperty('--ar', w + ' / ' + h);
        frame.style.setProperty('--r', r.toFixed(4));
        fig.classList.toggle('video-player--wide', r > 1.05);
        fig.classList.toggle('video-player--vertical', r <= 1.05);
        frame.style.setProperty('--maxw', r > 1.05 ? '960px' : (r > .9 ? '640px' : '460px'));
      }, { once: true });
      L.media.resolve(emb.url).then(function (u) {
        if (!u) { done(); return; }
        media.src = u;
        var p = media.play();
        if (p && p.catch) p.catch(function () {});
      });
    } else {
      media = L.h('iframe', {
        class: 'video-player__iframe',
        src: emb.embedUrl,
        title: title + ' (' + provider + ')',
        allow: 'autoplay; encrypted-media; fullscreen; picture-in-picture; screen-wake-lock',
        allowfullscreen: true,
        referrerpolicy: 'strict-origin-when-cross-origin'
      });
      media.addEventListener('load', function () { frame.classList.remove('is-loading'); }, { once: true });
      setTimeout(function () { frame.classList.remove('is-loading'); }, 8000);
    }
    frame.appendChild(media);
    fig.appendChild(frame);

    var cap = L.h('figcaption', { class: 'video-player__caption' },
      L.h('span', { class: 'video-player__title', text: title }),
      emb.provider !== 'file' ? L.h('span', { class: 'video-player__badge', text: provider }) : null
    );
    if (emb.provider !== 'file' && /^https?:/.test(item.src)) {
      cap.appendChild(L.h('a', {
        class: 'video-player__ext', href: item.src, target: '_blank', rel: 'noopener noreferrer',
        html: 'Открыть на сайте ' + L.esc(provider) + ' ' + L.icon('external-link', { size: 'sm' })
      }));
    }
    fig.appendChild(cap);

    L.ui.modal.open({
      bare: true,
      className: 'video-modal',
      label: 'Видео «' + title + '»',
      content: fig,
      onClose: function () {
        if (media.tagName === 'VIDEO') {
          try { media.pause(); media.removeAttribute('src'); media.load(); } catch (e) {}
        } else {
          try { media.src = 'about:blank'; } catch (e) {}
          media.remove();
        }
      }
    });
  }

  /* ------------------------------------------------------------------
     Секция
     ------------------------------------------------------------------ */
  L.section('video', {
    className: 'section video-section',

    render: function (c) {
      var v = (c && c.video) || {}, list = items(c);
      if (!list.length) return false;
      return wave('top') + wave('bottom') +
        '<div class="video__bg" aria-hidden="true">' + bubbles() + '</div>' +
        '<div class="video">' +
          '<div class="container video__head">' +
            '<div class="section__head video__intro">' +
              '<h2 id="video-title" class="section__title" data-reveal="foam">' + L.esc(v.title || 'Видео') + '</h2>' +
              (v.lead ? '<p class="section__lead" data-reveal="rise" data-reveal-delay="0.1">' + L.esc(v.lead) + '</p>' : '') +
            '</div>' +
          '</div>' +
          '<div class="video__viewport" id="video-viewport" data-lenis-prevent-horizontal>' +
            '<ul class="video__track" role="list" data-reveal="stagger">' + list.map(card).join('') + '</ul>' +
          '</div>' +
          '<div class="container video__controls">' +
            '<div class="video__nav">' +
              '<button type="button" class="btn btn--ghost btn--icon video__arrow video__arrow--prev" aria-controls="video-viewport" aria-label="Предыдущие видео" disabled>' + L.icon('chevron-left') + '</button>' +
              '<button type="button" class="btn btn--ghost btn--icon video__arrow video__arrow--next" aria-controls="video-viewport" aria-label="Следующие видео">' + L.icon('chevron-right') + '</button>' +
            '</div>' +
            '<div class="video__progress" aria-hidden="true" hidden><span class="video__progress-bar"></span></div>' +
          '</div>' +
        '</div>';
    },

    init: function (el, c) {
      var list = items(c);
      var root = L.$('.video', el), vp = L.$('.video__viewport', el), track = L.$('.video__track', el);
      var prev = L.$('.video__arrow--prev', el), next = L.$('.video__arrow--next', el);
      var progress = L.$('.video__progress', el), bar = L.$('.video__progress-bar', el);
      if (!root || !vp || !track) return;

      var offs = [], raf = 0, ringRaf = 0, hover = {}, drag = null, suppress = false, dead = false;
      function on(t, ev, fn, opt) { t.addEventListener(ev, fn, opt); offs.push(function () { t.removeEventListener(ev, fn, opt); }); }
      var canPreview = function () {
        var saveData = navigator.connection && navigator.connection.saveData;
        return L.motion.ok && L.motion.fine && !saveData && !document.hidden;
      };

      /* --- Переполнение, стрелки, полоса прогресса ----------------------- */
      function measure() {
        raf = 0;
        if (dead) return;
        var max = vp.scrollWidth - vp.clientWidth, has = max > 8;
        root.classList.toggle('has-overflow', has);
        progress.hidden = !has;
        if (prev) prev.disabled = !has || vp.scrollLeft <= 2;
        if (next) next.disabled = !has || vp.scrollLeft >= max - 2;
        if (has) {
          var frac = vp.clientWidth / vp.scrollWidth, p = L.clamp(vp.scrollLeft / max, 0, 1);
          bar.style.width = (frac * 100).toFixed(2) + '%';
          bar.style.transform = 'translateX(' + (p * (1 / frac - 1) * 100).toFixed(2) + '%)';
        }
      }
      function schedule() { if (!raf) raf = requestAnimationFrame(measure); }
      on(vp, 'scroll', schedule, { passive: true });
      on(window, 'resize', schedule, { passive: true });
      if ('ResizeObserver' in window) {
        var ro = new ResizeObserver(schedule);
        ro.observe(vp); ro.observe(track);
        offs.push(function () { ro.disconnect(); });
      }
      measure();

      function stepSize() {
        var item = L.$('.video__item', track);
        var gap = parseFloat(getComputedStyle(track).columnGap) || 16;
        return item ? item.getBoundingClientRect().width + gap : vp.clientWidth * .8;
      }
      function go(dir) {
        var s = stepSize(), n = Math.max(1, Math.floor((vp.clientWidth * .8) / s));
        vp.scrollBy({ left: dir * n * s, behavior: L.motion.ok ? 'smooth' : 'auto' });
      }
      if (prev) on(prev, 'click', function () { go(-1); });
      if (next) on(next, 'click', function () { go(1); });

      /* --- Перетаскивание мышью (на сенсорных экранах — родная прокрутка) - */
      on(vp, 'pointerdown', function (e) {
        if (e.pointerType !== 'mouse' || e.button !== 0) return;
        if (vp.scrollWidth - vp.clientWidth <= 2) return;
        drag = { x: e.clientX, left: vp.scrollLeft, moved: false };
      });
      on(window, 'pointermove', function (e) {
        if (!drag) return;
        var dx = e.clientX - drag.x;
        if (!drag.moved && Math.abs(dx) > 5) { drag.moved = true; root.classList.add('is-dragging'); stopPreview(); }
        if (drag.moved) { vp.scrollLeft = drag.left - dx; e.preventDefault(); }
      });
      function endDrag() {
        if (!drag) return;
        if (drag.moved) { suppress = true; setTimeout(function () { suppress = false; }, 80); }
        drag = null;
        root.classList.remove('is-dragging');
      }
      on(window, 'pointerup', endDrag);
      on(window, 'pointercancel', endDrag);
      on(vp, 'dragstart', function (e) { e.preventDefault(); });

      /* --- Открытие плеера ------------------------------------------------ */
      on(vp, 'click', function (e) {
        if (suppress) { e.preventDefault(); e.stopPropagation(); suppress = false; return; }
        var btn = e.target.closest && e.target.closest('.video__card[data-index]');
        if (!btn) return;
        stopPreview();
        openPlayer(list[+btn.getAttribute('data-index')]);
      });

      /* --- Клавиатура: стрелки переходят между роликами ------------------- */
      on(track, 'keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        var btns = L.$$('button.video__card', track), i = btns.indexOf(document.activeElement);
        if (i === -1) return;
        var t = btns[i + (e.key === 'ArrowRight' ? 1 : -1)];
        if (!t) return;
        e.preventDefault();
        t.focus({ preventScroll: true });
        t.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: L.motion.ok ? 'smooth' : 'auto' });
      });

      /* --- Видео-файлы: кадр вместо постера, длительность, превью --------- */
      function ensureSrc(v, item) {
        if (v.getAttribute('data-ready') === '1') return Promise.resolve(true);
        return L.media.resolve(item.src).then(function (u) {
          if (!u || dead) return false;
          v.setAttribute('data-ready', '1');
          v.muted = true;
          v.src = u;
          return true;
        });
      }
      function showFrame(v) {
        var d = v.duration;
        try { v.currentTime = Math.min(.6, d && isFinite(d) ? d / 4 : .6); } catch (e) {}
      }

      L.$$('.video__card[data-index]', track).forEach(function (btn) {
        var item = list[+btn.getAttribute('data-index')];
        var emb = item && L.embed.parse(item.src);
        if (!emb || emb.provider !== 'file') return;
        var frameV = L.$('.video__poster--frame', btn), badge = L.$('.video__badge--time', btn);
        var onMeta = function (v) {
          var t = duration(v.duration);
          if (badge && t) { badge.textContent = t; badge.hidden = false; }
        };

        if (frameV) {
          var loaded = false, stopObs = null;
          stopObs = L.observe(btn, function (vis) {
            if (!vis || loaded || dead) return;
            loaded = true;
            if (stopObs) stopObs();
            frameV.preload = 'metadata';
            frameV.addEventListener('loadedmetadata', function () { onMeta(frameV); showFrame(frameV); }, { once: true });
            ensureSrc(frameV, item);
          }, { rootMargin: '300px' });
          offs.push(function () { if (stopObs) stopObs(); });
        }

        on(btn, 'mouseenter', function () { startPreview(btn, item, onMeta); });
        on(btn, 'mouseleave', function () { if (hover.card === btn) stopPreview(); });
      });

      function startPreview(btn, item, onMeta) {
        if (!canPreview() || (drag && drag.moved)) return;
        stopPreview();
        var v = L.$('.video__poster--frame', btn) || L.$('.video__preview', btn);
        if (!v) {
          v = L.h('video', { class: 'video__preview', muted: true, playsinline: true, loop: true, preload: 'auto', tabindex: '-1', 'aria-hidden': 'true', disablepictureinpicture: true });
          v.addEventListener('loadedmetadata', function () { onMeta(v); });
          L.$('.video__layer', btn).appendChild(v);
        }
        v.muted = true; v.loop = true;
        hover = { card: btn, video: v };
        ensureSrc(v, item).then(function (ok) {
          if (!ok || hover.card !== btn) return;
          var p = v.play();
          var go = function () {
            if (hover.card !== btn) { v.pause(); return; }
            btn.classList.add('is-previewing');
            tickRing();
          };
          if (p && p.then) p.then(go, function () {}); else go();
        });
      }
      function stopPreview() {
        var h = hover;
        hover = {};
        cancelAnimationFrame(ringRaf); ringRaf = 0;
        if (!h.card) return;
        h.card.classList.remove('is-previewing');
        var circle = L.$('.video__ring circle', h.card);
        if (circle) circle.style.strokeDashoffset = '';
        if (h.video) {
          try { h.video.pause(); } catch (e) {}
          if (h.video.classList.contains('video__poster--frame')) showFrame(h.video);
        }
      }
      function tickRing() {
        var h = hover;
        if (!h.video) return;
        var circle = L.$('.video__ring circle', h.card), v = h.video, d = v.duration;
        if (circle && d && isFinite(d)) circle.style.strokeDashoffset = String(100 - (v.currentTime / d) * 100);
        ringRaf = requestAnimationFrame(tickRing);
      }

      /* --- Видимость секции и вкладки -------------------------------------- */
      var stopVis = L.observe(el, function (vis) {
        el.classList.toggle('is-onscreen', vis);
        if (!vis) stopPreview();
      }, { rootMargin: '0px' });
      offs.push(stopVis);
      on(document, 'visibilitychange', function () { if (document.hidden) stopPreview(); });

      el.__video = function () {
        dead = true;
        stopPreview();
        cancelAnimationFrame(raf);
        offs.forEach(function (f) { try { f(); } catch (e) {} });
        offs = [];
        L.$$('video', el).forEach(function (v) { try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {} });
      };
    },

    destroy: function (el) {
      if (el.__video) { el.__video(); el.__video = null; }
      el.classList.remove('is-onscreen');
    }
  });
})();
