/* =====================================================================
   ЛиЛу — секции «Частые вопросы» (faq) и «Акции» (promos)
   faq:    аккордеон; ответ «поднимается как пена» — из-под текста
           всплывают пузырьки, плюс морфится в минус.
   promos: подарочные бирки на ленточке; показываются только активные
           акции, новогодние — только в новогоднем режиме. Бирки
           падают на ленту и качаются как маятник.
   ===================================================================== */
(function () {
  'use strict';
  var L = window.Lilu;
  if (!L) return;
  var esc = L.esc;

  /* Детерминированный «случай»: одинаковые пузыри при каждой перерисовке */
  function rnd(seed) { var x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); }

  function extLink(href) { return /^https?:/i.test(href) ? ' target="_blank" rel="noopener noreferrer"' : ''; }

  /* ------------------------------------------------------------------
     Частые вопросы
     ------------------------------------------------------------------ */
  function foam(i) {
    var out = '';
    for (var b = 0; b < 10; b++) {
      var r1 = rnd(i * 31 + b), r2 = rnd(i * 17 + b * 7 + 3), r3 = rnd(i * 11 + b * 13 + 5);
      var size = b < 3 ? 22 + r2 * 16 : 8 + r2 * 14;               /* несколько крупных и россыпь мелких */
      out += '<span class="faq__bubble" style="--x:' + (2 + r1 * 92).toFixed(1) + '%;--s:' + Math.round(size) +
        'px;--d:' + (r3 * 0.5).toFixed(2) + 's;--h:' + Math.round(80 + r2 * 110) + 'px;--w:' + Math.round((r3 - 0.5) * 30) + 'px"></span>';
    }
    return out;
  }

  function helpBlock(c) {
    var k = c.contacts || {}, actions = [];
    if (k.phone) {
      actions.push('<a class="btn" href="' + esc(L.links.tel(k.phoneHref || k.phone)) + '" aria-label="Позвонить по номеру ' + esc(k.phone) + '">' +
        L.icon('phone') + '<span>' + esc(k.phone) + '</span></a>');
    }
    if (k.telegram) {
      var tg = L.links.telegram(k.telegram);
      actions.push('<a class="btn btn--ghost" href="' + esc(tg) + '"' + extLink(tg) + '>' + L.icon('telegram') + '<span>Telegram</span></a>');
    }
    if (k.max) {
      var mx = L.links.max(k.max);
      actions.push('<a class="btn btn--ghost" href="' + esc(mx) + '"' + extLink(mx) + '>' + L.icon('message-circle') + '<span>MAX</span></a>');
    }
    if (!actions.length) return '';
    return '<aside class="faq__help" aria-labelledby="faq-help-title" data-snowcap>' +
      '<span class="faq__help-foam" aria-hidden="true"><i></i><i></i><i></i><i></i></span>' +
      '<h3 class="faq__help-title" id="faq-help-title">Не нашли ответ?</h3>' +
      '<p class="faq__help-text">Спросите напрямую: позвоните или напишите в мессенджер. Ответим в рабочее время.</p>' +
      '<div class="faq__help-actions">' + actions.join('') + '</div>' +
    '</aside>';
  }

  function faqKeys(e) {
    var btn = e.target.closest && e.target.closest('.faq__btn');
    if (!btn) return;
    var list = Array.prototype.slice.call(e.currentTarget.querySelectorAll('.faq__btn'));
    var i = list.indexOf(btn), next = null;
    if (e.key === 'ArrowDown') next = list[(i + 1) % list.length];
    else if (e.key === 'ArrowUp') next = list[(i - 1 + list.length) % list.length];
    else if (e.key === 'Home') next = list[0];
    else if (e.key === 'End') next = list[list.length - 1];
    if (next) { e.preventDefault(); next.focus(); }
  }

  function faqToggle(e) {
    var btn = e.target.closest && e.target.closest('.faq__btn');
    if (!btn) return;
    var item = btn.closest('.faq__item');
    var open = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    item.classList.toggle('is-open', open);
  }

  L.section('faq', {
    className: 'section faq-section',
    render: function (c) {
      var f = c.faq || {};
      var items = (f.items || []).filter(function (it) { return it && (it.q || it.a); });
      if (!items.length) return false;
      var asRegion = items.length <= 6; /* при большом числе панелей регионы только шумят в скринридере */
      var list = items.map(function (it, i) {
        var qid = 'faq-q-' + i, aid = 'faq-a-' + i;
        return '<li class="faq__item">' +
          '<span class="faq__foam" aria-hidden="true">' + foam(i) + '</span>' +
          '<h3 class="faq__q"><button class="faq__btn" type="button" id="' + qid + '" aria-expanded="false" aria-controls="' + aid + '">' +
            '<span class="faq__qtext">' + esc(it.q) + '</span><span class="faq__sign" aria-hidden="true"></span>' +
          '</button></h3>' +
          '<div class="faq__a" id="' + aid + '"' + (asRegion ? ' role="region" aria-labelledby="' + qid + '"' : '') + '>' +
            '<div class="faq__a-clip"><div class="faq__a-inner">' +
              '<div class="faq__a-text">' + L.text(it.a) + '</div>' +
            '</div></div>' +
          '</div>' +
        '</li>';
      }).join('');

      return '<div class="container faq">' +
        '<div class="faq__side">' +
          '<div class="faq__head"><h2 id="faq-title" class="section__title" data-reveal="foam">' + esc(f.title || 'Частые вопросы') + '</h2></div>' +
          helpBlock(c) +
        '</div>' +
        '<ul class="faq__list" role="list" data-reveal="stagger">' + list + '</ul>' +
      '</div>';
    },
    init: function (el) {
      var list = el.querySelector('.faq__list');
      if (!list) return;
      list.addEventListener('click', faqToggle);
      list.addEventListener('keydown', faqKeys);
    }
  });

  /* ------------------------------------------------------------------
     Акции
     ------------------------------------------------------------------ */
  var nyState = null; /* последнее значение из события newyear:change */

  function isNewYear() {
    return nyState !== null ? nyState : document.body.classList.contains('is-newyear');
  }

  function validIso(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s); }

  function visiblePromos(c) {
    var ny = isNewYear(), today = L.time.parts().iso;
    return ((c.promos && c.promos.items) || []).filter(function (p) {
      if (!p || p.enabled === false) return false;
      if (!p.title && !p.text) return false;
      if (p.newYearOnly && !ny) return false;
      if (validIso(p.until) && p.until < today) return false;
      return true;
    });
  }

  function untilText(until, today) {
    if (!validIso(until)) return '';
    if (until === today.iso) return 'Только сегодня';
    var sameYear = until.slice(0, 4) === String(today.y);
    return 'до ' + L.fmt.date(until, sameYear ? { year: undefined } : {});
  }

  var VARIANTS = ['paper', 'accent', 'film'];

  function promosHTML(c) {
    var p = c.promos || {};
    var items = visiblePromos(c);
    if (!items.length) return false;
    var today = L.time.parts();
    var tags = items.map(function (it, i) {
      var v = VARIANTS[i % VARIANTS.length];
      var until = untilText(it.until, today);
      var tid = 'promo-' + i + '-title';
      return '<li class="promos__hang promos__hang--' + v + '" style="--i:' + i + '">' +
        '<div class="promos__swing">' +
          '<span class="promos__string" aria-hidden="true"></span>' +
          '<span class="promos__knot" aria-hidden="true"></span>' +
          '<article class="promos__tag" aria-labelledby="' + tid + '">' +
            '<div class="promos__body">' +
              (it.badge ? '<span class="promos__badge">' + esc(it.badge) + '</span>' : '') +
              '<h3 class="promos__name" id="' + tid + '">' + esc(it.title || '') + '</h3>' +
              (it.text ? '<p class="promos__text">' + L.text(it.text, { inline: true }) + '</p>' : '') +
              (until ? '<p class="promos__until">' + L.icon('calendar-days', { size: 'sm' }) + '<span>' + esc(until) + '</span></p>' : '') +
            '</div>' +
            '<div class="promos__stub">' +
              '<button type="button" class="btn btn--sm btn--block' + (v === 'accent' ? ' btn--white' : '') + '" data-action="book" data-source="promo" data-note="' +
                esc('Акция: ' + (it.title || '')) + '">Записаться</button>' +
            '</div>' +
          '</article>' +
        '</div>' +
      '</li>';
    }).join('');

    return '<span class="promos__sky" aria-hidden="true"></span>' +
      '<div class="container promos">' +
        '<div class="promos__head">' +
          '<h2 id="promos-title" class="section__title promos__title">' + L.icon('gift', { cls: 'promos__title-icon' }) + '<span>' + esc(p.title || 'Акции') + '</span></h2>' +
        '</div>' +
        '<div class="promos__line">' +
          '<div class="promos__scroller" data-lenis-prevent><ul class="promos__rail" role="list">' + tags + '</ul></div>' +
        '</div>' +
      '</div>';
  }

  var promosDef = {
    className: 'section promos-section',
    render: function (c) { return promosHTML(c); },
    init: function (el) {
      el.classList.remove('is-armed', 'is-in');
      if (!L.motion.ok) return;
      var rail = el.querySelector('.promos__rail');
      if (!rail) return;
      el.classList.add('is-armed'); /* бирки ждут появления на экране, чтобы упасть на ленту */
      var stop = null;
      stop = L.observe(rail, function (visible) {
        if (!visible) return;
        el.classList.add('is-in');
        if (stop) { stop(); stop = null; el.__promosStop = null; }
      }, { rootMargin: '0px 0px -12% 0px' });
      el.__promosStop = stop;
      /* Страховка: если наблюдатель не сработал (секция скрыта/вне потока), не держим бирки невидимыми вечно */
      el.__promosSafety = setTimeout(function () {
        var r = rail.getBoundingClientRect();
        if (r.top < innerHeight && r.bottom > 0) el.classList.add('is-in');
      }, 2500);
    },
    destroy: function (el) {
      if (el.__promosStop) { el.__promosStop(); el.__promosStop = null; }
      clearTimeout(el.__promosSafety);
    }
  };
  L.section('promos', promosDef);

  /* Новогодний режим меняет набор видимых акций — перерисовываем только эту секцию */
  function refreshPromos() {
    var el = document.querySelector('[data-section="promos"]');
    if (!el || !L.content) return;
    if (el.__lilu) { try { promosDef.destroy(el); } catch (e) {} el.__lilu = false; }
    var hidden = (L.get(L.content, 'sections.hidden') || []).indexOf('promos') !== -1;
    var out = hidden ? false : promosHTML(L.content);
    if (out === false) { el.hidden = true; el.innerHTML = ''; return; }
    promosDef.className.split(' ').forEach(function (cl) { if (cl) el.classList.add(cl); });
    el.hidden = false;
    el.innerHTML = out;
    L.media.hydrate(el);
    promosDef.init(el, L.content, L.ctx());
    el.__lilu = true;
    el.setAttribute('data-ready', '');
    if (window.ScrollTrigger) setTimeout(function () { window.ScrollTrigger.refresh(); }, 60);
  }
  L.on('newyear:change', function (on) {
    nyState = typeof on === 'boolean' ? on : null;
    refreshPromos();
  });
})();
