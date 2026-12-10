/* A shared, language-independent magnetic door. No fullscreen or page link. */
(function () {
  'use strict';
  var base = '/components/fridge-magnets/';
  var layoutURL = base + 'fridge-layout.json';
  var artURL = base + 'magnet-letters.svg';
  var endpoint = '/api/fridge.php';
  var cacheKey = 'stasyabis-fridge-v2';
  var ru = document.documentElement.lang === 'ru';
  var copy = ru ? {
    title: 'Какое слово вы можете найти на моём холодильнике?',
    hint: 'Передвигайте буквы — оставьте слово следующему гостю',
    instructions: 'Перетащите букву или выберите её и нажмите на свободное место дверцы. С клавиатуры: стрелки — перемещение, Shift — быстрее, R — поворот, Escape — отмена выбора.',
    label: 'Магнит «{letter}»', saved: 'Сохранено для следующего гостя',
    offline: 'Сохраним слово, когда появится соединение',
    conflict: 'Эту букву уже передвинул другой гость. Попробуйте ещё раз',
    selected: 'Буква «{letter}» выбрана. Нажмите на свободное место дверцы'
  } : {
    title: 'What word can you find on my fridge?',
    hint: 'Move the letters — leave a word for the next visitor',
    instructions: 'Drag a letter, or select it and tap an empty spot on the door. Keyboard: arrow keys to move, Shift for larger steps, R to rotate, Escape to deselect.',
    label: 'Magnet “{letter}”', saved: 'Saved for the next visitor',
    offline: 'Your word will save when the connection returns',
    conflict: 'Another visitor moved this letter. Please try again',
    selected: 'Letter “{letter}” selected. Tap an empty spot on the door'
  };
  function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }
  function rounded(value) { return Math.round(value * 100000) / 100000; }
  function request(url, options) {
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 6000);
    return fetch(url, Object.assign({ cache: 'no-store', signal: controller.signal }, options)).finally(function () { clearTimeout(timer); });
  }
  function markup() {
    return '<article class="feed-card fridge-card" data-language-literal>' +
      '<div class="fridge" id="fridge" data-fridge aria-labelledby="fridge-title" aria-description="' + copy.hint + '">' +
      '<div class="fridge__door"><img class="fridge__illustration" src="' + base + 'yellow-fridge.svg?v=14" width="600" height="800" alt="" loading="lazy" decoding="async" draggable="false">' +
      '<div class="fridge__board" role="group" aria-labelledby="fridge-title" aria-describedby="fridge-instructions"></div></div>' +
      '<p class="fridge__message text-body" data-fridge-notice hidden></p></div>' +
      '<h3 class="feed-card__title text-body" id="fridge-title">' + copy.title + '</h3>' +
      '<p class="fridge__sr text-body" id="fridge-instructions">' + copy.instructions + '</p>' +
      '<p class="fridge__sr text-body" role="status" aria-live="polite" data-fridge-status></p></article>';
  }

  // Free positions throughout; there is no grid or snap. On a smaller door,
  // gently separate overlapping hit areas without changing the saved board.
  function project(magnets, width, height, size) {
    var spanX = Math.max(0, width - size), spanY = Math.max(0, height - size);
    var points = magnets.map(function (item) { return { id: item.id, x: item.x * spanX, y: item.y * spanY,
      originalX: item.x * spanX, originalY: item.y * spanY }; });
    for (var pass = 0; pass < 100; pass++) {
      var moved = false;
      for (var i = 0; i < points.length; i++) for (var j = i + 1; j < points.length; j++) {
        var a = points[i], b = points[j], dx = b.x - a.x, dy = b.y - a.y;
        var overlapX = size - Math.abs(dx), overlapY = size - Math.abs(dy);
        // A horizontal word retains its original reading order even if an
        // earlier separation pass temporarily moves two letters past each other.
        var horizontal = Math.abs(a.originalY - b.originalY) < size * .25;
        var directionX = b.originalX >= a.originalX ? 1 : -1;
        if (horizontal) overlapX = size - dx * directionX;
        if (overlapX <= .1 || overlapY <= .1) continue;
        var axis = horizontal || overlapX < overlapY ? 'x' : 'y';
        var direction = axis === 'x' ? directionX : b.originalY >= a.originalY ? 1 : -1;
        var distance = (axis === 'x' ? overlapX : overlapY) + .2;
        var limit = axis === 'x' ? spanX : spanY;
        var first = clamp(a[axis] - direction * distance / 2, 0, limit);
        var second = clamp(b[axis] + direction * distance / 2, 0, limit);
        var remaining = distance - Math.abs(a[axis] - first) - Math.abs(b[axis] - second);
        if (remaining > 0) {
          first = clamp(first - direction * remaining, 0, limit);
          second = clamp(second + direction * remaining, 0, limit);
        }
        moved = moved || first !== a[axis] || second !== b[axis];
        a[axis] = first; b[axis] = second;
      }
      if (!moved) break;
    }
    return points;
  }

  async function mount(container) {
    var root = container.querySelector('[data-fridge]');
    if (!root || root.dataset.mounted) return;
    root.dataset.mounted = 'true';
    var board = root.querySelector('.fridge__board');
    var notice = root.querySelector('[data-fridge-notice]');
    var status = container.querySelector('[data-fridge-status]');
    var layout;
    try {
      var resources = await Promise.all([request(layoutURL), request(artURL)]);
      if (!resources.every(function (response) { return response.ok; })) throw Error('assets');
      var sources = await Promise.all([resources[0].json(), resources[1].text()]);
      layout = sources[0];
      var sprite = new DOMParser().parseFromString(sources[1], 'image/svg+xml').documentElement;
      if (sprite.localName !== 'svg' || !layout.magnets.every(function (item) { return sprite.querySelector('#magnet-' + item.id); })) throw Error('sprite');
      // WebKit can lose gradient/filter references through an external <use>.
      // Keep the same vector definitions in this document and reuse them here.
      sprite = document.importNode(sprite, true);
      sprite.classList.add('fridge__sprites');
      sprite.setAttribute('width', '0'); sprite.setAttribute('height', '0');
      sprite.setAttribute('aria-hidden', 'true'); sprite.setAttribute('focusable', 'false');
      root.prepend(sprite);
    }
    catch (error) { status.textContent = copy.offline; return; }
    var definitions = new Map(layout.magnets.map(function (item) { return [item.id, item]; }));
    var state = { version: layout.version, revision: 0, magnets: layout.magnets.map(function (item, i) {
      return { id: item.id, x: item.x, y: item.y, rotation: item.rotation, z: i, revision: 0 };
    }) };
    var pending = new Map();
    var buttons = new Map();
    var pieces = new Map();
    var display = new Map();
    var motions = new Map();
    var reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    var hydrated = false, interacted = false;
    var drag = null, selected = null, suppressClick = false;
    var sending = false, visible = false, retryTimer = null, keyboardTimer = null, keyboardDirty = null;
    var retryDelay = 1000;
    function validState(value) {
      return value && value.version === layout.version && Number.isSafeInteger(value.revision) && value.revision >= 0 &&
        Array.isArray(value.magnets) && value.magnets.length === definitions.size &&
        new Set(value.magnets.map(function (item) { return item.id; })).size === definitions.size &&
        value.magnets.every(function (item) {
          return definitions.has(item.id) && Number.isFinite(item.x) && item.x >= 0 && item.x <= 1 &&
            Number.isFinite(item.y) && item.y >= 0 && item.y <= 1 && Number.isFinite(item.rotation) && Math.abs(item.rotation) <= 18 &&
            Number.isSafeInteger(item.revision) && item.revision >= 0 && Number.isSafeInteger(item.z) && item.z >= 0;
        });
    }
    function magnet(id) { return state.magnets.find(function (item) { return item.id === id; }); }
    function persist() {
      try { localStorage.setItem(cacheKey, JSON.stringify({ state: state, pending: Array.from(pending.values()) })); }
      catch (error) { /* The shared API remains usable with browser storage disabled. */ }
    }
    try {
      var cached = JSON.parse(localStorage.getItem(cacheKey));
      if (cached && validState(cached.state)) {
        state = cached.state;
        (cached.pending || []).forEach(function (patch) {
          var item = state.magnets.find(function (candidate) { return candidate.id === patch.id; });
          if (item && Number.isSafeInteger(patch.expectedRevision) && patch.expectedRevision >= 0) {
            pending.set(item.id, { id: item.id, x: item.x, y: item.y, rotation: item.rotation, expectedRevision: patch.expectedRevision });
          }
        });
      }
    } catch (error) { /* Corrupt/disabled local storage must not break dragging. */ }
    function announce(value) {
      status.textContent = value;
      var important = value === copy.offline || value === copy.conflict;
      notice.hidden = !important;
      notice.textContent = important ? value : '';
    }
    function select(id) {
      selected = id;
      buttons.forEach(function (button, key) { button.setAttribute('aria-pressed', String(key === id)); });
    }
    function size() { return pieces.values().next().value.getBoundingClientRect().height; }
    function spans() { return { x: Math.max(1, board.clientWidth - size()), y: Math.max(1, board.clientHeight - size()) }; }
    function stopMotion(id) {
      var motion = motions.get(id);
      if (!motion) return;
      motions.delete(id); motion.cancel();
    }
    function stopMotions() { Array.from(motions.keys()).forEach(stopMotion); }
    function render(animate) {
      if (!buttons.size) return;
      var smooth = !!animate && !reducedMotion.matches;
      var before = new Map();
      if (smooth) {
        // Read every current visual position before changing layout. An
        // interrupted separation continues from here, not its old endpoint.
        var bounds = board.getBoundingClientRect();
        pieces.forEach(function (piece, id) {
          if (!display.has(id)) return;
          var rect = piece.getBoundingClientRect();
          before.set(id, { x: rect.left - bounds.left, y: rect.top - bounds.top });
        });
      }
      var positions = drag ? state.magnets.map(function (item) {
        var saved = display.get(item.id);
        return item.id === drag.id ? { id: item.id, x: item.x * spans().x, y: item.y * spans().y } : saved;
      }) : project(state.magnets, board.clientWidth, board.clientHeight, size());
      positions.forEach(function (point) {
        var previous = display.get(point.id);
        var changed = !previous || Math.abs(previous.x - point.x) > .01 || Math.abs(previous.y - point.y) > .01;
        // An API acknowledgement of the same target must not restart motion.
        // Unchanged neighbours also keep gliding during the next drag.
        if (changed || !smooth && !drag) stopMotion(point.id);
        display.set(point.id, point);
        var item = magnet(point.id), button = buttons.get(point.id), piece = pieces.get(point.id);
        piece.style.left = point.x + 'px'; piece.style.top = point.y + 'px';
        piece.style.zIndex = item.z;
        button.querySelector('svg').style.transform = 'rotate(' + item.rotation + 'deg)';
        button.setAttribute('aria-description', (ru ? 'Положение: ' : 'Position: ') + Math.round(item.x * 100) + '%, ' + Math.round(item.y * 100) + '%');
        var from = before.get(point.id);
        if (smooth && changed && from && piece.animate && Math.hypot(from.x - point.x, from.y - point.y) > .2) {
          var motion = piece.animate([
            { transform: 'translate(' + (from.x - point.x) + 'px, ' + (from.y - point.y) + 'px)' },
            { transform: 'translate(0, 0)' }
          ], { duration: 320, easing: 'cubic-bezier(.22, 1, .36, 1)' });
          motions.set(point.id, motion);
          motion.onfinish = motion.oncancel = function () {
            if (motions.get(point.id) === motion) motions.delete(point.id);
          };
        }
      });
    }
    function apply(server, ownEdit) {
      if (!validState(server) || server.revision < state.revision) return false;
      state.revision = server.revision;
      server.magnets.forEach(function (incoming) {
        var local = magnet(incoming.id);
        if (drag && drag.id === local.id) {
          if (ownEdit === local.id) { local.revision = incoming.revision; drag.original.revision = incoming.revision; }
        }
        else if (pending.has(local.id)) local.revision = incoming.revision;
        else Object.assign(local, incoming);
      });
      persist(); render(hydrated || interacted); hydrated = true; return true;
    }
    function retry() {
      if (retryTimer) return;
      retryTimer = setTimeout(function () { retryTimer = null; flush(); }, retryDelay);
      retryDelay = Math.min(20000, retryDelay * 2);
    }
    async function flush() {
      if (sending || !pending.size) return;
      sending = true;
      var patch = pending.values().next().value;
      try {
        var response = await request(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch), keepalive: true });
        var server = await response.json();
        if (!validState(server) || !response.ok && response.status !== 409) throw Error('save');
        var confirmed = server.magnets.find(function (item) { return item.id === patch.id; });
        var alreadySaved = response.status === 409 && confirmed.x === patch.x && confirmed.y === patch.y && confirmed.rotation === patch.rotation;
        if (response.status === 409 && !alreadySaved) {
          pending.delete(patch.id);
          // A newer drag in this tab stays in progress, but cannot silently
          // overwrite a conflicting edit from a different visitor.
          if (drag && drag.id === patch.id) cancelDrag();
          apply(server); announce(copy.conflict);
        } else {
          if (pending.get(patch.id) === patch) pending.delete(patch.id);
          else {
            var newer = pending.get(patch.id);
            newer.expectedRevision = server.magnets.find(function (item) { return item.id === patch.id; }).revision;
          }
          apply(server, patch.id);
          if (!pending.size) announce(copy.saved);
        }
        retryDelay = 1000;
        sending = false;
        flush();
      } catch (error) {
        sending = false; announce(copy.offline); persist(); retry();
      }
    }
    function enqueue(id) {
      var item = magnet(id), previous = pending.get(id);
      pending.set(id, { id: id, x: item.x, y: item.y, rotation: item.rotation,
        expectedRevision: previous ? previous.expectedRevision : item.revision });
      persist();
    }
    function commit(id) { enqueue(id); flush(); }
    function finishKeyboard() {
      clearTimeout(keyboardTimer); keyboardTimer = null;
      if (keyboardDirty) { var id = keyboardDirty; keyboardDirty = null; commit(id); }
    }
    async function refresh() {
      if (sending || drag || pending.size) { flush(); return; }
      try {
        var response = await request(endpoint);
        if (!response.ok || !apply(await response.json())) throw Error('load');
        if (status.textContent === copy.offline) announce('');
      } catch (error) { announce(copy.offline); }
    }
    function moveTo(id, left, top) {
      var item = magnet(id), span = spans();
      item.x = rounded(clamp(left / span.x, 0, 1));
      item.y = rounded(clamp(top / span.y, 0, 1));
    }
    function cancelDrag(animate) {
      if (!drag) return;
      var previous = drag; drag = null;
      document.documentElement.removeAttribute('data-fridge-dragging');
      Object.assign(magnet(previous.id), previous.original);
      var button = buttons.get(previous.id);
      if (button.hasPointerCapture(previous.pointerId)) button.releasePointerCapture(previous.pointerId);
      render(animate !== false);
    }
    layout.magnets.forEach(function (definition) {
      var piece = document.createElement('span');
      piece.className = 'fridge__piece';
      piece.dataset.magnetPiece = definition.id;
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'fridge__magnet btn btn--fill-magnet btn--icon-only';
      button.dataset.magnet = definition.id;
      button.setAttribute('aria-label', copy.label.replace('{letter}', definition.letter));
      button.setAttribute('aria-describedby', 'fridge-instructions');
      button.setAttribute('aria-pressed', 'false');
      button.innerHTML = '<svg viewBox="0 0 72 88" aria-hidden="true" focusable="false"><use href="#magnet-' + definition.id + '"></use></svg>';
      buttons.set(definition.id, button); pieces.set(definition.id, piece);
      piece.appendChild(button); board.appendChild(piece);
      button.addEventListener('pointerdown', function (event) {
        if (!event.isPrimary || event.button !== 0 || drag) return;
        interacted = true;
        var bounds = board.getBoundingClientRect(), rect = piece.getBoundingClientRect();
        var start = { id: definition.id, x: rect.left - bounds.left, y: rect.top - bounds.top };
        stopMotion(definition.id);
        piece.style.left = start.x + 'px'; piece.style.top = start.y + 'px';
        display.set(definition.id, start);
        button.focus({ preventScroll: true }); select(definition.id);
        var item = magnet(definition.id);
        drag = { id: item.id, pointerId: event.pointerId, original: Object.assign({}, item),
          startX: event.clientX, startY: event.clientY, left: start.x, top: start.y, moved: false };
        document.documentElement.setAttribute('data-fridge-dragging', '');
        item.z = Math.max.apply(null, state.magnets.map(function (candidate) { return candidate.z; })) + 1;
        button.setPointerCapture(event.pointerId);
      });
      button.addEventListener('pointermove', function (event) {
        if (!drag || drag.pointerId !== event.pointerId || drag.id !== definition.id) return;
        var dx = event.clientX - drag.startX, dy = event.clientY - drag.startY;
        if (Math.hypot(dx, dy) > 3) drag.moved = true;
        if (drag.moved) { moveTo(drag.id, drag.left + dx, drag.top + dy); render(); }
      });
      button.addEventListener('pointerup', function (event) {
        if (!drag || drag.pointerId !== event.pointerId || drag.id !== definition.id) return;
        var finished = drag; drag = null;
        document.documentElement.removeAttribute('data-fridge-dragging');
        if (button.hasPointerCapture(event.pointerId)) button.releasePointerCapture(event.pointerId);
        if (finished.moved) {
          suppressClick = true;
          setTimeout(function () { suppressClick = false; }, 0);
          select(null); render(true); commit(finished.id);
        } else { Object.assign(magnet(finished.id), finished.original); render(true); }
      });
      button.addEventListener('pointercancel', cancelDrag);
      button.addEventListener('lostpointercapture', function () { if (drag && drag.id === definition.id) cancelDrag(); });
      button.addEventListener('click', function (event) {
        event.stopPropagation();
        if (suppressClick) return;
        select(definition.id);
        announce(copy.selected.replace('{letter}', definition.letter));
      });
      button.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') { cancelDrag(); select(null); return; }
        var delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
        if (!delta && event.key.toLowerCase() !== 'r') return;
        event.preventDefault();
        interacted = true;
        var item = magnet(definition.id), point = display.get(item.id);
        if (delta) {
          var step = event.shiftKey ? 16 : 4;
          moveTo(item.id, point.x + delta[0] * step, point.y + delta[1] * step);
        } else item.rotation = clamp(item.rotation + (event.shiftKey ? -3 : 3), -18, 18);
        render(true);
        clearTimeout(keyboardTimer);
        keyboardDirty = item.id;
        keyboardTimer = setTimeout(finishKeyboard, 180);
      });
      button.addEventListener('blur', finishKeyboard);
    });
    var tapStart = null;
    board.addEventListener('pointerdown', function (event) {
      if (event.target === board || event.target.classList.contains('fridge__piece')) tapStart = { x: event.clientX, y: event.clientY };
    });
    board.addEventListener('pointerup', function (event) {
      if (!selected || !tapStart || event.target !== board && !event.target.classList.contains('fridge__piece') || Math.hypot(event.clientX - tapStart.x, event.clientY - tapStart.y) > 8) return;
      var rect = board.getBoundingClientRect(), id = selected;
      moveTo(id, event.clientX - rect.left - size() / 2, event.clientY - rect.top - size() / 2);
      interacted = true;
      select(null); render(true); commit(id); tapStart = null;
    });
    new ResizeObserver(function () { cancelDrag(false); render(false); }).observe(board);
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible && !document.hidden) refresh();
    }).observe(root);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { cancelDrag(false); stopMotions(); }
      else if (visible) refresh();
    });
    function updateMotionPreference() { if (reducedMotion.matches) stopMotions(); }
    if (reducedMotion.addEventListener) reducedMotion.addEventListener('change', updateMotionPreference);
    else reducedMotion.addListener(updateMotionPreference);
    window.addEventListener('online', function () { flush(); refresh(); });
    window.addEventListener('blur', function () { cancelDrag(false); });
    window.addEventListener('pagehide', function () {
      cancelDrag(false); stopMotions(); clearTimeout(keyboardTimer); keyboardTimer = null;
      // Fetch keepalive lets an immediately following RU/EN navigation finish
      // the last released move; unfinished requests remain in the local queue.
      if (keyboardDirty) { enqueue(keyboardDirty); keyboardDirty = null; }
      persist();
      if (!sending && pending.size) fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pending.values().next().value), keepalive: true }).catch(function () {});
    });
    setInterval(function () { if (visible && !document.hidden) refresh(); }, 5000);
    render(); root.dataset.ready = 'true';
    await refresh();
  }
  window.fridgeMagnets = { markup: markup, mount: mount };
})();
