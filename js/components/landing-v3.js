/* VELTO · site public v3 : carrousel « Comment ça marche » (3 s), comparatif à onglets, tarifs animés avec bannière par carte.
   À charger après AS.boot() (comme reveal.js) : les cartes de tarifs sont déjà rendues par landing.js. */
(function () {
  'use strict';
  var land = document.getElementById('landing'); if (!land) return;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* le repère bleu de la navbar se recale une fois la police chargée (sinon il reste décalé) */
  var remeasure = function () { dispatchEvent(new Event('resize')); };
  addEventListener('load', remeasure); if (document.fonts && document.fonts.ready) document.fonts.ready.then(remeasure);

  /* ---------- 1. Comment ça marche : une étape toutes les 3 secondes ---------- */
  (function () {
    var how = document.getElementById('how'); if (!how) return;
    var steps = $$('.how-step', how), shots = $$('.how-shot', how), cur = 0, timer = 0, paused = false, seen = false;
    function show(n, user) {
      cur = (n + steps.length) % steps.length;
      steps.forEach(function (s, k) { var on = k === cur; s.classList.toggle('on', on); s.classList.remove('run'); s.setAttribute('aria-selected', String(on)); s.tabIndex = on ? 0 : -1; });
      shots.forEach(function (s, k) { s.classList.toggle('on', k === cur); var v = s.querySelector('video'); if (!v) return; if (k === cur && !reduce) { v.currentTime = 0; var p = v.play(); if (p && p.catch) p.catch(function () {}); } else v.pause(); });
      void steps[cur].offsetWidth; arm();
    }
    function arm() {
      clearTimeout(timer);
      if (reduce || paused || !seen) return;
      var ms = (+steps[cur].dataset.d || 3) * 1000; steps[cur].style.setProperty('--dur', ms + 'ms'); steps[cur].classList.add('run');
      timer = setTimeout(function () { show(cur + 1); }, ms);
    }
    steps.forEach(function (s) { s.addEventListener('click', function () { show(+s.dataset.i, true); }); });
    how.addEventListener('keydown', function (e) {
      var k = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
      if (k) { e.preventDefault(); show(cur + k, true); steps[cur].focus(); }
    });
    function pause() { if (paused) return; paused = true; clearTimeout(timer); how.classList.add('paused'); $$('video', how).forEach(function (v) { v.pause(); }); }
    function resume() { if (!paused) return; paused = false; how.classList.remove('paused'); show(cur); }
    how.addEventListener('mouseenter', pause); how.addEventListener('mouseleave', resume);
    how.addEventListener('focusin', pause); how.addEventListener('focusout', resume);
    var stage = how.querySelector('.how-stage');      /* l'écran suit légèrement le pointeur */
    if (stage && !reduce) {
      stage.addEventListener('pointermove', function (e) { var r = stage.getBoundingClientRect(); stage.style.setProperty('--px', ((e.clientX - r.left) / r.width * 2 - 1).toFixed(3)); stage.style.setProperty('--py', ((e.clientY - r.top) / r.height * 2 - 1).toFixed(3)); });
      stage.addEventListener('pointerleave', function () { stage.style.setProperty('--px', 0); stage.style.setProperty('--py', 0); });
    }
    steps.forEach(function (s, k) { s.tabIndex = k ? -1 : 0; });
    if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { seen = en[0].isIntersecting; if (seen) show(cur); else { clearTimeout(timer); $$('video', how).forEach(function (v) { v.pause(); }); } }, { threshold: .35 }).observe(how);
    else { seen = true; arm(); }
  })();

  /* ---------- 2. Comparatif : bascule toutes les 5 s, pause au survol ---------- */
  (function () {
    var cmp = document.getElementById('cmp'); if (!cmp) return;
    var DELAY = 5000, tabs = $$('.cmp-tab', cmp), panes = $$('.cmp-pane', cmp), cur = 0, timer = 0, paused = false, seen = false;
    function pick(n) {
      cur = n; cmp.dataset.on = n;
      tabs.forEach(function (t, k) { t.classList.toggle('on', k === n); t.classList.remove('run'); t.setAttribute('aria-selected', String(k === n)); t.tabIndex = k === n ? 0 : -1; });
      panes.forEach(function (p, k) { p.hidden = k !== n; p.classList.toggle('on', k === n); });
      void tabs[n].offsetWidth; arm();
    }
    function arm() {
      clearTimeout(timer);
      if (reduce || paused || !seen) return;
      tabs[cur].classList.add('run');
      timer = setTimeout(function () { pick((cur + 1) % tabs.length); }, DELAY);
    }
    tabs.forEach(function (t, k) { t.tabIndex = k ? -1 : 0; t.addEventListener('click', function () { pick(+t.dataset.t); }); });
    cmp.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { var n = e.key === 'ArrowRight' ? 1 : 0; pick(n); tabs[n].focus(); } });
    function pause() { if (paused) return; paused = true; clearTimeout(timer); cmp.classList.add('paused'); }
    function resume() { if (!paused) return; paused = false; cmp.classList.remove('paused'); pick(cur); }
    cmp.addEventListener('mouseenter', pause); cmp.addEventListener('mouseleave', resume);
    cmp.addEventListener('focusin', pause); cmp.addEventListener('focusout', resume);
    if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { seen = en[0].isIntersecting; if (seen) pick(cur); else clearTimeout(timer); }, { threshold: .3 }).observe(cmp);
    else { seen = true; arm(); }
  })();

  /* ---------- 3. Tarifs : offres nettoyées, cartes qui montent, bannière propre à chaque carte ---------- */
  (function () {
    var sec = document.getElementById('tarifs'), plans = document.getElementById('plans'), pack = document.getElementById('pack-site');
    if (!sec || !plans) return;
    $$('.plan', plans).forEach(function (p) { // plus d'offre gratuite ni d'offre Entreprise sur le site
      var h = p.querySelector('h3'), t = h ? h.textContent.trim() : '';
      if (p.classList.contains('ent') || /^d[ée]couverte$/i.test(t)) p.remove();
    });
    var BANNER = { 'acheteur': 'Recommandé pour toi', 'revendeur pro': 'Pour acheter et revendre', 'pack particulier': 'Idéal pour une seule annonce' };
    var cards = $$('.plan', plans).concat(pack ? $$('.pack-card', pack) : []);
    cards.forEach(function (c, i) {
      var h = c.querySelector('h3'), txt = BANNER[(h ? h.textContent : '').trim().toLowerCase()] || 'Recommandé';
      var b = document.createElement('span'); b.className = 'tf-banner'; b.setAttribute('aria-hidden', 'true'); b.textContent = txt;
      c.classList.add('tf-card'); c.insertBefore(b, c.firstChild);
      c.style.setProperty('--d', i * 120 + 'ms'); c.style.setProperty('--r', (i === 0 ? -2.5 : i === 1 ? 2.5 : 0) + 'deg');
    });
    var home = cards.filter(function (c) { return c.classList.contains('popular'); })[0] || cards[0];
    function on(c) { cards.forEach(function (x) { x.classList.toggle('is-on', x === c); }); }
    on(home);
    cards.forEach(function (c) {
      c.addEventListener('pointerenter', function (e) { if (e.pointerType !== 'touch') on(c); });
      c.addEventListener('pointerdown', function () { on(c); });
      c.addEventListener('focusin', function () { on(c); });
    });
    sec.addEventListener('pointerleave', function () { on(home); });

    if (reduce || !('IntersectionObserver' in window)) return;
    sec.classList.add('tf-pre');
    var area = plans.parentNode;
    new IntersectionObserver(function (en, io) {
      if (!en[0].isIntersecting) return; io.disconnect();
      sec.classList.add('tf-in');
      setTimeout(function () { cards.forEach(function (c) { c.style.setProperty('--d', '0ms'); }); }, 1500); // survol réactif ensuite
    }, { threshold: .18 }).observe(area);
  })();
  /* ---------- 4. Score : l'exemple change tout seul, le curseur glisse et les chiffres montent ---------- */
  (function () {
    var lab = document.getElementById('score-lab'), chipsBox = document.getElementById('sl-chips'), val = document.getElementById('sb-val'), mark = document.getElementById('sb-mark'), w = document.getElementById('sl-w');
    if (!lab || !chipsBox || !val || !w) return;
    var DELAY = 4500, cur = 0, timer = 0, paused = false, seen = false, started = false;
    function tween(el, to, ms) {
      var from = +el.dataset.shown || 0, t0 = performance.now(); el._busy = true;
      if (reduce || from === to) { if (el.textContent !== String(to)) el.textContent = to; el.dataset.shown = to; el._busy = false; return; }
      (function tick(t) { var k = Math.min(1, (t - t0) / ms); el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(tick); else { el.dataset.shown = to; el._busy = false; } })(t0);
    }
    new MutationObserver(function () { if (val._busy) return; var to = parseInt(val.textContent, 10); if (!isNaN(to)) tween(val, to, 800); }).observe(val, { childList: true });
    new MutationObserver(function () { $$('.wrow-h b', w).forEach(function (b) { if (/^\d+$/.test(b.textContent.trim())) { var to = +b.textContent; b.dataset.shown = 0; b.textContent = 0; tween(b, to, 800); } }); }).observe(w, { childList: true });
    function next() { var c = $$('.chip', chipsBox); if (c.length) c[(cur + 1) % c.length].click(); }
    function arm() { clearTimeout(timer); if (reduce || paused || !seen) return; timer = setTimeout(next, DELAY); }
    chipsBox.addEventListener('click', function (e) { var b = e.target.closest('[data-k]'); if (b) { cur = +b.dataset.k; arm(); } });
    function pause() { if (paused) return; paused = true; clearTimeout(timer); lab.classList.add('paused'); }
    function resume() { if (!paused) return; paused = false; lab.classList.remove('paused'); arm(); }
    lab.addEventListener('mouseenter', pause); lab.addEventListener('mouseleave', resume);
    lab.addEventListener('focusin', pause); lab.addEventListener('focusout', resume);
    function start() {
      if (started) return; started = true; lab.classList.add('live');
      val.dataset.shown = 0; mark.style.left = '0%';     /* rejoue l'arrivée : le curseur part de 0 */
      setTimeout(function () { var c = $$('.chip', chipsBox)[0]; if (c) c.click(); }, 250);
    }
    if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { seen = en[0].isIntersecting; if (seen) { start(); arm(); } else clearTimeout(timer); }, { threshold: .35 }).observe(lab);
    else { seen = true; start(); arm(); }
  })();
})();
