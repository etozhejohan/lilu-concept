/* =====================================================================
   ЛиЛу — ядро (window.Lilu)
   Загрузка контента, реестр секций и модулей, события, утилиты,
   медиа (в т.ч. демо-файлы из IndexedDB), модальные окна, тосты,
   часы работы по Красноярску, разбор видео-ссылок, отправка форм.
   Подключается и на сайте, и в админ-панели.
   ===================================================================== */
(function () {
  'use strict';

  var Lilu = window.Lilu = window.Lilu || {};
  Lilu.version = '1.0.0';
  Lilu.config = Object.assign({
    apiBase: 'api/',          /* в админке: '../api/' */
    assetBase: '',            /* в админке: '../' — префикс для относительных путей медиа */
    tzName: 'Asia/Krasnoyarsk',
    tzOffsetMin: 420,         /* UTC+7, запасной вариант без Intl */
    staticDemo: document.documentElement.hasAttribute('data-static-demo'),
    contentTimeout: 3500
  }, window.LILU_CONFIG || {});

  /* ------------------------------------------------------------------
     Утилиты
     ------------------------------------------------------------------ */
  Lilu.$ = function (sel, root) { return (root || document).querySelector(sel); };
  Lilu.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  Lilu.esc = function (s) { return s == null ? '' : String(s).replace(/[&<>"']/g, function (c) { return ESC[c]; }); };

  /* Безопасный «мини-markdown»: экранирует HTML, **жирный**, абзацы по пустой строке, переносы строк */
  Lilu.text = function (s, opts) {
    if (s == null || s === '') return '';
    opts = opts || {};
    var html = Lilu.esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    if (opts.inline) return html.replace(/\n+/g, ' ');
    var paras = html.split(/\n{2,}/).map(function (p) { return p.replace(/\n/g, '<br>'); });
    if (opts.paragraphs === false) return paras.join('<br><br>');
    return paras.map(function (p) { return '<p>' + p + '</p>'; }).join('');
  };

  /* hyperscript: Lilu.h('button', {class:'btn', onclick: fn, 'aria-label':'…'}, 'текст', childNode) */
  Lilu.h = function (tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class' || k === 'className') el.className = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  };
  function append(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { append(el, x); }); return; }
    el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  Lilu.frag = function (html) { var t = document.createElement('template'); t.innerHTML = html; return t.content; };

  Lilu.clone = function (o) { return o == null ? o : JSON.parse(JSON.stringify(o)); };
  Lilu.isObj = function (o) { return o !== null && typeof o === 'object' && !Array.isArray(o); };
  /* Слияние: объекты — рекурсивно, массивы и примитивы из source заменяют target */
  Lilu.merge = function (target, source) {
    if (!Lilu.isObj(source)) return source === undefined ? target : source;
    var out = Lilu.isObj(target) ? Object.assign({}, target) : {};
    Object.keys(source).forEach(function (k) {
      var sv = source[k];
      out[k] = (Lilu.isObj(sv) && Lilu.isObj(out[k])) ? Lilu.merge(out[k], sv) : sv;
    });
    return out;
  };
  Lilu.get = function (obj, path, def) {
    var cur = obj, parts = String(path).split('.');
    for (var i = 0; i < parts.length; i++) { if (cur == null) return def; cur = cur[parts[i]]; }
    return cur === undefined ? def : cur;
  };
  Lilu.set = function (obj, path, val) {
    var parts = String(path).split('.'), cur = obj;
    for (var i = 0; i < parts.length - 1; i++) {
      var p = parts[i], nextIsIndex = /^\d+$/.test(parts[i + 1]);
      if (cur[p] == null || typeof cur[p] !== 'object') cur[p] = nextIsIndex ? [] : {};
      cur = cur[p];
    }
    cur[parts[parts.length - 1]] = val;
    return obj;
  };
  Lilu.uid = function (prefix) { return (prefix || 'id') + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };
  Lilu.clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  Lilu.lerp = function (a, b, t) { return a + (b - a) * t; };
  Lilu.debounce = function (fn, ms) { var t; return function () { var a = arguments, s = this; clearTimeout(t); t = setTimeout(function () { fn.apply(s, a); }, ms); }; };
  Lilu.throttle = function (fn, ms) { var last = 0, t; return function () { var now = Date.now(), a = arguments, s = this; if (now - last >= ms) { last = now; fn.apply(s, a); } else { clearTimeout(t); t = setTimeout(function () { last = Date.now(); fn.apply(s, a); }, ms - (now - last)); } }; };
  Lilu.sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  /* ------------------------------------------------------------------
     События
     ------------------------------------------------------------------ */
  var bus = {};
  Lilu.on = function (evt, fn) { (bus[evt] = bus[evt] || new Set()).add(fn); return function () { Lilu.off(evt, fn); }; };
  Lilu.off = function (evt, fn) { if (bus[evt]) bus[evt].delete(fn); };
  Lilu.emit = function (evt, data) {
    if (!bus[evt]) return;
    /* копия: обработчик может подписаться/отписаться во время рассылки */
    Array.from(bus[evt]).forEach(function (fn) { try { fn(data); } catch (e) { console.error('[ЛиЛу] обработчик события', evt, e); } });
  };

  /* ------------------------------------------------------------------
     Иконки (данные — assets/js/icons.js)
     ------------------------------------------------------------------ */
  Lilu.icon = function (name, opts) {
    opts = opts || {};
    var p = (window.LILU_ICONS || {})[name];
    if (!p) { if (window.console) console.warn('[ЛиЛу] нет иконки', name); p = ''; }
    var cls = 'icon' + (opts.size ? ' icon--' + opts.size : '') + (opts.cls ? ' ' + opts.cls : '');
    var a11y = opts.label ? ' role="img" aria-label="' + Lilu.esc(opts.label) + '"' : ' aria-hidden="true" focusable="false"';
    return '<svg class="' + cls + '" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"' + a11y + '>' + p + '</svg>';
  };

  /* ------------------------------------------------------------------
     Форматирование
     ------------------------------------------------------------------ */
  var nf = (window.Intl && Intl.NumberFormat) ? new Intl.NumberFormat('ru-RU') : null;
  Lilu.fmt = {
    number: function (n) { return nf ? nf.format(n) : String(n); },
    /* price(item) или price(2200, {from:true}) → «от 2 200 ₽», «по договорённости», «в подарок» */
    price: function (val, opts) {
      var item = Lilu.isObj(val) ? val : Object.assign({ price: val }, opts || {});
      var p = item.price;
      if (p === null || p === undefined || p === '') return item.priceNote || 'по запросу';
      p = Number(p);
      if (!isFinite(p)) return item.priceNote || 'по запросу';
      if (p === 0) return item.priceNote || 'бесплатно';
      return (item.from ? 'от ' : '') + Lilu.fmt.number(p) + ' ₽';
    },
    plural: function (n, forms) {
      n = Math.abs(Math.round(n)) % 100; var n1 = n % 10;
      if (n > 10 && n < 20) return forms[2];
      if (n1 > 1 && n1 < 5) return forms[1];
      if (n1 === 1) return forms[0];
      return forms[2];
    },
    rating: function (v) { return String(Number(v).toFixed(1)).replace('.', ','); },
    date: function (iso, opts) {
      if (!iso) return '';
      var d = new Date(iso.length === 10 ? iso + 'T12:00:00+07:00' : iso);
      if (isNaN(d)) return '';
      try { return d.toLocaleDateString('ru-RU', Object.assign({ day: 'numeric', month: 'long', year: 'numeric', timeZone: Lilu.config.tzName }, opts || {})); }
      catch (e) { return d.toLocaleDateString('ru-RU'); }
    },
    phoneDigits: function (s) { return String(s || '').replace(/[^\d+]/g, ''); }
  };

  /* ------------------------------------------------------------------
     Ссылки
     ------------------------------------------------------------------ */
  Lilu.links = {
    tel: function (href) { return 'tel:' + Lilu.fmt.phoneDigits(href); },
    mail: function (email) { return 'mailto:' + email; },
    telegram: function (u) { if (!u) return ''; return /^https?:/.test(u) ? u : 'https://t.me/' + String(u).replace(/^@/, ''); },
    max: function (u) { return u || ''; },
    vk: function (u) { if (!u) return ''; return /^https?:/.test(u) ? u : 'https://vk.com/' + u; },
    whatsapp: function (u) { if (!u) return ''; return /^https?:/.test(u) ? u : 'https://wa.me/' + String(u).replace(/\D/g, ''); },
    route: function (loc, provider) {
      if (!loc) return '';
      var l = loc.links || {};
      if (provider === '2gis') return l.gisRoute || l.gis || '';
      return l.yandexRoute || ('https://yandex.ru/maps/?rtext=~' + loc.lat + '%2C' + loc.lon + '&rtt=auto');
    }
  };

  /* ------------------------------------------------------------------
     Время по Красноярску и часы работы
     ------------------------------------------------------------------ */
  var DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  var DAY_SHORT = { mon: 'Пн', tue: 'Вт', wed: 'Ср', thu: 'Чт', fri: 'Пт', sat: 'Сб', sun: 'Вс' };
  var DAY_FULL = { mon: 'понедельник', tue: 'вторник', wed: 'среда', thu: 'четверг', fri: 'пятница', sat: 'суббота', sun: 'воскресенье' };
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var dtf = null;
  try { dtf = new Intl.DateTimeFormat('en-GB', { timeZone: Lilu.config.tzName, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' }); } catch (e) { dtf = null; }
  var WD = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

  Lilu.time = {
    DAYS: DAYS, DAY_SHORT: DAY_SHORT, DAY_FULL: DAY_FULL,
    /* Части даты в часовом поясе Красноярска: {y,m,d,hh,mm,dow(0=Пн),day:'mon',iso:'YYYY-MM-DD',minutes} */
    parts: function (date) {
      date = date || new Date();
      var y, m, d, hh, mm, dow;
      if (dtf) {
        var o = {};
        dtf.formatToParts(date).forEach(function (p) { o[p.type] = p.value; });
        y = +o.year; m = +o.month; d = +o.day; hh = +o.hour % 24; mm = +o.minute; dow = WD[o.weekday];
      } else {
        var t = new Date(date.getTime() + Lilu.config.tzOffsetMin * 60000);
        y = t.getUTCFullYear(); m = t.getUTCMonth() + 1; d = t.getUTCDate(); hh = t.getUTCHours(); mm = t.getUTCMinutes();
        dow = (t.getUTCDay() + 6) % 7;
      }
      return { y: y, m: m, d: d, hh: hh, mm: mm, dow: dow, day: DAYS[dow], iso: y + '-' + pad(m) + '-' + pad(d), minutes: hh * 60 + mm };
    },
    /* Дата Красноярска + n дней → parts */
    addDays: function (iso, n) {
      var t = new Date(iso + 'T12:00:00+07:00');
      t.setTime(t.getTime() + n * 86400000);
      return Lilu.time.parts(t);
    },
    toMin: function (hhmm) { var a = String(hhmm).split(':'); return (+a[0]) * 60 + (+a[1] || 0); },
    fromMin: function (min) { return pad(Math.floor(min / 60)) + ':' + pad(min % 60); },
    /* "10:00-18:00" → [600, 1080] или null */
    range: function (s) {
      if (!s) return null;
      var m = String(s).match(/(\d{1,2}:\d{2})\s*[-–—]\s*(\d{1,2}:\d{2})/);
      return m ? [Lilu.time.toMin(m[1]), Lilu.time.toMin(m[2])] : null;
    },
    /* Расписание на конкретную дату с учётом особых дней (holidays: [{date:'YYYY-MM-DD', time:'' | '10:00-16:00', note}]) */
    daySchedule: function (loc, iso) {
      if (!loc) return null;
      var hol = (loc.holidays || []).filter(function (h) { return h && h.date === iso; })[0];
      if (hol) return { time: hol.time || '', note: hol.note || '', special: true };
      var p = Lilu.time.parts(new Date(iso + 'T12:00:00+07:00'));
      return { time: (loc.schedule || {})[p.day] || '', note: '', special: false };
    },
    /* Статус «сейчас»: {open, text, short} */
    status: function (loc, now) {
      if (!loc || !loc.schedule) return { open: false, text: '', short: '', unknown: true };
      var p = Lilu.time.parts(now);
      var today = Lilu.time.daySchedule(loc, p.iso), r = Lilu.time.range(today.time);
      if (r && p.minutes >= r[0] && p.minutes < r[1]) {
        var left = r[1] - p.minutes;
        return { open: true, closingSoon: left <= 60, text: 'Открыто до ' + Lilu.time.fromMin(r[1]), short: 'Открыто' };
      }
      if (r && p.minutes < r[0]) return { open: false, text: 'Закрыто, откроется сегодня в ' + Lilu.time.fromMin(r[0]), short: 'Закрыто' };
      for (var i = 1; i <= 7; i++) {
        var np = Lilu.time.addDays(p.iso, i), ns = Lilu.time.daySchedule(loc, np.iso), nr = Lilu.time.range(ns.time);
        if (nr) {
          var when = i === 1 ? 'завтра' : (i === 2 ? 'послезавтра' : 'в ' + DAY_FULL[np.day].replace(/а$/, 'у'));
          return { open: false, text: 'Закрыто, откроется ' + when + ' в ' + Lilu.time.fromMin(nr[0]), short: 'Закрыто' };
        }
      }
      return { open: false, text: 'Закрыто', short: 'Закрыто' };
    },
    /* Группировка расписания для показа: [{days:'Пн–Пт', time:'10:00–18:00'}, …] */
    groups: function (loc) {
      var out = [], sch = (loc && loc.schedule) || {};
      DAYS.forEach(function (d) {
        var t = sch[d] || '', last = out[out.length - 1];
        if (last && last.time === t) { last.to = d; } else out.push({ from: d, to: d, time: t });
      });
      return out.map(function (g) {
        var days = g.from === g.to ? DAY_SHORT[g.from] : (g.from === 'mon' && g.to === 'sun' ? 'Ежедневно' : DAY_SHORT[g.from] + '–' + DAY_SHORT[g.to]);
        return { days: days, time: g.time ? g.time.replace('-', '–') : 'выходной', closed: !g.time };
      });
    },
    /* Слоты для записи на дату: шаг step мин, не позже чем за 60 мин до закрытия, сегодня — не раньше чем через 60 мин */
    slots: function (loc, iso, step, now) {
      step = step || 30;
      var ds = Lilu.time.daySchedule(loc, iso), r = Lilu.time.range(ds && ds.time);
      if (!r) return [];
      var p = Lilu.time.parts(now), start = r[0];
      if (iso === p.iso) start = Math.max(start, Math.ceil((p.minutes + 60) / step) * step);
      var out = [];
      for (var t = start; t <= r[1] - 60; t += step) out.push(Lilu.time.fromMin(t));
      return out;
    }
  };

  /* ------------------------------------------------------------------
     Юридические поля: пустое значение показываем как линию для заполнения
     ------------------------------------------------------------------ */
  Lilu.legal = {
    v: function (val, len) { return val ? String(val) : '_'.repeat(len || 12); },
    missing: function (legal) {
      legal = legal || {};
      return ['inn', 'ogrnip'].filter(function (k) { return !legal[k]; });
    }
  };

  /* ------------------------------------------------------------------
     Видео: разбор ссылок VK Видео, Rutube, YouTube и файлов
     ------------------------------------------------------------------ */
  Lilu.embed = {
    parse: function (url) {
      if (!url) return null;
      url = String(url).trim();
      var m;
      if (/^idb:/.test(url) || /\.(mp4|webm|mov|m4v|ogv)(\?|#|$)/i.test(url) || /^(\.\.\/)?uploads\//.test(url) || /^blob:/.test(url) || /^data:video/.test(url)) {
        return { provider: 'file', url: url, embedUrl: url };
      }
      if ((m = url.match(/(?:vk\.com|vkvideo\.ru|vk\.ru)\/(?:video|clip)(-?\d+)_(\d+)/)) || (m = url.match(/[?&]z=(?:video|clip)(-?\d+)_(\d+)/))) {
        return { provider: 'vk', id: m[1] + '_' + m[2], url: url, embedUrl: 'https://vkvideo.ru/video_ext.php?oid=' + m[1] + '&id=' + m[2] + '&hd=2&autoplay=1' };
      }
      if ((m = url.match(/video_ext\.php\?[^#]*oid=(-?\d+)[^#]*&id=(\d+)/))) {
        return { provider: 'vk', id: m[1] + '_' + m[2], url: url, embedUrl: 'https://vkvideo.ru/video_ext.php?oid=' + m[1] + '&id=' + m[2] + '&hd=2&autoplay=1' };
      }
      if ((m = url.match(/rutube\.ru\/(?:video|shorts|play\/embed)\/([a-f0-9]{32})/i))) {
        return { provider: 'rutube', id: m[1], url: url, embedUrl: 'https://rutube.ru/play/embed/' + m[1] + '?autoplay=1' };
      }
      if ((m = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/))) {
        return { provider: 'youtube', id: m[1], url: url, embedUrl: 'https://www.youtube-nocookie.com/embed/' + m[1] + '?autoplay=1&rel=0', thumb: 'https://i.ytimg.com/vi/' + m[1] + '/hqdefault.jpg' };
      }
      return null;
    },
    label: { vk: 'VK Видео', rutube: 'Rutube', youtube: 'YouTube', file: 'Видео' }
  };

  /* ------------------------------------------------------------------
     Демо-хранилище (IndexedDB, запасной вариант — память)
     Используется, когда PHP недоступен: сайт и админка работают
     в одном браузере, данные остаются на этом устройстве.
     ------------------------------------------------------------------ */
  var dbp = null, mem = { kv: new Map(), blobs: new Map() }, pushQueue = Promise.resolve();
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(function (resolve) {
      try {
        if (!window.indexedDB) return resolve(null);
        var req = indexedDB.open('lilu-demo', 1);
        req.onupgradeneeded = function () {
          var d = req.result;
          if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
          if (!d.objectStoreNames.contains('blobs')) d.createObjectStore('blobs');
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { resolve(null); };
        req.onblocked = function () { resolve(null); };
      } catch (e) { resolve(null); }
    });
    return dbp;
  }
  function unwrap(out) { return (out && typeof out === 'object' && 'result' in out) ? out.result : out; }
  function tx(store, mode, fn) {
    return db().then(function (d) {
      if (!d) return unwrap(fn(null));
      return new Promise(function (resolve, reject) {
        try {
          var t = d.transaction(store, mode), s = t.objectStore(store), out = fn(s);
          t.oncomplete = function () { resolve(unwrap(out)); };
          t.onerror = function () { reject(t.error); };
          t.onabort = function () { reject(t.error); };
        } catch (e) { reject(e); }
      });
    });
  }
  Lilu.store = {
    get: function (key) { return tx('kv', 'readonly', function (s) { return s ? s.get(key) : { result: Lilu.clone(mem.kv.get(key)) }; }).then(function (r) { return r == null ? null : r; }); },
    set: function (key, val) { var v = Lilu.clone(val); return tx('kv', 'readwrite', function (s) { if (s) s.put(v, key); else mem.kv.set(key, v); return { result: true }; }); },
    del: function (key) { return tx('kv', 'readwrite', function (s) { if (s) s.delete(key); else mem.kv.delete(key); return { result: true }; }); },
    list: function (key) { return Lilu.store.get(key).then(function (v) { return Array.isArray(v) ? v : []; }); },
    /* push выполняется строго по очереди: одновременные вызовы не теряют элементы */
    push: function (key, item) {
      var run = function () { return Lilu.store.list(key).then(function (arr) { arr.unshift(item); return Lilu.store.set(key, arr).then(function () { return item; }); }); };
      var p = pushQueue.then(run, run);
      pushQueue = p.catch(function () {});
      return p;
    },
    putBlob: function (blob, id) { id = id || Lilu.uid('m'); return tx('blobs', 'readwrite', function (s) { if (s) s.put(blob, id); else mem.blobs.set(id, blob); return { result: id }; }); },
    getBlob: function (id) { return tx('blobs', 'readonly', function (s) { return s ? s.get(id) : { result: mem.blobs.get(id) }; }); },
    delBlob: function (id) { return tx('blobs', 'readwrite', function (s) { if (s) s.delete(id); else mem.blobs.delete(id); return { result: true }; }); }
  };

  /* ------------------------------------------------------------------
     Медиа: относительные пути, демо-файлы idb:<id>, гидрация атрибутов
     ------------------------------------------------------------------ */
  var blobUrls = new Map();
  Lilu.media = {
    url: function (src) {
      if (!src) return '';
      if (/^(https?:|data:|blob:|idb:|\/)/.test(src)) return src;
      return Lilu.config.assetBase + src;
    },
    resolve: function (src) {
      if (!src) return Promise.resolve('');
      if (!/^idb:/.test(src)) return Promise.resolve(Lilu.media.url(src));
      var id = src.slice(4);
      if (blobUrls.has(id)) return Promise.resolve(blobUrls.get(id));
      return Lilu.store.getBlob(id).then(function (b) {
        if (!b) return '';
        var u = URL.createObjectURL(b); blobUrls.set(id, u); return u;
      }).catch(function () { return ''; });
    },
    set: function (el, src, attr) {
      attr = attr || 'src';
      if (!el || !src) return;
      Lilu.media.resolve(src).then(function (u) {
        if (!u) return;
        if (attr === 'bg') el.style.backgroundImage = 'url("' + u.replace(/"/g, '%22') + '")';
        else el.setAttribute(attr, u);
      });
    },
    /* Находит [data-media], [data-media-poster], [data-media-bg] и проставляет адреса */
    hydrate: function (root) {
      Lilu.$$('[data-media]', root).forEach(function (el) { Lilu.media.set(el, el.getAttribute('data-media'), 'src'); el.removeAttribute('data-media'); });
      Lilu.$$('[data-media-poster]', root).forEach(function (el) { Lilu.media.set(el, el.getAttribute('data-media-poster'), 'poster'); el.removeAttribute('data-media-poster'); });
      Lilu.$$('[data-media-bg]', root).forEach(function (el) { Lilu.media.set(el, el.getAttribute('data-media-bg'), 'bg'); el.removeAttribute('data-media-bg'); });
    }
  };

  /* ------------------------------------------------------------------
     API
     ------------------------------------------------------------------ */
  Lilu.api = {
    request: function (method, path, body, opts) {
      opts = opts || {};
      var ctrl = window.AbortController ? new AbortController() : null;
      var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, opts.timeout || 15000) : null;
      var headers = Object.assign({ 'Accept': 'application/json' }, opts.headers || {});
      var init = { method: method, headers: headers, credentials: 'same-origin', signal: ctrl ? ctrl.signal : undefined };
      if (body instanceof FormData) init.body = body;
      else if (body != null) { headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
      return fetch(Lilu.config.apiBase + path, init).then(function (r) {
        if (timer) clearTimeout(timer);
        var ct = r.headers.get('content-type') || '';
        if (ct.indexOf('json') === -1) { var e0 = new Error('Сервер ответил не в формате JSON'); e0.status = r.status; throw e0; }
        return r.json().then(function (j) {
          if (!r.ok || (j && j.ok === false)) {
            var e = new Error((j && j.error) || ('Ошибка ' + r.status)); e.status = r.status; e.data = j; throw e;
          }
          return j;
        });
      }, function (err) { if (timer) clearTimeout(timer); throw err; });
    },
    get: function (path, opts) { return Lilu.api.request('GET', path, null, opts); },
    post: function (path, body, opts) { return Lilu.api.request('POST', path, body, opts); }
  };

  /* ------------------------------------------------------------------
     Отправка публичных форм: заявка на запись и отзыв
     kind: 'booking' | 'review'
     ------------------------------------------------------------------ */
  Lilu.forms = {
    submit: function (kind, payload) {
      payload = Object.assign({}, payload, { page: location.pathname, sentAt: new Date().toISOString() });
      if (Lilu.mode === 'server') {
        return Lilu.api.post(kind === 'review' ? 'review.php' : 'booking.php', payload);
      }
      var key = kind === 'review' ? 'reviewsPending' : 'bookings';
      var item = Object.assign({ id: Lilu.uid(kind === 'review' ? 'rv' : 'bk'), createdAt: new Date().toISOString(), status: 'new', demo: true }, payload);
      return Lilu.sleep(650).then(function () { return Lilu.store.push(key, item); }).then(function () {
        Lilu.emit('demo:' + kind, item);
        return { ok: true, id: item.id, demo: true };
      });
    }
  };

  /* ------------------------------------------------------------------
     Движение
     ------------------------------------------------------------------ */
  var mqReduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  Lilu.motion = {
    get ok() { return !(mqReduce && mqReduce.matches) && !document.documentElement.classList.contains('a11y-no-motion'); },
    get fine() { return window.matchMedia ? window.matchMedia('(hover: hover) and (pointer: fine)').matches : false; }
  };
  if (mqReduce && mqReduce.addEventListener) mqReduce.addEventListener('change', function () { Lilu.emit('motion:change', Lilu.motion.ok); });

  /* Наблюдатель видимости: запускает/останавливает дорогие эффекты */
  Lilu.observe = function (el, cb, opts) {
    if (!('IntersectionObserver' in window)) { cb(true); return function () {}; }
    var io = new IntersectionObserver(function (entries) { entries.forEach(function (e) { cb(e.isIntersecting, e); }); }, opts || { rootMargin: '100px' });
    io.observe(el);
    return function () { io.disconnect(); };
  };

  /* Плавная прокрутка (fx.js подставляет Lilu.lenis) */
  Lilu.scrollTo = function (target, opts) {
    opts = opts || {};
    var top = target === '#top' || target === 0 || target === document.body;
    var el = top ? null : (typeof target === 'string' ? Lilu.$(target) : target);
    if (!top && !el) return;
    var offset = -(parseInt(getComputedStyle(document.documentElement).getPropertyValue('--header-h'), 10) || 76) - 8;
    if (Lilu.lenis && Lilu.motion.ok) { Lilu.lenis.scrollTo(top ? 0 : el, Object.assign({ offset: top ? 0 : offset, duration: 1.2 }, opts)); return; }
    var y = top ? 0 : el.getBoundingClientRect().top + window.scrollY + offset;
    window.scrollTo({ top: y, behavior: (Lilu.motion.ok && !opts.immediate) ? 'smooth' : 'auto' });
  };

  /* ------------------------------------------------------------------
     UI: модальные окна и тосты
     ------------------------------------------------------------------ */
  var openModals = [];
  Lilu.ui = {};
  Lilu.ui.modal = {
    /* open({title, content: string|Node, className, bare, label, onClose}) → {el, panel, body, close} */
    open: function (o) {
      o = o || {};
      var prevFocus = document.activeElement;
      var titleId = Lilu.uid('mt');
      var root = Lilu.h('div', { class: 'l-modal' + (o.className ? ' ' + o.className : '') + (o.bare ? ' l-modal--bare' : ''), 'data-lenis-prevent': '' });
      var panel = Lilu.h('div', { class: 'l-modal__panel', role: 'dialog', 'aria-modal': 'true', tabindex: '-1', 'aria-labelledby': o.title ? titleId : null, 'aria-label': o.title ? null : (o.label || 'Окно') });
      var close = Lilu.h('button', { class: 'l-modal__close', type: 'button', 'aria-label': 'Закрыть', html: Lilu.icon('x') });
      var body = Lilu.h('div', { class: 'l-modal__body' });
      if (o.title) panel.appendChild(Lilu.h('h2', { class: 'l-modal__title', id: titleId, text: o.title }));
      if (typeof o.content === 'string') body.innerHTML = o.content; else if (o.content) body.appendChild(o.content);
      panel.appendChild(close); panel.appendChild(body); root.appendChild(panel);
      document.body.appendChild(root);
      Lilu.media.hydrate(root);
      document.documentElement.classList.add('no-scroll');
      if (Lilu.lenis) Lilu.lenis.stop();
      var api = { el: root, panel: panel, body: body, closed: false };
      function onKey(e) {
        if (e.key === 'Escape' && openModals[openModals.length - 1] === api) { e.preventDefault(); api.close(); }
        if (e.key === 'Tab' && openModals[openModals.length - 1] === api) {
          var f = Lilu.$$('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), iframe, video[controls], [tabindex]:not([tabindex="-1"])', panel).filter(function (x) { return x.offsetParent !== null || x === document.activeElement; });
          if (!f.length) { e.preventDefault(); panel.focus(); return; }
          var first = f[0], last = f[f.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
      }
      api.close = function () {
        if (api.closed) return; api.closed = true;
        document.removeEventListener('keydown', onKey);
        root.classList.remove('is-open');
        openModals.splice(openModals.indexOf(api), 1);
        if (!openModals.length) { document.documentElement.classList.remove('no-scroll'); if (Lilu.lenis) Lilu.lenis.start(); }
        setTimeout(function () { root.remove(); }, Lilu.motion.ok ? 360 : 0);
        if (prevFocus && prevFocus.focus) { try { prevFocus.focus({ preventScroll: true }); } catch (e) {} }
        if (o.onClose) o.onClose();
        Lilu.emit('modal:close', api);
      };
      close.addEventListener('click', api.close);
      root.addEventListener('mousedown', function (e) { if (e.target === root) api.close(); });
      document.addEventListener('keydown', onKey);
      openModals.push(api);
      requestAnimationFrame(function () { root.classList.add('is-open'); var af = Lilu.$('[autofocus]', panel); (af || panel).focus({ preventScroll: true }); });
      Lilu.emit('modal:open', api);
      return api;
    },
    closeAll: function () { openModals.slice().forEach(function (m) { m.close(); }); }
  };
  Lilu.ui.toast = function (msg, opts) {
    opts = opts || {};
    var wrap = Lilu.$('.l-toasts') || document.body.appendChild(Lilu.h('div', { class: 'l-toasts', role: 'status', 'aria-live': 'polite' }));
    var type = opts.type || 'info';
    var icon = opts.icon || (type === 'success' ? 'circle-check' : type === 'error' ? 'circle-alert' : 'info');
    var t = Lilu.h('div', { class: 'l-toast l-toast--' + type, html: Lilu.icon(icon) + '<span>' + Lilu.esc(msg) + '</span>' });
    wrap.appendChild(t);
    setTimeout(function () { t.classList.add('is-leaving'); setTimeout(function () { t.remove(); }, 320); }, opts.timeout || 4200);
    return t;
  };

  /* ------------------------------------------------------------------
     Тема: свой цвет акцента из админки
     ------------------------------------------------------------------ */
  function hexToRgb(h) { var m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(h || ''); return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : null; }
  function mix(rgb, target, t) { return '#' + rgb.map(function (c, i) { var v = Math.round(c + (target[i] - c) * t); return (v < 16 ? '0' : '') + v.toString(16); }).join(''); }
  Lilu.applyTheme = function (content) {
    var st = document.documentElement.style, rgb = hexToRgb(Lilu.get(content, 'theme.accent'));
    if (!rgb) { ['--c-accent', '--c-accent-deep', '--c-accent-soft', '--c-focus'].forEach(function (p) { st.removeProperty(p); }); return; }
    var hex = mix(rgb, rgb, 0);
    st.setProperty('--c-accent', hex);
    st.setProperty('--c-focus', hex);
    st.setProperty('--c-accent-deep', mix(rgb, [0, 0, 0], .28));
    st.setProperty('--c-accent-soft', mix(rgb, [255, 255, 255], .8));
  };

  /* ------------------------------------------------------------------
     Секции и модули
     section(id, {className?, render(content, ctx) → string|Node|false, init?(el, content, ctx), destroy?(el)})
       — монтируется в элемент [data-section="id"]. render → false прячет секцию.
     module(id, {init(content, ctx), update?(content, ctx)})
       — глобальное поведение без своего места (эффекты, снег, cookie-баннер).
     ------------------------------------------------------------------ */
  var sections = new Map(), modules = new Map(), modulesInited = new Set();
  Lilu.section = function (id, def) { sections.set(id, def); if (Lilu.booted) renderSection(id, Lilu.content); };
  Lilu.module = function (id, def) { modules.set(id, def); if (Lilu.booted) initModule(id, Lilu.content); };
  Lilu.ctx = function () { return { mode: Lilu.mode, preview: Lilu.preview, newYear: document.body.classList.contains('is-newyear'), motion: Lilu.motion.ok }; };

  function renderSection(id, content) {
    var def = sections.get(id), el = document.querySelector('[data-section="' + id + '"]');
    if (!def || !el) return;
    var hidden = (Lilu.get(content, 'sections.hidden') || []).indexOf(id) !== -1;
    if (el.__lilu && def.destroy) { try { def.destroy(el); } catch (e) { console.error('[ЛиЛу] destroy', id, e); } }
    el.__lilu = false;
    if (hidden) { el.hidden = true; el.innerHTML = ''; return; }
    try {
      var out = def.render(content, Lilu.ctx());
      if (out === false || out === null) { el.hidden = true; el.innerHTML = ''; return; }
      el.hidden = false;
      if (def.className) def.className.split(/\s+/).forEach(function (c) { if (c) el.classList.add(c); });
      if (typeof out === 'string') el.innerHTML = out; else if (out instanceof Node) el.replaceChildren(out);
      Lilu.media.hydrate(el);
      if (def.init) def.init(el, content, Lilu.ctx());
      el.__lilu = true;
      el.setAttribute('data-ready', '');
    } catch (e) {
      console.error('[ЛиЛу] ошибка секции «' + id + '»', e);
      el.hidden = true;
    }
  }
  function initModule(id, content) {
    var def = modules.get(id);
    if (!def) return;
    try {
      if (!modulesInited.has(id)) { modulesInited.add(id); if (def.init) def.init(content, Lilu.ctx()); }
      else if (def.update) def.update(content, Lilu.ctx());
    } catch (e) { console.error('[ЛиЛу] ошибка модуля «' + id + '»', e); }
  }
  function orderMain(content) {
    var main = Lilu.$('main[data-sections]');
    if (!main) return;
    (Lilu.get(content, 'sections.order') || []).forEach(function (id) {
      var el = main.querySelector(':scope > [data-section="' + id + '"]');
      if (el) main.appendChild(el);
    });
  }
  Lilu.renderAll = function (content) {
    orderMain(content);
    sections.forEach(function (_, id) { renderSection(id, content); });
    modules.forEach(function (_, id) { initModule(id, content); });
    Lilu.emit('sections:rendered', content);
    if (window.ScrollTrigger) setTimeout(function () { window.ScrollTrigger.refresh(); }, 60);
  };
  Lilu.rerender = function (content) {
    Lilu.content = content;
    Lilu.applyTheme(content);
    Lilu.emit('content:change', content);
    Lilu.renderAll(content);
  };

  /* ------------------------------------------------------------------
     Загрузка контента: PHP-вставка → API → демо-хранилище → по умолчанию
     ------------------------------------------------------------------ */
  Lilu.mode = 'demo';
  Lilu.preview = /[?&]preview=1/.test(location.search);
  Lilu.loadContent = function () {
    var def = Lilu.clone(window.LILU_DEFAULT || {});
    function loadDemoContent() {
      Lilu.mode = 'demo';
      return Lilu.store.get('content').then(function (saved) { return saved ? Lilu.merge(def, saved) : def; }, function () { return def; });
    }
    if (Lilu.config.staticDemo || !/^https?:$/.test(location.protocol)) return loadDemoContent();
    if (window.__LILU_CONTENT__) { Lilu.mode = 'server'; return Promise.resolve(Lilu.merge(def, window.__LILU_CONTENT__)); }
    return Lilu.api.get('content.php', { timeout: Lilu.config.contentTimeout }).then(function (j) {
      if (j && j.content) { Lilu.mode = 'server'; return Lilu.merge(def, j.content); }
      return loadDemoContent();
    }, loadDemoContent);
  };

  /* Делегирование: любые [data-action="book"] открывают запись (data-service, data-pet — предзаполнение) */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-action="book"]');
    if (b) { e.preventDefault(); Lilu.emit('booking:open', { serviceId: b.getAttribute('data-service') || '', pet: b.getAttribute('data-pet') || '', note: b.getAttribute('data-note') || '', source: b.getAttribute('data-source') || '' }); return; }
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (a && a.getAttribute('href').length > 1 && !a.hasAttribute('data-no-scroll')) {
      var target = a.getAttribute('href') === '#top' ? document.body : Lilu.$(a.getAttribute('href'));
      if (target) { e.preventDefault(); Lilu.scrollTo(target === document.body ? '#top' : target); if (history.replaceState) history.replaceState(null, '', a.getAttribute('href')); }
    }
  });

  /* Предпросмотр из админки: окно ?preview=1 получает черновик через postMessage */
  if (Lilu.preview) {
    document.documentElement.classList.add('is-preview');
    window.addEventListener('message', function (e) {
      var d = e.data;
      if (!d || d.type !== 'lilu:preview' || !d.content) return;
      if (e.source !== window.parent && e.source !== window.opener) return;
      var merged = Lilu.merge(Lilu.clone(window.LILU_DEFAULT || {}), d.content);
      Lilu.rerender(merged);
      if (d.scrollTo) Lilu.scrollTo(d.scrollTo);
    });
  }

  /* Вступление: fx.js управляет заставкой и вызывает Lilu.intro.finish().
     Секции, чья анимация должна стартовать после заставки: Lilu.intro.then(fn). */
  Lilu.intro = {
    done: false,
    finish: function () { if (Lilu.intro.done) return; Lilu.intro.done = true; document.documentElement.classList.add('intro-done'); Lilu.emit('intro:done'); },
    then: function (fn) { if (Lilu.intro.done) fn(); else Lilu.on('intro:done', fn); }
  };

  Lilu.boot = function () {
    if (Lilu.booting) return Lilu.booting;
    setTimeout(Lilu.intro.finish, 5000); /* страховка */
    document.documentElement.classList.add('js');
    Lilu.booting = Lilu.loadContent().then(function (content) {
      Lilu.content = content;
      Lilu.applyTheme(content);
      document.documentElement.setAttribute('data-mode', Lilu.mode);
      Lilu.emit('content:ready', content);
      Lilu.renderAll(content);
      Lilu.booted = true;
      document.documentElement.classList.add('is-ready');
      Lilu.emit('ready', content);
      if (!modules.has('fx') || Lilu.preview) { var pre = Lilu.$('.fx-preloader'); if (pre) pre.remove(); Lilu.intro.finish(); }
      if (Lilu.preview && window.parent !== window) window.parent.postMessage({ type: 'lilu:preview-ready' }, '*');
      if (location.hash && location.hash.length > 1) { var t = Lilu.$(location.hash); if (t) setTimeout(function () { Lilu.scrollTo(t, { immediate: true }); }, 120); }
      return content;
    });
    return Lilu.booting;
  };

  /* Ошибки — в консоль с префиксом, чтобы их было легко найти */
  window.addEventListener('error', function (e) {
    if (!e || !e.message) return;
    if (/ResizeObserver loop/.test(e.message)) { e.stopImmediatePropagation && e.stopImmediatePropagation(); return; } /* безвредное предупреждение браузера */
    console.error('[ЛиЛу] ' + e.message, e.filename ? (e.filename + ':' + e.lineno) : '');
  });
})();
