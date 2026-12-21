/* ==========================================================================
   Основной сайт — тема «Промышленный сигнал» (выбранный концепт C)
   Собственные механики поверх core.js:
     1. Сигнальная колонна: медленное переключение огней + статус на шильдике.
     2. Модули компетенций: «загорание» при попадании в кадр (IntersectionObserver).
     3. Параллакс обложек кейсов (rAF, только для видимых карточек).
     4. Мобильное меню: aria-label и подпись переключателя.
     5. Сквозная сигнальная шина: провода соединяют разделы 01–07, импульсы
        бегут по ним вслед за прокруткой страницы (вверх — обратно).
     6. «Технологический процесс»: анимации линии переработки включаются
        только в кадре; телеметрия HMI-контура обновляется по таймеру
        (без rAF-циклов) и замирает вне экрана и при reduced motion.
   Всё уважает prefers-reduced-motion; бесконечных rAF-циклов нет.
   ========================================================================== */
(function () {
  'use strict';

  var motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  function onMotionChange(handler) {
    if (motionQuery.addEventListener) motionQuery.addEventListener('change', handler);
    else if (motionQuery.addListener) motionQuery.addListener(handler);
  }

  /* ---------------------------------------------------------------------- */
  /* 1. Сигнальная колонна                                                   */
  /* ---------------------------------------------------------------------- */
  function initTower() {
    var tower = document.querySelector('[data-tower]');
    var status = document.querySelector('[data-signal-status]');
    var tag = document.querySelector('[data-signal-tag]');
    var hero = document.getElementById('hero');
    if (!tower || !status) return;

    var lamps = {};
    Array.prototype.forEach.call(tower.querySelectorAll('[data-lamp]'), function (el) {
      lamps[el.getAttribute('data-lamp')] = el;
    });
    if (!lamps.red || !lamps.amber || !lamps.green) return;

    /* Медленный цикл: норма → внимание → проверка лампы. Без резких вспышек. */
    var steps = [
      { key: 'green', label: 'Норма', hold: 4200 },
      { key: 'amber', label: 'Внимание', hold: 1700 },
      { key: 'red', label: 'Проверка', hold: 1100 }
    ];
    var index = 0;
    var timer = null;
    var inView = true;

    function paint(step) {
      Object.keys(lamps).forEach(function (key) {
        lamps[key].classList.toggle('is-on', key === step.key);
      });
      status.textContent = step.label;
      if (tag) tag.setAttribute('data-state', step.key);
    }

    function stop() {
      if (timer) {
        window.clearTimeout(timer);
        timer = null;
      }
    }

    function arm() {
      stop();
      if (motionQuery.matches || !inView || document.hidden) return;
      timer = window.setTimeout(function () {
        index = (index + 1) % steps.length;
        paint(steps[index]);
        arm();
      }, steps[index].hold);
    }

    function reset() {
      stop();
      index = 0;
      paint(steps[0]);
    }

    reset();

    if ('IntersectionObserver' in window && hero) {
      var heroObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          inView = entry.isIntersecting;
          if (inView) arm();
          else reset();
        });
      }, { threshold: 0.15 });
      heroObserver.observe(hero);
    } else {
      arm();
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop();
      else arm();
    });

    onMotionChange(function () {
      if (motionQuery.matches) reset();
      else arm();
    });
  }

  /* ---------------------------------------------------------------------- */
  /* 2. Загорание модулей компетенций                                        */
  /* ---------------------------------------------------------------------- */
  function initModules() {
    var modules = Array.prototype.slice.call(document.querySelectorAll('[data-module]'));
    if (!modules.length) return;

    function lightAll() {
      modules.forEach(function (module) { module.classList.add('is-live'); });
    }

    /* Микроанимации иконок идут только пока карточка в кадре и вкладка активна:
       is-live зажигается один раз, is-on-screen — обратимо. */
    if (typeof window.IntersectionObserver !== 'function') {
      lightAll();
      return;
    }

    var onScreen = modules.map(function () { return false; });
    function syncScreen() {
      modules.forEach(function (module, index) {
        module.classList.toggle('is-on-screen', !document.hidden && onScreen[index]);
      });
    }

    var revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-live');
        revealObserver.unobserve(entry.target);
      });
    }, { threshold: 0.28, rootMargin: '0px 0px -7% 0px' });

    var screenObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var index = modules.indexOf(entry.target);
        if (index < 0) return;
        onScreen[index] = entry.isIntersecting;
      });
      syncScreen();
    }, { threshold: 0.12 });

    modules.forEach(function (module) {
      revealObserver.observe(module);
      screenObserver.observe(module);
    });
    document.addEventListener('visibilitychange', syncScreen);

    onMotionChange(function () {
      if (motionQuery.matches) {
        revealObserver.disconnect();
        lightAll();
        syncScreen();
      }
    });
  }

  /* ---------------------------------------------------------------------- */
  /* 3. Параллакс обложек кейсов                                             */
  /* ---------------------------------------------------------------------- */
  function initParallax() {
    var layers = Array.prototype.slice.call(document.querySelectorAll('[data-parallax]'));
    if (!layers.length) return;

    var MAX_SHIFT = 13; /* px; слой больше окна на 8% сверху и снизу */
    var ticking = false;

    function apply() {
      ticking = false;
      if (motionQuery.matches) return;
      var vh = window.innerHeight || document.documentElement.clientHeight;
      layers.forEach(function (layer) {
        var rect = layer.getBoundingClientRect();
        if (rect.bottom < -80 || rect.top > vh + 80) return;
        var center = rect.top + rect.height / 2;
        var progress = (center - vh / 2) / ((vh + rect.height) / 2);
        progress = Math.max(-1, Math.min(1, progress));
        layer.style.setProperty('--parallax', (-progress * MAX_SHIFT).toFixed(2) + 'px');
      });
    }

    function request() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(apply);
    }

    function clear() {
      layers.forEach(function (layer) { layer.style.setProperty('--parallax', '0px'); });
    }

    window.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', request, { passive: true });
    request();

    onMotionChange(function () {
      if (motionQuery.matches) clear();
      else request();
    });
  }

  /* ---------------------------------------------------------------------- */
  /* 4. Мобильное меню: доступная подпись переключателя                      */
  /* ---------------------------------------------------------------------- */
  function initMenuLabel() {
    var toggle = document.querySelector('[data-menu-toggle]');
    if (!toggle) return;
    var label = toggle.querySelector('.menu-toggle__label');

    function sync() {
      var open = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
      if (label) label.textContent = open ? 'Закрыть' : 'Меню';
    }

    if ('MutationObserver' in window) {
      new MutationObserver(sync).observe(toggle, { attributes: true, attributeFilter: ['aria-expanded'] });
    }
    sync();
  }

  /* ---------------------------------------------------------------------- */
  /* 5. Сквозная сигнальная шина                                            */
  /* ---------------------------------------------------------------------- */
  function initWirebus() {
    var bus = document.querySelector('[data-wirebus]');
    if (!bus) return;

    var SVG_NS = 'http://www.w3.org/2000/svg';
    /* Максимальная скорость импульсов относительно прокрутки: 1.8×.
       Скорость не задаётся позицией скролла напрямую: импульсы разгоняются
       к ней с инерцией, а после остановки прокрутки катятся дальше и плавно
       затухают. */
    var MOTION_SPEED = 1.8;
    var PULSE_MAX_SPEED = 2400;     /* px/с — верхняя скорость импульсов */
    var PULSE_SCROLL_TAU = 0.15;    /* с — сглаживание скорости прокрутки (держит импульс и после одного щелчка колеса) */
    var PULSE_INERTIA_TAU = 0.30;   /* с — разгон и выбег импульсов */
    var PULSE_STOP_SPEED = 3;       /* px/с — ниже считаем импульс остановившимся */
    var PULSE_BRIGHT_REF = 800;     /* px/с — скорость полного разгорания (один щелчок колеса уже заметно разгорает) */
    var PULSE_MIN_OPACITY = 0.18;   /* тусклое «тление» в покое */
    /* Импульсы идут навстречу друг другу: по оранжевой и янтарной жилам —
       по ходу прокрутки вниз, по костяной — против хода. При скролле вверх
       картина зеркалится. */
    var PULSE_DEFS = [
      { color: 'orange', wire: 0, dir: 1, phase: 0.06, size: 1.0 },
      { color: 'green', wire: 0, dir: -1, phase: 0.14, size: 0.96 },
      { color: 'bone', wire: 2, dir: -1, phase: 0.22, size: 0.9 },
      { color: 'amber', wire: 1, dir: 1, phase: 0.36, size: 0.94 },
      { color: 'green', wire: 2, dir: 1, phase: 0.46, size: 0.96 },
      { color: 'orange', wire: 0, dir: 1, phase: 0.56, size: 0.82 },
      { color: 'bone', wire: 2, dir: -1, phase: 0.72, size: 1.04 }
    ];
    function readToken(name, fallback) {
      var value = window.getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return value || fallback;
    }
    /* Приглушённые цвета жил: медь, охра, тёплый камень. Это отдельные
       токены шины (--wire-*), чтобы не менять яркую палитру Signal у
       заголовков, кнопок и номерных знаков. */
    var WIRE_COLORS = [
      readToken('--wire-copper', '#c97a5c'),
      readToken('--wire-ochre', '#c6a14b'),
      readToken('--wire-stone', '#b8ad97')
    ];
    /* Приглушённый зелёный для зелёных сигналов в покое и на малой скорости. */
    var WIRE_SAGE = readToken('--wire-sage', '#98ab7b');
    /* Основная палитра Signal: к ней разгораются импульсы на максимальной
       скорости. В покое импульсы берут приглушённые цвета жил, на пике —
       brand-цвета --orange / --amber / --bone / --green. */
    var WIRE_HOT_COLORS = [
      readToken('--orange', '#ff5a1f'),
      readToken('--amber', '#ffb02e'),
      readToken('--bone', '#efe9dd'),
      readToken('--green', '#b9e05a')
    ];
    var PULSE_HOT_INDEX = { orange: 0, amber: 1, bone: 2, green: 3 };
    function hexToRgb(hex) {
      var h = String(hex || '').trim().replace('#', '');
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      var n = parseInt(h, 16);
      if (!isFinite(n) || h.length !== 6) return [128, 128, 128];
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    function mixColor(from, to, t) {
      var a = hexToRgb(from), b = hexToRgb(to);
      return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * t) + ', ' + Math.round(a[1] + (b[1] - a[1]) * t) + ', ' + Math.round(a[2] + (b[2] - a[2]) * t) + ')';
    }
    /* Шина идёт справа от центрального блока контента. Отступ считается от
       правого края мачтхеда (контентной колонки) до оси жгута: 96 px, а на
       узких окнах жгут прижимается к правому краю, сохраняя поля 12 px
       (там размещаются ПЛК-модули). */
    var WIRE_MIN_CONTENT_RIGHT = 56;
    var WIRE_RAIL_GAP = 96;
    var WIRE_MIN_RAIL_RIGHT = 12;
    var state = { built: false, reduced: motionQuery.matches, nodes: [], pulses: [], geom: null };
    var rebuildTimer = null;
    var settleTimer = null;
    /* Кинематика импульсов. momentum — общая экранная скорость (px/с) для
       импульсов с dir=+1; импульсы с dir=-1 бегут в противоположную сторону.
       travel — пройденный вдоль цикла путь; скорости и яркость считаются в
       requestAnimationFrame и не привязаны к положению прокрутки. */
    var motion = { running: false, raf: 0, lastTime: nowMs(), lastY: window.scrollY || 0, scrollVel: 0, momentum: 0, travel: 0, lastSign: 1 };

    function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
    function r2(value) { return Math.round(value * 100) / 100; }
    function mod(value, base) { return ((value % base) + base) % base; }
    function smooth(edge0, edge1, value) {
      var t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
      return t * t * (3 - 2 * t);
    }
    function makeSvg(name, attrs) {
      var el = document.createElementNS(SVG_NS, name);
      if (attrs) Object.keys(attrs).forEach(function (key) { el.setAttribute(key, attrs[key]); });
      return el;
    }
    /* Позиция без учёта reveal-трансформаций: offsetTop/offsetLeft дают
       итоговое место элемента, куда он приезжает после появления. */
    function offsetIn(el, root) {
      var x = 0, y = 0, node = el;
      while (node && node !== root) {
        x += node.offsetLeft || 0;
        y += node.offsetTop || 0;
        node = node.offsetParent;
      }
      return { x: x, y: y };
    }

    function clearLive() {
      state.nodes.forEach(function (node) {
        node.live = false;
        node.until = 0;
        if (node.el) node.el.classList.remove('is-live');
        if (node.badge) node.badge.classList.remove('is-energized');
      });
    }

    function nowMs() {
      return (window.performance && window.performance.now) ? window.performance.now() : Date.now();
    }
    function setNodeLit(node, lit) {
      if (lit === node.live) return;
      node.live = lit;
      node.el.classList.toggle('is-live', lit);
      node.badge.classList.toggle('is-energized', lit);
    }
    /* После остановки прокрутки свечение плавно гаснет: один короткий таймер,
       который живёт только пока есть зажжённые узлы. */
    function settle() {
      settleTimer = null;
      var now = nowMs();
      var remaining = 0;
      state.nodes.forEach(function (node) {
        var lit = node.until > now;
        setNodeLit(node, lit);
        if (lit) remaining = Math.max(remaining, node.until - now);
      });
      if (remaining > 0) settleTimer = window.setTimeout(settle, Math.min(80, remaining + 10));
    }
    function scheduleSettle() {
      if (settleTimer) return;
      settleTimer = window.setTimeout(settle, 400);
    }
    function stopSettle() {
      if (settleTimer) {
        window.clearTimeout(settleTimer);
        settleTimer = null;
      }
    }

    function resetMotion() {
      if (motion.raf) window.cancelAnimationFrame(motion.raf);
      motion.raf = 0;
      motion.running = false;
      motion.lastTime = nowMs();
      motion.lastY = window.scrollY || window.pageYOffset || 0;
      motion.scrollVel = 0;
      motion.momentum = 0;
      motion.travel = 0;
      motion.lastSign = 1;
    }

    function build() {
      resetMotion();
      bus.setAttribute('data-active', 'false');
      if (state.pulses.length) state.pulses.forEach(function (p) { p.el.style.opacity = '0'; });
      stopSettle();
      clearLive();
      Array.prototype.forEach.call(document.querySelectorAll('.masthead__index.is-energized'), function (b) {
        b.classList.remove('is-energized');
      });
      while (bus.firstChild) bus.removeChild(bus.firstChild);
      state.nodes = [];
      state.pulses = [];
      state.built = false;

      var badges = Array.prototype.slice.call(document.querySelectorAll('.masthead__rail .masthead__index'));
      if (!badges.length) return;

      var W = document.documentElement.clientWidth;
      var docH = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
      /* Жилы разнесены на 6 px, изоляция уже шага: между проводами остаётся
         просвет фона, поэтому на светлых разделах шина читается тремя
         отдельными цветными жилами, а не одной серой полосой. */
      var offsets = [-6, 0, 6];
      var casingW = 3.8;
      var coreW = 2.2;
      var PLC_HALF_HEIGHT = 18.5;   /* половина высоты корпуса 36 px + 0.5 px обводки */
      var capW = 20;
      var capH = 15;
      var nodes = [];

      badges.forEach(function (badge, index) {
        var rail = badge.closest('.masthead__rail') || badge.parentNode;
        var section = badge.closest('section');
        var o = offsetIn(badge, document.body);
        /* Правый край мачтхеда берём по фактическому rect (без rounding
           offsetLeft/offsetWidth), чтобы порог показа шины был точным. */
        var railRect = rail.getBoundingClientRect();
        /* Нижняя разделительная линия мачтхеда — это border-bottom рельса.
           По ней выравниваем низ корпуса ПЛК: модуль чуть приподнят
           относительно линии, его нижняя грань лежит на второй линии. */
        var railOff = offsetIn(rail, document.body);
        var railBorderBottom = parseFloat(window.getComputedStyle(rail).borderBottomWidth) || 0;
        var railLineY = railOff.y + rail.offsetHeight - railBorderBottom / 2;
        nodes.push({
          badge: badge,
          rail: rail,
          sectionId: section ? section.id : '',
          index: index + 1,
          x: o.x,
          railRight: railRect.right + (window.scrollX || window.pageXOffset || 0),
          y: railLineY - PLC_HALF_HEIGHT,
          top: o.y,
          bottom: o.y + badge.offsetHeight,
          el: null,
          live: false,
          until: 0
        });
      });

      var contentRight = Math.max.apply(null, nodes.map(function (n) { return n.railRight; }));
      var rightSpace = W - contentRight;
      /* Если справа от контента мало места, провода не показываем вовсе:
         на узких окнах они неизбежно прижались бы к блокам. */
      if (rightSpace < WIRE_MIN_CONTENT_RIGHT) {
        bus.hidden = true;
        bus.setAttribute('data-visible', 'false');
        bus.setAttribute('data-ready', 'true');
        bus.setAttribute('data-reduced', motionQuery.matches ? 'true' : 'false');
        return;
      }
      bus.hidden = false;
      bus.setAttribute('data-visible', 'true');
      var railX = Math.min(W - WIRE_MIN_RAIL_RIGHT, contentRight + WIRE_RAIL_GAP);
      var startY = nodes[0].y - 52;
      var last = nodes[nodes.length - 1];
      var endSection = last.rail.closest('section');
      var sectionBottom = endSection ? offsetIn(endSection, document.body).y + endSection.offsetHeight : last.bottom;
      var endY = Math.min(docH - 16, sectionBottom - 24);
      if (endY < last.bottom + 40) endY = last.bottom + 40;
      var vh = window.innerHeight || 800;
      var margin = Math.round(clamp(vh * 0.08, 56, 84));
      var cycle = vh + margin * 2;
      var liveRadius = 26;

      state.geom = { W: W, docH: docH, railX: railX, contentRight: contentRight, startY: startY, endY: endY, offsets: offsets, vh: vh, margin: margin, cycle: cycle };

      var svg = makeSvg('svg', {
        'class': 'wirebus__svg',
        width: W,
        height: docH,
        viewBox: '0 0 ' + W + ' ' + docH,
        'aria-hidden': 'true',
        focusable: 'false'
      });

      /* Провода: тёмная изоляция + цветная жила. Три жилы — три канала. */
      var cables = makeSvg('g', { 'class': 'wb-cables' });
      offsets.forEach(function (off, i) {
        cables.appendChild(makeSvg('path', {
          'class': 'wb-cable wb-cable--casing',
          d: 'M ' + r2(railX + off) + ' ' + r2(startY) + ' L ' + r2(railX + off) + ' ' + r2(endY),
          'stroke-width': casingW
        }));
      });
      offsets.forEach(function (off, i) {
        cables.appendChild(makeSvg('path', {
          'class': 'wb-cable wb-cable--core',
          d: 'M ' + r2(railX + off) + ' ' + r2(startY) + ' L ' + r2(railX + off) + ' ' + r2(endY),
          stroke: WIRE_COLORS[i],
          'stroke-width': coreW
        }));
      });
      svg.appendChild(cables);

      function makeCap(y) {
        var cap = makeSvg('g', { 'class': 'wb-cap', transform: 'translate(' + r2(railX) + ' ' + r2(y) + ')' });
        cap.appendChild(makeSvg('rect', { x: r2(-capW / 2), y: r2(-capH / 2), width: capW, height: capH, rx: 3 }));
        offsets.forEach(function (off, i) {
          cap.appendChild(makeSvg('circle', { 'class': 'wb-cap__pin', cx: r2(off), cy: 0, r: 1.5, fill: WIRE_COLORS[i] }));
        });
        return cap;
      }
      svg.appendChild(makeCap(startY));
      svg.appendChild(makeCap(endY));

      /* Линии-отводы от шины к разделам не рисуются: напротив каждого
         номерного знака прямо на жгуте остаётся только точка-узел (ниже),
         которая вспыхивает, когда мимо проходит импульс. */

      /* Импульсы. Их экранная скорость следует за скоростью прокрутки с
         инерцией: при разгоне яркость растёт, после остановки они катятся
         дальше и постепенно гаснут до спокойного тления. */
      var pulseLayer = makeSvg('g', { 'class': 'wb-pulses' });
      PULSE_DEFS.forEach(function (def, index) {
        var scale = def.size;
        var g = makeSvg('g', {
          'class': 'wb-pulse wb-pulse--' + def.color,
          'data-pulse': index,
          'data-wire': def.wire,
          transform: 'translate(' + r2(railX + offsets[def.wire]) + ' -999)',
          opacity: '0'
        });
        var tail = makeSvg('line', { 'class': 'wb-pulse__tail', x1: 0, y1: 0, x2: 0, y2: -10 });
        g.appendChild(tail);
        g.appendChild(makeSvg('circle', { 'class': 'wb-pulse__halo', r: r2(12.5 * scale) }));
        g.appendChild(makeSvg('circle', { 'class': 'wb-pulse__ring', r: r2(6.0 * scale) }));
        g.appendChild(makeSvg('circle', { 'class': 'wb-pulse__core', r: r2(2.2 * scale) }));
        pulseLayer.appendChild(g);
        var hotIdx = PULSE_HOT_INDEX[def.color];
        state.pulses.push({
          el: g, tail: tail, x: railX + offsets[def.wire], phase: def.phase, dir: def.dir,
          muted: def.color === 'green' ? WIRE_SAGE : WIRE_COLORS[def.wire], hot: WIRE_HOT_COLORS[hotIdx],
          mutedCore: def.color === 'bone' ? WIRE_COLORS[0] : WIRE_COLORS[2],
          hotCore: def.color === 'bone' ? WIRE_HOT_COLORS[0] : WIRE_HOT_COLORS[2],
          mutedHalo: def.color === 'bone' ? WIRE_COLORS[0] : (def.color === 'green' ? WIRE_SAGE : WIRE_COLORS[def.wire]),
          hotHalo: def.color === 'bone' ? WIRE_HOT_COLORS[0] : WIRE_HOT_COLORS[hotIdx]
        });
      });
      svg.appendChild(pulseLayer);

      /* Напротив каждого раздела на шине — миниатюрный ПЛК-модуль.
         Пока сигналы движутся, на нём мигают зелёные лампочки; при
         прохождении импульса мимо модуля он вспыхивает ярче. */
      var nodeLayer = makeSvg('g', { 'class': 'wb-nodes' });
      nodes.forEach(function (node) {
        var g = makeSvg('g', {
          'class': 'wb-node wb-plc',
          'data-node': node.sectionId || String(node.index),
          'data-index': String(node.index).padStart(2, '0'),
          'data-x': r2(railX),
          'data-y': r2(node.y),
          transform: 'translate(' + r2(railX) + ' ' + r2(node.y) + ')'
        });
        g.appendChild(makeSvg('ellipse', { 'class': 'wb-plc__halo', cx: 0, cy: 0, rx: 19, ry: 25 }));
        g.appendChild(makeSvg('rect', { 'class': 'wb-plc__body', x: -11, y: -18, width: 22, height: 36, rx: 2.6 }));
        g.appendChild(makeSvg('rect', { 'class': 'wb-plc__cap', x: -8, y: -16, width: 16, height: 4, rx: 0.8 }));
        [-6, 0, 6].forEach(function (x, i) {
          g.appendChild(makeSvg('circle', { 'class': 'wb-plc__bezel', cx: x, cy: -6.5, r: 2.6 }));
          g.appendChild(makeSvg('circle', { 'class': 'wb-plc__led wb-plc__led--' + (i + 1), cx: x, cy: -6.5, r: 1.6 }));
        });
        var mark = makeSvg('text', { 'class': 'wb-plc__label', x: 0, y: 5.4, 'text-anchor': 'middle' });
        mark.textContent = 'PLC';
        g.appendChild(mark);
        g.appendChild(makeSvg('rect', { 'class': 'wb-plc__cap wb-plc__cap--bottom', x: -8, y: 12, width: 16, height: 4, rx: 0.8 }));
        nodeLayer.appendChild(g);
        node.el = g;
      });
      svg.appendChild(nodeLayer);
      bus.appendChild(svg);

      state.nodes = nodes;
      state.liveRadius = liveRadius;
      state.reduced = motionQuery.matches;
      resetMotion();
      state.built = true;
      bus.setAttribute('data-ready', 'true');
      bus.setAttribute('data-reduced', state.reduced ? 'true' : 'false');
      bus.setAttribute('data-active', 'false');

      if (state.reduced) {
        state.pulses.forEach(function (p) { p.el.style.opacity = '0'; });
      } else {
        paint(motion.lastY, nowMs());
      }
    }

    function paint(scrollY, now) {
      var geom = state.geom;
      if (!geom || !state.built) return;
      var margin = geom.margin, cycle = geom.cycle;
      var nodes = state.nodes;
      var live = new Array(nodes.length);
      for (var n = 0; n < nodes.length; n++) live[n] = false;
      var stamp = (typeof now === 'number') ? now : nowMs();
      var momentum = motion.momentum;
      var absSpeed = Math.abs(momentum);
      /* Чем выше скорость — тем ярче разгорается импульс и длиннее его шлейф.
         В покое остаётся лишь тусклое тление (PULSE_MIN_OPACITY). */
      var gain = smooth(0, 1, clamp(absSpeed / PULSE_BRIGHT_REF, 0, 1));
      bus.setAttribute('data-active', absSpeed > 8 ? 'true' : 'false');
      if (absSpeed > PULSE_STOP_SPEED) motion.lastSign = momentum > 0 ? 1 : -1;
      var tailNow = 10 + 28 * gain;
      var brightness = PULSE_MIN_OPACITY + (1 - PULSE_MIN_OPACITY) * gain;

      for (var i = 0; i < state.pulses.length; i++) {
        var pulse = state.pulses[i];
        var screenY = mod(pulse.phase * cycle + motion.travel * pulse.dir, cycle) - margin;
        var docY = scrollY + screenY;
        var norm = (screenY + margin) / cycle;
        var fade = smooth(0, 0.085, norm) * (1 - smooth(0.915, 1, norm));
        var valid = docY >= geom.startY + 5 && docY <= geom.endY - 5;
        var opacity = valid ? fade * brightness : 0;
        pulse.el.style.opacity = opacity < 0.012 ? '0' : opacity.toFixed(3);
        pulse.el.style.setProperty('--wb-gain', gain.toFixed(3));
        pulse.el.style.setProperty('--wb-pulse', mixColor(pulse.muted, pulse.hot, gain));
        pulse.el.style.setProperty('--wb-pulse-core', mixColor(pulse.mutedCore, pulse.hotCore, gain));
        pulse.el.style.setProperty('--wb-pulse-halo', mixColor(pulse.mutedHalo, pulse.hotHalo, gain));
        if (opacity <= 0.012) {
          pulse.lastY = null;
          pulse.lastOpacity = 0;
          continue;
        }
        pulse.el.setAttribute('transform', 'translate(' + r2(pulse.x) + ' ' + r2(docY) + ')');
        pulse.tail.setAttribute('y2', String(-motion.lastSign * pulse.dir * tailNow));
        /* Точка напротив раздела вспыхивает, только пока импульс реально
           движется и достаточно ярок; неподвижное тление узлы не зажигает. */
        if (absSpeed > 8 && opacity > 0.12) {
          for (var j = 0; j < nodes.length; j++) {
            if (Math.abs(docY - nodes[j].y) <= state.liveRadius) {
              live[j] = true;
            } else if (pulse.lastY !== null && pulse.lastOpacity > 0.12 &&
              Math.abs(docY - pulse.lastY) < 1200 &&
              (pulse.lastY - nodes[j].y) * (docY - nodes[j].y) <= 0) {
              /* Импульс пересёк узел между кадрами — точка всё равно
                 должна вспыхнуть, даже на быстром рывке прокрутки. */
              live[j] = true;
            }
            if (live[j]) nodes[j].until = stamp + 380;
          }
        }
        pulse.lastY = docY;
        pulse.lastOpacity = opacity;
      }

      var anyLit = false;
      for (var k = 0; k < nodes.length; k++) {
        var node = nodes[k];
        var lit = live[k] || (node.until > stamp);
        setNodeLit(node, lit);
        if (lit) anyLit = true;
      }
      if (anyLit) scheduleSettle();
    }

    /* Кадр инерции. Скорость прокрутки оценивается по смещению scrollY между
       кадрами и сглаживается; импульсы разгоняются к 1.8× этой скорости и
       продолжают катиться, когда прокрутка уже остановилась. */
    function tick() {
      motion.raf = 0;
      if (!state.built || state.reduced) { motion.running = false; return; }
      var now = nowMs();
      var dt = (now - motion.lastTime) / 1000;
      if (!(dt > 0.0005)) dt = 0.0005;
      if (dt > 0.05) dt = 0.05;
      var y = window.scrollY || window.pageYOffset || 0;
      var dy = y - motion.lastY;
      motion.lastY = y;
      motion.lastTime = now;

      var instantVel = dy / dt;
      motion.scrollVel += (instantVel - motion.scrollVel) * (1 - Math.exp(-dt / PULSE_SCROLL_TAU));
      var target = clamp(motion.scrollVel * MOTION_SPEED, -PULSE_MAX_SPEED, PULSE_MAX_SPEED);
      motion.momentum += (target - motion.momentum) * (1 - Math.exp(-dt / PULSE_INERTIA_TAU));
      if (Math.abs(motion.momentum) < PULSE_STOP_SPEED && Math.abs(target) < PULSE_STOP_SPEED) motion.momentum = 0;
      motion.travel += motion.momentum * dt;
      paint(y, now);

      if (Math.abs(motion.momentum) > 0.01 || Math.abs(motion.scrollVel) > 0.5) {
        motion.raf = window.requestAnimationFrame(tick);
      } else {
        motion.momentum = 0;
        motion.scrollVel = 0;
        motion.running = false;
      }
    }

    function request() {
      if (!state.built || state.reduced) return;
      if (motion.running) return;
      motion.running = true;
      motion.raf = window.requestAnimationFrame(tick);
    }

    function scheduleRebuild() {
      if (rebuildTimer) window.clearTimeout(rebuildTimer);
      rebuildTimer = window.setTimeout(function () {
        rebuildTimer = null;
        build();
      }, 120);
    }

    window.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', scheduleRebuild, { passive: true });
    window.addEventListener('load', scheduleRebuild, { once: true });
    if ('ResizeObserver' in window) {
      var resizer = new ResizeObserver(scheduleRebuild);
      resizer.observe(document.body);
      resizer.observe(document.documentElement);
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleRebuild);

    onMotionChange(function () {
      state.reduced = motionQuery.matches;
      bus.setAttribute('data-reduced', state.reduced ? 'true' : 'false');
      if (state.reduced) {
        resetMotion();
        bus.setAttribute('data-active', 'false');
        stopSettle();
        state.pulses.forEach(function (p) { p.el.style.opacity = '0'; });
        clearLive();
      } else {
        resetMotion();
        if (state.built) paint(motion.lastY, nowMs());
      }
    });

    build();
  }


  /* ---------------------------------------------------------------------- */
  /* 6. Технологический процесс: телеметрия HMI-контура                      */
  /* ---------------------------------------------------------------------- */
  function initProcess() {
    var root = document.querySelector('[data-process]');
    if (!root) return;

    var pvEl = root.querySelector('[data-process-pv]');
    var feederEl = root.querySelector('[data-process-feeder]');
    var chart = root.querySelector('[data-process-chart]');
    var area = root.querySelector('[data-process-area]');
    var endDot = root.querySelector('[data-process-end]');
    if (!pvEl || !feederEl || !chart || !area || !endDot) return;

    var SP = 850;
    var N = 40;
    var TICK_MS = 780;
    var X0 = 6;
    var X1 = 354;
    var Y_SP = 48;
    var Y_BOTTOM = 86;
    var SCALE = 2.7;
    var phase = 0;
    var history = [];
    var timer = null;
    var inView = false;
    var reduced = motionQuery.matches;

    /* Детерминированная имитация: PV — загрузка МПСИ — колеблется около
       уставки 850 т/ч, питатель отрабатывает отклонение в противофазе. */
    function pvAt(t) {
      return SP + 4.6 * Math.sin(t * 0.52 - 0.7) + 1.4 * Math.sin(t * 1.9 + 0.7);
    }
    function feederAt(t) {
      return 64 - 2.2 * Math.sin(t * 0.52 + 0.25) + 0.4 * Math.sin(t * 1.9 + 0.2);
    }
    function seed() {
      history = [];
      for (var i = N - 1; i >= 0; i--) history.push(pvAt(phase - i));
    }
    function paintChart() {
      var d = '';
      for (var i = 0; i < history.length; i++) {
        var x = X0 + (X1 - X0) * i / (N - 1);
        var y = Y_SP - (history[i] - SP) * SCALE;
        d += (i ? ' L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
        if (i === history.length - 1) {
          endDot.setAttribute('cx', x.toFixed(1));
          endDot.setAttribute('cy', y.toFixed(1));
        }
      }
      chart.setAttribute('d', d);
      area.setAttribute('d', d + ' L' + X1 + ' ' + Y_BOTTOM + ' L' + X0 + ' ' + Y_BOTTOM + ' Z');
    }
    function paintReadouts() {
      var pv = Math.round(pvAt(phase));
      var feeder = Math.round(feederAt(phase));
      pvEl.textContent = String(pv);
      feederEl.textContent = String(feeder);
      root.setAttribute('data-pv', String(pv));
    }
    function reset() {
      phase = 0;
      seed();
      paintReadouts();
      paintChart();
    }
    function tick() {
      phase += 1;
      history.push(pvAt(phase));
      history.shift();
      paintReadouts();
      paintChart();
    }
    function sync() {
      var shouldRun = !reduced && inView && !document.hidden;
      if (shouldRun) {
        root.classList.add('is-running');
        if (!timer) timer = window.setInterval(tick, TICK_MS);
      } else {
        root.classList.remove('is-running');
        if (timer) {
          window.clearInterval(timer);
          timer = null;
        }
      }
    }

    seed();
    paintReadouts();
    paintChart();

    if (typeof window.IntersectionObserver === 'function') {
      var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          inView = entry.isIntersecting;
          sync();
        });
      }, { threshold: 0.12 });
      observer.observe(root);

      document.addEventListener('visibilitychange', sync);
      onMotionChange(function () {
        reduced = motionQuery.matches;
        if (reduced) reset();
        sync();
      });
    } else {
      /* Без IntersectionObserver не запускаем таймер и анимации:
         показываем статичную мнемосхему с исходными значениями. */
      root.classList.remove('is-running');
    }
  }

  function init() {
    initTower();
    initModules();
    initParallax();
    initMenuLabel();
    initWirebus();
    initProcess();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
