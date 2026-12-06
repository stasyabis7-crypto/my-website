(function () {
  'use strict';
  var banners = Array.from(document.querySelectorAll('[data-problem-banner]'));
  var reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (!banners.length || reduced.matches || !('IntersectionObserver' in window)) return;
  var states = new Map();
  var svgNS = 'http://www.w3.org/2000/svg';

  function piece(node, motion, delay) {
    node.setAttribute('data-banner-motion', motion);
    node.style.setProperty('--piece-delay', delay + 'ms');
  }
  function group(svg, nodes, motion, delay) {
    var layer = document.createElementNS(svgNS, 'g');
    nodes[0].before(layer);
    nodes.forEach(function (node) { layer.appendChild(node); });
    piece(layer, motion, delay);
    return layer;
  }
  function shuffle(items) {
    for (var i = items.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var value = items[i]; items[i] = items[j]; items[j] = value;
    }
    return items;
  }
  function repeat(state, node, frames, duration, delay) {
    var animation = node.animate(frames, {
      duration: duration, delay: delay, iterations: Infinity, fill: 'forwards'
    });
    // The recorder and lifecycle checks can distinguish ambient motion from
    // the finite, one-time entrance without depending on animation names.
    animation.id = 'banner-idle-' + state.banner.dataset.problemBanner;
    state.loops.push(animation);
  }
  function clusterLoop(state) {
    var step = 2400, hold = 450, fade = 900, stagger = 30, period = step * 6;
    var initial = { x: 4, y: 3 };
    var route = [initial];
    for (var move = 1; move < 6; move++) {
      var previous = route[move - 1], candidates = [];
      for (var y = 0; y <= 5; y++) for (var x = 0; x <= 5; x++) {
        var far = Math.abs(x - previous.x) >= 3 || Math.abs(y - previous.y) >= 3;
        var closes = move !== 5 || Math.abs(x - initial.x) >= 3 || Math.abs(y - initial.y) >= 3;
        if (far && closes) candidates.push({ x: x, y: y });
      }
      route.push(candidates[Math.floor(Math.random() * candidates.length)]);
    }
    route.push(initial);
    var primary = document.createElementNS(svgNS, 'g');
    primary.setAttribute('data-banner-idle', 'cluster-primary');
    // Exported SVG circles are interleaved. Paint both moving blue banks after
    // every gray background dot, including the bottom row reached by the loop.
    state.svg.appendChild(primary);
    state.blue.forEach(function (dot) { primary.appendChild(dot); });
    var secondary = document.createElementNS(svgNS, 'g');
    secondary.setAttribute('data-banner-idle', 'cluster-secondary');
    secondary.setAttribute('data-banner-repeat', '');
    var copies = state.blue.map(function (dot) {
      var copy = dot.cloneNode(false);
      copy.removeAttribute('data-banner-motion');
      copy.removeAttribute('style');
      copy.setAttribute('data-banner-repeat', '');
      secondary.appendChild(copy);
      return copy;
    });
    primary.after(secondary);
    [primary, secondary].forEach(function (bank, bankIndex) {
      function position(anchor) {
        return 'translate(' + ((anchor.x - initial.x) * 31) + 'px, ' + ((anchor.y - initial.y) * 31) + 'px)';
      }
      var positions = [{ offset: 0, transform: position(route[bankIndex]), easing: 'steps(1, end)' }];
      for (var k = bankIndex; k < 6; k += 2) {
        positions.push({
          offset: (k * step + hold + fade + 8 * stagger) / period,
          transform: position(route[(k + 2) % 6]), easing: 'steps(1, end)'
        });
      }
      positions.push({ offset: 1, transform: position(route[bankIndex]) });
      repeat(state, bank, positions, period, state.delay + 1190);
      (bankIndex === 0 ? state.blue : copies).forEach(function (dot, index) {
        var opacity = bankIndex === 0 ? 1 : 0;
        var frames = [{ offset: 0, opacity: opacity }];
        for (var k = 0; k < 6; k++) {
          var start = k * step + hold + index * stagger;
          frames.push({ offset: start / period, opacity: opacity, easing: 'ease-in-out' });
          opacity = 1 - opacity;
          frames.push({ offset: (start + fade) / period, opacity: opacity });
        }
        frames.push({ offset: 1, opacity: opacity });
        repeat(state, dot, frames, period, state.delay + 1190);
      });
    });
  }
  function startLoops(state) {
    if (typeof state.svg.animate !== 'function') return;
    if (state.banner.dataset.problemBanner === 'segments') clusterLoop(state);
    else if (state.banner.dataset.problemBanner === 'action') {
      shuffle(Array.from(state.svg.querySelectorAll('rect'))).slice(0, 6).forEach(function (pixel) {
        pixel.setAttribute('data-banner-idle', 'pixel');
        repeat(state, pixel, [
          { offset: 0, opacity: 1 }, { offset: .18, opacity: 1, easing: 'ease-in-out' },
          { offset: .46, opacity: 0 }, { offset: .62, opacity: 0, easing: 'ease-in-out' },
          { offset: .92, opacity: 1 }, { offset: 1, opacity: 1 }
        ], 1600 + Math.round(Math.random() * 2000), state.delay + 900 + Math.round(Math.random() * 500));
      });
    } else {
      shuffle(state.stars.slice()).forEach(function (star, index) {
        star.setAttribute('data-banner-idle', 'star');
        var angle = (index % 2 ? -1 : 1) * 360;
        repeat(state, star, [
          { offset: 0, transform: 'rotate(0deg)' },
          { offset: .12, transform: 'rotate(0deg)', easing: 'cubic-bezier(.4, 0, .2, 1)' },
          { offset: .88, transform: 'rotate(' + angle + 'deg)' },
          { offset: 1, transform: 'rotate(' + angle + 'deg)' }
        ], 3400 + Math.round(Math.random() * 3200), state.delay + 1000 + index * 220 + Math.round(Math.random() * 220));
      });
    }
  }
  function playback(state) {
    var paused = !state.visible || document.hidden;
    state.banner.classList.toggle('is-motion-paused', paused);
    state.loops.forEach(function (animation) {
      if (paused && animation.playState !== 'paused') animation.pause();
      else if (!paused && animation.playState !== 'running') animation.play();
    });
  }
  function prepare(banner) {
    var svg = banner.querySelector('svg');
    var delay = Number(banner.dataset.delay);
    var state = { banner: banner, svg: svg, delay: Number.isFinite(delay) ? Math.max(0, delay) : 0,
      loops: [], blue: [], stars: [], started: false, visible: false };
    states.set(banner, state);
    banner.style.setProperty('--banner-delay', state.delay + 'ms');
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
      state.blue = blue;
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
      state.stars = stars.map(function (paths, index) { return group(svg, paths, 'star', 150 + index * 60); });
    }
    banner.classList.add('is-motion-ready');
  }

  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      var state = states.get(entry.target);
      state.visible = entry.isIntersecting;
      if (!state.started && entry.isIntersecting && entry.intersectionRatio >= .3) {
        state.started = true;
        entry.target.classList.add('is-animated');
        startLoops(state);
      }
      playback(state);
    });
  }, { threshold: [0, .3] });
  banners.forEach(function (banner) { prepare(banner); observer.observe(banner); });

  function showAll() {
    observer.disconnect();
    states.forEach(function (state) {
      state.loops.forEach(function (animation) { animation.cancel(); });
      state.loops = [];
      state.svg.querySelectorAll('[data-banner-repeat]').forEach(function (node) { node.remove(); });
      state.banner.classList.remove('is-motion-ready', 'is-animated', 'is-motion-paused');
    });
  }
  document.addEventListener('visibilitychange', function () { states.forEach(playback); });
  reduced.addEventListener('change', function () { if (reduced.matches) showAll(); });
  window.addEventListener('beforeprint', showAll);
})();
