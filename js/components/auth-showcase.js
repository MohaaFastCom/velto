/* VELTO · panneau de droite de la page de connexion : 5 vues qui défilent toutes les 5 secondes.
   Pause au survol, glisser ou cliquer les points pour changer. Pour utiliser une vraie photo, renseigne `img` dans une vue (ex. 'assets/photo-1.webp'). */
(function (AS) {
  'use strict';
  var host = document.getElementById('ap-show'); if (!host) return;
  var DELAY = 5000;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ring = function (n) { var c = 2 * Math.PI * 42; return '<svg viewBox="0 0 100 100" class="sh-ring" aria-hidden="true"><circle cx="50" cy="50" r="42" class="bg"/><circle cx="50" cy="50" r="42" class="fg" stroke-dasharray="' + (c * n / 100).toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 50 50)"/><text x="50" y="57" text-anchor="middle">' + n + '</text></svg>'; };
  var deal = function (n, s, g, sc, t) { return '<div class="sh-deal"><div><b>' + n + '</b><small>' + s + '</small><em>' + g + '</em></div><span class="sh-sc ' + t + '">' + sc + '</span></div>'; };
  var fold = function (c, n, k) { return '<div class="sh-fold">' + AS.folders.icon(c) + '<b>' + n + '</b><small>' + k + '</small></div>'; };

  var SLIDES = [
    { img: '', title: 'Repère les bonnes affaires avant tout le monde.', text: 'Chaque annonce est comparée au marché : tu vois tout de suite si le prix est bon.',
      art: '<div class="sh-stack">' + deal('Peugeot 308 · 2019', '82 400 km · Diesel · Nantes', '−1 400 € vs la cote', 81, 'good') + deal('BMW Série 1 · 2018', '118 000 km · Diesel · Strasbourg', '−700 € vs la cote', 68, 'warn') + '</div>' },
    { img: '', title: 'Un score sur 100, lisible en une seconde.', text: 'Prix, historique prouvé, fiabilité du modèle et revente : tout est pesé pour toi.',
      art: '<div class="sh-score">' + ring(81) + '<div class="sh-bars"><div><span>Prix face à la cote</span><i style="--w:92%"></i></div><div><span>Historique prouvé</span><i style="--w:74%"></i></div><div><span>Fiabilité du modèle</span><i style="--w:81%"></i></div><div><span>Liquidité à la revente</span><i style="--w:66%"></i></div></div></div>' },
    { img: '', title: 'Calcule ta marge avant d’appeler le vendeur.', text: 'Marge nette, point mort et prix d’achat maximal : tu sais jusqu’où aller.',
      art: '<div class="sh-margin"><div class="sh-big">+1 840 €<small>marge nette estimée</small></div><div class="sh-chart" aria-hidden="true">' + [28, 34, 31, 46, 58, 52, 74, 88].map(function (h, i) { return '<i style="--h:' + h + '%;--i:' + i + '"></i>'; }).join('') + '</div></div>' },
    { img: '', title: 'Range tes voitures, compare-les.', text: 'Crée tes dossiers, choisis leur couleur et classe les annonces dans l’ordre que tu veux.',
      art: '<div class="sh-folds">' + fold('#4d8dff', 'Citadines', '4 voitures') + fold('#f5a524', 'À négocier', '2 voitures') + fold('#35c6a7', 'Pour revendre', '6 voitures') + '</div>' },
    { img: '', title: 'Un assistant qui répond à tout.', text: 'Négociation, signaux d’alerte, mécanique, revente : pose ta question, il répond.',
      art: '<div class="sh-chat"><p class="u">Le prix est-il négociable à 9 800 € ?</p><p class="a">Oui : la cote est à 10 900 €. Ouvre à 9 400 €, vise 9 800 € et ne dépasse pas 10 200 €.</p></div>' },
  ];
  if (AS.AUTH_SLIDES) SLIDES = AS.AUTH_SLIDES;

  host.innerHTML = '<div class="sh-top"><span class="vlogo inv" style="--h:28px" role="img" aria-label="VELTO"></span></div>' +
    '<div class="sh-slides" aria-live="off">' + SLIDES.map(function (s, i) {
      return '<article class="sh-slide' + (i === 0 ? ' on' : '') + '" aria-hidden="' + (i !== 0) + '"' + (s.img ? ' data-photo' : '') + '>' + (s.img ? '<img class="sh-photo" src="' + s.img + '" alt="" loading="lazy">' : '') +
        '<h2>' + s.title + '</h2><p>' + s.text + '</p><div class="sh-art">' + (s.art || '') + '</div></article>';
    }).join('') + '</div>' +
    '<div class="sh-dots" role="tablist" aria-label="Aperçus">' + SLIDES.map(function (s, i) { return '<button type="button" role="tab" data-i="' + i + '" aria-label="Aperçu ' + (i + 1) + '" aria-selected="' + (i === 0) + '"><i></i></button>'; }).join('') + '</div>';

  var slides = host.querySelectorAll('.sh-slide'), dots = host.querySelectorAll('.sh-dots button');
  var cur = 0, timer = 0, left = DELAY, t0 = 0, paused = false;
  function show(i) {
    cur = (i + SLIDES.length) % SLIDES.length;
    Array.prototype.forEach.call(slides, function (s, k) { s.classList.toggle('on', k === cur); s.setAttribute('aria-hidden', String(k !== cur)); });
    Array.prototype.forEach.call(dots, function (d, k) { d.setAttribute('aria-selected', String(k === cur)); d.classList.remove('run'); void d.offsetWidth; });
    left = DELAY; if (!paused) arm();
  }
  function arm() {
    clearTimeout(timer); if (reduce) return;
    dots[cur].classList.add('run'); t0 = Date.now();
    timer = setTimeout(function () { if (document.documentElement.classList.contains('auth-on')) show(cur + 1); else { left = DELAY; arm(); } }, left);
  }
  function pause() { if (paused) return; paused = true; clearTimeout(timer); left = Math.max(300, left - (Date.now() - t0)); host.classList.add('paused'); }
  function resume() { if (!paused) return; paused = false; host.classList.remove('paused'); arm(); }
  host.addEventListener('mouseenter', pause); host.addEventListener('mouseleave', resume);
  host.addEventListener('focusin', pause); host.addEventListener('focusout', resume);
  host.querySelector('.sh-dots').addEventListener('click', function (e) { var b = e.target.closest('[data-i]'); if (b) show(+b.dataset.i); });
  var x0 = null;
  host.addEventListener('pointerdown', function (e) { if (!e.target.closest('button')) x0 = e.clientX; });
  host.addEventListener('pointerup', function (e) { if (x0 == null) return; var d = e.clientX - x0; x0 = null; if (Math.abs(d) > 50) show(cur + (d < 0 ? 1 : -1)); });
  host.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') show(cur + 1); else if (e.key === 'ArrowLeft') show(cur - 1); });
  arm();
})(window.AS);
