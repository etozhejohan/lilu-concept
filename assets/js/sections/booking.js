/* =====================================================================
   ЛиЛу — секция «Запись на груминг» (#zapis) и форма записи.
   Одна фабрика формы работает и в секции, и в модальном окне,
   которое открывает событие 'booking:open' {serviceId, pet, note, source}.
   Отправка — Lilu.forms.submit('booking', …): на сервере в api/booking.php,
   в демо-режиме — в IndexedDB этого браузера (видно в админ-панели).
   ===================================================================== */
(function () {
  'use strict';
  var L = window.Lilu;
  if (!L) return;
  var esc = L.esc;

  var MON_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  var MON_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  var FIELD_ORDER = ['name', 'phone', 'pet', 'breed', 'serviceId', 'date', 'time', 'comment', 'consentPd'];

  /* ------------------------------------------------------------------
     Данные из контента
     ------------------------------------------------------------------ */
  function salonOf(c) {
    var locs = (c && c.locations) || [];
    for (var i = 0; i < locs.length; i++) if (locs[i] && locs[i].id === 'salon') return locs[i];
    return locs[0] || null;
  }
  function allServices(c) {
    var out = [];
    ((c && c.services && c.services.categories) || []).forEach(function (cat) {
      (cat.items || []).forEach(function (it) { if (it && it.id) out.push(it); });
    });
    return out;
  }
  function findService(c, id) {
    if (!id) return null;
    var list = allServices(c);
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function petTypes(c) {
    var p = ((c && c.booking && c.booking.petTypes) || []).filter(function (x) { return x && String(x).trim(); });
    return p.length ? p.map(String) : ['Собака', 'Кошка', 'Другое'];
  }
  function petKind(name) {
    var s = String(name || '').toLowerCase();
    if (/соба|пёс|пес|щен|dog/.test(s)) return 'dog';
    if (/кош|кот|cat/.test(s)) return 'cat';
    return 'other';
  }
  function petIcon(name) { var k = petKind(name); return k === 'dog' ? 'dog' : k === 'cat' ? 'cat' : 'paw-print'; }
  /* Индекс питомца: по явному названию, иначе по услуге (dog/cat), иначе −1 */
  function matchPet(types, wanted, service) {
    var w = String(wanted || '').trim().toLowerCase(), i;
    if (w) {
      for (i = 0; i < types.length; i++) if (types[i].toLowerCase() === w) return i;
      var wk = petKind(w);
      if (wk !== 'other') for (i = 0; i < types.length; i++) if (petKind(types[i]) === wk) return i;
    }
    if (service && (service.pet === 'dog' || service.pet === 'cat')) {
      for (i = 0; i < types.length; i++) if (petKind(types[i]) === service.pet) return i;
    }
    return -1;
  }

  /* ------------------------------------------------------------------
     Телефон: маска +7 (___) ___-__-__
     ------------------------------------------------------------------ */
  /* Национальные 10 цифр после +7. prevLen — сколько цифр было до ввода:
     первая набранная 8 или 7 считается кодом страны («8 908…» → +7 908…). */
  function phoneNational(raw, prevLen) {
    raw = String(raw || '');
    /* префикс маски «+7» может оказаться не в начале (цифру вставили перед ним) — убираем первое вхождение */
    var hadPrefix = /\+\s*7/.test(raw);
    var d = (hadPrefix ? raw.replace(/\+\s*7/, '') : raw).replace(/\D/g, '');
    /* вставка «+7 908…» или «8 908…» поверх префикса: лишние коды страны отбрасываем */
    while (d.length > 10 && /^[78]/.test(d)) d = d.slice(1);
    if (!hadPrefix && d.length === 11 && /^[78]/.test(d)) d = d.slice(1);
    if (prevLen === 0 && d.length === 1 && /^[78]/.test(d)) d = '';
    return d.slice(0, 10);
  }
  function phoneFormat(d) {
    if (!d) return '';
    var s = '+7 (' + d.slice(0, 3);
    if (d.length > 3) s += ') ' + d.slice(3, 6);
    if (d.length > 6) s += '-' + d.slice(6, 8);
    if (d.length > 8) s += '-' + d.slice(8, 10);
    return s;
  }
  function bindPhone(inp) {
    inp._bkDigits = '';
    inp.addEventListener('focus', function () {
      if (!inp.value) { inp.value = '+7 ('; inp._bkDigits = ''; }
      /* браузер может переставить курсор после фокуса (Tab, автозаполнение) — ставим в конец ещё раз */
      setCaret(inp, inp.value.length);
      setTimeout(function () { if (document.activeElement === inp && inp.selectionStart === inp.selectionEnd && inp.selectionStart < 4) setCaret(inp, inp.value.length); }, 0);
    });
    inp.addEventListener('blur', function () {
      if (!inp._bkDigits) { inp.value = ''; inp._bkCC = false; }
    });
    inp.addEventListener('input', function (e) {
      var raw = inp.value;
      var caret = inp.selectionStart == null ? raw.length : inp.selectionStart;
      var prev = inp._bkDigits || '';
      /* первую 8 или 7 считаем кодом страны только один раз («8 908…»); дальше 7 — обычная цифра (+7 777…) */
      var pl = inp._bkCC ? -1 : prev.length;
      var d = phoneNational(raw, pl);
      if (!prev && !d && /[78]$/.test(raw.replace(/\D/g, '')) && raw.replace(/\+\s*7/, '').replace(/\D/g, '').length === 1) inp._bkCC = true;
      var before = phoneNational(raw.slice(0, caret), pl).length;
      /* Backspace по скобке или дефису: удаляем цифру перед курсором */
      if (e.inputType === 'deleteContentBackward' && d === prev && before > 0) {
        d = d.slice(0, before - 1) + d.slice(before);
        before -= 1;
      }
      var formatted = phoneFormat(d);
      if (!formatted && document.activeElement === inp && e.inputType !== 'deleteContentBackward') formatted = '+7 (';
      inp.value = formatted;
      inp._bkDigits = d;
      var pos = formatted.length;
      if (before < d.length) {
        pos = 4;
        for (var i = 4, n = 0; i < formatted.length && before > 0; i++) {
          if (/\d/.test(formatted.charAt(i))) { n++; if (n === before) { pos = i + 1; break; } }
        }
      }
      setCaret(inp, pos);
    });
  }
  function setCaret(inp, pos) {
    try { inp.setSelectionRange(pos, pos); } catch (err) { /* type=tel в некоторых браузерах */ }
  }

  /* ------------------------------------------------------------------
     Даты и время
     ------------------------------------------------------------------ */
  function buildDays(salon, n) {
    var out = [], today = L.time.parts();
    for (var i = 0; i < n; i++) {
      var p = i === 0 ? today : L.time.addDays(today.iso, i);
      var ds = L.time.daySchedule(salon, p.iso) || { time: '' };
      out.push({ iso: p.iso, d: p.d, m: p.m, day: p.day, i: i, open: !!L.time.range(ds.time), note: ds.note || '', special: !!ds.special });
    }
    return out;
  }
  function dayLabel(iso) {
    var p = L.time.parts(new Date(iso + 'T12:00:00+07:00'));
    return L.time.DAY_FULL[p.day] + ', ' + p.d + ' ' + MON_GEN[p.m - 1];
  }
  function slotsHTML(slots) {
    var groups = [{ label: 'Утром', items: [] }, { label: 'Днём', items: [] }, { label: 'Вечером', items: [] }];
    slots.forEach(function (s) {
      var m = L.time.toMin(s);
      (m < 720 ? groups[0] : m < 1020 ? groups[1] : groups[2]).items.push(s);
    });
    var html = '<div class="bk-slots__any"><label class="bk-chip bk-chip--any is-checked"><input class="bk-radio" type="radio" name="time" value="" checked><span>Любое время</span></label></div>';
    groups.forEach(function (g) {
      if (!g.items.length) return;
      html += '<div class="bk-slots__group"><span class="bk-slots__label">' + g.label + '</span><div class="bk-slots__row">' +
        g.items.map(function (s) {
          return '<label class="bk-chip"><input class="bk-radio" type="radio" name="time" value="' + s + '"><span>' + s + '</span></label>';
        }).join('') + '</div></div>';
    });
    return html;
  }

  /* ------------------------------------------------------------------
     Разметка формы
     ------------------------------------------------------------------ */
  function serviceOptions(c, selected) {
    var html = '<option value="">Не знаю, подскажите</option>';
    ((c.services && c.services.categories) || []).forEach(function (cat) {
      var items = (cat.items || []).filter(function (it) { return it && it.id && it.name; });
      if (!items.length) return;
      html += '<optgroup label="' + esc(cat.title || 'Услуги') + '">' + items.map(function (it) {
        return '<option value="' + esc(it.id) + '"' + (it.id === selected ? ' selected' : '') + '>' + esc(it.name) + ', ' + esc(L.fmt.price(it)) + '</option>';
      }).join('') + '</optgroup>';
    });
    return html;
  }

  function formHTML(c, o) {
    var id = function (s) { return o.uid + '-' + s; };
    var b = c.booking || {};
    var pets = o.types.map(function (t, i) {
      var on = i === o.petIdx;
      return '<label class="bk-seg__opt' + (on ? ' is-checked' : '') + '">' +
        '<input class="bk-radio" type="radio" name="pet" value="' + esc(t) + '"' + (on ? ' checked' : '') + '>' +
        '<span class="bk-seg__icon">' + L.icon(petIcon(t)) + '</span><span>' + esc(t) + '</span></label>';
    }).join('');

    var dates = '';
    if (o.askDate) {
      var days = buildDays(o.salon, o.daysAhead);
      dates =
        '<fieldset class="field bk-f bk-full bk-dates" data-f="date">' +
          '<legend class="field__label">Дата <span class="bk-opt">по желанию</span></legend>' +
          '<div class="bk-days__wrap">' +
            '<button class="bk-days__nav bk-days__nav--prev" type="button" tabindex="-1" aria-hidden="true" data-bk-scroll="-1">' + L.icon('chevron-left') + '</button>' +
            '<div class="bk-days" data-lenis-prevent>' +
              '<label class="bk-day bk-day--any is-checked"><input class="bk-radio" type="radio" name="date" value="" checked aria-label="Любой день, мастер предложит">' +
                '<span class="bk-day__any">Любой день</span><span class="bk-day__mon">мастер предложит</span></label>' +
              days.map(function (d) {
                var wd = d.i === 0 ? 'Сегодня' : d.i === 1 ? 'Завтра' : L.time.DAY_SHORT[d.day];
                var label = dayLabel(d.iso) + (d.open ? (d.special && d.note ? ', ' + d.note : '') : ', ' + (d.note || 'выходной'));
                return '<label class="bk-day' + (d.open ? '' : ' is-disabled') + (d.special ? ' is-special' : '') + '"' + (d.open ? '' : ' title="' + esc(d.note || 'Выходной') + '"') + '>' +
                  '<input class="bk-radio" type="radio" name="date" value="' + d.iso + '"' + (d.open ? '' : ' disabled') + ' aria-label="' + esc(label) + '">' +
                  '<span class="bk-day__wd">' + wd + '</span><span class="bk-day__num">' + d.d + '</span><span class="bk-day__mon">' + MON_SHORT[d.m - 1] + '</span></label>';
              }).join('') +
            '</div>' +
            '<button class="bk-days__nav bk-days__nav--next" type="button" tabindex="-1" aria-hidden="true" data-bk-scroll="1">' + L.icon('chevron-right') + '</button>' +
          '</div>' +
        '</fieldset>' +
        '<fieldset class="field bk-f bk-full bk-times" data-f="time" hidden>' +
          '<legend class="field__label">Время <span class="bk-opt">по желанию</span></legend>' +
          '<div class="bk-slots" data-bk-slots></div>' +
          '<p class="field__hint bk-slots__note" data-bk-slots-note></p>' +
        '</fieldset>';
    }

    return '' +
      '<form class="bk-form" novalidate data-bk-form>' +
        '<p class="bk-form__req">Тестовая форма. Используйте вымышленные имя и телефон. Поля со звёздочкой обязательны.</p>' +
        '<div class="bk-form__grid">' +
          '<div class="field bk-f" data-f="name">' +
            '<label class="field__label" for="' + id('name') + '">Имя<span class="req" aria-hidden="true">*</span></label>' +
            '<input class="input" id="' + id('name') + '" name="name" type="text" autocomplete="off" maxlength="60" required aria-required="true" aria-describedby="' + id('name-err') + '" enterkeyhint="next" value="' + esc(o.prefill.name || '') + '"' + (o.autofocus ? ' autofocus' : '') + '>' +
            '<p class="field__error" id="' + id('name-err') + '" hidden></p>' +
          '</div>' +
          '<div class="field bk-f" data-f="phone">' +
            '<label class="field__label" for="' + id('phone') + '">Телефон<span class="req" aria-hidden="true">*</span></label>' +
            '<input class="input bk-phone" id="' + id('phone') + '" name="phone" type="tel" inputmode="tel" autocomplete="off" placeholder="+7 (___) ___-__-__" maxlength="30" required aria-required="true" aria-describedby="' + id('phone-err') + '" spellcheck="false" enterkeyhint="next">' +
            '<p class="field__error" id="' + id('phone-err') + '" hidden></p>' +
          '</div>' +
          '<fieldset class="field bk-f bk-full bk-seg" data-f="pet" style="--n:' + o.types.length + ';--i:' + Math.max(0, o.petIdx) + '">' +
            '<legend class="field__label">Питомец</legend>' +
            '<div class="bk-seg__track' + (o.petIdx >= 0 ? ' has-value' : '') + '"><span class="bk-seg__thumb" aria-hidden="true"></span>' + pets + '</div>' +
          '</fieldset>' +
          '<div class="field bk-f bk-full" data-f="breed">' +
            '<label class="field__label" for="' + id('breed') + '">Порода или описание</label>' +
            '<input class="input" id="' + id('breed') + '" name="breed" type="text" maxlength="80" autocomplete="off" placeholder="Например: шпиц, 3 года, боится фена">' +
          '</div>' +
          '<div class="field bk-f bk-full" data-f="serviceId">' +
            '<label class="field__label" for="' + id('service') + '">Услуга</label>' +
            '<select class="input" id="' + id('service') + '" name="serviceId">' + serviceOptions(c, o.serviceId) + '</select>' +
          '</div>' +
          dates +
          '<div class="field bk-f bk-full" data-f="comment">' +
            '<label class="field__label" for="' + id('comment') + '">Комментарий</label>' +
            '<textarea class="input" id="' + id('comment') + '" name="comment" rows="3" maxlength="1000" placeholder="Пожелания к стрижке, особенности характера">' + esc(o.note || '') + '</textarea>' +
          '</div>' +
        '</div>' +
        '<div class="bk-consents">' +
          '<label class="check bk-f" data-f="consentPd">' +
            '<input type="checkbox" name="consentPd" id="' + id('pd') + '" required aria-required="true" aria-describedby="' + id('pd-err') + '">' +
            '<span>Даю <a href="consent.html" target="_blank" rel="noopener">согласие на обработку персональных данных</a><span class="req" aria-hidden="true">*</span></span>' +
          '</label>' +
          '<p class="field__error bk-consents__err" id="' + id('pd-err') + '" hidden></p>' +
          '<label class="check">' +
            '<input type="checkbox" name="consentAds" id="' + id('ads') + '">' +
            '<span>Хочу получать напоминания о груминге и новости салона (<a href="consent-ads.html" target="_blank" rel="noopener">согласие на рассылку</a>)</span>' +
          '</label>' +
          '<p class="bk-policy">Подробнее — в <a href="privacy.html" target="_blank" rel="noopener">политике обработки персональных данных</a>.</p>' +
        '</div>' +
        '<div class="bk-hp" aria-hidden="true"><label>Ваш сайт <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>' +
        '<button class="btn btn--lg btn--block bk-submit" type="submit">' +
          '<span class="bk-submit__foam" aria-hidden="true"><i></i><i></i><i></i><i></i></span>' +
          '<span class="bk-submit__label">Сохранить тестовую заявку</span>' +
        '</button>' +
        '<p class="bk-form__status" data-bk-status-line></p>' +
      '</form>';
  }

  /* ------------------------------------------------------------------
     Праздничные эффекты успеха
     ------------------------------------------------------------------ */
  function layer(cls) {
    var el = L.h('div', { class: cls, 'aria-hidden': 'true' });
    document.body.appendChild(el);
    return el;
  }
  function bubbleBurst(cx, cy, timers) {
    if (!L.motion.ok || !Element.prototype.animate) return;
    var host = layer('bk-fx');
    var n = 18;
    for (var i = 0; i < n; i++) {
      var size = 10 + Math.random() * 22;
      var ang = (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
      var dist = 70 + Math.random() * 110;
      var dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist - 30;
      var b = L.h('span', { class: 'bk-bubble' });
      b.style.width = b.style.height = size.toFixed(1) + 'px';
      b.style.left = cx + 'px';
      b.style.top = cy + 'px';
      host.appendChild(b);
      b.animate([
        { transform: 'translate(-50%, -50%) scale(.2)', opacity: 0 },
        { opacity: 1, offset: 0.18 },
        { transform: 'translate(calc(-50% + ' + dx.toFixed(1) + 'px), calc(-50% + ' + dy.toFixed(1) + 'px)) scale(1)', opacity: 1, offset: 0.78 },
        { transform: 'translate(calc(-50% + ' + (dx * 1.08).toFixed(1) + 'px), calc(-50% + ' + (dy * 1.08 - 8).toFixed(1) + 'px)) scale(1.5)', opacity: 0 }
      ], { duration: 900 + Math.random() * 600, delay: Math.random() * 140, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'both' });
    }
    timers.push(setTimeout(function () { host.remove(); }, 1900));
  }
  function pawTrail(timers) {
    if (!L.motion.ok || !Element.prototype.animate) return;
    var host = layer('bk-fx bk-fx--paws');
    var W = window.innerWidth, H = window.innerHeight;
    var n = Math.round(Math.min(14, Math.max(8, W / 110)));
    var x0 = -30, y0 = H * 0.88, x1 = W + 30, y1 = H * 0.3;
    var ang = Math.atan2(y1 - y0, x1 - x0);
    var deg = ang * 180 / Math.PI + 90;
    for (var i = 0; i < n; i++) {
      var t = (i + 0.5) / n;
      var side = i % 2 ? 1 : -1;
      var x = x0 + (x1 - x0) * t - Math.sin(ang) * 14 * side;
      var y = y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * H * 0.08 + Math.cos(ang) * 14 * side;
      var p = L.h('span', { class: 'bk-paw', html: L.icon('paw-print') });
      p.style.left = x.toFixed(1) + 'px';
      p.style.top = y.toFixed(1) + 'px';
      host.appendChild(p);
      var tr = 'translate(-50%, -50%) rotate(' + deg.toFixed(1) + 'deg) ';
      p.animate([
        { opacity: 0, transform: tr + 'scale(.3)' },
        { opacity: 0.9, transform: tr + 'scale(1)', offset: 0.14 },
        { opacity: 0.9, transform: tr + 'scale(1)', offset: 0.55 },
        { opacity: 0, transform: tr + 'scale(.85)' }
      ], { duration: 1500, delay: 250 + i * 120, easing: 'ease-out', fill: 'both' });
    }
    timers.push(setTimeout(function () { host.remove(); }, 250 + n * 120 + 1600));
  }

  /* ------------------------------------------------------------------
     Фабрика формы
     opts: {serviceId, pet, note, context:'section'|'modal', prefill:{name, phone}, onClose}
     → {el, reset(), destroy(), focusFirst()}
     ------------------------------------------------------------------ */
  function createForm(c, opts) {
    opts = opts || {};
    var b = c.booking || {};
    var ct = c.contacts || {};
    var salon = salonOf(c);
    var types = petTypes(c);
    var step = Math.max(10, Math.min(120, parseInt(b.slotStep, 10) || 30));
    var daysAhead = Math.max(1, Math.min(60, parseInt(b.daysAhead, 10) || 30));
    var askDate = b.askDate !== false && !!(salon && salon.schedule);
    var timers = [];
    var state = { busy: false, startedAt: Date.now(), destroyed: false };
    var api = { modal: null };

    var root = L.h('div', { class: 'bk-formwrap' });
    var live = L.h('p', { class: 'visually-hidden', role: 'status', 'aria-live': 'polite' });
    root.appendChild(live);

    var form, phoneInp;

    function q(sel) { return form ? form.querySelector(sel) : null; }
    function qa(sel) { return form ? L.$$(sel, form) : []; }
    function later(fn, ms) { var t = setTimeout(fn, ms); timers.push(t); return t; }

    /* prefill: {name, phone, pet, serviceId, note} */
    function build(prefill) {
      var uid = L.uid('bk');
      var pSvc = findService(c, prefill.serviceId);
      var petIdx = matchPet(types, prefill.pet, pSvc);
      var holder = document.createElement('div');
      holder.innerHTML = formHTML(c, {
        uid: uid, types: types, petIdx: petIdx, salon: salon, askDate: askDate, daysAhead: daysAhead,
        serviceId: pSvc ? pSvc.id : '',
        note: prefill.note || '',
        prefill: prefill,
        autofocus: opts.context === 'modal' && L.motion.fine
      });
      var f = holder.firstChild;
      if (form) form.replaceWith(f); else root.appendChild(f);
      form = f;
      state.startedAt = Date.now();
      phoneInp = q('.bk-phone');
      bindPhone(phoneInp);
      if (prefill.phone) {
        var d = phoneNational(prefill.phone, 0);
        phoneInp.value = phoneFormat(d);
        phoneInp._bkDigits = d;
      }
      bind();
      return f;
    }

    /* ---------- ошибки ---------- */
    function fieldEl(key) { return q('[data-f="' + key + '"]'); }
    function setError(key, msg) {
      var f = fieldEl(key);
      if (!f) return false;
      f.classList.add('is-invalid');
      var inp = f.matches('label') ? f.querySelector('input') : f.querySelector('input:not([type="radio"]), select, textarea');
      if (inp) inp.setAttribute('aria-invalid', 'true');
      var err = key === 'consentPd' ? q('.bk-consents__err') : f.querySelector('.field__error');
      if (!err) {
        err = L.h('p', { class: 'field__error', id: L.uid('bke') });
        f.appendChild(err);
        if (inp) inp.setAttribute('aria-describedby', ((inp.getAttribute('aria-describedby') || '') + ' ' + err.id).trim());
      }
      err.textContent = msg;
      err.hidden = false;
      return true;
    }
    function clearError(key) {
      var f = fieldEl(key);
      if (!f || !f.classList.contains('is-invalid')) return;
      f.classList.remove('is-invalid');
      L.$$('[aria-invalid]', f).forEach(function (x) { x.removeAttribute('aria-invalid'); });
      if (f.matches('label')) { var i0 = f.querySelector('input'); if (i0) i0.removeAttribute('aria-invalid'); }
      var err = key === 'consentPd' ? q('.bk-consents__err') : f.querySelector('.field__error');
      if (err) { err.hidden = true; err.textContent = ''; }
    }
    function clearAll() {
      FIELD_ORDER.forEach(clearError);
      statusLine('');
    }
    function statusLine(html, kind) {
      var s = q('[data-bk-status-line]');
      if (!s) return;
      s.innerHTML = html || '';
      s.className = 'bk-form__status' + (kind ? ' is-' + kind : '');
    }
    function focusField(key) {
      var f = fieldEl(key);
      if (!f) return;
      var inp = f.matches('label') ? f.querySelector('input') : f.querySelector('input:not([type="radio"]), select, textarea, input:checked, input');
      if (!inp) return;
      try { inp.focus({ preventScroll: true }); } catch (e) { inp.focus(); }
      var r = f.getBoundingClientRect();
      var headerH = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--header-h'), 10) || 76;
      if (r.top < headerH + 10 || r.bottom > window.innerHeight - 10) {
        if (api.modal) f.scrollIntoView({ block: 'center', behavior: L.motion.ok ? 'smooth' : 'auto' });
        else L.scrollTo(f);
      }
    }
    function nudge() {
      var btn = q('.bk-submit');
      if (!btn || !L.motion.ok || !btn.animate) return;
      btn.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(2px)' }, { transform: 'translateX(0)' }], { duration: 420, easing: 'ease-out' });
    }

    function validate() {
      var errs = {};
      var name = (q('[name="name"]').value || '').trim();
      if (!name) errs.name = 'Напишите, как к вам обращаться';
      else if (name.length < 2) errs.name = 'Имя слишком короткое: нужно хотя бы 2 буквы';
      var digits = phoneInp._bkDigits || phoneNational(phoneInp.value, 0);
      if (!digits) errs.phone = 'Укажите телефон, чтобы мастер мог перезвонить';
      else if (digits.length < 10) errs.phone = 'В номере не хватает цифр: после +7 нужно 10';
      if (!q('[name="consentPd"]').checked) errs.consentPd = 'Отметьте согласие на обработку данных, иначе мы не сможем принять заявку';
      return errs;
    }
    function showErrors(errs) {
      var first = null, unknown = [];
      Object.keys(errs).forEach(function (k) {
        var key = k === 'service' ? 'serviceId' : k;
        if (setError(key, errs[k])) { if (!first || FIELD_ORDER.indexOf(key) < FIELD_ORDER.indexOf(first)) first = key; }
        else unknown.push(errs[k]);
      });
      if (unknown.length) statusLine(esc(unknown.join(' ')), 'error');
      if (first) focusField(first);
      nudge();
    }

    /* ---------- выбор ---------- */
    function syncChecked(input) {
      qa('input[name="' + input.name + '"]').forEach(function (x) {
        var lab = x.closest('label');
        if (lab) lab.classList.toggle('is-checked', x.checked);
      });
    }
    function renderSlots(iso) {
      var fs = fieldEl('time');
      if (!fs) return;
      var host = q('[data-bk-slots]'), note = q('[data-bk-slots-note]');
      if (!iso) { fs.hidden = true; host.innerHTML = ''; return; }
      fs.hidden = false;
      var ds = L.time.daySchedule(salon, iso) || {};
      var slots = L.time.slots(salon, iso, step);
      if (!slots.length) {
        host.innerHTML = '';
        note.textContent = 'На этот день записаться уже нельзя, выберите другой';
        note.classList.add('is-warn');
        return;
      }
      note.classList.remove('is-warn');
      note.textContent = ds.special
        ? 'Особый график: ' + String(ds.time || '').replace('-', '–') + (ds.note ? ', ' + ds.note : '') + '. Мастер подтвердит время.'
        : 'Мастер подтвердит время звонком или сообщением.';
      host.innerHTML = slotsHTML(slots);
      if (L.motion.ok && Element.prototype.animate) {
        L.$$('.bk-chip', host).forEach(function (el, i) {
          el.animate([{ opacity: 0, transform: 'translateY(8px) scale(.9)' }, { opacity: 1, transform: 'none' }],
            { duration: 380, delay: Math.min(i * 16, 320), easing: 'cubic-bezier(.34,1.56,.64,1)', fill: 'backwards' });
        });
      }
    }
    function setPet(input) {
      var fs = fieldEl('pet');
      var radios = qa('input[name="pet"]');
      var idx = radios.indexOf(input);
      if (fs && idx >= 0) {
        fs.style.setProperty('--i', idx);
        var track = fs.querySelector('.bk-seg__track');
        if (track) track.classList.add('has-value');
      }
      syncChecked(input);
      var ic = input.closest('label') && input.closest('label').querySelector('.bk-seg__icon');
      if (ic && L.motion.ok && ic.animate) {
        ic.animate([{ transform: 'rotate(0) scale(1)' }, { transform: 'rotate(-14deg) scale(1.18)' }, { transform: 'rotate(10deg) scale(1.1)' }, { transform: 'rotate(0) scale(1)' }], { duration: 520, easing: 'ease-out' });
      }
    }

    function bind() {
      form.addEventListener('submit', onSubmit);
      form.addEventListener('change', function (e) {
        var t = e.target;
        if (t.name === 'pet') setPet(t);
        else if (t.name === 'date') { syncChecked(t); renderSlots(t.value); }
        else if (t.name === 'time') syncChecked(t);
        else if (t.name === 'consentPd' && t.checked) clearError('consentPd');
        else if (t.name === 'serviceId') {
          var chosen = findService(c, t.value);
          if (chosen && !q('input[name="pet"]:checked')) {
            var i = matchPet(types, '', chosen), radios = qa('input[name="pet"]');
            if (i >= 0 && radios[i]) { radios[i].checked = true; setPet(radios[i]); }
          }
        }
      });
      form.addEventListener('input', function (e) {
        var t = e.target;
        if (t.name === 'name' && t.value.trim().length >= 2) clearError('name');
        if (t.name === 'phone' && (phoneInp._bkDigits || '').length === 10) clearError('phone');
      });
      var strip = q('.bk-days'), wrap = q('.bk-days__wrap');
      if (strip && wrap) {
        var edges = function () {
          wrap.classList.toggle('is-scrolled', strip.scrollLeft > 4);
          wrap.classList.toggle('is-end', strip.clientWidth > 0 && strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 4);
        };
        strip.addEventListener('scroll', L.throttle(edges, 80), { passive: true });
        wrap.addEventListener('mouseenter', edges);
        later(edges, 60);
        L.$$('[data-bk-scroll]', form).forEach(function (btn) {
          btn.addEventListener('click', function () {
            var dir = +btn.getAttribute('data-bk-scroll');
            strip.scrollBy({ left: dir * Math.max(200, strip.clientWidth * 0.7), behavior: L.motion.ok ? 'smooth' : 'auto' });
          });
        });
      }
    }

    /* ---------- отправка ---------- */
    function collect() {
      var get = function (sel) { var el = q(sel); return el ? el.value : ''; };
      var checked = function (name) { var el = q('input[name="' + name + '"]:checked'); return el ? el.value : ''; };
      var digits = phoneInp._bkDigits || phoneNational(phoneInp.value, 0);
      var svcId = get('[name="serviceId"]');
      var item = findService(c, svcId);
      return {
        name: get('[name="name"]').trim(),
        phone: phoneFormat(digits),
        pet: checked('pet'),
        breed: get('[name="breed"]').trim(),
        serviceId: svcId,
        serviceName: item ? item.name : '',
        date: checked('date'),
        time: checked('date') ? checked('time') : '',
        comment: get('[name="comment"]').trim(),
        consentPd: !!(q('[name="consentPd"]') && q('[name="consentPd"]').checked),
        consentAds: !!(q('[name="consentAds"]') && q('[name="consentAds"]').checked),
        website: get('[name="website"]'),
        startedAt: state.startedAt
      };
    }
    function setSending(on) {
      var btn = q('.bk-submit');
      if (!btn) return;
      btn.classList.toggle('is-sending', on);
      btn.setAttribute('aria-disabled', on ? 'true' : 'false');
      form.setAttribute('aria-busy', on ? 'true' : 'false');
      var lab = btn.querySelector('.bk-submit__label');
      if (lab) lab.textContent = on ? 'Сохраняем' : 'Сохранить тестовую заявку';
    }
    function onSubmit(e) {
      e.preventDefault();
      if (state.busy) return;
      clearAll();
      var errs = validate();
      if (Object.keys(errs).length) { showErrors(errs); return; }
      var payload = collect();
      state.busy = true;
      setSending(true);
      Promise.all([L.forms.submit('booking', payload), L.sleep(L.motion.ok ? 1100 : 0)]).then(function (res) {
        if (state.destroyed) return;
        state.busy = false;
        showSuccess(payload, res[0] || {});
      }, function (err) {
        if (state.destroyed) return;
        state.busy = false;
        setSending(false);
        var data = (err && err.data) || {};
        if (err && err.status === 422 && data.fields && Object.keys(data.fields).length) {
          if (data.error) statusLine(esc(data.error), 'error');
          showErrors(data.fields);
          return;
        }
        var phone = ct.phone ? '<a href="' + L.links.tel(ct.phoneHref || ct.phone) + '">' + esc(ct.phone) + '</a>' : '';
        if (err && err.status === 429) {
          statusLine(esc(err.message || 'Слишком много заявок подряд. Попробуйте чуть позже.') + (phone ? ' Или позвоните: ' + phone : ''), 'error');
          L.ui.toast(err.message || 'Слишком много заявок подряд', { type: 'error' });
          return;
        }
        statusLine('Не получилось отправить.' + (phone ? ' Позвоните: ' + phone : ' Попробуйте ещё раз чуть позже.'), 'error');
        L.ui.toast('Не получилось отправить заявку', { type: 'error' });
        nudge();
      });
    }

    function summaryHTML(p) {
      var when;
      if (p.date) {
        var dl = L.fmt.date(p.date, { weekday: 'long', year: undefined });
        when = (dl || p.date) + (p.time ? ', ' + p.time : ', время подскажет мастер');
      } else when = 'Мастер предложит удобное время';
      var rows = [
        ['Имя', p.name],
        ['Телефон', p.phone],
        ['Питомец', [p.pet, p.breed].filter(Boolean).join(', ') || 'Не указан'],
        ['Услуга', p.serviceName || 'Подберём вместе с мастером'],
        ['Когда', when]
      ];
      return '<dl class="bk-done__summary">' + rows.map(function (r) {
        return '<div><dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd></div>';
      }).join('') + '</dl>';
    }

    function showSuccess(p, res) {
      var demo = L.mode === 'demo' || (res && res.demo);
      var titleId = L.uid('bkd');
      var h = form.offsetHeight;
      var done = L.h('div', { class: 'bk-done', tabindex: '-1', 'aria-labelledby': titleId });
      done.innerHTML =
        '<div class="bk-done__badge" aria-hidden="true">' +
          '<svg viewBox="0 0 64 64" class="bk-done__check"><circle cx="32" cy="32" r="29"/><path d="M19.5 33.5 28 42l17-18"/></svg>' +
        '</div>' +
        '<h3 class="bk-done__title" id="' + titleId + '">' + esc(b.successTitle || 'Заявка отправлена') + '</h3>' +
        '<p class="bk-done__text">' + esc(b.successText || 'Мастер свяжется с вами в рабочее время, чтобы подтвердить запись.') + '</p>' +
        summaryHTML(p) +
        (demo ? '<p class="bk-done__demo">' + L.icon('info') + '<span>Демо-режим: заявка сохранена в этом браузере и видна в админ-панели</span></p>' : '') +
        '<div class="bk-done__actions">' +
          (api.modal ? '<button class="btn" type="button" data-bk-close>Готово</button>' : '') +
          '<button class="btn btn--ghost" type="button" data-bk-again>Отправить ещё одну</button>' +
        '</div>';
      root.style.minHeight = Math.min(h, 540) + 'px';
      form.replaceWith(done);
      form = null;
      root.classList.add('is-done');
      live.textContent = (b.successTitle || 'Заявка отправлена') + '. ' + (b.successText || '');
      try { done.focus({ preventScroll: true }); } catch (e1) { done.focus(); }

      var again = done.querySelector('[data-bk-again]');
      again.addEventListener('click', function () {
        root.classList.remove('is-done');
        root.style.minHeight = '';
        var fresh = document.createElement('div');
        done.replaceWith(fresh);
        form = fresh;
        build({ name: p.name, phone: p.phone, pet: p.pet });
        var nameInp = q('[name="name"]');
        if (nameInp) { try { nameInp.focus({ preventScroll: true }); } catch (e2) { nameInp.focus(); } }
      });
      var closeBtn = done.querySelector('[data-bk-close]');
      if (closeBtn) closeBtn.addEventListener('click', function () { if (api.modal) api.modal.close(); });

      /* Прокрутка к результату и праздник */
      var delay = 0;
      if (api.modal) {
        var panel = root.closest('.l-modal__panel');
        if (panel) panel.scrollTo({ top: 0, behavior: L.motion.ok ? 'smooth' : 'auto' });
        delay = 120;
      } else {
        var r = root.getBoundingClientRect();
        if (r.top < 60 || r.top > window.innerHeight * 0.55) { L.scrollTo(root); delay = L.motion.ok ? 650 : 0; }
      }
      later(function () {
        var badge = done.querySelector('.bk-done__badge');
        done.classList.add('is-shown');
        if (!badge) return;
        var br = badge.getBoundingClientRect();
        bubbleBurst(br.left + br.width / 2, br.top + br.height / 2, timers);
        pawTrail(timers);
      }, delay);
    }

    build(Object.assign({ pet: opts.pet || '', serviceId: opts.serviceId || '', note: opts.note || '' }, opts.prefill || {}));

    api.el = root;
    api.focusFirst = function () { var n = q('[name="name"]'); if (n) n.focus(); };
    api.destroy = function () {
      state.destroyed = true;
      timers.forEach(clearTimeout);
      timers = [];
      L.$$('.bk-fx').forEach(function (x) { x.remove(); });
    };
    return api;
  }

  /* ------------------------------------------------------------------
     Секция
     ------------------------------------------------------------------ */
  function statusHTML(salon) {
    var st = L.time.status(salon);
    if (!st || st.unknown) return '';
    return '<p class="bk-status" data-bk-status data-open="' + (st.open ? 'true' : 'false') + '">' +
      '<span class="bk-status__dot" aria-hidden="true"></span><span data-bk-status-text>' + esc(st.text) + '</span></p>';
  }
  function salonHTML(salon) {
    var groups = L.time.groups(salon);
    return '<div class="bk-salon">' +
      statusHTML(salon) +
      '<p class="bk-salon__addr">' + L.icon('map-pin') + '<span>' + esc(salon.address || '') + (salon.area ? ', ' + esc(salon.area) : '') + '</span></p>' +
      (groups.length ? '<dl class="bk-hours">' + groups.map(function (g) {
        return '<div><dt>' + esc(g.days) + '</dt><dd>' + esc(g.time) + '</dd></div>';
      }).join('') + '</dl>' : '') +
      (salon.note ? '<p class="bk-salon__note">' + esc(salon.note) + '</p>' : '') +
      '<a class="bk-salon__route" href="#kontakty">' + L.icon('route') + '<span>Как добраться</span></a>' +
    '</div>';
  }
  function sectionHTML(c) {
    var b = c.booking || {}, ct = c.contacts || {}, salon = salonOf(c);
    var tg = L.links.telegram(ct.telegram), max = L.links.max(ct.max);
    var msgs = '';
    if (tg) msgs += '<a class="btn btn--soft bk-alt__msg" href="' + esc(tg) + '" target="_blank" rel="noopener">' + L.icon('telegram') + '<span>Telegram</span></a>';
    if (max) msgs += '<a class="btn btn--soft bk-alt__msg" href="' + esc(max) + '" target="_blank" rel="noopener">' + L.icon('message-circle') + '<span>MAX</span></a>';
    return '' +
      '<div class="container bk">' +
        '<div class="bk__left">' +
          '<div class="bk__head" data-reveal="rise">' +
            '<h2 id="booking-title" class="section__title">' + esc(b.title || 'Запись на груминг') + '</h2>' +
            (b.lead ? '<p class="section__lead">' + esc(b.lead) + '</p>' : '') +
          '</div>' +
          '<div class="bk-alt" data-reveal="rise">' +
            '<h3 class="bk-alt__title">' + esc(b.altTitle || 'Удобнее голосом или в мессенджере?') + '</h3>' +
            (ct.phone ? '<a class="bk-alt__phone" href="' + L.links.tel(ct.phoneHref || ct.phone) + '">' + L.icon('phone-call') + '<span>' + esc(ct.phone) + '</span></a>' : '') +
            (ct.phone2 ? '<p class="bk-alt__phone2">или ' + esc(ct.phone2Note || 'городской') + ': <a href="' + L.links.tel(ct.phone2Href || ct.phone2) + '">' + esc(ct.phone2) + '</a></p>' : '') +
            (msgs ? '<div class="bk-alt__msgs">' + msgs + '</div>' : '') +
            (salon ? salonHTML(salon) : '') +
          '</div>' +
        '</div>' +
        '<div class="bk__side">' +
          '<div class="bk__glow" aria-hidden="true"><i></i><i></i><i></i></div>' +
          '<div class="bk-card" data-snowcap data-reveal="foam">' +
            '<span class="bk-card__bow" aria-hidden="true">' + L.icon('bow') + '</span>' +
            '<div data-bk-mount></div>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  var sectionForm = null, statusTimer = null;

  L.section('booking', {
    className: 'section bk-section',
    render: function (c) { return sectionHTML(c); },
    init: function (el, c) {
      var mount = el.querySelector('[data-bk-mount]');
      sectionForm = createForm(c, { context: 'section' });
      mount.appendChild(sectionForm.el);
      var salon = salonOf(c);
      if (salon) {
        statusTimer = setInterval(function () {
          var box = el.querySelector('[data-bk-status]');
          if (!box) return;
          var st = L.time.status(salon);
          box.setAttribute('data-open', st.open ? 'true' : 'false');
          var t = box.querySelector('[data-bk-status-text]');
          if (t && t.textContent !== st.text) t.textContent = st.text;
        }, 60000);
      }
    },
    destroy: function () {
      if (sectionForm) { sectionForm.destroy(); sectionForm = null; }
      if (statusTimer) { clearInterval(statusTimer); statusTimer = null; }
    }
  });

  /* ------------------------------------------------------------------
     Модальное окно по событию 'booking:open'
     ------------------------------------------------------------------ */
  var current = null;
  L.on('booking:open', function (o) {
    o = o || {};
    var c = L.content || L.clone(window.LILU_DEFAULT || {});
    if (current) { current.modal.close(); current = null; }
    var inst = createForm(c, { context: 'modal', serviceId: o.serviceId || '', pet: o.pet || '', note: o.note || '' });
    var b = c.booking || {};
    var m = L.ui.modal.open({
      title: b.title || 'Запись на груминг',
      content: inst.el,
      className: 'bk-modal',
      onClose: function () { inst.destroy(); if (current && current.inst === inst) current = null; }
    });
    inst.modal = m;
    current = { modal: m, inst: inst };
  });

  /* Для отладки и других модулей */
  L.booking = { createForm: createForm, phoneFormat: phoneFormat, phoneNational: phoneNational };
})();
