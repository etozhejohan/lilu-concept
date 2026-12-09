/* ЛиЛу, админка — экран «Юридическая информация» (content.legal) */
(function () {
  'use strict';

  /* ИНН физлица/ИП: 12 цифр, две контрольные */
  function checkInn(raw) {
    var s = String(raw || '').replace(/[\s-]/g, '');
    if (!s) return { state: 'empty', text: 'ИНН пока не указан. Его можно найти в свидетельстве о постановке на учёт или в личном кабинете налогоплательщика.' };
    if (/\D/.test(s)) return { state: 'bad', text: 'В ИНН должны быть только цифры.' };
    if (s.length === 10) return { state: 'bad', text: 'Это похоже на ИНН организации (10 цифр). У индивидуального предпринимателя ИНН из 12 цифр.' };
    if (s.length !== 12) return { state: 'bad', text: 'ИНН предпринимателя состоит из 12 цифр, сейчас ' + s.length + '.' };
    var d = s.split('').map(Number);
    var k1 = [7, 2, 4, 10, 3, 5, 9, 4, 6, 8], k2 = [3, 7, 2, 4, 10, 3, 5, 9, 4, 6, 8];
    var c1 = k1.reduce(function (a, k, i) { return a + k * d[i]; }, 0) % 11 % 10;
    var c2 = k2.reduce(function (a, k, i) { return a + k * d[i]; }, 0) % 11 % 10;
    if (c1 !== d[10] || c2 !== d[11]) return { state: 'bad', text: 'Контрольные цифры не сходятся: возможно, опечатка. Сверьте ИНН с документом.' };
    return { state: 'ok', text: 'ИНН выглядит правильно.' };
  }
  /* ОГРНИП: 15 цифр, контрольная — остаток от деления первых 14 на 13, затем на 10 */
  function checkOgrnip(raw) {
    var s = String(raw || '').replace(/[\s-]/g, '');
    if (!s) return { state: 'empty', text: 'ОГРНИП пока не указан. Он есть в листе записи ЕГРИП, который выдали при регистрации ИП.' };
    if (/\D/.test(s)) return { state: 'bad', text: 'В ОГРНИП должны быть только цифры.' };
    if (s.length === 13) return { state: 'bad', text: 'Это похоже на ОГРН организации (13 цифр). У предпринимателя ОГРНИП из 15 цифр.' };
    if (s.length !== 15) return { state: 'bad', text: 'ОГРНИП состоит из 15 цифр, сейчас ' + s.length + '.' };
    var r = 0;
    for (var i = 0; i < 14; i++) r = (r * 10 + Number(s.charAt(i))) % 13;
    if (r % 10 !== Number(s.charAt(14))) return { state: 'bad', text: 'Контрольная цифра не сходится: возможно, опечатка. Сверьте ОГРНИП с документом.' };
    if (s.charAt(0) !== '3') return { state: 'warn', text: 'ОГРНИП предпринимателя обычно начинается с 3. Проверьте номер.' };
    return { state: 'ok', text: 'ОГРНИП выглядит правильно.' };
  }

  /* Поле с цифрами: inputmode, очистка пробелов при уходе с поля, живая проверка */
  function digitsField(v, path, label, maxlength, check, placeholder) {
    var A = window.Admin, K = window.AdminViewsA;
    var field = K.f('text', { path: path, label: label, placeholder: placeholder });  /* без maxlength: номер могут вставить с пробелами, длину объясняет проверка ниже */
    void maxlength;
    var inp = K.inputOf(field);
    if (inp) {
      inp.setAttribute('inputmode', 'numeric');
      inp.setAttribute('autocomplete', 'off');
      inp.addEventListener('blur', function () {
        var clean = inp.value.replace(/[\s-]/g, '');
        if (clean !== inp.value) {
          inp.value = clean;
          inp.dispatchEvent(new Event('input', { bubbles: true }));
          inp.dispatchEvent(new Event('change', { bubbles: true }));
          if (A.get(path) !== clean) A.set(path, clean);
        }
      });
    }
    var line = K.live('va-validate');
    function sync() {
      var r = check(A.get(path));
      line.className = 'va-live va-validate is-' + r.state;
      line.innerHTML = K.icon(r.state === 'ok' ? 'circle-check' : r.state === 'empty' ? 'info' : 'triangle-alert') + '<span>' + K.esc(r.text) + '</span>';
      field.classList.toggle('is-invalid', r.state === 'bad');
    }
    sync();
    v.watch(sync);
    return [field, line];
  }

  var DOCS = [
    { href: 'privacy.html', title: 'Политика обработки персональных данных', icon: 'shield-check' },
    { href: 'consent.html', title: 'Согласие на обработку персональных данных', icon: 'check' },
    { href: 'consent-publish.html', title: 'Согласие на публикацию отзыва', icon: 'message-square-text' },
    { href: 'consent-ads.html', title: 'Согласие на напоминания и новости', icon: 'bell' },
    { href: 'cookies.html', title: 'Политика использования cookie', icon: 'cookie' },
    { href: 'terms.html', title: 'Условия оказания услуг', icon: 'file-text' }
  ];

  function build(v) {
    var A = window.Admin, K = window.AdminViewsA, L = window.Lilu, h = K.h;
    var body = K.page(v.container, {
      title: 'Юридическая информация',
      lead: 'Эти данные закон требует показывать на сайте. Они появятся в подвале и сами подставятся во все документы: политику, согласия и условия.'
    });

    var summary = h('div', { class: 'va-legalsum', 'aria-live': 'polite' });
    function syncSummary() {
      var lg = A.get('legal') || {}, inn = checkInn(lg.inn).state === 'ok', og = checkOgrnip(lg.ogrnip).state === 'ok';
      summary.innerHTML = '';
      [['ИНН', inn], ['ОГРНИП', og], ['Номер в реестре РКН', !!lg.rknNumber]].forEach(function (x) {
        summary.appendChild(h('span', { class: 'va-legalsum__chip' + (x[1] ? ' is-ok' : ''), html: K.icon(x[1] ? 'circle-check' : 'circle-dot') + '<span>' + K.esc(x[0]) + '</span>' }));
      });
    }
    syncSummary();
    v.watch(L.debounce(syncSummary, 150));
    body.appendChild(summary);

    body.appendChild(K.group({ title: 'Предприниматель', icon: 'user-round' },
      K.f('text', { path: 'legal.ownerFull', label: 'Полное наименование', maxlength: 160, hint: 'Как в документах: «Индивидуальный предприниматель Фамилия Имя Отчество».' }),
      K.f('text', { path: 'legal.ownerShort', label: 'Кратко', maxlength: 60, placeholder: 'ИП Рыбалкина К. Л.' })
    ));

    body.appendChild(K.group.apply(null, [{ title: 'Регистрация', icon: 'badge-check', hint: 'Номера проверяются автоматически: если есть опечатка, вы сразу увидите подсказку.' }]
      .concat(digitsField(v, 'legal.inn', 'ИНН', 12, checkInn, '12 цифр'))
      .concat(digitsField(v, 'legal.ogrnip', 'ОГРНИП', 15, checkOgrnip, '15 цифр'))
      .concat([
        K.f('text', { path: 'legal.registeredBy', label: 'Кем зарегистрирован ИП', maxlength: 160, hint: 'Налоговая из листа записи ЕГРИП, например: «Межрайонная ИФНС России № … по Красноярскому краю».' }),
        K.f('text', { path: 'legal.legalAddress', label: 'Адрес для претензий и писем', maxlength: 200, hint: 'Можно указать адрес салона. Домашний адрес публиковать не нужно.' })
      ])));

    body.appendChild(K.group({ title: 'Обращения о персональных данных', icon: 'mail', hint: 'Сюда клиенты пишут, если хотят узнать, изменить или удалить свои данные. Отвечать нужно в течение 10 рабочих дней.' },
      K.row(
        K.f('text', { path: 'legal.email', label: 'Почта', type: 'email', maxlength: 80 }),
        K.f('text', { path: 'legal.phone', label: 'Телефон', type: 'tel', maxlength: 24 })
      )
    ));

    body.appendChild(K.group({ title: 'Роскомнадзор', icon: 'shield-check' },
      K.note('Перед тем как сайт начнёт принимать заявки, нужно подать уведомление об обработке персональных данных на <a href="https://pd.rkn.gov.ru/" target="_blank" rel="noopener noreferrer">pd.rkn.gov.ru</a>. Это бесплатно, можно через Госуслуги. Когда вас внесут в реестр, впишите номер ниже.', { tone: 'warn', icon: 'triangle-alert', html: true }),
      K.f('text', { path: 'legal.rknNumber', label: 'Регистрационный номер в реестре операторов', maxlength: 40, placeholder: 'например, 24-26-012345' })
    ));

    var list = h('ul', { class: 'va-docs', role: 'list' });
    DOCS.forEach(function (d) {
      list.appendChild(h('li', { class: 'va-docs__item' },
        h('span', { class: 'va-docs__icon', html: K.icon(d.icon) }),
        h('span', { class: 'va-docs__title', text: d.title }),
        h('a', { class: 'btn btn--sm btn--ghost', href: '../' + d.href, target: '_blank', rel: 'noopener', html: K.icon('external-link') + '<span>Открыть</span>', 'aria-label': 'Открыть: ' + d.title })));
    });
    body.appendChild(K.group({ title: 'Документы на сайте', icon: 'scroll-text', hint: 'Документы — шаблоны, их стоит показать юристу. Реквизиты в них подставляются из этого экрана.' },
      K.f('date', { path: 'legal.docsDate', label: 'Дата редакции документов', hint: 'Меняйте, когда меняются условия обработки данных.' }),
      list
    ));
  }

  function register() {
    window.Admin.view('legal', {
      title: 'Юридическая информация', icon: 'scroll-text', group: 'settings', order: 50,
      render: function (container, ctx) { return window.AdminViewsA.mount(container, ctx, build); }
    });
  }
  if (window.Admin && window.Admin.view) register();
  else document.addEventListener('DOMContentLoaded', function () { if (window.Admin && window.Admin.view) register(); });
})();
