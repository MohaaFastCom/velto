/* Vue · Abonnement : forfait actuel, consommation, sélecteur Mensuel / Annuel et cartes d'offres (prêt à être relié à Stripe).
   Le profil vit désormais dans la vue « Profil ». Fournit aussi la carte de forfait et le sélecteur partagés avec la landing. */
(function (AS) {
  'use strict';
  var u = AS.u, $ = u.$, $$ = u.$$, esc = u.esc, ui = AS.ui;

  /* Pack Particulier : 10 crédits en paiement unique (lien de paiement Stripe, sans abonnement) */
  AS.PACK = { id: 'pack', name: 'Pack Particulier', price: 9.9, credits: 10, url: 'https://buy.stripe.com/14A28t3VAaITb1O1ro4ow05', button: 'Acheter le pack',
    features: [{ t: '10 analyses complètes d’annonces' }, { t: 'Crédits sans expiration' }, { t: 'Idéal pour sécuriser l’achat de ta voiture' }] };
  /* mode : 'site' (visiteur : connexion d'abord) ou 'app' (connecté : Stripe directement) */
  ui.packCard = function (mode) {
    var p = AS.PACK, btn = mode === 'app' ? 'data-pay="pack"' : 'data-plan-pick="pack"';
    return '<article class="pack-card"><div class="pack-main"><span class="pack-tag">Paiement unique · Sans abonnement</span>' +
      '<h3>' + esc(p.name) + '</h3><p class="pack-price"><b class="num">' + AS.price(p.price) + '</b><span>pour ' + p.credits + ' analyses</span></p></div>' +
      '<ul class="pack-feat">' + p.features.map(function (f) { return '<li>' + u.icon('tick') + esc(f.t) + '</li>'; }).join('') + '</ul>' +
      '<div class="pack-cta"><button class="btn pack-btn lg" type="button" ' + btn + '>' + esc(p.button) + ' ' + u.icon('arrow') + '</button><small class="tiny muted">Paiement sécurisé par Stripe</small></div></article>';
  };

  var saving = function (p) { return Math.round((p.price * 12 - p.priceYear) * 100) / 100; };
  var maxSaving = function () { return AS.PLANS.reduce(function (m, p) { return p.priceYear ? Math.max(m, saving(p)) : m; }, 0); };

  /* mode : 'site' (landing, visiteur) ou 'app' (connecté). Les deux prix (mensuel / annuel) sont rendus ensemble
     et permutés en CSS : aucun re-rendu, donc aucune saccade au changement de période. */
  ui.planCard = function (p, mode, current, idx) {
    var isCur = current === p.id, free = p.price === 0, quote = !!p.quote;
    var cta;
    if (quote) cta = '<button class="btn block" type="button" data-quote>' + esc(p.button) + '</button>';
    else if (mode === 'app') {
      cta = free || isCur ? '<button class="btn block" type="button" disabled>' + (isCur ? 'Forfait actuel' : 'Inclus') + '</button>'
        : '<button class="btn block ' + (p.popular ? 'primary' : 'dark') + '" type="button" data-pay="' + p.id + '">' + esc(p.button) + '</button>';
    } else {
      cta = '<button class="btn block ' + (p.popular ? 'primary' : free ? '' : 'dark') + '" type="button" data-plan-pick="' + p.id + '">' + esc(p.button) + '</button>';
    }
    var price, sub;
    if (quote) { price = '<p class="plan-price quote"><b>' + esc(p.priceLabel || 'Sur devis') + '</b></p>'; sub = '<p class="tiny muted plan-sub">' + esc(p.note || '') + '</p>'; }
    else if (free) { price = '<p class="plan-price"><b class="num">0 €</b></p>'; sub = '<p class="tiny muted plan-sub">Sans carte bancaire</p>'; }
    else {
      price = '<div class="swap"><p class="plan-price only-m"><b class="num">' + AS.price(p.price) + '</b><span class="muted"> ' + esc(p.period || '/ mois') + '</span></p>' +
        '<p class="plan-price only-y"><b class="num">' + AS.price(p.priceYear) + '</b><span class="muted"> / an</span></p></div>';
      sub = '<div class="swap plan-sub"><p class="tiny muted only-m">' + esc(p.note || '') + '</p>' +
        '<p class="tiny only-y"><span class="muted">Soit ' + AS.price(Math.round(p.priceYear / 12 * 100) / 100) + ' / mois</span> <span class="save">−' + AS.price(saving(p)) + ' / an</span></p></div>';
    }
    var flag = isCur ? '<span class="plan-flag cur">Ton forfait</span>' : p.popular ? '<span class="plan-flag">Populaire</span>' : '';
    return '<article class="plan card' + (p.popular ? ' popular' : '') + (quote ? ' ent' : '') + (isCur ? ' current' : '') + '" style="--i:' + (idx || 0) + '"><div class="plan-top"><h3>' + esc(p.name) + '</h3>' + flag + '</div>' +
      '<p class="small muted plan-desc">' + esc(p.description) + '</p>' + price + sub + cta +
      '<ul class="plan-feat">' + p.features.map(function (f) { return '<li><span class="pf-ico">' + u.icon(f.i) + '</span>' + esc(f.t) + '</li>'; }).join('') + '</ul>' +
      '<div class="plan-inc"><h4>' + esc(p.includesTitle) + '</h4><ul>' + p.includes.map(function (t) { return '<li><span class="pf-chk">' + u.icon('tick') + '</span>' + esc(t) + '</li>'; }).join('') + '</ul></div></article>';
  };

  /* capsule coulissante Mensuel / Annuel puis cartes de forfait dans `grid` */
  ui.plansWithToggle = function (grid, mode, current) {
    var parent = grid.parentNode, old = parent.querySelector('.bill-wrap'); if (old) old.remove();
    var bar = document.createElement('div'); bar.className = 'bill-wrap';
    bar.innerHTML = '<div class="bill-switch" role="group" aria-label="Période de facturation"><span class="bill-thumb" aria-hidden="true"></span>' +
      '<button type="button" data-pick="month">Mensuel</button><button type="button" data-pick="year">Annuel<span class="bill-off">2 mois offerts</span></button></div>' +
      '<p class="bill-hint" aria-live="polite"><span></span></p>';
    parent.insertBefore(bar, grid);
    grid.classList.add('plans-live');
    grid.innerHTML = AS.PLANS.map(function (p, i) { return ui.planCard(p, mode, current, i); }).join('');
    var sw = $('.bill-switch', bar), hint = $('.bill-hint span', bar);
    function sync(animate) {
      var y = AS.billing === 'year';
      sw.dataset.state = y ? 'year' : 'month'; grid.dataset.bill = y ? 'year' : 'month';
      $$('[data-pick]', sw).forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.pick === (y ? 'year' : 'month'))); });
      var txt = y ? 'Facturé une fois par an : tu économises jusqu’à ' + AS.price(maxSaving()) + '.' : 'Passe à l’annuel et économise jusqu’à ' + AS.price(maxSaving()) + ' par an.';
      if (!animate) { hint.textContent = txt; return; }
      hint.classList.add('out');
      setTimeout(function () { hint.textContent = txt; hint.classList.remove('out'); }, 160);
    }
    sw.addEventListener('click', function (e) { var b = e.target.closest('[data-pick]'); if (!b) return; var n = b.dataset.pick === 'year' ? 'year' : 'month'; if (n === AS.billing) return; AS.billing = n; sync(true); });
    sw.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); AS.billing = e.key === 'ArrowRight' ? 'year' : 'month'; sync(true); $('[aria-pressed="true"]', sw).focus(); } });
    /* halo qui suit le pointeur sur la carte survolée */
    grid.addEventListener('pointermove', function (e) {
      var c = e.target.closest('.plan'); if (!c) return;
      var r = c.getBoundingClientRect(); c.style.setProperty('--mx', (e.clientX - r.left) + 'px'); c.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
    sync(false);
  };

  AS.views.abonnement = {
    title: 'Abonnement',
    render: function (el) {
      var t = AS.tier(), planId = t === 'free' ? 'decouverte' : t === 'buyer' ? 'acheteur' : 'pro';
      var pct = AS.usedPct();
      var packed = t === 'free' && AS.access && AS.access.left > AS.cfg.FREE_ANALYSES;
      var desc = packed ? 'Tu disposes de ' + AS.access.left + ' analyses ou recherches, sans expiration. Elles ne se renouvellent pas : rachète un pack ou passe à un abonnement quand tu veux.' : t === 'free' ? 'Tu disposes de ' + AS.cfg.FREE_ANALYSES + ' analyses ou recherches offertes pour tester VELTO.'
        : 'Jusqu’à ' + (t === 'pro' ? AS.cfg.PRO_ANALYSES : AS.cfg.BUYER_ANALYSES) + ' analyses ou recherches par mois. Forfait actif, sans engagement.';
      el.innerHTML = ui.head('Abonnement', 'Ton forfait, ta consommation et les formules disponibles.', '<button class="btn" type="button" data-go="profil">' + u.icon('user') + 'Mon profil</button><button class="btn" type="button" id="ab-refresh">Actualiser mon accès</button>') +
        '<section class="card ab-hero"><div><span class="lbl">Forfait actuel</span><h2>' + esc(AS.tierLabel()) + '</h2><span class="pill ' + (t === 'free' && !packed ? 'info' : 'good') + '">' + (packed ? 'Pack' : t === 'free' ? 'Offert' : 'Actif') + '</span><p class="muted small">' + desc + '</p></div>' +
        '<div class="ab-use"><div class="row between"><span class="lbl">Consommation</span><b class="num">' + esc(AS.quotaText()) + '</b></div><div class="ab-meter"><i data-w="' + pct + '"></i></div></div></section>' +
        '<div class="ab-sec"><h2>Choisis ta formule</h2><p class="muted">Sans engagement, résiliable à tout moment.</p></div>' +
        '<div class="plans app" id="ab-plans"></div><div id="ab-pack" class="mt-m"></div>' +
        '<p class="small muted center-t mt-m stripe-note">' + u.icon('lock') + 'Paiement par carte sécurisé par <b>Stripe</b>. Sans engagement : tu peux résilier à tout moment.' + (AS.cfg.STRIPE_PORTAL ? ' <a class="link-btn" href="' + esc(AS.cfg.STRIPE_PORTAL) + '" target="_blank" rel="noopener noreferrer">Gérer mon abonnement</a>' : '') + '</p>';

      ui.plansWithToggle($('#ab-plans', el), 'app', planId);
      $('#ab-pack', el).innerHTML = ui.packCard('app');
      var bar = $('.ab-meter i', el); requestAnimationFrame(function () { requestAnimationFrame(function () { bar.style.width = bar.dataset.w + '%'; }); });
      $('#ab-refresh', el).addEventListener('click', async function (e) {
        var b = e.currentTarget; b.disabled = true;
        try { var before = AS.tier(); await AS.auth.refresh(); AS.toast(AS.tier() !== before ? 'Forfait mis à jour : ' + AS.tierLabel() : 'Accès à jour'); } finally { b.disabled = false; }
      });
    },
  };
})(window.AS);
