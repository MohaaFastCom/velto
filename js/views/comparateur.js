/* Vue · Comparateur : 2 ou 3 dossiers côte à côte, la meilleure valeur surlignée en vert sur chaque ligne. */
(function (AS) {
  'use strict';
  var u = AS.u, $ = u.$, esc = u.esc, ui = AS.ui, S = AS.store;

  // dir : 1 = plus grand = mieux, −1 = plus petit = mieux, 0 = pas de meilleure valeur
  var ROWS = [
    ['Score', function (d) { return d.score; }, function (v) { return v + ' / 100'; }, 1],
    ['Verdict', function (d) { return d.score; }, function (v) { return u.verdict(v).label; }, 0],
    ['Prix affiché', function (d) { return d.v.price; }, u.E, -1],
    ['Cote estimée', function (d) { return d.val ? d.val.cote : null; }, u.E, 0],
    ['Écart à la cote', function (d) { return d.gapEur; }, u.signed, -1],
    ['Année', function (d) { return d.v.year || null; }, String, 1],
    ['Kilométrage', function (d) { return d.v.km || null; }, function (v) { return u.N(v) + ' km'; }, -1],
    ['Frais à prévoir', function (d) { return d.prov; }, u.E, -1],
    ['Marge estimée', function (d) { return d.margin.margin; }, u.signed, 1],
  ];

  AS.views.comparateur = {
    title: 'Comparateur',
    render: function (el, p) {
      var all = S.all();
      if (all.length < 2) {
        el.innerHTML = ui.head('Comparateur', 'Compare deux ou trois dossiers côte à côte.') + ui.empty('Il faut au moins 2 dossiers', 'Analyse deux annonces, ou ajoute les trois exemples pour essayer le comparateur.', ui.emptyActions());
        return;
      }
      var ids = (p.ids && p.ids.length ? p.ids.slice() : []).filter(function (id) { return S.get(id); });
      all.forEach(function (d) { if (ids.length < 3 && ids.indexOf(d.id) < 0) ids.push(d.id); });
      ids = ids.slice(0, 3);
      var third = ids.length === 3;

      el.innerHTML = ui.head('Comparateur', 'Sélectionne 2 ou 3 dossiers : la meilleure valeur de chaque ligne passe en vert.') +
        '<section class="card panel"><div class="cmp-pick">' + [0, 1, 2].map(function (i) {
          return '<div class="field"><label for="c-' + i + '">Véhicule ' + (i + 1) + (i === 2 ? ' (facultatif)' : '') + '</label>' + ui.dossierSelect('c-' + i, ids[i] || '', { manual: i === 2 ? 'Aucun' : 'Choisir…' }) + '</div>';
        }).join('') + '</div></section><div id="c-out"></div>';

      function chosen() {
        var seen = {};
        return [0, 1, 2].map(function (i) { return $('#c-' + i, el).value; }).filter(function (id) { if (!id || seen[id]) return false; seen[id] = 1; return true; }).map(S.get).filter(Boolean);
      }
      function paint() {
        var ds = chosen(), out = $('#c-out', el);
        if (ds.length < 2) { out.innerHTML = '<div class="callout">Choisis au moins 2 véhicules différents.</div>'; return; }
        var head = '<tr><th></th>' + ds.map(function (d) { return '<th><div class="cmp-h">' + ui.score(d.score) + '<b>' + ui.name(d) + '</b><small class="muted">' + ui.sub(d) + '</small></div></th>'; }).join('') + '</tr>';
        var body = ROWS.map(function (r) {
          var vals = ds.map(r[1]), nums = vals.filter(function (v) { return v != null; }), best = null;
          if (r[3] && nums.length > 1) {
            var b = r[3] > 0 ? Math.max.apply(null, nums) : Math.min.apply(null, nums);
            if (nums.some(function (v) { return v !== b; })) best = b; // aucune surbrillance si toutes les valeurs sont égales
          }
          return '<tr><th scope="row">' + r[0] + '</th>' + vals.map(function (v) {
            return '<td class="' + (best != null && v === best ? 'best' : '') + '">' + (v == null ? '—' : r[0] === 'Verdict' ? '<span class="pill ' + u.verdict(v).tone + '">' + r[2](v) + '</span>' : r[2](v)) + (best != null && v === best ? ' ' + u.icon('tick') : '') + '</td>';
          }).join('') + '</tr>';
        }).join('');
        out.innerHTML = ui.gate('comparateur', '<div class="card tbl-card"><div class="tbl-wrap"><table class="tbl cmp"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div></div>' +
          '<div class="row mt-m">' + ds.map(function (d) { return '<button class="btn sm" type="button" data-open="' + esc(d.id) + '">Ouvrir ' + esc(AS.vehicleName(d.v)) + '</button>'; }).join('') + '</div>');
      }
      el.addEventListener('change', function (e) { if (e.target.closest('.cmp-pick')) paint(); });
      el.addEventListener('click', function (e) { var b = e.target.closest('[data-open]'); if (b) AS.go('analyse', { id: b.dataset.open }); });
      paint();
    },
  };
})(window.AS);
