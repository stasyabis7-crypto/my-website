// The template keeps the full dropdown and its icons out of the initial load.
document.querySelectorAll('.segment-selector').forEach(function (scene) {
  if (!('IntersectionObserver' in window)) return;
  const template = scene.querySelector('template');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false;

  function loadScene() {
    const svg = template.content.querySelector('svg');
    const images = svg.querySelectorAll('image[data-src]');
    let pending = images.length;
    template.replaceWith(svg);
    images.forEach(function (image) {
      image.addEventListener('load', function () {
        if (--pending === 0) scene.classList.add('is-ready');
      }, { once: true });
      // Firefox can preload SVG hrefs even inside an inert template.
      image.setAttribute('href', image.dataset.src);
    });
  }

  function syncPlayback() {
    const onscreen = visible && !document.hidden;
    if (onscreen && template.isConnected) loadScene();
    scene.classList.toggle('is-playing', onscreen && !reduced.matches);
  }

  const observer = new IntersectionObserver(function (entries) {
    visible = entries[entries.length - 1].intersectionRatio >= .25;
    syncPlayback();
  }, { threshold: .25 });
  observer.observe(scene);
  reduced.addEventListener('change', syncPlayback);
  document.addEventListener('visibilitychange', syncPlayback);
});
