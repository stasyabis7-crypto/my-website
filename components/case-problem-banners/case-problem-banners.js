(function () {
  'use strict';
  var banners = Array.from(document.querySelectorAll('[data-problem-banner]'));
  var reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (!banners.length || reduced.matches || !('IntersectionObserver' in window)) return;

  function piece(node, motion, delay) {
    node.setAttribute('data-banner-motion', motion);
    node.style.setProperty('--piece-delay', delay + 'ms');
  }
  function group(svg, nodes, motion, delay) {
    var layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    nodes[0].before(layer);
    nodes.forEach(function (node) { layer.appendChild(node); });
    piece(layer, motion, delay);
  }
  function prepare(banner) {
    var svg = banner.querySelector('svg');
    var delay = Number(banner.dataset.delay);
    banner.style.setProperty('--banner-delay', (Number.isFinite(delay) ? Math.max(0, delay) : 0) + 'ms');
    if (banner.dataset.problemBanner === 'segments') {
      var blue = [];
      svg.querySelectorAll('circle').forEach(function (dot) {
        if (Number(dot.getAttribute('r')) > 2.5) blue.push(dot);
        else {
          // A diagonal wave follows the SVG coordinates, not its export order.
          var diagonal = (Number(dot.getAttribute('cx')) + Number(dot.getAttribute('cy')) - 77) / 434;
          piece(dot, 'dot', Math.round(diagonal * 140));
        }
      });
      blue.sort(function (a, b) { return Number(a.getAttribute('cy')) - Number(b.getAttribute('cy')) || Number(a.getAttribute('cx')) - Number(b.getAttribute('cx')); });
      blue.forEach(function (dot, index) { piece(dot, 'pop', 200 + index * 30); });
    } else if (banner.dataset.problemBanner === 'action') {
      svg.querySelectorAll('rect').forEach(function (pixel) {
        piece(pixel, 'pixel', Math.round(Math.random() * 150));
      });
      // Closed contours share a solid pink underlay: no tile boundaries can
      // expose the background at fractional zoom or during the layer offset.
      piece(svg.querySelector('[data-arrow-layer="shadow"]'), 'arrow', 60);
      piece(svg.querySelector('[data-arrow-layer="body"]'), 'arrow', 0);
    } else if (banner.dataset.problemBanner === 'stages') {
      var stars = [[], [], []];
      svg.querySelectorAll('path').forEach(function (path) {
        var box = path.getBBox();
        if (box.y < 150) piece(path, 'dot', Math.round((box.y - 49.1467) / 42.3208) * 60);
        else if (path.getAttribute('fill') === '#1939FE') piece(path, 'bar', 300);
        else {
          var center = box.x + box.width / 2;
          stars[center < 145 ? 0 : center < 255 ? 1 : 2].push(path);
        }
      });
      stars.forEach(function (paths, index) { group(svg, paths, 'star', 150 + index * 60); });
    }
    banner.classList.add('is-motion-ready');
  }

  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting || entry.intersectionRatio < .3) return;
      entry.target.classList.add('is-animated');
      observer.unobserve(entry.target);
    });
  }, { threshold: .3 });
  banners.forEach(function (banner) { prepare(banner); observer.observe(banner); });

  function showAll() {
    observer.disconnect();
    banners.forEach(function (banner) { banner.classList.remove('is-motion-ready', 'is-animated'); });
  }
  reduced.addEventListener('change', function () { if (reduced.matches) showAll(); });
  window.addEventListener('beforeprint', showAll);
})();
