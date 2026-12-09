/* =====================================================================
   ЛиЛу — эмуляция серверного API в браузере (демо-режим без PHP).
   Отвечает теми же JSON, что и api/*.php (docs/ARCHITECTURE.md, раздел 5),
   но хранит всё в IndexedDB этого браузера через Lilu.store:
     content, contentHistory, bookings, reviewsPending, media (+ файлы), settings.
   Пароль демо-режима: demo. Сессия — до закрытия вкладки (sessionStorage).
   ===================================================================== */
(function () {
  'use strict';
  var L = window.Lilu;
  if (!L) return;

  var SESSION_KEY = 'lilu-demo-auth';
  var DEMO_PASSWORD = 'demo';
  var memAuth = false;
  var chunks = {}; /* сборка загрузок частями: uploadId → [Blob] */

  /* ---------- служебное ---------- */
  function parse(endpoint) {
    var s = String(endpoint || ''), q = {}, i = s.indexOf('?');
    var path = (i === -1 ? s : s.slice(0, i)).replace(/^\.?\/?(\.\.\/)*(api\/)?/, '');
    if (i !== -1) s.slice(i + 1).split('&').forEach(function (kv) {
      if (!kv) return;
      var p = kv.split('=');
      try { q[decodeURIComponent(p[0])] = decodeURIComponent((p[1] || '').replace(/\+/g, ' ')); } catch (e) { q[p[0]] = p[1] || ''; }
    });
    return { path: path, query: q };
  }
  function authed() { try { return sessionStorage.getItem(SESSION_KEY) === '1'; } catch (e) { return memAuth; } }
  function setAuthed(v) { memAuth = !!v; try { if (v) sessionStorage.setItem(SESSION_KEY, '1'); else sessionStorage.removeItem(SESSION_KEY); } catch (e) {} }
  function fail(status, msg, extra) {
    var e = new Error(msg); e.status = status; e.data = Object.assign({ ok: false, error: msg }, extra || {});
    return Promise.reject(e);
  }
  function ok(obj) { return Promise.resolve(L.clone(Object.assign({ ok: true }, obj || {}))); }
  function guard() { return authed() ? null : fail(401, 'Сессия закончилась. Войдите снова.'); }
  function now() { return new Date().toISOString(); }
  function str(v, max) { v = v == null ? '' : String(v).replace(/<[^>]*>/g, '').trim(); return max ? v.slice(0, max) : v; }
  function digits(v) { return String(v || '').replace(/\D/g, ''); }
  function mask(token) { token = String(token || ''); return token ? '••••••••' + token.slice(-4) : ''; }
  function isMasked(v) { return typeof v === 'string' && v.indexOf('•') !== -1; }

  var DEFAULT_SETTINGS = {
    notify: {
      email: { enabled: false, to: '' },
      telegram: { enabled: false, token: '', chatId: '' },
      max: { enabled: false, token: '', chatId: '' }
    }
  };
  var STATUSES = ['new', 'confirmed', 'done', 'cancelled'];
  var STATUS_RU = { 'new': 'Новая', confirmed: 'Подтверждена', done: 'Выполнена', cancelled: 'Отменена' };

  function loadContent() {
    return L.store.get('content').then(function (saved) {
      var def = L.clone(window.LILU_DEFAULT || {});
      return saved ? L.merge(def, saved) : def;
    });
  }
  function normBooking(b) {
    b = Object.assign({}, b);
    if (STATUSES.indexOf(b.status) === -1) b.status = 'new';
    if (!b.consent && b.consentPd) b.consent = { docVersion: '', ip: 'демо', ua: (navigator.userAgent || '').slice(0, 160), at: b.createdAt || now() };
    ['name', 'phone', 'pet', 'breed', 'serviceId', 'serviceName', 'date', 'time', 'comment', 'note'].forEach(function (k) { if (b[k] == null) b[k] = ''; });
    b.consentPd = !!b.consentPd; b.consentAds = !!b.consentAds;
    return b;
  }
  function normPending(r) {
    r = Object.assign({}, r);
    if (r.status !== 'rejected') r.status = 'pending';
    r.rating = Math.max(1, Math.min(5, Number(r.rating) || 5));
    ['name', 'pet', 'text'].forEach(function (k) { if (r[k] == null) r[k] = ''; });
    return r;
  }
  function csvCell(v) {
    v = v == null ? '' : String(v);
    return /[";\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }
  function bookingsCsv(items) {
    var head = ['Дата заявки', 'Статус', 'Имя', 'Телефон', 'Питомец', 'Порода', 'Услуга', 'Желаемая дата', 'Время', 'Комментарий', 'Согласие на напоминания', 'Заметка'];
    var rows = items.map(function (b) {
      var created = b.createdAt ? new Date(b.createdAt) : null;
      var createdTxt = created && !isNaN(created) ? created.toLocaleString('ru-RU', { timeZone: L.config.tzName }) : '';
      return [createdTxt, STATUS_RU[b.status] || b.status, b.name, b.phone, b.pet, b.breed, b.serviceName || b.serviceId, b.date, b.time, b.comment, b.consentAds ? 'да' : 'нет', b.note];
    });
    return '﻿' + [head].concat(rows).map(function (r) { return r.map(csvCell).join(';'); }).join('\r\n');
  }
  function saveBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename || 'file'; a.style.display = 'none';
    document.body.appendChild(a); a.click();
    setTimeout(function () { a.remove(); URL.revokeObjectURL(url); }, 1500);
  }
  function exportData() {
    return Promise.all([loadContent(), L.store.list('bookings'), L.store.list('reviewsPending'), L.store.list('media')]).then(function (r) {
      return { content: r[0], bookings: r[1], reviewsPending: r[2], media: r[3], exportedAt: now(), demo: true };
    });
  }
  function today() { return L.time ? L.time.parts().iso : now().slice(0, 10); }

  /* ---------- маршруты ---------- */
  var routes = {};

  routes['auth.php'] = function (m, q, body) {
    var action = q.action || (body && body.action) || 'status';
    if (action === 'status') return ok({ authed: authed(), mustChangePassword: false, csrf: authed() ? 'demo' : undefined, demo: true });
    if (m !== 'POST') return fail(405, 'Метод не поддерживается');
    if (action === 'login') {
      var pass = String((body && body.password) || '').trim();
      if (!pass) return fail(422, 'Введите пароль.');
      if (pass !== DEMO_PASSWORD) return fail(401, 'Неверный пароль.');
      setAuthed(true);
      return ok({ authed: true, csrf: 'demo', mustChangePassword: false, demo: true });
    }
    if (action === 'logout') { setAuthed(false); return ok({}); }
    if (action === 'password') {
      var g = guard(); if (g) return g;
      if (String((body && body.next) || '').length < 8) return fail(422, 'Новый пароль должен быть не короче 8 символов.');
      return ok({ demo: true, message: 'В демо-режиме пароль не меняется: для входа по-прежнему подходит «demo».' });
    }
    return fail(400, 'Неизвестное действие');
  };

  routes['content.php'] = function (m, q, body) {
    var action = q.action || '';
    if (m === 'GET' && !action) return loadContent().then(function (c) { return ok({ content: c, updatedAt: (c.meta && c.meta.updatedAt) || null }); });
    var g = guard(); if (g) return g;
    if (m === 'GET' && action === 'history') {
      return L.store.list('contentHistory').then(function (h) {
        return ok({ items: h.map(function (x) { return { id: x.id, date: x.date, size: x.size }; }) });
      });
    }
    if (m === 'POST' && action === 'restore') {
      return L.store.list('contentHistory').then(function (h) {
        var it = h.filter(function (x) { return x.id === (body && body.id); })[0];
        if (!it) return fail(404, 'Эта версия не найдена.');
        return L.store.set('content', it.content).then(function () { return ok({ content: it.content }); });
      });
    }
    if (m === 'POST' && !action) {
      var c = body && body.content;
      if (!L.isObj(c)) return fail(422, 'Нет данных для сохранения.');
      var json = JSON.stringify(c);
      if (json.length > 3 * 1024 * 1024) return fail(413, 'Слишком большой объём данных (больше 3 МБ).');
      var updatedAt = now();
      c.meta = Object.assign({}, c.meta || {}, { updatedAt: updatedAt });
      return L.store.get('content').then(function (prev) {
        if (!prev) return null;
        return L.store.list('contentHistory').then(function (h) {
          h.unshift({ id: L.uid('v'), date: (prev.meta && prev.meta.updatedAt) || updatedAt, size: JSON.stringify(prev).length, content: prev });
          return L.store.set('contentHistory', h.slice(0, 30));
        });
      }).then(function () { return L.store.set('content', c); }).then(function () { return ok({ updatedAt: updatedAt }); });
    }
    return fail(400, 'Неизвестное действие');
  };

  routes['booking.php'] = function (m, q, body) {
    if (m !== 'POST') return fail(405, 'Метод не поддерживается');
    body = body || {};
    if (body.website) return ok({ id: L.uid('bk') }); /* ловушка для ботов */
    var fields = {};
    if (str(body.name).length < 2) fields.name = 'Укажите имя';
    if (digits(body.phone).length < 10) fields.phone = 'Укажите телефон полностью';
    if (body.consentPd !== true) fields.consentPd = 'Нужно согласие на обработку персональных данных';
    if (Object.keys(fields).length) return fail(422, 'Проверьте поля формы', { fields: fields });
    var item = normBooking({
      id: L.uid('bk'), createdAt: now(), status: 'new',
      name: str(body.name, 80), phone: str(body.phone, 40), pet: str(body.pet, 40), breed: str(body.breed, 120),
      serviceId: str(body.serviceId, 80), serviceName: str(body.serviceName, 160), date: str(body.date, 10), time: str(body.time, 5),
      comment: str(body.comment, 1000), consentPd: true, consentAds: !!body.consentAds, demo: true
    });
    return L.store.push('bookings', item).then(function () { return ok({ id: item.id }); });
  };

  routes['bookings.php'] = function (m, q, body) {
    var g = guard(); if (g) return g;
    if (m === 'GET') {
      return L.store.list('bookings').then(function (items) {
        items = items.map(normBooking);
        if (q.format === 'csv') return ok({ csv: bookingsCsv(items), filename: 'zayavki-lilu-' + today() + '.csv' });
        return ok({ items: items });
      });
    }
    body = body || {};
    return L.store.list('bookings').then(function (items) {
      var idx = -1;
      items.forEach(function (b, i) { if (b.id === body.id) idx = i; });
      if (idx === -1) return fail(404, 'Заявка не найдена. Возможно, её уже удалили.');
      if (body.action === 'delete') { items.splice(idx, 1); return L.store.set('bookings', items).then(function () { return ok({}); }); }
      if (body.action === 'update') {
        var b = items[idx];
        if (body.status != null) { if (STATUSES.indexOf(body.status) === -1) return fail(422, 'Неизвестный статус заявки.'); b.status = body.status; }
        if (body.note != null) b.note = str(body.note, 2000);
        b.updatedAt = now();
        items[idx] = b;
        return L.store.set('bookings', items).then(function () { return ok({ item: normBooking(b) }); });
      }
      return fail(400, 'Неизвестное действие');
    });
  };

  routes['review.php'] = function (m, q, body) {
    if (m !== 'POST') return fail(405, 'Метод не поддерживается');
    body = body || {};
    if (body.website) return ok({});
    var fields = {};
    if (str(body.name).length < 2) fields.name = 'Укажите имя';
    if (str(body.text).length < 10) fields.text = 'Напишите хотя бы пару предложений';
    if (body.consentPd !== true) fields.consentPd = 'Нужно согласие на обработку персональных данных';
    if (body.consentPublish !== true) fields.consentPublish = 'Нужно согласие на публикацию';
    if (Object.keys(fields).length) return fail(422, 'Проверьте поля формы', { fields: fields });
    var item = { id: L.uid('rv'), createdAt: now(), status: 'pending', name: str(body.name, 60), pet: str(body.pet, 80), text: str(body.text, 1000), rating: Math.max(1, Math.min(5, Number(body.rating) || 5)), demo: true };
    return L.store.push('reviewsPending', item).then(function () { return ok({}); });
  };

  routes['reviews.php'] = function (m, q, body) {
    var g = guard(); if (g) return g;
    if (m === 'GET') {
      return L.store.list('reviewsPending').then(function (items) {
        return ok({ items: items.map(normPending).filter(function (r) { return r.status === 'pending'; }) });
      });
    }
    body = body || {};
    return L.store.list('reviewsPending').then(function (items) {
      var idx = -1;
      items.forEach(function (r, i) { if (r.id === body.id) idx = i; });
      if (idx === -1) return fail(404, 'Отзыв не найден. Возможно, его уже обработали.');
      var r = normPending(items[idx]);
      items.splice(idx, 1);
      return L.store.set('reviewsPending', items).then(function () {
        if (body.action === 'approve') {
          return ok({ review: { id: L.uid('r'), name: r.name, pet: r.pet, text: r.text, rating: r.rating, date: (r.createdAt || now()).slice(0, 10) } });
        }
        if (body.action === 'reject' || body.action === 'delete') return ok({});
        return fail(400, 'Неизвестное действие');
      });
    });
  };

  routes['media.php'] = function (m, q, body) {
    var g = guard(); if (g) return g;
    if (m === 'GET') return L.store.list('media').then(function (items) { return ok({ items: items }); });
    body = body || {};
    return L.store.list('media').then(function (items) {
      var idx = -1;
      items.forEach(function (it, i) { if (it.id === body.id) idx = i; });
      if (idx === -1) return fail(404, 'Файл не найден.');
      var it = items[idx];
      if (body.action === 'delete') {
        items.splice(idx, 1);
        var dels = [it.url, it.thumb].filter(function (u) { return /^idb:/.test(u || ''); }).map(function (u) { return L.store.delBlob(u.slice(4)); });
        return Promise.all(dels).catch(function () {}).then(function () { return L.store.set('media', items); }).then(function () { return ok({}); });
      }
      if (body.action === 'update') {
        if (body.alt != null) it.alt = str(body.alt, 300);
        items[idx] = it;
        return L.store.set('media', items).then(function () { return ok({ item: it }); });
      }
      return fail(400, 'Неизвестное действие');
    });
  };

  routes['upload.php'] = function (m, q, body) {
    var g = guard(); if (g) return g;
    if (m !== 'POST' || !(body instanceof FormData)) return fail(400, 'Ожидается файл');
    var id = String(body.get('uploadId') || L.uid('up')), index = +body.get('index') || 0, total = +body.get('total') || 1;
    var part = body.get('chunk');
    if (!(part instanceof Blob)) return fail(400, 'Нет файла');
    (chunks[id] = chunks[id] || [])[index] = part;
    if (chunks[id].filter(Boolean).length < total) return ok({ done: false });
    var type = String(body.get('type') || part.type || '');
    var blob = new Blob(chunks[id], { type: type });
    delete chunks[id];
    return api.storeFile({ blob: blob, name: String(body.get('name') || 'file'), type: type, width: +body.get('width') || 0, height: +body.get('height') || 0 })
      .then(function (item) { return ok({ done: true, item: item }); });
  };

  routes['settings.php'] = function (m, q, body) {
    var g = guard(); if (g) return g;
    return L.store.get('settings').then(function (s) {
      s = L.merge(L.clone(DEFAULT_SETTINGS), s || {});
      if (m === 'GET') {
        var out = L.clone(s);
        out.notify.telegram.token = mask(s.notify.telegram.token);
        out.notify.max.token = mask(s.notify.max.token);
        return ok({ settings: out, demo: true });
      }
      body = body || {};
      if (body.action === 'save') {
        var inc = (body.settings && body.settings.notify) || {};
        ['email', 'telegram', 'max'].forEach(function (ch) {
          var src = inc[ch]; if (!src) return;
          Object.keys(src).forEach(function (k) {
            if (k === 'token' && isMasked(src[k])) return;
            s.notify[ch][k] = k === 'enabled' ? !!src[k] : str(src[k], 300);
          });
        });
        return L.store.set('settings', s).then(function () { return ok({}); });
      }
      if (body.action === 'test') {
        return ok({ demo: true, message: 'В демо-режиме сообщения не отправляются. Проверка сработает на хостинге с PHP.' });
      }
      return fail(400, 'Неизвестное действие');
    });
  };

  routes['backup.php'] = function (m, q, body) {
    var g = guard(); if (g) return g;
    if (m === 'GET') return exportData().then(function (d) { return ok({ data: d }); });
    body = body || {};
    if (body.action === 'import') {
      var d = body.data || {};
      if (!L.isObj(d.content)) return fail(422, 'В файле нет данных сайта. Выберите файл резервной копии ЛиЛу.');
      var ops = [L.store.set('content', d.content)];
      if (Array.isArray(d.bookings)) ops.push(L.store.set('bookings', d.bookings));
      if (Array.isArray(d.reviewsPending)) ops.push(L.store.set('reviewsPending', d.reviewsPending));
      if (Array.isArray(d.media)) ops.push(L.store.set('media', d.media));
      return Promise.all(ops).then(function () { return ok({}); });
    }
    return fail(400, 'Неизвестное действие');
  };

  /* ---------- публичный интерфейс ---------- */
  var api = window.AdminDemoAPI = {
    password: DEMO_PASSWORD,
    request: function (method, endpoint, body) {
      method = String(method || 'GET').toUpperCase();
      var p = parse(endpoint), h = routes[p.path];
      if (!h) return fail(404, 'Неизвестный адрес: ' + p.path);
      return L.sleep(90 + Math.random() * 160).then(function () { return h(method, p.query, body); });
    },
    /* Сохраняет подготовленный файл {blob, name, type, width, height, thumbBlob?} → MediaItem */
    storeFile: function (p) {
      var isImg = /^image\//.test(p.type || (p.blob && p.blob.type) || '');
      return L.store.putBlob(p.blob).then(function (bid) {
        return (p.thumbBlob ? L.store.putBlob(p.thumbBlob) : Promise.resolve(null)).then(function (tid) {
          var item = {
            id: L.uid('m'), url: 'idb:' + bid, thumb: tid ? 'idb:' + tid : (isImg ? 'idb:' + bid : ''),
            type: isImg ? 'image' : 'video', mime: p.type || p.blob.type || '', size: p.blob.size,
            width: p.width || 0, height: p.height || 0, name: p.name || 'file', alt: '', createdAt: now(), demo: true
          };
          return L.store.push('media', item);
        });
      });
    },
    /* Скачивание «файлов» API: заявки CSV и резервная копия */
    download: function (endpoint, filename) {
      var p = parse(endpoint);
      if (!authed()) return fail(401, 'Сессия закончилась. Войдите снова.');
      if (p.path === 'bookings.php') {
        return L.store.list('bookings').then(function (items) {
          saveBlob(new Blob([bookingsCsv(items.map(normBooking))], { type: 'text/csv;charset=utf-8' }), filename || ('zayavki-lilu-' + today() + '.csv'));
          return true;
        });
      }
      if (p.path === 'backup.php') {
        return exportData().then(function (d) {
          saveBlob(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }), filename || ('lilu-backup-' + today() + '.json'));
          return true;
        });
      }
      return fail(404, 'Этот файл нельзя скачать в демо-режиме.');
    },
    exportData: exportData,
    bookingsCsv: bookingsCsv,
    /* Полный сброс демо-данных этого браузера */
    reset: function () {
      return L.store.list('media').then(function (items) {
        var dels = [];
        items.forEach(function (it) { [it.url, it.thumb].forEach(function (u) { if (/^idb:/.test(u || '')) dels.push(L.store.delBlob(u.slice(4))); }); });
        return Promise.all(dels).catch(function () {});
      }).then(function () {
        return Promise.all(['content', 'contentHistory', 'bookings', 'reviewsPending', 'media', 'settings'].map(function (k) { return L.store.del(k); }));
      }).then(function () { return true; });
    }
  };
})();
