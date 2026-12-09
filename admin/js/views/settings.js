/* =====================================================================
   ЛиЛу — админка: «Настройки»
   Пароль, уведомления о заявках (почта, Telegram, MAX), резервные
   копии и история версий контента, сброс демо-данных.
   API: auth.php?action=password, settings.php, backup.php, content.php?action=history|restore
   ===================================================================== */
(function () {
  'use strict';
  var A = window.Admin, L = window.Lilu;
  if (!A || !L || typeof A.view !== 'function') { if (window.console) console.warn('[ЛиЛу] views/settings.js: нет window.Admin'); return; }
  var h = L.h;
  var MASK = '•';

  /* ---------- помощники ---------- */
  function toast(msg, type) { if (A.ui && A.ui.toast) A.ui.toast(msg, type || 'info'); else L.ui.toast(msg, { type: type || 'info' }); }
  function ask(o) { return (A.ui && A.ui.confirm) ? A.ui.confirm(o) : Promise.resolve(window.confirm((o.title || '') + '\n\n' + (o.text || ''))); }
  function btn(label, icon, cls, onClick, attrs) {
    var b = h('button', Object.assign({ type: 'button', class: 'btn ' + (cls || 'btn--ghost btn--sm') }, attrs || {}));
    b.innerHTML = (icon ? L.icon(icon) : '') + '<span>' + L.esc(label) + '</span>';
    if (onClick) b.addEventListener('click', onClick);
    return b;
  }
  function busy(b, on, text) {
    if (!b) return;
    if (on) { b.dataset.label = b.querySelector('span') ? b.querySelector('span').textContent : ''; b.disabled = true; b.classList.add('is-busy'); if (text && b.querySelector('span')) b.querySelector('span').textContent = text; }
    else { b.disabled = false; b.classList.remove('is-busy'); if (b.dataset.label && b.querySelector('span')) b.querySelector('span').textContent = b.dataset.label; }
  }
  function page(root, o) {
    if (A.ui && A.ui.page) { var pg = A.ui.page(o); root.appendChild(pg.el); return pg; }
    var body = h('div', { class: 'vb-page__body' });
    var el = h('div', { class: 'vb-page' },
      h('header', { class: 'vb-page__head' },
        h('div', null, h('h1', { class: 'vb-page__title', text: o.title }), o.lead ? h('p', { class: 'vb-page__lead', text: o.lead }) : null),
        h('div', { class: 'vb-page__actions' }, o.actions || [])),
      body);
    root.appendChild(el);
    return { el: el, body: body };
  }
  var uidN = 0;
  function fid(name) { uidN++; return 'vb-set-' + name + '-' + uidN; }
  function card(title, icon, lead, extraClass) {
    if (A.fields && typeof A.fields.group === 'function') {
      var sec = A.fields.group({ title: title, icon: icon, hint: lead, className: 'vb-set' + (extraClass ? ' ' + extraClass : '') });
      return { el: sec, body: sec.body || sec };
    }
    var body = h('div', { class: 'vb-card__body' });
    var el = h('section', { class: 'vb-card vb-set' },
      h('header', { class: 'vb-card__head' },
        h('span', { class: 'vb-card__icon', html: L.icon(icon) }),
        h('div', null, h('h2', { class: 'vb-card__title', text: title }), lead ? h('p', { class: 'vb-card__lead', text: lead }) : null)),
      body);
    return { el: el, body: body };
  }
  function input(label, opts) {
    opts = opts || {};
    var id = fid(opts.name || 'f');
    var inp = h('input', { class: 'input', id: id, type: opts.type || 'text', placeholder: opts.placeholder || '', autocomplete: opts.autocomplete || 'off', inputmode: opts.inputmode || null, spellcheck: 'false' });
    if (opts.value != null) inp.value = opts.value;
    var hint = opts.hint ? h('span', { class: 'field__hint', text: opts.hint }) : null;
    var err = h('span', { class: 'field__error', 'aria-live': 'polite' });
    var inner = inp;
    if (opts.reveal) {
      var eye = h('button', { type: 'button', class: 'vb-reveal', 'aria-label': 'Показать', 'aria-pressed': 'false', html: L.icon('eye') });
      eye.addEventListener('click', function () {
        var show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        eye.setAttribute('aria-pressed', String(show));
        eye.setAttribute('aria-label', show ? 'Скрыть' : 'Показать');
        eye.innerHTML = L.icon(show ? 'eye-off' : 'eye');
      });
      inner = h('div', { class: 'vb-reveal-wrap' }, inp, eye);
    }
    var el = h('div', { class: 'field' }, h('label', { class: 'field__label', for: id, text: label }), inner, hint, err);
    return { el: el, input: inp, error: function (msg) { err.textContent = msg || ''; el.classList.toggle('is-invalid', !!msg); if (msg) inp.setAttribute('aria-invalid', 'true'); else inp.removeAttribute('aria-invalid'); } };
  }
  function switchEl(label, hint, checked, onChange) {
    var inp = h('input', { type: 'checkbox', role: 'switch', class: 'vb-switch__input' });
    inp.checked = !!checked;
    if (onChange) inp.addEventListener('change', function () { onChange(inp.checked); });
    var el = h('label', { class: 'vb-switch' }, inp, h('span', { class: 'vb-switch__track', 'aria-hidden': 'true' }, h('span', { class: 'vb-switch__thumb' })),
      h('span', { class: 'vb-switch__text' }, h('span', { class: 'vb-switch__label', text: label }), hint ? h('span', { class: 'vb-switch__hint', text: hint }) : null));
    return { el: el, input: inp };
  }
  function steps(summary, list, warn) {
    var ol = h('ol', { class: 'vb-steps' });
    list.forEach(function (s) { ol.appendChild(h('li', { html: s })); });
    return h('details', { class: 'vb-howto' }, h('summary', { html: L.icon('circle-help') + '<span>' + L.esc(summary) + '</span>' }), ol, warn ? h('p', { class: 'vb-note vb-note--warn', html: L.icon('triangle-alert') + '<span>' + warn + '</span>' }) : null);
  }
  function download(name, text, type) {
    var blob = new Blob([text], { type: type || 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = h('a', { href: url, download: name, style: { display: 'none' } });
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
  }
  function fmtDate(v) {
    var d = typeof v === 'number' ? new Date(v < 1e12 ? v * 1000 : v) : new Date(v);
    if (isNaN(d)) return String(v || '');
    try { return d.toLocaleString('ru-RU', { timeZone: L.config.tzName, day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return d.toLocaleString('ru-RU'); }
  }
  function fmtSize(b) { b = Number(b) || 0; return b < 1024 ? b + ' Б' : (b < 1048576 ? (b / 1024).toFixed(1).replace('.', ',') + ' КБ' : (b / 1048576).toFixed(1).replace('.', ',') + ' МБ'); }
  function strength(pw) {
    var s = 0;
    if (pw.length >= 8) s++;
    if (pw.length >= 12) s++;
    if (/[a-zа-яё]/.test(pw) && /[A-ZА-ЯЁ]/.test(pw)) s++;
    if (/\d/.test(pw)) s++;
    if (/[^\wа-яё]/i.test(pw)) s++;
    if (/^(.)\1+$/.test(pw) || /^(12345678|password|qwerty|lilu2026|йцукен)/i.test(pw)) s = 0;
    var lvl = pw.length < 8 ? 0 : s <= 2 ? 1 : s <= 3 ? 2 : 3;
    return { level: lvl, label: ['Слишком короткий', 'Слабый', 'Неплохой', 'Надёжный'][lvl] };
  }

  /* ---------- экран ---------- */
  A.view('settings', {
    title: 'Настройки',
    icon: 'settings',
    group: 'settings',
    order: 999,
    render: function (root) {
      var demo = A.mode === 'demo';
      var pg = page(root, {
        title: 'Настройки',
        lead: 'Пароль, уведомления о новых заявках и резервные копии сайта.'
      });
      var wrap = h('div', { class: 'vb-settings' });
      pg.body.appendChild(wrap);

      /* ===== Демо-режим ===== */
      if (demo) {
        var d = card('Демо-режим', 'monitor', 'Сейчас админ-панель работает без сервера: изменения, заявки, отзывы и файлы хранятся только в этом браузере.', 'vb-set--demo');
        d.body.appendChild(h('p', { class: 'vb-muted', text: 'После установки сайта на хостинг с PHP данные будут храниться на сервере, а вход будет по вашему паролю. Демо-данные можно удалить, чтобы начать показ с чистого листа.' }));
        var resetBtn = btn('Сбросить демо-данные', 'rotate-ccw', 'btn--ghost btn--sm vb-btn-danger', function () {
          ask({ title: 'Сбросить демо-данные?', text: 'Удалятся изменения контента, заявки, отзывы на модерации, загруженные файлы и настройки в этом браузере. Сайт вернётся к исходному виду.', ok: 'Сбросить', cancel: 'Отмена', danger: true }).then(function (yes) {
            if (!yes) return;
            busy(resetBtn, true, 'Сбрасываем…');
            var wipe = (window.AdminDemoAPI && window.AdminDemoAPI.reset) ? window.AdminDemoAPI.reset() : L.store.list('media').then(function (media) {
              return Promise.all(media.map(function (m) {
                return Promise.all([m && m.url, m && m.thumb].map(function (u) { u = String(u || ''); return /^idb:/.test(u) ? L.store.delBlob(u.slice(4)).catch(function () {}) : null; }));
              }));
            }).catch(function () {}).then(function () {
              return Promise.all(['content', 'contentHistory', 'bookings', 'reviewsPending', 'media', 'settings'].map(function (k) { return L.store.del(k).catch(function () {}); }));
            });
            Promise.resolve(wipe).catch(function () {}).then(function () {
              try { Object.keys(localStorage).forEach(function (k) { if (/^lilu[:\-_]?(admin|draft|demo)/i.test(k)) localStorage.removeItem(k); }); } catch (e) {}
              toast('Демо-данные сброшены. Перезагружаем страницу…', 'success');
              setTimeout(function () { location.reload(); }, 900);
            });
          });
        });
        d.body.appendChild(h('div', { class: 'vb-set__actions' }, resetBtn));
        wrap.appendChild(d.el);
      }

      /* ===== Пароль ===== */
      (function () {
        var c = card('Пароль', 'key-round', demo ? 'В демо-режиме пароль всегда «demo». На хостинге вы зададите свой.' : 'Используйте пароль, который не подходит больше ни к одному сайту.');
        var cur = input('Текущий пароль', { type: 'password', autocomplete: 'current-password', reveal: true, name: 'cur' });
        var nxt = input('Новый пароль', { type: 'password', autocomplete: 'new-password', reveal: true, name: 'new', hint: 'Не короче 8 символов. Надёжнее всего фраза из нескольких слов с цифрами.' });
        var rep = input('Повторите новый пароль', { type: 'password', autocomplete: 'new-password', reveal: true, name: 'rep' });
        var meterBar = h('span', { class: 'vb-meter__bar' });
        var meterLabel = h('span', { class: 'vb-meter__label', 'aria-live': 'polite' });
        var meter = h('div', { class: 'vb-meter', 'data-level': '0' }, h('span', { class: 'vb-meter__track' }, meterBar), meterLabel);
        nxt.input.addEventListener('input', function () {
          var s = strength(nxt.input.value);
          meter.setAttribute('data-level', String(nxt.input.value ? s.level : 0));
          meterLabel.textContent = nxt.input.value ? s.label : '';
          nxt.error(''); if (rep.input.value) rep.error('');
        });
        var submit = btn('Сменить пароль', 'lock', 'btn--primary btn--sm');
        var form = h('form', { class: 'vb-set__form', novalidate: '' }, cur.el, nxt.el, meter, rep.el, h('div', { class: 'vb-set__actions' }, submit));
        submit.type = 'submit';
        if (demo) { [cur, nxt, rep].forEach(function (f) { f.input.disabled = true; }); submit.disabled = true; }
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var ok = true;
          cur.error(''); nxt.error(''); rep.error('');
          if (!cur.input.value) { cur.error('Введите текущий пароль'); ok = false; }
          if (nxt.input.value.length < 8) { nxt.error('Новый пароль должен быть не короче 8 символов'); ok = false; }
          else if (strength(nxt.input.value).level === 0) { nxt.error('Этот пароль слишком простой. Придумайте другой.'); ok = false; }
          else if (nxt.input.value === cur.input.value) { nxt.error('Новый пароль совпадает с текущим'); ok = false; }
          if (rep.input.value !== nxt.input.value) { rep.error('Пароли не совпадают'); ok = false; }
          if (!ok) { var bad = form.querySelector('[aria-invalid="true"]'); if (bad) bad.focus(); return; }
          busy(submit, true, 'Сохраняем…');
          A.api('POST', 'auth.php?action=password', { current: cur.input.value, next: nxt.input.value }).then(function () {
            toast('Пароль изменён', 'success');
            form.reset(); meter.setAttribute('data-level', '0'); meterLabel.textContent = '';
            if (A.user) A.user.mustChangePassword = false;
            A.emit && A.emit('auth', { passwordChanged: true });
          }, function (err) {
            var msg = err && err.message ? err.message : 'Не получилось сменить пароль';
            if (err && (err.status === 401 || err.status === 403) && /парол/i.test(msg)) cur.error(msg); else toast(msg, 'error');
          }).then(function () { busy(submit, false); });
        });
        c.body.appendChild(form);
        wrap.appendChild(c.el);
      })();

      /* ===== Уведомления ===== */
      (function () {
        var c = card('Уведомления о заявках', 'bell-ring', 'Куда отправлять сообщение, когда клиент записывается через сайт. Заявка в любом случае сохраняется в разделе «Заявки».');
        if (demo) c.body.appendChild(h('p', { class: 'vb-note', html: L.icon('info') + '<span>В демо-режиме сообщения не отправляются: настройки сохраняются в браузере, чтобы показать, как это работает.</span>' }));
        var loading = h('div', { class: 'vb-skel vb-skel--card', 'aria-hidden': 'true' }, h('span', { class: 'vb-skel__line w40' }), h('span', { class: 'vb-skel__line w90' }), h('span', { class: 'vb-skel__line w70' }));
        c.body.appendChild(loading);
        wrap.appendChild(c.el);

        var ui = {};
        function channel(key, title, icon, fields, help) {
          var box = h('div', { class: 'vb-chan', 'data-channel': key });
          var sw = switchEl(title, null, false, function (v) { box.classList.toggle('is-on', v); });
          var body = h('div', { class: 'vb-chan__body' });
          fields.forEach(function (f) { body.appendChild(f.el); });
          if (help) body.appendChild(help);
          var test = btn('Отправить тестовое сообщение', 'send', 'btn--ghost btn--sm', function () { sendTest(key, test); });
          body.appendChild(h('div', { class: 'vb-set__actions' }, test));
          box.appendChild(h('div', { class: 'vb-chan__head' }, h('span', { class: 'vb-chan__icon', html: L.icon(icon) }), sw.el));
          box.appendChild(body);
          ui[key] = { box: box, sw: sw, test: test };
          return box;
        }
        var emailTo = input('Адрес для заявок', { type: 'email', name: 'mail', placeholder: 'name@mail.ru', autocomplete: 'email', hint: 'Письма иногда попадают в «Спам». Если так случится, отметьте письмо как «Не спам».' });
        var tgToken = input('Токен бота', { type: 'password', name: 'tgt', placeholder: '123456789:AA…', reveal: true });
        var tgChat = input('Chat ID', { name: 'tgc', placeholder: 'Например: 123456789', inputmode: 'numeric' });
        var mxToken = input('Токен бота', { type: 'password', name: 'mxt', placeholder: 'Токен из кабинета MAX', reveal: true });
        var mxChat = input('Chat ID', { name: 'mxc', placeholder: 'Например: 72315495875479', inputmode: 'numeric' });
        var tgHelp = steps('Как подключить Telegram', [
          'Откройте в Telegram бота <b>@BotFather</b>, отправьте команду <b>/newbot</b> и придумайте имя бота.',
          'BotFather пришлёт токен: длинную строку с двоеточием. Скопируйте её в поле «Токен бота».',
          'Найдите своего нового бота и напишите ему любое сообщение.',
          'Откройте в браузере <b>https://api.telegram.org/bot<i>ТОКЕН</i>/getUpdates</b>, подставив свой токен. Число после <b>"chat":{"id":</b> — это Chat ID.',
          'Сохраните настройки и нажмите «Отправить тестовое сообщение».'
        ], 'Telegram в России с 2026 года работает с ограничениями, поэтому сообщения от сайта могут не доходить. Подключите ещё почту или MAX. В Telegram приходит только короткое уведомление без имени и телефона клиента (это зарубежный сервис), полные данные — в разделе «Заявки».');
        var mxHelp = steps('Как подключить MAX', [
          'Создайте бота в кабинете MAX для бизнеса. Для ИП нужна проверка через Госуслуги.',
          'Скопируйте токен бота в поле «Токен бота».',
          'Напишите своему боту из личного аккаунта MAX.',
          'Откройте диалог с ботом в веб-версии MAX: число в адресе страницы после <b>web.max.ru/</b> — это Chat ID.',
          'Сохраните настройки и нажмите «Отправить тестовое сообщение».'
        ]);
        var chans = h('div', { class: 'vb-chans' },
          channel('email', 'Почта', 'mail', [emailTo]),
          channel('max', 'MAX', 'message-circle', [mxToken, mxChat], mxHelp),
          channel('telegram', 'Telegram', 'telegram', [tgToken, tgChat], tgHelp));
        var saveBtn = btn('Сохранить уведомления', 'save', 'btn--primary btn--sm');
        var dirty = false;
        chans.addEventListener('input', function () { dirty = true; });
        chans.addEventListener('change', function () { dirty = true; });

        function fill(n) {
          n = n || {};
          var e = n.email || {}, t = n.telegram || {}, m = n.max || {};
          ui.email.sw.input.checked = !!e.enabled; emailTo.input.value = e.to || '';
          ui.telegram.sw.input.checked = !!t.enabled; tgToken.input.value = t.token || ''; tgChat.input.value = t.chatId || '';
          ui.max.sw.input.checked = !!m.enabled; mxToken.input.value = m.token || ''; mxChat.input.value = m.chatId || '';
          ['email', 'telegram', 'max'].forEach(function (k) { ui[k].box.classList.toggle('is-on', ui[k].sw.input.checked); });
          dirty = false;
        }
        function collect() {
          return { notify: {
            email: { enabled: ui.email.sw.input.checked, to: emailTo.input.value.trim() },
            telegram: { enabled: ui.telegram.sw.input.checked, token: tgToken.input.value.trim(), chatId: tgChat.input.value.trim() },
            max: { enabled: ui.max.sw.input.checked, token: mxToken.input.value.trim(), chatId: mxChat.input.value.trim() }
          } };
        }
        function validate() {
          var s = collect().notify, ok = true;
          emailTo.error(''); tgToken.error(''); tgChat.error(''); mxToken.error(''); mxChat.error('');
          if (s.email.enabled && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email.to)) { emailTo.error('Укажите адрес почты, например name@mail.ru'); ok = false; }
          if (s.telegram.enabled) {
            if (!s.telegram.token) { tgToken.error('Вставьте токен от @BotFather'); ok = false; }
            else if (s.telegram.token.indexOf(MASK) === -1 && !/^\d+:[\w-]{20,}$/.test(s.telegram.token)) { tgToken.error('Токен выглядит так: 123456789:AA… Проверьте, что скопировали его целиком.'); ok = false; }
            if (!/^-?\d+$/.test(s.telegram.chatId)) { tgChat.error('Chat ID — это число, например 123456789'); ok = false; }
          }
          if (s.max.enabled) {
            if (!s.max.token) { mxToken.error('Вставьте токен бота MAX'); ok = false; }
            if (!/^-?\d+$/.test(s.max.chatId)) { mxChat.error('Chat ID — это число из адреса диалога'); ok = false; }
          }
          if (!ok) { var bad = chans.querySelector('[aria-invalid="true"]'); if (bad) bad.focus(); }
          return ok;
        }
        function save() {
          if (!validate()) return Promise.reject(new Error('invalid'));
          busy(saveBtn, true, 'Сохраняем…');
          return A.api('POST', 'settings.php', { action: 'save', settings: collect() }).then(function () {
            dirty = false; toast('Настройки уведомлений сохранены', 'success');
            return A.api('GET', 'settings.php').then(function (j) { fill(j && j.settings && j.settings.notify); }, function () {});
          }, function (e) { toast(e && e.message ? e.message : 'Не получилось сохранить настройки', 'error'); throw e; })
            .then(function (v) { busy(saveBtn, false); return v; }, function (e) { busy(saveBtn, false); throw e; });
        }
        function sendTest(key, b) {
          var before = dirty ? save() : Promise.resolve();
          before.then(function () {
            if (!ui[key].sw.input.checked) { toast('Сначала включите этот способ и сохраните настройки', 'info'); return; }
            busy(b, true, 'Отправляем…');
            return A.api('POST', 'settings.php', { action: 'test', channel: key }).then(function (j) {
              toast((j && j.message) || 'Тестовое сообщение отправлено. Проверьте, пришло ли оно.', 'success');
            }, function (e) {
              toast(e && e.message ? e.message : 'Сообщение не отправилось. Проверьте токен и Chat ID.', 'error');
            }).then(function () { busy(b, false); });
          }, function () {});
        }
        saveBtn.addEventListener('click', function () { save().catch(function () {}); });

        A.api('GET', 'settings.php').then(function (j) {
          loading.remove();
          c.body.appendChild(chans);
          c.body.appendChild(h('div', { class: 'vb-set__actions vb-set__actions--main' }, saveBtn));
          fill(j && j.settings && j.settings.notify);
        }, function (e) {
          loading.remove();
          c.body.appendChild(h('div', { class: 'vb-empty vb-empty--error vb-empty--small' },
            h('div', { class: 'vb-empty__icon', html: L.icon('wifi-off', { size: 'lg' }) }),
            h('h3', { class: 'vb-empty__title', text: 'Не удалось загрузить настройки' }),
            h('p', { class: 'vb-empty__text', text: (e && e.message ? e.message + '. ' : '') + 'Обновите страницу или попробуйте позже.' })));
        });
      })();

      /* ===== Резервные копии ===== */
      (function () {
        var c = card('Резервные копии', 'archive', 'Скачивайте копию раз в месяц: в ней тексты, цены, заявки и список файлов. Сами фото и видео лежат в папке uploads на хостинге.');
        var dl = btn('Скачать резервную копию', 'download', 'btn--primary btn--sm', function () {
          var name = 'lilu-backup-' + L.time.parts().iso + '.json';
          if (typeof A.download === 'function') {
            busy(dl, true, 'Готовим файл…');
            Promise.resolve(A.download('backup.php', name)).then(function (ok) { if (ok !== false) toast('Резервная копия скачивается', 'success'); }).then(function () { busy(dl, false); }, function () { busy(dl, false); });
            return;
          }
          if (!demo) {
            var a = h('a', { href: L.config.apiBase + 'backup.php', download: name, style: { display: 'none' } });
            document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 1000);
            toast('Резервная копия скачивается', 'success');
            return;
          }
          busy(dl, true, 'Готовим файл…');
          if (window.AdminDemoAPI && window.AdminDemoAPI.download) {
            window.AdminDemoAPI.download('backup.php', name).then(function () { toast('Резервная копия скачана', 'success'); }, function (e) { toast(e && e.message ? e.message : 'Не получилось подготовить копию', 'error'); }).then(function () { busy(dl, false); });
            return;
          }
          A.api('GET', 'backup.php').then(function (j) {
            var data = (j && (j.data || j.backup)) || j || {};
            if (data.ok !== undefined && data.content === undefined && j.content !== undefined) data = j;
            var out = Object.assign({}, data); delete out.ok;
            if (!out.exportedAt) out.exportedAt = new Date().toISOString();
            download(name, JSON.stringify(out, null, 2));
            toast('Резервная копия скачана', 'success');
          }, function (e) { toast(e && e.message ? e.message : 'Не получилось подготовить копию', 'error'); }).then(function () { busy(dl, false); });
        });
        var file = h('input', { type: 'file', accept: 'application/json,.json', class: 'visually-hidden', id: fid('restore') });
        var up = btn('Восстановить из файла', 'upload', 'btn--ghost btn--sm', function () { file.click(); });
        file.addEventListener('change', function () {
          var f = file.files && file.files[0];
          file.value = '';
          if (!f) return;
          var reader = new FileReader();
          reader.onload = function () {
            var data;
            try { data = JSON.parse(String(reader.result || '')); } catch (e) { toast('Это не файл резервной копии: не удалось прочитать JSON', 'error'); return; }
            if (!data || typeof data !== 'object' || !data.content || typeof data.content !== 'object') { toast('В файле нет контента сайта. Выберите файл lilu-backup-….json', 'error'); return; }
            var when = data.exportedAt ? fmtDate(data.exportedAt) : 'неизвестной даты';
            ask({ title: 'Восстановить копию от ' + when + '?', text: 'Тексты, цены, заявки и отзывы на модерации заменятся данными из файла. Текущее состояние лучше сначала скачать.', ok: 'Восстановить', cancel: 'Отмена', danger: true }).then(function (yes) {
              if (!yes) return;
              busy(up, true, 'Восстанавливаем…');
              A.api('POST', 'backup.php', { action: 'import', data: data }).then(function () {
                toast('Данные восстановлены. Перезагружаем админ-панель…', 'success');
                setTimeout(function () { location.reload(); }, 1100);
              }, function (e) { busy(up, false); toast(e && e.message ? e.message : 'Не получилось восстановить копию', 'error'); });
            });
          };
          reader.onerror = function () { toast('Не удалось прочитать файл', 'error'); };
          reader.readAsText(f);
        });
        c.body.appendChild(h('div', { class: 'vb-set__actions' }, dl, up, file));

        /* история версий */
        var hist = h('div', { class: 'vb-history' });
        var histHead = h('h3', { class: 'vb-history__title', text: 'История версий' });
        var histLead = h('p', { class: 'vb-muted vb-history__lead', text: 'Каждое сохранение оставляет копию прежней версии. Если что-то пошло не так, верните нужную.' });
        var histList = h('ol', { class: 'vb-history__list', role: 'list' });
        hist.appendChild(histHead); hist.appendChild(histLead); hist.appendChild(histList);
        c.body.appendChild(hist);
        function loadHistory() {
          histList.innerHTML = '';
          histList.appendChild(h('li', { class: 'vb-skel vb-skel--row', 'aria-hidden': 'true' }, h('span', { class: 'vb-skel__line w55' })));
          A.api('GET', 'content.php?action=history').then(function (j) {
            var list = (j && (j.items || j.history)) || [];
            histList.innerHTML = '';
            if (!list.length) { histList.appendChild(h('li', { class: 'vb-history__empty', text: 'Пока нет сохранённых версий. Они появятся после первого сохранения.' })); return; }
            list.slice(0, 30).forEach(function (it, i) {
              var li = h('li', { class: 'vb-history__item' },
                h('span', { class: 'vb-history__dot', 'aria-hidden': 'true' }),
                h('span', { class: 'vb-history__date', text: fmtDate(it.date || it.createdAt || it.id) }),
                it.size ? h('span', { class: 'vb-history__size vb-muted num', text: fmtSize(it.size) }) : null);
              var rb = btn('Вернуть эту версию', 'history', 'btn--ghost btn--sm', function () { restore(it, rb); });
              li.appendChild(rb);
              if (i === 0) li.classList.add('is-latest');
              histList.appendChild(li);
            });
          }, function () {
            histList.innerHTML = '';
            histList.appendChild(h('li', { class: 'vb-history__empty', text: demo ? 'В демо-режиме история версий не ведётся.' : 'Не удалось загрузить историю версий.' }));
          });
        }
        function restore(it, b) {
          ask({ title: 'Вернуть версию от ' + fmtDate(it.date || it.createdAt || it.id) + '?', text: 'Сайт станет таким, каким был в тот момент. Текущая версия сохранится в истории, её можно будет вернуть.', ok: 'Вернуть', cancel: 'Отмена' }).then(function (yes) {
            if (!yes) return;
            busy(b, true, 'Возвращаем…');
            A.api('POST', 'content.php?action=restore', { id: it.id }).then(function (j) {
              /* Сервер (и демо) уже записали эту версию как текущую — перечитываем её */
              if (typeof A.reload === 'function') return A.reload();
              var content = j && j.content;
              if (content && typeof content === 'object') {
                Object.keys(content).forEach(function (k) { A.set(k, L.clone(content[k])); });
                return Promise.resolve(A.save ? A.save() : null);
              }
            }).then(function () {
              toast('Версия возвращена', 'success');
              loadHistory();
            }, function (e) { toast(e && e.message ? e.message : 'Не получилось вернуть версию', 'error'); }).then(function () { busy(b, false); });
          });
        }
        loadHistory();
        wrap.appendChild(c.el);
      })();

      return function cleanup() {};
    }
  });
})();
