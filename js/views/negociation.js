/* Vue · Négociation : frais à prévoir cochés → offre d'ouverture, prix cible, prix limite + message prêt à envoyer. */
(function (AS) {
  'use strict';
  var u = AS.u, $ = u.$, esc = u.esc, ui = AS.ui, S = AS.store;

  /* formules (exposées pour les tests) */
  AS.calcNego = function (ask, cote, fees) {
    var base = cote > 0 ? Math.min(ask, cote) : ask;
    var limit = u.round(Math.max(0, Math.min(ask, base - fees)), 10);
    var target = u.round(Math.max(0, limit - ask * 0.025), 10);
    var opening = u.round(Math.max(limit - ask * 0.07, ask * 0.7), 10);
    if (opening > target) opening = target;
    return { limit: limit, target: target, opening: opening, base: base };
  };
  AS.buildMessage = function (o) {
    var l = ['Bonjour,', '', 'Votre ' + o.name + (o.detail ? ' (' + o.detail + ')' : '') + ' m’intéresse. Je suis acheteur sérieux et disponible rapidement.', ''];
    var args = [];
    if (o.gap > 0.02) args.push('le prix affiché est ' + u.pct(o.gap * 100, 0) + ' au-dessus de la cote que j’ai relevée pour ce modèle (' + u.E(o.cote) + ')');
    if (o.fees.length) { args.push('des frais sont à prévoir : ' + o.fees.map(function (f) { return f.t.toLowerCase() + (f.v ? ' (' + u.E(f.v) + ')' : ''); }).join(', ')); }
    if (args.length) l.push('Après analyse, ' + args.join(' ; ') + '.', '');
    l.push('Je vous propose ' + u.E(o.opening) + ', et je peux régler rapidement, sur place.', 'Si ce prix ne vous convient pas, dites-moi jusqu’où vous pouvez aller : je reste intéressé.', '', 'Bien cordialement');
    return l.join('\n');
  };

  AS.views.negociation = {
    title: 'Négociation',
    render: function (el, p) {
      var sel = p.id || (S.all()[0] || {}).id || '';
      var fees = AS.FEES.map(function (f) { return { id: f.id, t: f.t, v: f.v, on: false }; });
      // les défauts envoyés par la checklist de visite cochent les frais correspondants ou s'ajoutent en lignes libres
      (p.fees || []).forEach(function (x, i) {
        var m = fees.filter(function (f) { return f.t === x.t; })[0];
        if (m) { m.on = true; if (x.v) m.v = x.v; } else fees.push({ id: 'x' + i, t: x.t, v: x.v || 0, on: true });
      });

      el.innerHTML = ui.head('Négociation', 'Chiffre tes arguments, obtiens trois prix et un message prêt à envoyer au vendeur.') +
        '<div class="calc"><section class="card panel"><div class="field"><label for="n-d">Dossier</label>' + ui.dossierSelect('n-d', sel) + '</div>' +
        '<div class="fgrid mt-m">' + ui.field('n-ask', 'Prix demandé', 12000, '€') + ui.field('n-cote', 'Cote estimée', 12000, '€') + '</div>' +
        '<h3 class="mt-l">Frais à prévoir</h3><ul class="fees" id="n-fees"></ul><p class="small muted">Coche les frais constatés : ils viennent en déduction du prix.</p></section><div id="n-out" class="calc-out"></div></div>';

      var feeList = $('#n-fees', el);
      feeList.innerHTML = fees.map(function (f) {
        return '<li class="fee"><label class="check"><input type="checkbox" data-fee="' + f.id + '"' + (f.on ? ' checked' : '') + '> ' + esc(f.t) + '</label><div class="with-unit"><input class="input" inputmode="numeric" data-amt="' + f.id + '" value="' + f.v + '" aria-label="Montant : ' + esc(f.t) + '"><span>€</span></div></li>';
      }).join('');

      var msgEdited = false;
      function ctx() { var d = S.get($('#n-d', el).value); return d; }
      function paint(keepMsg) {
        var ask = ui.num($('#n-ask', el)), cote = ui.num($('#n-cote', el)), d = ctx();
        var chosen = fees.filter(function (f) { return $('[data-fee="' + f.id + '"]', el).checked; }).map(function (f) { return { t: f.t, v: ui.num($('[data-amt="' + f.id + '"]', el)) }; });
        var total = chosen.reduce(function (s, f) { return s + f.v; }, 0), r = AS.calcNego(ask, cote, total);
        var gap = cote > 0 && ask > 0 ? (ask - cote) / cote : 0;
        var msg = AS.buildMessage({ name: d ? AS.vehicleName(d.v) : 'véhicule', detail: d ? [d.v.year, d.v.km ? u.N(d.v.km) + ' km' : ''].filter(Boolean).join(', ') : '', cote: cote, gap: gap, fees: chosen, opening: r.opening });
        var old = $('#n-msg', el);
        if (!keepMsg || !old || !msgEdited) {
          $('#n-out', el).innerHTML = ui.gate('negociation',
            '<div class="prices"><div class="price card"><span class="lbl">Offre d’ouverture</span><b class="num">' + u.E(r.opening) + '</b><small class="muted">pour démarrer la discussion</small></div>' +
            '<div class="price card main"><span class="lbl">Prix cible</span><b class="num">' + u.E(r.target) + '</b><small class="muted">l’accord que tu vises</small></div>' +
            '<div class="price card"><span class="lbl">Prix limite</span><b class="num">' + u.E(r.limit) + '</b><small class="muted">au-delà, tu t’en vas</small></div></div>' +
            '<section class="card panel"><div class="panel-h"><h3>Message au vendeur</h3><button class="btn sm primary" type="button" id="n-copy">' + u.icon('copy') + 'Copier le message</button></div><textarea class="input" id="n-msg" rows="12" aria-label="Message au vendeur">' + esc(msg) + '</textarea>' +
            '<p class="small muted mt-s">Frais retenus : ' + u.E(total) + ' · Économie visée : ' + u.E(Math.max(0, ask - r.target)) + '</p></section>');
        } else {
          // le message a été modifié à la main : seuls les prix sont mis à jour
          var keep = old.value;
          $('#n-out', el).querySelectorAll('.price b')[0].textContent = u.E(r.opening);
          $('#n-out', el).querySelectorAll('.price b')[1].textContent = u.E(r.target);
          $('#n-out', el).querySelectorAll('.price b')[2].textContent = u.E(r.limit);
          old.value = keep;
        }
      }
      function fill() { var d = ctx(); if (d) { $('#n-ask', el).value = d.v.price; $('#n-cote', el).value = d.val ? d.val.cote : d.v.price; } }
      $('#n-d', el).addEventListener('change', function () { fill(); msgEdited = false; paint(); });
      el.addEventListener('input', function (e) {
        if (e.target.id === 'n-msg') { msgEdited = true; return; }
        if (e.target.closest('.calc')) paint(true);
      });
      el.addEventListener('change', function (e) { if (e.target.matches('[data-fee]')) { msgEdited = false; paint(); } });
      el.addEventListener('click', function (e) { if (e.target.closest('#n-copy')) AS.copy($('#n-msg', el).value, 'Message copié'); });
      fill(); paint();
    },
  };
})(window.AS);
