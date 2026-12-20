/* ==========================================================================
   Shared interactions основной страницы (перенесено из concepts/assets/core.js).
   No dependencies. Everything is progressive enhancement.
   HTML contract (all optional except the script itself):
     <html data-root="../../" data-concept="dispatch">   (concept = dispatch|blueprint|signal)
     [data-header]                header gets .is-scrolled after 24px
     [data-menu-toggle]           mobile menu button, aria-expanded managed
     [data-nav]                   mobile menu panel; .is-open toggled
     [data-scroll-progress]       progress bar span
     [data-reveal]                scroll-reveal element
     [data-stagger]               parent: children [data-reveal] get 70ms steps
     [data-count="20"]            animated number (final text stays in markup)
     [data-case="hmi"]            opens the shared case dialog
     [data-copy-email]            copies semonoff@gmail.com
     [data-copy-label]            label inside copy button
     [data-copy-status]           aria-live text node
     [data-year]                  current year
     [data-to-top]                scrolls to top
   ========================================================================== */
(function () {
  'use strict';

  var doc = document;
  var html = doc.documentElement;
  var root = html.dataset.root || './';
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var STORE = window.SITE || { profile: {}, cases: [] };
  var CASES = STORE.cases || [];
  var EMAIL = (STORE.profile && STORE.profile.email) || 'semonoff@gmail.com';

  function $(selector, scope) { return (scope || doc).querySelector(selector); }
  function $$(selector, scope) { return Array.prototype.slice.call((scope || doc).querySelectorAll(selector)); }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function assetUrl(file) {
    return root + 'assets/img/' + encodeURIComponent(file);
  }

  function siteUrl(path) {
    if (/^(?:[a-z]+:|\/\/|#)/i.test(path)) return path;
    return root + encodeURI(path);
  }

  /* ---------------------------------------------------------------------- */
  /* Mobile menu                                                            */
  /* ---------------------------------------------------------------------- */
  var closeMenu = function () {};

  function initMenu() {
    var toggle = $('[data-menu-toggle]');
    var nav = $('[data-nav]');
    if (!toggle || !nav) return;
    var navId = nav.id;
    if (navId) toggle.setAttribute('aria-controls', navId);

    closeMenu = function () {
      nav.classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
      html.classList.remove('nav-open');
    };

    function openMenu() {
      nav.classList.add('is-open');
      toggle.setAttribute('aria-expanded', 'true');
      html.classList.add('nav-open');
    }

    toggle.addEventListener('click', function () {
      if (nav.classList.contains('is-open')) closeMenu(); else openMenu();
    });

    nav.addEventListener('click', function (event) {
      if (event.target.closest('a')) closeMenu();
    });

    doc.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && nav.classList.contains('is-open')) {
        closeMenu();
        toggle.focus();
      }
    });

    doc.addEventListener('pointerdown', function (event) {
      if (!nav.classList.contains('is-open')) return;
      if (nav.contains(event.target) || toggle.contains(event.target)) return;
      closeMenu();
    });

    var desktop = window.matchMedia('(min-width: 961px)');
    var onChange = function () { if (desktop.matches) closeMenu(); };
    if (desktop.addEventListener) desktop.addEventListener('change', onChange);
    else if (desktop.addListener) desktop.addListener(onChange);
  }

  /* ---------------------------------------------------------------------- */
  /* Header state + reading progress                                        */
  /* ---------------------------------------------------------------------- */
  function initHeader() {
    var header = $('[data-header]');
    if (!header) return;
    var update = function () { header.classList.toggle('is-scrolled', window.scrollY > 24); };
    update();
    window.addEventListener('scroll', update, { passive: true });
  }

  function initProgress() {
    var bar = $('[data-scroll-progress]');
    if (!bar) return;
    var ticking = false;
    var update = function () {
      var max = html.scrollHeight - window.innerHeight;
      var progress = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      bar.style.transform = 'scaleX(' + progress.toFixed(4) + ')';
      ticking = false;
    };
    var request = function () {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    };
    window.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', request, { passive: true });
    update();
  }

  /* ---------------------------------------------------------------------- */
  /* Scroll reveal                                                          */
  /* ---------------------------------------------------------------------- */
  function initReveal() {
    var items = $$('[data-reveal]');
    if (!items.length) return;

    $$('[data-stagger]').forEach(function (group) {
      var children = Array.prototype.filter.call(group.children, function (child) {
        return child.hasAttribute('data-reveal');
      });
      children.forEach(function (child, index) {
        if (!child.hasAttribute('data-reveal-delay')) {
          child.style.setProperty('--reveal-delay', index * 70 + 'ms');
        }
      });
    });

    items.forEach(function (el) {
      if (el.hasAttribute('data-reveal-delay')) {
        var raw = parseFloat(el.getAttribute('data-reveal-delay'));
        if (!isNaN(raw)) el.style.setProperty('--reveal-delay', raw + 'ms');
      }
    });

    var showAll = function () {
      items.forEach(function (el) { el.classList.add('is-visible'); });
    };

    if (reduceMotion.matches || !('IntersectionObserver' in window)) {
      showAll();
      return;
    }

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.07, rootMargin: '0px 0px -6% 0px' });

    items.forEach(function (el) { observer.observe(el); });

    var onReduceChange = function (event) {
      if (event.matches) {
        observer.disconnect();
        showAll();
      }
    };
    if (reduceMotion.addEventListener) reduceMotion.addEventListener('change', onReduceChange);
    else if (reduceMotion.addListener) reduceMotion.addListener(onReduceChange);
  }

  /* ---------------------------------------------------------------------- */
  /* Animated counters                                                      */
  /* ---------------------------------------------------------------------- */
  function initCounters() {
    var items = $$('[data-count]');
    if (!items.length) return;

    function draw(el, value) {
      var prefix = el.dataset.countPrefix || '';
      var suffix = el.dataset.countSuffix || '';
      var decimals = parseInt(el.dataset.countDecimals || '0', 10);
      var text;
      if (decimals > 0) text = value.toFixed(decimals).replace('.', ',');
      else text = Math.round(value).toLocaleString('ru-RU');
      el.textContent = prefix + text + suffix;
    }

    function animate(el) {
      if (el.dataset.counted === 'true') return;
      el.dataset.counted = 'true';
      var target = parseFloat(el.dataset.count);
      if (isNaN(target)) return;
      if (reduceMotion.matches) { draw(el, target); return; }
      var duration = parseInt(el.dataset.countDuration || '1400', 10);
      var start = null;
      function frame(now) {
        if (start === null) start = now;
        var t = Math.min(1, (now - start) / duration);
        var eased = 1 - Math.pow(1 - t, 4);
        draw(el, target * eased);
        if (t < 1) window.requestAnimationFrame(frame);
        else draw(el, target);
      }
      window.requestAnimationFrame(frame);
    }

    if (!('IntersectionObserver' in window)) {
      items.forEach(function (el) {
        var target = parseFloat(el.dataset.count);
        if (!isNaN(target)) draw(el, target);
      });
      return;
    }

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        animate(entry.target);
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.45 });

    items.forEach(function (el) { observer.observe(el); });
  }

  /* ---------------------------------------------------------------------- */
  /* Case dialog                                                            */
  /* ---------------------------------------------------------------------- */
  var ICONS = {
    pdf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0-4-4m4 4 4-4"/><path d="M5 20h14"/></svg>',
    github: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/></svg>',
    video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 5.5v13l10-6.5-10-6.5Z"/><circle cx="12" cy="12" r="9.2"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.1.1l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1"/><path d="M14 11a5 5 0 0 0-7.1-.1l-2 2A5 5 0 0 0 12 20l1.1-1.1"/></svg>',
  };

  var CLOSE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

  function renderLink(link) {
    var kind = link.kind || 'link';
    var href = /^(?:https?:|mailto:|tel:|#)/i.test(link.href) ? link.href : siteUrl(link.href);
    var attrs = '';
    if (kind === 'pdf') attrs = ' download';
    else if (/^https?:/i.test(href) || kind === 'video') attrs = ' target="_blank" rel="noopener noreferrer"';
    return '<a class="case-item__link case-item__link--' + escapeHtml(kind) + '" href="' + escapeHtml(href) + '"' + attrs + '>' +
      (ICONS[kind] || ICONS.link) + '<span>' + escapeHtml(link.label) + '</span></a>';
  }

  function renderCaseItem(item, index) {
    var images = (item.images || []).map(function (image) {
      var src = assetUrl(image.src);
      var alt = image.alt || '';
      var caption = image.caption ? '<figcaption>' + escapeHtml(image.caption) + '</figcaption>' : '';
      return '<figure class="case-item__figure">' +
        '<a class="case-item__shot" href="' + escapeHtml(src) + '" target="_blank" rel="noopener noreferrer" aria-label="Открыть изображение в новой вкладке: ' + escapeHtml(alt) + '">' +
          '<img src="' + escapeHtml(src) + '" alt="' + escapeHtml(alt) + '" loading="lazy" decoding="async">' +
        '</a>' + caption + '</figure>';
    }).join('');

    var bullets = item.bullets && item.bullets.length
      ? '<ul class="case-item__bullets">' + item.bullets.map(function (b) { return '<li>' + escapeHtml(b) + '</li>'; }).join('') + '</ul>'
      : '';
    var links = item.links && item.links.length
      ? '<div class="case-item__links">' + item.links.map(renderLink).join('') + '</div>'
      : '';
    var gallery = images ? '<div class="case-item__gallery">' + images + '</div>' : '';

    return '<section class="case-item" aria-labelledby="case-item-' + index + '">' +
      '<header class="case-item__head">' +
        '<span class="case-item__num" aria-hidden="true">' + String(index + 1).padStart(2, '0') + '</span>' +
        '<div><h3 class="case-item__title" id="case-item-' + index + '">' + escapeHtml(item.title) + '</h3>' +
        (item.meta ? '<p class="case-item__item-meta">' + escapeHtml(item.meta) + '</p>' : '') +
        '</div>' +
      '</header>' +
      '<div class="case-item__content">' +
        (item.text ? '<p class="case-item__text">' + escapeHtml(item.text) + '</p>' : '') +
        bullets + gallery + links +
      '</div>' +
    '</section>';
  }

  function buildCaseDialog(data) {
    var tags = (data.tags || []).map(function (tag) {
      return '<span class="case-dialog__tag">' + escapeHtml(tag) + '</span>';
    }).join('');
    var items = (data.items || []).map(renderCaseItem).join('');
    var subject = 'Задача по АСУ ТП' + (data.cardTitle ? ' — ' + data.cardTitle : '');
    var dialog = doc.createElement('dialog');
    dialog.className = 'case-dialog';
    dialog.id = 'case-dialog';
    dialog.setAttribute('aria-labelledby', 'case-dialog-title');
    dialog.dataset.media = data.media || 'screens';
    dialog.innerHTML =
      '<article class="case-dialog__panel">' +
        '<header class="case-dialog__top">' +
          '<p class="case-dialog__eyebrow">' +
            '<span>Кейс ' + escapeHtml(data.num) + ' / ' + String(CASES.length).padStart(2, '0') + '</span>' +
            '<span class="case-dialog__eyebrow-dot" aria-hidden="true"></span>' +
            '<span>' + escapeHtml(data.kicker) + '</span>' +
          '</p>' +
          '<button class="case-dialog__close" type="button" data-dialog-close aria-label="Закрыть кейс">' + CLOSE_ICON + '</button>' +
        '</header>' +
        '<div class="case-dialog__scroll">' +
          '<div class="case-dialog__intro">' +
            (data.meta ? '<p class="case-dialog__meta">' + escapeHtml(data.meta) + '</p>' : '') +
            '<h2 class="case-dialog__title" id="case-dialog-title">' + escapeHtml(data.cardTitle) + '</h2>' +
            '<p class="case-dialog__lead">' + escapeHtml(data.intro || data.summary || '') + '</p>' +
            (tags ? '<div class="case-dialog__tags">' + tags + '</div>' : '') +
          '</div>' +
          '<div class="case-dialog__items">' + items + '</div>' +
          '<footer class="case-dialog__footer">' +
            '<div class="case-dialog__footer-copy">' +
              '<span class="case-dialog__footer-label">Есть похожая задача?</span>' +
              '<a class="case-dialog__mail" href="mailto:' + escapeHtml(EMAIL) + '?subject=' + encodeURIComponent(subject) + '">' + escapeHtml(EMAIL) + '</a>' +
            '</div>' +
            '<button class="case-dialog__done" type="button" data-dialog-close>Закрыть кейс</button>' +
          '</footer>' +
        '</div>' +
      '</article>';
    return dialog;
  }

  function initDialogs() {
    var dialog = null;
    var lastTrigger = null;

    function onClose() {
      html.classList.remove('dialog-open');
      try {
        var url = new URL(window.location.href);
        if (url.searchParams.has('case')) {
          url.searchParams.delete('case');
          window.history.replaceState(null, '', url.pathname + url.search + url.hash);
        }
      } catch (err) { /* file:// or older browser — not critical */ }
    }

    function openCase(id, trigger) {
      var data = CASES.filter(function (c) { return c.id === id; })[0];
      if (!data) return;
      closeMenu();
      if (trigger) lastTrigger = trigger;
      if (!dialog || !doc.body.contains(dialog)) {
        dialog = buildCaseDialog(data);
        doc.body.appendChild(dialog);
        dialog.addEventListener('click', function (event) {
          if (event.target === dialog) { closeCase(); return; }
          if (event.target.closest('[data-dialog-close]')) closeCase();
        });
        dialog.addEventListener('close', onClose);
      } else {
        var fresh = buildCaseDialog(data);
        dialog.replaceWith(fresh);
        dialog = fresh;
        dialog.addEventListener('click', function (event) {
          if (event.target === dialog) { closeCase(); return; }
          if (event.target.closest('[data-dialog-close]')) closeCase();
        });
        dialog.addEventListener('close', onClose);
      }
      html.classList.add('dialog-open');
      dialog.showModal();
      var scroller = $('.case-dialog__scroll', dialog);
      if (scroller) scroller.scrollTop = 0;
    }

    function closeCase() {
      if (dialog && dialog.open) dialog.close();
    }

    doc.addEventListener('click', function (event) {
      var trigger = event.target.closest('[data-case]');
      if (!trigger) return;
      event.preventDefault();
      openCase(trigger.getAttribute('data-case'), trigger);
    });

    // Deep link for reviewing a specific case: ?case=hmi
    try {
      var requested = new URLSearchParams(window.location.search).get('case');
      if (requested && CASES.some(function (c) { return c.id === requested; })) {
        window.requestAnimationFrame(function () { openCase(requested, null); });
      }
    } catch (err) { /* ignore */ }
  }

  /* ---------------------------------------------------------------------- */
  /* Small utilities                                                        */
  /* ---------------------------------------------------------------------- */
  function initCopy() {
    var buttons = $$('[data-copy-email]');
    if (!buttons.length) return;
    var status = $('[data-copy-status]');

    function fallbackCopy(text) {
      var area = doc.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.top = '-1000px';
      area.style.opacity = '0';
      doc.body.appendChild(area);
      area.select();
      var ok = false;
      try { ok = doc.execCommand('copy'); } catch (err) { ok = false; }
      area.remove();
      return ok;
    }

    buttons.forEach(function (button) {
      var timer = null;
      button.addEventListener('click', function () {
        var email = button.getAttribute('data-copy-email') || EMAIL;
        var label = $('[data-copy-label]', button);
        if (!label) label = button;
        var originalLabel = button.dataset.copyOriginal || label.textContent;
        button.dataset.copyOriginal = originalLabel;

        function finish(ok) {
          if (timer) window.clearTimeout(timer);
          button.classList.toggle('is-copied', ok);
          label.textContent = ok ? 'Скопировано' : 'Не удалось скопировать';
          if (status) status.textContent = ok ? 'Email скопирован в буфер обмена' : 'Не удалось скопировать email';
          timer = window.setTimeout(function () {
            button.classList.remove('is-copied');
            label.textContent = originalLabel;
            if (status) status.textContent = '';
          }, 2200);
        }

        function runFallback() { finish(fallbackCopy(email)); }

        if (navigator.clipboard && window.isSecureContext) {
          navigator.clipboard.writeText(email).then(function () { finish(true); }, runFallback);
        } else {
          runFallback();
        }
      });
    });
  }

  function initYear() {
    $$('[data-year]').forEach(function (el) { el.textContent = String(new Date().getFullYear()); });
  }

  function initNavActive() {
    var nav = $('[data-nav]');
    if (!nav) return;
    var links = $$('a[href^="#"]', nav).filter(function (a) { return a.getAttribute('href').length > 1; });
    if (!links.length) return;
    var entries = links.map(function (link) {
      var id = link.getAttribute('href').slice(1);
      var section = doc.getElementById(id);
      return section ? { link: link, section: section } : null;
    }).filter(Boolean);
    if (!entries.length) return;

    var ticking = false;
    function update() {
      ticking = false;
      var line = window.innerHeight * 0.38;
      var current = null;
      entries.forEach(function (entry) {
        if (entry.section.getBoundingClientRect().top <= line) current = entry;
      });
      entries.forEach(function (entry) {
        var active = entry === current;
        entry.link.classList.toggle('is-active', active);
        if (active) entry.link.setAttribute('aria-current', 'location');
        else entry.link.removeAttribute('aria-current');
      });
    }
    function request() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    }
    window.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', request, { passive: true });
    update();
  }

  function initExternalLinks() {
    $$('a[href^="http"]').forEach(function (link) {
      try {
        var url = new URL(link.href, window.location.href);
        if (url.origin !== window.location.origin) {
          link.setAttribute('target', '_blank');
          link.setAttribute('rel', 'noopener noreferrer');
        }
      } catch (err) { /* ignore */ }
    });
  }

  function initToTop() {
    $$('[data-to-top]').forEach(function (button) {
      button.addEventListener('click', function (event) {
        if (button.tagName === 'A' && button.getAttribute('href') !== '#') return;
        event.preventDefault();
        window.scrollTo({ top: 0, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
      });
    });
  }

  function initDock() {
    var current = html.dataset.concept;
    if (!current) return;
    var concepts = [
      { id: 'dispatch', letter: 'A', name: 'Диспетчерская', aria: 'Концепт A — Диспетчерская' },
      { id: 'blueprint', letter: 'B', name: 'Чертёж', aria: 'Концепт B — Инженерный чертёж' },
      { id: 'signal', letter: 'C', name: 'Сигнал', aria: 'Концепт C — Промышленный сигнал' },
    ];
    var nav = doc.createElement('nav');
    nav.className = 'proto-dock';
    nav.setAttribute('aria-label', 'Концепты редизайна');
    nav.innerHTML =
      '<a class="proto-dock__link proto-dock__all" href="' + escapeHtml(root + 'concepts/') + '" aria-label="Все концепты — сравнение" title="Все концепты">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/></svg>' +
        '<span class="proto-dock__name">Концепты</span>' +
      '</a>' +
      '<span class="proto-dock__divider" aria-hidden="true"></span>' +
      concepts.map(function (concept) {
        var isCurrent = concept.id === current;
        return '<a class="proto-dock__link" data-dock="' + concept.id + '" href="' + escapeHtml(root + 'concepts/' + concept.id + '/') + '"' +
          (isCurrent ? ' aria-current="page"' : '') + '>' +
          '<span class="proto-dock__letter">' + concept.letter + '</span>' +
          '<span class="proto-dock__name">' + escapeHtml(concept.name) + '</span></a>';
      }).join('');
    doc.body.appendChild(nav);

    // На узких экранах не закрываем доком первый экран: показываем переключатель
    // после того, как посетитель прокрутил hero.
    var mobileQuery = window.matchMedia('(max-width: 760px)');
    var syncDockVisibility = function () {
      if (!mobileQuery.matches) {
        nav.classList.remove('is-tucked');
        return;
      }
      nav.classList.toggle('is-tucked', window.scrollY < window.innerHeight * 0.72);
    };
    window.addEventListener('scroll', syncDockVisibility, { passive: true });
    window.addEventListener('resize', syncDockVisibility, { passive: true });
    if (mobileQuery.addEventListener) mobileQuery.addEventListener('change', syncDockVisibility);
    else if (mobileQuery.addListener) mobileQuery.addListener(syncDockVisibility);
    syncDockVisibility();
  }

  function initLoaded() {
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () { html.classList.add('is-loaded'); });
    });
  }

  function init() {
    initLoaded();
    initDock();
    initMenu();
    initHeader();
    initProgress();
    initReveal();
    initCounters();
    initDialogs();
    initCopy();
    initYear();
    initNavActive();
    initExternalLinks();
    initToTop();
  }

  window.SiteCore = {
    root: root,
    asset: assetUrl,
    siteUrl: siteUrl,
    email: EMAIL,
    closeMenu: function () { closeMenu(); },
  };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
