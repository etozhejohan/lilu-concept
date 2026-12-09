/* ЛиЛу, админка — экран «Главный экран» (content.hero) */
(function () {
  'use strict';

  function build(v) {
    var A = window.Admin, K = window.AdminViewsA, h = K.h;
    var body = K.page(v.container, {
      title: 'Главный экран',
      lead: 'Первое, что видит посетитель. Коротко скажите, что вы делаете и где, и дайте записаться в один клик.'
    });

    body.appendChild(K.group({ title: 'Заголовок и текст', icon: 'type', hint: 'Лучше всего работает формула «что делаем + где»: «Стрижки собак и кошек на Славы, 7».' },
      K.f('text', { path: 'hero.title', label: 'Заголовок', maxlength: 80, placeholder: 'Стрижки собак и кошек на Славы, 7' }),
      K.f('textarea', { path: 'hero.lead', label: 'Текст под заголовком', rows: 3, maxlength: 240, hint: 'Одно-два предложения: как вы работаете и что получит питомец.' })
    ));

    body.appendChild(K.group({ title: 'Кнопки', icon: 'calendar-check' },
      K.row(
        K.f('text', { path: 'hero.ctaPrimary', label: 'Главная кнопка', maxlength: 24, placeholder: 'Записаться', hint: 'Открывает форму записи.' }),
        K.f('text', { path: 'hero.ctaSecondary', label: 'Вторая кнопка', maxlength: 24, placeholder: 'Позвонить', hint: 'Звонит на основной номер из «Контактов».' })
      )
    ));

    var ratingBox = K.box('va-collapse',
      K.row(
        K.f('number', { path: 'hero.rating.value', label: 'Оценка', min: 1, max: 5, step: 0.1, hint: 'Например, 4,7' }),
        K.f('number', { path: 'hero.rating.count', label: 'Сколько оценок', min: 0, step: 1 })
      ),
      K.row(
        K.f('text', { path: 'hero.rating.source', label: 'Где стоит оценка', maxlength: 24, placeholder: '2ГИС' }),
        K.f('text', { path: 'hero.rating.link', label: 'Ссылка на отзывы', type: 'url', placeholder: 'https://2gis.ru/…', hint: 'Клиент сможет проверить рейтинг.' })
      ),
      K.note('Указывайте только настоящую оценку с карт. Если она изменилась, обновите цифры здесь.', { tone: 'info' })
    );
    body.appendChild(K.group({ title: 'Рейтинг', icon: 'star' },
      K.f('toggle', { path: 'hero.rating.show', label: 'Показывать рейтинг на первом экране' }),
      ratingBox
    ));
    function syncRating() { ratingBox.hidden = !A.get('hero.rating.show'); }
    syncRating();
    v.watch(syncRating);

    /* Медиа справа: иллюстрация, фото или видео */
    var type = A.get('hero.media.type') || 'illustration';
    var illBox = K.box('',
      K.note('Сейчас справа нарисованная собачка: при прокрутке гребень «расчёсывает» её из «до» в «после». Подписи можно поменять.', { tone: 'info', icon: 'sparkles' }),
      K.row(
        K.f('text', { path: 'hero.beforeLabel', label: 'Подпись «до»', maxlength: 14, placeholder: 'До' }),
        K.f('text', { path: 'hero.afterLabel', label: 'Подпись «после»', maxlength: 14, placeholder: 'После' })
      ));
    var imgBox = K.box('',
      K.f('media', { path: 'hero.media.src', accept: 'image', label: 'Фотография', hint: 'Лучше вертикальная или квадратная: вы с питомцем после груминга. Подойдёт фото с телефона.' }));
    var vidBox = K.box('',
      K.f('media', { path: 'hero.media.src', accept: 'video', label: 'Видео', hint: 'Короткий ролик без звука, до 30 секунд. Будет играть по кругу.' }),
      K.f('media', { path: 'hero.media.poster', accept: 'image', label: 'Обложка видео', hint: 'Показывается, пока видео загружается.' }));

    function sync(t) {
      illBox.hidden = t !== 'illustration';
      imgBox.hidden = t !== 'image';
      vidBox.hidden = t !== 'video';
    }
    var choice = K.choice({
      path: 'hero.media.type', label: 'Что показать справа от заголовка',
      options: [
        { value: 'illustration', label: 'Иллюстрация', text: 'Собачка «до и после» с гребнем', icon: 'sparkles' },
        { value: 'image', label: 'Фотография', text: 'Ваше фото в пенной рамке', icon: 'image' },
        { value: 'video', label: 'Видео', text: 'Короткий ролик без звука', icon: 'video' }
      ],
      onChange: function (t) {
        if (t !== type && A.get('hero.media.src')) {
          /* фото и видео — разные файлы: сбрасываем выбранный файл, чтобы не показать фото вместо видео */
          A.set('hero.media.src', '');
          if (t !== 'video') A.set('hero.media.poster', '');
          type = t;
          v.rebuild();
          return;
        }
        type = t; sync(t);
      }
    });
    sync(type);
    body.appendChild(K.group({ title: 'Картинка справа', icon: 'image' }, choice, illBox, imgBox, vidBox));
  }

  function register() {
    window.Admin.view('hero', {
      title: 'Главный экран', icon: 'house', group: 'site', order: 10, anchor: '#top',
      render: function (container, ctx) { return window.AdminViewsA.mount(container, ctx, build); }
    });
  }
  if (window.Admin && window.Admin.view) register();
  else document.addEventListener('DOMContentLoaded', function () { if (window.Admin && window.Admin.view) register(); });
})();
