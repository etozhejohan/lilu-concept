/* ЛиЛу, админка — экран «Контакты и часы» (content.contacts + content.locations) */
(function () {
  'use strict';

  var DAY_FULL_CAP = { mon: 'Понедельник', tue: 'Вторник', wed: 'Среда', thu: 'Четверг', fri: 'Пятница', sat: 'Суббота', sun: 'Воскресенье' };

  /* «+7 (908) 221-51-10», «8 908 2215110», «9082215110» → «+79082215110» */
  function normPhone(s) {
    var d = String(s || '').replace(/\D/g, '');
    if (d.length === 11 && (d.charAt(0) === '7' || d.charAt(0) === '8')) return '+7' + d.slice(1);
    if (d.length === 10 && d.charAt(0) === '9') return '+7' + d;
    return null;
  }

  function phoneField(v, path, hrefPath, label, hint) {
    var A = window.Admin, K = window.AdminViewsA;
    var field = K.f('text', { path: path, label: label, type: 'tel', maxlength: 24, placeholder: '+7 (908) 221-51-10', hint: hint });
    var line = K.live('va-derived');
    function sync() {
      var val = String(A.get(path) || '').trim();
      if (!val) {
        line.innerHTML = ''; line.className = 'va-live va-derived';
        if (A.get(hrefPath)) A.set(hrefPath, '');
        return;
      }
      var n = normPhone(val);
      if (n) {
        if (A.get(hrefPath) !== n) A.set(hrefPath, n);
        line.innerHTML = K.icon('phone-call') + '<span>Кнопка «Позвонить» наберёт ' + K.esc(n) + '</span>';
        line.className = 'va-live va-derived is-ok';
      } else {
        line.innerHTML = K.icon('triangle-alert') + '<span>Не похоже на российский номер с кодом. Пример: +7 (391) 241-51-10</span>';
        line.className = 'va-live va-derived is-warn';
      }
    }
    sync();
    v.watch(sync);
    return [field, line];
  }

  /* ---------- Расписание по дням ---------- */
  function scheduleEditor(path) {
    var A = window.Admin, K = window.AdminViewsA, h = K.h, L = window.Lilu;
    var rows = h('div', { class: 'va-sched__rows' });
    function get(d) { return (A.get(path) || {})[d] || ''; }
    function set(d, val) { A.set(path + '.' + d, val); }
    function draw(flash) {
      rows.innerHTML = '';
      L.time.DAYS.forEach(function (d) {
        var r = L.time.range(get(d)), open = !!r, row;
        var from = h('input', { class: 'input va-time', type: 'time', step: '900', 'aria-label': DAY_FULL_CAP[d] + ': открываемся в' });
        var to = h('input', { class: 'input va-time', type: 'time', step: '900', 'aria-label': DAY_FULL_CAP[d] + ': закрываемся в' });
        from.value = r ? L.time.fromMin(r[0]) : '10:00';
        to.value = r ? L.time.fromMin(r[1]) : '18:00';
        var err = h('span', { class: 'va-sched__err', 'aria-live': 'polite' });
        function commit() {
          var a = from.value, b = to.value;
          if (!a || !b) { err.textContent = 'Укажите время'; row.classList.add('is-invalid'); return; }
          if (L.time.toMin(b) <= L.time.toMin(a)) { err.textContent = 'Закрытие должно быть позже открытия'; row.classList.add('is-invalid'); return; }
          err.textContent = ''; row.classList.remove('is-invalid');
          if (get(d) !== a + '-' + b) set(d, a + '-' + b);
        }
        var sw = K.switcher({
          checked: open, label: 'Работаем: ' + DAY_FULL_CAP[d].toLowerCase(),
          onChange: function (on) {
            row.classList.toggle('is-closed', !on);
            from.disabled = to.disabled = !on;
            if (on) commit(); else { err.textContent = ''; row.classList.remove('is-invalid'); set(d, ''); }
          }
        });
        from.disabled = to.disabled = !open;
        from.addEventListener('change', commit); to.addEventListener('change', commit);
        from.addEventListener('input', commit); to.addEventListener('input', commit);
        row = h('div', { class: 'va-sched__row' + (open ? '' : ' is-closed') + (flash && flash.indexOf(d) !== -1 ? ' is-flash' : '') },
          h('span', { class: 'va-sched__day' }, h('span', { class: 'va-sched__d-full', text: DAY_FULL_CAP[d] }), h('span', { class: 'va-sched__d-short', text: L.time.DAY_SHORT[d], 'aria-hidden': 'true' })),
          sw,
          h('span', { class: 'va-sched__times' }, from, h('span', { class: 'va-sched__dash', 'aria-hidden': 'true', text: '–' }), to),
          h('span', { class: 'va-sched__off', text: 'Выходной' }),
          err);
        rows.appendChild(row);
      });
    }
    function copy(src, days, msg) {
      var val = get(src);
      days.forEach(function (d) { set(d, val); });
      draw(days);
      K.toast(msg, 'success');
    }
    var tools = h('div', { class: 'va-sched__tools' },
      K.btn('Будни как понедельник', { icon: 'copy', onClick: function () { copy('mon', ['tue', 'wed', 'thu', 'fri'], 'Вторник–пятница теперь как понедельник'); } }),
      K.btn('Воскресенье как суббота', { icon: 'copy', onClick: function () { copy('sat', ['sun'], 'Воскресенье теперь как суббота'); } }),
      K.btn('Все дни как понедельник', { icon: 'copy', onClick: function () { copy('mon', ['tue', 'wed', 'thu', 'fri', 'sat', 'sun'], 'Все дни теперь как понедельник'); } }));
    draw();
    return h('div', { class: 'va-sched', role: 'group', 'aria-label': 'Часы работы по дням' },
      h('p', { class: 'adm-field__label field__label', text: 'Часы работы' }),
      h('p', { class: 'adm-field__hint field__hint', text: 'Выключите день, если он выходной. Время — красноярское. По этим часам сайт пишет «Открыто» или «Закрыто» и предлагает время записи.' }),
      rows, tools);
  }

  /* ---------- Особые дни (праздники, короткие дни, отпуск) ---------- */
  function holidaysEditor(path) {
    var A = window.Admin, K = window.AdminViewsA, h = K.h, L = window.Lilu;
    var rows = h('div', { class: 'va-hol__rows' });
    var tools = h('div', { class: 'va-hol__tools' });
    function arr() { var a = A.get(path); return Array.isArray(a) ? a.map(function (x) { return Object.assign({}, x); }) : []; }
    function save(a, resort) {
      if (resort) a.sort(function (x, y) { return String(x.date || '9999').localeCompare(String(y.date || '9999')); });
      A.set(path, a);
    }
    function draw(focusIdx) {
      var today = L.time.parts().iso, a = arr();
      rows.innerHTML = '';
      if (!a.length) rows.appendChild(h('p', { class: 'va-muted va-hol__empty', text: 'Особых дней нет. Добавьте праздники или отпуск, чтобы клиенты не записывались на закрытые дни.' }));
      a.forEach(function (x, i) {
        var r = L.time.range(x.time), open = !!r, row;
        var date = h('input', { class: 'input va-hol__date', type: 'date', 'aria-label': 'Дата особого дня ' + (i + 1) });
        date.value = x.date || '';
        var from = h('input', { class: 'input va-time', type: 'time', step: '900', 'aria-label': 'Открываемся в' });
        var to = h('input', { class: 'input va-time', type: 'time', step: '900', 'aria-label': 'Закрываемся в' });
        from.value = r ? L.time.fromMin(r[0]) : '10:00'; to.value = r ? L.time.fromMin(r[1]) : '16:00';
        from.disabled = to.disabled = !open;
        var note = h('input', { class: 'input va-hol__note', type: 'text', maxlength: '80', placeholder: 'Например: короткий день', 'aria-label': 'Примечание к дню ' + (i + 1) });
        note.value = x.note || '';
        function update(fn, resort) { var b = arr(); if (!b[i]) return; fn(b[i]); save(b, resort); }
        date.addEventListener('change', function () { update(function (o) { o.date = date.value; }, true); draw(); });
        function commitTime() {
          if (L.time.toMin(to.value) <= L.time.toMin(from.value)) { row.classList.add('is-invalid'); return; }
          row.classList.remove('is-invalid');
          update(function (o) { o.time = from.value + '-' + to.value; });
        }
        from.addEventListener('change', commitTime); to.addEventListener('change', commitTime);
        note.addEventListener('input', function () { update(function (o) { o.note = note.value; }); });
        var sw = K.switcher({
          checked: open, text: 'Работаем', label: 'Работаем в этот день',
          onChange: function (on) {
            from.disabled = to.disabled = !on;
            row.classList.toggle('is-closed', !on);
            if (on) commitTime(); else update(function (o) { o.time = ''; });
          }
        });
        var del = h('button', { type: 'button', class: 'va-iconbtn va-iconbtn--danger', 'aria-label': 'Удалить особый день ' + (x.date || ''), html: K.icon('trash-2') });
        del.addEventListener('click', function () { var b = arr(); b.splice(i, 1); save(b); draw(); K.toast('Особый день удалён', 'info'); });
        var past = x.date && x.date < today;
        row = h('div', { class: 'va-hol__row' + (open ? '' : ' is-closed') + (past ? ' is-past' : '') },
          h('div', { class: 'va-hol__when' }, date, past ? h('span', { class: 'badge badge--sample', text: 'прошёл' }) : null),
          sw,
          h('span', { class: 'va-sched__times va-hol__times' }, from, h('span', { class: 'va-sched__dash', 'aria-hidden': 'true', text: '–' }), to),
          h('span', { class: 'va-sched__off', text: 'Выходной' }),
          note, del);
        rows.appendChild(row);
        if (focusIdx === i) setTimeout(function () { date.focus(); }, 0);
      });
      tools.innerHTML = '';
      tools.appendChild(K.btn('Добавить день', {
        icon: 'plus', variant: 'soft',
        onClick: function () { var b = arr(); b.push({ date: L.time.addDays(today, 1).iso, time: '', note: '' }); save(b, true); draw(); }
      }));
      tools.appendChild(K.btn('Шаблон: новогодние дни', {
        icon: 'tree-pine',
        onClick: function () {
          var y = L.time.parts().y, b = arr(), have = {};
          b.forEach(function (o) { have[o.date] = true; });
          var add = [
            { date: y + '-12-31', time: '10:00-16:00', note: 'Предпраздничный день' },
            { date: (y + 1) + '-01-01', time: '', note: 'С Новым годом!' },
            { date: (y + 1) + '-01-02', time: '', note: 'Праздничный выходной' }
          ].filter(function (o) { return !have[o.date] && o.date >= today; });
          if (!add.length) { K.toast('Эти дни уже есть в списке', 'info'); return; }
          save(b.concat(add), true); draw();
          K.toast('Добавлено дней: ' + add.length + '. Проверьте часы — это только шаблон.', 'success');
        }
      }));
      var pastN = a.filter(function (o) { return o.date && o.date < today; }).length;
      if (pastN) tools.appendChild(K.btn('Убрать прошедшие (' + pastN + ')', {
        icon: 'trash-2',
        onClick: function () { save(arr().filter(function (o) { return !o.date || o.date >= today; })); draw(); }
      }));
    }
    draw();
    return h('div', { class: 'va-hol', role: 'group', 'aria-label': 'Особые дни' },
      h('p', { class: 'adm-field__label field__label', text: 'Особые дни' }),
      h('p', { class: 'adm-field__hint field__hint', text: 'Праздники, короткие дни, отпуск. В эти дни сайт покажет особое время, а закрытый день нельзя будет выбрать при записи.' }),
      rows, tools);
  }

  /* ---------- Координаты одной строкой + производные ссылки ---------- */
  function parseCoords(s) {
    s = String(s || '').trim().replace(/[()°]/g, '');
    if (!s) return null;
    var parts;
    if (s.indexOf(';') !== -1) parts = s.split(';');
    else if (/,\s+/.test(s)) parts = s.split(/,\s+/);
    else if (/\s+/.test(s)) parts = s.split(/\s+/);
    else if ((s.match(/,/g) || []).length === 1) parts = s.split(',');
    else return null;
    if (parts.length !== 2) return null;
    var a = parseFloat(parts[0].replace(',', '.')), b = parseFloat(parts[1].replace(',', '.'));
    if (!isFinite(a) || !isFinite(b)) return null;
    if (Math.abs(a) > 90 && Math.abs(b) <= 90) { var t = a; a = b; b = t; } /* долгота, широта → широта, долгота */
    if (Math.abs(a) > 90 || Math.abs(b) > 180) return null;
    return { lat: Math.round(a * 1e6) / 1e6, lon: Math.round(b * 1e6) / 1e6 };
  }
  function updateDerivedLinks(p) {
    var A = window.Admin, loc = A.get(p) || {}, lat = Number(loc.lat), lon = Number(loc.lon);
    var old = loc.links || {}, links = Object.assign({ gis: '', gisRoute: '', yandex: '', yandexRoute: '' }, old);
    if (isFinite(lat) && isFinite(lon) && lat && lon) {
      links.yandex = 'https://yandex.ru/maps/?pt=' + lon + ',' + lat + '&z=17&l=map';
      links.yandexRoute = 'https://yandex.ru/maps/?rtext=~' + lat + '%2C' + lon + '&rtt=auto';
      var m = String(links.gis || '').match(/2gis\.ru\/([a-z0-9_-]+)\/firm\/(\d+)/i);
      links.gisRoute = m ? 'https://2gis.ru/' + m[1] + '/directions/points/%7C' + lon + '%2C' + lat + '%3B' + m[2] : '';
    }
    if (JSON.stringify(links) !== JSON.stringify(old)) A.set(p + '.links', links);
  }
  function coordsField(p) {
    var A = window.Admin, K = window.AdminViewsA, h = K.h;
    var id = 'va-co-' + Math.random().toString(36).slice(2, 8);
    var inp = h('input', { class: 'input', id: id, type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '56.111427, 92.920551' });
    var lat = A.get(p + '.lat'), lon = A.get(p + '.lon');
    inp.value = (lat != null && lat !== '' && lon != null && lon !== '') ? lat + ', ' + lon : '';
    var line = K.live('va-derived');
    var map = h('a', { class: 'va-maplink', target: '_blank', rel: 'noopener noreferrer', html: K.icon('map') + '<span>Проверить на карте</span>' });
    function paint(c) {
      if (c) {
        map.href = 'https://yandex.ru/maps/?pt=' + c.lon + ',' + c.lat + '&z=17&l=map';
        map.hidden = false;
        line.className = 'va-live va-derived is-ok';
        line.innerHTML = K.icon('map-pin') + '<span>Широта ' + c.lat + ', долгота ' + c.lon + '</span>';
      } else {
        map.hidden = true;
        line.className = 'va-live va-derived' + (inp.value.trim() ? ' is-warn' : '');
        line.innerHTML = inp.value.trim() ? K.icon('triangle-alert') + '<span>Введите два числа через запятую: широту и долготу, например 56.111427, 92.920551</span>' : '';
      }
    }
    paint(parseCoords(inp.value));
    inp.addEventListener('input', window.Lilu.debounce(function () {
      var c = parseCoords(inp.value);
      paint(c);
      if (c) { A.set(p + '.lat', c.lat); A.set(p + '.lon', c.lon); updateDerivedLinks(p); }
      else if (!inp.value.trim()) { A.set(p + '.lat', null); A.set(p + '.lon', null); }
    }, 350));
    return h('div', { class: 'adm-field field va-coords' },
      h('label', { class: 'adm-field__label field__label', for: id, text: 'Координаты на карте' }),
      inp, line, map,
      h('p', { class: 'adm-field__hint field__hint', text: 'Нужны для карты и кнопки «Маршрут». В Яндекс Картах нажмите на здание: координаты есть в карточке места, скопируйте их сюда.' }));
  }

  function locationEditor(v, p, item, i) {
    var A = window.Admin, K = window.AdminViewsA, L = window.Lilu, h = K.h;
    var gis = K.f('text', { path: p + '.links.gis', label: 'Карточка в 2ГИС', type: 'url', placeholder: 'https://2gis.ru/krasnoyarsk/firm/…', hint: 'Откройте место в 2ГИС и скопируйте адрес страницы. По нему клиенты построят маршрут.' });
    var gisInput = K.inputOf(gis);
    if (gisInput) gisInput.addEventListener('input', L.debounce(function () { updateDerivedLinks(p); }, 400));

    var status = K.live('va-locstatus');
    function syncStatus() {
      var loc = A.get(p);
      if (!loc) return;
      var st = L.time.status(loc);
      status.innerHTML = '<span class="va-dot' + (st.open ? ' is-open' : '') + '" aria-hidden="true"></span><span>Сейчас на сайте: «' + K.esc(st.text || 'часы не указаны') + '»</span>';
    }
    syncStatus();
    var off = v.watch(L.debounce(function () {
      if (!status.isConnected) { if (off) off(); return; }   /* список перерисовал карточку — старая подписка не нужна */
      syncStatus();
    }, 200));
    var timer = setInterval(function () { if (!status.isConnected) { clearInterval(timer); return; } syncStatus(); }, 60000);
    v.cleanup(function () { clearInterval(timer); });

    return [
      i === 0 ? K.note('Первый адрес — салон: по его часам клиенты выбирают время записи на сайте.', { tone: 'info', icon: 'calendar-check' }) : null,
      K.row(
        K.f('text', { path: p + '.kind', label: 'Что по этому адресу', maxlength: 40, placeholder: 'Груминг-салон' }),
        K.f('text', { path: p + '.title', label: 'Название', maxlength: 60, placeholder: 'Салон «ЛиЛу»' })
      ),
      K.f('text', { path: p + '.address', label: 'Адрес', maxlength: 120, placeholder: 'ул. Славы, 7' }),
      K.row(
        K.f('text', { path: p + '.area', label: 'Район', maxlength: 80, placeholder: 'Солнечный, Советский район' }),
        K.f('text', { path: p + '.city', label: 'Город', maxlength: 40 }),
        K.f('text', { path: p + '.zip', label: 'Индекс', maxlength: 6, placeholder: '660132' })
      ),
      coordsField(p),
      gis,
      scheduleEditor(p + '.schedule'),
      status,
      holidaysEditor(p + '.holidays'),
      K.f('text', { path: p + '.note', label: 'Примечание под адресом', maxlength: 80, placeholder: 'По предварительной записи' }),
      K.f('tags', { path: p + '.features', label: 'Удобства', placeholder: 'Например: Пандус у входа', hint: 'Короткие пометки: пандус, парковка, вход со двора.' })
    ].filter(Boolean);
  }

  function build(v) {
    var A = window.Admin, K = window.AdminViewsA, L = window.Lilu, h = K.h;
    var body = K.page(v.container, {
      title: 'Контакты и часы',
      lead: 'Телефоны, мессенджеры, адреса и расписание. Всё, что клиенту нужно, чтобы связаться и приехать.'
    });

    body.appendChild(K.group.apply(null, [{ title: 'Телефоны', icon: 'phone', hint: 'Пишите номер так, как удобно читать. Ссылку для звонка сайт соберёт сам.' }]
      .concat(phoneField(v, 'contacts.phone', 'contacts.phoneHref', 'Основной телефон', 'На него звонят кнопки «Позвонить» и «Записаться по телефону».'))
      .concat(phoneField(v, 'contacts.phone2', 'contacts.phone2Href', 'Второй телефон', 'Необязательно. Например, городской номер магазина.'))
      .concat([K.f('text', { path: 'contacts.phone2Note', label: 'Подпись ко второму телефону', maxlength: 30, placeholder: 'городской' })])));

    var checks = h('div', { class: 'va-linkchecks' });
    function syncLinks() {
      var items = [
        ['Telegram', L.links.telegram(A.get('contacts.telegram'))],
        ['MAX', A.get('contacts.max')],
        ['VK', L.links.vk(A.get('contacts.vk'))],
        ['WhatsApp', L.links.whatsapp(A.get('contacts.whatsapp'))],
        ['Почта', A.get('contacts.email') ? 'mailto:' + A.get('contacts.email') : '']
      ].filter(function (x) { return x[1]; });
      checks.innerHTML = '';
      if (!items.length) return;
      checks.appendChild(h('span', { class: 'va-linkchecks__label', text: 'Проверьте, что ссылки открываются:' }));
      items.forEach(function (x) {
        var bad = x[0] === 'MAX' && !/^https:\/\/(web\.)?max\.ru\//.test(x[1]);
        checks.appendChild(h('a', { class: 'chip va-linkchecks__chip' + (bad ? ' is-warn' : ''), href: x[1], target: '_blank', rel: 'noopener noreferrer', html: K.icon(bad ? 'triangle-alert' : 'external-link') + '<span>' + K.esc(x[0]) + '</span>', title: bad ? 'Ссылка на MAX обычно начинается с https://max.ru/' : x[1] }));
      });
    }
    syncLinks();
    v.watch(L.debounce(syncLinks, 300));

    body.appendChild(K.group({ title: 'Мессенджеры и почта', icon: 'message-circle', hint: 'В России Telegram с 2026 года работает с перебоями, поэтому рядом всегда показываем телефон и MAX.' },
      K.f('text', { path: 'contacts.telegram', label: 'Telegram', maxlength: 64, placeholder: 'kristina_rybka', hint: 'Имя пользователя без @ или ссылка t.me/…' }),
      K.f('text', { path: 'contacts.max', label: 'MAX', type: 'url', maxlength: 200, placeholder: 'https://max.ru/u/…', hint: 'В приложении MAX откройте свой профиль, нажмите «Поделиться» и скопируйте ссылку.' }),
      K.row(
        K.f('text', { path: 'contacts.vk', label: 'ВКонтакте', maxlength: 120, placeholder: 'https://vk.com/…', hint: 'Необязательно.' }),
        K.f('text', { path: 'contacts.whatsapp', label: 'WhatsApp', maxlength: 30, placeholder: '+7 908 …', hint: 'Необязательно. Номер телефона.' })
      ),
      K.f('text', { path: 'contacts.email', label: 'Электронная почта', type: 'email', maxlength: 80 }),
      K.f('text', { path: 'contacts.bookingNote', label: 'Подпись о записи', maxlength: 80, placeholder: 'Салон работает по предварительной записи' }),
      checks
    ));

    body.appendChild(K.group({ title: 'Адреса и часы работы', icon: 'map-pin', hint: 'Нажмите на адрес, чтобы раскрыть его настройки.' },
      K.f('list', {
        path: 'locations', label: 'Адреса', addText: 'Добавить адрес', max: 4, sortable: false, collapsed: true,
        itemTitle: function (l) { return l ? ((l.kind || l.title || 'Адрес') + (l.address ? ': ' + l.address : '')) : 'Адрес'; },
        newItem: function () {
          var day = '10:00-18:00';
          return {
            id: A.uid ? A.uid('loc') : 'loc-' + Date.now(), kind: 'Филиал', title: '', address: '', area: '', city: 'Красноярск', zip: '',
            lat: null, lon: null,
            schedule: { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: day },
            holidays: [], note: '', features: [],
            links: { gis: '', gisRoute: '', yandex: '', yandexRoute: '' }
          };
        },
        render: function (p, item, i) { return locationEditor(v, p, item, i); }
      })
    ));
  }

  function register() {
    window.Admin.view('contacts', {
      title: 'Контакты и часы', icon: 'map-pin', group: 'site', order: 80, anchor: '#kontakty',
      render: function (container, ctx) { return window.AdminViewsA.mount(container, ctx, build); }
    });
  }
  if (window.Admin && window.Admin.view) register();
  else document.addEventListener('DOMContentLoaded', function () { if (window.Admin && window.Admin.view) register(); });
})();
