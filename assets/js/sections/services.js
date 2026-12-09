/* =====================================================================
   ЛиЛу — секция «Услуги и цены» (services)
   Прайс как меню салона: вкладки категорий с «пенной» подложкой,
   строки с отточием до цены, поиск по всем услугам, взмах гребня
   при смене категории. Источник данных — content.services.
   ===================================================================== */
(function () {
  'use strict';
  var L = window.Lilu; if (!L) return;

  var PET = { dog: 'Собака', cat: 'Кошка' };
  var lastActive = null;   /* id выбранной категории — переживает повторный render (предпросмотр) */
  var state = null;

  /* ---------- данные ---------- */
  function getCats(c) {
    return ((c.services || {}).categories || []).filter(function (x) { return x && (x.title || (x.items || []).length); });
  }
  function norm(s) { return String(s == null ? '' : s).toLowerCase().replace(/ё/g, 'е'); }
  function toTerms(q) { return norm(q).split(/\s+/).filter(Boolean); }
  function plural(n) { return L.fmt.plural(n, ['услуга', 'услуги', 'услуг']); }

  /* Подсветка совпадений: экранирует текст и оборачивает найденное в <mark> */
  function highlight(text, terms) {
    text = String(text == null ? '' : text);
    if (!terms || !terms.length) return L.esc(text);
    var n = norm(text);
    if (n.length !== text.length) return L.esc(text);
    var ranges = [];
    terms.forEach(function (t) {
      var from = 0, k;
      while (t && (k = n.indexOf(t, from)) !== -1) { ranges.push([k, k + t.length]); from = k + t.length; }
    });
    if (!ranges.length) return L.esc(text);
    ranges.sort(function (a, b) { return a[0] - b[0]; });
    var merged = [ranges[0]];
    for (var i = 1; i < ranges.length; i++) {
      var last = merged[merged.length - 1];
      if (ranges[i][0] <= last[1]) last[1] = Math.max(last[1], ranges[i][1]); else merged.push(ranges[i]);
    }
    var out = '', pos = 0;
    merged.forEach(function (m) { out += L.esc(text.slice(pos, m[0])) + '<mark>' + L.esc(text.slice(m[0], m[1])) + '</mark>'; pos = m[1]; });
    return out + L.esc(text.slice(pos));
  }

  /* ---------- разметка ---------- */
  function hasValue(p) { return !(p === null || p === undefined || p === ''); }
  function priceHTML(it) {
    var p = it.price, numeric = hasValue(p) && isFinite(Number(p)) && Number(p) !== 0;
    var cls = 'services__price';
    if (!numeric) cls += ' services__price--note';
    if (hasValue(p) && Number(p) === 0) cls += ' services__price--gift';
    var html = L.esc(L.fmt.price(it)).replace('₽', '<span class="services__rub">₽</span>');
    return '<span class="' + cls + '">' + html + '</span>';
  }
  function popHTML() {
    return '<span class="services__pop">' + L.icon('bow', { cls: 'icon--bow' }) + L.icon('snowflake', { cls: 'icon--ny' }) +
      '<span class="visually-hidden">, популярная услуга</span></span>';
  }
  function rowHTML(it, o) {
    o = o || {};
    var t = o.terms || null, id = it.id || '', pet = PET[it.pet] || '';
    var single = !it.desc && !it.duration;
    var cls = 'services__row' + (single ? ' services__row--single' : '') + (o.cat ? ' services__row--found' : '') + (it.popular ? ' is-popular' : '');
    return '<li class="' + cls + '" data-id="' + L.esc(id) + '">' +
      (o.cat ? '<span class="services__cat">' + L.icon(o.cat.icon || 'tag', { size: 'sm' }) + highlight(o.cat.title, t) + '</span>' : '') +
      '<h3 class="services__name">' + highlight(it.name, t) + (it.popular ? popHTML() : '') + '</h3>' +
      '<span class="services__leader" aria-hidden="true"></span>' +
      '<div class="services__pricebox">' + priceHTML(it) +
        '<button type="button" class="services__book" data-action="book" data-service="' + L.esc(id) + '"' +
          (pet ? ' data-pet="' + L.esc(pet) + '"' : '') + ' data-source="services" aria-label="Записаться: ' + L.esc(it.name || 'услуга') + '">' +
          L.icon('calendar-check') + '<span class="services__book-text">Записаться</span>' +
        '</button>' +
      '</div>' +
      (it.desc ? '<p class="services__desc">' + highlight(it.desc, t) + '</p>' : '') +
      (it.duration ? '<span class="services__dur">' + L.icon('clock', { size: 'sm' }) + '<span class="visually-hidden">Длительность: </span>' + L.esc(it.duration) + '</span>' : '') +
    '</li>';
  }
  function tabHTML(cat, i, active) {
    var n = (cat.items || []).length;
    return '<button type="button" class="services__tab" role="tab" id="svc-tab-' + i + '" aria-controls="svc-panel-' + i + '"' +
      ' aria-selected="' + (active ? 'true' : 'false') + '" tabindex="' + (active ? '0' : '-1') + '" data-index="' + i + '">' +
      '<span class="services__tab-icon">' + L.icon(cat.icon || 'sparkles') + '</span>' +
      '<span class="services__tab-title">' + L.esc(cat.title || 'Без названия') + '</span>' +
      '<span class="services__count">' + n + '<span class="visually-hidden"> ' + plural(n) + '</span></span>' +
    '</button>';
  }
  function panelHTML(cat, i, active) {
    var items = cat.items || [];
    return '<div class="services__panel" role="tabpanel" id="svc-panel-' + i + '" aria-labelledby="svc-tab-' + i + '"' + (active ? '' : ' hidden') + '>' +
      (items.length
        ? '<ul class="services__list" role="list">' + items.map(function (it) { return rowHTML(it); }).join('') + '</ul>'
        : '<p class="services__empty-cat">В этой категории пока нет услуг.</p>') +
    '</div>';
  }

  /* ---------- секция ---------- */
  L.section('services', {
    className: 'section services-section',

    render: function (c) {
      var s = c.services || {}, cats = getCats(c);
      if (!cats.length) return false;
      var active = 0;
      if (lastActive != null) {
        cats.forEach(function (cat, i) { if ((cat.id || String(i)) === lastActive) active = i; });
      }
      var calcHidden = (L.get(c, 'sections.hidden') || []).indexOf('calculator') !== -1;

      return '<div class="container services">' +
        '<div class="services__layout">' +
          '<div class="services__aside">' +
            '<div class="services__head">' +
              '<h2 id="services-title" class="section__title services__title">' + L.esc(s.title || 'Услуги и цены') + '</h2>' +
              (s.lead ? '<p class="services__lead">' + L.esc(s.lead) + '</p>' : '') +
            '</div>' +
            '<div class="services__tabs-scroll" data-lenis-prevent>' +
              '<div class="services__tabs" role="tablist" aria-label="Категории услуг">' +
                '<span class="services__foam" aria-hidden="true"><i></i><i></i><i></i></span>' +
                cats.map(function (cat, i) { return tabHTML(cat, i, i === active); }).join('') +
              '</div>' +
            '</div>' +
            '<div class="services__search" role="search">' +
              '<label class="visually-hidden" for="svc-search">Найти услугу</label>' +
              L.icon('search', { cls: 'services__search-icon' }) +
              '<input class="input services__search-input" id="svc-search" type="search" placeholder="Найти услугу" autocomplete="off" enterkeyhint="search" spellcheck="false">' +
            '</div>' +
            '<div class="services__foot">' +
              (s.note ? '<p class="services__note">' + L.esc(s.note) + '</p>' : '') +
              (calcHidden ? '' : '<a class="services__calc" href="#raschet">' + L.icon('receipt') + '<span>Рассчитать стоимость</span></a>') +
            '</div>' +
          '</div>' +
          '<div class="services__stage">' +
            '<span class="services__comb" aria-hidden="true"></span>' +
            cats.map(function (cat, i) { return panelHTML(cat, i, i === active); }).join('') +
            '<div class="services__results" hidden></div>' +
            '<p class="visually-hidden" aria-live="polite" data-svc-live></p>' +
          '</div>' +
        '</div>' +
      '</div>';
    },

    init: function (el, c) {
      var st = state = { alive: true, off: [], anims: [] };
      var cats = getCats(c);
      var contacts = c.contacts || {};
      var tablist = L.$('.services__tabs', el);
      var scroller = L.$('.services__tabs-scroll', el);
      var tabs = L.$$('.services__tab', el);
      var foam = L.$('.services__foam', el);
      var panels = L.$$('.services__panel', el);
      var stage = L.$('.services__stage', el);
      var comb = L.$('.services__comb', el);
      var results = L.$('.services__results', el);
      var live = L.$('[data-svc-live]', el);
      var input = L.$('.services__search-input', el);
      var mqDesk = window.matchMedia ? window.matchMedia('(min-width: 1024px)') : null;
      var current = 0, searching = false;
      tabs.forEach(function (t, i) { if (t.getAttribute('aria-selected') === 'true') current = i; });
      if (!tablist || !tabs.length) return;

      function listen(target, evt, fn, opts) {
        target.addEventListener(evt, fn, opts);
        st.off.push(function () { target.removeEventListener(evt, fn, opts); });
      }

      /* «Пенная» подложка под активной вкладкой */
      function placeFoam(animate) {
        var t = tabs[current];
        if (!foam || !t || !st.alive) return;
        if (!animate) foam.classList.add('no-anim');
        foam.style.width = t.offsetWidth + 'px';
        foam.style.height = t.offsetHeight + 'px';
        foam.style.transform = 'translate(' + t.offsetLeft + 'px,' + t.offsetTop + 'px)';
        foam.classList.add('is-set');
        if (!animate) { void foam.offsetWidth; foam.classList.remove('no-anim'); }
        else if (L.motion.ok) { foam.classList.remove('is-moving'); void foam.offsetWidth; foam.classList.add('is-moving'); }
      }
      function updateEdges() {
        if (!scroller) return;
        var max = scroller.scrollWidth - scroller.clientWidth;
        scroller.classList.toggle('can-left', max > 4 && scroller.scrollLeft > 4);
        scroller.classList.toggle('can-right', max > 4 && scroller.scrollLeft < max - 4);
      }
      function setOrient() {
        tablist.setAttribute('aria-orientation', mqDesk && mqDesk.matches ? 'vertical' : 'horizontal');
        placeFoam(false);
        updateEdges();
      }
      function keepVisible(t) {
        if (!scroller || scroller.scrollWidth <= scroller.clientWidth + 2) return;
        var sr = scroller.getBoundingClientRect(), tr = t.getBoundingClientRect(), d = 0;
        if (tr.left < sr.left + 24) d = tr.left - sr.left - 24;
        else if (tr.right > sr.right - 24) d = tr.right - sr.right + 24;
        if (d) scroller.scrollBy({ left: d, behavior: L.motion.ok ? 'smooth' : 'auto' });
      }

      /* Взмах гребня: строки проявляются шторкой слева направо вслед за гребнем */
      function sweep(target) {
        st.anims.forEach(function (a) { try { a.cancel(); } catch (e) {} });
        st.anims = [];
        el.classList.remove('services--await');
        if (!L.motion.ok || !target || !target.animate || target.hidden) return;
        var rows = L.$$('.services__row', target);
        if (!rows.length) return;
        var ease = 'cubic-bezier(.65,0,.35,1)', step = 38;
        var dur = Math.min(900, 560 + rows.length * 40);
        rows.forEach(function (r, k) {
          st.anims.push(r.animate([
            { clipPath: 'inset(-14px 100% -14px -14px)', opacity: 0.35, transform: 'translateX(-10px)' },
            { clipPath: 'inset(-14px -14px -14px -14px)', opacity: 1, transform: 'translateX(0)' }
          ], { duration: dur, delay: k * step, easing: ease, fill: 'backwards' }));
        });
        var h = target.offsetHeight, w = stage.clientWidth;
        if (comb && comb.animate && h > 0) {
          comb.style.top = target.offsetTop + 'px';
          comb.style.height = h + 'px';
          st.anims.push(comb.animate([
            { transform: 'translateX(-36px) rotate(-4deg)', opacity: 0 },
            { opacity: 1, offset: 0.12 },
            { opacity: 1, offset: 0.8 },
            { transform: 'translateX(' + w + 'px) rotate(3deg)', opacity: 0 }
          ], { duration: dur + rows.length * step, easing: ease }));
        }
      }

      function select(i, o) {
        o = o || {};
        i = (i + tabs.length) % tabs.length;
        var changed = i !== current || searching;
        if (searching) { input.value = ''; clearSearch(); }
        current = i;
        tabs.forEach(function (t, k) {
          var on = k === i;
          t.setAttribute('aria-selected', on ? 'true' : 'false');
          t.tabIndex = on ? 0 : -1;
        });
        panels.forEach(function (p, k) { p.hidden = k !== i; });
        lastActive = cats[i] ? (cats[i].id || String(i)) : null;
        placeFoam(true);
        if (o.focus) { try { tabs[i].focus({ preventScroll: true }); } catch (e) { tabs[i].focus(); } }
        keepVisible(tabs[i]);
        if (changed) sweep(panels[i]);
      }

      /* Поиск по всем категориям */
      function clearSearch() {
        searching = false;
        el.classList.remove('is-searching');
        results.hidden = true;
        results.innerHTML = '';
        if (foam) foam.classList.remove('is-dim');
        panels.forEach(function (p, k) { p.hidden = k !== current; });
        live.textContent = '';
      }
      function doSearch() {
        var terms = toTerms(input.value.trim());
        if (!terms.length) {
          if (searching) { clearSearch(); sweep(panels[current]); }
          return;
        }
        var found = [];
        cats.forEach(function (cat) {
          (cat.items || []).forEach(function (it) {
            var hay = norm([it.name, it.desc, it.priceNote, it.duration, cat.title].join(' '));
            if (terms.every(function (w) { return hay.indexOf(w) !== -1; })) found.push({ it: it, cat: cat });
          });
        });
        var wasSearching = searching;
        searching = true;
        el.classList.add('is-searching');
        panels.forEach(function (p) { p.hidden = true; });
        if (foam) foam.classList.add('is-dim');
        results.hidden = false;
        if (found.length) {
          results.innerHTML =
            '<div class="services__found"><p>Найдено: ' + found.length + ' ' + plural(found.length) + '</p>' +
            '<button type="button" class="services__reset" data-svc-reset>Сбросить поиск</button></div>' +
            '<ul class="services__list" role="list">' + found.map(function (f) { return rowHTML(f.it, { terms: terms, cat: f.cat }); }).join('') + '</ul>';
        } else {
          var ph = contacts.phone, href = contacts.phoneHref || contacts.phone;
          results.innerHTML =
            '<div class="services__none">' +
              '<span class="services__none-icon">' + L.icon('bubbles') + '</span>' +
              '<p class="services__none-title">Такой услуги в прайсе нет</p>' +
              (ph
                ? '<p class="services__none-text">Позвоните, и мастер подскажет, что подойдёт вашему питомцу: <a href="' + L.esc(L.links.tel(href)) + '">' + L.esc(ph) + '</a></p>'
                : '<p class="services__none-text">Попробуйте другое слово или посмотрите все услуги.</p>') +
              '<button type="button" class="btn btn--ghost btn--sm" data-svc-reset>Показать все услуги</button>' +
            '</div>';
        }
        live.textContent = found.length ? ('Найдено ' + found.length + ' ' + plural(found.length)) : 'Ничего не найдено';
        if (!wasSearching) sweep(results);
      }
      var searchLater = L.debounce(function () { if (st.alive) doSearch(); }, 140);

      /* Слушатели */
      listen(tablist, 'click', function (e) {
        var t = e.target.closest('.services__tab');
        if (t) select(+t.getAttribute('data-index'));
      });
      listen(tablist, 'keydown', function (e) {
        var vertical = tablist.getAttribute('aria-orientation') === 'vertical', k = e.key, i;
        if (k === 'ArrowRight' || (vertical && k === 'ArrowDown')) i = current + 1;
        else if (k === 'ArrowLeft' || (vertical && k === 'ArrowUp')) i = current - 1;
        else if (k === 'Home') i = 0;
        else if (k === 'End') i = tabs.length - 1;
        else return;
        e.preventDefault();
        select(i, { focus: true });
      });
      listen(input, 'input', searchLater);
      listen(input, 'keydown', function (e) {
        if (e.key === 'Escape' && input.value) { e.preventDefault(); input.value = ''; doSearch(); }
        if (e.key === 'Enter') { e.preventDefault(); doSearch(); }
      });
      listen(results, 'click', function (e) {
        if (!e.target.closest('[data-svc-reset]')) return;
        input.value = '';
        clearSearch();
        sweep(panels[current]);
        input.focus();
      });
      if (scroller) listen(scroller, 'scroll', updateEdges, { passive: true });

      if (mqDesk) {
        if (mqDesk.addEventListener) listen(mqDesk, 'change', setOrient);
        else if (mqDesk.addListener) { mqDesk.addListener(setOrient); st.off.push(function () { mqDesk.removeListener(setOrient); }); }
      }
      if (window.ResizeObserver) {
        var ro = new ResizeObserver(function () { placeFoam(false); updateEdges(); });
        ro.observe(tablist);
        if (scroller) ro.observe(scroller);
        st.off.push(function () { ro.disconnect(); });
      } else {
        listen(window, 'resize', L.throttle(function () { placeFoam(false); updateEdges(); }, 150));
      }
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (st.alive) { placeFoam(false); updateEdges(); } });

      setOrient();

      /* Первое появление: строки ждут гребня, пока секция не попадёт в кадр */
      if (L.motion.ok && !L.preview && 'IntersectionObserver' in window) {
        el.classList.add('services--await');
        var stop = null, seen = false;
        stop = L.observe(stage, function (visible) {
          if (!visible || seen) return;
          seen = true;
          if (stop) stop();
          sweep(searching ? results : panels[current]);
        }, { threshold: 0, rootMargin: '0px 0px -12% 0px' });
        st.off.push(function () { if (stop) stop(); });
      }
    },

    destroy: function (el) {
      if (!state) return;
      state.alive = false;
      state.anims.forEach(function (a) { try { a.cancel(); } catch (e) {} });
      state.off.forEach(function (fn) { try { fn(); } catch (e) {} });
      state = null;
      if (el) el.classList.remove('services--await', 'is-searching');
    }
  });
})();
