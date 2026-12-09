/* ЛиЛу — запуск админ-панели. Подключается последним: все экраны уже зарегистрированы через Admin.view(). */
(function () {
  'use strict';
  if (window.Admin && typeof window.Admin.start === 'function') { window.Admin.start(); return; }
  var app = document.getElementById('adm-app');
  if (app) app.innerHTML = '<div class="adm-fatal"><h1>Админ-панель не запустилась</h1><p>Не загрузился файл admin/js/admin-core.js. Проверьте, что на хостинг загружены все файлы.</p></div>';
})();
