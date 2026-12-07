/* Главная: опубликованные кейсы и система тегов для фильтра
   (components/project-feed). На Главную попадают только описанные кейсы.
   Платформа выбирается переключателем, остальные теги — чипами;
   у проекта не больше четырёх тегов, по одному из каждой группы.
   video — необязательная обложка-видео (webm, 16:10); image тогда служит
   заглушкой, пока видео грузится или если его нельзя воспроизвести.
   Обложка живёт в covers/ кейса и она же — первый кадр страницы кейса
   (проверяет scripts/check-case-covers.js).
   soon: true — проект без страницы: в ленте обложка без ссылки с подписью
   «Скоро появится»; ему нужны только title, feed и alt.
   feed — необязательная вертикальная обложка только для ленты Главной
   (крупная плитка 3:4, обычная 5:6); страница кейса берёт image/video.
   feed.video — зацикленная обложка ленты без звука; feed.image — её первый кадр
   на время загрузки и при reduced motion.
   focus — необязательная точка кадрирования (object-position): плитки ленты
   вертикальные, а обложки пока горизонтальные; по умолчанию — центр.
   place — место плитки на десктопе { c: колонка 1–4, r: строка, big: крупная 2×2 };
   его ставит админка (docs/admin.md), без него место берётся из набора ленты. */
window.portfolioPlatforms = [
  { id: 'mobile', label: 'Mobile' },
  { id: 'web', label: 'Web' }
];

window.portfolioTags = [
  { id: 'avito', label: 'Avito', group: 'company' },
  { id: 'ozon', label: 'Ozon', group: 'company' },
  { id: 'b2c', label: 'B2C', group: 'audience' },
  { id: 'b2b', label: 'B2B', group: 'audience' },
  { id: 'charity', label: 'Благотворительность', group: 'industry' },
  { id: 'ecommerce', label: 'E-commerce', group: 'industry' },
  { id: 'maps', label: 'Карты', group: 'product' },
  { id: 'crm', label: 'CRM', group: 'product' },
  { id: 'payments', label: 'Платежи', group: 'product' }
];

