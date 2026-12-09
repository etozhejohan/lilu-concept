/* =====================================================================
   ЛиЛу — админ-панель: «Галерея» (агент 20)
   Заголовок и фильтры раздела, работы (визуальная сетка с перетаскиванием,
   пакетное добавление из медиатеки, заглушки-образцы), пары «до и после»
   с мини-слайдером сравнения прямо в форме.
   Помощники — window.LiluAdminC (admin/js/views/media.js).
   ===================================================================== */
(function () {
  'use strict';

  var L = window.Lilu;
  if (!L) return;
  var h = L.h;
  var PH_ICON = { dog: 'dog', cat: 'cat', bubbles: 'bubbles', bow: 'bow' };

  function C() { return window.LiluAdminC || null; }
  function whenAdmin(fn) {
    if (window.Admin && typeof window.Admin.view === 'function') { fn(window.Admin); return; }
    var tries = 0, t = setInterval(function () {
      if (window.Admin && typeof window.Admin.view === 'function') { clearInterval(t); fn(window.Admin); }
      else if (++tries > 600) clearInterval(t);
    }, 25);
  }
  function onEvt(A, evt, fn) {
    var off = A.on ? A.on(evt, fn) : null;
    return function () { if (typeof off === 'function') off(); else if (A.off) A.off(evt, fn); };
  }
  function items(A) { return (A.get('gallery.items') || []).slice(); }
  function plural(n, f) { return L.fmt.plural(n, f); }

  /* ------------------------------------------------------------------
     Синхронизация: фото загружено → пометка «образец» снимается,
     миниатюра и описание подтягиваются из медиатеки
     ------------------------------------------------------------------ */
  var syncing = false, prevSrc = {};
  function snapshot(A) {
    prevSrc = {};
    (A.get('gallery.items') || []).forEach(function (it, i) { if (it) prevSrc[it.id || ('#' + i)] = it.src; });
  }
  function sync(A) {
    if (syncing || !A.get) return;
    syncing = true;
    try {
      var list = A.get('gallery.items') || [];
      list.forEach(function (it, i) {
        if (!it) return;
        var base = 'gallery.items.' + i, key = it.id || ('#' + i);
        if (it.src && it.sample) A.set(base + '.sample', false);
        if (prevSrc[key] !== undefined && prevSrc[key] !== it.src) {
          var m = it.src && C() ? (C().byUrl || {})[it.src] : null;
          var want = m && m.thumb && m.thumb !== m.url ? m.thumb : '';
          if ((it.thumb || '') !== want) A.set(base + '.thumb', want);
          if (m && m.alt && !it.alt) A.set(base + '.alt', m.alt);
        }
        prevSrc[key] = it.src;
      });
      (A.get('gallery.beforeAfter') || []).forEach(function (p, i) {
        if (p && p.sample && (p.before || p.after)) A.set('gallery.beforeAfter.' + i + '.sample', false);
      });
    } catch (e) { console.error('[ЛиЛу] галерея: синхронизация', e); }
    finally { syncing = false; }
  }

  /* ------------------------------------------------------------------
     Мини-слайдер «до и после» внутри формы
     ------------------------------------------------------------------ */
  function miniCompare(A, itemPath) {
    var wrap = h('div', { class: 'adm-c-ba' });
    wrap.style.setProperty('--pos', '50%');
    var imgB = h('img', { class: 'adm-c-ba__img', alt: '', draggable: 'false' });
    var imgA = h('img', { class: 'adm-c-ba__img', alt: '', draggable: 'false' });
    var stage = h('div', { class: 'adm-c-ba__stage' },
      imgB,
      h('div', { class: 'adm-c-ba__after' }, imgA),
      h('span', { class: 'adm-c-ba__line', 'aria-hidden': 'true' }, h('span', { class: 'adm-c-ba__knob', html: L.icon('comb') })),
      h('span', { class: 'adm-c-ba__lbl adm-c-ba__lbl--b', text: 'До' }),
      h('span', { class: 'adm-c-ba__lbl adm-c-ba__lbl--a', text: 'После' }));
    var range = h('input', { type: 'range', min: '0', max: '100', value: '50', class: 'adm-c-ba__range', 'aria-label': 'Сдвиньте, чтобы сравнить до и после' });
    var empty = h('div', { class: 'adm-c-ba__empty' }, h('span', { html: L.icon('images') }), h('span', { text: 'Загрузите оба фото, и здесь появится сравнение, как на сайте.' }));
    wrap.appendChild(h('p', { class: 'adm-c-ba__title', text: 'Так пара будет выглядеть на сайте' }));
    wrap.appendChild(stage);
    wrap.appendChild(range);
    wrap.appendChild(empty);

    var setPos = function (p) { p = L.clamp(p, 0, 100); wrap.style.setProperty('--pos', p + '%'); range.value = String(Math.round(p)); };
    range.addEventListener('input', function () { setPos(Number(range.value)); });
    var drag = false;
    var fromEvent = function (e) { var r = stage.getBoundingClientRect(); return (e.clientX - r.left) / r.width * 100; };
    stage.addEventListener('pointerdown', function (e) { drag = true; try { stage.setPointerCapture(e.pointerId); } catch (er) {} setPos(fromEvent(e)); });
    stage.addEventListener('pointermove', function (e) { if (drag) setPos(fromEvent(e)); });
    var stop = function () { drag = false; };
    stage.addEventListener('pointerup', stop);
    stage.addEventListener('pointercancel', stop);

    var last = { before: null, after: null }, attached = false;
    var refresh = function () {
      if (wrap.isConnected) attached = true;
      else if (attached) { off(); return; }
      var it = A.get(itemPath) || {};
      if (it.before !== last.before) { last.before = it.before; if (it.before) L.media.set(imgB, it.before); else imgB.removeAttribute('src'); }
      if (it.after !== last.after) { last.after = it.after; if (it.after) L.media.set(imgA, it.after); else imgA.removeAttribute('src'); }
      var ok = !!(it.before && it.after);
      stage.hidden = !ok; range.hidden = !ok; empty.hidden = ok;
    };
    var off = onEvt(A, 'change', refresh);
    refresh();
    requestAnimationFrame(function () {
      refresh();
      if (L.motion.ok && !stage.hidden) {
        /* лёгкая подсказка: ползунок «покачивается» один раз */
        var t0 = performance.now();
        var tick = function (t) {
          var k = Math.min(1, (t - t0) / 1100);
          setPos(50 + Math.sin(k * Math.PI * 2) * 14 * (1 - k));
          if (k < 1 && !drag) requestAnimationFrame(tick); else if (!drag) setPos(50);
        };
        requestAnimationFrame(tick);
      }
    });
    return wrap;
  }

  /* ------------------------------------------------------------------
     Экран
     ------------------------------------------------------------------ */
  function render(A, container) {
    var c = C();
    if (!c) { container.appendChild(h('p', { class: 'adm-c-fail', text: 'Не загрузился модуль медиатеки (admin/js/views/media.js). Обновите страницу.' })); return; }
    if (c.installPick) c.installPick(A);
    snapshot(A);
    var cleanups = [];
    var st = { cat: 'all', highlight: [] };

    var addBtn = h('button', { type: 'button', class: 'btn btn--sm', html: L.icon('images') + '<span>Добавить фото</span>', onclick: addMany });
    var page = c.page(A, container, {
      title: 'Галерея',
      lead: 'Фото работ и пары «до и после». Перетаскивайте карточки, чтобы поменять порядок.',
      actions: [addBtn]
    });
    var root = h('div', { class: 'adm-c adm-c-gallery' });
    page.body.appendChild(root);

    /* Заголовок и фильтры */
    root.appendChild(c.group(A, { title: 'Заголовок раздела', icon: 'type' }, [
      A.fields.text({ path: 'gallery.title', label: 'Заголовок', maxlength: 80 }),
      A.fields.textarea({ path: 'gallery.lead', label: 'Подзаголовок', rows: 2, maxlength: 200 })
    ]));
    root.appendChild(c.group(A, { title: 'Категории', icon: 'tags', hint: 'Кнопки-фильтры над фотографиями на сайте.' }, [
      A.fields.tags({ path: 'gallery.filters', label: 'Фильтры', hint: 'Первый фильтр показывает все работы, назовите его «Все». Остальные — категории, например «Собаки» и «Кошки».', placeholder: 'Новая категория' })
    ]));

    /* Работы */
    var toolsBar = h('div', { class: 'adm-c-works__tools' },
      h('button', { type: 'button', class: 'btn btn--sm', html: L.icon('images') + '<span>Добавить несколько фото</span>', onclick: addMany }),
      h('button', { type: 'button', class: 'btn btn--sm btn--ghost', html: L.icon('image') + '<span>Добавить одну работу</span>', onclick: addOne }));
    var clearBtn = h('button', { type: 'button', class: 'btn btn--sm btn--ghost adm-c-works__clear', html: L.icon('trash-2') + '<span>Удалить все заглушки</span>', onclick: clearSamples });
    toolsBar.appendChild(clearBtn);
    var catBar = h('div', { class: 'adm-c-filters adm-c-works__cats', role: 'group', 'aria-label': 'Показать категорию' });
    var stats = h('p', { class: 'adm-c-works__stats', 'aria-live': 'polite' });
    var grid = h('div', { class: 'adm-c-tiles', role: 'list', 'aria-label': 'Работы в галерее' });
    var gridHint = h('p', { class: 'adm-c-hint', html: L.icon('grip-vertical', { size: 'sm' }) + '<span>Перетащите карточку за ручку, чтобы поменять порядок. На телефоне нажмите на фото и подержите.</span>' });
    root.appendChild(c.group(A, { title: 'Работы', icon: 'images', hint: 'Пустые карточки-заглушки заменятся вашими фото, когда вы их добавите.' }, [toolsBar, catBar, stats, grid, gridHint]));

    var sortable = null;
    if (window.Sortable) {
      sortable = window.Sortable.create(grid, {
        animation: L.motion.ok ? 220 : 0,
        handle: '.adm-c-tile__drag, .adm-c-tile__media',
        draggable: '.adm-c-tile',
        ghostClass: 'is-ghost', chosenClass: 'is-chosen', dragClass: 'is-dragging',
        delay: 180, delayOnTouchOnly: true, touchStartThreshold: 6,
        onStart: function () { grid.classList.add('is-sorting'); },
        onEnd: function (e) {
          grid.classList.remove('is-sorting');
          if (e.oldIndex === e.newIndex || st.cat !== 'all') return;
          var arr = items(A), moved = arr.splice(e.oldIndex, 1)[0];
          arr.splice(e.newIndex, 0, moved);
          A.set('gallery.items', arr);
        }
      });
      cleanups.push(function () { try { sortable.destroy(); } catch (e) {} });
    }

    function cats() { return (A.get('gallery.filters') || []).slice(1).filter(Boolean); }
    function renderCats() {
      var list = cats(), all = A.get('gallery.items') || [];
      var hasNone = all.some(function (it) { return it && (!it.tag || list.indexOf(it.tag) === -1); });
      var opts = [{ v: 'all', t: 'Все' }].concat(list.map(function (x) { return { v: x, t: x }; }));
      if (hasNone) opts.push({ v: '__none', t: 'Без категории' });
      if (!opts.some(function (o) { return o.v === st.cat; })) st.cat = 'all';
      catBar.replaceChildren.apply(catBar, opts.map(function (o) {
        var n = o.v === 'all' ? all.length : all.filter(function (it) { return o.v === '__none' ? (!it.tag || list.indexOf(it.tag) === -1) : it.tag === o.v; }).length;
        return h('button', { type: 'button', class: 'chip', 'aria-pressed': String(st.cat === o.v), onclick: function () { st.cat = o.v; renderTiles(true); } },
          h('span', { text: o.t }), h('span', { class: 'adm-c-count', text: String(n) }));
      }));
    }
    function renderTiles(animate) {
      renderCats();
      var all = A.get('gallery.items') || [], list = cats();
      var samples = all.filter(function (it) { return it && it.sample && !it.src; }).length;
      var real = all.filter(function (it) { return it && it.src; }).length;
      stats.textContent = all.length
        ? 'Фото: ' + real + (samples ? '. Заглушек: ' + samples : '') + (st.cat !== 'all' ? '. Чтобы менять порядок, выберите «Все».' : '')
        : '';
      clearBtn.hidden = !samples && !(A.get('gallery.beforeAfter') || []).some(function (p) { return p && p.sample && !p.before && !p.after; });
      if (sortable) sortable.option('disabled', st.cat !== 'all');
      grid.replaceChildren();
      grid.classList.toggle('is-filtered', st.cat !== 'all');
      if (!all.length) {
        grid.appendChild(c.emptyState(A, { icon: 'images', title: 'В галерее пока нет работ', text: 'Добавьте фото стрижек — они появятся на сайте в разделе «Работы мастера».', action: { text: 'Добавить фото', onClick: addMany } }));
        return;
      }
      var tiles = [];
      all.forEach(function (it, i) {
        if (!it) return;
        if (st.cat === '__none' && it.tag && list.indexOf(it.tag) !== -1) return;
        if (st.cat !== 'all' && st.cat !== '__none' && it.tag !== st.cat) return;
        var t = tile(it, i, list);
        if (st.highlight.indexOf(it.id) !== -1) t.classList.add('is-new');
        grid.appendChild(t); tiles.push(t);
      });
      st.highlight = [];
      if (!tiles.length) grid.appendChild(h('p', { class: 'adm-c-works__none', text: 'В этой категории пока нет работ.' }));
      if (animate && L.motion.ok) c.cascade(tiles);
    }
    function tile(it, i, list) {
      var media = h('button', { type: 'button', class: 'adm-c-tile__media', 'aria-label': 'Изменить работу ' + (i + 1) + (it.caption ? ': ' + it.caption : '') });
      if (it.src) {
        var img = h('img', { alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' });
        L.media.set(img, it.thumb || it.src, 'src');
        media.appendChild(img);
      } else {
        media.appendChild(h('span', { class: 'adm-c-tile__ph' },
          h('span', { class: 'adm-c-tile__phicon', html: L.icon(PH_ICON[it.placeholder] || 'image') }),
          h('span', { text: 'Нажмите, чтобы добавить фото' })));
      }
      media.addEventListener('click', function () { openEditor(i, !it.src); });
      var noCat = !it.tag || list.indexOf(it.tag) === -1;
      var el = h('div', { class: 'adm-c-tile' + (it.sample ? ' is-sample' : '') + (it.src ? '' : ' is-empty'), role: 'listitem', 'data-id': it.id || '' },
        media,
        h('span', { class: 'adm-c-tile__drag', title: 'Перетащите, чтобы поменять порядок', 'aria-hidden': 'true', html: L.icon('grip-vertical') }),
        it.sample ? h('span', { class: 'badge badge--sample adm-c-tile__badge', text: 'Образец' }) : null,
        h('div', { class: 'adm-c-tile__info' },
          h('span', { class: 'adm-c-tile__cap', text: it.caption || it.alt || (it.src ? 'Без подписи' : 'Пустая карточка') }),
          h('span', { class: 'adm-c-tile__tag' + (noCat ? ' is-warn' : ''), text: noCat ? (it.tag ? it.tag + ' (нет такого фильтра)' : 'Без категории') : it.tag })),
        h('div', { class: 'adm-c-tile__actions' },
          h('button', { type: 'button', class: 'adm-c-iconbtn', 'aria-label': 'Изменить работу ' + (i + 1), html: L.icon('pencil'), onclick: function () { openEditor(i, false); } }),
          h('button', { type: 'button', class: 'adm-c-iconbtn adm-c-iconbtn--danger', 'aria-label': 'Убрать работу ' + (i + 1) + ' из галереи', html: L.icon('trash-2'), onclick: function () { removeAt(i, el); } })));
      return el;
    }

    function removeAt(i, el) {
      var arr = items(A), it = arr[i];
      if (!it) return;
      var done = function () {
        arr = items(A);
        var idx = arr.indexOf(it);
        if (idx === -1) idx = i;
        arr.splice(idx, 1);
        A.set('gallery.items', arr);
        var msg = it.src ? 'Работа убрана из галереи. Фото осталось в медиатеке.' : 'Заглушка удалена';
        var undo = function () { var y = items(A); y.splice(Math.min(idx, y.length), 0, it); st.highlight.push(it.id); A.set('gallery.items', y); };
        if (A.ui && A.ui.toast) A.ui.toast(msg, 'success', { action: { text: 'Вернуть', onClick: undo } });
        else c.toast(A, msg, 'success');
      };
      c.removeAnimated(grid, [el], done);
    }

    function newItem(m, tag) {
      return { id: A.uid ? A.uid('g') : L.uid('g'), src: m.url, thumb: m.thumb && m.thumb !== m.url ? m.thumb : '', alt: m.alt || '', caption: '', tag: tag || '', placeholder: '', sample: false };
    }
    function currentTag() { return st.cat !== 'all' && st.cat !== '__none' ? st.cat : ''; }
    function addMany() {
      A.media.pick({ accept: 'image', multiple: true }).then(function (picked) {
        if (!picked || !picked.length) return;
        var arr = items(A), replaced = 0, tag = currentTag();
        picked.forEach(function (m) {
          var ni = newItem(m, tag), slot = -1;
          for (var k = 0; k < arr.length; k++) { if (arr[k] && arr[k].sample && !arr[k].src) { slot = k; break; } }
          if (slot !== -1) { arr[slot] = ni; replaced++; } else arr.push(ni);
          st.highlight.push(ni.id);
        });
        A.set('gallery.items', arr);
        renderTiles(false);
        var n = picked.length;
        c.toast(A, 'Добавлено ' + n + ' ' + plural(n, ['фото', 'фото', 'фото']) + (replaced ? ' (заменили заглушки: ' + replaced + ')' : '') + '. Не забудьте сохранить.', 'success');
        if (!tag && cats().length) setTimeout(function () { c.toast(A, 'Укажите категорию у новых работ, чтобы они попали в фильтры.', 'info'); }, 900);
      });
    }
    function addOne() {
      A.media.pick({ accept: 'image', multiple: false }).then(function (picked) {
        if (!picked || !picked[0]) return;
        var arr = items(A), ni = newItem(picked[0], currentTag());
        arr.push(ni);
        st.highlight.push(ni.id);
        A.set('gallery.items', arr);
        renderTiles(false);
        openEditor(arr.length - 1, false);
      });
    }
    function clearSamples() {
      var arr = items(A), ba = (A.get('gallery.beforeAfter') || []).slice();
      var n1 = arr.filter(function (it) { return it && it.sample && !it.src; }).length;
      var n2 = ba.filter(function (p) { return p && p.sample && !p.before && !p.after; }).length;
      if (!n1 && !n2) { c.toast(A, 'Заглушек не осталось', 'info'); return; }
      c.confirm(A, {
        title: 'Удалить заглушки?',
        text: 'Уберём пустые карточки-образцы' + (n1 ? ': работ — ' + n1 : '') + (n2 ? (n1 ? ', пар «до и после» — ' : ': пар «до и после» — ') + n2 : '') + '. Карточки с вашими фото останутся.',
        ok: 'Удалить', cancel: 'Отмена', danger: true
      }).then(function (ok) {
        if (!ok) return;
        var cards = L.$$('.adm-c-tile.is-sample.is-empty', grid);
        var apply = function () {
          if (n1) A.set('gallery.items', items(A).filter(function (it) { return !(it && it.sample && !it.src); }));
          if (n2) A.set('gallery.beforeAfter', (A.get('gallery.beforeAfter') || []).filter(function (p) { return !(p && p.sample && !p.before && !p.after); }));
          c.toast(A, 'Заглушки удалены. Сохраните изменения, чтобы обновить сайт.', 'success');
        };
        if (cards.length) c.removeAnimated(grid, cards, apply); else apply();
      });
    }

    /* Редактор одной работы */
    function openEditor(i, autoPick) {
      var base = 'gallery.items.' + i, it = A.get(base);
      if (!it) return;
      var list = cats();
      var opts = [{ value: '', label: 'Без категории' }].concat(list.map(function (x) { return { value: x, label: x }; }));
      if (it.tag && list.indexOf(it.tag) === -1) opts.push({ value: it.tag, label: it.tag + ' (нет такого фильтра)' });
      var total = (A.get('gallery.items') || []).length;
      var move = function (to) {
        var arr = items(A), cur = arr.splice(i, 1)[0];
        to = L.clamp(to, 0, arr.length);
        arr.splice(to, 0, cur);
        st.highlight.push(cur.id);
        A.set('gallery.items', arr);
        m.close();
        c.toast(A, 'Работа перемещена на место ' + (to + 1), 'success');
      };
      var moveRow = h('div', { class: 'adm-c-move', role: 'group', 'aria-label': 'Порядок в галерее' },
        h('span', { class: 'adm-c-move__label', text: 'Место в галерее: ' + (i + 1) + ' из ' + total }),
        h('div', { class: 'adm-c-move__btns' },
          h('button', { type: 'button', class: 'btn btn--sm btn--ghost', disabled: i === 0, text: 'В начало', onclick: function () { move(0); } }),
          h('button', { type: 'button', class: 'btn btn--sm btn--ghost', disabled: i === 0, html: L.icon('arrow-left') + '<span>Раньше</span>', onclick: function () { move(i - 1); } }),
          h('button', { type: 'button', class: 'btn btn--sm btn--ghost', disabled: i >= total - 1, html: '<span>Позже</span>' + L.icon('arrow-right'), onclick: function () { move(i + 1); } }),
          h('button', { type: 'button', class: 'btn btn--sm btn--ghost', disabled: i >= total - 1, text: 'В конец', onclick: function () { move(total - 1); } })));
      var sampleNote = it.sample ? h('div', { class: 'adm-c-note' },
        h('span', { html: L.icon('info') }),
        h('p', { text: 'Это карточка-образец. Загрузите фото, и пометка снимется сама.' }),
        h('button', { type: 'button', class: 'btn btn--sm btn--soft', text: 'Снять пометку', onclick: function (e) { A.set(base + '.sample', false); e.currentTarget.closest('.adm-c-note').remove(); } })) : null;
      var photoField = A.fields.media({
        path: base + '.src', label: 'Фото', accept: 'image', hint: 'Лучше квадратные или вертикальные снимки при хорошем свете.',
        onPick: function (m) { if (m && m.alt && !A.get(base + '.alt')) { A.set(base + '.alt', m.alt); var inp = body.querySelector('[data-c-alt] input, [data-c-alt] textarea'); if (inp) inp.value = m.alt; } }
      });
      var altField = A.fields.text({ path: base + '.alt', label: 'Что на фото', maxlength: 140, placeholder: 'Например: шпиц после стрижки под мишку', hint: 'Описание читают экранные дикторы для незрячих, и оно помогает поиску Яндекса.' });
      altField.setAttribute('data-c-alt', '');
      var body = h('div', { class: 'adm-c-editor' },
        sampleNote,
        photoField,
        altField,
        A.fields.text({ path: base + '.caption', label: 'Подпись', maxlength: 120, hint: 'Видна, когда фото открыто целиком. Можно оставить пустой.' }),
        A.fields.select({ path: base + '.tag', label: 'Категория', options: opts }),
        moveRow,
        h('div', { class: 'adm-c-editor__foot' },
          h('button', { type: 'button', class: 'btn btn--sm', text: 'Готово', onclick: function () { m.close(); } })));
      var m = c.modal({ title: 'Работа ' + (i + 1), content: body, className: 'adm-c-editmodal', onClose: function () { renderTiles(false); } });
      if (autoPick) {
        A.media.pick({ accept: 'image', multiple: false }).then(function (picked) {
          if (!picked || !picked[0] || m.closed) return;
          A.set(base + '.src', picked[0].url);
          if (picked[0].alt && !A.get(base + '.alt')) A.set(base + '.alt', picked[0].alt);
          if (typeof photoField.redraw === 'function') {
            photoField.redraw();
            var inp = altField.querySelector('input, textarea');
            if (inp) inp.value = A.get(base + '.alt') || '';
          } else { m.close(); openEditor(i, false); }
        });
      }
    }

    /* Пары «до и после» */
    var pairsHost = h('div', { class: 'adm-c-pairs' });
    function rebuildPairs() {
      pairsHost.replaceChildren(A.fields.list({
        path: 'gallery.beforeAfter',
        label: 'Пары фото',
        hint: 'На сайте их сравнивают ползунком. Снимайте с одного ракурса и при одном свете — так разница заметнее.',
        itemTitle: function (it, i) { return (it && it.caption) || 'Пара ' + (i + 1); },
        newItem: function () { return { id: A.uid ? A.uid('ba') : L.uid('ba'), before: '', after: '', caption: '', sample: false }; },
        addText: 'Добавить пару',
        sortable: true,
        render: function (itemPath) {
          var row = A.fields.row
            ? A.fields.row(A.fields.media({ path: itemPath + '.before', label: 'Фото до', accept: 'image' }), A.fields.media({ path: itemPath + '.after', label: 'Фото после', accept: 'image' }))
            : h('div', { class: 'adm-c-row2' }, A.fields.media({ path: itemPath + '.before', label: 'Фото до', accept: 'image' }), A.fields.media({ path: itemPath + '.after', label: 'Фото после', accept: 'image' }));
          return [row,
            A.fields.text({ path: itemPath + '.caption', label: 'Подпись', maxlength: 120, placeholder: 'Например: мейн-кун после искусственной линьки' }),
            miniCompare(A, itemPath)];
        }
      }));
    }
    rebuildPairs();
    root.appendChild(c.group(A, { title: 'До и после', icon: 'sparkles' }, [pairsHost]));

    /* Перерисовка сетки при изменениях; у пары, получившей фото, убираем метку «образец» в заголовке списка */
    var schedule = L.debounce(function () { if (root.isConnected) renderTiles(false); }, 120);
    cleanups.push(onEvt(A, 'change', schedule));
    cleanups.push(onEvt(A, 'change', function (e) {
      var m = e && typeof e.path === 'string' && e.path.match(/^gallery\.beforeAfter\.(\d+)\.sample$/);
      if (!m || e.value) return;
      var badge = pairsHost.querySelector('.adm-list__item[data-index="' + m[1] + '"] .adm-draft--sample');
      if (badge) badge.remove();
    }));
    cleanups.push(onEvt(A, 'media:changed', schedule));
    renderTiles(true);
    /* кэш медиатеки — для миниатюр и описаний */
    if (!c.cache) c.loadMedia(A).catch(function () {});

    return function () { cleanups.forEach(function (f) { try { f(); } catch (e) {} }); };
  }

  whenAdmin(function (A) {
    A.view('gallery', {
      title: 'Галерея',
      icon: 'images',
      group: 'site',
      order: 50,
      anchor: '#raboty',
      render: function (container, ctx) { return render(A, container, ctx); }
    });
    onEvt(A, 'change', function () { sync(A); });
    onEvt(A, 'ready', function () { snapshot(A); });
  });
})();
