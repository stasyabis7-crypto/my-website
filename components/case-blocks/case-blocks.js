/*
  Кейсы — поведение блоков из case-blocks.css.
  - Счётчик чисел в карточках метрик (.case-metric__value): при попадании
    карточки во вьюпорт цифры "досчитывают" от 0 до финального значения
    из разметки. Работает с любым текстом, где есть числа — регуляркой
    находит их в строке и анимирует каждое отдельно, не трогая остальной
    текст (суффиксы вроде "тыс.", префиксы вроде "До") и сохраняя число
    знаков после запятой ("1,5–3 тыс." → анимируются и 1,5, и 3).
    Без JS/при prefers-reduced-motion просто остаётся финальный текст
    из разметки — анимация не обязательна для восприятия контента.
*/
(function () {
  'use strict';

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var els = document.querySelectorAll('.case-metric__value');
  if (!els.length || reduced || !('IntersectionObserver' in window)) return;

  // Разряды через пробел ("4 956") — одно число, а не два.
  var englishNumbers = document.documentElement.lang === 'en';
  var NUMBER_RE = englishNumbers ? /\d{1,3}(?:[,   ]\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g : /\d{1,3}(?:[   ]\d{3})+(?:,\d+)?|\d+(?:,\d+)?/g;
  var GROUP_RE = englishNumbers ? /[,   ]/ : /[   ]/;
  var DURATION = 1200;

  function animate(el) {
    var final = el.textContent;
    var matches = final.match(NUMBER_RE);
    if (!matches) return;

    var targets = matches.map(function (m) {
      return parseFloat(englishNumbers ? m.replace(/[,   ]/g, '') : m.replace(/[   ]/g, '').replace(',', '.'));
    });
    var decimals = matches.map(function (m) {
      var i = m.indexOf(englishNumbers ? '.' : ',');
      return i === -1 ? 0 : m.length - i - 1;
    });
    var groups = matches.map(function (m) { return (m.match(GROUP_RE) || [''])[0]; });

    var start = null;

    function frame(ts) {
      if (start === null) start = ts;
      var t = Math.min((ts - start) / DURATION, 1);
      var eased = 1 - Math.pow(1 - t, 3);
      var i = 0;
      el.textContent = final.replace(NUMBER_RE, function () {
        var text = (targets[i] * eased).toFixed(decimals[i]);
        if (!englishNumbers) text = text.replace('.', ',');
        if (groups[i]) text = text.replace(/\B(?=(\d{3})+(?!\d))/g, groups[i]);
        i++;
        return text;
      });
      if (t < 1) {
        requestAnimationFrame(frame);
      } else {
        el.textContent = final;
      }
    }

    requestAnimationFrame(frame);
  }

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        animate(entry.target);
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.4 });

  els.forEach(function (el) { io.observe(el); });
})();

/*
  Карусель метрик (.case-cover__metrics-scroll, ≤900px), колонок роли
  (.case-role__cols-scroll, 641–900px, case-blocks.css) — общий
  код: fade-градиенты по краям видны только пока с этой стороны
  действительно есть карточка/колонка, уходящая за сетку: .is-at-start
  снимает левый градиент (первый элемент стоит по сетке, дальше
  скроллить некуда), .is-at-end — правый (последний элемент по сетке).
  В середине (оба края выглядывают за экран) видны оба.
*/
(function () {
  'use strict';

  var EPS = 2;

  document.querySelectorAll('.case-cover__metrics-scroll, .case-role__cols-scroll').forEach(function (wrap) {
    var track = wrap.querySelector('.case-cover__metrics, .case-role__cols');
    if (!track) return;

    function update() {
      var atStart = track.scrollLeft <= EPS;
      var atEnd = track.scrollLeft >= track.scrollWidth - track.clientWidth - EPS;
      wrap.classList.toggle('is-at-start', atStart);
      wrap.classList.toggle('is-at-end', atEnd);
    }

    track.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  });
})();


