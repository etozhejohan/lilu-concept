/* ЛиЛу — запуск. Подключается последним: к этому моменту все секции и модули зарегистрированы. */
(function () {
  'use strict';
  if (!window.Lilu || !window.Lilu.boot) { var p = document.querySelector('.fx-preloader'); if (p) p.remove(); return; }
  if (window.gsap && window.ScrollTrigger) { try { window.gsap.registerPlugin(window.ScrollTrigger); } catch (e) {} }
  window.Lilu.boot();
})();
