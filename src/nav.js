import { initNavTracking } from './utils/navTracking';
import { disableScroll, enableScroll } from './utils/scroll';

function navDropdowns() {
  var $triggers = $('[data-dropdown-trigger]');
  var $dropdowns = $('[data-dropdown-target]');
  var $navDropdowns = $('.nav-dropdowns');
  var $plainNavItems = $('[data-nav-item]:not([data-dropdown-trigger])'); // plain items
  var activeKey = null;
  var isOpen = false;

  // Optimize renders one nav per variation (hidden ones are display:none), so measure the rendered copy.
  function rendered($els) {
    return $els.filter(function () {
      return this.getClientRects().length > 0;
    });
  }

  // The panel inside the rendered nav copy (panels themselves are display:none until opened).
  function panelFor(key) {
    var sel = '[data-dropdown-target="' + key + '"]';
    var $p = rendered($navDropdowns).find(sel);
    return $p.length ? $p.first() : $(sel).first();
  }

  // -- A11y: set ARIA attributes on triggers and panels --
  $triggers.each(function () {
    var $t = $(this);
    var key = $t.data('dropdown-trigger');
    $t.attr({
      'aria-expanded': 'false',
      'aria-haspopup': 'true',
    });
    // Link trigger to its panel via aria-controls; Optimize copies need unique ids.
    $('[data-dropdown-target="' + key + '"]').each(function (i) {
      if (!this.id) this.id = 'nav-dropdown-' + key + (i ? '-' + i : '');
    });
    var $panel = panelFor(key);
    if ($panel.length) $t.attr('aria-controls', $panel[0].id);
  });

  $dropdowns.attr('role', 'region');

  gsap.set($navDropdowns, { opacity: 0 });

  function getTargetX($trigger, $target) {
    var box = rendered($navDropdowns)[0] || $navDropdowns[0];
    var panel = $target[0];
    var emSize = parseFloat(getComputedStyle(box).fontSize);
    var offset = 1.5 * emSize;
    var triggerLeft = $trigger[0].getBoundingClientRect().left;
    // Untransformed left of the box itself; its parent may be display:contents (rect 0).
    var parentLeft = box.getBoundingClientRect().left - (gsap.getProperty(box, 'x') || 0);
    var targetX = triggerLeft - parentLeft - offset;
    var dropdownWidth = panel.getBoundingClientRect().width;
    var viewportWidth = window.innerWidth;
    var parentLeftAbs = parentLeft;
    var minX = offset;
    var maxX = viewportWidth - parentLeftAbs - dropdownWidth - offset;
    return Math.min(Math.max(targetX, minX), maxX);
  }

  function openDropdown(key, $trigger) {
    if (activeKey === key) return;
    activeKey = key;

    var $target = $('[data-dropdown-target="' + key + '"]');
    var targetX = getTargetX($trigger, panelFor(key));

    // Update ARIA states
    $triggers.attr('aria-expanded', 'false');
    $trigger.attr('aria-expanded', 'true');

    $triggers.removeClass('is-active');
    $trigger.addClass('is-active');

    if (!isOpen) {
      isOpen = true;
      // Hide all panels BEFORE making container visible
      $dropdowns.removeClass('is-active');
      $target.addClass('is-active');
      gsap.set($navDropdowns, { x: targetX, opacity: 0 });
      $navDropdowns.addClass('is-active');
      gsap.to($navDropdowns, { opacity: 1, duration: 0.25, ease: 'power2.out' });
    } else {
      // Swap panels only after a brief delay so opacity tween stays clean
      gsap.to($navDropdowns, {
        x: targetX,
        duration: 0.2,
        ease: 'power2.out',
        onStart: function () {
          $dropdowns.removeClass('is-active');
          $target.addClass('is-active');
        },
      });
    }
  }

  function closeAll() {
    if (!isOpen) return;
    activeKey = null;
    isOpen = false;
    // Reset ARIA states
    $triggers.attr('aria-expanded', 'false');
    gsap.killTweensOf($navDropdowns);
    gsap.to($navDropdowns, {
      opacity: 0,
      duration: 0.2,
      ease: 'power2.in',
      onComplete: function () {
        $dropdowns.removeClass('is-active');
        $navDropdowns.removeClass('is-active');
        $triggers.removeClass('is-active');
      },
    });
  }

  if ($(window).width() >= 991) {
    // Hover intent — only open if the cursor stays on the trigger for a beat.
    // When the nav is already open, skip the delay so switching feels instant.
    var HOVER_INTENT_DELAY = 120;
    var hoverIntentTimer = null;

    var clearHoverIntent = function () {
      if (hoverIntentTimer) {
        clearTimeout(hoverIntentTimer);
        hoverIntentTimer = null;
      }
    };

    $triggers.on('mouseenter', function () {
      var $t = $(this);
      var key = $t.data('dropdown-trigger');
      clearHoverIntent();
      if (isOpen) {
        // Already showing a dropdown — switch immediately
        openDropdown(key, $t);
      } else {
        hoverIntentTimer = setTimeout(function () {
          // Only open if cursor is still on this trigger
          if ($t.is(':hover')) openDropdown(key, $t);
        }, HOVER_INTENT_DELAY);
      }
    });

    $triggers.on('mouseleave', function () {
      clearHoverIntent();
    });

    // -- A11y: keyboard support for dropdown triggers --
    $triggers.on('keydown', function (e) {
      var $t = $(this);
      var key = $t.data('dropdown-trigger');

      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (activeKey === key) {
          closeAll();
          $t.focus();
        } else {
          openDropdown(key, $t);
          // Move focus into the opened panel's first focusable element
          var $panel = panelFor(key);
          var $firstFocusable = $panel.find('a, button, input, [tabindex]:not([tabindex="-1"])').first();
          if ($firstFocusable.length) {
            $firstFocusable.focus();
          }
        }
      }

      if (e.key === 'Escape') {
        if (isOpen) {
          closeAll();
          $t.focus();
        }
      }

      // Arrow keys to move between triggers
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        var $shown = rendered($triggers);
        var idx = $shown.index($t);
        var next =
          e.key === 'ArrowRight'
            ? (idx + 1) % $shown.length
            : (idx - 1 + $shown.length) % $shown.length;
        $shown.eq(next).focus();
      }
    });

    // -- A11y: Escape key while focus is inside a dropdown panel --
    $navDropdowns.on('keydown', function (e) {
      if (e.key === 'Escape' && isOpen) {
        var $activeTrigger = rendered($triggers).filter('[data-dropdown-trigger="' + activeKey + '"]');
        closeAll();
        $activeTrigger.focus();
      }
    });

    // -- A11y: close when focus leaves the entire nav area --
    $('.nav-box').on('focusout', function (e) {
      // relatedTarget is the element receiving focus — if it's outside .nav-box, close
      if (!e.relatedTarget || !$(e.relatedTarget).closest('.nav-box').length) {
        closeAll();
      }
    });

    // Plain nav items (no dropdown) close the menu
    $plainNavItems.on('mouseenter', function () {
      clearHoverIntent();
      closeAll();
    });

    $('.nav-box').on('mouseleave', function () {
      clearHoverIntent();
      closeAll();
    });
  }
}