/* Три одинаковых баннера с симметричными полями останавливаются в начале,
   посередине и в конце диапазона прокрутки. */
document.querySelectorAll('.cg-banner-row__track').forEach(function (track) {
  const lastIndex = track.children.length - 1;
  if (lastIndex < 1) return;
  const pagination = document.createElement('div');
  pagination.className = 'cg-banner-row__dots btn-pagination';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const label = document.documentElement.lang === 'ru' ? 'Показать баннер ' : 'Show banner ';
  let settleTimer;
  function cancelPendingTap() {
    clearTimeout(settleTimer);
  }
  function showCard(index) {
    track.scrollTo({
      left: (track.scrollWidth - track.clientWidth) * index / lastIndex,
      behavior: reducedMotion.matches ? 'instant' : 'smooth'
    });
  }
  const dots = Array.from(track.children, function (card, index) {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'btn btn--fill-dot';
    dot.setAttribute('aria-label', label + (index + 1));
    dot.addEventListener('click', function () {
      cancelPendingTap();
      showCard(index);
      // WebKit may finish an earlier smooth scroll after a second tap.
      settleTimer = setTimeout(function () {
        if (current !== index) showCard(index);
      }, 320);
    });
    pagination.append(dot);
    return dot;
  });
  track.after(pagination);

  let current = -1;
  function update() {
    const range = track.scrollWidth - track.clientWidth;
    const progress = range ? Math.max(0, Math.min(1, track.scrollLeft / range)) : 0;
    const index = Math.round(progress * lastIndex);
    if (current === index) return;
    pagination.toggleAttribute('data-backward', index < current);
    pagination.style.setProperty('--active-dot', index);
    if (current >= 0) dots[current].removeAttribute('aria-current');
    dots[index].setAttribute('aria-current', 'true');
    current = index;
  }
  // Keep horizontal wheel gestures native: page-motion's incremental scrollTo
  // calls would snap back to the same card on every frame.
  track.addEventListener('wheel', function (event) {
    cancelPendingTap();
    if (event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) event.stopPropagation();
  }, { passive: true });
  track.addEventListener('pointerdown', cancelPendingTap, { passive: true });
  track.addEventListener('keydown', cancelPendingTap);
  track.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  update();
});

/* Стопка команды: автоматическое перелистывание и клик по колоде, без свайпа. */
(function () {
  'use strict';
  document.querySelectorAll('.case-team__carousel').forEach(function (carousel) {
    var cards = Array.from(carousel.querySelectorAll('.case-team__card'));
    if (cards.length < 2) return;
    var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    var active = 0, busy = false, visible = false, paused = motion.matches;
    var timer;

    function render() {
      cards.forEach(function (card, i) {
        var position = (i - active + cards.length) % cards.length;
        card.dataset.position = position;
        card.setAttribute('aria-hidden', String(position !== 0));
        card.inert = position !== 0;
      });
    }
    function schedule() {
      clearTimeout(timer);
      if (!paused && visible && !document.hidden &&
          !carousel.matches(':hover') && !carousel.contains(document.activeElement)) {
        timer = setTimeout(advance, 4500);
      }
    }
    function advance() {
      if (busy) return;
      clearTimeout(timer);
      busy = true;
      var outgoing = cards[active];
      outgoing.classList.add('is-leaving');
      setTimeout(function () {
        active = (active + 1) % cards.length;
        render();
        outgoing.classList.remove('is-leaving');
        busy = false;
        schedule();
      }, motion.matches ? 0 : 650);
    }
    cards.forEach(function (card, i) {
      var next = card.querySelector('[data-team-next]');
      next.setAttribute('aria-label', card.querySelector('h3').textContent + ', ' + (i + 1) + ' из ' + cards.length + '. Следующая карточка команды');
      next.addEventListener('click', advance);
      next.hidden = false;
    });
    carousel.addEventListener('mouseenter', schedule);
    carousel.addEventListener('mouseleave', schedule);
    carousel.addEventListener('focusin', schedule);
    carousel.addEventListener('focusout', function () { setTimeout(schedule, 0); });
    document.addEventListener('visibilitychange', schedule);
    motion.addEventListener('change', function () {
      paused = motion.matches;
      schedule();
    });
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      schedule();
    }, { threshold: 0.5 }).observe(carousel);
    render();
    carousel.classList.add('is-ready');
    var deck = carousel.querySelector('.case-team__cards');
    new ResizeObserver(function () {
      carousel.style.setProperty('--deck-width', deck.offsetWidth + 'px');
      carousel.style.setProperty('--deck-height', deck.offsetHeight + 'px');
    }).observe(deck);
  });
})();


