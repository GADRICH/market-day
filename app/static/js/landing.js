/**
 * bizplatform/app/static/js/landing.js
 *
 * Interaction layer for the marketing landing page.
 * Every effect here checks prefers-reduced-motion and degrades to a
 * static, still-legible state rather than skipping content.
 */

(function () {
  "use strict";

  var reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  var isTouch = window.matchMedia("(hover: none), (pointer: coarse)").matches;

  /* ────────────────────────────────────────────────────────────────────
     1. PAGE LOADER
     ──────────────────────────────────────────────────────────────────── */
  function initLoader() {
    var loader = document.getElementById("mkt-loader");
    if (!loader) return;
    var done = function () {
      loader.classList.add("is-done");
      setTimeout(function () {
        if (loader.parentNode) loader.parentNode.removeChild(loader);
      }, 650);
    };
    if (reduceMotion) {
      done();
      return;
    }
    window.setTimeout(done, 900);
  }

  /* ────────────────────────────────────────────────────────────────────
     2. SCROLL PROGRESS BAR + NAV SCROLLED STATE
     ──────────────────────────────────────────────────────────────────── */
  function initScrollChrome() {
    var bar = document.getElementById("mkt-scroll-progress");
    var nav = document.getElementById("mkt-nav");
    var ticking = false;

    function update() {
      var scrollTop = window.scrollY || document.documentElement.scrollTop;
      var max = document.documentElement.scrollHeight - window.innerHeight || 1;
      var pct = Math.min(100, Math.max(0, (scrollTop / max) * 100));
      if (bar) bar.style.width = pct + "%";
      if (nav) nav.classList.toggle("scrolled", scrollTop > 12);
      ticking = false;
    }

    window.addEventListener(
      "scroll",
      function () {
        if (!ticking) {
          window.requestAnimationFrame(update);
          ticking = true;
        }
      },
      { passive: true },
    );
    update();
  }

  /* ────────────────────────────────────────────────────────────────────
     3. CUSTOM CURSOR
     ──────────────────────────────────────────────────────────────────── */
  function initCursor() {
    if (isTouch) return;
    var dot = document.getElementById("mkt-cursor-dot");
    var ring = document.getElementById("mkt-cursor-ring");
    if (!dot || !ring) return;

    var mouseX = window.innerWidth / 2;
    var mouseY = window.innerHeight / 2;
    var ringX = mouseX;
    var ringY = mouseY;

    window.addEventListener("mousemove", function (e) {
      mouseX = e.clientX;
      mouseY = e.clientY;
      dot.style.transform =
        "translate(" + mouseX + "px," + mouseY + "px) translate(-50%,-50%)";
    });

    function loop() {
      ringX += (mouseX - ringX) * 0.18;
      ringY += (mouseY - ringY) * 0.18;
      ring.style.transform =
        "translate(" + ringX + "px," + ringY + "px) translate(-50%,-50%)";
      window.requestAnimationFrame(loop);
    }
    window.requestAnimationFrame(loop);

    var hoverables = document.querySelectorAll(
      "a, button, .mkt-tilt, .biz-tooltip, input, select, textarea",
    );
    hoverables.forEach(function (el) {
      el.addEventListener("mouseenter", function () {
        ring.classList.add("is-active");
      });
      el.addEventListener("mouseleave", function () {
        ring.classList.remove("is-active");
      });
    });

    document.body.style.cursor = "none";
  }

  /* ────────────────────────────────────────────────────────────────────
     4. MOBILE NAV TOGGLE
     ──────────────────────────────────────────────────────────────────── */
  function initMobileNav() {
    var toggle = document.getElementById("mkt-nav-toggle");
    var menu = document.getElementById("mkt-mobile-menu");
    if (!toggle || !menu) return;

    function close() {
      toggle.classList.remove("active");
      toggle.setAttribute("aria-expanded", "false");
      menu.classList.remove("open");
    }

    toggle.addEventListener("click", function () {
      var nowOpen = !menu.classList.contains("open");
      toggle.classList.toggle("active", nowOpen);
      toggle.setAttribute("aria-expanded", String(nowOpen));
      menu.classList.toggle("open", nowOpen);
    });

    menu.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", close);
    });
  }

  /* ────────────────────────────────────────────────────────────────────
     5. SCROLL REVEAL
     ──────────────────────────────────────────────────────────────────── */
  function initReveal() {
    var items = document.querySelectorAll(".mkt-reveal");
    if (!items.length) return;

    if (reduceMotion || !("IntersectionObserver" in window)) {
      items.forEach(function (el) {
        el.classList.add("mkt-reveal-visible");
      });
      return;
    }

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            var delay = parseInt(
              entry.target.getAttribute("data-reveal-delay") || "0",
              10,
            );
            setTimeout(function () {
              entry.target.classList.add("mkt-reveal-visible");
            }, delay);
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15, rootMargin: "0px 0px -40px 0px" },
    );

    items.forEach(function (el) {
      observer.observe(el);
    });
  }

  /* ────────────────────────────────────────────────────────────────────
     6. ANIMATED COUNTERS
     ──────────────────────────────────────────────────────────────────── */
  function easeOutExpo(t) {
    return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
  }

  function formatNumber(value, decimals) {
    var fixed = value.toFixed(decimals);
    var parts = fixed.split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return parts.join(".");
  }

  function animateCounter(el) {
    var target = parseFloat(el.getAttribute("data-count-to") || "0");
    var decimals = parseInt(el.getAttribute("data-decimals") || "0", 10);
    var prefix = el.getAttribute("data-prefix") || "";
    var suffix = el.getAttribute("data-suffix") || "";
    var duration = 1600;
    var start = null;

    if (reduceMotion) {
      el.textContent = prefix + formatNumber(target, decimals) + suffix;
      return;
    }

    function step(timestamp) {
      if (start === null) start = timestamp;
      var progress = Math.min((timestamp - start) / duration, 1);
      var eased = easeOutExpo(progress);
      el.textContent = prefix + formatNumber(target * eased, decimals) + suffix;
      if (progress < 1) {
        window.requestAnimationFrame(step);
      }
    }
    window.requestAnimationFrame(step);
  }

  function initCounters() {
    var counters = document.querySelectorAll("[data-count-to]");
    if (!counters.length) return;

    if (!("IntersectionObserver" in window)) {
      counters.forEach(animateCounter);
      return;
    }

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            animateCounter(entry.target);
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.4 },
    );

    counters.forEach(function (el) {
      observer.observe(el);
    });
  }

  /* ────────────────────────────────────────────────────────────────────
     7. LIVE TICKER SIMULATION — small periodic fluctuations
     ──────────────────────────────────────────────────────────────────── */
  function initTickerLife() {
    var ticker = document.getElementById("mkt-visual-ticker");
    if (!ticker || reduceMotion) return;
    var rows = Array.prototype.slice.call(
      ticker.querySelectorAll(".mkt-visual-row"),
    );
    if (!rows.length) return;

    function tick() {
      var row = rows[Math.floor(Math.random() * rows.length)];
      var valueEl = row.querySelector(".mkt-visual-value");
      var base = parseFloat(row.getAttribute("data-base") || "0");
      var drift = base * (0.01 + Math.random() * 0.04);
      var goingUp = Math.random() > 0.35;
      var newValue = Math.max(
        100,
        Math.round(base + (goingUp ? drift : -drift)),
      );

      row.setAttribute("data-base", String(newValue));
      valueEl.classList.toggle("up", goingUp);
      valueEl.classList.toggle("down", !goingUp);
      valueEl.textContent =
        (goingUp ? "+₦" : "-₦") + newValue.toLocaleString("en-NG");

      row.classList.remove("is-flashing");
      // restart animation
      void row.offsetWidth;
      row.classList.add("is-flashing");

      window.setTimeout(tick, 2600 + Math.random() * 2200);
    }

    window.setTimeout(tick, 3200);
  }

  /* ────────────────────────────────────────────────────────────────────
     8. MAGNETIC BUTTONS
     ──────────────────────────────────────────────────────────────────── */
  function initMagnetic() {
    if (isTouch || reduceMotion) return;
    var els = document.querySelectorAll(".mkt-magnetic");
    var strength = 0.25;
    var maxOffset = 10;

    els.forEach(function (el) {
      el.addEventListener("mousemove", function (e) {
        var rect = el.getBoundingClientRect();
        var x = e.clientX - rect.left - rect.width / 2;
        var y = e.clientY - rect.top - rect.height / 2;
        var dx = Math.max(-maxOffset, Math.min(maxOffset, x * strength));
        var dy = Math.max(-maxOffset, Math.min(maxOffset, y * strength));
        el.style.transform =
          "translate(" + dx + "px," + dy + "px) translateY(-2px)";
      });
      el.addEventListener("mouseleave", function () {
        el.style.transform = "";
      });
    });
  }

  /* ────────────────────────────────────────────────────────────────────
     9. 3D TILT CARDS (industry cards + hero ticker card)
     ──────────────────────────────────────────────────────────────────── */
  function attachTilt(el, maxTilt) {
    if (isTouch || reduceMotion) return;
    el.addEventListener("mousemove", function (e) {
      var rect = el.getBoundingClientRect();
      var px = (e.clientX - rect.left) / rect.width;
      var py = (e.clientY - rect.top) / rect.height;
      var rx = (py - 0.5) * -maxTilt;
      var ry = (px - 0.5) * maxTilt;
      el.style.transform =
        "perspective(900px) rotateX(" +
        rx.toFixed(2) +
        "deg) rotateY(" +
        ry.toFixed(2) +
        "deg) translateY(-4px)";
      el.style.setProperty("--mx", px * 100 + "%");
      el.style.setProperty("--my", py * 100 + "%");
    });
    el.addEventListener("mouseleave", function () {
      el.style.transform = "";
    });
  }

  function initTilt() {
    document.querySelectorAll(".mkt-tilt").forEach(function (el) {
      attachTilt(el, 8);
    });
    var visualCard = document.getElementById("mkt-visual-card");
    if (visualCard) attachTilt(visualCard, 6);
  }

  /* ────────────────────────────────────────────────────────────────────
     10. CAROUSEL — autoplay, controls, dots, swipe
     ──────────────────────────────────────────────────────────────────── */
  function initCarousel() {
    var carousel = document.getElementById("mkt-carousel");
    var track = document.getElementById("mkt-carousel-track");
    if (!carousel || !track) return;

    var slides = Array.prototype.slice.call(
      track.querySelectorAll(".mkt-carousel-slide"),
    );
    var dots = Array.prototype.slice.call(
      document.querySelectorAll(".mkt-carousel-dot"),
    );
    var prevBtn = carousel.querySelector(".mkt-carousel-prev");
    var nextBtn = carousel.querySelector(".mkt-carousel-next");
    if (!slides.length) return;

    var current = 0;
    var autoplayMs = 6000;
    var timer = null;

    function show(index) {
      current = (index + slides.length) % slides.length;
      slides.forEach(function (slide, i) {
        slide.classList.toggle("active", i === current);
      });
      dots.forEach(function (dot, i) {
        dot.classList.toggle("active", i === current);
        dot.setAttribute("aria-selected", String(i === current));
      });
    }

    function next() {
      show(current + 1);
    }
    function prev() {
      show(current - 1);
    }

    function startAutoplay() {
      if (reduceMotion) return;
      stopAutoplay();
      timer = window.setInterval(next, autoplayMs);
    }
    function stopAutoplay() {
      if (timer) window.clearInterval(timer);
      timer = null;
    }

    if (nextBtn)
      nextBtn.addEventListener("click", function () {
        next();
        startAutoplay();
      });
    if (prevBtn)
      prevBtn.addEventListener("click", function () {
        prev();
        startAutoplay();
      });
    dots.forEach(function (dot, i) {
      dot.addEventListener("click", function () {
        show(i);
        startAutoplay();
      });
    });

    carousel.addEventListener("mouseenter", stopAutoplay);
    carousel.addEventListener("mouseleave", startAutoplay);

    // touch swipe
    var touchStartX = null;
    track.addEventListener(
      "touchstart",
      function (e) {
        touchStartX = e.touches[0].clientX;
      },
      { passive: true },
    );
    track.addEventListener(
      "touchend",
      function (e) {
        if (touchStartX === null) return;
        var dx = e.changedTouches[0].clientX - touchStartX;
        if (Math.abs(dx) > 40) {
          dx < 0 ? next() : prev();
          startAutoplay();
        }
        touchStartX = null;
      },
      { passive: true },
    );

    show(0);
    startAutoplay();
  }

  /* ────────────────────────────────────────────────────────────────────
     11. PARTICLE CANVAS — drifting ledger ticks behind the hero
     ──────────────────────────────────────────────────────────────────── */
  function initParticles() {
    var canvas = document.getElementById("mkt-particles");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var hero = canvas.closest(".mkt-hero") || canvas.parentElement;
    var width, height, particles;
    var COLORS = ["#d4af37", "#a855f7", "#f5d371"];

    function resize() {
      width = canvas.width = hero.offsetWidth;
      height = canvas.height = hero.offsetHeight;
    }

    function makeParticles(count) {
      var arr = [];
      for (var i = 0; i < count; i++) {
        arr.push({
          x: Math.random() * width,
          y: Math.random() * height,
          r: 1 + Math.random() * 1.8,
          speed: 0.15 + Math.random() * 0.35,
          drift: (Math.random() - 0.5) * 0.3,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
          alpha: 0.15 + Math.random() * 0.35,
        });
      }
      return arr;
    }

    function draw() {
      ctx.clearRect(0, 0, width, height);
      particles.forEach(function (p) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.alpha;
        ctx.fill();
      });
      ctx.globalAlpha = 1;
    }

    function step() {
      particles.forEach(function (p) {
        p.y -= p.speed;
        p.x += p.drift;
        if (p.y < -10) {
          p.y = height + 10;
          p.x = Math.random() * width;
        }
        if (p.x < -10) p.x = width + 10;
        if (p.x > width + 10) p.x = -10;
      });
      draw();
      window.requestAnimationFrame(step);
    }

    resize();
    particles = makeParticles(Math.min(70, Math.round(width / 16)));
    draw();

    if (!reduceMotion) {
      window.requestAnimationFrame(step);
    }

    var resizeTimer;
    window.addEventListener("resize", function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        resize();
        particles = makeParticles(Math.min(70, Math.round(width / 16)));
        draw();
      }, 200);
    });
  }

  /* ────────────────────────────────────────────────────────────────────
     INIT
     ──────────────────────────────────────────────────────────────────── */
  function init() {
    initLoader();
    initScrollChrome();
    initCursor();
    initMobileNav();
    initReveal();
    initCounters();
    initTickerLife();
    initMagnetic();
    initTilt();
    initCarousel();
    initParticles();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
