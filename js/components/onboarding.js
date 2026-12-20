/* VELTO · bas de la barre latérale : « Bien démarrer » (4 étapes), bouton d'achat et aide.
   À charger après js/auth.js. Les étapes se cochent seules (analyse, dossier, recherche, comparaison). */
(function (AS) {
  'use strict';
  var u = AS.u, esc = u.esc, wrap = null;
  var key = function () { return 'as_onb_' + (AS.me.uid || 'anon'); };
  var st = function () { return u.ls(key()) || {}; };
  function mark(k) { var s = st(); if (s[k]) return; s[k] = 1; u.ls(key(), s); paint(); }

  function steps() {
    var s = st(), real = AS.store.all().some(function (d) { return !d.demo; });
    var filed = AS.folders && AS.folders.list().some(function (f) { return AS.folders.count(f) > 0; });
    return [
      { label: 'Analyser une annonce', done: real || s.analyse, go: 'analyse' },
      { label: 'Ranger dans un dossier', done: filed || s.folder, go: 'dossiers' },
      { label: 'Lancer une recherche', done: !!s.search, go: 'recherche' },
      { label: 'Comparer 2 voitures', done: !!s.compare, go: 'dossiers' },
    ];
  }
  function cta() {
    var t = AS.tier();
    if (t === 'pro') return '';
    var free = t === 'free';
    return '<a class="ob-pro" href="#/abonnement" data-go="abonnement"><span class="ob-tag">PRO</span><span class="ob-txt"><b>' + (free ? 'Débloque tous les outils' : 'Passe à Revendeur Pro') + '</b><small>' + (free ? 'Acheteur dès 19,90 € / mois' : 'Scanner, marge, 150 analyses / mois') + '</small></span>' + u.icon('chev') + '</a>';
  }
  function paint() {
    if (!wrap) return;
    var list = steps(), n = list.filter(function (x) { return x.done; }).length, open = u.ls('as_onb_open') !== 0;
    var check = n === list.length ? '' :
      '<div class="ob-card"><button type="button" class="ob-head" data-ob-toggle aria-expanded="' + open + '"><span class="ob-title">Bien démarrer</span><span class="num ob-n">' + n + '/' + list.length + '</span></button>' +
      (open ? '<div class="ob-bar"><i style="width:' + (n / list.length * 100) + '%"></i></div><ul>' + list.map(function (x) {
        return '<li><button type="button" class="ob-step' + (x.done ? ' done' : '') + '" data-go="' + x.go + '"' + (x.done ? ' aria-label="' + esc(x.label) + ' (fait)"' : '') + '><i>' + (x.done ? u.icon('tick') : '') + '</i>' + esc(x.label) + '</button></li>';
      }).join('') + '</ul>' : '') + '</div>';
    wrap.innerHTML = cta() + check +
      '<div class="ob-help"><span class="ob-help-t"><b>Besoin d’aide ?</b><small>On répond dans la journée.</small></span><button type="button" class="btn sm" data-ob-help>Contacter le support</button></div>';
  }
  function mount() {
    var nav = document.querySelector('.gn-sidebar'), acc = nav && nav.querySelector('.gn-sidebar-account');
    if (!nav || !acc) return;
    if (!wrap || !wrap.isConnected) {
      wrap = document.createElement('div'); wrap.className = 'ob-wrap';
      wrap.addEventListener('click', function (e) {
        if (e.target.closest('[data-ob-toggle]')) { u.ls('as_onb_open', u.ls('as_onb_open') === 0 ? 1 : 0); paint(); return; }
        if (e.target.closest('[data-ob-help]')) { if (AS.report) AS.report.open(); }
      });
      nav.insertBefore(wrap, acc);
    }
    paint();
  }

  /* repères : navigation, appels aux fonctions Netlify, comparaison */
  var go = AS.go; AS.go = function (r, p) { if (r === 'comparateur' && p && p.ids && p.ids.length > 1) mark('compare'); return go.apply(this, arguments); };
  var route = AS.route; AS.route = function () { var x = route.apply(this, arguments); mount(); return x; };
  var f0 = window.fetch;
  window.fetch = function (input, init) {
    var url = String(typeof input === 'string' ? input : (input && input.url) || ''), post = String((init && init.method) || 'GET').toUpperCase() === 'POST';
    var p = f0.apply(this, arguments);
    if (post) p.then(function (r) { if (!r.ok) return; if (url.indexOf(AS.cfg.API) === 0) mark('search'); else if (url.indexOf(AS.cfg.AD_API) === 0) mark('analyse'); }, function () {});
    return p;
  };
  ['as:access', 'as:dossiers', 'as:folders'].forEach(function (ev) { document.addEventListener(ev, function () { if (AS.mode === 'app') mount(); }); });
})(window.AS);
