/* Лёгкий scroll-linked параллакс превью концептов на странице сравнения. */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var previews = Array.prototype.slice.call(document.querySelectorAll('.cmp-concept__preview'));
  if (!previews.length) return;

  var ticking = false;

  function update() {
    ticking = false;
    if (reduceMotion.matches) {
      previews.forEach(function (preview) { preview.style.setProperty('--lift', '0px'); });
      return;
    }
    var viewport = window.innerHeight;

    previews.forEach(function (preview) {
      var rect = preview.getBoundingClientRect();
      var center = rect.top + rect.height / 2;
      var progress = (center - viewport / 2) / (viewport / 2 + rect.height / 2);
      progress = Math.max(-1, Math.min(1, progress));
      var lift = (-progress * 11).toFixed(2);
      preview.style.setProperty('--lift', lift + 'px');
    });
  }

  function request() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(update);
  }

  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', request, { passive: true });
  if (reduceMotion.addEventListener) reduceMotion.addEventListener('change', request);
  else if (reduceMotion.addListener) reduceMotion.addListener(request);
  update();
})();
