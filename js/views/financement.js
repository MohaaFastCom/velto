/* Vue · Simulateur de financement : mensualité, montant emprunté, coût des intérêts, budget maximal accessible. */
(function (AS) {
  'use strict';
  var u = AS.u, $ = u.$, ui = AS.ui, S = AS.store;

  AS.calcLoan = function (i) {
    var P = Math.max(0, i.price - i.apport), n = i.months, r = i.rate / 1200;
    var pm = n <= 0 ? 0 : r === 0 ? P / n : P * r / (1 - Math.pow(1 + r, -n));
    var maxLoan = r === 0 ? i.maxPm * n : i.maxPm * (1 - Math.pow(1 + r, -n)) / r;
    return { loan: P, pm: pm, total: pm * n, interest: pm * n - P, maxLoan: maxLoan, maxBudget: maxLoan + i.apport };
  };

  AS.views.financement = {
    title: 'Simulateur de financement',
    render: function (el, p) {
      var sel = p.id || '';
      el.innerHTML = ui.head('Simulateur de financement', 'La mensualité d’un crédit auto, et le budget que ta mensualité permet.') +
        '<div class="calc"><section class="card panel"><div class="field"><label for="l-d">Pré-remplir avec un dossier</label>' + ui.dossierSelect('l-d', sel) + '</div><div class="fgrid mt-m">' +
        ui.field('l-price', 'Prix du véhicule', 12000, '€') + ui.field('l-apport', 'Apport', 2000, '€') + ui.field('l-rate', 'Taux annuel (TAEG)', '5,9', '%') + ui.field('l-pm', 'Mensualité maximale souhaitée', 250, '€/mois') + '</div>' +
        '<div class="field mt-m"><label for="l-months">Durée : <b id="l-mv" class="num">48 mois</b></label><input type="range" id="l-months" min="12" max="84" step="6" value="48"></div></section><div id="l-out" class="calc-out"></div></div>';

      var rng = $('#l-months', el);
      function paint() {
        rng.style.setProperty('--p', ((rng.value - rng.min) / (rng.max - rng.min) * 100) + '%');
        $('#l-mv', el).textContent = rng.value + ' mois (' + (rng.value / 12).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' ans)';
        var i = { price: ui.num($('#l-price', el)), apport: Math.min(ui.num($('#l-apport', el)), ui.num($('#l-price', el))), rate: ui.num($('#l-rate', el)), months: +rng.value, maxPm: ui.num($('#l-pm', el)) };
        var r = AS.calcLoan(i);
        $('#l-out', el).innerHTML = ui.gate('financement', '<section class="card panel result good"><span class="lbl">Mensualité</span><b class="big num">' + u.E2(r.pm) + '<small> / mois</small></b><p class="small">sur ' + i.months + ' mois à ' + u.pct(i.rate, 2) + '</p></section>' +
          '<div class="stats two"><div class="stat card"><span class="lbl">Montant emprunté</span><b class="num">' + u.E(r.loan) + '</b><small class="muted">prix − apport</small></div><div class="stat card"><span class="lbl">Coût total des intérêts</span><b class="num">' + u.E(r.interest) + '</b><small class="muted">total remboursé ' + u.E(r.total) + '</small></div></div>' +
          '<section class="card panel"><span class="lbl">Budget maximal accessible</span><b class="big num">' + u.E(r.maxBudget) + '</b><p class="small muted">Avec ' + u.E(i.maxPm) + ' par mois sur ' + i.months + ' mois, tu peux emprunter ' + u.E(r.maxLoan) + '. Ajoute ton apport de ' + u.E(i.apport) + ' pour obtenir ce budget.</p></section>');
      }
      $('#l-d', el).addEventListener('change', function (e) { var d = S.get(e.target.value); if (d) { $('#l-price', el).value = d.v.price; $('#l-apport', el).value = Math.round(d.v.price * 0.15 / 100) * 100; } paint(); });
      el.addEventListener('input', function (e) { if (e.target.matches('.calc input')) paint(); });
      if (sel && S.get(sel)) $('#l-d', el).dispatchEvent(new Event('change')); else paint();
    },
  };
})(window.AS);
