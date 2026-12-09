/* =====================================================================
   ЛиЛу — юридические страницы и 404 (агент 15)
   • Подставляет реквизиты из контента в [data-legal="ключ"]
     (пустые значения — линией для заполнения: Lilu.legal.v),
     ссылки — в [data-legal-href], скрывает [data-legal-if] без значения.
   • Оглавление: свёртывание на мобильных, подсветка текущего раздела,
     пузырь-указатель. Кнопка «Распечатать».
   • 404: собака гонится за пузырями, пузыри лопаются по нажатию.
   ===================================================================== */
(function () {
  'use strict';
  var L = window.Lilu;
  if (!L) return;

  var LEN = { inn: 12, ogrnip: 15, rknNumber: 14, registeredBy: 32, legalAddress: 40, postalAddress: 40, siteUrl: 24, reviewsUrl: 24 };
  var cleanups = [];

  /* ---------------- Значения ---------------- */
  function siteRoot() {
    if (!/^https?:$/.test(location.protocol)) return '';
    var base = document.querySelector('base[href]');
    var path = location.pathname.replace(/[^/]*$/, '');
    if (base) { try { path = new URL(base.href, location.href).pathname; } catch (e) {} }
    return location.origin + path;
  }
  function addr(l) { return l ? [l.zip, 'г. ' + (l.city || 'Красноярск'), l.address].filter(Boolean).join(', ') : ''; }
  function hours(l) {
    if (!l || !l.schedule) return '';
    return L.time.groups(l).map(function (g) { return g.days + ' ' + g.time; }).join(', ');
  }
  function byId(locs, id) { return (locs || []).filter(function (l) { return l && l.id === id; })[0]; }

  function values(c) {
    c = c || {};
    var lg = c.legal || {}, ct = c.contacts || {}, locs = c.locations || [];
    var salon = byId(locs, 'salon') || locs[0], shop = byId(locs, 'shop');
    var site = String(L.get(c, 'seo.siteUrl', '') || '').trim() || siteRoot();
    var shown = site.replace(/\/+$/, '');
    return {
      ownerFull: lg.ownerFull, ownerShort: lg.ownerShort,
      inn: lg.inn, ogrnip: lg.ogrnip, registeredBy: lg.registeredBy,
      legalAddress: lg.legalAddress, postalAddress: lg.legalAddress || addr(salon),
      email: lg.email || ct.email, phone: lg.phone || ct.phone, phone2: ct.phone2,
      rknNumber: lg.rknNumber,
      docsDate: lg.docsDate ? L.fmt.date(lg.docsDate) : '',
      siteUrl: shown, reviewsUrl: shown ? shown + '/#otzyvy' : '',
      brand: L.get(c, 'brand.name', 'ЛиЛу'),
      salonAddress: addr(salon), salonHours: hours(salon),
      shopAddress: addr(shop), shopHours: hours(shop),
      telegram: ct.telegram ? '@' + String(ct.telegram).replace(/^@/, '') : '',
      _tel: ct.phoneHref || lg.phone || ct.phone, _tel2: ct.phone2Href || ct.phone2, _site: site
    };
  }

  /* Неразрывный пробел после «г.», «ул.», «д.», «№» — адрес не рвётся на строки неудачно */
  function nbsp(s) { return s.replace(/(^|[\s,])(г\.|ул\.|д\.|пр\.|№) /g, '$1$2\u00A0'); }

  function fill(c) {
    var v = values(c);
    L.$$('[data-legal]').forEach(function (el) {
      var key = el.getAttribute('data-legal');
      if (!(key in v)) return;
      var val = v[key];
      el.textContent = val ? nbsp(String(val)) : L.legal.v('', LEN[key] || 20);
      el.classList.toggle('is-empty', !val);
      if (key === 'docsDate' && el.tagName === 'TIME' && L.get(c, 'legal.docsDate')) el.setAttribute('datetime', c.legal.docsDate);
    });
    L.$$('[data-legal-href]').forEach(function (el) {
      var key = el.getAttribute('data-legal-href'), href = '';
      if (key === 'email' && v.email) href = L.links.mail(v.email);
      else if (key === 'phone' && v._tel) href = L.links.tel(v._tel);
      else if (key === 'phone2' && v._tel2) href = L.links.tel(v._tel2);
      else if (key === 'siteUrl' && v._site) href = v._site;
      if (href) el.setAttribute('href', href); else el.removeAttribute('href');
    });
    L.$$('[data-legal-if]').forEach(function (el) { el.hidden = !v[el.getAttribute('data-legal-if')]; });
  }

  /* ---------------- Оглавление ---------------- */
  function initToc() {
    var nav = L.$('.legal__toc');
    if (!nav) return;
    var toggle = L.$('.legal__toc-toggle', nav), list = L.$('.legal__toc-list', nav), marker = L.$('.legal__toc-marker', nav);
    var links = L.$$('a[href^="#"]', list);
    var targets = links.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
    var mqMobile = window.matchMedia('(max-width: 960px)');
    var active = -1, ticking = false;

    function setOpen(open) {
      nav.classList.toggle('is-open', open);
      if (toggle) toggle.setAttribute('aria-expanded', String(open));
    }
    if (toggle) toggle.addEventListener('click', function () { setOpen(!nav.classList.contains('is-open')); });
    links.forEach(function (a) {
      a.addEventListener('click', function () { if (mqMobile.matches) setOpen(false); });
    });
    nav.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && mqMobile.matches && nav.classList.contains('is-open')) { setOpen(false); if (toggle) toggle.focus(); }
    });

    function moveMarker() {
      var a = links[active];
      if (!a || !marker) return;
      marker.style.setProperty('--y', (a.offsetTop + a.offsetHeight / 2 - 6) + 'px');
      marker.classList.add('is-on');
      /* держим активный пункт видимым в длинном оглавлении */
      if (!mqMobile.matches && nav.scrollHeight > nav.clientHeight) {
        var top = a.offsetTop - nav.scrollTop;
        if (top < 40 || top > nav.clientHeight - 60) nav.scrollTop = a.offsetTop - nav.clientHeight / 2;
      }
    }
    function update() {
      ticking = false;
      var line = window.innerHeight * 0.32, idx = 0;
      for (var i = 0; i < targets.length; i++) { if (targets[i] && targets[i].getBoundingClientRect().top <= line) idx = i; }
      var doc = document.documentElement;
      if (window.innerHeight + window.scrollY >= doc.scrollHeight - 4) idx = targets.length - 1;
      if (idx === active) return;
      active = idx;
      links.forEach(function (a, i) { if (i === idx) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); });
      moveMarker();
    }
    function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
    var onResize = L.debounce(moveMarker, 120);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    cleanups.push(function () { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onResize); });
    update();
    /* шрифты могли поменять высоты строк */
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(moveMarker);
  }

  function initPrint() {
    L.$$('[data-print]').forEach(function (b) {
      if (b.__liluPrint) return;
      b.__liluPrint = true;
      b.addEventListener('click', function () { window.print(); });
    });
  }

  /* ---------------- 404: пузыри ---------------- */
  function init404() {
    var stage = L.$('[data-e404-stage]');
    if (!stage) return;
    var NS = 'http://www.w3.org/2000/svg';
    var gB = L.$('[data-e404-bubbles]', stage), gD = L.$('[data-e404-drops]', stage), dog = L.$('.e404__dog', stage);
    if (!gB || !gD) return;
    /* места пузырей впереди собаки: x, y, радиус */
    var spots = [[300, 72, 17], [352, 118, 11], [286, 150, 9], [376, 52, 13], [334, 182, 7], [258, 34, 8]];
    var timers = [];

    function make(i) {
      var s = spots[i];
      var x = s[0] + (Math.random() * 16 - 8), y = s[1] + (Math.random() * 14 - 7), r = s[2];
      var outer = document.createElementNS(NS, 'g');
      outer.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')');
      var inner = document.createElementNS(NS, 'g');
      inner.setAttribute('class', 'e404__bubble');
      inner.style.setProperty('--d', (2.4 + Math.random() * 1.8).toFixed(2) + 's');
      inner.style.setProperty('--dl', (-Math.random() * 3).toFixed(2) + 's');
      var hl = 'M' + (-r * .56).toFixed(1) + ' ' + (-r * .18).toFixed(1) + 'a' + (r * .62).toFixed(1) + ' ' + (r * .62).toFixed(1) + ' 0 0 1 ' + (r * .46).toFixed(1) + ' ' + (-r * .44).toFixed(1);
      inner.innerHTML =
        '<circle r="' + Math.max(r + 7, 15) + '" fill="transparent"/>' +
        '<circle r="' + r + '" fill="url(#e404-film)" stroke="currentColor" stroke-opacity=".28" stroke-width="1.5"/>' +
        '<path d="' + hl + '" fill="none" stroke="#fff" stroke-width="' + Math.max(1.3, r * .16).toFixed(1) + '" stroke-linecap="round"/>';
      outer.appendChild(inner);
      gB.appendChild(outer);
      inner.addEventListener('pointerdown', function (e) { e.preventDefault(); pop(outer, inner, x, y, r, i); });
    }

    function pop(outer, inner, x, y, r, i) {
      if (inner.classList.contains('is-pop')) return;
      inner.classList.add('is-pop');
      for (var k = 0; k < 8; k++) {
        var a = (Math.PI * 2 * k) / 8 + Math.random() * .6, d = r + 10 + Math.random() * 16;
        var c = document.createElementNS(NS, 'circle');
        c.setAttribute('cx', x.toFixed(1)); c.setAttribute('cy', y.toFixed(1));
        c.setAttribute('r', (1.3 + Math.random() * 1.8).toFixed(1));
        c.setAttribute('class', 'e404__drop');
        c.style.setProperty('--dx', (Math.cos(a) * d).toFixed(1) + 'px');
        c.style.setProperty('--dy', (Math.sin(a) * d).toFixed(1) + 'px');
        gD.appendChild(c);
        timers.push(setTimeout(c.remove.bind(c), 720));
      }
      if (dog && L.motion.ok) {
        dog.classList.remove('is-jump');
        dog.getBoundingClientRect(); /* перезапуск анимации прыжка */
        dog.classList.add('is-jump');
        timers.push(setTimeout(function () { dog.classList.remove('is-jump'); }, 650));
      }
      timers.push(setTimeout(function () {
        outer.remove();
        timers.push(setTimeout(function () { make(i); }, 800 + Math.random() * 1000));
      }, 400));
    }

    for (var i = 0; i < spots.length; i++) make(i);
    cleanups.push(function () { timers.forEach(clearTimeout); });
  }

  L.module('legal', {
    init: function (c) {
      fill(c);
      initToc();
      initPrint();
      init404();
      /* на юридических страницах нет заставки — вступление сразу завершено */
      if (!L.$('.fx-preloader')) L.intro.finish();
    },
    update: function (c) { fill(c); initPrint(); }
  });
})();
