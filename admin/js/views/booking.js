/* ЛиЛу, админка — экран «Онлайн-запись» (тексты и настройки формы content.booking) */
(function () {
  'use strict';

  function build(v) {
    var A = window.Admin, K = window.AdminViewsA, L = window.Lilu, h = K.h;
    var body = K.page(v.container, {
      title: 'Онлайн-запись',
      lead: 'Форма, через которую клиенты оставляют заявку. Здесь — её тексты и что спрашивать у клиента.'
    });

    body.appendChild(K.note('Заявки приходят в раздел «Заявки» этой панели. Чтобы узнавать о них сразу, включите уведомления на почту, в Telegram или MAX.', {
      tone: 'info', icon: 'bell-ring', action: K.goBtn('Настроить уведомления', 'settings', 'bell')
    }));

    body.appendChild(K.group({ title: 'Тексты раздела', icon: 'type' },
      K.f('text', { path: 'booking.title', label: 'Заголовок', maxlength: 60 }),
      K.f('textarea', { path: 'booking.lead', label: 'Текст под заголовком', rows: 2, maxlength: 220, hint: 'Объясните, что будет после заявки: например, что вы перезвоните и подтвердите время.' }),
      K.f('text', { path: 'booking.altTitle', label: 'Подпись над телефоном и мессенджерами', maxlength: 80, placeholder: 'Удобнее голосом или в мессенджере?' })
    ));

    /* Предпросмотр слотов времени на завтра по часам салона */
    var slotsLine = K.live('va-slots');
    function syncSlots() {
      var locs = A.get('locations') || [];
      var salon = locs.filter(function (l) { return l && l.id === 'salon'; })[0] || locs[0];
      slotsLine.innerHTML = '';
      if (!A.get('booking.askDate')) { slotsLine.textContent = 'Клиент не выбирает дату: вы договоритесь о времени, когда перезвоните.'; return; }
      if (!salon) { slotsLine.textContent = 'Добавьте адрес и часы работы в «Контактах и часах».'; return; }
      var step = Number(A.get('booking.slotStep')) || 30, today = L.time.parts().iso, found = null;
      for (var i = 1; i <= 7 && !found; i++) {
        var d = L.time.addDays(today, i), s = L.time.slots(salon, d.iso, step);
        if (s.length) found = { iso: d.iso, slots: s };
      }
      if (!found) { slotsLine.textContent = 'По расписанию салона на ближайшую неделю нет свободного времени. Проверьте часы работы.'; return; }
      var label = L.fmt.date(found.iso, { weekday: 'long', year: undefined });
      slotsLine.appendChild(h('span', { class: 'va-slots__label', text: 'Так клиент увидит время на ' + label + ':' }));
      var wrap = h('span', { class: 'va-slots__list' });
      found.slots.slice(0, 12).forEach(function (s) { wrap.appendChild(h('span', { class: 'va-slots__chip', text: s })); });
      if (found.slots.length > 12) wrap.appendChild(h('span', { class: 'va-slots__more', text: 'и ещё ' + (found.slots.length - 12) }));
      slotsLine.appendChild(wrap);
    }
    syncSlots();
    v.watch(L.debounce(syncSlots, 200));

    var dateBox = K.box('',
      K.row(
        K.f('number', { path: 'booking.daysAhead', label: 'На сколько дней вперёд', min: 3, max: 90, step: 1, suffix: 'дней', hint: 'Сколько дней показывать в календаре.' }),
        K.f('select', { path: 'booking.slotStep', label: 'Шаг времени', options: [{ value: 15, label: 'каждые 15 минут' }, { value: 30, label: 'каждые 30 минут' }, { value: 60, label: 'каждый час' }] })
      ));
    function syncDate() { dateBox.hidden = !A.get('booking.askDate'); }
    syncDate();
    v.watch(syncDate);

    body.appendChild(K.group({ title: 'Что спрашивать', icon: 'clipboard-list' },
      K.f('tags', { path: 'booking.petTypes', label: 'Кто бывает у вас', placeholder: 'Например: Хорёк', hint: 'Варианты кнопок «Собака», «Кошка», «Другое».' }),
      K.f('toggle', { path: 'booking.askDate', label: 'Предлагать выбрать дату и время', hint: 'Клиент выбирает удобное время, а вы подтверждаете его звонком. Закрытые дни и праздники выбрать нельзя.' }),
      dateBox,
      slotsLine
    ));

    body.appendChild(K.group({ title: 'После отправки', icon: 'party-popper', hint: 'Что клиент увидит, когда нажмёт «Отправить».' },
      K.f('text', { path: 'booking.successTitle', label: 'Заголовок', maxlength: 60 }),
      K.f('textarea', { path: 'booking.successText', label: 'Текст', rows: 2, maxlength: 220 })
    ));

    /* шаг времени хранится числом: ядро может вернуть строку из select */
    v.watch(function () {
      var s = A.get('booking.slotStep');
      if (typeof s === 'string' && s !== '' && isFinite(Number(s))) A.set('booking.slotStep', Number(s));
    });
  }

  function register() {
    window.Admin.view('booking', {
      title: 'Онлайн-запись', icon: 'calendar-check', group: 'site', order: 75, anchor: '#zapis',
      render: function (container, ctx) { return window.AdminViewsA.mount(container, ctx, build); }
    });
  }
  if (window.Admin && window.Admin.view) register();
  else document.addEventListener('DOMContentLoaded', function () { if (window.Admin && window.Admin.view) register(); });
})();
