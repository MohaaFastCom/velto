/* Vue · Bons plans : grille de véhicules rentables (gain net > 0 €) et scan du marché (Revendeur Pro).
   Pour le forfait Découverte, les données rentables sont floutées ; Acheteur et Revendeur Pro y ont accès (le scan du marché reste réservé à Revendeur Pro). La gestion des dossiers vit dans « Mes dossiers ». */
(function (AS) {
  'use strict';
  var u = AS.u, $ = u.$, esc = u.esc, ui = AS.ui, S = AS.store;
  var state = { sort: 'score', budget: '' };
  var good = function (d) { return AS.isGoodDeal(d) && !(AS.suspectPrice && AS.suspectPrice(d)); }; // un prix suspect (ex. 1 €) n'est pas un bon plan

  async function api(url, opts) {
    var r = await fetch(url, opts), j = {};
    try { j = await r.json(); } catch (e) {}
    if (!r.ok) { var e = new Error(j.error || 'Erreur ' + r.status); e.code = j.code || r.status; throw e; }
    return j;
  }
  /* scan du marché : lance un run via la fonction `scan`, suit son avancement, transforme les annonces en dossiers */
  async function scan(f, say) {
    say('Lancement du scan…');
    var start = await api(AS.cfg.API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) });
    for (var i = 0; i < 80; i++) {
      var j = await api(AS.cfg.API + '?runId=' + encodeURIComponent(start.runId));
      if (j.status === 'SUCCEEDED') return AS.dossiersFromScan(j.items, { budget: f.priceMax, make: f.make, km: f.km });
      if (/FAILED|ABORT|TIMED/.test(j.status || '')) throw new Error('Le scan a échoué. Réessaie dans un instant.');
      say('Lecture des annonces du marché… (' + (i + 1) + ')');
      await u.sleep(3000);
    }
    throw new Error('Délai dépassé : réessaie dans quelques minutes.');
  }

  AS.views['bons-plans'] = {
    title: 'Bons plans',
    render: function (el) {
      var pro = AS.tier() === 'pro', full = AS.tier() !== 'free', teaser = false; // full : Acheteur, Revendeur Pro (voient les bons plans sans floutage)
      function deals() {
        var rows = S.all().filter(good);
        if (!rows.length && !full) { teaser = true; rows = AS.DEMOS.map(function (x, i) { var d = AS.demoDossier(i); d.demo = true; return d; }); } else teaser = false;
        var b = parseFloat(String(state.budget).replace(',', '.'));
        if (b > 0) rows = rows.filter(function (d) { return d.v.price <= b; });
        var key = { score: function (d) { return -d.score; }, marge: function (d) { return -d.margin.margin; }, budget: function (d) { return d.v.price; } }[state.sort];
        return rows.sort(function (x, y) { return key(x) - key(y); });
      }
      function paint() {
        var rows = deals(), host = $('#bp-list', el), total = S.all().filter(good).length;
        $('#bp-count', el).textContent = rows.length + ' résultat' + (rows.length > 1 ? 's' : '');
        if (!rows.length) {
          host.innerHTML = ui.empty(total ? 'Aucun bon plan à ce budget' : 'Aucun bon plan pour le moment', total ? 'Augmente le budget maximum.' : 'Analyse une annonce : si elle est sous la cote avec un gain net positif, elle apparaît ici.', '<button class="btn primary" type="button" data-go="analyse">Analyser une annonce</button><button class="btn" type="button" data-go="dossiers">Mes dossiers</button>');
          return;
        }
        var wall = !full ? '<div class="wall-cta card"><span class="empty-ico">' + u.icon('lock') + '</span><div><h3>' + (teaser ? 'Voici à quoi ressemblent les bons plans' : 'Débloque les gains nets de tes bons plans') + '</h3><p class="small muted">' + (teaser ? 'Exemples illustratifs. ' : '') + 'Avec le forfait Acheteur, tu vois le gain net, la valeur marché, le vendeur et le lieu de chaque véhicule.</p></div><button class="btn primary" type="button" data-go="abonnement">Découvrir le forfait Acheteur</button></div>' : '';
        host.innerHTML = wall + '<div class="vgrid">' + rows.map(function (d) { return ui.dealCard(d, { locked: !full, badge: AS.dealBadge ? AS.dealBadge(d) : '' }); }).join('') + '</div>';
      }

      var scanPanel = pro
        ? '<section class="card panel scan"><div class="panel-h"><div><h3>Scanner le marché</h3><p class="small muted">Lit les annonces récentes et n’ajoute que les véhicules à gain net supérieur à 0 €. Consomme 1 analyse.</p></div></div>' +
          '<form id="sc-form" class="scan-form" novalidate>' + ui.field('sc-max', 'Budget maximum', '15000', '€') + '<div class="field"><label for="sc-make">Marque</label><input class="input" id="sc-make" placeholder="Toutes" autocomplete="off"></div>' + ui.field('sc-km', 'Kilométrage max.', '', 'km') + '<button class="btn primary" type="submit" id="sc-go">Lancer le scan</button></form><div id="sc-st" aria-live="polite"></div></section>'
        : '<section class="card panel scan scan-lock"><span class="empty-ico">' + u.icon('radar') + '</span><div><h3>Bons plans scannés en continu</h3><p class="small muted">' + (full ? 'Le scan du marché est réservé à Revendeur Pro : VELTO cherche pour toi et n’ajoute que les véhicules à gain net positif.' : 'Avec Revendeur Pro, VELTO scanne le marché et ne te montre que les véhicules à gain net positif, en priorité sur les nouvelles annonces.') + '</p></div><button class="btn primary" type="button" data-go="abonnement">' + (full ? 'Passer à Revendeur Pro' : 'Découvrir Revendeur Pro') + '</button></section>';

      el.innerHTML = ui.head('Bons plans', 'Les véhicules sous la cote avec un gain net estimé supérieur à 0 €.', '<button class="btn" type="button" data-go="dossiers">' + u.icon('car') + 'Mes dossiers</button><button class="btn" type="button" data-go="analyse">' + u.icon('plus') + 'Analyser une annonce</button>') +
        scanPanel +
        '<div class="toolbar card"><div class="seg" role="group" aria-label="Trier par">' + [['score', 'Score'], ['marge', 'Marge'], ['budget', 'Budget']].map(function (s) { return '<button type="button" data-sort="' + s[0] + '" aria-pressed="' + (state.sort === s[0]) + '">' + s[1] + '</button>'; }).join('') + '</div>' +
        '<div class="field inline"><label for="bp-b">Budget max.</label><div class="with-unit"><input class="input" id="bp-b" inputmode="numeric" placeholder="Illimité" value="' + esc(state.budget) + '"><span>€</span></div></div><span class="muted small" id="bp-count"></span></div>' +
        '<div id="bp-list"></div>';
      paint();
      if (AS.adCheck) AS.adCheck.run(paint); // retire les annonces supprimées de Leboncoin

      el.addEventListener('click', function (e) {
        var s = e.target.closest('[data-sort]');
        if (s) { state.sort = s.dataset.sort; u.$$('[data-sort]', el).forEach(function (b) { b.setAttribute('aria-pressed', String(b === s)); }); paint(); return; }
        var o = e.target.closest('[data-open]'); if (o) AS.go('analyse', { id: o.dataset.open });
      });
      $('#bp-b', el).addEventListener('input', function (e) { state.budget = e.target.value; paint(); });

      var f = $('#sc-form', el);
      if (f) f.addEventListener('submit', async function (e) {
        e.preventDefault();
        var st = $('#sc-st', el), btn = $('#sc-go', el);
        var body = { priceMax: ui.num($('#sc-max', el)) || 15000, make: $('#sc-make', el).value.trim().replace(/\s+/g, '-'), km: ui.num($('#sc-km', el)) || 0 };
        if (!AS.canAnalyse()) { AS.paywall(); return; }
        btn.disabled = true;
        var say = function (t) { st.innerHTML = '<div class="callout"><span class="spin"></span>' + esc(t) + '</div>'; };
        try {
          var r = await scan(body, say);
          var kept = r.dossiers.filter(good).slice(0, 30);
          kept.forEach(function (d) { S.add(d); });
          st.innerHTML = '<div class="callout">' + u.icon('tick') + '<span><b>' + kept.length + ' bon' + (kept.length > 1 ? 's' : '') + ' plan' + (kept.length > 1 ? 's' : '') + '</b> ajouté' + (kept.length > 1 ? 's' : '') + ' sur ' + r.priced + ' annonces lues.</span></div>';
          paint();
        } catch (err) {
          if (err.code === 'no_credits' || err.code === 402) { st.innerHTML = ''; AS.paywall(); }
          else st.innerHTML = '<div class="callout err">' + u.icon('alert') + '<span>' + esc(err.message) + '</span></div>';
        } finally { btn.disabled = false; }
      });
    },
  };
})(window.AS);
