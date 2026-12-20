/* VELTO · essai sans compte.
   - 3 analyses offertes avec un compte invité invisible (Supabase auth anonyme, voir auth.js → AS.auth.guest)
   - questionnaire court après chaque analyse offerte : ce qui a plu, ce qui freine avant de payer (table scan_feedback)
   - bandeau « crée ton compte pour garder tes dossiers », fenêtre d'inscription quand les analyses sont épuisées
   À charger après js/auth.js et js/views/*.js, avant js/landing.js. */
(function (AS) {
  'use strict';
  var u = AS.u, $ = u.$, esc = u.esc, root = document.documentElement;
  var guest = AS.guest = {};
  var isGuest = function () { return !!(AS.me && AS.me.anon); };
  var sb = function () { return window.autoscopeSb; };

  var LIKED = ['Le score sur 100', 'La cote du marché', 'Les signaux d’alerte', 'La marge de revente', 'La rapidité', 'Rien de précis'];
  var BLOCK = ['Le prix des formules', 'Je ne sais pas si les estimations sont fiables', '3 analyses me suffisent', 'Je n’achète qu’une voiture', 'Il me manque une fonction', 'Rien, je suis prêt à payer'];
  var RATES = [[1, 'Pas vraiment'], [3, 'Plutôt utile'], [5, 'Très utile']];

  /* ---------- mémoire locale : numéros de scans déjà traités, note déjà donnée ---------- */
  var memKey = function () { return 'as_fb_' + (AS.me.uid || 'x'); };
  var mem = function () { return u.ls(memKey()) || { done: {}, rated: 0 }; };
  var save = function (m) { u.ls(memKey(), m); };

  /* ---------- création de compte depuis un compte invité ---------- */
  guest.signup = function (msg) {
    u.ls('as_guest_converting', 1);
    closeAll();
    AS.auth.open('signup', msg);
  };
  guest.converted = function () {
    u.ls('as_guest_converting', null);
    AS.toast('Compte créé : tes analyses et tes dossiers sont conservés.');
    if (!AS.canAnalyse()) AS.go('abonnement');
  };
  /* retour par le lien de l'email de confirmation : on remercie, et on propose les formules si les analyses sont épuisées */
  document.addEventListener('as:access', function once() {
    if (!u.ls('as_guest_converting') || isGuest() || !AS.access) return;
    document.removeEventListener('as:access', once);
    u.ls('as_guest_converting', null);
    AS.toast('Compte activé : tes analyses et tes dossiers sont conservés.');
    if (!AS.canAnalyse()) setTimeout(function () { AS.go('abonnement'); }, 600);
  });

  /* ---------- fenêtres (inscription / limite) ---------- */
  var modal;
  function closeAll() { if (modal) { modal.remove(); modal = null; } root.classList.remove('gm-on'); }
  function openModal(title, text, cta) {
    closeAll();
    modal = document.createElement('div');
    modal.className = 'gm'; modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true'); modal.setAttribute('aria-labelledby', 'gm-t');
    modal.innerHTML = '<div class="gm-card"><span class="gm-ico">' + u.icon('lock') + '</span><h2 id="gm-t">' + esc(title) + '</h2><p>' + esc(text) + '</p>' +
      '<button type="button" class="btn primary block" data-gm-go>' + esc(cta) + '</button><button type="button" class="link-btn" data-gm-x>Plus tard</button></div>';
    modal.addEventListener('click', function (e) {
      if (e.target === modal || e.target.closest('[data-gm-x]')) return closeAll();
      if (e.target.closest('[data-gm-go]')) guest.signup();
    });
    document.body.appendChild(modal); root.classList.add('gm-on');
    var b = $('[data-gm-go]', modal); if (b) b.focus();
  }
  guest.limit = function () {
    openModal('Crée ton compte pour continuer', 'Les essais sans compte sont limités depuis ce réseau. Avec un compte gratuit, tu utilises tes analyses offertes et tu gardes tes dossiers.', 'Créer mon compte');
  };
  /* analyses épuisées : un invité doit d'abord avoir un compte (c'est lui qui est facturé et qui retrouve ses dossiers) */
  var paywall = AS.paywall;
  AS.paywall = function () {
    if (!isGuest()) return paywall.apply(this, arguments);
    openModal('Tes ' + AS.cfg.FREE_ANALYSES + ' analyses offertes sont utilisées', 'Crée ton compte gratuit pour garder tes dossiers, puis choisis la formule qui te convient. Ça prend quelques secondes.', 'Créer mon compte et continuer');
  };
  /* un invité qui choisit une formule passe d'abord par la création du compte, puis reprend son achat */
  var openPay = AS.openPay;
  AS.openPay = function (planId) {
    if (!isGuest()) return openPay.apply(this, arguments);
    u.ls('as_plan_intent', planId); u.ls('as_bill_intent', AS.billing === 'year' ? 'year' : 'month');
    guest.signup('Crée ton compte pour payer : tes analyses et tes dossiers sont conservés.');
  };

  /* ---------- bouton « Créer mon compte » dans la barre du haut + bandeau ---------- */
  var gb;
  function ensureChrome() {
    var plan = $('#top-plan');
    if (plan && !$('.top-guest')) plan.insertAdjacentHTML('beforebegin', '<button type="button" class="btn primary sm top-guest" data-guest-signup>Créer mon compte</button>');
    if (!gb) {
      gb = document.createElement('div'); gb.id = 'gb'; gb.className = 'gb'; gb.setAttribute('role', 'status'); gb.hidden = true;
      gb.innerHTML = '<span class="gb-t"></span><button type="button" class="btn primary sm" data-guest-signup>Créer mon compte</button><button type="button" class="gb-x" data-gb-x aria-label="Masquer">' + u.icon('x') + '</button>';
      document.body.appendChild(gb);
    }
  }
  function paintBanner() {
    ensureChrome();
    var off = sessionStorage.getItem('as_gb_off') === '1';
    var show = AS.mode === 'app' && isGuest() && AS.access && AS.freeUsed() > 0 && !off;
    gb.hidden = !show;
    if (!show) return;
    var left = AS.access.left | 0;
    $('.gb-t', gb).innerHTML = left > 0 ? '<b>' + left + (left > 1 ? ' analyses offertes restantes' : ' analyse offerte restante') + '</b> · crée ton compte pour garder tes dossiers' : '<b>Analyses offertes utilisées</b> · crée ton compte pour continuer';
  }
  document.addEventListener('as:access', paintBanner);
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-guest-signup]')) { e.preventDefault(); guest.signup(); return; }
    if (e.target.closest('[data-gb-x]')) { sessionStorage.setItem('as_gb_off', '1'); gb.hidden = true; }
  });

  /* ---------- questionnaire après une analyse offerte ---------- */
  var fb, fbState;
  function chips(list, name) {
    return list.map(function (t) { return '<button type="button" class="fb-chip" data-' + name + '="' + esc(t) + '" aria-pressed="false">' + esc(t) + '</button>'; }).join('');
  }
  function closeFeedback() {
    if (!fb) return;
    var el = fb; fb = null; root.classList.remove('fb-on');
    el.classList.remove('on'); setTimeout(function () { el.remove(); }, 400);
  }
  function openFeedback(scanNo, kind) {
    if (fb || AS.mode !== 'app' || modal) return;
    var m = mem(); if (m.done[scanNo]) return;
    var short = !!m.rated;                                   // déjà noté une fois : on ne repose que la question sur le paiement
    fbState = { scan: scanNo, kind: kind, rating: null, liked: [], blockers: [], comment: '' };
    fb = document.createElement('div'); fb.id = 'fb'; fb.className = 'fb'; fb.setAttribute('role', 'dialog'); fb.setAttribute('aria-labelledby', 'fb-t');
    fb.innerHTML = '<button type="button" class="fb-x" data-fb-x aria-label="Fermer">' + u.icon('x') + '</button>' +
      '<div class="fb-s" data-s="1"' + (short ? ' hidden' : '') + '><p class="fb-q" id="fb-t">Ce résultat t’est utile ?</p><div class="fb-rate">' + RATES.map(function (r) { return '<button type="button" data-rate="' + r[0] + '">' + r[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="fb-s" data-s="2"' + (short ? '' : ' hidden') + '>' +
      (short ? '' : '<fieldset><legend>Ce que tu as aimé</legend><div class="fb-chips">' + chips(LIKED, 'liked') + '</div></fieldset>') +
      '<fieldset><legend id="' + (short ? 'fb-t' : 'fb-t2') + '">Ce qui te freinerait pour payer</legend><div class="fb-chips">' + chips(BLOCK, 'blocker') + '</div></fieldset>' +
      '<label class="sr" for="fb-c">Autre chose à nous dire</label><textarea id="fb-c" class="input" rows="2" maxlength="600" placeholder="Autre chose à nous dire ? (facultatif)"></textarea>' +
      '<div class="fb-foot"><button type="button" class="link-btn" data-fb-x>Plus tard</button><button type="button" class="btn primary sm" data-fb-send>Envoyer</button></div></div>' +
      '<div class="fb-s" data-s="3" hidden><p class="fb-q">Merci, ça nous aide vraiment.</p><p class="fb-sub"></p></div>';
    document.body.appendChild(fb); root.classList.add('fb-on');
    requestAnimationFrame(function () { requestAnimationFrame(function () { if (fb) fb.classList.add('on'); }); });

    fb.addEventListener('click', function (e) {
      var t = e.target;
      if (t.closest('[data-fb-x]')) { m = mem(); m.done[scanNo] = 1; save(m); return closeFeedback(); }
      var r = t.closest('[data-rate]');
      if (r) { fbState.rating = +r.dataset.rate; step(2); return; }
      var c = t.closest('.fb-chip');
      if (c) {
        var on = c.getAttribute('aria-pressed') !== 'true'; c.setAttribute('aria-pressed', String(on));
        var key = c.dataset.liked != null ? 'liked' : 'blockers', val = c.dataset.liked != null ? c.dataset.liked : c.dataset.blocker;
        var arr = fbState[key]; var i = arr.indexOf(val);
        if (on && i < 0) arr.push(val); if (!on && i >= 0) arr.splice(i, 1);
        return;
      }
      if (t.closest('[data-fb-send]')) send();
    });
    var first = $('[data-s]:not([hidden]) button', fb); if (first) first.focus({ preventScroll: true });
  }
  function step(n) {
    fb.querySelectorAll('[data-s]').forEach(function (s) { s.hidden = s.dataset.s !== String(n); });
    var f = $('[data-s="' + n + '"] button', fb); if (f) f.focus({ preventScroll: true });
  }
  async function send() {
    var s = fbState, btn = $('[data-fb-send]', fb), cm = $('#fb-c', fb);
    s.comment = (cm && cm.value || '').trim().slice(0, 600);
    if (btn) btn.disabled = true;
    var row = { is_guest: isGuest(), scan_number: s.scan, kind: s.kind, rating: s.rating, liked: s.liked, blockers: s.blockers, comment: s.comment || null };
    try { var r = await sb().from('scan_feedback').insert(row); if (r.error) throw r.error; } catch (e) { /* la réponse est perdue sans bloquer l'utilisateur */ }
    var m = mem(); m.done[s.scan] = 1; if (s.rating) m.rated = 1; save(m);
    if (!fb) return;
    var thanks = $('[data-s="3"] .fb-sub', fb);
    if (isGuest()) thanks.innerHTML = 'Crée ton compte pour garder tes dossiers.<button type="button" class="btn primary sm" data-guest-signup>Créer mon compte</button>';
    else { thanks.remove(); setTimeout(closeFeedback, 1600); }
    step(3);
  }

  /* ---------- détection d'un scan terminé ---------- */
  function scanDone(kind, wait) {
    if (AS.tier() !== 'free' || AS.packed()) return;           // le questionnaire ne concerne que les analyses offertes
    var n = AS.freeUsed(); if (!n) return;
    setTimeout(function () { openFeedback(n, kind); }, wait);
  }
  var analyseUrl = AS.analyseUrl;
  if (analyseUrl) AS.analyseUrl = async function () {
    var d = await analyseUrl.apply(this, arguments);
    scanDone('analyse', 3500);
    return d;
  };
  /* recherche par critères : la vue interroge la fonction scan jusqu'à SUCCEEDED, on repère cette réponse une seule fois par run */
  var seen = {}, rawFetch = window.fetch;
  window.fetch = async function (input, init) {
    var r = await rawFetch.apply(this, arguments);
    try {
      var url = String(typeof input === 'string' ? input : input.url), run = /[?&]runId=([\w-]+)/.exec(url);
      if (run && AS.cfg && url.indexOf(AS.cfg.API) === 0 && String((init && init.method) || 'GET').toUpperCase() === 'GET' && !seen[run[1]]) {
        r.clone().json().then(function (j) { if (j && j.status === 'SUCCEEDED' && !seen[run[1]]) { seen[run[1]] = 1; scanDone('recherche', 5000); } }, function () {});
      }
    } catch (e) {}
    return r;
  };

  /* ---------- état général ---------- */
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeAll(); } });
  ensureChrome();
})(window.AS);
