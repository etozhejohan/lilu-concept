/* =====================================================================
   ЛиЛу — шапка сайта (секция «header») и нижняя мобильная панель
   действий (модуль «floatbar»).
   Шапка: прозрачная над первым экраном, «пенное стекло» после 40px,
   прячется при прокрутке вниз и пружинно возвращается при прокрутке
   вверх. Логотип выпускает мыльный пузырь, подчёркивание меню —
   штрих гребня, статус салона «открыто/закрыто» по Красноярску.
   На мобильных — полноэкранное меню, раскрывающееся пенным кругом.
   ===================================================================== */
(function () {
  'use strict';
  var L = window.Lilu;
  if (!L) return;

  var MQ_MENU = '(max-width: 1179px)';
  var MQ_FLOAT = '(max-width: 820px)';

  /* ---------- Общие помощники ---------- */
  function isHome() { return (document.body.getAttribute('data-page') || 'home') === 'home'; }
  function navHref(href) {
    if (!href) return '#';
    if (href.charAt(0) === '#' && !isHome()) return 'index.html' + href;
    return href;
  }
  function salonOf(c) {
    var locs = (c && c.locations) || [];
    for (var i = 0; i < locs.length; i++) if (locs[i] && locs[i].id === 'salon') return locs[i];
    return locs[0] || null;
  }
  function statusInfo(c) {
    var loc = salonOf(c);
    if (!loc) return null;
    var s = L.time.status(loc);
    if (!s || s.unknown || !s.text) return null;
    /* Короткая форма для шапки: «Откроется сегодня в 10:00» (серая точка уже говорит «закрыто») */
    var compact = s.open ? s.text : s.text.replace(/^Закрыто,\s*о/, 'О');
    return { open: !!s.open, soon: !!s.closingSoon, text: s.text, compact: compact };
  }
  function statusMod(s) { return s.open ? (s.soon ? 'is-soon' : 'is-open') : 'is-closed'; }
  function mm(q) { return window.matchMedia ? window.matchMedia(q) : { matches: false, addEventListener: function () {}, removeEventListener: function () {} }; }
  function onMq(mq, fn) {
    if (mq.addEventListener) { mq.addEventListener('change', fn); return function () { mq.removeEventListener('change', fn); }; }
    if (mq.addListener) { mq.addListener(fn); return function () { mq.removeListener(fn); }; }
    return function () {};
  }
  function telHref(ct) { return L.links.tel(ct.phoneHref || ct.phone); }
  function tgHandle(u) { return '@' + String(u || '').replace(/^https?:\/\/t\.me\//, '').replace(/^@/, '').replace(/\/$/, ''); }
  function anyModalOpen() { return !!document.querySelector('.l-modal'); }

  /* Блокировка прокрутки (как у модалок ядра) */
  function lockScroll() {
    document.documentElement.classList.add('no-scroll');
    if (L.lenis) L.lenis.stop();
  }
  function unlockScroll() {
    if (anyModalOpen()) return;
    document.documentElement.classList.remove('no-scroll');
    if (L.lenis) L.lenis.start();
  }

  /* ------------------------------------------------------------------
     Разметка шапки
     ------------------------------------------------------------------ */
  function messengers(ct) {
    var out = [];
    if (ct.telegram) out.push({ href: L.links.telegram(ct.telegram), icon: 'telegram', title: 'Telegram', sub: tgHandle(ct.telegram) });
    if (ct.max) out.push({ href: L.links.max(ct.max), icon: 'message-circle', title: 'MAX', sub: 'Мессенджер MAX' });
    if (ct.whatsapp) out.push({ href: L.links.whatsapp(ct.whatsapp), icon: 'message-square-text', title: 'WhatsApp', sub: '' });
    if (ct.vk) out.push({ href: L.links.vk(ct.vk), icon: 'users', title: 'ВКонтакте', sub: '' });
    return out;
  }

  function renderHeader(c) {
    var esc = L.esc, brand = c.brand || {}, ct = c.contacts || {}, ny = c.newYear || {};
    var home = isHome();
    var name = brand.name || 'ЛиЛу';
    var logoInner = brand.logo
      ? '<img class="site-logo__img" data-media="' + esc(brand.logo) + '" alt="' + esc(name) + '">'
      : '<span class="site-logo__word">' + esc(name) + '</span>';

    var nav = (c.nav || []).filter(function (n) { return n && n.title; }).map(function (n) {
      return '<li class="site-nav__item"><a class="site-nav__link" href="' + esc(navHref(n.href)) + '" data-nav-target="' + esc(n.href || '') + '"><span>' + esc(n.title) + '</span></a></li>';
    }).join('');

    var st = statusInfo(c);
    var status = st
      ? '<a class="site-status ' + statusMod(st) + '" href="' + esc(navHref('#kontakty')) + '" title="' + esc(st.text) + '" data-status="compact"><span class="site-status__dot" aria-hidden="true"></span><span class="site-status__text">' + esc(st.compact) + '</span></a>'
      : '';
    var phone = ct.phone ? '<a class="site-header__phone" href="' + esc(telHref(ct)) + '">' + esc(ct.phone) + '</a>' : '';

    var nyBtn = ny.mode === 'off' ? '' :
      '<button class="site-header__icon site-header__ny" type="button" aria-pressed="false" data-ny-toggle>' +
        '<span class="site-header__ny-icon">' + L.icon('snowflake') + '</span>' +
        '<span class="visually-hidden">Новогодний режим</span>' +
        '<span class="site-header__tip" aria-hidden="true">Новогодний режим</span>' +
      '</button>';
    var a11yBtn =
      '<button class="site-header__icon site-header__a11y" type="button" data-a11y-toggle aria-controls="fx-a11y" aria-expanded="false">' + L.icon('accessibility') +
        '<span class="visually-hidden">Удобное чтение</span>' +
        '<span class="site-header__tip" aria-hidden="true">Удобное чтение</span>' +
      '</button>';
    var cta = home
      ? '<a class="btn site-header__cta" href="#zapis" data-action="book" data-source="header">Записаться</a>'
      : '<a class="btn site-header__cta" href="index.html#zapis">Записаться</a>';
    var burger =
      '<button class="site-header__burger" type="button" aria-expanded="false" aria-controls="site-menu" aria-label="Открыть меню" data-burger>' +
        '<span class="site-header__burger-lines" aria-hidden="true"><i></i><i></i><i></i></span>' +
      '</button>';

    return '<div class="site-header__inner container">' +
        '<a class="site-logo" href="' + (home ? '#top' : 'index.html') + '" data-ny-hat aria-label="' + esc(name) + ', на главную">' + logoInner + '</a>' +
        (nav ? '<nav class="site-nav" aria-label="Основное меню"><ul class="site-nav__list" role="list">' + nav + '</ul></nav>' : '') +
        '<div class="site-header__actions">' +
          ((status || phone) ? '<div class="site-header__contact">' + status + phone + '</div>' : '') +
          nyBtn + a11yBtn + cta + burger +
        '</div>' +
      '</div>';
  }

  /* Полноэкранное мобильное меню (монтируется в body, чтобы transform шапки не ломал fixed) */
  function renderMenu(c) {
    var esc = L.esc, ct = c.contacts || {}, home = isHome();
    var nav = (c.nav || []).filter(function (n) { return n && n.title; });
    var items = nav.map(function (n, i) {
      return '<li style="--i:' + i + '"><a class="site-menu__link" href="' + esc(navHref(n.href)) + '" data-nav-target="' + esc(n.href || '') + '">' + esc(n.title) + '</a></li>';
    }).join('');
    var st = statusInfo(c), loc = salonOf(c);
    var msgs = messengers(ct).map(function (m) {
      return '<a class="site-menu__msg" href="' + esc(m.href) + '" target="_blank" rel="noopener">' + L.icon(m.icon) + '<span>' + esc(m.title) + '</span><span class="visually-hidden"> (откроется в новой вкладке)</span></a>';
    }).join('');
    return '<div class="site-menu__bubbles" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>' +
      '<div class="site-menu__inner container">' +
        (items ? '<nav class="site-menu__nav" aria-label="Меню"><ul class="site-menu__list" role="list">' + items + '</ul></nav>' : '') +
        '<div class="site-menu__foot" style="--i:' + nav.length + '">' +
          (st ? '<a class="site-status site-menu__status ' + statusMod(st) + '" href="' + esc(navHref('#kontakty')) + '" data-status><span class="site-status__dot" aria-hidden="true"></span><span class="site-status__text">' + esc(st.text) + '</span></a>' : '') +
          (ct.phone ? '<a class="site-menu__phone" href="' + esc(telHref(ct)) + '">' + L.icon('phone') + '<span>' + esc(ct.phone) + '</span></a>' : '') +
          (msgs ? '<div class="site-menu__msgs">' + msgs + '</div>' : '') +
          (home
            ? '<a class="btn btn--lg btn--block site-menu__cta" href="#zapis" data-action="book" data-source="menu">Записаться</a>'
            : '<a class="btn btn--lg btn--block site-menu__cta" href="index.html#zapis">Записаться</a>') +
          '<div class="site-menu__row">' +
            (loc && loc.address ? '<span class="site-menu__addr">' + L.icon('map-pin') + '<span>' + esc(loc.address) + (loc.area ? ', ' + esc(loc.area) : '') + '</span></span>' : '') +
            '<button class="site-menu__a11y" type="button" data-a11y-toggle aria-controls="fx-a11y" aria-expanded="false">' + L.icon('accessibility') + '<span>Удобное чтение</span></button>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  /* ------------------------------------------------------------------
     Секция «header»
     ------------------------------------------------------------------ */
  var S = null; /* состояние текущего экземпляра (для destroy) */

  function setupHeader(el, c) {
    var s = S = {
      el: el, c: c, home: isHome(), cleanups: [], timers: [],
      lastY: Math.max(0, window.scrollY || 0), acc: 0, hidden: false, menuOpen: false, ticking: false,
      inerted: [], menu: null, hint: null
    };
    function later(fn, ms) { var t = setTimeout(fn, ms); s.timers.push(t); return t; }
    function listen(target, type, fn, opts) { target.addEventListener(type, fn, opts); s.cleanups.push(function () { target.removeEventListener(type, fn, opts); }); }

    if (!s.home) el.classList.add('is-solid'); else el.classList.remove('is-solid');
    el.classList.remove('is-hidden', 'is-menu-open');

    var burger = L.$('[data-burger]', el);
    var nyBtn = L.$('[data-ny-toggle]', el);
    var logo = L.$('.site-logo', el);

    /* ---------- Прокрутка: стекло + прятки ---------- */
    function setHidden(v) {
      if (s.hidden === v) return;
      s.hidden = v;
      el.classList.toggle('is-hidden', v);
      if (v) hideHint();
    }
    function focusVisibleInside() {
      try { return !!el.querySelector(':focus-visible'); } catch (e) { return el.contains(document.activeElement) && document.activeElement !== document.body; }
    }
    function frame() {
      s.ticking = false;
      var y = Math.max(0, window.scrollY || window.pageYOffset || 0);
      el.classList.toggle('is-scrolled', y > 40);
      var d = y - s.lastY;
      s.lastY = y;
      if (s.menuOpen) return;
      if ((d > 0 && s.acc < 0) || (d < 0 && s.acc > 0)) s.acc = 0;
      s.acc += d;
      if (y < 120) setHidden(false);
      else if (s.acc > 14 && !focusVisibleInside()) setHidden(true);
      else if (s.acc < -10) setHidden(false);
    }
    listen(window, 'scroll', function () { if (!s.ticking) { s.ticking = true; requestAnimationFrame(frame); } }, { passive: true });
    listen(el, 'focusin', function () { setHidden(false); });
    frame();

    /* ---------- Логотип: мыльный пузырь на ховер ---------- */
    var lastBubble = 0;
    function bubble() {
      if (!logo || !L.motion.ok) return;
      var now = Date.now();
      if (now - lastBubble < 700) return;
      lastBubble = now;
      var fx = L.h('span', { class: 'site-logo__fx', 'aria-hidden': 'true' });
      fx.style.setProperty('--bx', (52 + Math.random() * 30).toFixed(1) + '%');
      fx.style.setProperty('--drift', (Math.random() * 12 - 4).toFixed(1) + 'px');
      fx.innerHTML = '<span class="site-logo__bubble"></span><span class="site-logo__drops"><i style="--a:20deg"></i><i style="--a:110deg"></i><i style="--a:200deg"></i><i style="--a:290deg"></i></span>';
      logo.appendChild(fx);
      later(function () { fx.remove(); }, 1400);
    }
    if (logo) {
      listen(logo, 'mouseenter', bubble);
      listen(logo, 'focus', bubble);
      listen(logo, 'click', function () { if (s.menuOpen) closeMenu(false, true); });
    }

    /* ---------- Активный раздел меню ---------- */
    function navLinks() { return L.$$('[data-nav-target]', el).concat(s.menu ? L.$$('[data-nav-target]', s.menu) : []); }
    function setActive(id) {
      navLinks().forEach(function (a) {
        var on = !!id && a.getAttribute('data-nav-target') === '#' + id;
        a.classList.toggle('is-active', on);
        if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      });
    }
    function syncNavVisibility() {
      if (!s.home) return;
      navLinks().forEach(function (a) {
        var t = a.getAttribute('data-nav-target') || '';
        if (t.charAt(0) !== '#' || t.length < 2) return;
        var target = document.getElementById(t.slice(1));
        var li = a.closest('li');
        if (li) li.hidden = !target || target.hidden;
      });
    }
    if (s.home && 'IntersectionObserver' in window) {
      var targets = [];
      (c.nav || []).forEach(function (n) {
        var h = n && n.href;
        if (!h || h.charAt(0) !== '#' || h.length < 2) return;
        var t = document.getElementById(h.slice(1));
        if (t && targets.indexOf(t) === -1) targets.push(t);
      });
      targets.sort(function (a, b) { return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1; });
      var visible = new Set();
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { if (e.isIntersecting) visible.add(e.target); else visible.delete(e.target); });
        var active = null;
        for (var i = 0; i < targets.length; i++) if (visible.has(targets[i])) { active = targets[i]; break; }
        setActive(active ? active.id : null);
      }, { rootMargin: '-40% 0px -55% 0px', threshold: 0 });
      targets.forEach(function (t) { io.observe(t); });
      s.cleanups.push(function () { io.disconnect(); });
    }
    s.cleanups.push(L.on('sections:rendered', syncNavVisibility));
    later(syncNavVisibility, 0);

    /* ---------- Статус салона: обновление раз в минуту ---------- */
    function refreshStatus() {
      var st = statusInfo(s.c);
      var nodes = L.$$('[data-status]', el).concat(s.menu ? L.$$('[data-status]', s.menu) : []);
      nodes.forEach(function (node) {
        if (!st) { node.hidden = true; return; }
        node.hidden = false;
        node.classList.remove('is-open', 'is-soon', 'is-closed');
        node.classList.add(statusMod(st));
        var t = node.querySelector('.site-status__text');
        var txt = node.getAttribute('data-status') === 'compact' ? st.compact : st.text;
        if (t && t.textContent !== txt) t.textContent = txt;
        if (node.hasAttribute('title')) node.setAttribute('title', st.text);
      });
    }
    var now = new Date();
    later(function () {
      refreshStatus();
      var iv = setInterval(refreshStatus, 60000);
      s.cleanups.push(function () { clearInterval(iv); });
    }, (60 - now.getSeconds()) * 1000 - now.getMilliseconds() + 50);
    listen(document, 'visibilitychange', function () { if (!document.hidden) refreshStatus(); });

    /* ---------- Новогодний режим ---------- */
    var nyOn = null;
    function syncNy(on, silent) {
      if (!nyBtn || nyOn === on) return;
      var was = nyOn;
      nyOn = on;
      nyBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      nyBtn.classList.toggle('is-on', on);
      if (on && was === false && !silent && L.motion.ok) {
        nyBtn.classList.remove('is-spinning');
        void nyBtn.offsetWidth;
        nyBtn.classList.add('is-spinning');
        later(function () { nyBtn.classList.remove('is-spinning'); }, 1100);
      }
      if (on) hideHint();
    }
    if (nyBtn) {
      listen(nyBtn, 'click', function () { hideHint(); L.emit('newyear:toggle'); });
      s.cleanups.push(L.on('newyear:change', function (v) { syncNy(!!v); }));
      if ('MutationObserver' in window) {
        var mo = new MutationObserver(function () { syncNy(document.body.classList.contains('is-newyear')); });
        mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
        s.cleanups.push(function () { mo.disconnect(); });
      }
      syncNy(document.body.classList.contains('is-newyear'), true);
    }

    /* Подсказка «Включите новогодний режим»: раз за сессию, в декабре и январе */
    function hideHint() {
      if (!s.hint) return;
      var h = s.hint; s.hint = null;
      h.classList.remove('is-shown');
      setTimeout(function () { h.remove(); }, 400);
    }
    function showHint() {
      if (!nyBtn || s.menuOpen || s.hidden || nyOn) return;
      if (nyBtn.offsetParent === null) return;
      var inner = L.$('.site-header__inner', el);
      if (!inner) return;
      var h = L.h('div', { class: 'site-header__nyhint', 'aria-hidden': 'true' });
      h.innerHTML = L.icon('snowflake') + '<span>Включите новогодний режим</span>';
      inner.appendChild(h);
      var ir = inner.getBoundingClientRect(), br = nyBtn.getBoundingClientRect(), w = h.offsetWidth;
      var center = br.left + br.width / 2 - ir.left;
      var maxLeft = Math.min(ir.width, window.innerWidth - ir.left - 8) - w;
      var left = Math.max(Math.min(center - w / 2, maxLeft), 8 - ir.left);
      h.style.left = left + 'px';
      h.style.setProperty('--ax', (center - left) + 'px');
      h.addEventListener('click', function () { hideHint(); L.emit('newyear:toggle'); });
      s.hint = h;
      requestAnimationFrame(function () { h.classList.add('is-shown'); });
      later(hideHint, 6500);
    }
    (function maybeHint() {
      if (!nyBtn || !s.home || L.preview || L.config.staticDemo) return;
      var m = L.time.parts().m;
      if (m !== 12 && m !== 1) return;
      try { if (sessionStorage.getItem('lilu:nyhint')) return; } catch (e) {}
      L.intro.then(function () {
        later(function () {
          if (nyOn) return;
          try { sessionStorage.setItem('lilu:nyhint', '1'); } catch (e) {}
          showHint();
        }, 2600);
      });
    })();

    /* ---------- «Удобное чтение» ---------- */
    L.$$('[data-a11y-toggle]', el).forEach(function (b) { listen(b, 'click', function () { L.emit('a11y:toggle'); }); });

    /* ---------- Мобильное меню ---------- */
    var menu = s.menu = L.h('div', { class: 'site-menu', id: 'site-menu', hidden: true, 'data-lenis-prevent': '' });
    menu.innerHTML = renderMenu(c);
    document.body.appendChild(menu);
    L.media.hydrate(menu);
    s.cleanups.push(function () { menu.remove(); });

    function focusables() {
      var sel = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';
      return L.$$(sel, el).concat(L.$$(sel, menu)).filter(function (x) {
        return x.getClientRects().length > 0 && getComputedStyle(x).visibility !== 'hidden';
      });
    }
    function onMenuKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); closeMenu(); return; }
      if (e.key !== 'Tab') return;
      var f = focusables();
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1], a = document.activeElement;
      if (e.shiftKey && (a === first || f.indexOf(a) === -1)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (a === last || f.indexOf(a) === -1)) { e.preventDefault(); first.focus(); }
    }
    function setInert(on) {
      if (!('inert' in HTMLElement.prototype)) return;
      if (on) {
        Array.prototype.forEach.call(document.body.children, function (ch) {
          if (ch === el || ch === menu || ch.tagName === 'SCRIPT' || ch.tagName === 'STYLE' || ch.classList.contains('l-toasts') || ch.inert) return;
          ch.inert = true; s.inerted.push(ch);
        });
      } else {
        s.inerted.forEach(function (ch) { ch.inert = false; });
        s.inerted = [];
      }
    }
    function openMenu() {
      if (s.menuOpen || !burger) return;
      s.menuOpen = true;
      hideHint();
      setHidden(false);
      var r = burger.getBoundingClientRect();
      menu.style.setProperty('--mx', (r.left + r.width / 2) + 'px');
      menu.style.setProperty('--my', (r.top + r.height / 2) + 'px');
      menu.hidden = false;
      void menu.offsetWidth;
      menu.classList.add('is-open');
      el.classList.add('is-menu-open');
      burger.setAttribute('aria-expanded', 'true');
      burger.setAttribute('aria-label', 'Закрыть меню');
      lockScroll();
      setInert(true);
      document.addEventListener('keydown', onMenuKey);
      later(function () {
        var first = L.$('.site-menu__link', menu) || L.$('a, button', menu);
        if (first && s.menuOpen) { try { first.focus({ preventScroll: true }); } catch (e) { first.focus(); } }
      }, L.motion.ok ? 280 : 0);
      L.emit('header:menu', true);
    }
    function closeMenu(immediate, keepFocus) {
      if (!s.menuOpen) return;
      s.menuOpen = false;
      menu.classList.remove('is-open');
      el.classList.remove('is-menu-open');
      if (burger) {
        burger.setAttribute('aria-expanded', 'false');
        burger.setAttribute('aria-label', 'Открыть меню');
      }
      setInert(false);
      unlockScroll();
      document.removeEventListener('keydown', onMenuKey);
      var hide = function () { if (!s.menuOpen) menu.hidden = true; };
      if (immediate || !L.motion.ok) hide(); else later(hide, 760);
      if (!keepFocus && burger) { try { burger.focus({ preventScroll: true }); } catch (e) { burger.focus(); } }
      L.emit('header:menu', false);
    }
    s.closeMenu = closeMenu;
    if (burger) listen(burger, 'click', function () { if (s.menuOpen) closeMenu(); else openMenu(); });
    listen(menu, 'click', function (e) {
      if (e.target.closest('a')) { closeMenu(false, true); return; }
      if (e.target.closest('[data-a11y-toggle]')) { closeMenu(false, true); L.emit('a11y:toggle'); }
    });
    var mqMenu = mm(MQ_MENU);
    s.cleanups.push(onMq(mqMenu, function () { if (!mqMenu.matches) closeMenu(true, true); }));
    s.cleanups.push(L.on('booking:open', function () { closeMenu(true, true); }));
    s.cleanups.push(function () { if (s.menuOpen) { s.menuOpen = false; setInert(false); unlockScroll(); document.removeEventListener('keydown', onMenuKey); L.emit('header:menu', false); } });
  }

  L.section('header', {
    render: function (c) { return renderHeader(c); },
    init: function (el, c) { setupHeader(el, c); },
    destroy: function (el) {
      if (!S) return;
      var s = S; S = null;
      s.timers.forEach(clearTimeout);
      s.cleanups.forEach(function (fn) { try { fn(); } catch (e) {} });
      if (s.hint) s.hint.remove();
      el.classList.remove('is-hidden', 'is-scrolled', 'is-menu-open');
    }
  });

  /* ------------------------------------------------------------------
     Модуль «floatbar»: нижняя панель действий на мобильных
     ------------------------------------------------------------------ */
  function floatbarInner(c) {
    var esc = L.esc, ct = c.contacts || {}, home = isHome();
    var hasMsg = messengers(ct).length > 0;
    var out = '';
    if (ct.phone) out += '<a class="floatbar__btn" href="' + esc(telHref(ct)) + '">' + L.icon('phone') + '<span>Позвонить</span></a>';
    if (hasMsg) out += '<button class="floatbar__btn" type="button" data-floatbar-msg aria-haspopup="dialog">' + L.icon('message-circle') + '<span>Написать</span></button>';
    out += home
      ? '<a class="floatbar__btn floatbar__btn--accent" href="#zapis" data-action="book" data-source="floatbar">' + L.icon('calendar-check') + '<span>Записаться</span></a>'
      : '<a class="floatbar__btn floatbar__btn--accent" href="index.html#zapis">' + L.icon('calendar-check') + '<span>Записаться</span></a>';
    return out;
  }

  function openMessengers(c) {
    var esc = L.esc, ct = c.contacts || {};
    var items = messengers(ct);
    if (!items.length) return;
    var st = statusInfo(c);
    var html = '<p class="floatbar-sheet__lead">Выберите, где вам удобнее переписываться.' +
        (st ? ' <span class="site-status ' + statusMod(st) + '"><span class="site-status__dot" aria-hidden="true"></span><span class="site-status__text">' + esc(st.text) + '</span></span>' : '') + '</p>' +
      '<ul class="floatbar-sheet__list" role="list">' + items.map(function (m) {
        return '<li><a class="floatbar-sheet__item" href="' + esc(m.href) + '" target="_blank" rel="noopener">' +
          '<span class="floatbar-sheet__ico">' + L.icon(m.icon) + '</span>' +
          '<span class="floatbar-sheet__txt"><b>' + esc(m.title) + '</b>' + (m.sub ? '<small>' + esc(m.sub) + '</small>' : '') + '</span>' +
          L.icon('external-link', { cls: 'floatbar-sheet__ext' }) + '<span class="visually-hidden"> (откроется в новой вкладке)</span>' +
        '</a></li>';
      }).join('') + '</ul>';
    var m = L.ui.modal.open({ title: 'Написать мастеру', content: html, className: 'floatbar-sheet' });
    m.body.addEventListener('click', function (e) { if (e.target.closest('a')) setTimeout(m.close, 60); });
  }

  var FB = null;
  function createFloatbar(c) {
    var root = L.h('div', { class: 'floatbar', role: 'region', 'aria-label': 'Быстрые действия' });
    document.body.appendChild(root);
    var f = { root: root, c: c, past: false, cookie: false, modals: 0, menu: false, blocked: false, visible: false, thr: 0, ticking: false };
    var mq = mm(MQ_FLOAT);

    function paint() {
      root.innerHTML = floatbarInner(f.c);
      root.classList.toggle('floatbar--two', root.children.length === 2);
      var msg = L.$('[data-floatbar-msg]', root);
      if (msg) msg.addEventListener('click', function () { openMessengers(f.c); });
    }
    function measure() {
      var hero = isHome() ? document.getElementById('top') : null;
      f.thr = (hero && !hero.hidden && hero.offsetHeight) ? hero.offsetTop + hero.offsetHeight * 0.7 : window.innerHeight * 0.6;
    }
    function apply() {
      var v = mq.matches && f.past && !f.cookie && f.modals === 0 && !f.menu && !f.blocked;
      if (v !== f.visible) {
        f.visible = v;
        root.classList.toggle('is-visible', v);
      }
      var h = v ? (root.offsetHeight + 12) + 'px' : '0px';
      if (h !== f.h) { f.h = h; document.documentElement.style.setProperty('--floatbar-h', h); }
    }
    function frame() {
      f.ticking = false;
      f.past = (window.scrollY || 0) > f.thr;
      apply();
    }
    paint();
    measure();
    window.addEventListener('scroll', function () { if (!f.ticking) { f.ticking = true; requestAnimationFrame(frame); } }, { passive: true });
    window.addEventListener('resize', L.debounce(function () { measure(); frame(); }, 150));
    onMq(mq, function () { measure(); frame(); });

    /* Cookie-баннер: класс has-cookie-banner на <html> */
    f.cookie = document.documentElement.classList.contains('has-cookie-banner');
    if ('MutationObserver' in window) {
      new MutationObserver(function () {
        var has = document.documentElement.classList.contains('has-cookie-banner');
        if (has !== f.cookie) { f.cookie = has; apply(); }
      }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    }
    L.on('modal:open', function () { f.modals++; apply(); });
    L.on('modal:close', function () { f.modals = Math.max(0, f.modals - 1); apply(); });
    L.on('header:menu', function (v) { f.menu = !!v; apply(); });

    /* Не закрываем собой форму записи и подвал с реквизитами */
    var blockers = new Set();
    function watchBlockers() {
      if (!('IntersectionObserver' in window)) return;
      if (f.io) f.io.disconnect();
      blockers.clear();
      f.io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { if (e.isIntersecting) blockers.add(e.target); else blockers.delete(e.target); });
        f.blocked = blockers.size > 0;
        apply();
      }, { rootMargin: '0px 0px -10% 0px' });
      ['zapis'].forEach(function (id) { var t = document.getElementById(id); if (t) f.io.observe(t); });
      var foot = document.querySelector('[data-section="footer"]');
      if (foot) f.io.observe(foot);
    }
    watchBlockers();
    L.on('sections:rendered', function () { measure(); frame(); });

    f.update = function (c2) { f.c = c2; paint(); measure(); frame(); };
    frame();
    return f;
  }

  L.module('floatbar', {
    init: function (c) { FB = createFloatbar(c); },
    update: function (c) { if (FB) FB.update(c); }
  });
})();
