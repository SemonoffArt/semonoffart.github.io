/* ==========================================================================
   Концепт B — «Инженерный чертёж». Собственные механики поверх core.js:
     1. Hero: управляемый вход заголовка, карточки-паспорта и схемы.
     2. Компетенции: доступные вкладки (role=tablist/tab/tabpanel, клавиатура).
     3. Функциональная схема: геометрия связей + scroll-linked прорисовка.
     4. Опыт: scroll-linked подсветка активной строки реестра.
   Только ванильный JS, без библиотек. Все движения уважают reduced motion.
   ========================================================================== */
(function () {
  'use strict';

  var doc = document;
  var html = doc.documentElement;
  var motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  var tabsQuery = window.matchMedia('(max-width: 960px)');
  var raf = window.requestAnimationFrame
    ? window.requestAnimationFrame.bind(window)
    : function (callback) { return window.setTimeout(callback, 16); };

  function $(selector, scope) { return (scope || doc).querySelector(selector); }
  function $$(selector, scope) { return Array.prototype.slice.call((scope || doc).querySelectorAll(selector)); }
  function prefersReduced() { return motionQuery.matches; }
  function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }

  /* Only arm CSS entrance states when motion is allowed. Without JS or with
     reduced motion, all hero content simply stays visible. */
  if (!prefersReduced()) html.classList.add('motion');

  /* ---------------------------------------------------------------------- */
  /* 1. Hero entrance                                                       */
  /* ---------------------------------------------------------------------- */
  function initHero() {
    var hero = $('.hero');
    if (!hero) return;
    // Always mark ready (also for reduced motion): if the preference is later
    // switched off, content must not be left in a hidden pre-entrance state.
    raf(function () {
      raf(function () { hero.classList.add('is-ready'); });
    });
  }

  /* ---------------------------------------------------------------------- */
  /* 2. Competency tabs                                                     */
  /* ---------------------------------------------------------------------- */
  function initTabs() {
    var tablist = $('[data-tabs]');
    if (!tablist) return;

    var tabs = $$('[role="tab"]', tablist);
    if (!tabs.length) return;
    var panels = tabs.map(function (tab) {
      return doc.getElementById(tab.getAttribute('aria-controls'));
    });

    function syncOrientation() {
      tablist.setAttribute('aria-orientation', tabsQuery.matches ? 'horizontal' : 'vertical');
    }

    function activate(index, moveFocus) {
      var count = tabs.length;
      index = ((index % count) + count) % count;
      tabs.forEach(function (tab, i) {
        var selected = i === index;
        tab.setAttribute('aria-selected', selected ? 'true' : 'false');
        tab.setAttribute('tabindex', selected ? '0' : '-1');
        if (panels[i]) panels[i].hidden = !selected;
      });
      if (moveFocus) tabs[index].focus();
    }

    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { activate(i, false); });
      tab.addEventListener('keydown', function (event) {
        var next = null;
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = i + 1;
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = i - 1;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = tabs.length - 1;
        if (next === null) return;
        event.preventDefault();
        activate(next, true);
      });
    });

    syncOrientation();
    if (tabsQuery.addEventListener) tabsQuery.addEventListener('change', syncOrientation);
    else if (tabsQuery.addListener) tabsQuery.addListener(syncOrientation);

    var initial = 0;
    tabs.forEach(function (tab, i) {
      if (tab.getAttribute('aria-selected') === 'true') initial = i;
    });
    activate(initial, false);
  }

  /* ---------------------------------------------------------------------- */
  /* 3. Functional scheme                                                   */
  /* ---------------------------------------------------------------------- */
  var flowApi = null;

  function initFlow() {
    var flow = $('[data-flow]');
    var stage = flow ? $('[data-flow-stage]', flow) : null;
    if (!flow || !stage) return;

    var nodes = $$('[data-flow-node]', stage);
    if (nodes.length < 2) return;

    // Connectors are plain positioned elements between adjacent nodes, so the
    // scheme reflows cleanly: horizontal on desktop, vertical on narrow screens.
    var layer = doc.createElement('div');
    layer.className = 'flow__links';
    layer.setAttribute('aria-hidden', 'true');
    stage.appendChild(layer);

    var links = [];
    for (var i = 0; i < nodes.length - 1; i++) {
      var link = doc.createElement('span');
      link.className = 'flow-link';
      link.innerHTML =
        '<span class="flow-link__base"></span>' +
        '<span class="flow-link__fill"></span>' +
        '<span class="flow-link__arrow"></span>' +
        '<span class="flow-link__spark"></span>';
      layer.appendChild(link);
      links.push(link);
    }

    var state = { horizontal: true, progress: 0, armed: false };
    var linkStep = 1 / links.length;

    function measure() {
      var stageRect = stage.getBoundingClientRect();
      var rects = nodes.map(function (node) { return node.getBoundingClientRect(); });
      if (!rects[0].width || !rects[1].width) return;

      var horizontal =
        Math.abs((rects[1].left + rects[1].width / 2) - (rects[0].left + rects[0].width / 2)) >
        Math.abs(rects[1].top - rects[0].top);
      state.horizontal = horizontal;

      links.forEach(function (item, index) {
        var a = rects[index];
        var b = rects[index + 1];
        var length = 0;

        item.classList.toggle('flow-link--h', horizontal);
        item.classList.toggle('flow-link--v', !horizontal);

        if (horizontal) {
          var x1 = a.right - stageRect.left + 2;
          var x2 = b.left - stageRect.left - 2;
          var y = a.top + a.height / 2 - stageRect.top;
          length = Math.max(0, x2 - x1);
          item.style.left = x1 + 'px';
          item.style.top = (y - 1) + 'px';
          item.style.width = length + 'px';
          item.style.height = '';
          item.style.setProperty('--tx', length + 'px');
          item.style.setProperty('--ty', '0px');
        } else {
          var cx = a.left + a.width / 2 - stageRect.left;
          var y1 = a.bottom - stageRect.top + 2;
          var y2 = b.top - stageRect.top - 2;
          length = Math.max(0, y2 - y1);
          item.style.left = (cx - 1) + 'px';
          item.style.top = y1 + 'px';
          item.style.height = length + 'px';
          item.style.width = '';
          item.style.setProperty('--tx', '0px');
          item.style.setProperty('--ty', length + 'px');
        }

        item.style.setProperty('--len', length + 'px');
        item.style.setProperty('--delay', (index * 0.42) + 's');
      });
    }

    function apply(progress) {
      state.progress = progress;
      var nodeStep = 1 / (nodes.length - 1);
      nodes.forEach(function (node, index) {
        node.classList.toggle('is-lit', index === 0 || progress >= index * nodeStep - 0.0001);
      });
      links.forEach(function (item, index) {
        var local = clamp((progress - index * linkStep) / linkStep, 0, 1);
        item.style.setProperty('--lp', local.toFixed(3));
        item.classList.toggle('is-complete', local >= 0.995);
      });
    }

    // Progress follows the scheme as it travels through the viewport. For the
    // tall vertical (mobile) variant it is tied to the whole stage height, so
    // the line is drawn while the reader moves from node 01 down to node 05.
    function computeProgress() {
      if (prefersReduced()) return 1;
      var vh = window.innerHeight || html.clientHeight;
      var rect = stage.getBoundingClientRect();
      var progress;

      if (state.horizontal) {
        var start = vh * 1.08;
        var end = vh * 0.55;
        progress = (start - rect.top) / (start - end);
      } else {
        // Vertical variant: p=0 when the scheme just enters from below and
        // p=1 when its last node has fully arrived inside the viewport.
        var startV = vh * 0.92;
        var endTop = vh - rect.height;
        progress = (startV - rect.top) / (startV - endTop);
      }
      return clamp(progress, 0, 1);
    }

    function update() {
      if (!state.armed) { apply(1); return; }
      apply(computeProgress());
    }

    function relayout() {
      measure();
      update();
    }

    function arm() {
      if (prefersReduced()) {
        state.armed = false;
        flow.classList.remove('is-armed', 'is-paused');
        apply(1);
        return;
      }
      state.armed = true;
      flow.classList.add('is-armed');
      relayout();
    }

    // Stop the tiny CSS spark animations while the scheme is off screen.
    if ('IntersectionObserver' in window) {
      var visibility = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          flow.classList.toggle('is-paused', !entry.isIntersecting);
        });
      }, { rootMargin: '120px 0px' });
      visibility.observe(flow);
    }

    // Node heights may change after web fonts load or on breakpoint switches.
    if ('ResizeObserver' in window) {
      var resizer = new ResizeObserver(function () { relayout(); });
      resizer.observe(stage);
    }

    flowApi = { relayout: relayout, update: update, arm: arm };
    arm();
  }

  /* ---------------------------------------------------------------------- */
  /* 4. Experience registry: current row follows the reading line           */
  /* ---------------------------------------------------------------------- */
  var expRows = $$('[data-exp-row]');

  function updateExperience() {
    if (!expRows.length) return;
    var line = (window.innerHeight || html.clientHeight) * 0.42;
    var current = null;
    expRows.forEach(function (row) {
      var rect = row.getBoundingClientRect();
      if (rect.top <= line && rect.bottom > line) current = row;
    });
    expRows.forEach(function (row) {
      row.classList.toggle('is-current', row === current);
    });
  }

  /* ---------------------------------------------------------------------- */
  /* Scroll + resize orchestration (rAF-throttled, no idle loops)           */
  /* ---------------------------------------------------------------------- */
  var scrollTicking = false;
  function onScroll() {
    if (scrollTicking) return;
    scrollTicking = true;
    raf(function () {
      scrollTicking = false;
      if (flowApi) flowApi.update();
      updateExperience();
    });
  }

  var resizeTicking = false;
  function onResize() {
    if (resizeTicking) return;
    resizeTicking = true;
    raf(function () {
      resizeTicking = false;
      if (flowApi) flowApi.relayout();
      updateExperience();
    });
  }

  function onMotionChange() {
    if (prefersReduced()) {
      html.classList.remove('motion');
    } else {
      html.classList.add('motion');
      var hero = $('.hero');
      if (hero) hero.classList.add('is-ready');
    }
    if (flowApi) flowApi.arm();
    updateExperience();
  }

  function init() {
    initHero();
    initTabs();
    initFlow();
    updateExperience();

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });

    if (motionQuery.addEventListener) motionQuery.addEventListener('change', onMotionChange);
    else if (motionQuery.addListener) motionQuery.addListener(onMotionChange);

    if (doc.fonts && doc.fonts.ready) {
      doc.fonts.ready.then(function () {
        if (flowApi) flowApi.relayout();
        updateExperience();
      });
    }
    window.addEventListener('load', function () {
      if (flowApi) flowApi.relayout();
      updateExperience();
    }, { once: true });
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
