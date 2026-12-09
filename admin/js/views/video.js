/* =====================================================================
   ЛиЛу — админ-панель: «Видео» (агент 20)
   Ролики раздела «Видео из салона»: файл из медиатеки или ссылка
   на VK Видео, Rutube, YouTube (проверка Lilu.embed.parse, бейдж
   сервиса), обложка, порядок перетаскиванием, мини-плеер
   (iframe грузится только по кнопке «Проверить»).
   ===================================================================== */
(function () {
  'use strict';

  var L = window.Lilu;
  if (!L) return;
  var h = L.h, esc = L.esc;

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
  function parse(src) { return src ? L.embed.parse(src) : null; }
  function isFileSrc(src) { var e = parse(src); return !!(e && e.provider === 'file'); }
  function fileName(src) {
    var m = C() && (C().byUrl || {})[src];
    if (m && m.name) return m.name;
    if (/^idb:/.test(src)) return 'Видео из медиатеки';
    return decodeURIComponent(String(src).split('/').pop().split('?')[0] || 'Видео');
  }
  var BAD_LINK = 'Не узнали ссылку. Подходят ссылки на ролик VK Видео (vkvideo.ru/video-…), Rutube (rutube.ru/video/…) и YouTube. Откройте ролик и скопируйте адрес из строки браузера или через «Поделиться».';

  /* Снять пометку «образец», когда у ролика появился источник */
  var syncing = false;
  function sync(A) {
    if (syncing || !A.get) return;
    syncing = true;
    try {
      (A.get('video.items') || []).forEach(function (it, i) {
        if (it && it.sample && it.src) A.set('video.items.' + i + '.sample', false);
      });
    } catch (e) { console.error('[ЛиЛу] видео: синхронизация', e); }
    finally { syncing = false; }
  }

  /* ------------------------------------------------------------------
     Редактор одного ролика (внутри Admin.fields.list)
     ------------------------------------------------------------------ */
  function itemEditor(A, itemPath) {
    var it = A.get(itemPath) || {};
    var src0 = it.src || '';
    var mode = !src0 || isFileSrc(src0) ? 'file' : 'link';
    var uid = L.uid('vs');

    /* Переключатель «Файл / Ссылка» */
    var btnFile = h('button', { type: 'button', role: 'radio', class: 'adm-c-seg__btn', html: L.icon('film') + '<span>Файл</span>' });
    var btnLink = h('button', { type: 'button', role: 'radio', class: 'adm-c-seg__btn', html: L.icon('link') + '<span>Ссылка</span>' });
    var seg = h('div', { class: 'adm-c-seg', role: 'radiogroup', 'aria-label': 'Откуда взять видео' }, btnFile, btnLink, h('span', { class: 'adm-c-seg__pill', 'aria-hidden': 'true' }));

    /* Файл */
    var filePane = h('div', { class: 'adm-c-vpane' });
    function renderFile() {
      var src = (A.get(itemPath) || {}).src || '';
      filePane.replaceChildren();
      if (src && isFileSrc(src)) {
        var thumbV = h('video', { muted: true, playsinline: true, preload: 'metadata', 'aria-hidden': 'true', tabindex: '-1' });
        thumbV.muted = true;
        var meta = h('span', { class: 'adm-c-vfile__meta', text: 'Видеофайл' });
        L.media.resolve(src).then(function (u) { if (u) thumbV.src = u + (/^blob:/.test(u) ? '' : '#t=0.1'); });
        thumbV.addEventListener('loadedmetadata', function () {
          var parts = [];
          if (isFinite(thumbV.duration) && thumbV.duration > 0 && C()) parts.push(C().dur(thumbV.duration));
          if (thumbV.videoWidth) parts.push(thumbV.videoWidth + '×' + thumbV.videoHeight + (thumbV.videoHeight > thumbV.videoWidth ? ', вертикальное' : ''));
          if (parts.length) meta.textContent = parts.join(', ');
        }, { once: true });
        filePane.appendChild(h('div', { class: 'adm-c-vfile' },
          h('span', { class: 'adm-c-vfile__thumb' }, thumbV, h('span', { class: 'adm-c-vfile__play', html: L.icon('play') })),
          h('span', { class: 'adm-c-vfile__text' },
            h('span', { class: 'adm-c-vfile__name', text: fileName(src), title: fileName(src) }),
            meta),
          h('span', { class: 'adm-c-vfile__btns' },
            h('button', { type: 'button', class: 'btn btn--sm btn--soft', html: L.icon('play') + '<span>Посмотреть</span>', onclick: showPlayer }),
            h('button', { type: 'button', class: 'btn btn--sm btn--ghost', text: 'Заменить', onclick: pickFile }),
            h('button', { type: 'button', class: 'adm-c-iconbtn adm-c-iconbtn--danger', 'aria-label': 'Убрать видео', html: L.icon('x'), onclick: function () { A.set(itemPath + '.src', ''); hidePlayer(); renderFile(); } }))));
      } else {
        filePane.appendChild(h('button', { type: 'button', class: 'adm-c-vpick', onclick: pickFile },
          h('span', { class: 'adm-c-vpick__icon', html: L.icon('cloud-upload') }),
          h('span', { class: 'adm-c-vpick__title', text: 'Выбрать видео' }),
          h('span', { class: 'adm-c-vpick__hint', text: 'Из медиатеки или с телефона. MP4, MOV или WEBM до 500 МБ, лучше до 1–2 минут.' })));
      }
    }
    function pickFile() {
      A.media.pick({ accept: 'video', multiple: false }).then(function (list) {
        if (!list || !list[0]) return;
        A.set(itemPath + '.src', list[0].url);
        if (!(A.get(itemPath + '.title') || '').trim() && list[0].name) {
          /* название подскажем из имени файла, только если поле пустое */
          var nm = String(list[0].name).replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim();
          if (nm && !/^(img|vid|video|mov|dsc|pxl)\s?\d/i.test(nm)) A.set(itemPath + '.title', nm.charAt(0).toUpperCase() + nm.slice(1));
        }
        hidePlayer();
        renderFile();
      });
    }

    /* Ссылка */
    var linkId = uid + '-link', errId = uid + '-err';
    var linkInput = h('input', { class: 'input', id: linkId, type: 'url', inputmode: 'url', autocomplete: 'off', spellcheck: 'false', placeholder: 'https://vkvideo.ru/video-123_456 или https://rutube.ru/video/…', 'aria-describedby': errId });
    linkInput.value = mode === 'link' ? src0 : '';
    var badge = h('span', { class: 'adm-c-provider', hidden: true });
    var err = h('p', { class: 'field__error', id: errId, hidden: true });
    var ytWarn = h('p', { class: 'adm-c-note adm-c-note--warn', hidden: true },
      h('span', { html: L.icon('triangle-alert') }),
      h('span', { text: 'YouTube в России открывается медленно. Если можно, загрузите ролик в VK Видео или Rutube, либо файлом.' }));
    var checkBtn = h('button', { type: 'button', class: 'btn btn--sm btn--soft', html: L.icon('play') + '<span>Проверить</span>', disabled: true, onclick: showPlayer });
    var linkPane = h('div', { class: 'adm-c-vpane' },
      h('label', { class: 'field__label', for: linkId, text: 'Ссылка на ролик' }),
      h('div', { class: 'adm-c-vlink' }, linkInput, checkBtn),
      h('div', { class: 'adm-c-vlink__status' }, badge),
      err, ytWarn,
      h('p', { class: 'field__hint', text: 'Видео будет храниться на сервисе, а на сайте — проигрываться прямо в окне. Ролик должен быть открыт для всех.' }));

    function checkLink(commit) {
      var v = linkInput.value.trim();
      if (!v) {
        badge.hidden = true; err.hidden = true; ytWarn.hidden = true; checkBtn.disabled = true;
        linkInput.classList.remove('is-invalid'); linkInput.removeAttribute('aria-invalid');
        if (commit && mode === 'link' && !isFileSrc(A.get(itemPath + '.src') || '') && (A.get(itemPath + '.src') || '')) A.set(itemPath + '.src', '');
        return;
      }
      var e = parse(v);
      if (e && e.provider !== 'file') {
        badge.hidden = false;
        badge.setAttribute('data-provider', e.provider);
        badge.innerHTML = L.icon('circle-check') + '<span>' + esc(L.embed.label[e.provider] || e.provider) + '</span>';
        err.hidden = true; checkBtn.disabled = false;
        linkInput.classList.remove('is-invalid'); linkInput.removeAttribute('aria-invalid');
        ytWarn.hidden = e.provider !== 'youtube';
        if (commit && v !== (A.get(itemPath + '.src') || '')) { A.set(itemPath + '.src', v); hidePlayer(); }
      } else {
        badge.hidden = true; checkBtn.disabled = true; ytWarn.hidden = true;
        err.hidden = false; err.textContent = BAD_LINK;
        linkInput.classList.add('is-invalid'); linkInput.setAttribute('aria-invalid', 'true');
      }
    }
    linkInput.addEventListener('input', L.debounce(function () { checkLink(true); }, 450));
    linkInput.addEventListener('change', function () { checkLink(true); });
    linkInput.addEventListener('paste', function () { setTimeout(function () { checkLink(true); }, 0); });

    /* Мини-плеер: грузится только по нажатию */
    var player = h('div', { class: 'adm-c-player', hidden: true });
    function hidePlayer() { player.replaceChildren(); player.hidden = true; }
    function showPlayer() {
      var src = (A.get(itemPath) || {}).src || '';
      var e = parse(src);
      player.replaceChildren();
      if (!e) return;
      if (e.provider === 'file') {
        var v = h('video', { controls: true, playsinline: true, autoplay: true, preload: 'auto' });
        L.media.resolve(src).then(function (u) { if (u) v.src = u; });
        player.appendChild(v);
      } else {
        player.appendChild(h('iframe', {
          src: e.embedUrl, title: 'Предпросмотр ролика', loading: 'lazy',
          allow: 'autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write',
          allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin'
        }));
      }
      player.appendChild(h('button', { type: 'button', class: 'adm-c-player__close', 'aria-label': 'Закрыть предпросмотр', html: L.icon('x'), onclick: hidePlayer }));
      player.hidden = false;
      if (player.scrollIntoView) player.scrollIntoView({ block: 'nearest', behavior: L.motion.ok ? 'smooth' : 'auto' });
    }

    function setMode(m) {
      mode = m;
      btnFile.setAttribute('aria-checked', String(m === 'file'));
      btnLink.setAttribute('aria-checked', String(m === 'link'));
      btnFile.tabIndex = m === 'file' ? 0 : -1;
      btnLink.tabIndex = m === 'link' ? 0 : -1;
      seg.setAttribute('data-mode', m);
      filePane.hidden = m !== 'file';
      linkPane.hidden = m !== 'link';
      hidePlayer();
      if (m === 'file') renderFile(); else checkLink(false);
    }
    btnFile.addEventListener('click', function () { setMode('file'); });
    btnLink.addEventListener('click', function () { setMode('link'); setTimeout(function () { linkInput.focus(); }, 30); });
    seg.addEventListener('keydown', function (e) {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].indexOf(e.key) === -1) return;
      e.preventDefault();
      setMode(mode === 'file' ? 'link' : 'file');
      (mode === 'file' ? btnFile : btnLink).focus();
    });
    setMode(mode);
    if (mode === 'link' && src0 && !parse(src0)) { checkLink(false); }

    var sampleNote = it.sample ? h('div', { class: 'adm-c-note' },
      h('span', { html: L.icon('info') }),
      h('p', { text: 'Это ролик-образец. Выберите файл или вставьте ссылку, и пометка снимется сама.' })) : null;

    return [
      sampleNote,
      A.fields.text({ path: itemPath + '.title', label: 'Название', maxlength: 80, placeholder: 'Например: экспресс-линька шпица' }),
      h('div', { class: 'adm-c-vsrc' }, h('span', { class: 'field__label', text: 'Видео' }), seg, filePane, linkPane, player),
      A.fields.media({ path: itemPath + '.poster', label: 'Обложка', accept: 'image', hint: 'Кадр, который видно до запуска. Для ссылок VK Видео и Rutube можно не загружать.' })
    ];
  }

  /* ------------------------------------------------------------------
     Экран
     ------------------------------------------------------------------ */
  function render(A, container) {
    var c = C();
    if (!c) { container.appendChild(h('p', { class: 'adm-c-fail', text: 'Не загрузился модуль медиатеки (admin/js/views/media.js). Обновите страницу.' })); return; }
    if (c.installPick) c.installPick(A);
    var cleanups = [];

    var clearBtn = h('button', { type: 'button', class: 'btn btn--sm btn--ghost', html: L.icon('trash-2') + '<span>Удалить все заглушки</span>', onclick: clearSamples });
    var page = c.page(A, container, {
      title: 'Видео',
      lead: 'Короткие ролики из салона. Загрузите файл или вставьте ссылку на VK Видео или Rutube.',
      actions: [clearBtn]
    });
    var root = h('div', { class: 'adm-c adm-c-video' });
    page.body.appendChild(root);

    root.appendChild(h('div', { class: 'adm-c-note adm-c-note--tip' },
      h('span', { html: L.icon('lightbulb') }),
      h('div', {},
        h('p', { html: '<strong>Лучше всего смотрятся вертикальные ролики до 1–2 минут</strong>, снятые на телефон при хорошем свете.' }),
        h('p', { text: 'YouTube в России открывается медленно, поэтому для ссылок выбирайте VK Видео или Rutube, либо загружайте файл: он будет храниться на вашем сайте.' }))));

    root.appendChild(c.group(A, { title: 'Заголовок раздела', icon: 'type' }, [
      A.fields.text({ path: 'video.title', label: 'Заголовок', maxlength: 80 }),
      A.fields.textarea({ path: 'video.lead', label: 'Подзаголовок', rows: 2, maxlength: 200 })
    ]));

    var listHost = h('div', { class: 'adm-c-vlist' });
    function rebuild() {
      listHost.replaceChildren(A.fields.list({
        path: 'video.items',
        label: 'Ролики',
        hint: 'Перетащите ролик за ручку, чтобы поменять порядок.',
        itemTitle: function (it, i) {
          var e = it && it.src ? parse(it.src) : null;
          var src = e ? (e.provider === 'file' ? 'файл' : L.embed.label[e.provider]) : 'нет видео';
          return ((it && it.title) || 'Ролик ' + (i + 1)) + ' (' + src + ')';
        },
        newItem: function () { return { id: A.uid ? A.uid('v') : L.uid('v'), title: '', src: '', poster: '', sample: false }; },
        addText: 'Добавить ролик',
        sortable: true,
        render: function (itemPath) { return itemEditor(A, itemPath); }
      }));
    }
    rebuild();
    root.appendChild(c.group(A, { title: 'Ролики', icon: 'film' }, [listHost]));

    function updateClear() {
      var n = (A.get('video.items') || []).filter(function (it) { return it && it.sample && !it.src; }).length;
      clearBtn.hidden = !n;
    }
    function clearSamples() {
      var list = A.get('video.items') || [];
      var n = list.filter(function (it) { return it && it.sample && !it.src; }).length;
      if (!n) { c.toast(A, 'Заглушек не осталось', 'info'); return; }
      c.confirm(A, { title: 'Удалить заглушки?', text: 'Уберём ролики-образцы без видео: ' + n + '. Ваши ролики останутся.', ok: 'Удалить', cancel: 'Отмена', danger: true }).then(function (ok) {
        if (!ok) return;
        A.set('video.items', list.filter(function (it) { return !(it && it.sample && !it.src); }));
        updateClear();
        c.toast(A, 'Заглушки удалены. Сохраните изменения, чтобы обновить сайт.', 'success');
      });
    }
    updateClear();
    cleanups.push(onEvt(A, 'change', L.debounce(function () { if (root.isConnected) updateClear(); }, 150)));
    cleanups.push(onEvt(A, 'change', function (e) {
      var m = e && typeof e.path === 'string' && e.path.match(/^video\.items\.(\d+)\.sample$/);
      if (!m || e.value) return;
      var badge = listHost.querySelector('.adm-list__item[data-index="' + m[1] + '"] .adm-draft--sample');
      if (badge) badge.remove();
    }));
    if (!c.cache) c.loadMedia(A).catch(function () {});

    return function () { cleanups.forEach(function (f) { try { f(); } catch (e) {} }); };
  }

  whenAdmin(function (A) {
    A.view('video', {
      title: 'Видео',
      icon: 'film',
      group: 'site',
      order: 60,
      anchor: '#video',
      render: function (container, ctx) { return render(A, container, ctx); }
    });
    onEvt(A, 'change', function () { sync(A); });
  });
})();
