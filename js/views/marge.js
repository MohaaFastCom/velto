/* Vue · Marge achat-revente : calcul en temps réel de la marge nette, du prix d'achat maximal et du point mort. */
(function (AS) {
  'use strict';
  var u = AS.u, $ = u.$, ui = AS.ui, S = AS.store;

  /* formules (exposées pour les tests) */
  AS.calcMargin = function (i) {
    var immo = i.days * i.perDay, cost = i.buy + i.remise + i.frais + i.garantie + immo, margin = i.sale - cost;
    var breakEven = i.sale - i.remise - i.frais - i.garantie - immo;
    return { immo: immo, cost: cost, margin: margin, pct: i.buy > 0 ? margin / i.buy * 100 : 0, breakEven: breakEven, maxBuy: breakEven - i.target };
  };

  AS.views.marge = {
    title: 'Marge achat-revente',
    render: function (el, p) {
      var sel = p.id || '';
      var def = { buy: 10000, sale: 11800, remise: 400, frais: AS.cfg.FRAIS, garantie: AS.cfg.GARANTIE, days: 30, perDay: AS.cfg.IMMO_PER_DAY, target: 600 };
      var fields = [['m-buy', 'Prix d’achat', 'buy', '€'], ['m-sale', 'Prix de revente visé', 'sale', '€'], ['m-remise', 'Remise en état', 'remise', '€'], ['m-frais', 'Carte grise et frais', 'frais', '€'], ['m-gar', 'Garantie', 'garantie', '€'], ['m-days', 'Jours d’immobilisation', 'days', 'jours'], ['m-day', 'Coût par jour', 'perDay', '€/jour'], ['m-target', 'Marge cible', 'target', '€']];
      el.innerHTML = ui.head('Marge achat-revente', 'Combien peux-tu gagner, et jusqu’à quel prix peux-tu acheter ?') +
        '<div class="calc"><section class="card panel"><div class="field"><label for="m-d">Pré-remplir avec un dossier</label>' + ui.dossierSelect('m-d', sel, { manual: 'Saisie manuelle' }) + '</div><div class="fgrid mt-m">' +
        fields.map(function (f) { return ui.field(f[0], f[1], def[f[2]], f[3]); }).join('') + '</div></section><div id="m-out" class="calc-out"></div></div>';

      function read() { var o = {}; fields.forEach(function (f) { o[f[2]] = Math.max(0, ui.num($('#' + f[0], el))); }); return o; }
      function write(o) { fields.forEach(function (f) { $('#' + f[0], el).value = Math.round(o[f[2]]); }); }
      function paint() {
        var i = read(), r = AS.calcMargin(i), tone = r.margin >= i.target ? 'good' : r.margin > 0 ? 'warn' : 'bad';
        var msg = r.margin >= i.target ? 'Objectif atteint : la marge dépasse ta cible.' : r.margin > 0 ? 'Rentable, mais sous ta marge cible.' : 'À perte aux prix saisis.';
        $('#m-out', el).innerHTML = ui.gate('marge',
          '<section class="card panel result ' + tone + '"><span class="lbl">Marge nette estimée</span><b class="big num ' + tone + '">' + u.signed(r.margin) + '</b><p class="small">' + u.pct(r.pct) + ' du prix d’achat · ' + msg + '</p></section>' +
          '<div class="stats two"><div class="stat card"><span class="lbl">Prix d’achat maximal</span><b class="num">' + u.E(r.maxBuy) + '</b><small class="muted">pour atteindre ' + u.E(i.target) + ' de marge</small></div>' +
          '<div class="stat card"><span class="lbl">Point mort</span><b class="num">' + u.E(r.breakEven) + '</b><small class="muted">prix d’achat à ne pas dépasser</small></div></div>' +
          '<section class="card panel"><h3>Détail du coût</h3><dl class="ledger"><div><dt>Prix d’achat</dt><dd>' + u.E(i.buy) + '</dd></div><div><dt>Remise en état</dt><dd>' + u.E(i.remise) + '</dd></div><div><dt>Carte grise et frais</dt><dd>' + u.E(i.frais) + '</dd></div><div><dt>Garantie</dt><dd>' + u.E(i.garantie) + '</dd></div><div><dt>Immobilisation (' + u.N(i.days) + ' j × ' + u.E(i.perDay) + ')</dt><dd>' + u.E(r.immo) + '</dd></div><div><dt><b>Coût total</b></dt><dd>' + u.E(r.cost) + '</dd></div><div><dt>Prix de revente</dt><dd>' + u.E(i.sale) + '</dd></div></dl></section>');
      }
      $('#m-d', el).addEventListener('change', function (e) {
        var d = S.get(e.target.value);
        if (d) { var m = d.margin; write({ buy: d.v.price, sale: m.sale, remise: m.remise, frais: m.frais, garantie: m.garantie, days: m.days, perDay: AS.cfg.IMMO_PER_DAY, target: m.target }); }
        paint();
      });
      el.addEventListener('input', function (e) { if (e.target.matches('.calc input')) paint(); });
      if (sel && S.get(sel)) { $('#m-d', el).dispatchEvent(new Event('change')); } else paint();
    },
  };
})(window.AS);
