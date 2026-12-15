/*
  Лента проектов Главной: каталог обложек сразу после баннера, без заголовка
  и фильтров. Под обложкой — только название. Данные и число заглушек —
  pages/home/data/projects.js.
*/
(function () {
  'use strict';
  var feed = document.querySelector('[data-project-feed]');
  if (!feed || !window.portfolioProjects) return;

  var projects = window.portfolioProjects.map(function (project) {
    return window.siteLanguage ? window.siteLanguage.project(project) : project;
  });
  var grid = feed.querySelector('.project-feed__grid');
  var reduced = matchMedia('(prefers-reduced-motion: reduce)');

  function escape(value) {
    return String(value).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
  }

  // Video covers loop silently; the poster covers loading, unsupported codecs
  // and reduced motion (then the video never starts). The file is attached only
  // when the tile nears the viewport (see watchVideos): eleven clips loading at
  // once starved each other and none reached its first frame.
  function media(project) {
    // focus — какая часть горизонтальной обложки остаётся в вертикальной плитке.
    // feed — отдельная вертикальная обложка для плитки ленты; с ней кадр
    // страницы кейса (image/video) в ленте не используется.
    var source = project.feed || project;
    var focus = project.focus ? ' style="object-position:' + escape(project.focus) + '"' : '';
    var poster = '<img src="' + escape(source.image) + '" width="' + source.width + '" height="' + source.height +
      '" alt="' + escape(project.alt) + '" loading="lazy" decoding="async" fetchpriority="low"' + focus + ' />';
    if (!source.video || reduced.matches) return poster;
    return '<span class="feed-card__video">' + poster +
      '<video data-src="' + escape(source.video) + '" poster="' + escape(source.image) + '" width="' + source.width +
      '" height="' + source.height + '" muted loop playsinline preload="none" aria-label="' + escape(project.alt) + '"' + focus + '></video></span>';
  }

  // A screen ahead the file starts buffering; it plays only while actually on
  // screen. Safari pauses muted clips started off screen and never resumes them.
  function watchVideos() {
    var videos = Array.prototype.slice.call(grid.querySelectorAll('video[data-src]'));
    if (!videos.length) return;
    function load(video) {
      if (video.src) return;
      video.muted = true;
      video.preload = 'auto';
      video.src = video.getAttribute('data-src');
    }
    function play(video) {
      load(video);
      var started = video.play();
      if (started) started.catch(function () {});
    }
    videos.forEach(function (video) {
      video.addEventListener('playing', function () { video.classList.add('is-playing'); });
      video.addEventListener('error', function () { video.classList.remove('is-playing'); });
    });
    if (!('IntersectionObserver' in window)) {
      videos.forEach(play);
      return;
    }
    var ahead = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        ahead.unobserve(entry.target);
        load(entry.target);
      });
    }, { rootMargin: '25% 0px' });
    var visible = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) play(entry.target);
        else if (entry.target.src) entry.target.pause();
      });
    });
    videos.forEach(function (video) {
      ahead.observe(video);
      visible.observe(video);
    });
  }

  /* Раскладка каталога: 4 колонки, две крупные обложки 2×2, остальные 1×1,
     часть ячеек пустует. Позиция — [колонка, строка], крупные помечены big.
     Набор повторяется вниз блоками по ROWS строк. На телефоне и планшете
     позиции не действуют: там обычный поток в две колонки.
     Поле place у проекта (его ставит админка, docs/admin.md) задаёт место
     и размер плитки явно и заменяет позицию из набора. */
  var PATTERN = [
    { c: 1, r: 1, big: true }, { c: 3, r: 1 }, { c: 4, r: 1 },
    { c: 1, r: 3 }, { c: 3, r: 3 }, { c: 4, r: 3 },
    { c: 2, r: 4 }, { c: 4, r: 4 },
    { c: 1, r: 5 }, { c: 2, r: 5 }, { c: 3, r: 5, big: true }
  ];
  var ROWS = 6;

  function cell(index) {
    if (projects[index] && projects[index].place) return projects[index].place;
    var preset = PATTERN[index % PATTERN.length];
    return { c: preset.c, r: preset.r + Math.floor(index / PATTERN.length) * ROWS, big: preset.big };
  }

  function item(index, inner, stubbed, placement) {
    var place = placement || cell(index);
    return '<li class="project-feed__item' + (place.big ? ' project-feed__item--big' : '') +
      (stubbed ? ' project-feed__item--stub" aria-hidden="true' : '') + '"' +
      ' style="--feed-col:' + place.c + ';--feed-row:' + place.r + '">' + inner + '</li>';
  }

  // Обложка-ссылка, круглая кнопка со стрелкой в правом верхнем углу и
  // название обычным текстом. Подзаголовок и теги в ленте не показываются.
  // Проект без страницы (soon: true) — обложка без ссылки, вместо стрелки
  // подпись «Скоро появится».
  function card(project, index) {
    var title = '<h3 class="feed-card__title text-body">' + escape(project.title) + '</h3>';
    if (project.soon) {
      return item(index, '<article class="feed-card">' +
        '<div class="feed-card__media"><div class="feed-card__frame">' +
        '<div class="feed-card__cover">' + media(project) + '</div>' +
        '<span class="feed-card__badge">Скоро появится</span>' +
        '</div></div>' + title + '</article>');
    }
    return item(index, '<article class="feed-card">' +
      '<div class="feed-card__media" data-action-hover><div class="feed-card__frame">' +
      '<a class="feed-card__cover" href="' + escape(project.href) + '" aria-label="Открыть кейс «' + escape(project.title) + '»">' +
      media(project) + '</a>' +
      // Ведёт туда же, что и обложка, поэтому скрыта от клавиатуры и
      // скринридера (фокус — на обложке).
      '<a class="feed-card__action btn btn--fill-glass-round btn--icon-only btn--icon-diagonal-motion" href="' + escape(project.href) +
      '" tabindex="-1" aria-hidden="true"><span class="icon icon--arrow-diagonal"></span></a>' +
      '</div></div>' + title + '</article>');
  }

  // Заглушка проекта, который ещё не описан: пустая плитка без ссылки и текста.
  function stub(index) {
    return item(index, '<div class="feed-card"><div class="feed-card__cover"></div></div>', true);
  }

  var cards = projects.map(card);
  for (var i = 0; i < (window.portfolioFeedStubs || 0); i++) cards.push(stub(projects.length + i));
  if (window.portfolioFridge && window.fridgeMagnets) {
    cards.push(item(cards.length, window.fridgeMagnets.markup(), false, window.portfolioFridge.place));
  }
  grid.innerHTML = cards.join('');
  watchVideos();
  if (window.fridgeMagnets) window.fridgeMagnets.mount(grid);
})();
