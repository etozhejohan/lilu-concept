/* =====================================================================
   ЛиЛу — контент сайта по умолчанию.
   Используется, когда сервер (PHP) недоступен (демо-режим), и как
   основа: сохранённый в админке контент накладывается поверх этого
   объекта (deepMerge), поэтому новые поля появляются автоматически.

   Источники фактов (на 09.12.2026): карточки «Лилу» в 2ГИС
   (груминг-салон ул. Славы, 7 и зоотовары ул. Красной Армии, 28),
   профиль Telegram @kristina_rybka.
   Поле draft: true — текст или цена придуманы для демонстрации,
   их нужно проверить с Кристиной (админка показывает список).
   sample: true — заглушка, которую заменят настоящими материалами.
   ===================================================================== */
window.LILU_DEFAULT = {
  meta: { schema: 1, updatedAt: null },

  brand: {
    name: "ЛиЛу",
    descriptor: "груминг-салон для собак и кошек",
    logo: "",            /* картинка логотипа; пусто — словесный знак шрифтом */
    city: "Красноярск"
  },

  theme: {
    accent: ""           /* свой цвет акцента (#RRGGBB); пусто — фирменная фуксия */
  },

  sections: {
    order: ["hero", "marquee", "about", "services", "calculator", "process", "gallery", "video", "reviews", "promos", "shop", "faq", "booking", "contacts"],
    hidden: []
  },

  nav: [
    { title: "Мастер", href: "#master" },
    { title: "Цены", href: "#ceny" },
    { title: "Работы", href: "#raboty" },
    { title: "Отзывы", href: "#otzyvy" },
    { title: "Зоотовары", href: "#zootovary" },
    { title: "Контакты", href: "#kontakty" }
  ],

  contacts: {
    phone: "+7 (908) 221-51-10",
    phoneHref: "+79082215110",
    phone2: "+7 (391) 241-51-10",
    phone2Href: "+73912415110",
    phone2Note: "городской",
    email: "zootowars-lily@mail.ru",
    telegram: "kristina_rybka",
    max: "https://max.ru/u/f9LHodD0cOIlHG5gJhhgAYMPgnAwYLEr_LZP2zro_tYad_7eUQ0gGPLtpHs",
    vk: "",
    whatsapp: "",
    bookingNote: "Салон работает по предварительной записи"
  },

  /* schedule: "ЧЧ:ММ-ЧЧ:ММ" или "" (выходной); holidays: особые дни */
  locations: [
    {
      id: "salon",
      kind: "Груминг-салон",
      title: "Салон «ЛиЛу»",
      address: "ул. Славы, 7",
      area: "Солнечный, Советский район",
      city: "Красноярск",
      zip: "660132",
      lat: 56.111427,
      lon: 92.920551,
      schedule: { mon: "10:00-18:00", tue: "10:00-18:00", wed: "10:00-18:00", thu: "10:00-18:00", fri: "10:00-18:00", sat: "10:00-20:00", sun: "10:00-20:00" },
      holidays: [],
      note: "По предварительной записи",
      features: ["Пандус у входа", "Можно с коляской"],
      links: {
        gis: "https://2gis.ru/krasnoyarsk/firm/70000001022299336",
        gisRoute: "https://2gis.ru/krasnoyarsk/directions/points/%7C92.920551%2C56.111427%3B70000001022299336",
        yandex: "https://yandex.ru/maps/?pt=92.920551,56.111427&z=17&l=map",
        yandexRoute: "https://yandex.ru/maps/?rtext=~56.111427%2C92.920551&rtt=auto"
      }
    },
    {
      id: "shop",
      kind: "Зоотовары",
      title: "Магазин «ЛиЛу»",
      address: "ул. Красной Армии, 28, 1 этаж",
      area: "Железнодорожный район",
      city: "Красноярск",
      zip: "660021",
      lat: 56.013428,
      lon: 92.846852,
      schedule: { mon: "10:30-20:00", tue: "10:30-20:00", wed: "10:30-20:00", thu: "10:30-20:00", fri: "10:30-20:00", sat: "10:30-20:00", sun: "10:30-20:00" },
      holidays: [],
      note: "Корма, косметика, одежда и аксессуары",
      features: [],
      links: {
        gis: "https://2gis.ru/krasnoyarsk/firm/985690700651124",
        gisRoute: "https://2gis.ru/krasnoyarsk/directions/points/%7C92.846852%2C56.013428%3B985690700651124",
        yandex: "https://yandex.ru/maps/?pt=92.846852,56.013428&z=17&l=map",
        yandexRoute: "https://yandex.ru/maps/?rtext=~56.013428%2C92.846852&rtt=auto"
      }
    }
  ],

  hero: {
    title: "Стрижки собак и кошек на Славы, 7",
    lead: "Бережный груминг по предварительной записи. Купаем, сушим, стрижём и возвращаем питомца чистым, пушистым и спокойным.",
    ctaPrimary: "Демо-запись",
    ctaSecondary: "Позвонить",
    rating: {
      show: true,
      value: 4.7,
      count: 64,
      source: "2ГИС",
      link: "https://2gis.ru/krasnoyarsk/firm/70000001022299336/tab/reviews"
    },
    media: { type: "illustration", src: "", poster: "" },   /* illustration | image | video */
    beforeLabel: "До",
    afterLabel: "После"
  },

  marquee: {
    items: ["Стрижка собак", "Стрижка кошек", "Экспресс-линька", "Мытьё и сушка", "Чистка зубов без наркоза", "Когти и уши", "Бантик на прощание"]
  },

  about: {
    title: "Кристина, грумер «ЛиЛу»",
    text: "Стригу собак и кошек, делаю экспресс-линьку и ультразвуковую чистку зубов без наркоза.\n\nСначала знакомлюсь с питомцем и спрашиваю, каким вы хотите видеть результат. Работаю без спешки: беспокойным животным даю время привыкнуть, а сложную шерсть разбираю аккуратно.",
    draft: true,
    photo: "",
    photoAlt: "Кристина с питомцем в салоне «ЛиЛу»",
    signature: "Кристина",
    facts: [
      { value: "4,7", label: "средняя оценка на 2ГИС" },
      { value: "64", label: "оценки от клиентов" },
      { value: "2", label: "адреса: салон и зоомагазин" }
    ],
    values: [
      { icon: "hand-heart", title: "Бережно", text: "Спокойные руки и бережная сушка. Если питомец волнуется, делаем паузу." },
      { icon: "message-circle", title: "Как вы хотите", text: "Длину и форму стрижки обсуждаем до начала работы, а не после." },
      { icon: "bow", title: "С финальным штрихом", text: "Парфюм для животных и бантик по желанию." }
    ]
  },

  services: {
    title: "Услуги и цены",
    lead: "Точная стоимость зависит от породы, размера и состояния шерсти. Мастер назовёт её при записи.",
    note: "Цены в рублях. Информация на сайте не является публичной офертой.",
    categories: [
      {
        id: "dogs", title: "Собаки", icon: "dog",
        items: [
          { id: "dog-mini", name: "Комплексный груминг: мини-породы", desc: "Йорк, той-терьер, шпиц, чихуахуа, мальтипу. Мытьё, сушка, стрижка, когти, уши и глаза.", price: 2000, from: true, priceNote: "", duration: "2–2,5 ч", pet: "dog", kind: "main", popular: true, draft: true },
          { id: "dog-medium", name: "Комплексный груминг: средние породы", desc: "Ши-тцу, бишон, пудель, кокер-спаниель, вест-хайленд. Мытьё, сушка, стрижка, когти, уши и глаза.", price: 2800, from: true, priceNote: "", duration: "2,5–3 ч", pet: "dog", kind: "main", popular: false, draft: true },
          { id: "dog-large", name: "Груминг крупных пород", desc: "Стоимость и время мастер назовёт после знакомства с питомцем.", price: null, from: false, priceNote: "по договорённости", duration: "", pet: "dog", kind: "main", popular: false, draft: true },
          { id: "dog-hygiene", name: "Гигиенический груминг", desc: "Мытьё, сушка, когти, уши, стрижка гигиенических зон и лап.", price: 1500, from: true, priceNote: "", duration: "1–1,5 ч", pet: "dog", kind: "main", popular: false, draft: true },
          { id: "dog-express", name: "Экспресс-линька", desc: "Вычёсываем подшёрсток, моем и просушиваем. Шерсти дома станет заметно меньше.", price: 2000, from: true, priceNote: "", duration: "1,5–2,5 ч", pet: "dog", kind: "main", popular: true, draft: true },
          { id: "dog-bath", name: "Мытьё и сушка", desc: "Шампунь и бальзам по типу шерсти, сушка и расчёсывание.", price: 1200, from: true, priceNote: "", duration: "1 ч", pet: "dog", kind: "main", popular: false, draft: true }
        ]
      },
      {
        id: "cats", title: "Кошки", icon: "cat",
        items: [
          { id: "cat-cut", name: "Стрижка кошки", desc: "Модельная стрижка или «под льва», для коротко- и длинношёрстных.", price: 2000, from: true, priceNote: "", duration: "1,5–2 ч", pet: "cat", kind: "main", popular: true, draft: true },
          { id: "cat-express", name: "Экспресс-линька", desc: "Вычёс подшёрстка, мытьё и сушка.", price: 2200, from: true, priceNote: "", duration: "1,5–2 ч", pet: "cat", kind: "main", popular: false, draft: true },
          { id: "cat-mainecoon", name: "Искусственная линька: мейн-кун", desc: "Предварительное вычёсывание, глубокое очищение профессиональной косметикой, бережная сушка и финальное вычёсывание. Стрижка когтей по желанию.", price: 3200, from: false, priceNote: "", duration: "2,5–3 ч", pet: "cat", kind: "main", popular: true, draft: false },
          { id: "cat-bath", name: "Мытьё кошки", desc: "Мытьё, сушка и расчёсывание.", price: 1500, from: true, priceNote: "", duration: "1 ч", pet: "cat", kind: "main", popular: false, draft: true },
          { id: "cat-mats", name: "Разбор колтунов", desc: "Освобождаем шерсть от колтунов, где возможно, без стрижки.", price: 800, from: true, priceNote: "", duration: "", pet: "cat", kind: "addon", popular: false, draft: true }
        ]
      },
      {
        id: "care", title: "Уход и процедуры", icon: "sparkles",
        items: [
          { id: "teeth", name: "Ультразвуковая чистка зубов", desc: "Без наркоза.", price: 2200, from: false, priceNote: "", duration: "", pet: "any", kind: "main", popular: true, draft: false },
          { id: "nails", name: "Стрижка когтей", desc: "С подпиливанием.", price: 400, from: true, priceNote: "", duration: "", pet: "any", kind: "addon", popular: false, draft: true },
          { id: "ears", name: "Чистка ушей", desc: "", price: 300, from: true, priceNote: "", duration: "", pet: "any", kind: "addon", popular: false, draft: true },
          { id: "paws", name: "Уход за лапами", desc: "Стрижка шерсти между подушечками и бальзам. Особенно полезно зимой, после реагентов.", price: 500, from: true, priceNote: "", duration: "", pet: "dog", kind: "addon", popular: false, draft: true },
          { id: "glands", name: "Чистка параанальных желёз", desc: "", price: 400, from: true, priceNote: "", duration: "", pet: "dog", kind: "addon", popular: false, draft: true },
          { id: "bow", name: "Бантик и парфюм", desc: "Финальный штрих по желанию.", price: 0, from: false, priceNote: "в подарок", duration: "", pet: "any", kind: "addon", popular: false, draft: true }
        ]
      }
    ]
  },

  calculator: {
    title: "Сколько это будет стоить",
    lead: "Выберите питомца и услуги, и мы покажем ориентировочную цену и время.",
    note: "Расчёт ориентировочный: точную цену мастер назовёт после знакомства с питомцем."
  },

  process: {
    title: "Как проходит визит",
    lead: "От звонка до бантика: шесть шагов, в которых нет спешки.",
    steps: [
      { icon: "phone", title: "Запись", text: "Позвоните, напишите в мессенджер или оставьте заявку на сайте. Расскажите о породе, возрасте и характере питомца." },
      { icon: "heart-handshake", title: "Знакомство", text: "Мастер осмотрит шерсть и кожу и обсудит с вами длину и форму стрижки." },
      { icon: "bath", title: "Мытьё и сушка", text: "Профессиональная косметика по типу шерсти и бережная сушка." },
      { icon: "scissors", title: "Стрижка и уход", text: "Стрижка, когти, уши и глаза в спокойном темпе." },
      { icon: "bow", title: "Финальный штрих", text: "Расчёсываем, по желанию добавляем парфюм и бантик." },
      { icon: "smile", title: "Встреча", text: "Забираете чистого и пушистого питомца. Мастер подскажет, когда прийти в следующий раз." }
    ],
    prepTitle: "Как подготовить питомца",
    prep: [
      "Погуляйте с собакой перед визитом.",
      "Не кормите плотно за 2–3 часа до процедуры.",
      "Возьмите поводок или переноску.",
      "Расскажите мастеру об аллергиях, болезнях кожи и страхах питомца.",
      "Если щенок или котёнок идёт к грумеру впервые, предупредите при записи."
    ]
  },

  gallery: {
    title: "Работы мастера",
    lead: "Потяните ползунок, чтобы сравнить до и после.",
    filters: ["Все", "Собаки", "Кошки"],
    beforeAfter: [
      { id: "ba-1", before: "", after: "", caption: "Здесь будет пара фото до и после", sample: true }
    ],
    items: [
      { id: "g-1", src: "", thumb: "", alt: "", caption: "", tag: "Собаки", placeholder: "dog", sample: true },
      { id: "g-2", src: "", thumb: "", alt: "", caption: "", tag: "Кошки", placeholder: "cat", sample: true },
      { id: "g-3", src: "", thumb: "", alt: "", caption: "", tag: "Собаки", placeholder: "dog", sample: true },
      { id: "g-4", src: "", thumb: "", alt: "", caption: "", tag: "Собаки", placeholder: "bubbles", sample: true },
      { id: "g-5", src: "", thumb: "", alt: "", caption: "", tag: "Кошки", placeholder: "cat", sample: true },
      { id: "g-6", src: "", thumb: "", alt: "", caption: "", tag: "Собаки", placeholder: "bow", sample: true },
      { id: "g-7", src: "", thumb: "", alt: "", caption: "", tag: "Кошки", placeholder: "bubbles", sample: true },
      { id: "g-8", src: "", thumb: "", alt: "", caption: "", tag: "Собаки", placeholder: "dog", sample: true }
    ]
  },

  video: {
    title: "Видео из салона",
    lead: "Короткие ролики о том, как проходит груминг.",
    items: [
      { id: "v-1", title: "Экспресс-линька", src: "", poster: "", sample: true },
      { id: "v-2", title: "Стрижка шпица", src: "", poster: "", sample: true },
      { id: "v-3", title: "Мейн-кун после линьки", src: "", poster: "", sample: true }
    ]
  },

  reviews: {
    title: "Отзывы",
    lead: "Что чаще всего отмечают клиенты на 2ГИС.",
    rating: 4.7,
    ratingCount: 64,
    reviewsCount: 40,
    source: "2ГИС",
    link: "https://2gis.ru/krasnoyarsk/firm/70000001022299336/tab/reviews",
    themes: [
      "Бережное, спокойное обращение",
      "Питомцы возвращаются чистыми и ароматными",
      "Мастер слушает пожелания хозяев",
      "Находит подход к сложным животным",
      "Честные цены",
      "Многие клиенты ходят годами"
    ],
    allowSubmit: true,
    items: [
      { id: "r-1", name: "Имя клиента", pet: "Порода питомца", text: "Здесь появится отзыв вашего клиента. Добавьте его в админ-панели или одобрите отзыв, присланный через сайт.", rating: 5, date: "", photo: "", sample: true },
      { id: "r-2", name: "Имя клиента", pet: "Порода питомца", text: "Образец отзыва. Настоящие отзывы клиентов заменят эти карточки, как только вы их добавите.", rating: 5, date: "", photo: "", sample: true },
      { id: "r-3", name: "Имя клиента", pet: "Порода питомца", text: "Карточка-образец. Можно прикрепить фото питомца после груминга.", rating: 5, date: "", photo: "", sample: true }
    ]
  },

  promos: {
    title: "Акции",
    items: [
      { id: "p-gift", title: "Подарите груминг", text: "Сертификат на любую услугу салона: подарок для тех, у кого дома хвост.", badge: "К Новому году", until: "2026-12-31", enabled: true, newYearOnly: true, draft: true },
      { id: "p-look", title: "Праздничный образ", text: "Бантик, праздничный аксессуар и аромат, чтобы питомец был готов к фото под ёлкой.", badge: "Декабрь", until: "2026-12-31", enabled: true, newYearOnly: true, draft: true }
    ]
  },

  shop: {
    title: "Зоотовары на Красной Армии, 28",
    lead: "Корма, косметика для шерсти, одежда и аксессуары. Работаем каждый день с 10:30 до 20:00.",
    locationId: "shop",
    photo: "",
    categories: [
      { icon: "bone", title: "Корма и лакомства", text: "Для собак и кошек разного возраста." },
      { icon: "droplets", title: "Шампуни и уход", text: "Косметика для шерсти и кожи." },
      { icon: "ribbon", title: "Одежда и аксессуары", text: "Комбинезоны, шлейки, игрушки." },
      { icon: "package", title: "Под заказ", text: "Не нашли нужное? Спросите, и мы постараемся привезти.", draft: true }
    ],
    cta: "Уточнить наличие"
  },

  faq: {
    title: "Частые вопросы",
    items: [
      { q: "Нужно ли записываться заранее?", a: "Да, салон на Славы, 7 работает по предварительной записи. Так мастер выделит время только вашему питомцу." },
      { q: "Сколько длится груминг?", a: "Обычно от 1 до 3 часов: всё зависит от породы, размера и состояния шерсти. Искусственная линька мейн-куна занимает 2,5–3 часа." },
      { q: "Можно ли остаться рядом с питомцем?", a: "Обсудите это при записи. Некоторым животным спокойнее без хозяина, другим, наоборот, рядом с ним.", draft: true },
      { q: "Мой питомец боится стрижки. Что делать?", a: "Предупредите при записи. Мастер будет работать в спокойном темпе и сделает паузу, если питомец волнуется." },
      { q: "Чистка зубов правда без наркоза?", a: "Да, ультразвуковую чистку зубов делаем без наркоза." },
      { q: "Где купить корм и косметику?", a: "В нашем магазине зоотоваров на ул. Красной Армии, 28. Он работает каждый день с 10:30 до 20:00." },
      { q: "Как оплатить услуги?", a: "Способы оплаты уточняйте у мастера при записи.", draft: true }
    ]
  },

  booking: {
    title: "Тестовая запись на груминг",
    lead: "Попробуйте выбрать услугу, день и время. Заявка появится в демо-админке этого браузера.",
    petTypes: ["Собака", "Кошка", "Другое"],
    askDate: true,
    daysAhead: 30,
    slotStep: 30,
    successTitle: "Тестовая заявка сохранена",
    successText: "В демо-админке её можно посмотреть в разделе «Заявки».",
    altTitle: "Удобнее голосом или в мессенджере?"
  },

  legal: {
    ownerFull: "Индивидуальный предприниматель Рыбалкина Кристина Леонидовна",
    ownerShort: "ИП Рыбалкина К. Л.",
    inn: "",
    ogrnip: "",
    registeredBy: "",
    legalAddress: "",
    email: "zootowars-lily@mail.ru",
    phone: "+7 (908) 221-51-10",
    rknNumber: "",
    docsDate: "2026-12-09",
    draft: true
  },

  cookies: {
    text: "Мы используем cookie, чтобы сайт работал. С вашего согласия также учитываем посещения через Яндекс Метрику."
  },

  newYear: {
    mode: "button",            /* off | button | auto */
    autoFrom: "12-01",
    autoTo: "01-14",
    greeting: "С наступающим Новым годом!",
    text: "Пусть хвосты виляют, а шерсть блестит.",
    sound: true,
    countdown: true,
    hats: true,
    gifts: true
  },

  seo: {
    title: "ЛиЛу: груминг-салон для собак и кошек в Красноярске, ул. Славы, 7",
    description: "Стрижка собак и кошек, экспресс-линька, ультразвуковая чистка зубов без наркоза. Груминг по записи в Солнечном: +7 (908) 221-51-10.",
    ogImage: "assets/img/og-image.png",
    siteUrl: "",
    yandexVerification: "",
    metrikaId: ""
  },

  footer: {
    note: "Груминг-салон и зоотовары в Красноярске"
  }
};
