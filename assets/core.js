/* ==========================================================================
   Shared interactions основного сайта.
   No dependencies. Everything is progressive enhancement.
   HTML contract (all optional except the script itself):
     <html data-root="./">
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

    /* Флаг для аварийного дубля в index.html: если core.js не загрузится или
       упадёт до этого места, переключатель меню всё равно заработает. */
    window.__siteMenuBound = true;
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
      var wide = image.wide ? ' case-item__figure--wide' : '';
      var wideShot = image.wide ? ' case-item__shot--landscape' : '';
      return '<figure class="case-item__figure' + wide + '">' +
        '<a class="case-item__shot' + wideShot + '" href="' + escapeHtml(src) + '" target="_blank" rel="noopener noreferrer" data-gallery-shot aria-haspopup="dialog" aria-label="Открыть изображение в галерее: ' + escapeHtml(alt) + '">' +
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
    dialog.dataset.caseId = data.id;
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
  /* Попап «Открытые проекты»: карточка в подразделе 05 открывает окно      */
  /* с четырьмя GitHub-проектами; разметка окна статична в index.html.      */
  /* ---------------------------------------------------------------------- */
  function initProjects() {
    var dialog = $('#projects-dialog');
    var openers = $$('[data-projects-open]');
    if (!dialog || !openers.length || typeof dialog.showModal !== 'function') return;
    var lastTrigger = null;

    function openProjects(trigger) {
      lastTrigger = trigger || null;
      closeMenu();
      html.classList.add('dialog-open');
      if (!dialog.open) dialog.showModal();
      var scroller = $('.case-dialog__scroll', dialog);
      if (scroller) scroller.scrollTop = 0;
    }

    function closeProjects() {
      if (dialog.open) dialog.close();
    }

    openers.forEach(function (opener) {
      opener.addEventListener('click', function (event) {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        openProjects(opener);
      });
    });

    dialog.addEventListener('click', function (event) {
      if (event.target === dialog) { closeProjects(); return; }
      if (event.target.closest('[data-projects-close]')) closeProjects();
    });

    dialog.addEventListener('close', function () {
      html.classList.remove('dialog-open');
      try {
        var url = new URL(window.location.href);
        if (url.searchParams.has('projects')) {
          url.searchParams.delete('projects');
          window.history.replaceState(null, '', url.pathname + url.search + url.hash);
        }
      } catch (err) { /* ignore */ }
      if (lastTrigger && doc.body.contains(lastTrigger)) {
        try { lastTrigger.focus({ preventScroll: true }); } catch (err) { lastTrigger.focus(); }
      }
    });

    // Прямая ссылка на попап: ?projects=1
    try {
      if (new URLSearchParams(window.location.search).has('projects')) {
        window.requestAnimationFrame(function () { openProjects(null); });
      }
    } catch (err) { /* ignore */ }
  }

  /* ---------------------------------------------------------------------- */
  /* Gallery: все изображения кейса в модальном окне с листанием           */
  /* ---------------------------------------------------------------------- */
  function initGallery() {
    var PREV_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M15 5l-7 7 7 7"/></svg>';
    var NEXT_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M9 5l7 7-7 7"/></svg>';

    var dialog = null;
    var parts = null;
    var trigger = null;
    var slides = [];
    var index = 0;
    var activeThumb = null;

    function pad2(value) { return value < 10 ? '0' + value : String(value); }

    function slidesFor(id) {
      var data = CASES.filter(function (c) { return c.id === id; })[0];
      var out = [];
      if (!data) return { data: null, slides: out };
      (data.items || []).forEach(function (item) {
        (item.images || []).forEach(function (img) {
          if (!img || !img.src) return;
          out.push({
            src: assetUrl(img.src),
            alt: img.alt || item.title || data.cardTitle || '',
            item: item.title || '',
            caption: img.caption || ''
          });
        });
      });
      return { data: data, slides: out };
    }

    // Галерея открывается только из диалога кейса: по клику на любое изображение внутри попапа.
    doc.addEventListener('click', function (event) {
      var shot = event.target.closest('.case-dialog[open] .case-item__shot');
      if (!shot) return;
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      var caseDialog = shot.closest('.case-dialog[open]');
      var info = slidesFor(caseDialog.getAttribute('data-case-id'));
      if (!info.data || !info.slides.length) return;
      var shots = $$('.case-item__shot', caseDialog);
      var startAt = shots.indexOf(shot);
      event.preventDefault();
      openGallery(shot, info, startAt < 0 ? 0 : startAt);
    });

    function buildDialog() {
      var dlg = doc.createElement('dialog');
      dlg.className = 'gallery-dialog';
      dlg.id = 'gallery-dialog';
      dlg.setAttribute('aria-labelledby', 'gallery-dialog-title');
      dlg.innerHTML =
        '<div class="gallery__shell">' +
          '<header class="gallery__top">' +
            '<div class="gallery__intro">' +
              '<p class="gallery__eyebrow"><span data-gallery-eyebrow></span><span class="gallery__eyebrow-dot" aria-hidden="true"></span><span>Галерея изображений</span></p>' +
              '<h2 class="gallery__title" id="gallery-dialog-title" data-gallery-title></h2>' +
            '</div>' +
            '<div class="gallery__tools">' +
              '<p class="gallery__counter" role="status" aria-live="polite" aria-atomic="true"><span class="sr-only">Изображение </span><span class="gallery__counter-current" data-gallery-current>01</span><span class="gallery__counter-sep" aria-hidden="true">&nbsp;/&nbsp;</span><span class="sr-only">из </span><span class="gallery__counter-total" data-gallery-total>01</span></p>' +
              '<button class="gallery__close" type="button" data-gallery-close aria-label="Закрыть галерею">' + CLOSE_ICON + '</button>' +
            '</div>' +
          '</header>' +
          '<div class="gallery__stage">' +
            '<button class="gallery__nav gallery__nav--prev" type="button" data-gallery-prev aria-label="Предыдущее изображение">' + PREV_ICON + '</button>' +
            '<figure class="gallery__figure">' +
              '<div class="gallery__view"><img class="gallery__img" data-gallery-img alt="" decoding="async"></div>' +
              '<figcaption class="gallery__caption">' +
                '<span class="gallery__caption-text" data-gallery-caption></span>' +
                '<span class="gallery__item" data-gallery-item></span>' +
              '</figcaption>' +
            '</figure>' +
            '<button class="gallery__nav gallery__nav--next" type="button" data-gallery-next aria-label="Следующее изображение">' + NEXT_ICON + '</button>' +
          '</div>' +
          '<footer class="gallery__bottom">' +
            '<nav class="gallery__thumbs" data-gallery-thumbs aria-label="Все изображения галереи"></nav>' +
            '<p class="gallery__hint" aria-hidden="true"><span class="gallery__key">←</span><span class="gallery__key">→</span> листать <span class="gallery__hint-sep">·</span> <span class="gallery__key">Esc</span> закрыть</p>' +
          '</footer>' +
        '</div>';
      parts = {
        title: $('[data-gallery-title]', dlg),
        eyebrow: $('[data-gallery-eyebrow]', dlg),
        current: $('[data-gallery-current]', dlg),
        total: $('[data-gallery-total]', dlg),
        img: $('[data-gallery-img]', dlg),
        item: $('[data-gallery-item]', dlg),
        caption: $('[data-gallery-caption]', dlg),
        thumbs: $('[data-gallery-thumbs]', dlg),
        hint: $('.gallery__hint', dlg)
      };

      dlg.addEventListener('click', function (event) {
        if (event.target === dlg) { dlg.close(); return; }
        if (event.target.closest('[data-gallery-close]')) { dlg.close(); return; }
        if (event.target.closest('[data-gallery-prev]')) { go(index - 1); return; }
        if (event.target.closest('[data-gallery-next]')) { go(index + 1); return; }
        var thumb = event.target.closest('[data-gallery-index]');
        if (thumb) {
          go(parseInt(thumb.getAttribute('data-gallery-index'), 10));
          thumb.focus();
        }
      });

      dlg.addEventListener('keydown', function (event) {
        if (!dlg.open) return;
        if (event.key === 'ArrowLeft') { event.preventDefault(); go(index - 1); }
        else if (event.key === 'ArrowRight') { event.preventDefault(); go(index + 1); }
        else if (event.key === 'Home') { event.preventDefault(); go(0); }
        else if (event.key === 'End') { event.preventDefault(); go(slides.length - 1); }
      });

      // Свайп по изображению на тач-экранах: влево — следующее, вправо — предыдущее
      var touchX = null;
      var touchY = null;
      dlg.addEventListener('touchstart', function (event) {
        touchX = null;
        if (event.touches.length !== 1 || event.target.closest('.gallery__thumbs')) return;
        touchX = event.touches[0].clientX;
        touchY = event.touches[0].clientY;
      }, { passive: true });
      dlg.addEventListener('touchend', function (event) {
        if (touchX === null || !event.changedTouches.length) return;
        var dx = event.changedTouches[0].clientX - touchX;
        var dy = event.changedTouches[0].clientY - touchY;
        touchX = null;
        if (Math.abs(dx) >= 44 && Math.abs(dx) > Math.abs(dy) * 1.4) go(index + (dx < 0 ? 1 : -1));
      }, { passive: true });

      dlg.addEventListener('close', function () {
        // Если галерея открыта поверх диалога кейса, блокировку прокрутки не снимаем:
        // она останется до закрытия самого диалога кейса.
        if (!doc.querySelector('.case-dialog[open]')) html.classList.remove('dialog-open');
        if (trigger && doc.body.contains(trigger)) {
          try { trigger.focus({ preventScroll: true }); } catch (err) { trigger.focus(); }
        }
      });

      return dlg;
    }

    function buildThumbs() {
      parts.thumbs.innerHTML = '';
      activeThumb = null;
      slides.forEach(function (slide, i) {
        var button = doc.createElement('button');
        button.type = 'button';
        button.className = 'gallery__thumb';
        button.setAttribute('data-gallery-index', i);
        button.setAttribute('aria-label', 'Показать изображение ' + (i + 1) + ' из ' + slides.length + ': ' + (slide.caption || slide.item || slide.alt));
        var thumbImg = doc.createElement('img');
        thumbImg.src = slide.src;
        thumbImg.alt = '';
        thumbImg.loading = 'lazy';
        thumbImg.decoding = 'async';
        button.appendChild(thumbImg);
        parts.thumbs.appendChild(button);
      });
    }

    function go(next) {
      if (!slides.length) return;
      index = ((next % slides.length) + slides.length) % slides.length;
      var slide = slides[index];

      parts.img.src = slide.src;
      parts.img.alt = slide.alt || '';
      parts.img.classList.remove('is-entering');
      void parts.img.offsetWidth;
      parts.img.classList.add('is-entering');
      parts.current.textContent = pad2(index + 1);
      parts.caption.textContent = slide.caption || '';
      parts.caption.hidden = !slide.caption;
      parts.item.textContent = slide.item || '';
      parts.item.hidden = !slide.item;

      activeThumb = null;
      $$('.gallery__thumb', parts.thumbs).forEach(function (thumb, i) {
        var on = i === index;
        thumb.classList.toggle('is-active', on);
        if (on) { thumb.setAttribute('aria-current', 'true'); activeThumb = thumb; }
        else thumb.removeAttribute('aria-current');
      });
      if (activeThumb && parts.thumbs.clientWidth) {
        var left = activeThumb.offsetLeft - (parts.thumbs.clientWidth - activeThumb.offsetWidth) / 2;
        var max = Math.max(0, parts.thumbs.scrollWidth - parts.thumbs.clientWidth);
        var target = Math.max(0, Math.min(max, left));
        if (typeof parts.thumbs.scrollTo === 'function') parts.thumbs.scrollTo({ left: target, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
        else parts.thumbs.scrollLeft = target;
      }

      // Подгружаем соседние кадры, чтобы листание было без задержки
      [index - 1, index + 1].forEach(function (i) {
        var neighbor = slides[(i + slides.length) % slides.length];
        if (neighbor && neighbor !== slide) { var preload = new Image(); preload.src = neighbor.src; }
      });
    }

    function openGallery(el, info, startAt) {
      trigger = el;
      slides = info.slides;
      if (!dialog) {
        dialog = buildDialog();
        doc.body.appendChild(dialog);
      }
      parts.title.textContent = info.data.cardTitle || '';
      parts.eyebrow.textContent = 'Кейс ' + info.data.num + ' / ' + pad2(CASES.length);
      parts.total.textContent = pad2(slides.length);
      buildThumbs();
      closeMenu();
      html.classList.add('dialog-open');
      if (!dialog.open) dialog.showModal();
      var first = typeof startAt === 'number' && startAt >= 0 ? startAt : 0;
      go(Math.min(first, slides.length - 1));
    }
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

  function initLoaded() {
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () { html.classList.add('is-loaded'); });
    });
  }

  function init() {
    initLoaded();
    initMenu();
    initHeader();
    initProgress();
    initReveal();
    initCounters();
    initDialogs();
    initProjects();
    initGallery();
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
