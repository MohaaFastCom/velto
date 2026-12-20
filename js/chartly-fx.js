/* VELTO · chartly-fx.js : effets de la nouvelle DA, uniquement sur la landing.
   1) fond d'arcs chromés (hero + pied de page)  2) navigation claire/sombre selon la section et resserrée au défilement
   3) appareil du hero qui se redresse au défilement  4) chiffre du badge synchronisé avec le compteur d'analyses.
   À charger APRÈS chrome-arcs.js et landing.js. Aucune dépendance, aucune donnée envoyée. */
(function () {
  'use strict';
  var land = document.getElementById('landing'); if (!land) return;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var clamp = function (x, a, b) { return Math.max(a, Math.min(b, x)); };

  /* ---------- 1. arcs chromés : hero (grands écrans, sans suivi du pointeur) et pied de page (suit le pointeur) ---------- */
  var wide = matchMedia('(min-width: 768px)');
  var heroArcs = document.getElementById('hero-arcs'), footArcs = document.getElementById('cf-arcs');
  if (window.VeltoArcs) {
    if (heroArcs && wide.matches) VeltoArcs.mount(heroArcs, { tint: ['#d9ab5f', '#f7e6bd'], intensity: 0.8, interactive: false });
    if (footArcs) VeltoArcs.mount(footArcs, { tint: ['#E5C99B', '#C8A46E'], intensity: 0.9, interactive: !reduce });
  }

  /* ---------- 2. navigation : pilule claire sur les sections crème, sombre ailleurs ; se resserre après 24 px ---------- */
  var head = document.getElementById('l-head');
  var tones = [].slice.call(land.querySelectorAll('[data-tone]'));
  var raf = 0;
  function read() {
    raf = 0;
    if (head) {
      head.classList.toggle('is-scrolled', scrollY > 24);
      var tone = 'dark';
      tones.forEach(function (el) { var r = el.getBoundingClientRect(); if (r.top <= 44 && r.bottom > 44) tone = el.dataset.tone; });
      head.classList.toggle('light', tone === 'light');
    }
    tilt();
  }
  function queue() { if (!raf) raf = requestAnimationFrame(read); }

  /* ---------- 3. hero : l'appareil se redresse de 20° à 0° pendant les premiers 40 % du défilement du hero ---------- */
  var hero = document.getElementById('top'), demo = document.getElementById('demo');
  function tilt() {
    if (!hero || !demo) return;
    if (reduce) { demo.style.removeProperty('--rx'); demo.style.removeProperty('--sc'); return; }
    var p = clamp(scrollY / Math.max(hero.offsetHeight, 1) / 0.4, 0, 1), small = innerWidth <= 768;
    demo.style.setProperty('--rx', (20 * (1 - p)).toFixed(2) + 'deg');
    demo.style.setProperty('--sc', ((small ? 0.82 : 1.05) + ((small ? 0.96 : 1) - (small ? 0.82 : 1.05)) * p).toFixed(4));
  }

  /* ---------- 4. badge de preuve : même chiffre que le compteur « annonces passées au crible » ---------- */
  var num = document.getElementById('tr-num'), hb = document.getElementById('hb-num');
  function sync() { if (num && hb && num.textContent.trim()) hb.textContent = num.textContent.trim(); }
  if (num && hb) { sync(); new MutationObserver(sync).observe(num, { childList: true, characterData: true, subtree: true }); }

  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  read();
})();
