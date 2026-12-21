/* Home video banner: poster first, clip fades in once it plays; page-entry copy reveal. */
(() => {
  'use strict';
  const hero = document.querySelector('.mood-hero--video');
  if (!hero) return;
  // Scroll the backdrop more slowly than the page; align the frame to the feed grid.
  // Only this banner moves: the document, anchors and touch scrolling stay native.
  const stage = hero.querySelector('.mood-stage');
  const backdrop = hero.querySelector('.hero-video');
  const feed = document.querySelector('[data-project-feed]');
  let gutter = 0;
  const measureGutter = () => {
    gutter = feed ? parseFloat(getComputedStyle(feed).paddingLeft) || 0 : 0;
    hero.style.setProperty('--hero-scroll-gutter', `${gutter}px`);
    hero.style.setProperty('--hero-inline-size', `${hero.clientWidth}px`);
  };
  measureGutter();
  const scrollReduced = matchMedia('(prefers-reduced-motion: reduce)');
  let scrollFrame = 0;
  const syncScroll = () => {
    scrollFrame = 0;
    const height = hero.offsetHeight;
    const distance = Math.max(0, Math.min(height, -hero.getBoundingClientRect().top));
    const progress = scrollReduced.matches ? 0 : Math.min(1, distance / (height * .45));
    const edge = gutter * progress;
    backdrop.style.transform = `translateY(${scrollReduced.matches ? 0 : distance * .15}px)`;
    stage.style.marginInline = `${edge}px`;
    stage.style.borderRadius = `calc(var(--radius-hero) * ${progress})`;
  };
  const queueScroll = () => {
    if (!scrollFrame) scrollFrame = requestAnimationFrame(syncScroll);
  };
  addEventListener('scroll', queueScroll, { passive: true });
  addEventListener('resize', () => { measureGutter(); queueScroll(); }, { passive: true });
  addEventListener('pageshow', queueScroll);
  scrollReduced.addEventListener('change', queueScroll);
  new ResizeObserver(queueScroll).observe(hero);
  syncScroll();
  const title = hero.querySelector('.mood-title');
  // Reveal whole typographic groups: a standalone inline-block «с» can wrap.
  const words = window.siteTypography.keepWordsTogether(title.textContent.trim()).split(/[ \t\r\n]+/);
  title.setAttribute('aria-label', title.textContent.trim());
  title.replaceChildren(...words.flatMap((word, i) => {
    const span = document.createElement('span');
    span.className = 'hero-reveal-word';
    span.setAttribute('aria-hidden', 'true');
    span.textContent = word;
    return i ? [document.createTextNode(' '), span] : [span];
  }));
  hero.classList.add('is-reveal-pending');
  const reveal = () => {
    // The copy never waits for the clip, fonts or the page loader.
    if (document.hidden) return;
    const lines = [];
    title.querySelectorAll('.hero-reveal-word').forEach(word => {
      if (!lines.includes(word.offsetTop)) lines.push(word.offsetTop);
      word.style.setProperty('--reveal-delay', `${lines.indexOf(word.offsetTop) * .08}s`);
    });
    hero.classList.remove('is-reveal-pending');
    hero.classList.add('is-revealing');
  };
  reveal();
  addEventListener('pageshow', event => {
    if (!event.persisted) return;
    hero.classList.remove('is-revealing');
    hero.classList.add('is-reveal-pending');
    void hero.offsetWidth;
    reveal();
  });

  // Header controls are white while they sit on the footage and return to the
  // regular dark fills once the banner has scrolled out from under them.
  const header = document.querySelector('.site-header');
  let chromeTicking = false;
  const syncChrome = () => {
    chromeTicking = false;
    const box = header?.getBoundingClientRect();
    const line = box ? box.top + box.height / 2 : 40;
    // The banner may stay pinned while the next section slides over it, so ask
    // what is actually painted under the header rather than where the banner is.
    const under = document.elementsFromPoint(innerWidth / 2, line)
      .find(el => !el.closest('.site-header, .site-socials, .contact-dialog'));
    document.documentElement.classList.toggle('chrome--on-hero', !!under && hero.contains(under));
  };
  const queueChrome = () => {
    if (chromeTicking) return;
    chromeTicking = true;
    requestAnimationFrame(syncChrome);
  };
  addEventListener('scroll', queueChrome, { passive: true });
  addEventListener('resize', queueChrome, { passive: true });
  syncChrome();

  const clip = hero.querySelector('.hero-video__clip');
  if (!backdrop || !clip) return;
  const portrait = matchMedia('(max-aspect-ratio: 4/5)');
  let visible = false;
  let retried = false;
  let retryTimer;

  // Let the browser stream just the visible variant. Keep the poster until
  // actual playback, including when autoplay is blocked or the network fails.
  const update = () => {
    clearTimeout(retryTimer);
    if (!visible || document.hidden || scrollReduced.matches || navigator.connection?.saveData) {
      clip.pause();
      return;
    }
    const source = portrait.matches ? backdrop.dataset.videoPortrait : backdrop.dataset.videoLandscape;
    if (clip.getAttribute('src') !== source) {
      retried = false;
      clip.classList.remove('is-playing');
      clip.muted = true;
      clip.src = source;
    } else if (clip.error) {
      if (retried) return;
      retried = true;
      clip.load();
    }
    clip.play().catch(error => {
      if (error.name !== 'NotAllowedError') return;
      // Some browsers require a user gesture even for silent inline video.
      document.addEventListener('click', update);
      document.addEventListener('keydown', update);
    });
  };
  clip.addEventListener('playing', () => {
    document.removeEventListener('click', update);
    document.removeEventListener('keydown', update);
    clip.classList.add('is-playing');
  });
  clip.addEventListener('error', () => {
    clip.classList.remove('is-playing');
    if (!retried) retryTimer = setTimeout(update, 800);
  });
  new IntersectionObserver(entries => {
    visible = entries[entries.length - 1].isIntersecting;
    update();
  }).observe(hero);
  document.addEventListener('visibilitychange', () => {
    if (hero.classList.contains('is-reveal-pending')) reveal();
    update();
  });
  portrait.addEventListener('change', update);
  scrollReduced.addEventListener('change', update);
  navigator.connection?.addEventListener('change', update);
})();
