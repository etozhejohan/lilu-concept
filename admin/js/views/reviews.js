/* =====================================================================
   ЛиЛу — админка: «Отзывы»
   Модерация отзывов, присланных с сайта (reviews.php), редактор
   опубликованных отзывов (content.reviews.items), рейтинг и темы.
   ===================================================================== */
(function () {
  'use strict';
  var A = window.Admin, L = window.Lilu;
  if (!A || !L || typeof A.view !== 'function') { if (window.console) console.warn('[ЛиЛу] views/reviews.js: нет window.Admin'); return; }
  var h = L.h;
  var ITEMS = 'reviews.items';

  /* ---------- помощники ---------- */
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  function toast(msg, type) { if (A.ui && A.ui.toast) A.ui.toast(msg, type || 'info'); else L.ui.toast(msg, { type: type || 'info' }); }
  function ask(o) { return (A.ui && A.ui.confirm) ? A.ui.confirm(o) : Promise.resolve(window.confirm((o.title || '') + '\n\n' + (o.text || ''))); }
  function newId(p) { return A.uid ? A.uid(p) : L.uid(p); }
  function today() { return L.time.parts().iso; }
  function btn(label, icon, cls, onClick, attrs) {
    var b = h('button', Object.assign({ type: 'button', class: 'btn ' + (cls || 'btn--ghost btn--sm') }, attrs || {}));
    b.innerHTML = (icon ? L.icon(icon) : '') + '<span>' + L.esc(label) + '</span>';
    if (onClick) b.addEventListener('click', onClick);
    return b;
  }
  function ibtn(icon, label, onClick, cls) {
    var b = h('button', { type: 'button', class: 'vb-ibtn' + (cls ? ' ' + cls : ''), 'aria-label': label, title: label, html: L.icon(icon) });
    if (onClick) b.addEventListener('click', onClick);
    return b;
  }
  function row() { var kids = Array.prototype.slice.call(arguments); return (A.fields && A.fields.row) ? A.fields.row.apply(null, kids) : h('div', { class: 'vb-row' }, kids); }
  function group(opts) { var kids = Array.prototype.slice.call(arguments, 1); return (A.fields && A.fields.group) ? A.fields.group.apply(null, [opts].concat(kids)) : h('section', { class: 'vb-card' }, h('h2', { class: 'vb-card__title', text: opts.title }), kids); }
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
  function emptyState(o) {
    if (A.ui && A.ui.empty) return A.ui.empty(o);
    var act = o.action ? btn(o.action.text, o.action.icon || 'plus', 'btn--primary btn--sm', o.action.onClick) : null;
    return h('div', { class: 'vb-empty' }, h('div', { class: 'vb-empty__icon', html: L.icon(o.icon || 'message-square-heart', { size: 'lg' }) }), h('h3', { class: 'vb-empty__title', text: o.title }), o.text ? h('p', { class: 'vb-empty__text', text: o.text }) : null, act);
  }
  function starsHtml(n) {
    n = Math.max(0, Math.min(5, Math.round(Number(n) || 0)));
    var s = '';
    for (var i = 1; i <= 5; i++) s += '<span class="vb-star' + (i <= n ? ' is-on' : '') + '">' + L.icon('star', { size: 'sm' }) + '</span>';
    return '<span class="vb-stars-view" role="img" aria-label="Оценка ' + n + ' из 5">' + s + '</span>';
  }
  function ago(iso) {
    var t = new Date(iso).getTime();
    if (!isFinite(t)) return '';
    var m = Math.floor(Math.max(0, Date.now() - t) / 60000);
    if (m < 1) return 'только что';
    if (m < 60) return m + ' ' + L.fmt.plural(m, ['минуту', 'минуты', 'минут']) + ' назад';
    var p = L.time.parts(new Date(t)), now = L.time.parts();
    if (p.iso === now.iso) { var hr = Math.floor(m / 60); return hr + ' ' + L.fmt.plural(hr, ['час', 'часа', 'часов']) + ' назад'; }
    if (p.iso === L.time.addDays(now.iso, -1).iso) return 'вчера в ' + pad(p.hh) + ':' + pad(p.mm);
    return L.fmt.date(iso, { day: 'numeric', month: 'long', year: p.y === now.y ? undefined : 'numeric' });
  }
  function fetchPending() {
    return A.api('GET', 'reviews.php').then(function (j) {
      return ((j && (j.items || j.reviews)) || []).filter(function (r) { return !r.status || r.status === 'pending'; })
        .sort(function (a, b) { return String(b.createdAt || '').localeCompare(String(a.createdAt || '')); });
    });
  }
  function items() { var v = A.get(ITEMS, []); return Array.isArray(v) ? v : []; }
  function animateOut(el, done) {
    if (!L.motion.ok || !el.animate) { done(); return; }
    var hgt = el.offsetHeight;
    el.style.overflow = 'hidden';
    el.animate([
      { height: hgt + 'px', opacity: 1, transform: 'none' },
      { height: hgt + 'px', opacity: 0, transform: 'translateY(-14px) scale(.96)', offset: .5 },
      { height: '0px', opacity: 0, transform: 'translateY(-14px) scale(.96)', marginTop: '0px', marginBottom: '0px', paddingTop: '0px', paddingBottom: '0px' }
    ], { duration: 480, easing: 'cubic-bezier(.65,0,.35,1)' }).onfinish = done;
  }

  /* Переключатель, которым управляем сами (значение можно обновлять снаружи) */
  function switchEl(label, hint, checked, onChange) {
    var input = h('input', { type: 'checkbox', role: 'switch', class: 'vb-switch__input' });
    input.checked = !!checked;
    input.addEventListener('change', function () { onChange(input.checked); });
    var el = h('label', { class: 'vb-switch' }, input, h('span', { class: 'vb-switch__track', 'aria-hidden': 'true' }, h('span', { class: 'vb-switch__thumb' })),
      h('span', { class: 'vb-switch__text' }, h('span', { class: 'vb-switch__label', text: label }), hint ? h('span', { class: 'vb-switch__hint', text: hint }) : null));
    return { el: el, input: input };
  }

  /* Поле-оценка звёздами, привязанное к пути черновика */
  function starField(path, label) {
    var id = 'vb-st-' + Math.random().toString(36).slice(2, 8);
    var wrap = h('div', { class: 'field vb-starfield' });
    var lab = h('span', { class: 'field__label', id: id, text: label || 'Оценка' });
    var group_ = h('div', { class: 'vb-stars', role: 'radiogroup', 'aria-labelledby': id });
    var btns = [];
    function paint(v) {
      btns.forEach(function (b, i) {
        var on = i + 1 <= v;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-checked', String(i + 1 === v));
        b.tabIndex = (i + 1 === (v || 1)) ? 0 : -1;
      });
    }
    function setV(v, focus) {
      v = Math.max(1, Math.min(5, v));
      A.set(path, v); paint(v);
      if (focus) btns[v - 1].focus();
      var b = btns[v - 1]; b.classList.remove('is-pop'); void b.offsetWidth; b.classList.add('is-pop');
    }
    for (var i = 1; i <= 5; i++) {
      (function (n) {
        var b = h('button', { type: 'button', class: 'vb-stars__btn', role: 'radio', 'aria-label': n + ' из 5', html: L.icon('star') });
        b.addEventListener('click', function () { setV(n, false); });
        b.addEventListener('keydown', function (e) {
          var cur = Number(A.get(path, 5)) || 5;
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); setV(cur + 1, true); }
          if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); setV(cur - 1, true); }
        });
        btns.push(b); group_.appendChild(b);
      })(i);
    }
    paint(Number(A.get(path, 5)) || 5);
    wrap.appendChild(lab); wrap.appendChild(group_);
    return wrap;
  }

  /* ---------- экран ---------- */
  A.view('reviews', {
    title: 'Отзывы',
    icon: 'message-square-heart',
    group: 'site',
    order: 70,
    anchor: '#otzyvy',
    badge: function () { return fetchPending().then(function (l) { return l.length; }).catch(function () { return 0; }); },
    render: function (root) {
      var state = { tab: 'pending', pending: [], loaded: false, open: new Set(), justAdded: null };
      var sortable = null;
      var TAB_IDS = ['pending', 'site', 'rating'];
      var TAB_LABEL = { pending: 'На модерации', site: 'На сайте', rating: 'Рейтинг и темы' };

      var pg = page(root, {
        title: 'Отзывы',
        lead: 'Отзывы, которые клиенты оставили на сайте, ждут вашего решения. На сайте появляются только одобренные.',
        actions: [btn('Добавить отзыв вручную', 'plus', 'btn--soft btn--sm', function () { selectTab('site'); addManual(); })]
      });
      var wrap = h('div', { class: 'vb-rv' });
      pg.body.appendChild(wrap);

      var tabs = h('div', { class: 'vb-tabs', role: 'tablist', 'aria-label': 'Разделы отзывов' });
      var tabBtns = {}, panels = {};
      TAB_IDS.forEach(function (t) {
        var b = h('button', { type: 'button', class: 'vb-tab', role: 'tab', id: 'vb-rv-tab-' + t, 'aria-controls': 'vb-rv-panel-' + t, 'aria-selected': String(t === state.tab), tabindex: t === state.tab ? '0' : '-1' },
          h('span', { class: 'vb-tab__label', text: TAB_LABEL[t] }), t !== 'rating' ? h('span', { class: 'vb-tab__count num', text: '0' }) : null);
        b.addEventListener('click', function () { selectTab(t, true); });
        tabBtns[t] = b; tabs.appendChild(b);
        panels[t] = h('div', { class: 'vb-rv__panel', role: 'tabpanel', id: 'vb-rv-panel-' + t, 'aria-labelledby': 'vb-rv-tab-' + t });
        panels[t].hidden = t !== state.tab;
      });
      tabs.addEventListener('keydown', function (e) {
        var i = TAB_IDS.indexOf(state.tab);
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); selectTab(TAB_IDS[(i + (e.key === 'ArrowRight' ? 1 : TAB_IDS.length - 1)) % TAB_IDS.length], true); }
      });
      wrap.appendChild(h('div', { class: 'vb-toolbar vb-toolbar--tabs' }, tabs));
      TAB_IDS.forEach(function (t) { wrap.appendChild(panels[t]); });

      function selectTab(t, focus) {
        state.tab = t;
        TAB_IDS.forEach(function (x) { tabBtns[x].setAttribute('aria-selected', String(x === t)); tabBtns[x].tabIndex = x === t ? 0 : -1; panels[x].hidden = x !== t; });
        if (focus) tabBtns[t].focus();
        if (t === 'site') renderSite();
        if (t === 'rating' && !panels.rating.childNodes.length) renderRating();
      }
      function setCount(t, n) {
        var el = tabBtns[t] && tabBtns[t].querySelector('.vb-tab__count');
        if (!el) return;
        var v = String(n);
        if (el.textContent !== v) { el.textContent = v; el.classList.remove('is-bump'); void el.offsetWidth; el.classList.add('is-bump'); }
        tabBtns[t].classList.toggle('has-items', n > 0);
      }

      /* ===== На модерации ===== */
      function renderPending() {
        var p = panels.pending;
        p.innerHTML = '';
        setCount('pending', state.pending.length);
        if (!state.loaded) {
          for (var i = 0; i < 2; i++) p.appendChild(h('div', { class: 'vb-skel vb-skel--card', 'aria-hidden': 'true' }, h('span', { class: 'vb-skel__line w40' }), h('span', { class: 'vb-skel__line w90' }), h('span', { class: 'vb-skel__line w70' })));
          return;
        }
        if (!A.get('reviews.allowSubmit', true)) {
          var on = btn('Включить', 'toggle-right', 'btn--soft btn--sm', function () { A.set('reviews.allowSubmit', true); toast('Форма отзыва включена. Сохраните изменения.', 'success'); renderPending(); });
          p.appendChild(h('div', { class: 'vb-note vb-note--warn' }, h('span', { html: L.icon('info') }), h('p', { text: 'Сейчас форма «Оставить отзыв» на сайте выключена, поэтому новые отзывы не приходят.' }), on));
        }
        if (!state.pending.length) {
          p.appendChild(emptyState({ icon: 'message-square-heart', title: 'Новых отзывов нет', text: 'Когда клиент оставит отзыв на сайте, он появится здесь. Вы прочитаете его и решите, публиковать ли.' }));
          return;
        }
        state.pending.forEach(function (r) { p.appendChild(pendingCard(r)); });
      }
      function pendingCard(r) {
        var art = h('article', { class: 'vb-pend', 'data-id': r.id });
        art.appendChild(h('div', { class: 'vb-bubble' },
          h('div', { class: 'vb-bubble__top', html: starsHtml(r.rating) + '<time class="vb-pend__time" datetime="' + L.esc(r.createdAt || '') + '">' + L.esc(ago(r.createdAt)) + '</time>' }),
          h('p', { class: 'vb-bubble__text', text: r.text || '' })));
        var who = h('p', { class: 'vb-pend__who' }, h('strong', { text: r.name || 'Без имени' }), r.pet ? h('span', { class: 'vb-muted', text: ', ' + r.pet }) : null,
          r.contact ? h('span', { class: 'vb-muted', text: ', для связи: ' + r.contact + ' (не публикуется)' }) : null);
        art.appendChild(who);
        var consents = h('div', { class: 'vb-pend__consents' });
        if (r.consentPublish !== false) consents.appendChild(h('span', { class: 'badge badge--mint', html: L.icon('check', { size: 'sm' }) + 'Согласие на публикацию получено' }));
        if (r.demo) consents.appendChild(h('span', { class: 'badge badge--sample', text: 'Демо' }));
        if (consents.childNodes.length) art.appendChild(consents);
        var pub = btn('Опубликовать', 'check', 'btn--primary btn--sm', function () { approve(r, art, pub); });
        var rej = btn('Отклонить', 'x', 'btn--ghost btn--sm', function () { reject(r, art); });
        art.appendChild(h('div', { class: 'vb-pend__actions' }, pub, rej));
        return art;
      }
      function approve(r, el, button) {
        L.$$('button', el).forEach(function (b) { b.disabled = true; });
        A.api('POST', 'reviews.php', { action: 'approve', id: r.id }).then(function (j) {
          var rv = (j && j.review) || {};
          var review = {
            id: rv.id || r.id || newId('r'),
            name: rv.name || r.name || 'Клиент',
            pet: rv.pet != null ? rv.pet : (r.pet || ''),
            text: rv.text || r.text || '',
            rating: Number(rv.rating || r.rating || 5),
            date: rv.date || today(),
            photo: '',
            sample: false
          };
          var next = L.clone(items());
          next.unshift(review);
          A.set(ITEMS, next);
          state.pending = state.pending.filter(function (x) { return x.id !== r.id; });
          setCount('pending', state.pending.length);
          setCount('site', next.length);
          if (A.ui && A.ui.confetti && button) { var b = button.getBoundingClientRect(); A.ui.confetti(b.left + b.width / 2, b.top + b.height / 2); }
          animateOut(el, function () { el.remove(); if (!state.pending.length) renderPending(); });
          A.emit && A.emit('reviews:changed', { approved: review.id });
          return Promise.resolve(A.save ? A.save() : true).then(function (saved) {
            if (saved === false) toast('Отзыв добавлен в список, но сайт пока не обновлён. Нажмите «Сохранить изменения».', 'error');
            else toast('Отзыв опубликован на сайте', 'success');
          }, function () {
            toast('Отзыв добавлен в список, но сайт пока не обновлён. Нажмите «Сохранить изменения».', 'error');
          });
        }, function (e) {
          L.$$('button', el).forEach(function (b) { b.disabled = false; });
          toast(e && e.message ? e.message : 'Не получилось опубликовать отзыв', 'error');
        });
      }
      function reject(r, el) {
        ask({ title: 'Отклонить отзыв?', text: 'Отзыв не появится на сайте и будет удалён из очереди.', ok: 'Отклонить', cancel: 'Отмена', danger: true }).then(function (yes) {
          if (!yes) return;
          A.api('POST', 'reviews.php', { action: 'reject', id: r.id }).then(function () {
            state.pending = state.pending.filter(function (x) { return x.id !== r.id; });
            setCount('pending', state.pending.length);
            animateOut(el, function () { el.remove(); if (!state.pending.length) renderPending(); });
            A.emit && A.emit('reviews:changed', { rejected: r.id });
            toast('Отзыв отклонён', 'info');
          }, function (e) { toast(e && e.message ? e.message : 'Не получилось отклонить отзыв', 'error'); });
        });
      }
      function loadPending() {
        return fetchPending().then(function (list) { state.pending = list; state.loaded = true; renderPending(); }, function (e) {
          state.loaded = true; state.pending = [];
          panels.pending.innerHTML = '';
          panels.pending.appendChild(h('div', { class: 'vb-empty vb-empty--error' },
            h('div', { class: 'vb-empty__icon', html: L.icon('wifi-off', { size: 'lg' }) }),
            h('h3', { class: 'vb-empty__title', text: 'Не удалось загрузить отзывы' }),
            h('p', { class: 'vb-empty__text', text: (e && e.message ? e.message + '. ' : '') + 'Проверьте подключение и попробуйте ещё раз.' }),
            btn('Повторить', 'refresh-cw', 'btn--primary btn--sm', loadPending)));
        });
      }

      /* ===== На сайте ===== */
      var siteRefs = [];
      function sampleCount() { return items().filter(function (x) { return x && x.sample; }).length; }
      function addManual() {
        var next = L.clone(items());
        var it = { id: newId('r'), name: '', pet: '', text: '', rating: 5, date: today(), photo: '', sample: false };
        next.unshift(it);
        A.set(ITEMS, next);
        state.open.add(it.id); state.justAdded = it.id;
        renderSite();
      }
      function removeSamples() {
        var n = sampleCount();
        ask({ title: 'Убрать образцы?', text: 'С сайта пропадут ' + n + ' ' + L.fmt.plural(n, ['карточка-образец', 'карточки-образца', 'карточек-образцов']) + '. Настоящие отзывы останутся.', ok: 'Убрать', cancel: 'Отмена', danger: true }).then(function (yes) {
          if (!yes) return;
          A.set(ITEMS, L.clone(items()).filter(function (x) { return x && !x.sample; }));
          renderSite();
          toast('Образцы убраны. Сохраните изменения, чтобы обновить сайт.', 'success');
        });
      }
      function removeItem(i) {
        var it = items()[i];
        ask({ title: 'Удалить отзыв?', text: 'Отзыв ' + (it.name ? 'от «' + it.name + '» ' : '') + 'пропадёт с сайта после сохранения.', ok: 'Удалить', cancel: 'Отмена', danger: true }).then(function (yes) {
          if (!yes) return;
          var next = L.clone(items()); next.splice(i, 1); A.set(ITEMS, next); renderSite(); toast('Отзыв удалён', 'info');
        });
      }
      function previewInto(ref) {
        var it = items()[ref.i];
        if (!it) return;
        ref.stars.innerHTML = starsHtml(it.rating);
        ref.text.textContent = it.text || 'Текст отзыва пока пустой.';
        ref.text.classList.toggle('is-empty', !it.text);
        ref.name.textContent = it.name || 'Имя не указано';
        ref.pet.textContent = it.pet ? ', ' + it.pet : '';
        ref.date.textContent = it.date ? L.fmt.date(it.date) : '';
        ref.sample.hidden = !it.sample;
        ref.card.classList.toggle('is-sample', !!it.sample);
        if (ref.sampleInput) ref.sampleInput.checked = !!it.sample;
        ref.thumb.innerHTML = '';
        if (it.photo) { var img = h('img', { alt: '', loading: 'lazy' }); L.media.set(img, it.photo, 'src'); ref.thumb.appendChild(img); ref.thumb.hidden = false; }
        else ref.thumb.hidden = true;
      }
      function siteCard(it, i) {
        var id = it.id || ('r' + i);
        var card = h('article', { class: 'vb-rvcard', 'data-id': id });
        var stars = h('span'), text = h('p', { class: 'vb-bubble__text' }), name = h('strong'), pet = h('span', { class: 'vb-muted' }), date = h('span', { class: 'vb-muted vb-rvcard__date' });
        var sample = h('span', { class: 'badge badge--sample', text: 'Образец' });
        var thumb = h('div', { class: 'vb-rvcard__thumb' });
        var edId = 'vb-rv-ed-' + id;
        var edit = btn('Изменить', 'pencil', 'btn--ghost btn--sm', null, { 'aria-expanded': 'false', 'aria-controls': edId });
        var handle = h('span', { class: 'vb-handle', title: 'Перетащите, чтобы поменять порядок', html: L.icon('grip-vertical') });
        card.appendChild(h('div', { class: 'vb-rvcard__main' },
          handle,
          h('div', { class: 'vb-bubble' }, h('div', { class: 'vb-bubble__top' }, stars, sample), text, thumb),
          h('div', { class: 'vb-rvcard__foot' }, h('p', { class: 'vb-rvcard__who' }, name, pet, date),
            h('div', { class: 'vb-rvcard__acts' }, edit, ibtn('trash-2', 'Удалить отзыв', function () { removeItem(i); }, 'vb-ibtn--danger')))));
        var editor = h('div', { class: 'vb-rvcard__editor', id: edId, role: 'region', 'aria-label': 'Редактирование отзыва' });
        editor.hidden = true;
        card.appendChild(editor);
        var ref = { i: i, card: card, stars: stars, text: text, name: name, pet: pet, date: date, sample: sample, thumb: thumb };
        siteRefs.push(ref);
        previewInto(ref);

        function open(on, focus) {
          if (on) {
            var p = ITEMS + '.' + i;
            editor.innerHTML = '';
            editor.appendChild(row(
              A.fields.text({ path: p + '.name', label: 'Имя клиента', maxlength: 60, placeholder: 'Например: Ольга' }),
              A.fields.text({ path: p + '.pet', label: 'Питомец', maxlength: 60, placeholder: 'Например: шпиц Буся' })));
            editor.appendChild(A.fields.textarea({ path: p + '.text', label: 'Текст отзыва', rows: 4, maxlength: 1000 }));
            editor.appendChild(row(starField(p + '.rating', 'Оценка'), A.fields.date({ path: p + '.date', label: 'Дата отзыва' })));
            editor.appendChild(A.fields.media({ path: p + '.photo', label: 'Фото питомца', accept: 'image', hint: 'По желанию. Фото откроется на сайте крупно.' }));
            var sw = switchEl('Отметка «Образец»', 'Снимается сама, когда вы меняете имя или текст.', !!(items()[i] || {}).sample, function (v) { A.set(p + '.sample', v); });
            ref.sampleInput = sw.input;
            editor.appendChild(sw.el);
            state.open.add(id);
          } else { state.open.delete(id); ref.sampleInput = null; }
          card.classList.toggle('is-open', on);
          edit.setAttribute('aria-expanded', String(on));
          edit.querySelector('span').textContent = on ? 'Свернуть' : 'Изменить';
          editor.hidden = !on;
          if (on && L.motion.ok && window.gsap) window.gsap.fromTo(editor, { height: 0, opacity: 0 }, { height: 'auto', opacity: 1, duration: .38, ease: 'power3.out', clearProps: 'height' });
          if (on && focus) { var f = editor.querySelector('input,textarea'); if (f) setTimeout(function () { f.focus(); }, 60); }
        }
        edit.addEventListener('click', function () { open(!card.classList.contains('is-open'), true); });
        if (state.open.has(id)) open(true, state.justAdded === id);
        if (state.justAdded === id) setTimeout(function () { card.scrollIntoView({ behavior: L.motion.ok ? 'smooth' : 'auto', block: 'center' }); card.classList.add('is-pulse'); }, 40);
        return card;
      }
      function renderSite() {
        if (sortable) { try { sortable.destroy(); } catch (e) {} sortable = null; }
        siteRefs = [];
        var p = panels.site;
        p.innerHTML = '';
        var list = items(), samples = sampleCount();
        setCount('site', list.length);
        var tools = h('div', { class: 'vb-rv__tools' },
          btn('Добавить отзыв вручную', 'plus', 'btn--soft btn--sm', addManual));
        if (samples) tools.appendChild(btn('Убрать все образцы (' + samples + ')', 'trash-2', 'btn--ghost btn--sm vb-btn-danger', removeSamples));
        p.appendChild(tools);
        p.appendChild(h('p', { class: 'vb-note', html: L.icon('shield-check') + '<span>Перед тем как публиковать отзыв вручную (например, из 2ГИС или мессенджера), получите согласие клиента на размещение его имени и текста.</span>' }));
        if (!list.length) {
          p.appendChild(emptyState({ icon: 'message-square-heart', title: 'На сайте пока нет отзывов', text: 'Одобрите отзыв из очереди или добавьте его вручную.', action: { text: 'Добавить отзыв', icon: 'plus', onClick: addManual } }));
          state.justAdded = null;
          return;
        }
        var listEl = h('div', { class: 'vb-rv__list' });
        list.forEach(function (it, i) { if (it) listEl.appendChild(siteCard(it, i)); });
        p.appendChild(listEl);
        state.justAdded = null;
        if (window.Sortable && list.length > 1) {
          sortable = window.Sortable.create(listEl, {
            handle: '.vb-handle', draggable: '.vb-rvcard', animation: 240, easing: 'cubic-bezier(.22,1,.36,1)', ghostClass: 'is-ghost', chosenClass: 'is-chosen',
            onEnd: function (e) {
              if (e.oldDraggableIndex === e.newDraggableIndex) return;
              var next = L.clone(items());
              next.splice(e.newDraggableIndex, 0, next.splice(e.oldDraggableIndex, 1)[0]);
              A.set(ITEMS, next); renderSite();
            }
          });
        }
      }

      /* ===== Рейтинг и темы ===== */
      function renderRating() {
        var p = panels.rating;
        p.innerHTML = '';
        p.appendChild(group({ title: 'Рейтинг на 2ГИС', icon: 'star', hint: 'Обновляйте цифры раз в месяц по карточке салона в 2ГИС.' },
          row(
            A.fields.number({ path: 'reviews.rating', label: 'Средняя оценка', min: 1, max: 5, step: 0.1 }),
            A.fields.number({ path: 'reviews.ratingCount', label: 'Сколько оценок', min: 0, step: 1 }),
            A.fields.number({ path: 'reviews.reviewsCount', label: 'Сколько отзывов', min: 0, step: 1 })),
          row(
            A.fields.text({ path: 'reviews.source', label: 'Где стоит рейтинг', placeholder: '2ГИС', maxlength: 30 }),
            A.fields.text({ path: 'reviews.link', label: 'Ссылка на отзывы', type: 'url', placeholder: 'https://2gis.ru/…' }))));
        p.appendChild(group({ title: 'Что отмечают клиенты', icon: 'sparkles', hint: 'Короткие фразы-пузыри над отзывами. Перетаскивайте, чтобы поменять порядок.' },
          A.fields.tags({ path: 'reviews.themes', label: 'Темы', placeholder: 'Например: бережное обращение' })));
        p.appendChild(group({ title: 'Отзывы с сайта', icon: 'message-circle' },
          A.fields.toggle({ path: 'reviews.allowSubmit', label: 'Показывать кнопку «Оставить отзыв»', hint: 'Отзывы приходят к вам на модерацию и появляются на сайте только после одобрения.' })));
        p.appendChild(group({ title: 'Тексты раздела', icon: 'type' },
          A.fields.text({ path: 'reviews.title', label: 'Заголовок', maxlength: 60 }),
          A.fields.textarea({ path: 'reviews.lead', label: 'Подзаголовок', rows: 2, maxlength: 200 })));
      }

      /* Изменения в редакторе: обновить превью, снять «образец» при правке имени/текста */
      var onChange = function (e) {
        var path = e && e.path ? String(e.path) : '';
        if (path.indexOf(ITEMS) !== 0) { if (path === 'reviews.allowSubmit' && state.tab === 'pending') renderPending(); return; }
        var m = path.match(/^reviews\.items\.(\d+)\.(name|text|pet)$/);
        if (m) {
          var it = items()[Number(m[1])];
          if (it && it.sample && (m[2] === 'text' || m[2] === 'name') && String(it[m[2]] || '').trim()) {
            A.set(ITEMS + '.' + m[1] + '.sample', false);
            return; /* вложенный change от снятия «образца» уже обновил превью */
          }
        }
        if (path === ITEMS) return;
        siteRefs.forEach(previewInto);
      };
      var off = A.on ? A.on('change', onChange) : null;

      setCount('site', items().length);
      renderPending();
      loadPending();

      return function cleanup() {
        if (sortable) { try { sortable.destroy(); } catch (e) {} }
        if (typeof off === 'function') off(); else if (A.off) A.off('change', onChange);
      };
    }
  });
})();
