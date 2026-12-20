/* VELTO · authentification Supabase (front) — logique d'origine conservée :
   connexion Google + email / mot de passe, sessions, jeton ajouté aux appels des fonctions Netlify,
   crédits (table `profiles`, RPC consume_scan), validation avant déconnexion.
   Nouveautés : vraie page de connexion / inscription (plus de fenêtre sur fond flouté), paiement par Stripe (AS.config.STRIPE). */
window.AS = window.AS || {};
(function (AS) {
  'use strict';
  var u = AS.u, esc = u.esc;
  var SB_URL = 'https://akapxeqoktgbpkmvoabd.supabase.co';
  var SB_KEY = 'sb_publishable_C8LzRY7t0fzW22fX1b7yiQ_FgMd9dUa'; // clé publique : peut rester côté navigateur
  var BACK = location.origin + location.pathname;               // retour des emails (confirmation, réinitialisation)
  var root = document.documentElement;
  var NO_SCAN = 'Plus d’analyse disponible : choisis une formule pour continuer.';

  var auth = AS.auth = { sb: null };
  var q = function (s, r) { return (r || document).querySelector(s); };
  var ov, pay, card, current = 'login', recovery = false, flash = null, raw = null, booted = false, sess = null;
  var anonOf = function (s) { return !!(s && s.user && s.user.is_anonymous); };
  auth.isAnon = function () { return anonOf(sess); };
  var ICO = function (n) { return '<svg class="ico" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; };

  /* ---------- le service d'authentification est indispensable ---------- */
  function unavailable() {
    root.classList.remove('auth-pending');
    document.body.insertAdjacentHTML('afterbegin', '<div class="modal" style="display:grid;place-items:center;text-align:center"><div class="modal-card"><h2>Service indisponible</h2><p class="sub">L’authentification n’a pas pu être chargée. Recharge la page.</p></div></div>');
  }
  if (!window.supabase) {
    auth.init = unavailable; auth.open = function () {}; auth.openPassword = function () {}; auth.logout = function () {};
    return;
  }

  /* ---------- liens reçus par email (#access_token=…) : retirés de l'URL avant le routeur ---------- */
  var hp = new URLSearchParams(location.hash.slice(1));
  var fromMail = hp.has('access_token') || hp.has('error_description');
  if (fromMail) history.replaceState(null, '', location.pathname + location.search);

  var sb = auth.sb = window.autoscopeSb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });

  /* ---------- chaque appel aux fonctions scan / ad embarque le jeton de session ---------- */
  var rawFetch = window.fetch.bind(window);
  var isApi = function (url) { return url.indexOf(AS.cfg.API) === 0 || url.indexOf(AS.cfg.AD_API) === 0 || url.indexOf(AS.cfg.CHECK_API) === 0; };
  window.fetch = async function (input, init) {
    init = init || {};
    var url = String(typeof input === 'string' ? input : input.url);
    if (!isApi(url)) return rawFetch(input, init);
    var isStart = String(init.method || 'GET').toUpperCase() === 'POST' && url.indexOf(AS.cfg.CHECK_API) !== 0; // check-ads ne consomme pas de crédit
    if (isStart && raw && !can(raw)) { AS.paywall(); var e = new Error(NO_SCAN); e.code = 'no_credits'; throw e; }
    var s = (await sb.auth.getSession()).data.session; // rafraîchit le jeton s'il a expiré
    if (!s) { auth.open('login', 'Connecte-toi pour analyser une annonce.'); var e2 = new Error('Connexion requise.'); e2.code = 'auth'; throw e2; }
    var headers = Object.assign({}, init.headers || {}, { Authorization: 'Bearer ' + s.access_token });
    var r = await rawFetch(input, Object.assign({}, init, { headers: headers }));
    if (r.status === 401) sb.auth.signOut({ scope: 'local' });
    if (isStart && r.status === 429 && auth.isAnon()) { r.clone().json().then(function (j) { if (j && j.code === 'anon_limit' && AS.guest) AS.guest.limit(); }, function () {}); }
    if (isStart && r.status === 402) { raw = Object.assign({}, raw || {}, { is_pro: false, scans_remaining: 0 }); renderAccess(); AS.paywall(); }
    else if (isStart && r.ok) loadAccess(); // met à jour le compteur
    return r;
  };

  /* ---------- messages d'erreur en français ---------- */
  var MAP = [
    [/invalid login credentials/i, 'Email ou mot de passe incorrect.'],
    [/email not confirmed/i, 'Email non confirmé : clique sur le lien reçu par email.'],
    [/already registered|already been registered/i, 'Un compte existe déjà avec cet email.'],
    [/at least|weak/i, 'Mot de passe trop faible (8 caractères minimum).'],
    [/different from the old|same password/i, 'Le nouveau mot de passe doit être différent de l’ancien.'],
    [/rate limit|too many/i, 'Trop de tentatives. Réessaie dans quelques minutes.'],
    [/provider is not enabled|unsupported provider/i, 'La connexion Google n’est pas encore activée. Utilise ton email.'],
    [/failed to fetch|network/i, 'Connexion impossible. Vérifie ton réseau.'],
  ];
  var fr = function (e) { return (MAP.filter(function (m) { return m[0].test((e && e.message) || ''); })[0] || [])[1] || (e && e.message) || 'Erreur inattendue.'; };

  /* ---------- champs et vues ---------- */
  // champ de la page de connexion (icône à gauche, œil pour le mot de passe)
  var AF = function (name, label, type, ac, icon, o) {
    o = o || {};
    return '<div class="ap-field' + (o.eye ? ' has-eye' : '') + '"><div class="ap-lbl"><label for="a-' + name + '">' + label + '</label>' + (o.side || '') + '</div>' + ICO(icon) +
      '<input id="a-' + name + '" name="' + name + '" type="' + type + '" autocomplete="' + ac + '" class="input"' + (o.ph ? ' placeholder="' + o.ph + '"' : '') + (type === 'email' ? ' inputmode="email" autocapitalize="off" spellcheck="false"' : '') + '>' +
      (o.eye ? '<button type="button" class="eye" data-eye aria-label="Afficher le mot de passe">' + ICO('eye') + '</button>' : '') + '</div>';
  };
  // champ de la fenêtre « changer de mot de passe »
  var F = function (name, label, type, ac) { return '<div class="field"><label for="a-' + name + '">' + label + '</label><input id="a-' + name + '" name="' + name + '" type="' + type + '" autocomplete="' + ac + '" class="input"></div>'; };
  var SEG = function (n) { return '<div class="seg" role="group" aria-label="Connexion ou création de compte">' + [['login', 'Connexion'], ['signup', 'Créer un compte']].map(function (t) { return '<button type="button" data-v="' + t[0] + '" aria-pressed="' + (t[0] === n) + '">' + t[1] + '</button>'; }).join('') + '</div>'; };
  var GOOGLE = '<button type="button" data-google class="btn-google"><svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>Continuer avec Google</button><div class="or">ou par email</div>';
  var TERMS = '<p class="ap-hint">En créant un compte, tu acceptes les <a href="conditions-generales.html" target="_blank" rel="noopener"><u>conditions générales</u></a> et la <a href="confidentialite.html" target="_blank" rel="noopener"><u>politique de confidentialité</u></a>.</p>';

  var P = { // vues de la page de connexion
    login: { t: 'Content de te revoir.', s: 'Connecte-toi pour retrouver tes dossiers et ton tableau de bord.', seg: 1, g: 1, cta: 'Se connecter',
      b: AF('email', 'Email', 'email', 'email', 'mail', { ph: 'toi@exemple.fr' }) + AF('password', 'Mot de passe', 'password', 'current-password', 'lock', { eye: 1, ph: '••••••••', side: '<button type="button" data-v="forgot">Oublié ?</button>' }) },
    signup: { t: 'Crée ton compte.', s: '3 analyses ou recherches offertes, sans carte bancaire.', seg: 1, g: 1, cta: 'Créer mon compte', after: TERMS,
      b: AF('name', 'Nom complet', 'text', 'name', 'user', { ph: 'Prénom Nom' }) + AF('email', 'Email', 'email', 'email', 'mail', { ph: 'toi@exemple.fr' }) + AF('password', 'Mot de passe (8 caractères minimum)', 'password', 'new-password', 'lock', { eye: 1 }) },
    forgot: { t: 'Mot de passe oublié', s: 'Indique ton email : tu recevras un lien pour en choisir un nouveau.', cta: 'Envoyer le lien', back: ['login', '← Retour à la connexion'],
      b: AF('email', 'Email', 'email', 'email', 'mail', { ph: 'toi@exemple.fr' }) },
    recovery: { t: 'Nouveau mot de passe', s: 'Choisis un nouveau mot de passe pour ton compte VELTO.', cta: 'Enregistrer',
      b: AF('password', 'Nouveau mot de passe', 'password', 'new-password', 'lock', { eye: 1 }) + AF('password2', 'Confirmer le mot de passe', 'password', 'new-password', 'lock', { eye: 1 }) },
  };
  var PW = { t: 'Changer de mot de passe', s: 'Saisis ton mot de passe actuel, puis le nouveau.', cta: 'Mettre à jour',
    b: F('current', 'Mot de passe actuel', 'password', 'current-password') + F('password', 'Nouveau mot de passe', 'password', 'new-password') + F('password2', 'Confirmer le nouveau mot de passe', 'password', 'new-password') };

  var TITLES = { login: 'Connexion', signup: 'Créer un compte', forgot: 'Mot de passe oublié', recovery: 'Nouveau mot de passe' };
  var shown = function () { return ov && ov.style.display !== 'none'; };
  var hide = function () { if (ov) ov.style.display = 'none'; };
  function say(text, ok) { var m = q('#a-msg', current === 'password' ? ov : card); if (!m) return; m.textContent = text || ''; m.className = 'modal-msg ' + (ok ? 'ok' : 'err'); }

  /* page de connexion / inscription (vue plein écran, plus de fenêtre flottante) */
  function pageView(name, msg) {
    current = name;
    var v = P[name];
    card.innerHTML = '<span class="ap-ctx"><i>'+ICO('car')+'</i>Pour continuer vers <b>ton espace VELTO</b></span>' +
      '<h1 id="ap-title">' + v.t + '</h1><p class="sub">' + (name === 'signup' && auth.isAnon() ? 'Garde tes analyses et tes dossiers : ton compte est prêt en quelques secondes.' : v.s) + '</p>' + (v.seg ? SEG(name) : '') + (v.g ? GOOGLE : '') +
      '<form novalidate>' + v.b + '<p id="a-msg" role="alert" class="modal-msg"></p><button id="a-go" class="btn go block" type="submit">' + v.cta + '</button></form>' +
      (v.back ? '<div class="ap-links"><button type="button" data-v="' + v.back[0] + '" class="link-btn">' + v.back[1] + '</button></div>' : '') + (v.after || '') +
      (v.seg ? '<ul class="ap-mobile-vals"><li>' + ICO('tick') + 'Score sur 100 et cote du marché</li><li>' + ICO('tick') + 'Analyse d’annonce et recherche par critères</li><li>' + ICO('tick') + 'Tes dossiers enregistrés sur tous tes appareils</li></ul>' : '');
    if (msg) say(msg, /^Compte créé|^Si un compte/.test(msg));
    document.title = TITLES[name] + ' · VELTO';
    if (matchMedia('(min-width:700px)').matches) { var first = q('input', card); if (first) first.focus({ preventScroll: true }); }
  }
  function slug(name, replace) {
    var h = name === 'signup' ? '#inscription' : '#connexion';
    if (location.hash === h) return;
    history[replace ? 'replaceState' : 'pushState'](null, '', location.pathname + location.search + h);
  }
  function showAuth(name, msg, mode) { // mode : 'push' (défaut), 'replace' ou 'none' (le hash est déjà bon)
    name = P[name] ? name : 'login';
    var was = AS.mode === 'auth';
    pageView(name, msg);
    if (!was) AS.setMode('auth');
    if (mode !== 'none' && (name === 'login' || name === 'signup')) slug(name, mode === 'replace' || was);
    document.title = TITLES[name] + ' · VELTO';
    root.classList.remove('auth-pending');
  }
  function leaveAuth() {
    if (recovery) return;
    AS.setMode(sess ? 'app' : 'landing');
    if (/^#(connexion|inscription)$/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
  }
  /* fenêtre solide, uniquement pour « changer de mot de passe » depuis le compte */
  function passwordDialog() {
    current = 'password';
    ov.innerHTML = '<div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="a-title"><h2 id="a-title">' + PW.t + '</h2><p class="sub">' + PW.s + '</p>' +
      '<form novalidate>' + PW.b + '<p id="a-msg" role="alert" class="modal-msg"></p><button id="a-go" class="btn primary block" type="submit">' + PW.cta + '</button></form>' +
      '<button type="button" data-close class="link-btn" style="width:100%;margin-top:6px">Fermer</button></div>';
    ov.style.display = 'flex'; var first = q('input', ov); if (first) first.focus();
  }
  auth.open = function (name, msg) { showAuth(name === 'signup' ? 'signup' : 'login', msg); };
  auth.openPassword = passwordDialog;

  var need = function (f, keys) { if (keys.some(function (k) { return !f[k]; })) throw new Error('Remplis tous les champs.'); };
  var pw = function (p) { if (p.length < 8) throw new Error('Mot de passe trop faible (8 caractères minimum).'); };
  var same = function (f) { pw(f.password); if (f.password !== f.password2) throw new Error('Les deux mots de passe ne correspondent pas.'); };

  async function google() {
    say('');
    var r = auth.isAnon()
      ? await sb.auth.linkIdentity({ provider: 'google', options: { redirectTo: BACK } })
      : await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: BACK } });
    if (r.error) say(fr(r.error));
  }

  var H = {
    async login(f) { need(f, ['email', 'password']); var r = await sb.auth.signInWithPassword({ email: f.email, password: f.password }); if (r.error) throw r.error; },
    async signup(f) {
      need(f, ['name', 'email', 'password']); pw(f.password);
      if (auth.isAnon()) { // compte invité → compte réel : même identifiant, donc dossiers et solde conservés
        var up = await sb.auth.updateUser({ email: f.email, password: f.password, data: { name: f.name.trim() } }, { emailRedirectTo: BACK });
        if (up.error) throw up.error;
        if (up.data && up.data.user && !up.data.user.is_anonymous) return; // confirmation d'email désactivée : déjà converti
        say('Presque fini : clique sur le lien reçu par email pour activer ton compte. Tes analyses et tes dossiers sont conservés.', 1);
        return;
      }
      var r = await sb.auth.signUp({ email: f.email, password: f.password, options: { data: { name: f.name.trim() }, emailRedirectTo: BACK } });
      if (r.error) throw r.error;
      if (r.data.user && Array.isArray(r.data.user.identities) && !r.data.user.identities.length) throw new Error('Un compte existe déjà avec cet email.');
      if (!r.data.session) say('Compte créé. Clique sur le lien reçu par email pour l’activer, puis connecte-toi.', 1);
    },
    async forgot(f) { need(f, ['email']); var r = await sb.auth.resetPasswordForEmail(f.email, { redirectTo: BACK }); if (r.error) throw r.error; say('Si un compte existe pour cet email, un lien vient d’être envoyé.', 1); },
    async recovery(f) {
      need(f, ['password', 'password2']); same(f);
      var r = await sb.auth.updateUser({ password: f.password }); if (r.error) throw r.error;
      recovery = false; apply((await sb.auth.getSession()).data.session);
    },
    async password(f) {
      need(f, ['current', 'password', 'password2']); same(f);
      var s = (await sb.auth.getSession()).data.session;
      var chk = await sb.auth.signInWithPassword({ email: s.user.email, password: f.current });
      if (chk.error) throw new Error('Mot de passe actuel incorrect.');
      var r = await sb.auth.updateUser({ password: f.password }); if (r.error) throw r.error;
      say('Mot de passe modifié ✓', 1); setTimeout(hide, 1200);
    },
  };

  /* ---------- session → application ---------- */
  function wantedFromHash() { return location.hash === '#inscription' ? 'signup' : location.hash === '#connexion' ? 'login' : null; }
  function apply(session) {
    var wasAnon = anonOf(sess), isAnon = anonOf(session);
    sess = session;
    root.classList.toggle('is-guest', isAnon);
    if (!session) {
      AS.me = { name: '', email: '', city: '', uid: '' }; raw = null; AS.access = null;
      var want = wantedFromHash();
      if (recovery) showAuth('recovery', null, 'none');
      else if (flash) { showAuth('login', flash, 'replace'); }
      else if (AS.mode === 'auth') root.classList.remove('auth-pending');
      else if (want) showAuth(want, null, 'none');
      else { AS.setMode('landing'); root.classList.remove('auth-pending'); }
      flash = null; return;
    }
    if (recovery) { showAuth('recovery', null, 'none'); return; }
    var usr = session.user, m = usr.user_metadata || {};
    AS.me = { name: (m.name || m.full_name || '').trim() || (usr.email || '').split('@')[0] || (isAnon ? 'Invité' : ''), email: usr.email || '', city: m.city || '', uid: usr.id, anon: isAnon };
    if (!(current === 'password' && shown())) hide();
    var first = !booted; booted = true;
    if (isAnon && AS.mode === 'auth') { root.classList.remove('auth-pending'); return; } // l'invité crée son compte : on ne le renvoie pas dans l'application
    var converted = wasAnon && !isAnon;
    AS.setMode('app'); root.classList.remove('auth-pending');
    AS.store.pull();
    if (AS.welcome && !isAnon) AS.welcome.check(usr);   /* page « Parle-nous de toi » (une seule fois), jamais pour un invité */
    setTimeout(function () { loadAccess().then(function () { if (first || converted) intents(); if (converted && AS.guest) AS.guest.converted(); }); }, 0); // hors du callback d'auth (évite tout blocage du client)
  }
  /* un lien collé, une recherche saisie ou un forfait choisi avant la connexion est repris après */
  function intents() {
    if (payOk()) return;
    var url = u.ls('as_pending_url'), plan = u.ls('as_plan_intent'), srch = u.ls('as_pending_search');
    if (plan) { u.ls('as_plan_intent', null); AS.billing = u.ls('as_bill_intent') === 'year' ? 'year' : 'month'; u.ls('as_bill_intent', null); AS.go('abonnement'); if (plan === 'acheteur' || plan === 'pro' || plan === 'pack') setTimeout(function () { AS.openPay(plan); }, 150); return; }
    if (srch) { u.ls('as_pending_search', null); AS.go('recherche', { filters: srch, run: true }); return; }
    if (url) { u.ls('as_pending_url', null); AS.go('analyse', { url: url, run: true }); }
  }

  /* retour de Stripe (?payment=success) : bannière de confirmation, puis le solde se met à jour dès que le webhook a crédité le compte */
  (function () {
    var q = new URLSearchParams(location.search);
    if (q.get('payment') === 'success') {
      u.ls('as_pay_ok', Date.now());
      q.delete('payment'); var qs = q.toString();
      try { history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash); } catch (e) {}
    }
  })();
  function payOk() {
    var ts = +u.ls('as_pay_ok'); if (!ts) return false;
    u.ls('as_pay_ok', null); if (Date.now() - ts > 30 * 60 * 1000) return false;
    var el = document.getElementById('pay-banner');
    if (el) el.remove();
    el = document.createElement('div'); el.id = 'pay-banner'; el.setAttribute('role', 'status');
    el.innerHTML = '<span class="pb-ico">' + u.icon('tick') + '</span><span><b>Paiement validé !</b> +10 crédits ajoutés à votre compte.</span><button type="button" aria-label="Fermer">' + u.icon('x') + '</button>';
    document.body.appendChild(el);
    var close = function () { el.classList.remove('on'); setTimeout(function () { el.remove(); }, 400); };
    el.querySelector('button').addEventListener('click', close);
    requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add('on'); }); });
    setTimeout(close, 9000);
    AS.go('dashboard');
    /* le webhook peut arriver quelques secondes après la redirection : on relit le solde jusqu'à ce qu'il bouge */
    var start = raw ? raw.scans_remaining | 0 : 0, n = 0;
    (function poll() { loadAccess().then(function () { if ((raw && raw.scans_remaining | 0) !== start || ++n >= 10) { if (AS.refreshChrome) AS.refreshChrome(); return; } setTimeout(poll, 2000); }); })();
    return true;
  }

  auth.saveProfile = async function (name, city) {
    name = (name || '').trim(); city = (city || '').trim();
    if (!name) throw new Error('Le nom est obligatoire.');
    var r = await sb.auth.updateUser({ data: { name: name, city: city } });
    if (r.error) throw r.error;
    AS.me.name = name; AS.me.city = city; AS.refreshChrome();
  };
  auth.errorText = fr;
  auth.intents = intents;

  /* ---------- essai sans compte : un compte invité invisible (auth anonyme), 3 analyses offertes ---------- */
  auth.guest = async function (fallbackMsg) {
    if (sess) { if (AS.mode !== 'app') AS.setMode('app'); intents(); return true; }
    try {
      var r = await sb.auth.signInAnonymously();
      if (r.error) throw r.error;
      return true;
    } catch (e) { // connexions anonymes désactivées ou réseau coupé : on retombe sur l'inscription classique
      showAuth('signup', fallbackMsg || 'Crée ton compte pour lancer l’analyse : 3 analyses ou recherches offertes.');
      return false;
    }
  };

  /* ---------- accès : crédits restants, forfait ----------
     Découverte : 3 crédits à l'inscription · Acheteur : 30 / mois · Revendeur Pro : 150 / mois (plan 'pro', is_pro = false) */
  var can = function (a) { return !!a && (a.is_pro || a.scans_remaining > 0); };
  async function loadAccess() {
    try {
      var r = await sb.from('profiles').select('is_pro,scans_remaining,plan').maybeSingle();
      if (r.error) throw r.error;
      if (!r.data && auth.isAnon()) { // le trigger d'inscription n'a pas créé le profil de l'invité : on le crée (3 analyses offertes)
        await sb.rpc('velto_ensure_profile');
        r = await sb.from('profiles').select('is_pro,scans_remaining,plan').maybeSingle();
        if (r.error) throw r.error;
      }
      raw = r.data || { is_pro: false, scans_remaining: 0, plan: null };
    } catch (e) { /* table absente ou réseau : on garde l'état précédent, le serveur reste juge */ }
    renderAccess();
    return raw;
  }
  auth.refresh = loadAccess;
  function renderAccess() {
    var a = raw; if (!a) return;
    var plan = a.plan === 'decouverte' ? null : a.plan;
    AS.access = { paid: !!a.is_pro || !!plan, pro: !!a.is_pro, left: a.scans_remaining | 0, plan: a.is_pro ? 'pro' : plan, loaded: true };
    window.autoscopeAccess = AS.access;
    document.dispatchEvent(new CustomEvent('as:access'));
  }

  /* ---------- paiement : Stripe (liens de paiement dans js/config.js) ---------- */
  function closePay() { pay.style.display = 'none'; }
  function stripeUrl(planId) {
    var base = planId === 'pack' && AS.PACK ? AS.PACK.url : ((AS.billing === 'year' ? AS.cfg.STRIPE_YEAR : AS.cfg.STRIPE) || {})[planId];
    if (!base) return '';
    try {
      var url = new URL(base);
      if (AS.me.email) url.searchParams.set('prefilled_email', AS.me.email);
      if (AS.me.uid) url.searchParams.set('client_reference_id', AS.me.uid);
      return url.toString();
    } catch (e) { return base; }
  }
  AS.openPay = function (planId) {
    var p = AS.PLANS.filter(function (x) { return x.id === planId; })[0] || (planId === 'pack' ? AS.PACK : null);
    if (!p || !p.price) return;
    if (AS.billing === 'year' && !p.priceYear) AS.billing = 'month';
    var href = stripeUrl(planId);
    /* lien Stripe configuré : on y va directement, sans fenêtre intermédiaire (même onglet : jamais bloqué par le navigateur) */
    if (href) { location.href = href; return; }
    /* pas encore de lien Stripe pour ce forfait : on propose de nous contacter */
    pay.innerHTML = '<div class="modal-card"><h2>' + esc(p.name) + '</h2>' +
      '<div class="callout" style="margin-top:18px">Le paiement par carte via Stripe ouvre très bientôt. Écris-nous pour activer ' + esc(p.name) + ' dès maintenant : on te répond rapidement.</div>' +
      '<button type="button" class="btn primary block" style="margin-top:16px" data-quote>Être prévenu / nous contacter</button>' +
      '<button type="button" class="link-btn" data-pclose style="width:100%;margin-top:8px">Fermer</button></div>';
    pay.style.display = 'flex';
  };

  /* ---------- déconnexion avec seconde validation ---------- */
  function confirmLogout() {
    if (q('#logout-ok')) return;
    var box = document.createElement('div');
    box.id = 'logout-ok'; box.className = 'modal'; box.style.cssText = 'display:flex;z-index:310'; box.setAttribute('role', 'alertdialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'logout-t');
    box.innerHTML = '<div class="modal-card" style="max-width:380px;text-align:center"><h2 id="logout-t" style="font-size:22px">' + (auth.isAnon() ? 'Quitter sans compte ?' : 'Se déconnecter ?') + '</h2><p class="sub">' + (auth.isAnon() ? 'Tu n’as pas encore de compte : tes analyses seront perdues. Crée ton compte gratuit pour les garder.' : 'Tes dossiers restent enregistrés. Tu devras te reconnecter pour lancer une analyse.') + '</p>' +
      '<div class="fgrid" style="margin-top:22px"><button type="button" class="btn" data-no>Annuler</button><button type="button" class="btn primary" data-yes>Se déconnecter</button></div></div>';
    var prev = document.activeElement;
    var close = function () { box.remove(); removeEventListener('keydown', esc2, true); if (prev && prev.focus) prev.focus(); };
    var esc2 = function (e) { if (e.key === 'Escape') close(); };
    box.addEventListener('click', function (e) { if (e.target === box || e.target.closest('[data-no]')) return close(); if (e.target.closest('[data-yes]')) { close(); sb.auth.signOut({ scope: 'local' }); } });
    addEventListener('keydown', esc2, true);
    document.body.appendChild(box); q('[data-no]', box).focus();
  }
  auth.logout = confirmLogout;

  /* ---------- initialisation ---------- */
  auth.init = async function () {
    card = q('#ap-card');
    ov = document.createElement('div'); ov.id = 'auth'; ov.className = 'modal'; ov.style.display = 'none'; document.body.appendChild(ov);
    pay = document.createElement('div'); pay.id = 'pay'; pay.className = 'modal'; pay.style.display = 'none'; document.body.appendChild(pay);

    var onSubmit = async function (e) {
      e.preventDefault();
      var f = {}; new FormData(e.target).forEach(function (val, k) { f[k] = val; });
      if (f.email) f.email = f.email.trim();
      var btn = q('#a-go', e.currentTarget), label = btn.textContent;
      btn.disabled = true; btn.innerHTML = '<span class="spin"></span>' + label; say('');
      try { await H[current](f); } catch (err) { say(fr(err)); } finally { btn.disabled = false; btn.textContent = label; }
    };
    card.addEventListener('submit', onSubmit);
    ov.addEventListener('submit', onSubmit);
    card.addEventListener('click', function (e) {
      if (e.target.closest('[data-google]')) return google();
      var eye = e.target.closest('[data-eye]');
      if (eye) { var inp = q('input', eye.parentNode), t = inp.type === 'password'; inp.type = t ? 'text' : 'password'; eye.setAttribute('aria-label', t ? 'Masquer le mot de passe' : 'Afficher le mot de passe'); return; }
      var v = e.target.closest('[data-v]'); if (v) showAuth(v.dataset.v, null, 'replace');
    });
    ov.addEventListener('click', function (e) { if (e.target.closest('[data-close]') || e.target === ov) hide(); });
    document.addEventListener('click', function (e) { // « Retour au site »
      var h = e.target.closest('[data-home]');
      if (h && AS.mode === 'auth') { e.preventDefault(); leaveAuth(); window.scrollTo(0, 0); }
    });
    pay.addEventListener('click', async function (e) {
      var t = e.target;
      if (t === pay || t.closest('[data-pclose]')) return closePay();
      if (t.closest('[data-quote]')) { closePay(); AS.quote && AS.quote.open(); return; }
      if (t.closest('[data-paid]')) { var af = q('#p-after', pay); if (af) af.hidden = false; } // la page Stripe s'ouvre dans un nouvel onglet
      if (t.closest('[data-check]')) {
        var m = q('#p-msg', pay), before = AS.tier(), beforeLeft = AS.access && AS.access.left; m.textContent = 'Vérification…';
        await loadAccess();
        if (AS.tier() !== before || (AS.access && AS.access.left !== beforeLeft) || (raw && raw.is_pro)) { closePay(); AS.toast('Forfait activé : ' + AS.tierLabel()); AS.route(); } else m.textContent = 'Pas encore activé : réessaie dans quelques minutes.';
      }
    });
    addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (pay.style.display !== 'none') closePay();
      else if (shown()) hide();
    });
    document.addEventListener('click', function (e) { if (e.target.closest('[data-logout]')) confirmLogout(); });
    // bouton « précédent » du navigateur : landing ↔ page de connexion
    addEventListener('hashchange', function () {
      if (AS.mode === 'app') return;
      var w = wantedFromHash();
      if (w) { if (!(AS.mode === 'auth' && current === w)) showAuth(w, null, 'none'); }
      else if (AS.mode === 'auth') leaveAuth();
    });

    // retour d'un lien email (confirmation, changement d'email, réinitialisation)
    if (fromMail) {
      if (hp.get('access_token')) {
        var r = await sb.auth.setSession({ access_token: hp.get('access_token'), refresh_token: hp.get('refresh_token') });
        if (r.error) flash = fr(r.error); else if (hp.get('type') === 'recovery') recovery = true;
      } else flash = hp.get('error_description') || 'Lien invalide ou expiré.';
    }

    sb.auth.onAuthStateChange(function (event, session) {
      if (event === 'PASSWORD_RECOVERY') recovery = true;
      if (event === 'SIGNED_OUT') booted = false;
      apply(session);
    });
    // filet de sécurité : si Supabase ne répond pas, la landing (ou la page de connexion demandée) s'affiche quand même
    setTimeout(function () {
      if (!root.classList.contains('auth-pending')) return;
      var w = wantedFromHash();
      if (w) showAuth(w, null, 'none'); else AS.setMode('landing');
      root.classList.remove('auth-pending');
    }, 5000);
  };
})(window.AS);