function responsiveNav() {
  // nav-menu.js
  const NavMenu = (() => {
    const BREAKPOINT = 992;

    let $nav, $trigger, $menu;
    let isOpen = false;
    let isAnimating = false;
    let tl = null;

    const isMobile = () => window.innerWidth < BREAKPOINT;
    const getItems = () => $menu.find('.nav-links > li, .nav-menu-cta');

    const clearGsapStyles = () => {
      gsap.set([$menu[0], ...getItems()], { clearProps: 'all' });
    };

    const buildTimeline = () => {
      if (tl) tl.kill();

      tl = gsap.timeline({
        paused: true,
        defaults: { ease: 'power3.inOut' },
        onStart: () => {
          isAnimating = true;
        },
        onComplete: () => {
          isAnimating = false;
        },
        onReverseComplete: () => {
          isAnimating = false;
          gsap.set($menu[0], { display: 'none' });
          // Reopen in the base state: collapse any submenu left open (hidden, so no visible animation)
          $menu.find('[data-accordion-status="active"]').attr('data-accordion-status', 'not-active');
        },
      });

      tl.set($menu[0], { display: 'flex' })
        .from($menu[0], { duration: 0.4, opacity: 0, y: -8 })
        .from(getItems(), { duration: 0.35, opacity: 0, y: 10, stagger: 0.05 }, '-=0.2');
    };

    const open = () => {
      isOpen = true;
      disableScroll();
      $nav.attr('data-nav-status', 'open');
      $trigger.attr('aria-expanded', 'true');
      // Move focus to first focusable item inside menu — preserve isAnimating reset
      tl.eventCallback('onComplete', () => {
        isAnimating = false;
        var $first = $menu.find('a, button, input, [tabindex]:not([tabindex="-1"])').first();
        if ($first.length) $first.focus();
      });
      tl.play();
    };

    const close = () => {
      isOpen = false;
      enableScroll();
      $nav.attr('data-nav-status', 'closed');
      $trigger.attr('aria-expanded', 'false');
      tl.reverse();
      $trigger.focus();
    };

    const reset = () => {
      isOpen = false;
      isAnimating = false;
      enableScroll();
      $nav.removeAttr('data-nav-status');
      if (tl) {
        tl.kill();
        tl = null;
      }
      clearGsapStyles();
    };

    const init = () => {
      $nav = $('nav.nav');
      $trigger = $('[data-nav-menu="trigger"]');
      $menu = $('.nav-menu');

      if (!$trigger.length || !$menu.length) return;

      // A11y: ARIA for mobile hamburger menu
      $trigger.attr({
        'aria-expanded': 'false',
        'aria-label': 'Menu',
      });
      if (!$menu.attr('id')) $menu.attr('id', 'nav-mobile-menu');
      $trigger.attr('aria-controls', $menu.attr('id'));

      // Only build timeline if we start on mobile
      if (isMobile()) buildTimeline();

      // A11y: Escape key closes mobile menu, wherever focus is (clicking empty menu space drops it to body)
      $(document).on('keydown', (e) => {
        if (e.key === 'Escape' && isOpen && !isAnimating) {
          close();
        }
      });

      $trigger.on('click', () => {
        if (!isMobile()) return;
        if (isAnimating) return;
        // Lazily build timeline if it was never created (e.g. resized to mobile)
        if (!tl) buildTimeline();
        isOpen ? close() : open();
      });

      let prevWidth = window.innerWidth;
      $(window).on('resize', () => {
        const currentWidth = window.innerWidth;
        if (currentWidth === prevWidth) return;
        prevWidth = currentWidth;
        if (currentWidth >= BREAKPOINT) reset();
      });
    };

    return { init };
  })();

  NavMenu.init();
}

export function initNav() {
  navDropdowns();
  responsiveNav();
  initNavTracking();
}
