/* VELTO · animations du site public : apparition au défilement (décalée), compteurs de pourcentage, halo qui suit le pointeur sur les cartes. */
(function () {
  'use strict';
  var land = document.getElementById('landing'); if (!land) return;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var SEL = '.blk-head,.step,.tool,.wcard,.band-row,.mode,.aud-card,.faq-item,.note,.ad-demo,.ent-band,.final-in';

  /* halo sous le pointeur (les cartes s'éclairent là où tu passes) */
  land.addEventListener('pointermove', function (e) {
    var c = e.target.closest('.step,.wcard,.band-row,.tool,.mode,.aud-card'); if (!c) return;
    var r = c.getBoundingClientRect(); c.style.setProperty('--mx', (e.clientX - r.left) + 'px'); c.style.setProperty('--my', (e.clientY - r.top) + 'px');
  }, { passive: true });

  if (reduce || !('IntersectionObserver' in window)) return;

  function count(el) {
    var m = /^(\d+)\s*%$/.exec(el.textContent.trim()); if (!m) return;
    var n = +m[1], t0 = performance.now(), dur = 350; el.textContent = '0 %';
    (function tick(t) { var k = Math.min(1, (t - t0) / dur); el.textContent = Math.round(n * (1 - Math.pow(1 - k, 3))) + ' %'; if (k < 1) requestAnimationFrame(tick); })(t0);
  }
  var io = new IntersectionObserver(function (en) {
    en.forEach(function (x) {
      if (!x.isIntersecting) return;
      var el = x.target; io.unobserve(el); el.classList.add('in'); setTimeout(function () { el.style.removeProperty('--d'); }, 900);
      Array.prototype.forEach.call(el.querySelectorAll('.wpct'), count);
    });
  }, { threshold: .12, rootMargin: '0px 0px -6% 0px' });

  var groups = new Map();
  Array.prototype.forEach.call(land.querySelectorAll(SEL), function (el) {
    var p = el.parentNode, i = groups.get(p) || 0; groups.set(p, i + 1);
    el.classList.add('rv'); el.style.setProperty('--d', Math.min(i, 5) * 60 + 'ms');
    io.observe(el);
  });
})();
