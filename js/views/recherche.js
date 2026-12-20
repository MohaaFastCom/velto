/* Vue · Recherche par critères : budget, marque, modèle, kilométrage, années, motorisation, boîte, ville.
   VELTO lit le marché via la fonction Netlify `scan` (1 crédit par recherche, comme une analyse) puis score et classe les annonces. */
(function (AS) {
  'use strict';
  var u = AS.u, $ = u.$, esc = u.esc, ui = AS.ui, S = AS.store;
  var last = null;       // dernier résultat conservé pendant la session : { rows, meta, filters }
  var sort = 'score';

  async function api(url, opts) {
    var r = await fetch(url, opts), j = {};
    try { j = await r.json(); } catch (e) {}
    if (!r.ok) { var e = new Error(j.error || 'Erreur ' + r.status); e.code = j.code || r.status; throw e; }
    return j;
  }
  var slugMake = function (m) { m = u.norm(m).replace(/\s+/g, '-'); return /^[a-z-]{2,20}$/.test(m) ? m : ''; };

  function readForm(el) {
    var v = function (id) { return $('#sr-' + id, el).value.trim(); };
    return { budget: v('budget'), make: v('make'), model: v('model'), km: v('km'), ymin: v('ymin'), ymax: v('ymax'), fuel: v('fuel'), gear: v('gear'), city: v('city'), clean: $('#sr-clean', el).checked };
  }
  function fill(el, f) {
    f = f || {};
    ['budget', 'make', 'model', 'km', 'ymin', 'ymax', 'fuel', 'gear', 'city'].forEach(function (k) { var i = $('#sr-' + k, el); if (i && f[k] != null) i.value = f[k]; });
    var c = $('#sr-clean', el); if (c) c.checked = !!f.clean;
  }
  var num = function (s) { var n = parseFloat(String(s || '').replace(/\s/g, '').replace(',', '.')); return isFinite(n) && n > 0 ? n : 0; };

  /* lance le scan, suit son avancement, renvoie les dossiers filtrés et classés */
  async function search(f, say) {
    var body = { priceMax: num(f.budget) || 25000, km: num(f.km), yearMin: parseInt(f.ymin, 10) || 0, yearMax: parseInt(f.ymax, 10) || 0 };
    var mk = slugMake(f.make); if (mk) body.make = mk;
    var c = (f.city || '').trim();
    if (/^\d{5}$/.test(c)) { body.zip = c; body.radius = 30; } else if (c) body.city = c;
    say('Lancement de la recherche…');
    var start = await api(AS.cfg.API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    for (var i = 0; i < 80; i++) {
      var j = await api(AS.cfg.API + '?runId=' + encodeURIComponent(start.runId));
      if (j.status === 'SUCCEEDED') {
        return AS.dossiersFromScan(j.items, { budget: num(f.budget) || '', make: f.make, model: f.model, km: f.km, yearMin: f.ymin, yearMax: f.ymax, fuel: f.fuel, gear: f.gear, clean: f.clean });
      }
      if (/FAILED|ABORT|TIMED/.test(j.status || '')) throw new Error('La recherche a échoué. Réessaie dans un instant.');
      say('Lecture des annonces du marché… (' + (i + 1) + ')');
      await u.sleep(3000);
    }
    throw new Error('Délai dépassé : réessaie dans quelques minutes.');
  }

  function sorted(rows) {
    var key = { score: function (d) { return -d.score; }, prix: function (d) { return d.v.price; }, marge: function (d) { return -d.margin.margin; } }[sort];
    var bad = function (d) { return AS.suspectPrice && AS.suspectPrice(d) ? 1 : 0; }; // les prix suspects passent après les autres
    return rows.slice().sort(function (a, b) { return bad(a) - bad(b) || key(a) - key(b); });
  }
  /* pied de carte : Analyser, Enregistrer, lien vers l'annonce d'origine (même carte que « Bons plans » et « Mes dossiers ») */
  function foot(d, saved) {
    var link = /^https:\/\//.test(d.url || '') ? '<a class="btn ghost sm" href="' + u.url(d.url) + '" target="_blank" rel="noopener noreferrer" aria-label="Voir l’annonce d’origine">' + u.icon('arrow') + '</a>' : '';
    return '<div class="vc-actions"><button class="btn sm primary" type="button" data-open="' + esc(d.id) + '">Analyser</button>' +
      '<button class="btn sm" type="button" data-save="' + esc(d.id) + '"' + (saved ? ' disabled' : '') + '>' + (saved ? 'Enregistré' : 'Enregistrer') + '</button>' + link + '</div>';
  }

  AS.views.recherche = {
    title: 'Recherche par critères',
    render: function (el, nav) {
      var fuels = [['', 'Toutes'], ['essence', 'Essence'], ['diesel', 'Diesel'], ['hybride', 'Hybride'], ['electrique', 'Électrique'], ['gpl', 'GPL']];
      var opt = function (a) { return a.map(function (o) { return '<option value="' + o[0] + '">' + o[1] + '</option>'; }).join(''); };
      el.innerHTML = ui.head('Recherche par critères', 'Décris la voiture que tu cherches : VELTO lit le marché et classe les annonces par score. Compte pour 1 analyse.', '<button class="btn" type="button" data-go="analyse">' + u.icon('link') + 'Analyser une annonce</button>') +
        '<section class="card panel"><form id="sr-form" novalidate><div class="sr-grid">' +
        ui.field('sr-budget', 'Budget maximum', '', '€', 'placeholder="15000"') +
        '<div class="field"><label for="sr-make">Marque</label><input class="input" id="sr-make" placeholder="Peugeot" autocomplete="off"></div>' +
        '<div class="field"><label for="sr-model">Modèle</label><input class="input" id="sr-model" placeholder="308" autocomplete="off"></div>' +
        ui.field('sr-km', 'Kilométrage maximum', '', 'km', 'placeholder="100000"') +
        '<div class="field"><label for="sr-ymin">Année minimum</label><input class="input" id="sr-ymin" inputmode="numeric" maxlength="4" placeholder="2016"></div>' +
        '<div class="field"><label for="sr-ymax">Année maximum</label><input class="input" id="sr-ymax" inputmode="numeric" maxlength="4" placeholder="2023"></div>' +
        '<div class="field"><label for="sr-fuel">Motorisation</label><select class="select input" id="sr-fuel">' + opt(fuels) + '</select></div>' +
        '<div class="field"><label for="sr-gear">Boîte de vitesses</label><select class="select input" id="sr-gear">' + opt([['', 'Toutes'], ['Manuelle', 'Manuelle'], ['Automatique', 'Automatique']]) + '</select></div>' +
        '<div class="field w2"><label for="sr-city">Ville ou code postal (facultatif)</label><input class="input" id="sr-city" placeholder="Toute la France" autocomplete="off"></div></div>' +
        '<div class="sr-foot"><label class="check"><input type="checkbox" id="sr-clean"> Écarter les annonces à risque (accidenté, pour pièces…)</label><div class="row"><button class="btn ghost" type="button" id="sr-reset">Réinitialiser</button><button class="btn primary" type="submit" id="sr-go">' + u.icon('search') + 'Lancer la recherche</button></div></div></form>' +
        '<div id="sr-st" aria-live="polite"></div></section><div id="sr-out"></div>';

      var form = $('#sr-form', el), st = $('#sr-st', el), outEl = $('#sr-out', el);
      fill(el, (nav && nav.filters) || u.ls('as_search_filters') || {});

      function paint(fresh) {
        if (!last) { outEl.innerHTML = ''; return; }
        var saved = {}; S.all().forEach(function (d) { saved[d.id] = 1; });
        var rows = sorted(last.rows);
        if (!rows.length) {
          outEl.innerHTML = ui.empty('Aucune annonce ne correspond', 'Sur ' + last.meta.priced + ' annonces lues, aucune ne respecte tous tes critères. Élargis le budget, les années ou le kilométrage, ou retire la boîte ou la motorisation.', '');
          return;
        }
        outEl.innerHTML = '<div class="sr-res-h"><div><h3>' + rows.length + ' annonce' + (rows.length > 1 ? 's' : '') + ' correspondante' + (rows.length > 1 ? 's' : '') + '</h3><p class="small muted">Sur ' + last.meta.priced + ' annonces lues. Classées du meilleur au moins bon score.</p></div>' +
          '<div class="row"><div class="seg" role="group" aria-label="Trier par">' + [['score', 'Score'], ['prix', 'Prix'], ['marge', 'Marge']].map(function (s) { return '<button type="button" data-sort="' + s[0] + '" aria-pressed="' + (sort === s[0]) + '">' + s[1] + '</button>'; }).join('') + '</div>' +
          '<button class="btn sm" type="button" data-saveall>Enregistrer les 10 meilleures</button></div></div>' +
          '<div class="vgrid' + (fresh ? ' fresh' : '') + '">' + rows.map(function (d) { return ui.dealCard(d, { foot: foot(d, saved[d.id]), badge: AS.dealBadge ? AS.dealBadge(d) : '' }); }).join('') + '</div>';
      }
      var find = function (id) { return last && last.rows.filter(function (d) { return d.id === id; })[0]; };

      el.addEventListener('click', function (e) {
        var t = e.target, s = t.closest('[data-sort]');
        if (s) { sort = s.dataset.sort; paint(); return; }
        var o = t.closest('[data-open]'); if (o) { var d = find(o.dataset.open); if (d) { S.add(d); AS.go('analyse', { id: d.id }); } return; }
        var sv = t.closest('[data-save]'); if (sv) { var d2 = find(sv.dataset.save); if (d2) { S.add(d2); AS.toast('Ajouté à tes dossiers'); sv.disabled = true; sv.textContent = 'Enregistré'; } return; }
        if (t.closest('[data-saveall]')) { sorted(last.rows).sort(function (a, b) { return b.score - a.score; }).filter(function (d) { return !(AS.suspectPrice && AS.suspectPrice(d)); }).slice(0, 10).forEach(function (d) { S.add(d); }); AS.toast('10 annonces ajoutées à tes dossiers'); paint(); }
      });
      $('#sr-reset', el).addEventListener('click', function () { form.reset(); u.ls('as_search_filters', null); last = null; st.innerHTML = ''; paint(); });

      async function run() {
        var f = readForm(el);
        if (!f.budget && !f.make && !f.model) { st.innerHTML = '<div class="callout err">' + u.icon('alert') + '<span>Indique au moins un budget, une marque ou un modèle.</span></div>'; return; }
        if (!AS.canAnalyse()) { AS.paywall(); return; }
        var btn = $('#sr-go', el); btn.disabled = true; u.ls('as_search_filters', f);
        var say = function (t) { st.innerHTML = '<div class="callout"><span class="spin"></span>' + esc(t) + '</div>'; };
        try {
          var r = await search(f, say);
          last = { rows: r.dossiers, meta: r, filters: f };
          st.innerHTML = '<div class="callout">' + u.icon('tick') + '<span><b>' + r.dossiers.length + ' résultat' + (r.dossiers.length > 1 ? 's' : '') + '</b> sur ' + r.priced + ' annonces lues.' + (f.budget ? '' : ' Sans budget, VELTO a cherché jusqu’à 25 000 €.') + '</span></div>';
          paint(true);
        } catch (err) {
          if (err.code === 'no_credits' || err.code === 402) { st.innerHTML = ''; AS.paywall(); }
          else st.innerHTML = '<div class="callout err">' + u.icon('alert') + '<span>' + esc(err.message) + '</span></div>';
        } finally { btn.disabled = false; }
      }
      form.addEventListener('submit', function (e) { e.preventDefault(); run(); });
      if (last && !(nav && nav.run)) { paint(); }
      if (nav && nav.run) run();
    },
  };
})(window.AS);