/* Run the scenario only while it is visible. CSS owns every animation frame. */
(function () {
  'use strict';
  var scenarios = document.querySelectorAll('.case-scenario');
  var reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (!scenarios.length || !('IntersectionObserver' in window)) return;
  function sync(section) {
    var paused = !section.dataset.inView || document.hidden || reduced.matches;
    if (!paused) section.classList.add('is-running');
    section.classList.toggle('is-paused', paused);
  }
  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) entry.target.dataset.inView = 'true';
      else delete entry.target.dataset.inView;
      sync(entry.target);
    });
  }, { threshold: .15 });
  scenarios.forEach(function (section) { observer.observe(section); });
  function syncAll() { scenarios.forEach(sync); }
  document.addEventListener('visibilitychange', syncAll);
  reduced.addEventListener('change', syncAll);
})();

/* Видео-обложка кейса не запускается при prefers-reduced-motion:
   load() возвращает к заглушке (poster) вместо первого кадра. */
(function () {
  'use strict';
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.querySelectorAll('.case-cover__media video[autoplay]').forEach(function (video) {
    video.removeAttribute('autoplay');
    video.pause();
    video.load();
  });
})();

/*
  Подписи колонок .case-role__col-subtitle обрезаются в 1 строку с
  многоточием. На десктопе (мышь) при наведении на обрезанную подпись —
  подсказка .case-tooltip с полным текстом (как у описаний карточек на
  Главной). Если текст помещается — подсказки нет. Нативный title
  снимаем, чтобы не было двух подсказок; на тач-устройствах всё как было.
*/
(function () {
  'use strict';
  var mq = window.matchMedia('(hover: hover) and (pointer: fine)');
  var els = document.querySelectorAll('.case-role__col-subtitle');
  if (!els.length || !mq.matches) return;

  var tooltip = document.createElement('div');
  tooltip.className = 'case-tooltip text-body';
  tooltip.setAttribute('role', 'tooltip');
  tooltip.id = 'case-tooltip';
  tooltip.hidden = true;
  document.body.appendChild(tooltip);
  var owner = null;

  function hide() {
    tooltip.hidden = true;
    if (owner) owner.removeAttribute('aria-describedby');
    owner = null;
  }

  function show(el) {
    if (el.scrollWidth <= el.clientWidth + 0.5) { hide(); return; }
    owner = el;
    el.setAttribute('aria-describedby', tooltip.id);
    tooltip.textContent = el.dataset.fullText || el.textContent;
    tooltip.hidden = false;
    var r = el.getBoundingClientRect();
    tooltip.style.left = Math.max(16, Math.min(r.left, innerWidth - tooltip.offsetWidth - 16)) + 'px';
    tooltip.style.top = Math.max(16, Math.min(r.bottom + 8, innerHeight - tooltip.offsetHeight - 16)) + 'px';
  }

  els.forEach(function (el) {
    var t = el.getAttribute('title');
    if (t) { el.dataset.fullText = t; el.removeAttribute('title'); }
    el.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') show(el); });
    el.addEventListener('pointerleave', hide);
  });
  window.addEventListener('scroll', hide, { passive: true });
  window.addEventListener('resize', hide);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hide(); });
})();
