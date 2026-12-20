/* VELTO v4 : promo + compte à rebours, pricing, analyse animée, trust. À charger APRÈS landing-v3.js */
(function () {
  'use strict';
  if (!document.getElementById('landing')) return;
  var CFG = {
    promoEnd: '2026-12-31T23:59:59+01:00',          /* ⚠ mets ici la VRAIE date de fin de ton offre : le bandeau disparaît tout seul après */
    promoText: 'Offre de lancement · 2 mois offerts en annuel',
    real: false,                                    /* false = chiffres ci-dessous (simple) · true = vrais chiffres via /.netlify/functions/stats */
    fallback: { total: 871, live: 54 }              /* chiffres affichés quand real = false ou si la fonction échoue */
  };
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, nf = new Intl.NumberFormat('fr-FR');
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function tween(el, to, ms, fmt) {
    fmt = fmt || function (n) { return nf.format(n); };
    if (reduce) { el.textContent = fmt(to); return; }
    var t0 = performance.now(); (function tick(t) { var k = Math.max(0, Math.min(1, (t - t0) / ms)); el.textContent = fmt(Math.round(to * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(tick); })(t0);
  }
  function seen(el, fn, th) { if (!('IntersectionObserver' in window)) return fn(); new IntersectionObserver(function (e, io) { if (e[0].isIntersecting) { io.disconnect(); fn(); } }, { threshold: th || .3 }).observe(el); }

  /* ---- 1. promo : compte à rebours réel, masqué une fois la date passée ---- */
  var end = Date.parse(CFG.promoEnd), pad = function (n) { return String(n).padStart(2, '0'); };
  function pill() { return '<a class="promo-pill" href="#tarifs"><i class="live-dot hot"></i><span>' + CFG.promoText + '</span><b data-promo-left></b></a>'; }
  var bw = $('#tarifs .bill-wrap'); if (bw) bw.insertAdjacentHTML('beforebegin', pill());
  function clock() {
    var s = Math.floor((end - Date.now()) / 1000), d = Math.floor(s / 86400), t = s > 0 ? (d ? d + ' j ' : '') + pad(Math.floor(s % 86400 / 3600)) + ':' + pad(Math.floor(s % 3600 / 60)) + ':' + pad(s % 60) : '';
    $$('.promo-pill').forEach(function (p) { p.hidden = !t; $('[data-promo-left]', p).textContent = t; });
  }
  clock(); setInterval(clock, 1000);

  /* ---- 2. pricing ---- */
  $$('.pack-tag').forEach(function (t) { t.innerHTML = t.textContent.split('·').map(function (s) { return '<span>' + s.trim() + '</span>'; }).join(''); });
  var pl = $('#plans');
  if (pl) new MutationObserver(function () { $$('.plan-price,.plan-sub', pl).forEach(function (p) { p.classList.remove('pop'); void p.offsetWidth; p.classList.add('pop'); }); }).observe(pl, { attributes: true, attributeFilter: ['data-bill'] });

  /* ---- 3. analyse exemple : anneau qui se trace, chiffres qui montent, tout démarre à la fin du scan ---- */
  var demo = $('#demo'), out = $('#demo-out');
  if (demo && out && !reduce) {
    var jobs = [];
    new MutationObserver(function () {
      jobs = [];
      var fg = $('.rg-fg', out); if (fg) { jobs.push({ ring: fg, to: fg.getAttribute('stroke-dasharray') }); fg.style.strokeDasharray = '0 999'; }
      var sc = $('.rg-txt b', out); if (sc) jobs.push({ el: sc, to: +sc.textContent, fmt: String });
      $$('.hc-rows dd', out).forEach(function (dd) { var t = dd.textContent.trim(); if (/^[\d\s\u202f\u00a0]+€$/.test(t)) jobs.push({ el: dd, to: +t.replace(/\D/g, ''), fmt: function (n) { return nf.format(n) + '\u00a0€'; } }); });
    }).observe(out, { childList: true });
    var was = false;
    new MutationObserver(function () {
      var f = demo.classList.contains('fin'); if (f && !was) jobs.forEach(function (j) { if (j.ring) requestAnimationFrame(function () { j.ring.style.strokeDasharray = j.to; }); else tween(j.el, j.to, 1100, j.fmt); });
      was = f;
    }).observe(demo, { attributes: true, attributeFilter: ['class'] });
  }

  /* ---- 4. trust : compteur, fil d'analyses, badge « en train d'analyser » ---- */
  var num = $('#tr-num'), list = $('#tr-list'), stats = { total: CFG.fallback.total, live: CFG.fallback.live };
  function setLive(n) { $$('[data-live]').forEach(function (e) { e.textContent = n; var b = e.closest('.live-badge'); if (b) b.hidden = n < 1; }); }
  setLive(stats.live);
  (CFG.real ? fetch('/.netlify/functions/stats').then(function (r) { return r.ok ? r.json() : Promise.reject(); }).then(function (j) {
    if (j.total > 0) stats.total = j.total; if (j.live > 0) stats.live = j.live; setLive(stats.live);
  }).catch(function () {}) : Promise.resolve()).then(function () {
    if (!num) return; var card = $('#trust-card'); num.textContent = 0;
    seen(card, function () { tween(num, stats.total, 1600); setTimeout(function () { if (num.textContent === '0') num.textContent = nf.format(stats.total); }, 2500); });
  });
  if (list) {
    var CARS = [['Dacia Duster TCe', '2021 · 42 000 km · leboncoin', 79], ['Kia Sportage Hybride', '2021 · 55 700 km · La Centrale', 86], ['Citroën C5 Aircross', '2020 · 69 000 km · leboncoin', 72], ['Tesla Model 3 SR+', '2020 · 84 000 km · AutoScout24', 81], ['Audi Q5 40 TDI', '2019 · 91 000 km · La Centrale', 68], ['Peugeot 308 BlueHDi', '2019 · 82 400 km · leboncoin', 81], ['BMW Série 1 116d', '2018 · 98 000 km · leboncoin', 74], ['VW Tiguan 2.0 TDI', '2019 · 76 500 km · AutoScout24', 77]];
    var ic = (window.AS && AS.u && AS.u.icon) ? AS.u.icon('car') : '', i = 0, timer = 0;
    function add(wait) {
      var c = CARS[i++ % CARS.length], li = document.createElement('li'); li.className = 'tr-item';
      li.innerHTML = '<span class="tr-img">' + ic + '</span><div><b>' + c[0] + '</b><small>' + c[1] + '</small></div><span class="tr-score ' + (wait ? 'wait' : '') + '">' + (wait ? 'En attente' : c[2] + '/100') + '</span>';
      list.insertBefore(li, list.firstChild); while (list.children.length > 6) list.lastChild.remove();
      if (wait) setTimeout(function () { var s = $('.tr-score', li); s.className = 'tr-score mid'; s.textContent = 'Analyse…'; setTimeout(function () { s.className = 'tr-score'; s.textContent = c[2] + '/100'; }, 1100); }, 1500);
    }
    for (var k = 0; k < 5; k++) add(false);
    if (!reduce) seen($('#trust-card'), function () { timer = setInterval(function () { if (!document.hidden) add(true); }, 3200); }, .25);
  }
})();
