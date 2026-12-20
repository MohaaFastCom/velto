/* Vue · Fiabilité du modèle : note /100, fiabilité par organe, pannes connues par tranche de kilomètres. */
(function (AS) {
  'use strict';
  var u = AS.u, $ = u.$, esc = u.esc, ui = AS.ui, S = AS.store;
  var STATE = { past: ['Déjà passé', 'Tranche dépassée'], now: ['Maintenant', 'À surveiller'], soon: ['Bientôt', 'Dans moins de 30 000 km'], later: ['Plus tard', 'À anticiper'] };
  var tone = function (s) { return s >= 75 ? 'good' : s >= 55 ? 'warn' : 'bad'; };

  AS.views.fiabilite = {
    title: 'Fiabilité du modèle',
    render: function (el, p) {
      var brands = Object.keys(AS.MODELS), sel = p.id || (S.all()[0] || {}).id || '';
      var man = { brand: 'PEUGEOT', model: '308', fuel: 'diesel', year: String(u.thisYear() - 6), km: '90000' };

      el.innerHTML = ui.head('Fiabilité du modèle', 'La note, les organes fragiles et les pannes connues, au kilométrage de ta voiture.') +
        '<section class="card panel"><div class="fgrid"><div class="field"><label for="f-d">Véhicule analysé</label>' + ui.dossierSelect('f-d', sel) + '</div><p class="small muted" style="align-self:end">Choisis un dossier ou saisis la marque, le modèle, la motorisation et le kilométrage.</p></div>' +
        '<div class="fgrid f5" id="f-man" style="margin-top:16px">' +
        '<div class="field"><label for="f-b">Marque</label><select class="select input" id="f-b">' + brands.map(function (b) { return '<option' + (b === man.brand ? ' selected' : '') + '>' + b + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label for="f-m">Modèle</label><select class="select input" id="f-m"></select></div>' +
        '<div class="field"><label for="f-f">Motorisation</label><select class="select input" id="f-f">' + [['essence', 'Essence'], ['diesel', 'Diesel'], ['hybride', 'Hybride'], ['electrique', 'Électrique']].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === man.fuel ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>' +
        ui.field('f-y', 'Année', man.year, '') + ui.field('f-k', 'Kilométrage', man.km, 'km') + '</div></section><div id="f-out"></div>';

      var dsel = $('#f-d', el), bsel = $('#f-b', el), msel = $('#f-m', el), out = $('#f-out', el), manual = $('#f-man', el);
      function fillModels() { msel.innerHTML = AS.MODELS[bsel.value].map(function (m) { return '<option' + (m === man.model ? ' selected' : '') + '>' + esc(m) + '</option>'; }).join(''); }
      fillModels();

      function vehicle() {
        var d = dsel.value && S.get(dsel.value);
        if (d) return { v: d.v, label: ui.name(d) };
        var b = bsel.value, cap = b.charAt(0) + b.slice(1).toLowerCase();
        var v = { brand: cap, model: msel.value, version: '', fuel: $('#f-f', el).value, year: ui.num($('#f-y', el)) || u.thisYear() - 5, km: ui.num($('#f-k', el)) || 0, gearbox: 'Manuelle', title: '' };
        return { v: v, label: esc(cap + ' ' + msel.value) + ' · ' + v.year };
      }

      function paint() {
        manual.style.display = dsel.value ? 'none' : '';
        var s = vehicle(), v = s.v, r = AS.reliability(v), km = v.km || 0;
        var organs = r.organs.map(function (o) { return '<div class="wrow"><div class="wrow-h"><span>' + esc(o[0]) + '</span><b class="num ' + tone(o[1]) + '">' + o[1] + ' <small class="muted">/ 100</small></b></div><div class="meter"><i style="width:' + o[1] + '%;background:var(--' + tone(o[1]) + ')"></i></div></div>'; }).join('');
        var issues = r.issues.length ? r.issues.map(function (i) {
          var st = STATE[i.state];
          return '<li class="issue ' + i.state + '"><div class="issue-km"><b class="num">' + u.N(i.from) + ' – ' + u.N(i.to) + ' km</b><span class="pill ' + (i.state === 'now' ? 'bad' : i.state === 'soon' ? 'warn' : i.state === 'past' ? '' : 'info') + '">' + st[0] + '</span></div><div class="issue-main"><p>' + esc(i.text) + '</p><small class="muted">Probabilité estimée ' + Math.round(i.p * 100) + ' %</small></div><div class="issue-cost num"><b>' + (i.max ? u.N(i.min) + ' – ' + u.E(i.max) : 'À vérifier') + '</b><small class="muted">coût moyen ' + (i.max ? u.E((i.min + i.max) / 2) : '—') + '</small></div></li>';
        }).join('') : '<li class="muted">Aucune panne répertoriée pour cette famille de motorisation.</li>';

        out.innerHTML = ui.gate('fiabilite',
          '<div class="cols c-1-2"><section class="card panel rel-top"><p class="eyebrow">' + s.label + ' · ' + u.N(km) + ' km</p>' +
          '<div class="rel-score">' + ui.ring(r.score, 132) + '<div><h3>' + (r.score >= 75 ? 'Plutôt fiable' : r.score >= 55 ? 'Fiabilité moyenne' : 'Fiabilité à risque') + '</h3><p class="small muted">' + esc(r.name) + (r.matched ? '' : ' (estimation générique)') + '</p></div></div>' +
          '<p class="small muted mt-m">' + esc(r.note || '') + '</p>' +
          '<dl class="ledger mt-m"><div><dt>Frais probables à court terme</dt><dd>' + u.E(r.provision) + '</dd></div><div><dt>Provision à 4 ans</dt><dd>' + u.E(r.horizon) + '</dd></div></dl></section>' +
          '<section class="card panel"><h3>Fiabilité par organe</h3><div class="wrows">' + organs + '</div></section></div>' +
          '<section class="card panel"><div class="panel-h"><h3>Pannes connues par tranche de kilomètres</h3></div><ul class="issues">' + issues + '</ul>' +
          '<p class="small muted mt-m">Base indicative issue des problèmes couramment signalés par famille de motorisation. Elle ne remplace ni un diagnostic ni l’historique réel du véhicule.</p></section>');
      }
      dsel.addEventListener('change', paint);
      bsel.addEventListener('change', function () { man.model = ''; fillModels(); paint(); });
      el.addEventListener('input', function (e) { if (e.target.closest('#f-man')) paint(); });
      paint();
    },
  };
})(window.AS);
