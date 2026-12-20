/* ==========================================================================
   Концепт A — «Диспетчерская». Собственные механики поверх core.js.
   - часы Екатеринбурга в окне оператора (реальное время, не телеметрия);
   - лёгкий параллакс окна оператора в hero;
   - sticky-сцена компетенций: активный контур + заполнение сигнальной шкалы;
   - «шина» опыта: заполнение и подсветка узлов по мере прокрутки.
   Всё уважает prefers-reduced-motion; без rAF-циклов, только по scroll/resize.
   ========================================================================== */
(function () {
  'use strict';

  var doc = document;
  var reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  function clamp01(value) {
    return value < 0 ? 0 : value > 1 ? 1 : value;
  }

  /* ---------------------------------------------------------------------- */
  /* 1. Часы Екатеринбурга (UTC+5)                                          */
  /* ---------------------------------------------------------------------- */
  function initClock() {
    var el = doc.querySelector('[data-ekb-time]');
    if (!el || typeof Intl === 'undefined') return;
    var formatter;
    try {
      formatter = new Intl.DateTimeFormat('ru-RU', {
        timeZone: 'Asia/Yekaterinburg',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      });
    } catch (err) {
      return;
    }
    function tick() {
      try {
        var parts = formatter.formatToParts(new Date());
        var hours = '';
        var minutes = '';
        parts.forEach(function (part) {
          if (part.type === 'hour') hours = part.value;
          if (part.type === 'minute') minutes = part.value;
        });
        if (hours && minutes) el.textContent = 'Екатеринбург · ' + hours + ':' + minutes;
      } catch (err) { /* оставляем статичную подпись */ }
    }
    tick();
    window.setInterval(tick, 10000);
  }

  /* ---------------------------------------------------------------------- */
  /* 2. Scroll-linked акценты                                               */
  /* ---------------------------------------------------------------------- */
  function initScrollScene() {
    var hero = doc.querySelector('.hero');
    var parallaxEl = doc.querySelector('[data-parallax]');
    var scene = doc.querySelector('[data-comp-scene]');
    var steps = Array.prototype.slice.call(doc.querySelectorAll('.comp-step'));
    var navLinks = Array.prototype.slice.call(doc.querySelectorAll('[data-comp-link]'));
    var compBig = doc.querySelector('[data-comp-big]');
    var compName = doc.querySelector('[data-comp-name]');
    var expItems = Array.prototype.slice.call(doc.querySelectorAll('.exp-item'));
    var revealItems = Array.prototype.slice.call(doc.querySelectorAll('[data-reveal]'));

    var currentComp = null;
    var ticking = false;

    /* Страховка для reveal: core.js раскрывает элементы через IntersectionObserver
       (threshold 7%, rootMargin -6%). При очень быстром прыжке/высокой скорости
       прокрутки часть блоков может проскочить зону наблюдения и остаться скрытой.
       Догоняем всё, что уже вошло в экран или осталось выше него. */
    function ensureRevealed() {
      if (!revealItems.length) return;
      var vh = window.innerHeight || doc.documentElement.clientHeight;
      var line = vh * 0.96;
      revealItems.forEach(function (el) {
        if (el.classList.contains('is-visible')) return;
        if (el.getBoundingClientRect().top < line) el.classList.add('is-visible');
      });
    }

    function setActiveStep(step) {
      if (!step || step === currentComp) return;
      currentComp = step;
      steps.forEach(function (item) {
        item.classList.toggle('is-active', item === step);
      });
      var key = step.getAttribute('data-comp');
      navLinks.forEach(function (link) {
        var on = link.getAttribute('data-comp-link') === key;
        link.classList.toggle('is-active', on);
        if (on) link.setAttribute('aria-current', 'step');
        else link.removeAttribute('aria-current');
      });
      if (compBig) compBig.textContent = step.getAttribute('data-comp-num') || '';
      if (compName) compName.textContent = step.getAttribute('data-comp-name') || '';
    }

    function update() {
      ticking = false;
      ensureRevealed();
      if (reduceQuery.matches) return;

      var vh = window.innerHeight || doc.documentElement.clientHeight;
      var y = window.scrollY || window.pageYOffset || 0;

      /* Hero: едва заметный параллакс окна оператора */
      if (parallaxEl && hero) {
        var heroH = hero.offsetHeight || 1;
        var shift = y < heroH ? Math.max(-26, y * -0.035) : 0;
        parallaxEl.style.setProperty('--parallax', shift.toFixed(1) + 'px');
      }

      /* Компетенции: активный контур + шкала прохождения сцены */
      if (scene && steps.length) {
        var sceneRect = scene.getBoundingClientRect();
        var mid = vh * 0.5;
        var active = null;
        var nearest = null;
        var nearestDist = Infinity;

        steps.forEach(function (step) {
          var rect = step.getBoundingClientRect();
          if (rect.top <= mid && rect.bottom >= mid) active = step;
          var distance = Math.abs(rect.top + rect.height / 2 - mid);
          if (distance < nearestDist) {
            nearestDist = distance;
            nearest = step;
          }
        });

        if (!active && sceneRect.top < vh * 0.62 && sceneRect.bottom > vh * 0.38) active = nearest;
        if (active) setActiveStep(active);

        var progress = clamp01((mid - sceneRect.top) / Math.max(1, sceneRect.height));
        scene.style.setProperty('--comp-progress', progress.toFixed(4));
      }

      /* Опыт: «шина» заполняется до линии чтения, узлы загораются */
      if (expItems.length) {
        var readingLine = vh * 0.6;
        expItems.forEach(function (item) {
          var rect = item.getBoundingClientRect();
          var fill = clamp01((readingLine - rect.top) / Math.max(1, rect.height));
          item.style.setProperty('--seg-fill', fill.toFixed(3));
          item.classList.toggle('is-lit', fill > 0.02);
        });
      }
    }

    function requestUpdate() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    }

    function onMotionChange() {
      if (reduceQuery.matches) {
        if (parallaxEl) parallaxEl.style.setProperty('--parallax', '0px');
        return;
      }
      requestUpdate();
    }

    window.addEventListener('scroll', requestUpdate, { passive: true });
    window.addEventListener('resize', requestUpdate, { passive: true });
    window.addEventListener('load', function () { ensureRevealed(); requestUpdate(); });
    if (reduceQuery.addEventListener) reduceQuery.addEventListener('change', onMotionChange);
    else if (reduceQuery.addListener) reduceQuery.addListener(onMotionChange);
    if (doc.fonts && doc.fonts.ready) {
      doc.fonts.ready.then(function () { ensureRevealed(); requestUpdate(); }).catch(function () {});
    }
    /* Запасной таймер: не rAF-цикл, а редкая проверка на случай пропущенного
       IntersectionObserver-колбэка (быстрый скролл, восстановление позиции). */
    window.setInterval(function () {
      if (!doc.hidden) ensureRevealed();
    }, 600);

    /* Если движение отключено — сцена статична и полностью «заполнена» (CSS),
       активным остаётся первый контур из разметки. */
    ensureRevealed();
    requestUpdate();
  }

  function init() {
    initClock();
    initScrollScene();
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
