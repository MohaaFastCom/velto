/* Vue · Tableau de bord : 4 indicateurs, courbe de marge cumulée (Peak Chart), derniers bons plans, forfait, raccourcis. */
(function (AS) {
  'use strict';
  var u = AS.u, $ = u.$, esc = u.esc, ui = AS.ui, S = AS.store;

  /* marge potentielle cumulée sur les bons plans, par jour (14), par mois (12) ou par année (5) */
  AS.cumulSeries = function (deals, period) {
    var now = new Date(), pts = [], i, fmt = function (d, o) { return d.toLocaleDateString('fr-FR', o); };
    function end(i) {
      if (period === 'Jour') return new Date(now.getFullYear(), now.getMonth(), now.getDate() - i, 23, 59, 59, 999);
      if (period === 'Mois') return new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999);
      return new Date(now.getFullYear() - i, 11, 31, 23, 59, 59, 999);
    }
    var n = period === 'Jour' ? 14 : period === 'Mois' ? 12 : 5;
    for (i = n - 1; i >= 0; i--) {
      var e = end(i), sum = 0;
      deals.forEach(function (d) { if (new Date(d.createdAt) <= e) sum += Math.max(0, d.margin.margin); });
      pts.push({ v: Math.round(sum), l: period === 'Jour' ? fmt(e, { day: '2-digit', month: '2-digit' }) : period === 'Mois' ? fmt(e, { month: 'short', year: '2-digit' }) : String(e.getFullYear()) });
    }
    return { data: pts.map(function (p) { return p.v; }), labels: pts.map(function (p) { return p.l; }) };
  };

  AS.views.dashboard = {
    title: 'Tableau de bord',
    render: function (el) {
      var all = S.all(), good = all.filter(AS.isGoodDeal);
      var best = all.reduce(function (m, d) { return Math.max(m, d.score); }, 0);
      var gaps = all.filter(function (d) { return d.gapPct != null; });
      var avgGap = gaps.length ? -gaps.reduce(function (s, d) { return s + d.gapPct; }, 0) / gaps.length * 100 : null;
      var total = good.reduce(function (s, d) { return s + Math.max(0, d.margin.margin); }, 0);
      var hello = (AS.me.name || '').split(' ')[0];

      var kpis = [
        ['Annonces analysées', String(all.length), all.length ? good.length + ' bon' + (good.length > 1 ? 's' : '') + ' plan' + (good.length > 1 ? 's' : '') : 'Aucune pour l’instant', 'car', ''],
        ['Meilleur score', all.length ? best + ' / 100' : '—', all.length ? u.verdict(best).label : 'À débloquer avec une analyse', 'gauge', all.length ? u.tone(best) : ''],
        ['Écart moyen à la cote', avgGap == null ? '—' : u.pct(avgGap), avgGap == null ? 'Aucune cote disponible' : avgGap < 0 ? 'Prix sous la cote' : 'Prix au-dessus de la cote', 'scale', avgGap == null ? '' : avgGap < 0 ? 'good' : 'bad'],
        ['Marge potentielle cumulée', u.E(total), 'Sur tes bons plans', 'euro', total > 0 ? 'good' : ''],
      ];
      var kpiHtml = kpis.map(function (k) { return '<div class="kpi card"><span class="lbl">' + k[0] + '</span><b class="num ' + k[4] + '">' + k[1] + '</b><small class="muted">' + k[2] + '</small></div>'; }).join('');

      var latest = good.slice(0, 5);
      var deals = latest.length ? '<ul class="mini-list">' + latest.map(function (d) {
        return '<li><button type="button" class="mini-row" data-open="' + esc(d.id) + '">' + ui.score(d.score) + '<span class="mini-main"><b>' + ui.name(d) + '</b><small class="muted">' + ui.sub(d) + '</small></span><span class="mini-end"><b class="num good">' + u.signed(d.margin.margin) + '</b><small class="muted">' + u.E(d.v.price) + '</small></span></button></li>';
      }).join('') + '</ul>' : ui.empty('Aucun bon plan pour l’instant', 'Analyse une annonce : si elle est sous la cote avec un gain net positif, elle apparaît ici.', ui.emptyActions());

      var a = AS.access, t = AS.tier(), usedPct = AS.usedPct();
      var planCard = '<section class="card panel plan-card"><div class="panel-h"><h3>Ton forfait</h3><span class="pill info">' + esc(AS.tierLabel()) + '</span></div>' +
        '<p class="plan-q num">' + esc(AS.quotaText()) + '</p><div class="meter"><i style="width:' + usedPct + '%"></i></div>' +
        (AS.packed() ? '<p class="small muted mt-s">Tes crédits n’expirent pas. Besoin de plus ? Un nouveau pack ou un abonnement.</p><button class="btn block mt-m" type="button" data-pay="pack">Racheter un pack · 9,90 €</button><button class="btn ghost block mt-s" type="button" data-go="abonnement">Voir les forfaits</button>' : t === 'free' ? '<p class="small muted mt-s">Les 3 analyses ou recherches offertes servent à tester VELTO. Pour en lancer d’autres, passe à Acheteur ou prends 10 analyses en paiement unique.</p><button class="btn primary block mt-m" type="button" data-go="abonnement">Voir les forfaits</button><button class="btn block mt-s" type="button" data-pay="pack">Pack Particulier · 10 analyses · 9,90 €</button>' : '<p class="small muted mt-s">Forfait actif. Gère-le depuis la page Abonnement.</p><button class="btn block mt-m" type="button" data-go="abonnement">Gérer mon abonnement</button>') + '</section>';

      var shorts = AS.TOOLS.map(function (tl) {
        var lock = !AS.unlocked(tl.id);
        return '<button class="short" type="button" data-go="' + tl.id + '"><span class="short-ico">' + u.icon(tl.icon) + '</span><span>' + esc(tl.name) + '</span>' + (lock ? '<span class="short-lock">' + u.icon('lock') + '</span>' : '') + '</button>';
      }).join('');

      el.innerHTML = ui.head('Tableau de bord', 'État de tes dossiers', '<button class="btn primary" type="button" data-go="analyse">' + u.icon('plus') + 'Analyser une annonce</button>') +
        '<div class="kpis">' + kpiHtml + '</div>' +
        '<div class="dash-grid"><div class="stack"><section class="card panel"><div class="panel-h"><h3>Derniers bons plans</h3><button class="btn ghost sm" type="button" data-go="bons-plans">Tout voir ' + u.icon('arrow') + '</button></div>' + deals + '</section>' + planCard + '</div>' +
        '<section class="card peak-card"><div class="panel-h"><h3>Gain net cumulé</h3></div><div id="peak-host" class="peak-host"></div></section></div>' +
        '<section class="card panel"><div class="panel-h"><h3>Raccourcis</h3></div><div class="shorts">' + shorts + '</div></section>';

      el.addEventListener('click', function (e) { var b = e.target.closest('[data-open]'); if (b) AS.go('analyse', { id: b.dataset.open }); });

      // courbe : s'adapte à la largeur disponible, se met à jour au changement de période
      var host = $('#peak-host', el), width = Math.max(220, Math.min(380, (host.clientWidth || 340) - 8));
      var cur = 'Mois', s = AS.cumulSeries(good, cur), has = good.length > 0;
      var chart = AS.PeakChart(host, {
        width: width, data: s.data, labels: s.labels, value: total, valueSuffix: '€', title: 'Gain net estimé', caption: has ? 'Marge potentielle cumulée de tes bons plans' : 'Analyse une annonce pour démarrer la courbe',
        updatedText: all.length + ' dossier' + (all.length > 1 ? 's' : ''), trend: has ? 'up' : 'none', periods: ['Jour', 'Mois', 'Année'], period: cur, formatValue: function (v) { return u.E(v); }, accent: '#7f93b8', filterExtra: 'brightness(1.1) contrast(1.06)',
        empty: has ? '' : 'Pas encore de gain à tracer',
        onPeriodChange: function (p) { cur = p; var n = AS.cumulSeries(good, p); chart.update({ data: n.data, labels: n.labels, period: p }); },
      });
      AS.onLeave(function () { chart.destroy(); });
    },
  };
})(window.AS);
