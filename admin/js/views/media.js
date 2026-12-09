/* =====================================================================
   ЛиЛу — админ-панель: «Медиатека» (агент 20)
   • экран медиатеки: сетка, фильтры, поиск, сортировка, загрузка
     (кнопка, перетаскивание файлов на окно, вставка из буфера),
     очередь с прогрессом, карточка файла (описание, «где используется»,
     удаление), выбор нескольких и удаление пачкой, занятое место;
   • Admin.media.pick — окно выбора файлов из медиатеки с загрузкой.
   Общие помощники экранов «Медиатека», «Галерея», «Видео» —
   window.LiluAdminC (gallery.js и video.js берут их при отрисовке).
   ===================================================================== */
(function () {
  'use strict';

  var L = window.Lilu;
  if (!L) return;
  var h = L.h, esc = L.esc;

  /* ------------------------------------------------------------------
     Общие помощники
     ------------------------------------------------------------------ */
  var C = window.LiluAdminC = window.LiluAdminC || {};

  C.whenAdmin = C.whenAdmin || function (fn) {
    if (window.Admin && typeof window.Admin.view === 'function') { fn(window.Admin); return; }
    var tries = 0, t = setInterval(function () {
      if (window.Admin && typeof window.Admin.view === 'function') { clearInterval(t); fn(window.Admin); }
      else if (++tries > 600) clearInterval(t);
    }, 25);
  };

  C.motion = function () { return L.motion ? L.motion.ok : true; };

  C.bytes = function (n) {
    n = Number(n) || 0;
    if (n < 1024) return n + '\u00A0Б';
    var units = ['КБ', 'МБ', 'ГБ'], i = -1;
    do { n /= 1024; i++; } while (n >= 1024 && i < units.length - 1);
    var v = n >= 100 ? Math.round(n) : Math.round(n * 10) / 10;
    return String(v).replace('.', ',') + '\u00A0' + units[i];
  };
  C.dur = function (s) {
    s = Math.max(0, Math.round(Number(s) || 0));
    var m = Math.floor(s / 60), r = s % 60;
    if (m >= 60) return Math.floor(m / 60) + ':' + (m % 60 < 10 ? '0' : '') + (m % 60) + ':' + (r < 10 ? '0' : '') + r;
    return m + ':' + (r < 10 ? '0' : '') + r;
  };
  C.isVideo = function (it) {
    if (!it) return false;
    if (typeof it === 'string') return /\.(mp4|webm|mov|m4v|ogv)(\?|#|$)/i.test(it);
    return it.type === 'video' || /^video\//.test(it.mime || '') || /\.(mp4|webm|mov|m4v|ogv)(\?|#|$)/i.test(it.url || '');
  };
  C.ext = function (it) {
    var m = String((it && (it.mime || '')) || '').split('/')[1] || String((it && it.name) || (it && it.url) || '').split('.').pop() || '';
    m = m.replace('quicktime', 'mov').replace('jpeg', 'jpg');
    return m.toUpperCase().slice(0, 5);
  };
  C.on = function (A, evt, fn) {
    var off = A && A.on ? A.on(evt, fn) : null;
    return function () {
      if (typeof off === 'function') off();
      else if (A && typeof A.off === 'function') A.off(evt, fn);
    };
  };
  C.page = function (A, container, o) {
    if (A.ui && typeof A.ui.page === 'function') {
      try {
        var p = A.ui.page(o);
        var el = p && (p.el || (p.nodeType ? p : null));
        if (el) {
          if (!el.isConnected) container.appendChild(el);
          return { el: el, body: (p && p.body) || el };
        }
      } catch (e) { console.error('[ЛиЛу] Admin.ui.page', e); }
    }
    var head = h('header', { class: 'adm-c-pagehead' },
      h('div', { class: 'adm-c-pagehead__text' },
        h('h1', { class: 'adm-c-pagehead__title', text: o.title }),
        o.lead ? h('p', { class: 'adm-c-pagehead__lead', text: o.lead }) : null),
      h('div', { class: 'adm-c-pagehead__actions' }, o.actions || []));
    var body = h('div', { class: 'adm-c-pagebody' });
    container.appendChild(head);
    container.appendChild(body);
    return { el: head, body: body };
  };
  C.group = function (A, o, children) {
    if (A.fields && typeof A.fields.group === 'function') {
      try { return A.fields.group(o, children); } catch (e) { console.error('[ЛиЛу] Admin.fields.group', e); }
    }
    return h('section', { class: 'adm-c-card' },
      h('h2', { class: 'adm-c-card__title', text: o.title }),
      o.hint ? h('p', { class: 'adm-c-card__hint', text: o.hint }) : null,
      children);
  };
  C.toast = function (A, msg, type) {
    if (A.ui && A.ui.toast) A.ui.toast(msg, type); else L.ui.toast(msg, { type: type });
  };
  C.confirm = function (A, o) {
    if (A.ui && typeof A.ui.confirm === 'function') return Promise.resolve(A.ui.confirm(o));
    return Promise.resolve(window.confirm((o.title ? o.title + '\n\n' : '') + (o.text || '')));
  };
  /* Модальное окно: предпочитаем ядро сайта (известный API с onClose), классы задаём свои */
  C.modal = function (o) {
    return L.ui.modal.open({ title: o.title, content: o.content, className: 'adm-modal adm-c-modal' + (o.wide ? ' l-modal--wide' : '') + (o.className ? ' ' + o.className : ''), onClose: o.onClose, label: o.label });
  };

  /* Кэш списка медиа: url → MediaItem (нужен «Галерее» для миниатюр) */
  C.cache = C.cache || null;
  C.byUrl = C.byUrl || {};
  C.remember = function (items) {
    C.cache = items;
    C.byUrl = {};
    items.forEach(function (it) { if (it && it.url) C.byUrl[it.url] = it; });
    return items;
  };
  C.loadMedia = function (A) {
    var p;
    try {
      p = (A.media && typeof A.media.list === 'function')
        ? A.media.list()
        : A.api('GET', 'media.php').then(function (j) { return (j && j.items) || []; });
    } catch (e) { p = Promise.reject(e); }
    return Promise.resolve(p).then(function (items) {
      if (!Array.isArray(items)) items = (items && items.items) || [];
      return C.remember(items.slice());
    });
  };
  C.addToCache = function (item) {
    if (!item) return;
    C.cache = C.cache || [];
    if (!C.cache.some(function (x) { return x.id === item.id; })) C.cache.unshift(item);
    if (item.url) C.byUrl[item.url] = item;
  };
  C.dropFromCache = function (id) {
    if (!C.cache) return;
    C.cache = C.cache.filter(function (x) {
      if (x.id === id) { delete C.byUrl[x.url]; return false; }
      return true;
    });
  };

  /* Где используется файл: обход контента, адрес → [путь] */
  C.usage = function (content) {
    var map = {};
    (function walk(o, path) {
      if (typeof o === 'string') {
        if (o && (o.indexOf('idb:') === 0 || o.indexOf('uploads/') !== -1)) (map[o] = map[o] || []).push(path);
        return;
      }
      if (Array.isArray(o)) { o.forEach(function (v, i) { walk(v, path ? path + '.' + i : String(i)); }); return; }
      if (o && typeof o === 'object') Object.keys(o).forEach(function (k) { walk(o[k], path ? path + '.' + k : k); });
    })(content || {}, '');
    return map;
  };
  C.usedPaths = function (item, map) {
    var out = [];
    if (!item) return out;
    [item.url, item.thumb].forEach(function (u) {
      if (u && map[u]) map[u].forEach(function (p) { if (out.indexOf(p) === -1) out.push(p); });
    });
    return out;
  };
  C.label = function (path, content) {
    var p = path.split('.'), n = function (i) { return Number(i) + 1; };
    var q = function (s) { return s ? '«' + s + '»' : ''; };
    switch (p[0]) {
      case 'hero': return { text: p[2] === 'poster' ? 'Главный экран: обложка видео' : 'Главный экран: фото или видео', view: 'hero' };
      case 'about': return { text: 'О мастере: фото', view: 'about' };
      case 'gallery':
        if (p[1] === 'items') {
          var it = L.get(content, 'gallery.items.' + p[2]) || {};
          return { text: 'Галерея: работа ' + n(p[2]) + (it.caption ? ' ' + q(it.caption) : '') + (p[3] === 'thumb' ? ' (миниатюра)' : ''), view: 'gallery' };
        }
        if (p[1] === 'beforeAfter') return { text: 'Галерея: пара «до и после» ' + n(p[2]) + (p[3] === 'before' ? ', фото до' : p[3] === 'after' ? ', фото после' : ''), view: 'gallery' };
        return { text: 'Галерея', view: 'gallery' };
      case 'video':
        var v = L.get(content, 'video.items.' + p[2]) || {};
        return { text: (p[3] === 'poster' ? 'Видео: обложка ролика ' : 'Видео: ролик ') + (v.title ? q(v.title) : n(p[2])), view: 'video' };
      case 'reviews':
        var r = L.get(content, 'reviews.items.' + p[2]) || {};
        return { text: 'Отзывы: фото к отзыву' + (r.name ? ' (' + r.name + ')' : ''), view: 'reviews' };
      case 'shop': return { text: 'Зоотовары: фото', view: 'shop' };
      case 'seo': return { text: 'SEO: картинка для соцсетей', view: 'seo' };
      case 'brand': return { text: 'Внешний вид: логотип', view: 'appearance' };
    }
    return { text: 'Раздел ' + q(p[0]), view: null };
  };

  /* Превью файла: <img> или <video> (адреса idb: подставляет ядро) */
  C.thumb = function (item, opts) {
    opts = opts || {};
    var src = item.thumb || item.url;
    if (C.isVideo(item) && (!item.thumb || C.isVideo(item.thumb) || item.thumb === item.url)) {
      var v = h('video', { muted: true, playsinline: true, preload: 'metadata', 'aria-hidden': 'true', tabindex: '-1' });
      v.muted = true;
      L.media.resolve(item.url).then(function (u) { if (u) v.src = u + (/^blob:/.test(u) ? '' : '#t=0.1'); });
      if (opts.onMeta) v.addEventListener('loadedmetadata', function () { opts.onMeta(v); }, { once: true });
      return v;
    }
    var img = h('img', { alt: '', loading: opts.eager ? 'eager' : 'lazy', decoding: 'async', draggable: 'false' });
    L.media.set(img, src, 'src');
    return img;
  };

  /* Каскад появления: порядковый номер в --i */
  C.cascade = function (els) {
    (els || []).forEach(function (el, i) { el.style.setProperty('--i', Math.min(i, 24)); el.classList.add('adm-c-in'); });
  };

  /* Схлопывание с FLIP-перестройкой соседей */
  C.removeAnimated = function (grid, cards, after) {
    cards = cards.filter(Boolean);
    if (!C.motion() || !cards.length || !cards[0].animate) { cards.forEach(function (c) { c.remove(); }); if (after) after(); return; }
    var rest = Array.prototype.filter.call(grid.children, function (c) { return cards.indexOf(c) === -1; });
    var first = rest.map(function (s) { return s.getBoundingClientRect(); });
    Promise.all(cards.map(function (c) {
      return c.animate([{ transform: 'scale(1)', opacity: 1, filter: 'blur(0)' }, { transform: 'scale(.55)', opacity: 0, filter: 'blur(6px)' }],
        { duration: 240, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' }).finished;
    })).catch(function () {}).then(function () {
      cards.forEach(function (c) { c.remove(); });
      rest.forEach(function (s, i) {
        var a = first[i], b = s.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top;
        if (dx || dy) s.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.22,1,.36,1)' });
      });
      if (after) after();
    });
  };

  /* Проверка файла до загрузки: возвращает текст ошибки или '' */
  C.validate = function (f, accept) {
    var name = f.name || '', type = f.type || '';
    if (/\.(heic|heif)$/i.test(name) || /heic|heif/i.test(type)) return 'Формат HEIC не подходит. На iPhone выберите «Наиболее совместимый» в Настройках → Камера → Форматы или сохраните фото как JPG.';
    var isImg = /^image\/(jpeg|png|webp|gif|avif)$/.test(type) || (!type && /\.(jpe?g|png|webp|gif|avif)$/i.test(name));
    var isVid = /^video\/(mp4|webm|quicktime|x-m4v)$/.test(type) || (!type && /\.(mp4|mov|webm|m4v)$/i.test(name));
    if (!isImg && !isVid) {
      if (/^image\//.test(type)) return 'Этот формат фото не подходит. Загрузите JPG, PNG, WEBP или GIF.';
      if (/^video\//.test(type)) return 'Этот формат видео не подходит. Загрузите MP4, MOV или WEBM.';
      return 'Это не фото и не видео. Подходят JPG, PNG, WEBP, GIF, MP4, MOV и WEBM.';
    }
    if (accept === 'image' && !isImg) return 'Здесь нужно фото, а это видео.';
    if (accept === 'video' && !isVid) return 'Здесь нужно видео, а это фото.';
    if (isVid && f.size > 500 * 1024 * 1024) return 'Видео больше 500 МБ. Обрежьте или сожмите его и попробуйте снова.';
    if (isImg && /gif$/.test(type) && f.size > 20 * 1024 * 1024) return 'GIF больше 20 МБ. Выберите файл поменьше.';
    if (isImg && f.size > 40 * 1024 * 1024) return 'Фото больше 40 МБ. Выберите снимок поменьше.';
    return '';
  };
  C.inputAccept = function (accept) {
    return accept === 'image' ? 'image/jpeg,image/png,image/webp,image/gif,image/avif'
      : accept === 'video' ? 'video/mp4,video/webm,video/quicktime,.mov'
      : 'image/*,video/*';
  };

  /* Очередь загрузки (общая для экрана и окна выбора) */
  C.Uploader = function (A, queueEl, opts) {
    opts = opts || {};
    /* В демо-режиме — строго по одному: список медиа в IndexedDB дописывается без блокировки */
    var jobs = [], active = 0, MAX = A.mode === 'demo' ? 1 : 2;
    queueEl.classList.add('adm-c-queue');
    queueEl.setAttribute('aria-live', 'polite');
    if (!queueEl.children.length) queueEl.hidden = true;

    function row(file) {
      var isImg = /^image\//.test(file.type);
      var thumb = h('span', { class: 'adm-c-qrow__thumb', html: L.icon(isImg ? 'image' : 'film') });
      if (isImg && file.size < 25 * 1024 * 1024 && window.URL) {
        var u = URL.createObjectURL(file), im = h('img', { alt: '', src: u });
        im.addEventListener('load', function () { setTimeout(function () { URL.revokeObjectURL(u); }, 1000); }, { once: true });
        im.addEventListener('error', function () { URL.revokeObjectURL(u); im.remove(); }, { once: true });
        thumb.appendChild(im);
      }
      var el = h('div', { class: 'adm-c-qrow' },
        thumb,
        h('div', { class: 'adm-c-qrow__main' },
          h('div', { class: 'adm-c-qrow__top' },
            h('span', { class: 'adm-c-qrow__name', text: file.name || 'Файл', title: file.name || '' }),
            h('span', { class: 'adm-c-qrow__size', text: C.bytes(file.size) })),
          h('div', { class: 'adm-c-qrow__bar', 'aria-hidden': 'true' }, h('span', { class: 'adm-c-qrow__fill' })),
          h('div', { class: 'adm-c-qrow__status', text: 'В очереди' })),
        h('div', { class: 'adm-c-qrow__actions' }));
      return el;
    }
    function setState(job, state, text, progress) {
      job.el.dataset.state = state;
      job.el.querySelector('.adm-c-qrow__status').textContent = text;
      if (progress != null) job.el.style.setProperty('--p', Math.max(0.02, Math.min(1, progress)));
    }
    function actions(job, list) {
      var box = job.el.querySelector('.adm-c-qrow__actions');
      box.replaceChildren.apply(box, list || []);
    }
    function collapse(job, delay) {
      setTimeout(function () {
        if (!job.el.isConnected) return;
        var el = job.el;
        var finish = function () { el.remove(); if (!queueEl.children.length) queueEl.hidden = true; };
        if (C.motion() && el.animate) {
          var hgt = el.offsetHeight;
          el.animate([{ height: hgt + 'px', opacity: 1 }, { height: '0px', opacity: 0, marginTop: '0px', marginBottom: '0px', paddingTop: '0px', paddingBottom: '0px' }],
            { duration: 320, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'forwards' }).finished.then(finish, finish);
        } else finish();
      }, delay || 0);
    }
    function pump() {
      while (active < MAX) {
        var job = jobs.filter(function (j) { return j.state === 'queued'; })[0];
        if (!job) break;
        run(job);
      }
      if (!active && !jobs.some(function (j) { return j.state === 'queued'; }) && opts.onIdle) opts.onIdle();
    }
    function run(job) {
      active++;
      job.state = 'work';
      var isImg = /^image\//.test(job.file.type) && !/gif$/.test(job.file.type);
      setState(job, 'prep', isImg && job.file.size > 300 * 1024 ? 'Сжимаем…' : 'Готовим…', 0.04);
      actions(job, []);
      var started = false;
      var p;
      try {
        p = A.media.upload(job.file, {
          onProgress: function (v) {
            if (!job.el.isConnected) return;
            started = true;
            var pct = Math.round((Number(v) || 0) * 100);
            setState(job, 'up', 'Загружаем… ' + pct + '%', Math.max(0.05, Number(v) || 0));
          }
        });
      } catch (e) { p = Promise.reject(e); }
      Promise.resolve(p).then(function (item) {
        if (!item || !item.url) throw new Error('Сервер не вернул файл. Попробуйте ещё раз.');
        job.state = 'done';
        setState(job, 'done', 'Готово', 1);
        job.el.querySelector('.adm-c-qrow__status').insertAdjacentHTML('afterbegin', L.icon('circle-check', { cls: 'adm-c-qrow__ok' }));
        C.addToCache(item);
        if (opts.onItem) opts.onItem(item);
        collapse(job, 2200);
      }).catch(function (err) {
        job.state = 'error';
        var msg = (err && err.message) || 'Не получилось загрузить';
        if (err && err.status === 413) msg = 'Файл слишком большой для сервера. Попробуйте файл поменьше.';
        if (/Failed to fetch|NetworkError|aborted/i.test(msg)) msg = 'Нет связи с сервером. Проверьте интернет и повторите.';
        setState(job, 'error', msg, started ? null : 0.02);
        actions(job, [
          h('button', { type: 'button', class: 'btn btn--sm btn--soft', text: 'Повторить', onclick: function () { job.state = 'queued'; setState(job, 'queued', 'В очереди', 0.02); actions(job, []); pump(); } }),
          h('button', { type: 'button', class: 'adm-c-iconbtn', 'aria-label': 'Убрать из списка', html: L.icon('x'), onclick: function () { job.state = 'gone'; collapse(job, 0); } })
        ]);
        if (opts.onError) opts.onError(err, job.file);
      }).then(function () { active--; pump(); });
    }
    return {
      add: function (fileList) {
        var files = Array.prototype.slice.call(fileList || []);
        if (!files.length) return 0;
        var ok = 0;
        files.forEach(function (f) {
          var job = { file: f, el: row(f), state: 'queued' };
          queueEl.appendChild(job.el);
          var err = C.validate(f, opts.accept);
          if (err) {
            job.state = 'error';
            setState(job, 'error', err, 0.02);
            actions(job, [h('button', { type: 'button', class: 'adm-c-iconbtn', 'aria-label': 'Убрать из списка', html: L.icon('x'), onclick: function () { collapse(job, 0); } })]);
            return;
          }
          ok++;
          jobs.push(job);
        });
        queueEl.hidden = false;
        pump();
        return ok;
      },
      busy: function () { return active > 0 || jobs.some(function (j) { return j.state === 'queued'; }); }
    };
  };

  /* Карточка файла в сетке (экран и окно выбора) */
  C.card = function (item, opts) {
    opts = opts || {};
    var isVid = C.isVideo(item);
    var typeBadge = h('span', { class: 'adm-c-mcard__type', html: isVid ? L.icon('film') + '<span>Видео</span>' : '' });
    if (!isVid) typeBadge.hidden = true;
    var meta = h('span', { class: 'adm-c-mcard__meta' });
    var dims = item.width && item.height ? item.width + '×' + item.height : '';
    meta.textContent = [C.bytes(item.size), dims].filter(Boolean).join(', ');
    var media = C.thumb(item, {
      onMeta: function (v) {
        if (isFinite(v.duration) && v.duration > 0) typeBadge.querySelector('span').textContent = C.dur(v.duration);
        if (!item.width && v.videoWidth) meta.textContent = [C.bytes(item.size), v.videoWidth + '×' + v.videoHeight].filter(Boolean).join(', ');
      }
    });
    var thumbBox = h('span', { class: 'adm-c-mcard__thumb' + (isVid ? ' is-video' : '') }, media, typeBadge,
      h('span', { class: 'adm-c-mcard__check', 'aria-hidden': 'true', html: L.icon('check') }));
    if (opts.used) thumbBox.appendChild(h('span', { class: 'adm-c-mcard__used', text: 'На сайте' }));
    if (opts.order) thumbBox.appendChild(h('span', { class: 'adm-c-mcard__order', text: String(opts.order) }));
    var btn = h('button', { type: 'button', class: 'adm-c-mcard__btn', 'aria-label': (isVid ? 'Видео ' : 'Фото ') + '«' + (item.name || 'без имени') + '»' },
      thumbBox,
      h('span', { class: 'adm-c-mcard__name', text: item.name || 'Без имени', title: item.name || '' }),
      meta);
    var card = h('div', { class: 'adm-c-mcard', 'data-id': item.id }, btn);
    if (isVid && L.motion.fine && media.tagName === 'VIDEO') {
      btn.addEventListener('mouseenter', function () { if (C.motion()) { var pr = media.play(); if (pr && pr.catch) pr.catch(function () {}); } });
      btn.addEventListener('mouseleave', function () { media.pause(); try { media.currentTime = 0.1; } catch (e) {} });
    }
    return card;
  };

  C.filterItems = function (items, st) {
    var q = (st.q || '').trim().toLowerCase();
    var out = items.filter(function (it) {
      if (st.type === 'image' && C.isVideo(it)) return false;
      if (st.type === 'video' && !C.isVideo(it)) return false;
      if (q && String(it.name || '').toLowerCase().indexOf(q) === -1 && String(it.alt || '').toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
    var t = function (it) { return Date.parse(it.createdAt || '') || 0; };
    if (st.sort === 'old') out.sort(function (a, b) { return t(a) - t(b); });
    else if (st.sort === 'big') out.sort(function (a, b) { return (b.size || 0) - (a.size || 0); });
    else if (st.sort === 'name') out.sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || ''), 'ru'); });
    else out.sort(function (a, b) { return t(b) - t(a); });
    return out;
  };

  C.skeleton = function (n) {
    var g = h('div', { class: 'adm-c-grid adm-c-grid--skeleton', 'aria-hidden': 'true' });
    for (var i = 0; i < (n || 8); i++) g.appendChild(h('div', { class: 'adm-c-mcard adm-c-skel' }, h('span', { class: 'adm-c-mcard__thumb' }), h('span', { class: 'adm-c-skel__line' }), h('span', { class: 'adm-c-skel__line adm-c-skel__line--short' })));
    return g;
  };

  C.emptyState = function (A, o) {
    if (A.ui && typeof A.ui.empty === 'function') {
      try { var n = A.ui.empty(o); if (n) return n; } catch (e) { /* запасной вариант ниже */ }
    }
    return h('div', { class: 'adm-c-empty' },
      h('span', { class: 'adm-c-empty__icon', html: L.icon(o.icon || 'images') }),
      h('h3', { class: 'adm-c-empty__title', text: o.title }),
      o.text ? h('p', { class: 'adm-c-empty__text', text: o.text }) : null,
      o.action ? h('button', { type: 'button', class: 'btn btn--sm', text: o.action.text, onclick: o.action.onClick }) : null);
  };

  /* ------------------------------------------------------------------
     Экран «Медиатека»
     ------------------------------------------------------------------ */
  function renderMedia(A, container) {
    var st = { items: [], type: 'all', q: '', sort: 'new', select: false, selected: [], loaded: false };
    var cleanups = [];
    var dirtyBefore = false;

    var fileInput = h('input', { type: 'file', accept: C.inputAccept('any'), multiple: true, hidden: true, class: 'adm-c-file' });
    var uploadBtn = h('button', { type: 'button', class: 'btn btn--sm', html: L.icon('cloud-upload') + '<span>Загрузить</span>', onclick: function () { fileInput.click(); } });
    var selectBtn = h('button', { type: 'button', class: 'btn btn--sm btn--ghost', html: L.icon('check-check') + '<span>Выбрать</span>', 'aria-pressed': 'false', onclick: function () { setSelect(!st.select); } });

    var page = C.page(A, container, {
      title: 'Медиатека',
      lead: 'Фото и видео для сайта. Загружайте с телефона или перетащите файлы в это окно.',
      actions: [uploadBtn, selectBtn]
    });
    var root = h('div', { class: 'adm-c adm-c-media' });
    page.body.appendChild(root);
    root.appendChild(fileInput);

    /* Панель фильтров */
    var chips = {};
    var filters = h('div', { class: 'adm-c-filters', role: 'group', 'aria-label': 'Тип файлов' },
      ['all', 'image', 'video'].map(function (t) {
        var b = h('button', { type: 'button', class: 'chip', 'aria-pressed': String(t === st.type), 'data-type': t },
          h('span', { text: t === 'all' ? 'Все' : t === 'image' ? 'Фото' : 'Видео' }),
          h('span', { class: 'adm-c-count', text: '0' }));
        b.addEventListener('click', function () { st.type = t; syncChips(); renderGrid(true); });
        chips[t] = b;
        return b;
      }));
    var search = h('input', { class: 'input', type: 'search', placeholder: 'Найти по имени или описанию', 'aria-label': 'Поиск по имени или описанию', enterkeyhint: 'search' });
    search.addEventListener('input', L.debounce(function () { st.q = search.value; renderGrid(true); }, 180));
    var sort = h('select', { class: 'input', 'aria-label': 'Порядок' },
      h('option', { value: 'new', text: 'Сначала новые' }),
      h('option', { value: 'old', text: 'Сначала старые' }),
      h('option', { value: 'big', text: 'Сначала большие' }),
      h('option', { value: 'name', text: 'По имени' }));
    sort.addEventListener('change', function () { st.sort = sort.value; renderGrid(true); });
    var toolbar = h('div', { class: 'adm-c-toolbar' }, filters,
      h('label', { class: 'adm-c-search' }, h('span', { class: 'adm-c-search__icon', html: L.icon('search') }), search),
      h('div', { class: 'adm-c-sort' }, sort));

    var storage = h('div', { class: 'adm-c-storage' });
    var queue = h('div', { class: 'adm-c-queue' });
    var gridWrap = h('div', { class: 'adm-c-gridwrap' });
    var selectBar = h('div', { class: 'adm-c-selectbar', hidden: true, role: 'region', 'aria-label': 'Выбранные файлы' });

    root.appendChild(toolbar);
    root.appendChild(storage);
    root.appendChild(queue);
    root.appendChild(gridWrap);
    root.appendChild(selectBar);

    var uploader = C.Uploader(A, queue, {
      accept: 'any',
      onItem: function (item) { addItem(item); },
      onIdle: function () {}
    });
    fileInput.addEventListener('change', function () {
      var n = uploader.add(fileInput.files);
      fileInput.value = '';
      if (n) C.toast(A, n === 1 ? 'Загружаем файл' : 'Загружаем ' + n + ' ' + L.fmt.plural(n, ['файл', 'файла', 'файлов']), 'info');
    });

    /* Перетаскивание файлов на окно */
    var drop = h('div', { class: 'adm-c-drop', 'aria-hidden': 'true' },
      h('div', { class: 'adm-c-drop__blob' },
        h('span', { class: 'adm-c-drop__bubbles' }, h('i'), h('i'), h('i'), h('i'), h('i')),
        h('span', { class: 'adm-c-drop__icon', html: L.icon('cloud-upload') }),
        h('strong', { class: 'adm-c-drop__title', text: 'Отпустите, чтобы загрузить' }),
        h('span', { class: 'adm-c-drop__hint', text: 'Фото и видео до 500 МБ' })));
    document.body.appendChild(drop);
    var dragDepth = 0;
    var hasFiles = function (e) { var t = e.dataTransfer && e.dataTransfer.types; return t && Array.prototype.indexOf.call(t, 'Files') !== -1; };
    var onEnter = function (e) {
      if (!hasFiles(e) || document.querySelector('.adm-c-pickmodal')) return;
      e.preventDefault(); dragDepth++; drop.classList.add('is-on');
    };
    var onOver = function (e) { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; };
    var onLeave = function (e) { if (!hasFiles(e)) return; dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) drop.classList.remove('is-on'); };
    var onDrop = function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault(); dragDepth = 0; drop.classList.remove('is-on');
      if (document.querySelector('.adm-c-pickmodal')) return; /* открыто окно выбора — у него своя загрузка */
      var n = uploader.add(e.dataTransfer.files);
      if (n) C.toast(A, n === 1 ? 'Загружаем файл' : 'Загружаем ' + n + ' ' + L.fmt.plural(n, ['файл', 'файла', 'файлов']), 'info');
    };
    window.addEventListener('dragenter', onEnter);
    window.addEventListener('dragover', onOver);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('drop', onDrop);
    /* Вставка картинки из буфера обмена */
    var onPaste = function (e) {
      var t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      var files = e.clipboardData && e.clipboardData.files;
      if (files && files.length) { e.preventDefault(); uploader.add(files); }
    };
    document.addEventListener('paste', onPaste);
    var onKey = function (e) { if (e.key === 'Escape' && st.select && !document.querySelector('.l-modal')) setSelect(false); };
    document.addEventListener('keydown', onKey);
    cleanups.push(function () {
      window.removeEventListener('dragenter', onEnter);
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('drop', onDrop);
      document.removeEventListener('paste', onPaste);
      document.removeEventListener('keydown', onKey);
      drop.remove();
    });

    /* Изменения извне (окно выбора загрузило файл и т. п.) */
    /* Ядро сообщает о каждой загрузке (media:changed {added}); окно выбора тоже грузит через ядро */
    cleanups.push(C.on(A, 'media:changed', function (d) {
      if (!root.isConnected || (d && d.source === 'media-view')) return;
      if (d && d.added) addItem(d.added);
    }));
    function addItem(item) {
      if (!item || !item.id || st.items.some(function (x) { return x.id === item.id; })) return;
      st.items.unshift(item);
      C.addToCache(item);
      insertCard(item);
      syncCounts();
      renderStorage();
    }

    function syncChips() {
      Object.keys(chips).forEach(function (t) { chips[t].setAttribute('aria-pressed', String(t === st.type)); });
    }
    function syncCounts() {
      var img = st.items.filter(function (x) { return !C.isVideo(x); }).length;
      chips.all.querySelector('.adm-c-count').textContent = st.items.length;
      chips.image.querySelector('.adm-c-count').textContent = img;
      chips.video.querySelector('.adm-c-count').textContent = st.items.length - img;
    }
    function renderStorage() {
      var img = 0, vid = 0;
      st.items.forEach(function (x) { if (C.isVideo(x)) vid += x.size || 0; else img += x.size || 0; });
      var total = img + vid;
      storage.replaceChildren();
      if (!st.items.length) { storage.hidden = true; return; }
      storage.hidden = false;
      var bar = h('div', { class: 'adm-c-storage__bar', role: 'img' },
        h('span', { class: 'adm-c-storage__seg adm-c-storage__seg--img' }),
        h('span', { class: 'adm-c-storage__seg adm-c-storage__seg--vid' }));
      var text = h('p', { class: 'adm-c-storage__text' });
      storage.appendChild(bar);
      storage.appendChild(text);
      var apply = function (cap, capText) {
        var base = cap && cap > total ? cap : (total || 1);
        var pct = function (v) { var x = v / base * 100; return (v > 0 ? Math.max(x, 1.2) : 0).toFixed(2) + '%'; };
        bar.querySelector('.adm-c-storage__seg--img').style.width = pct(img);
        bar.querySelector('.adm-c-storage__seg--vid').style.width = pct(vid);
        var label = 'Занято ' + C.bytes(total) + (capText || '') + '. Фото: ' + C.bytes(img) + ', видео: ' + C.bytes(vid) + '.';
        text.innerHTML = '<span class="adm-c-dot adm-c-dot--img"></span>Фото ' + esc(C.bytes(img)) + ' <span class="adm-c-dot adm-c-dot--vid"></span>Видео ' + esc(C.bytes(vid)) +
          ' <span class="adm-c-storage__total">Всего ' + esc(C.bytes(total)) + esc(capText || '') + '</span>';
        bar.setAttribute('aria-label', label);
      };
      apply(0, A.mode === 'demo' ? '' : ' на сервере');
      if (A.mode === 'demo' && navigator.storage && navigator.storage.estimate) {
        navigator.storage.estimate().then(function (est) {
          if (est && est.quota) apply(est.quota, ' из ' + C.bytes(est.quota) + ', доступных браузеру');
        }).catch(function () {});
      }
    }

    var usageMap = {};
    function refreshUsage() { usageMap = C.usage(A.content || (A.get && A.get('')) || {}); }

    function gridEl() { return gridWrap.querySelector('.adm-c-grid'); }
    function renderGrid(animate) {
      refreshUsage();
      gridWrap.replaceChildren();
      if (!st.loaded) { gridWrap.appendChild(C.skeleton(8)); return; }
      var list = C.filterItems(st.items, st);
      if (!st.items.length) {
        gridWrap.appendChild(C.emptyState(A, {
          icon: 'images',
          title: 'Здесь пока пусто',
          text: 'Загрузите фото работ, портрет мастера или видео из салона. С телефона можно сразу снять на камеру.',
          action: { text: 'Загрузить файлы', onClick: function () { fileInput.click(); } }
        }));
        return;
      }
      if (!list.length) {
        gridWrap.appendChild(C.emptyState(A, {
          icon: 'search',
          title: 'Ничего не нашлось',
          text: 'Попробуйте другое слово или покажите все файлы.',
          action: { text: 'Показать все', onClick: function () { st.q = ''; search.value = ''; st.type = 'all'; syncChips(); renderGrid(true); } }
        }));
        return;
      }
      var grid = h('div', { class: 'adm-c-grid', role: 'list' });
      var cards = list.map(function (it) { var c = makeCard(it); grid.appendChild(c); return c; });
      gridWrap.appendChild(grid);
      if (animate && C.motion()) C.cascade(cards);
    }
    function matches(it) { return C.filterItems([it], st).length === 1; }
    function insertCard(item) {
      var grid = gridEl();
      if (!grid) { renderGrid(false); return; }
      if (!matches(item)) return;
      var card = makeCard(item);
      card.classList.add('is-new');
      if (st.sort === 'old' || st.sort === 'name' || st.sort === 'big') { renderGrid(false); return; }
      grid.insertBefore(card, grid.firstChild);
    }
    function makeCard(item) {
      var used = C.usedPaths(item, usageMap).length > 0;
      var card = C.card(item, { used: used });
      card.setAttribute('role', 'listitem');
      var btn = card.querySelector('.adm-c-mcard__btn');
      var sel = st.selected.indexOf(item.id) !== -1;
      card.classList.toggle('is-selected', sel);
      if (st.select) btn.setAttribute('aria-pressed', String(sel));
      var suppress = false, timer = null, sx = 0, sy = 0;
      btn.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        sx = e.clientX; sy = e.clientY;
        timer = setTimeout(function () {
          timer = null; suppress = true;
          if (!st.select) setSelect(true);
          toggleSel(item.id, true);
          if (navigator.vibrate) { try { navigator.vibrate(12); } catch (er) {} }
        }, 520);
      });
      var cancel = function () { if (timer) { clearTimeout(timer); timer = null; } };
      btn.addEventListener('pointermove', function (e) { if (timer && (Math.abs(e.clientX - sx) > 8 || Math.abs(e.clientY - sy) > 8)) cancel(); });
      btn.addEventListener('pointerup', cancel);
      btn.addEventListener('pointercancel', cancel);
      btn.addEventListener('contextmenu', function (e) { if (e.pointerType !== 'mouse' && st.select) e.preventDefault(); });
      btn.addEventListener('click', function () {
        if (suppress) { suppress = false; return; }
        if (st.select) toggleSel(item.id);
        else openDetail(item);
      });
      return card;
    }

    /* Выбор нескольких */
    function setSelect(on) {
      st.select = on;
      if (!on) st.selected = [];
      selectBtn.setAttribute('aria-pressed', String(on));
      selectBtn.innerHTML = on ? L.icon('x') + '<span>Готово</span>' : L.icon('check-check') + '<span>Выбрать</span>';
      root.classList.toggle('is-selecting', on);
      L.$$('.adm-c-mcard', gridWrap).forEach(function (c) {
        var b = c.querySelector('.adm-c-mcard__btn'), id = c.getAttribute('data-id');
        var s = st.selected.indexOf(id) !== -1;
        c.classList.toggle('is-selected', s);
        if (on) b.setAttribute('aria-pressed', String(s)); else b.removeAttribute('aria-pressed');
      });
      renderSelectBar();
    }
    function toggleSel(id, force) {
      var i = st.selected.indexOf(id);
      if (force === true && i !== -1) return;
      if (i === -1) st.selected.push(id); else st.selected.splice(i, 1);
      var c = gridWrap.querySelector('.adm-c-mcard[data-id="' + cssId(id) + '"]');
      if (c) {
        var s = st.selected.indexOf(id) !== -1;
        c.classList.toggle('is-selected', s);
        c.querySelector('.adm-c-mcard__btn').setAttribute('aria-pressed', String(s));
      }
      renderSelectBar();
    }
    function cssId(id) { return String(id).replace(/["\\]/g, '\\$&'); }
    function renderSelectBar() {
      selectBar.replaceChildren();
      if (!st.select) { selectBar.hidden = true; return; }
      selectBar.hidden = false;
      var n = st.selected.length;
      var visible = C.filterItems(st.items, st);
      selectBar.appendChild(h('span', { class: 'adm-c-selectbar__count', text: n ? 'Выбрано: ' + n : 'Нажмите на файлы, чтобы выбрать' }));
      selectBar.appendChild(h('button', { type: 'button', class: 'btn btn--sm btn--ghost', text: n === visible.length && n ? 'Снять выбор' : 'Выбрать все',
        onclick: function () {
          if (n === visible.length && n) st.selected = [];
          else st.selected = visible.map(function (x) { return x.id; });
          setSelect(true);
        } }));
      selectBar.appendChild(h('button', { type: 'button', class: 'btn btn--sm adm-c-btn-danger', disabled: !n, html: L.icon('trash-2') + '<span>Удалить</span>',
        onclick: function () { removeItems(st.items.filter(function (x) { return st.selected.indexOf(x.id) !== -1; })); } }));
    }

    /* Удаление (одного или пачки) */
    function removeItems(list) {
      if (!list.length) return Promise.resolve(false);
      refreshUsage();
      var usedList = list.filter(function (it) { return C.usedPaths(it, usageMap).length; });
      var title = list.length === 1 ? 'Удалить файл?' : 'Удалить ' + list.length + ' ' + L.fmt.plural(list.length, ['файл', 'файла', 'файлов']) + '?';
      var text = list.length === 1 ? '«' + (list[0].name || 'Без имени') + '» удалится без возможности восстановления.' : 'Файлы удалятся без возможности восстановления.';
      if (usedList.length) {
        var places = [];
        usedList.forEach(function (it) { C.usedPaths(it, usageMap).forEach(function (p) { var lb = C.label(p, A.content).text; if (places.indexOf(lb) === -1) places.push(lb); }); });
        text += ' Используется на сайте: ' + places.slice(0, 4).join('; ') + (places.length > 4 ? ' и ещё ' + (places.length - 4) : '') + '. На этих местах появится заглушка.';
      }
      return C.confirm(A, { title: title, text: text, ok: 'Удалить', cancel: 'Отмена', danger: true }).then(function (ok) {
        if (!ok) return false;
        dirtyBefore = A.isDirty ? A.isDirty() : true;
        var removed = [], failed = 0;
        return list.reduce(function (chain, it) {
          return chain.then(function () {
            return A.api('POST', 'media.php', { action: 'delete', id: it.id }).then(function () { removed.push(it); }, function (e) { failed++; console.error('[ЛиЛу] удаление', e); });
          });
        }, Promise.resolve()).then(function () {
          var grid = gridEl();
          var cards = removed.map(function (it) { return grid && grid.querySelector('.adm-c-mcard[data-id="' + cssId(it.id) + '"]'); });
          st.items = st.items.filter(function (x) { return !removed.some(function (r) { return r.id === x.id; }); });
          st.selected = st.selected.filter(function (id) { return !removed.some(function (r) { return r.id === id; }); });
          removed.forEach(function (it) { C.dropFromCache(it.id); });
          var cleared = clearRefs(removed);
          if (grid) C.removeAnimated(grid, cards, function () { if (!st.items.length || !gridEl() || !gridEl().children.length) renderGrid(false); });
          syncCounts(); renderStorage();
          if (st.select) renderSelectBar();
          if (removed.length) A.emit && A.emit('media:changed', { removed: removed.map(function (r) { return r.id; }), source: 'media-view' });
          if (failed) C.toast(A, 'Не удалось удалить: ' + failed + '. Попробуйте ещё раз.', 'error');
          else if (removed.length) C.toast(A, removed.length === 1 ? 'Файл удалён' : 'Удалено файлов: ' + removed.length, 'success');
          if (cleared) {
            if (!dirtyBefore && A.save) A.save().catch(function () {});
            else C.toast(A, 'Ссылки на удалённые файлы убраны. Сохраните изменения, чтобы обновить сайт.', 'info');
          }
          return removed.length > 0;
        });
      });
    }
    function clearRefs(removed) {
      var n = 0;
      refreshUsage();
      removed.forEach(function (it) {
        C.usedPaths(it, usageMap).forEach(function (p) { A.set(p, ''); n++; });
      });
      return n;
    }

    /* Карточка файла: просмотр, описание, где используется, удалить */
    function openDetail(item) {
      refreshUsage();
      var isVid = C.isVideo(item);
      var preview = h('div', { class: 'adm-c-detail__preview' + (isVid ? ' is-video' : '') });
      if (isVid) {
        var v = h('video', { controls: true, playsinline: true, preload: 'metadata' });
        L.media.resolve(item.url).then(function (u) { if (u) v.src = u; });
        preview.appendChild(v);
      } else {
        var im = h('img', { alt: item.alt || '' });
        L.media.set(im, item.url, 'src');
        preview.appendChild(im);
      }
      var dims = item.width && item.height ? item.width + ' × ' + item.height : '';
      var dl = h('dl', { class: 'adm-c-meta' });
      [['Тип', (isVid ? 'Видео' : 'Фото') + (C.ext(item) ? ', ' + C.ext(item) : '')],
       ['Размер', C.bytes(item.size)],
       ['Разрешение', dims],
       ['Загружено', item.createdAt ? L.fmt.date(item.createdAt) : '']].forEach(function (r) {
        if (!r[1]) return;
        dl.appendChild(h('dt', { text: r[0] }));
        dl.appendChild(h('dd', { text: r[1] }));
      });
      if (isVid && !dims) {
        var vv = preview.querySelector('video');
        vv.addEventListener('loadedmetadata', function () {
          if (vv.videoWidth) { dl.appendChild(h('dt', { text: 'Разрешение' })); dl.appendChild(h('dd', { text: vv.videoWidth + ' × ' + vv.videoHeight })); }
          if (isFinite(vv.duration)) { dl.appendChild(h('dt', { text: 'Длительность' })); dl.appendChild(h('dd', { text: C.dur(vv.duration) })); }
        }, { once: true });
      }
      var altId = L.uid('alt');
      var alt = h('textarea', { class: 'input', id: altId, rows: '3', maxlength: '200', placeholder: isVid ? 'Например: экспресс-линька шпица в салоне' : 'Например: йорк после стрижки, вид сбоку' });
      alt.value = item.alt || '';
      var altSave = h('button', { type: 'button', class: 'btn btn--sm btn--soft', text: 'Сохранить описание', disabled: true });
      alt.addEventListener('input', function () { altSave.disabled = alt.value === (item.alt || ''); });
      altSave.addEventListener('click', function () {
        altSave.disabled = true;
        A.api('POST', 'media.php', { action: 'update', id: item.id, alt: alt.value.trim() }).then(function (j) {
          item.alt = (j && j.item && j.item.alt != null) ? j.item.alt : alt.value.trim();
          C.toast(A, 'Описание сохранено', 'success');
        }, function (e) { altSave.disabled = false; C.toast(A, e.message || 'Не получилось сохранить описание', 'error'); });
      });
      var usedPaths = C.usedPaths(item, usageMap);
      var usage = h('div', { class: 'adm-c-usage' }, h('h3', { class: 'adm-c-usage__title', text: 'Где используется' }));
      if (usedPaths.length) {
        var ul = h('ul', { class: 'adm-c-usage__list', role: 'list' });
        var seen = {};
        usedPaths.forEach(function (p) {
          var lb = C.label(p, A.content);
          if (seen[lb.text]) return; seen[lb.text] = 1;
          ul.appendChild(h('li', {},
            lb.view && A.go
              ? h('button', { type: 'button', class: 'adm-c-usage__link', html: L.icon('arrow-up-right', { size: 'sm' }) + '<span>' + esc(lb.text) + '</span>', onclick: function () { m.close(); A.go(lb.view); } })
              : h('span', { text: lb.text })));
        });
        usage.appendChild(ul);
      } else {
        usage.appendChild(h('p', { class: 'adm-c-usage__none', text: 'Пока нигде. Выберите этот файл в разделах «Галерея», «Видео», «О мастере» или на главном экране.' }));
      }
      var copyBtn = null;
      if (!/^idb:/.test(item.url)) {
        copyBtn = h('button', { type: 'button', class: 'btn btn--sm btn--ghost', html: L.icon('link') + '<span>Скопировать ссылку</span>', onclick: function () {
          var abs = new URL(L.media.url(item.url), location.href).href;
          (navigator.clipboard ? navigator.clipboard.writeText(abs) : Promise.reject()).then(function () { C.toast(A, 'Ссылка скопирована', 'success'); }, function () { window.prompt('Ссылка на файл:', abs); });
        } });
      }
      var delBtn = h('button', { type: 'button', class: 'btn btn--sm adm-c-btn-danger', html: L.icon('trash-2') + '<span>Удалить файл</span>', onclick: function () {
        removeItems([item]).then(function (ok) { if (ok) m.close(); });
      } });
      var body = h('div', { class: 'adm-c-detail' }, preview,
        h('div', { class: 'adm-c-detail__info' },
          dl,
          h('div', { class: 'field' },
            h('label', { class: 'field__label', for: altId, text: 'Описание' }),
            alt,
            h('p', { class: 'field__hint', text: 'Его прочитает экранный диктор для незрячих, и оно помогает поиску Яндекса.' })),
          h('div', { class: 'adm-c-detail__row' }, altSave),
          usage,
          h('div', { class: 'adm-c-detail__actions' }, copyBtn, delBtn)));
      var m = C.modal({ title: item.name || (isVid ? 'Видео' : 'Фото'), content: body, wide: true, className: 'adm-c-detailmodal' });
    }

    function load() {
      st.loaded = false;
      renderGrid(false);
      C.loadMedia(A).then(function (items) {
        st.items = items.slice();
        st.loaded = true;
        syncCounts(); renderStorage(); renderGrid(true);
      }).catch(function (e) {
        st.loaded = true;
        gridWrap.replaceChildren(C.emptyState(A, {
          icon: 'wifi-off', title: 'Не удалось загрузить медиатеку',
          text: (e && e.message ? e.message + '. ' : '') + 'Проверьте интернет и попробуйте снова.',
          action: { text: 'Повторить', onClick: load }
        }));
      });
    }
    load();
    renderStorage();

    return function cleanup() { cleanups.forEach(function (f) { try { f(); } catch (e) {} }); };
  }

  /* ------------------------------------------------------------------
     Окно выбора: Admin.media.pick({accept, multiple}) → MediaItem[] | null
     ------------------------------------------------------------------ */
  function openPicker(A, opts) {
    opts = opts || {};
    var accept = opts.accept === 'image' || opts.accept === 'video' ? opts.accept : 'any';
    var multiple = !!opts.multiple;
    return new Promise(function (resolve) {
      var done = false, items = [], selected = [];
      var st = { type: accept === 'any' ? 'all' : accept, q: '', sort: 'new' };
      var root = h('div', { class: 'adm-c adm-c-picker' });

      var fileInput = h('input', { type: 'file', accept: C.inputAccept(accept), multiple: multiple, hidden: true });
      var upBtn = h('button', { type: 'button', class: 'btn btn--sm btn--soft', html: L.icon('cloud-upload') + '<span>' + (accept === 'video' ? 'Загрузить видео' : accept === 'image' ? 'Загрузить фото' : 'Загрузить') + '</span>', onclick: function () { fileInput.click(); } });
      var search = h('input', { class: 'input', type: 'search', placeholder: 'Найти по имени', 'aria-label': 'Найти по имени' });
      search.addEventListener('input', L.debounce(function () { st.q = search.value; renderGrid(); }, 160));
      var bar = h('div', { class: 'adm-c-toolbar adm-c-toolbar--picker' });
      if (accept === 'any') {
        var chips = {};
        bar.appendChild(h('div', { class: 'adm-c-filters', role: 'group', 'aria-label': 'Тип файлов' }, ['all', 'image', 'video'].map(function (t) {
          var b = h('button', { type: 'button', class: 'chip', 'aria-pressed': String(t === st.type), text: t === 'all' ? 'Все' : t === 'image' ? 'Фото' : 'Видео' });
          b.addEventListener('click', function () { st.type = t; Object.keys(chips).forEach(function (k) { chips[k].setAttribute('aria-pressed', String(k === t)); }); renderGrid(); });
          chips[t] = b; return b;
        })));
      } else {
        bar.appendChild(h('span', { class: 'adm-c-picker__kind', html: L.icon(accept === 'video' ? 'film' : 'image') + '<span>' + (accept === 'video' ? 'Только видео' : 'Только фото') + '</span>' }));
      }
      bar.appendChild(h('label', { class: 'adm-c-search' }, h('span', { class: 'adm-c-search__icon', html: L.icon('search') }), search));
      bar.appendChild(upBtn);

      var queue = h('div', { class: 'adm-c-queue' });
      var gridWrap = h('div', { class: 'adm-c-gridwrap adm-c-picker__grid', 'data-lenis-prevent': '' });
      var countEl = h('span', { class: 'adm-c-picker__count' });
      var cancelBtn = h('button', { type: 'button', class: 'btn btn--sm btn--ghost', text: 'Отмена', onclick: function () { finish(null); } });
      var chooseBtn = h('button', { type: 'button', class: 'btn btn--sm', disabled: true, text: 'Выбрать', onclick: function () { choose(); } });
      var foot = h('div', { class: 'adm-c-picker__foot' }, countEl, h('div', { class: 'adm-c-picker__btns' }, cancelBtn, chooseBtn));

      root.appendChild(fileInput);
      root.appendChild(bar);
      root.appendChild(queue);
      root.appendChild(gridWrap);
      root.appendChild(foot);

      var m = C.modal({
        title: accept === 'video' ? (multiple ? 'Выберите видео' : 'Выберите видео') : accept === 'image' ? (multiple ? 'Выберите фото' : 'Выберите фото') : 'Выберите файл',
        content: root, wide: true, className: 'adm-c-pickmodal',
        onClose: function () { finish(null, true); }
      });

      var uploader = C.Uploader(A, queue, {
        accept: accept,
        onItem: function (item) {
          items = items.filter(function (x) { return x.id !== item.id; });
          items.unshift(item);
          if (multiple) { if (selected.indexOf(item.id) === -1) selected.push(item.id); }
          else selected = [item.id];
          renderGrid(item.id);
        }
      });
      fileInput.addEventListener('change', function () { uploader.add(fileInput.files); fileInput.value = ''; });

      /* Перетаскивание прямо в окно выбора */
      var panel = m.panel || root;
      panel.addEventListener('dragover', function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') !== -1) { e.preventDefault(); root.classList.add('is-drag'); } });
      panel.addEventListener('dragleave', function (e) { if (e.target === panel || !panel.contains(e.relatedTarget)) root.classList.remove('is-drag'); });
      panel.addEventListener('drop', function (e) {
        if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
        e.preventDefault(); e.stopPropagation(); root.classList.remove('is-drag');
        uploader.add(e.dataTransfer.files);
      });

      function finish(val, fromClose) {
        if (done) return;
        done = true;
        resolve(val);
        if (!fromClose && m && !m.closed) m.close();
      }
      function choose() {
        if (!selected.length) return;
        var out = selected.map(function (id) { return items.filter(function (x) { return x.id === id; })[0]; }).filter(Boolean);
        finish(out.length ? out : null);
      }
      function syncFoot() {
        var n = selected.length;
        chooseBtn.disabled = !n;
        chooseBtn.textContent = multiple && n > 1 ? 'Выбрать (' + n + ')' : 'Выбрать';
        countEl.textContent = n ? (multiple ? 'Выбрано: ' + n : 'Выбран 1 файл') : (multiple ? 'Можно выбрать несколько' : 'Нажмите на файл, чтобы выбрать');
      }
      function renderGrid(highlightId) {
        gridWrap.replaceChildren();
        var list = C.filterItems(items, st);
        if (!items.filter(function (it) { return accept === 'any' || (accept === 'video') === C.isVideo(it); }).length) {
          gridWrap.appendChild(C.emptyState(A, {
            icon: accept === 'video' ? 'film' : 'images',
            title: accept === 'video' ? 'Видео пока нет' : accept === 'image' ? 'Фото пока нет' : 'Файлов пока нет',
            text: 'Загрузите с компьютера или телефона, файл сразу появится здесь. Можно перетащить его в это окно.',
            action: { text: accept === 'video' ? 'Загрузить видео' : 'Загрузить фото', onClick: function () { fileInput.click(); } }
          }));
          syncFoot();
          return;
        }
        if (!list.length) {
          gridWrap.appendChild(h('p', { class: 'adm-c-picker__none', text: 'Ничего не нашлось. Попробуйте другое слово.' }));
          syncFoot();
          return;
        }
        var grid = h('div', { class: 'adm-c-grid adm-c-grid--pick', role: 'listbox', 'aria-multiselectable': String(multiple), 'aria-label': 'Файлы медиатеки' });
        var cards = list.map(function (it) {
          var idx = selected.indexOf(it.id);
          var card = C.card(it, { order: multiple && idx !== -1 ? idx + 1 : 0 });
          var btn = card.querySelector('.adm-c-mcard__btn');
          btn.setAttribute('role', 'option');
          btn.setAttribute('aria-selected', String(idx !== -1));
          card.classList.toggle('is-selected', idx !== -1);
          if (it.id === highlightId) card.classList.add('is-new');
          btn.addEventListener('click', function () {
            var i = selected.indexOf(it.id);
            if (multiple) { if (i === -1) selected.push(it.id); else selected.splice(i, 1); }
            else selected = i === -1 ? [it.id] : [];
            renderGrid();
            var again = gridWrap.querySelector('.adm-c-mcard[data-id="' + String(it.id).replace(/["\\]/g, '\\$&') + '"] .adm-c-mcard__btn');
            if (again) again.focus({ preventScroll: true });
          });
          btn.addEventListener('dblclick', function () {
            if (!multiple) { selected = [it.id]; choose(); }
          });
          grid.appendChild(card);
          return card;
        });
        gridWrap.appendChild(grid);
        if (highlightId === undefined && C.motion() && !gridWrap.__shown) { C.cascade(cards); gridWrap.__shown = true; }
        syncFoot();
      }

      gridWrap.appendChild(C.skeleton(6));
      syncFoot();
      C.loadMedia(A).then(function (list) {
        items = list.slice();
        renderGrid();
      }).catch(function (e) {
        gridWrap.replaceChildren(C.emptyState(A, {
          icon: 'wifi-off', title: 'Не удалось открыть медиатеку',
          text: (e && e.message ? e.message + '. ' : '') + 'Можно загрузить новый файл кнопкой выше.',
          action: { text: 'Загрузить файл', onClick: function () { fileInput.click(); } }
        }));
      });
    });
  }

  function installPick(A) {
    A = A || window.Admin;
    if (!A) return;
    if (!A.media) A.media = {};
    if (A.media.pick && A.media.pick.__liluLibrary) return;
    var fallback = A.media.pick;
    var fn = function (opts) {
      try { return openPicker(A, opts); }
      catch (e) { console.error('[ЛиЛу] окно медиатеки', e); return fallback ? fallback.call(A.media, opts) : Promise.resolve(null); }
    };
    fn.__liluLibrary = true;
    A.media.pick = fn;
  }
  C.installPick = installPick;
  C.openPicker = function (opts) { return openPicker(window.Admin, opts); };

  C.whenAdmin(function (A) {
    A.view('media', {
      title: 'Медиатека',
      icon: 'images',
      group: 'settings',
      order: 10,
      mobileNav: true,
      render: function (container, ctx) { installPick(A); return renderMedia(A, container, ctx); }
    });
    installPick(A);
    C.on(A, 'ready', function () { installPick(A); });
    C.on(A, 'auth', function () { installPick(A); });
    document.addEventListener('DOMContentLoaded', function () { installPick(A); });
  });
})();