window.portfolioProjects = [
  {
    id: 'customer-segments',
    feed: { image: '/projects/ozon-crm/customer-segments/covers/feed-cover-frame-2147239075-1800x2400.webp', width: 1800, height: 2400 },
    title: 'How to work with your audience as a seller',
    description: 'Сегменты покупателей и рассылки для продавцов',
    href: '/projects/ozon-crm/customer-segments/',
    image: '/projects/ozon-crm/customer-segments/covers/cover-laptop-2880x1800.webp',
    width: 2880,
    height: 1800,
    alt: 'Раздел CRM в кабинете Ozon Seller: постоянные покупатели и рекомендации по сегментам',
    platforms: ['web'],
    tags: ['ozon', 'b2b', 'ecommerce', 'crm'],
    place: { c: 1, r: 1, big: true }
  },
  {
    id: 'kind-subscription',
    feed: { image: '/projects/avito-charity/subscription/covers/feed-cover-324719911-1500x1800-en.webp', video: '/projects/avito-charity/subscription/covers/feed-cover-subscription-payment-loop-1500x1800-en.mp4', width: 1500, height: 1800 },
    title: 'Help charities with monthly donation subscription',
    description: 'Ежемесячная помощь фондам в приложении',
    href: '/projects/avito-charity/subscription/',
    image: '/projects/avito-charity/subscription/covers/subscription-cover-v2-2880x1800.webp',
    width: 2880,
    height: 1800,
    alt: '«Добрая подписка» в приложении Авито',
    platforms: ['mobile', 'web'],
    tags: ['avito', 'b2c', 'charity', 'payments'],
    place: { c: 3, r: 1 }
  },
  {
    id: 'recycle-map',
    feed: { image: '/projects/avito-charity/recycle-map/covers/feed-cover-324719910-1500x1800.webp', width: 1500, height: 1800 },
    title: 'Recycle things and save our planet',
    description: 'Поиск пункта приёма, фильтры и избранное',
    href: '/projects/avito-charity/recycle-map/',
    image: '/projects/avito-charity/recycle-map/covers/cover-laptop-2880x1800.webp',
    width: 2880,
    height: 1800,
    alt: 'Карта переработки Авито на экране ноутбука: пункты приёма, категории и избранное',
    platforms: ['mobile', 'web'],
    tags: ['avito', 'b2c', 'charity', 'maps'],
    place: { c: 4, r: 1 }
  },
  {
    id: 'about-company',
    soon: true,
    title: 'Wanna know more about Avito? Go to the website!',
    feed: { image: '/projects/avito-charity/about-company/covers/feed-cover-324719912-1500x1800.webp', width: 1500, height: 1800 },
    alt: 'Телефон в руке с лендингом Авито: пять бизнес-направлений — товары, авто, недвижимость, работа',
    place: { c: 1, r: 3 }
  },
  {
    id: 'watches-patches',
    soon: true,
    title: 'Keep track of your health right in the smartwatches',
    feed: { image: '/projects/swtec-medical/watches-patches/covers/feed-cover-1500x1800.webp', width: 1500, height: 1800 },
    alt: 'Умные часы с экраном показателей: пульс 100 ударов в минуту, 10 757 шагов, 2 345 килокалорий',
    place: { c: 3, r: 3 }
  },
  {
    id: 'patient-app',
    soon: true,
    title: 'Medical app for everyone',
    feed: { image: '/projects/swtec-medical/patient-app/covers/feed-cover-patient-points-1500x1800.webp', width: 1500, height: 1800 },
    alt: 'Patient app points screen with a bear avatar, level progress and a points chart',
    place: { c: 4, r: 3 }
  },
  {
    id: 'minimum-price',
    soon: true,
    title: 'Set a discount on your products and manage prices on one page',
    feed: { image: '/projects/ozon-prices/minimum-price/covers/feed-cover-frame-2147239076-1800x2400.webp', width: 1800, height: 2400 },
    alt: 'Бустинг акций в ценах: карточка с показателем 22% и зелёным индикатором',
    place: { c: 1, r: 4, big: true }
  },
  {
    id: 'charity-profile',
    soon: true,
    title: 'Find out about charity products in your account',
    feed: { image: '/projects/avito-charity/charity-profile/covers/feed-cover-324719915-1500x1800.webp', width: 1500, height: 1800 },
    alt: 'Телефон на зелёной ткани с разделом «#яПомогаю» в Авито: подписки, поддержка людей, забота о природе',
    place: { c: 4, r: 4 }
  },
  {
    id: 'wild-animal-help',
    soon: true,
    title: 'If you encounter a wild animal, our volunteers will help you figure out what to do in this situation',
    feed: { image: '/projects/avito-charity/wild-animal-help/covers/feed-cover-wild-animal-help-1500x1800.webp', width: 1500, height: 1800 },
    alt: 'Avito and Russian Biological Society wildlife help website on a phone, with a fawn and a form to describe what happened',
    place: { c: 1, r: 6 }
  },
  {
    id: 'anti-bullying',
    soon: true,
    title: 'Say no to bullying! How to support a loved one and help them cope with harassment',
    feed: { image: '/projects/avito-charity/anti-bullying/covers/feed-cover-anti-bullying-1500x1800.webp', width: 1500, height: 1800 },
    alt: 'Avito and Shalash anti-bullying website on a phone, with a blue background and illustrated cards offering games and advice',
    place: { c: 2, r: 6 }
  },
  {
    id: 'doctor-dashboard',
    soon: true,
    title: 'Monitor your patient\'s health and collect data from different wearable devices',
    feed: { image: '/projects/swtec-medical/doctor-dashboard/covers/feed-cover-frame-2147239077-1800x2400.webp', width: 1800, height: 2400 },
    alt: 'Дашборд врача: список пациентов с событиями по дням и почасовой график показателя',
    place: { c: 3, r: 6, big: true }
  },
  {
    id: 'employee-account',
    soon: true,
    title: 'You work in a company and want to set up a vacation? Or check the office map? This is possible in one account',
    feed: { image: '/projects/employee-account/covers/feed-cover-frame-2147239078-1800x2400.webp', width: 1800, height: 2400 },
    alt: 'Личный кабинет сотрудника: план офиса и управление рабочими местами',
    place: { c: 1, r: 8, big: true }
  }
];

/* Заглушки в ленте Главной: пустые плитки на местах проектов, которые ещё
   не описаны. Убираются по мере добавления кейсов выше. */
window.portfolioFeedStubs = 0;

/* Interactive door below the final project, on the opposite side of the grid. This is
   a feed component, not a case: no link, cover asset, or "coming soon" badge. */
window.portfolioFridge = { place: { c: 3, r: 10, big: true } };
