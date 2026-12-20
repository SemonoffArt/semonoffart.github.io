/* ==========================================================================
   Основной сайт — тема «Промышленный сигнал» (выбранный концепт C)
   Собственные механики поверх core.js:
     1. Сигнальная колонна: медленное переключение огней + статус на шильдике.
     2. Модули компетенций: «загорание» при попадании в кадр (IntersectionObserver).
     3. Параллакс обложек кейсов (rAF, только для видимых карточек).
     4. Мобильное меню: aria-label и подпись переключателя.
     5. Сквозная сигнальная шина: провода соединяют разделы 01–07, импульсы
        бегут по ним вслед за прокруткой страницы (вверх — обратно).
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

    if (motionQuery.matches || !('IntersectionObserver' in window)) {
      lightAll();
      return;
    }

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-live');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.28, rootMargin: '0px 0px -7% 0px' });

    modules.forEach(function (module) { observer.observe(module); });

    onMotionChange(function () {
      if (motionQuery.matches) {
        observer.disconnect();
        lightAll();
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
    /* Экранная скорость импульсов относительно прокрутки: 1.8×.
       При шаге колеса 100 px импульсы сдвигаются на 180 px — заметнее,
       чем шаг между соседними импульсами (~230 px), поэтому поток
       читается как бегущий, а не как «мигание» на месте. */
    var MOTION_SPEED = 1.8;
    /* Импульсы идут навстречу друг другу: по оранжевой и янтарной жилам —
       по ходу прокрутки вниз, по костяной — против хода. При скролле вверх
       картина зеркалится. */
    var PULSE_DEFS = [
      { color: 'orange', wire: 0, dir: 1, phase: 0.06, size: 1.0 },
      { color: 'bone', wire: 2, dir: -1, phase: 0.22, size: 0.9 },
      { color: 'amber', wire: 1, dir: 1, phase: 0.36, size: 0.94 },
      { color: 'orange', wire: 0, dir: 1, phase: 0.56, size: 0.82 },
      { color: 'bone', wire: 2, dir: -1, phase: 0.72, size: 1.04 }
    ];
    function readToken(name, fallback) {
      var value = window.getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return value || fallback;
    }
    /* Цвета жил берутся из токенов палитры Signal: оранжевый, янтарный, кость. */
    var WIRE_COLORS = [
      readToken('--orange', '#ff5a1f'),
      readToken('--amber', '#ffb02e'),
      readToken('--bone', '#efe9dd')
    ];
    var WIRE_MIN_CONTENT_LEFT = 56;
    var WIRE_RAIL_GAP = 52;
    var WIRE_MIN_RAIL_X = 12;
    var state = { built: false, reduced: motionQuery.matches, nodes: [], pulses: [], geom: null };
    var ticking = false;
    var rebuildTimer = null;
    var settleTimer = null;
    var lastY = window.scrollY || 0;
    var dirSign = 1;
    var tailLen = 14;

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
        if (node.stubCore) node.stubCore.classList.remove('is-live');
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
      if (node.stubCore) node.stubCore.classList.toggle('is-live', lit);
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

    function build() {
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
      var offsets = [-4.5, 0, 4.5];
      var casingW = 4.4;
      var coreW = 1.7;
      var ringR = 7.0;
      var capW = 24;
      var capH = 15;
      var nodes = [];

      badges.forEach(function (badge, index) {
        var rail = badge.closest('.masthead__rail') || badge.parentNode;
        var section = badge.closest('section');
        var o = offsetIn(badge, document.body);
        nodes.push({
          badge: badge,
          rail: rail,
          sectionId: section ? section.id : '',
          index: index + 1,
          x: o.x,
          y: o.y + badge.offsetHeight / 2,
          top: o.y,
          bottom: o.y + badge.offsetHeight,
          el: null,
          live: false,
          until: 0
        });
      });

      var contentLeft = Math.min.apply(null, nodes.map(function (n) { return n.x; }));
      /* Если слева от контента мало места, провода не показываем вовсе:
         на узких окнах они неизбежно прижались бы к блокам. */
      if (contentLeft < WIRE_MIN_CONTENT_LEFT) {
        bus.hidden = true;
        bus.setAttribute('data-visible', 'false');
        bus.setAttribute('data-ready', 'true');
        bus.setAttribute('data-reduced', motionQuery.matches ? 'true' : 'false');
        return;
      }
      bus.hidden = false;
      bus.setAttribute('data-visible', 'true');
      var railX = Math.max(WIRE_MIN_RAIL_X, contentLeft - WIRE_RAIL_GAP);
      var startY = nodes[0].y - 28;
      var last = nodes[nodes.length - 1];
      var endSection = last.rail.closest('section');
      var sectionBottom = endSection ? offsetIn(endSection, document.body).y + endSection.offsetHeight : last.bottom;
      var endY = Math.min(docH - 16, sectionBottom - 24);
      if (endY < last.bottom + 40) endY = last.bottom + 40;
      var vh = window.innerHeight || 800;
      var margin = Math.round(clamp(vh * 0.08, 56, 84));
      var cycle = vh + margin * 2;
      var liveRadius = 23;

      state.geom = { W: W, docH: docH, railX: railX, startY: startY, endY: endY, offsets: offsets, vh: vh, margin: margin, cycle: cycle };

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

      /* Отводы к номерным знакам разделов. */
      var stubs = makeSvg('g', { 'class': 'wb-stubs' });
      nodes.forEach(function (node) {
        var d = 'M ' + r2(railX) + ' ' + r2(node.y) + ' L ' + r2(node.x + 1) + ' ' + r2(node.y);
        stubs.appendChild(makeSvg('path', { 'class': 'wb-stub wb-stub--casing', d: d, 'stroke-width': 4 }));
        node.stubCore = makeSvg('path', { 'class': 'wb-stub wb-stub--core', d: d, 'stroke-width': 1.6 });
        stubs.appendChild(node.stubCore);
      });
      svg.appendChild(stubs);

      /* Импульсы. Их экранная позиция — функция прокрутки, поэтому при
         скролле вниз они обгоняют страницу, а при скролле вверх бегут назад. */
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
        var tail = makeSvg('line', { 'class': 'wb-pulse__tail', x1: 0, y1: 0, x2: 0, y2: -tailLen });
        g.appendChild(tail);
        g.appendChild(makeSvg('circle', { 'class': 'wb-pulse__halo', r: r2(12.5 * scale) }));
        g.appendChild(makeSvg('circle', { 'class': 'wb-pulse__ring', r: r2(6.0 * scale) }));
        g.appendChild(makeSvg('circle', { 'class': 'wb-pulse__core', r: r2(2.2 * scale) }));
        pulseLayer.appendChild(g);
        state.pulses.push({ el: g, tail: tail, x: railX + offsets[def.wire], phase: def.phase, dir: def.dir });
      });
      svg.appendChild(pulseLayer);

      /* Узлы на шине: кольцо на проводе + световой ореол. */
      var nodeLayer = makeSvg('g', { 'class': 'wb-nodes' });
      nodes.forEach(function (node) {
        var g = makeSvg('g', {
          'class': 'wb-node',
          'data-node': node.sectionId || String(node.index),
          'data-index': String(node.index).padStart(2, '0')
        });
        g.appendChild(makeSvg('circle', { 'class': 'wb-node__halo', cx: r2(railX), cy: r2(node.y), r: r2(ringR * 2.3) }));
        g.appendChild(makeSvg('circle', { 'class': 'wb-node__ring', cx: r2(railX), cy: r2(node.y), r: r2(ringR) }));
        g.appendChild(makeSvg('circle', { 'class': 'wb-node__dot', cx: r2(railX), cy: r2(node.y), r: 2 }));
        nodeLayer.appendChild(g);
        node.el = g;
      });
      svg.appendChild(nodeLayer);
      bus.appendChild(svg);

      state.nodes = nodes;
      state.built = true;
      state.liveRadius = liveRadius;
      state.reduced = motionQuery.matches;
      bus.setAttribute('data-ready', 'true');
      bus.setAttribute('data-reduced', state.reduced ? 'true' : 'false');
      lastY = window.scrollY || 0;
      dirSign = 1;
      tailLen = 14;

      if (state.reduced) {
        state.pulses.forEach(function (p) { p.el.style.opacity = '0'; });
      } else {
        paint(lastY);
      }
    }

    function paint(scrollY) {
      var geom = state.geom;
      if (!geom || !state.built) return;
      var vh = geom.vh, margin = geom.margin, cycle = geom.cycle, speed = MOTION_SPEED;
      var nodes = state.nodes;
      var live = new Array(nodes.length);
      for (var n = 0; n < nodes.length; n++) live[n] = false;
      var now = nowMs();

      for (var i = 0; i < state.pulses.length; i++) {
        var pulse = state.pulses[i];
        var screenY = mod(scrollY * speed * pulse.dir + pulse.phase * cycle, cycle) - margin;
        var docY = scrollY + screenY;
        var norm = (screenY + margin) / cycle;
        var fade = smooth(0, 0.085, norm) * (1 - smooth(0.915, 1, norm));
        var valid = docY >= geom.startY + 5 && docY <= geom.endY - 5;
        var opacity = valid ? fade : 0;
        pulse.el.style.opacity = opacity < 0.012 ? '0' : opacity.toFixed(3);
        if (opacity <= 0.012) {
          pulse.lastY = null;
          pulse.lastOpacity = 0;
          continue;
        }
        pulse.el.setAttribute('transform', 'translate(' + r2(pulse.x) + ' ' + r2(docY) + ')');
        pulse.tail.setAttribute('y2', String(-dirSign * pulse.dir * tailLen));
        if (opacity > 0.12) {
          for (var j = 0; j < nodes.length; j++) {
            if (Math.abs(docY - nodes[j].y) <= state.liveRadius) {
              live[j] = true;
            } else if (pulse.lastY !== null && pulse.lastOpacity > 0.12 &&
              Math.abs(docY - pulse.lastY) < 1200 &&
              (pulse.lastY - nodes[j].y) * (docY - nodes[j].y) <= 0) {
              /* Импульс пересёк узел между кадрами (быстрый скролл или
                 колесо мыши) — узел всё равно должен успеть загореться. */
              live[j] = true;
            }
            if (live[j]) nodes[j].until = now + 380;
          }
        }
        pulse.lastY = docY;
        pulse.lastOpacity = opacity;
      }

      var anyLit = false;
      for (var k = 0; k < nodes.length; k++) {
        var node = nodes[k];
        var lit = live[k] || (node.until > now);
        setNodeLit(node, lit);
        if (lit) anyLit = true;
      }
      if (anyLit) scheduleSettle();
    }

    function frame() {
      ticking = false;
      if (!state.built || state.reduced) return;
      var y = window.scrollY || window.pageYOffset || 0;
      var delta = y - lastY;
      if (Math.abs(delta) > 0.1) {
        dirSign = delta > 0 ? 1 : -1;
        tailLen = clamp(12 + Math.abs(delta) * 1.15, 12, 46);
        lastY = y;
      }
      paint(y);
    }
    function request() {
      if (ticking || !state.built || state.reduced) return;
      ticking = true;
      window.requestAnimationFrame(frame);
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
        stopSettle();
        state.pulses.forEach(function (p) { p.el.style.opacity = '0'; });
        clearLive();
      } else {
        lastY = window.scrollY || 0;
        dirSign = 1;
        tailLen = 14;
        paint(lastY);
      }
    });

    build();
  }

  function init() {
    initTower();
    initModules();
    initParallax();
    initMenuLabel();
    initWirebus();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
