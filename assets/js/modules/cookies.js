/* =====================================================================
   ЛиЛу — согласие на cookie (агент 15)
   • Баннер при первом визите: «Принять все», «Только необходимые», «Настроить».
   • Выбор хранится в localStorage 'lilu:cookies', событие 'cookies:consent' {analytics}.
   • Яндекс Метрика подключается только после согласия на аналитику
     и только если в админке указан номер счётчика (content.seo.metrikaId).
   • 'cookies:open' или [data-cookie-settings] открывают окно настроек.
   • Пока баннер виден — на <html> класс has-cookie-banner.
   ===================================================================== */
(function () {
  'use strict';
  var L = window.Lilu;
  if (!L) return;

  var KEY = 'lilu:cookies';
  var VERSION = 1;
  var mem = null;            /* если localStorage недоступен — помним выбор до закрытия вкладки */
  var banner = null;
  var content = null;
  var metrikaLoaded = false;
  var onResize = null;
  var settingsOpen = null;   /* открытое окно настроек — второе не открываем */

  /* ---------------- Хранение выбора ---------------- */
  function read() {
    try {
      var v = JSON.parse(window.localStorage.getItem(KEY) || 'null');
      if (v && typeof v === 'object') return v;
    } catch (e) { /* хранилище недоступно */ }
    return mem;
  }
  function write(v) {
    mem = v;
    try { window.localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* без хранилища */ }
  }
  function save(analytics) {
    var prev = read();
    var v = { v: VERSION, necessary: true, analytics: !!analytics, at: new Date().toISOString() };
    write(v);
    L.emit('cookies:consent', { analytics: v.analytics });
    if (v.analytics) loadMetrika();
    else if (prev && prev.analytics) clearMetrikaCookies();
    return { now: v, prev: prev };
  }

  /* ---------------- Яндекс Метрика ---------------- */
  function metrikaId() {
    if (L.config.staticDemo) return '';
    var id = String(L.get(content, 'seo.metrikaId', '') || '').trim();
    return /^\d{4,12}$/.test(id) ? id : '';
  }
  function loadMetrika() {
    if (L.preview || metrikaLoaded) return;
    var id = metrikaId();
    if (!id) return;
    metrikaLoaded = true;
    /* Официальный код счётчика Яндекс Метрики (tag.js) */
    (function (m, e, t, r, i, k, a) {
      m[i] = m[i] || function () { (m[i].a = m[i].a || []).push(arguments); };
      m[i].l = 1 * new Date();
      for (var j = 0; j < document.scripts.length; j++) { if (document.scripts[j].src === r) { return; } }
      k = e.createElement(t); a = e.getElementsByTagName(t)[0]; k.async = 1; k.src = r; a.parentNode.insertBefore(k, a);
    })(window, document, 'script', 'https://mc.yandex.ru/metrika/tag.js', 'ym');
    window.ym(Number(id), 'init', { clickmap: true, trackLinks: true, accurateTrackBounce: true, webvisor: false });
  }
  function clearMetrikaCookies() {
    var parts = location.hostname.split('.');
    document.cookie.split(';').forEach(function (c) {
      var name = c.split('=')[0].trim();
      if (!/^_ym/.test(name)) return;
      document.cookie = name + '=; Max-Age=0; path=/';
      for (var i = 0; i < parts.length - 1; i++) {
        var dom = parts.slice(i).join('.');
        document.cookie = name + '=; Max-Age=0; path=/; domain=' + dom;
        document.cookie = name + '=; Max-Age=0; path=/; domain=.' + dom;
      }
    });
  }

  /* ---------------- Баннер ---------------- */
  function boneSvg() {
    var d = 'M17.75 15L46.25 15A7 7 0 1 1 56.5 16.36Q54.5 20 56.5 23.64A7 7 0 1 1 46.25 25L17.75 25A7 7 0 1 1 7.5 23.64Q9.5 20 7.5 16.36A7 7 0 1 1 17.75 15Z';
    return '<svg class="ck-bone" viewBox="0 0 64 40" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
      '<defs><mask id="ck-bite-mask" maskUnits="userSpaceOnUse" x="-8" y="-8" width="80" height="56">' +
        '<rect x="-8" y="-8" width="80" height="56" fill="#fff"/>' +
        '<circle class="ck-bone__bite" cx="60" cy="10" r="6.5" fill="#000"/>' +
        '<circle class="ck-bone__bite" cx="63" cy="20" r="6.5" fill="#000"/>' +
        '<circle class="ck-bone__bite" cx="60" cy="30" r="6.5" fill="#000"/>' +
      '</mask></defs>' +
      '<g mask="url(#ck-bite-mask)">' +
        '<path class="ck-bone__body" d="' + d + '"/>' +
        '<path class="ck-bone__icing" d="' + d + '" transform="translate(32 20) scale(.8) translate(-32 -20)"/>' +
        '<circle class="ck-bone__dot" cx="22" cy="18.6" r="1.3"/>' +
        '<circle class="ck-bone__dot" cx="29" cy="21.4" r="1.3"/>' +
        '<circle class="ck-bone__dot" cx="36" cy="18.6" r="1.3"/>' +
        '<circle class="ck-bone__dot" cx="43" cy="21.4" r="1.3"/>' +
      '</g></svg>';
  }

  function setBannerHeight() {
    if (!banner) return;
    document.documentElement.style.setProperty('--ck-h', (banner.offsetHeight + 16) + 'px');
  }

  function showBanner() {
    if (banner || read() || L.preview) return;
    var text = L.get(content, 'cookies.text') || 'Мы используем cookie, чтобы сайт работал.';
    banner = L.h('section', { class: 'ck-banner', role: 'region', 'aria-labelledby': 'ck-title' });
    banner.innerHTML =
      '<div class="ck-banner__icon">' + boneSvg() + '</div>' +
      '<h2 class="visually-hidden" id="ck-title">Файлы cookie</h2>' +
      '<p class="ck-banner__text">' + L.esc(text) + ' Подробнее: <a href="cookies.html">политика cookie</a> и <a href="privacy.html">обработка данных</a>.</p>' +
      '<div class="ck-banner__actions">' +
        '<button type="button" class="btn" data-ck="all">Принять все</button>' +
        '<button type="button" class="btn btn--ghost" data-ck="necessary">Только необходимые</button>' +
        '<button type="button" class="ck-banner__more" data-ck="settings" aria-haspopup="dialog">Настроить</button>' +
      '</div>';
    banner.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-ck]');
      if (!b) return;
      var act = b.getAttribute('data-ck');
      if (act === 'settings') { openSettings(); return; }
      save(act === 'all');
      hideBanner(act === 'all');
    });
    document.body.appendChild(banner);
    document.documentElement.classList.add('has-cookie-banner');
    setBannerHeight();
    onResize = L.debounce(setBannerHeight, 150);
    window.addEventListener('resize', onResize, { passive: true });
    requestAnimationFrame(function () { requestAnimationFrame(function () { if (banner) banner.classList.add('is-visible'); }); });
  }

  function crumbs(host) {
    for (var i = 0; i < 9; i++) {
      var c = document.createElement('span');
      c.className = 'ck-crumb';
      c.style.setProperty('--dx', (Math.random() * 34 - 8).toFixed(0) + 'px');
      c.style.setProperty('--dy', (26 + Math.random() * 46).toFixed(0) + 'px');
      c.style.setProperty('--r', (Math.random() * 360 - 180).toFixed(0) + 'deg');
      c.style.animationDelay = (Math.random() * 0.18).toFixed(2) + 's';
      c.style.width = c.style.height = (3 + Math.random() * 4).toFixed(1) + 'px';
      host.appendChild(c);
    }
  }

  function hideBanner(eat) {
    if (!banner) return;
    var b = banner;
    banner = null;
    var hadFocus = b.contains(document.activeElement);
    if (onResize) { window.removeEventListener('resize', onResize); onResize = null; }
    function done() {
      b.remove();
      document.documentElement.classList.remove('has-cookie-banner');
      document.documentElement.style.removeProperty('--ck-h');
    }
    if (hadFocus) {
      var main = document.getElementById('main');
      if (main) { try { main.focus({ preventScroll: true }); } catch (e) {} }
    }
    if (!L.motion.ok) { done(); return; }
    if (eat) {
      b.classList.add('is-bitten');
      var icon = b.querySelector('.ck-banner__icon');
      if (icon) crumbs(icon);
      setTimeout(function () { b.classList.add('is-leaving'); }, 520);
      setTimeout(done, 1100);
    } else {
      b.classList.add('is-leaving');
      setTimeout(done, 560);
    }
  }

  /* ---------------- Окно настроек ---------------- */
  function option(id, title, text, checked, locked) {
    return '<div class="ck-option">' +
      '<label class="ck-option__title" id="' + id + '-t" for="' + id + '">' + title + (locked ? ' <span class="ck-option__state">всегда включены</span>' : '') + '</label>' +
      '<p class="ck-option__text" id="' + id + '-d">' + text + '</p>' +
      '<input class="ck-switch" type="checkbox" role="switch" id="' + id + '" aria-describedby="' + id + '-d"' + (checked ? ' checked' : '') + (locked ? ' disabled' : '') + '>' +
      '</div>';
  }

  function openSettings() {
    if (L.preview || (settingsOpen && !settingsOpen.closed)) return;
    var cur = read();
    var wrap = L.h('div', { class: 'ck-settings' });
    wrap.innerHTML =
      '<p class="ck-settings__note">Выберите, какие cookie можно использовать. Изменить выбор можно в любой момент: ссылка «Настройки cookie» есть в подвале сайта.</p>' +
      option('ck-necessary', 'Необходимые', 'Запоминают ваш выбор по cookie, настройки «Удобного чтения» и новогоднего режима. Хранятся только в вашем браузере, без них сайт не работает.', true, true) +
      option('ck-analytics', 'Аналитика (Яндекс Метрика)', 'Обезличенная статистика посещений: какие разделы смотрят и с каких устройств. Данные обрабатывает ООО «Яндекс» на серверах в России.', !!(cur && cur.analytics), false) +
      '<p class="ck-settings__note">Подробнее — в <a href="cookies.html">политике использования cookie</a>.</p>' +
      '<div class="ck-settings__actions">' +
        '<button type="button" class="btn" data-ck-save>Сохранить выбор</button>' +
        '<button type="button" class="btn btn--ghost" data-ck-all>Принять все</button>' +
      '</div>';
    var modal = settingsOpen = L.ui.modal.open({ title: 'Настройки cookie', content: wrap, className: 'ck-modal', onClose: function () { settingsOpen = null; } });
    var sw = wrap.querySelector('#ck-analytics');

    wrap.querySelector('[data-ck-save]').addEventListener('click', function () {
      var res = save(sw.checked);
      modal.close();
      hideBanner(res.now.analytics);
      if (!res.now.analytics && res.prev && res.prev.analytics && metrikaLoaded) {
        L.ui.toast('Выбор сохранён. Статистика отключится после обновления страницы.', { type: 'success' });
      } else {
        L.ui.toast('Настройки cookie сохранены', { type: 'success', icon: 'cookie' });
      }
    });
    wrap.querySelector('[data-ck-all]').addEventListener('click', function () {
      save(true);
      modal.close();
      hideBanner(true);
      L.ui.toast('Настройки cookie сохранены', { type: 'success', icon: 'cookie' });
    });
  }

  /* Открыть настройки из любого места */
  L.on('cookies:open', openSettings);
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-cookie-settings]');
    if (!b || e.defaultPrevented) return; /* подвал сам шлёт 'cookies:open' */
    e.preventDefault();
    openSettings();
  });

  L.module('cookies', {
    init: function (c) {
      content = c;
      if (L.preview || L.config.staticDemo) return;
      var cur = read();
      if (cur) { if (cur.analytics) loadMetrika(); return; }
      L.intro.then(function () { setTimeout(showBanner, 900); });
    },
    update: function (c) {
      content = c;
      var cur = read();
      if (cur && cur.analytics) loadMetrika();
    }
  });
})();
