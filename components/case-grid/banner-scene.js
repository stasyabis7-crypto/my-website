// Each banner keeps its preview until all layers of its SVG are loaded.
document.querySelectorAll('.cg-banner-row__scene').forEach(function (scene) {
  if (!('IntersectionObserver' in window)) return;
  const template = scene.querySelector('template');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false;

  function loadScene() {
    const svg = template.content.querySelector('svg');
    const pending = new Set(svg.querySelectorAll('image[data-src]'));
    template.replaceWith(svg);
    pending.forEach(function (image) {
      image.addEventListener('load', function () {
        // SVG <use> copies can also fire this handler. Count each source once.
        pending.delete(image);
        if (pending.size === 0) scene.classList.add('is-ready');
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
