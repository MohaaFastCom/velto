/* VELTO · noyau de l'application : état (compte, accès, dossiers), routeur, thème, composants d'interface partagés. */
window.AS = window.AS || {};
(function (AS) {
  'use strict';
  var u = AS.u, $ = u.$, $$ = u.$$, esc = u.esc;

  AS.views = {};
  AS.me = { name: '', email: '', city: '', uid: '' };
  AS.access = null;            // { paid, pro, left, plan, loaded } : alimenté par auth.js
  AS.nav = {};                 // paramètres transmis à la prochaine vue (ex. { id: dossier })
  AS.mode = 'landing';
  var cleanups = [];
  AS.onLeave = function (fn) { cleanups.push(fn); };

  /* ================= thème ================= */
  var root = document.documentElement;
  function applyTheme(t) {
    if (t) root.setAttribute('data-theme', t); else root.removeAttribute('data-theme');
    var dark = t !== 'light';
    var use = $('#theme-btn use'); if (use) use.setAttribute('href', dark ? '#i-sun' : '#i-moon');
  }
  AS.toggleTheme = function () {
    var cur = root.getAttribute('data-theme') || 'dark';
    var next = cur === 'dark' ? 'light' : 'dark';
    u.ls('as_theme', next); applyTheme(next);
    document.dispatchEvent(new CustomEvent('as:theme'));
  };

  /* ================= toast et presse-papiers ================= */
  var tt;
  AS.toast = function (msg) {
    var t = $('#toast'); if (!t) return;
    t.textContent = msg; t.classList.add('on');
    clearTimeout(tt); tt = setTimeout(function () { t.classList.remove('on'); }, 2600);
  };
  AS.copy = function (text, ok) {
    function done() { AS.toast(ok || 'Copié dans le presse-papiers'); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { AS.toast('Copie impossible : sélectionne le texte à la main.'); }
      ta.remove();
    }
  };

  /* ================= compte, forfait, accès ================= */
  var RANK = { free: 0, buyer: 1, pro: 2 };
  AS.tier = function () {
    var a = AS.access;
    if (!a) return 'free';
    if (a.pro || a.plan === 'pro') return 'pro';
    if (a.plan === 'marchand' || a.plan === 'acheteur') return 'buyer';
    return 'free';
  };
  AS.packed = function () { var a = AS.access; return AS.tier() === 'free' && !!a && (a.left | 0) > AS.cfg.FREE_ANALYSES; }; // crédits achetés (Pack Particulier), sans abonnement
  AS.tierLabel = function () { return AS.packed() ? 'Pack Particulier' : { free: 'Découverte', buyer: 'Acheteur', pro: 'Revendeur Pro' }[AS.tier()]; };
  AS.unlocked = function (toolId) {
    var t = AS.TOOLS.filter(function (x) { return x.id === toolId; })[0];
    return !t || RANK[AS.tier()] >= RANK[t.tier];
  };
  AS.canAnalyse = function () { var a = AS.access; return !a || a.pro || a.left > 0; }; // inconnu : le serveur reste juge
  AS.freeUsed = function () { var a = AS.access; return a ? Math.max(0, Math.min(AS.cfg.FREE_ANALYSES, AS.cfg.FREE_ANALYSES - (a.left | 0))) : 0; };
  /* plafond d'analyses ou de recherches : 3 offertes, 30 / mois (Acheteur), 150 / mois (Revendeur Pro) */
  AS.cap = function () { return { free: AS.cfg.FREE_ANALYSES, buyer: AS.cfg.BUYER_ANALYSES, pro: AS.cfg.PRO_ANALYSES }[AS.tier()]; };
  AS.usedPct = function () {
    var a = AS.access; if (!a) return 0;
    var cap = AS.cap(), left = a.left | 0;
    if (a.pro && !left) return 0;
    if (AS.packed()) return 0;
    return Math.max(0, Math.min(100, (cap - left) / cap * 100));
  };
  AS.quotaText = function () {
    var a = AS.access, t = AS.tier();
    if (!a) return '…';
    if (AS.packed()) return (a.left | 0) + ' analyses restantes';
    if (t === 'free') return AS.freeUsed() + ' / ' + AS.cfg.FREE_ANALYSES + ' offertes utilisées';
    if (a.pro && !(a.left > 0)) return AS.cap() + ' analyses par mois';
    return Math.min(a.left | 0, AS.cap()) + ' / ' + AS.cap() + ' ce mois-ci';
  };
  AS.initials = function () {
    var n = (AS.me.name || AS.me.email || 'A').trim().split(/\s+/);
    return ((n[0] || 'A').charAt(0) + (n.length > 1 ? n[n.length - 1].charAt(0) : '')).toUpperCase();
  };
  AS.refreshChrome = function () {
    var chip = $('#top-plan');
    if (chip) chip.innerHTML = '<b>' + esc(AS.tierLabel()) + '</b><span>' + esc(AS.quotaText()) + '</span>';
    if (AS.sidebar) AS.sidebar.setAccount({ name: AS.me.name || AS.me.email || 'Mon compte', detail: AS.tierLabel(), initials: AS.initials() });
  };

  /* ================= dossiers : stockage local + synchronisation Supabase facultative ================= */
  var S = AS.store = {
    key: function () { return 'as_dossiers_' + (AS.me.uid || 'anon'); },
    all: function () {
      var a = u.ls(S.key()) || [];
      return a.sort(function (x, y) { return String(y.createdAt).localeCompare(String(x.createdAt)); });
    },
    get: function (id) { return S.all().filter(function (d) { return d.id === id; })[0] || null; },
    write: function (a) { u.ls(S.key(), a.slice(0, 300)); },
    add: function (d) {
      var a = S.all().filter(function (x) { return x.id !== d.id && !(d.url && x.url === d.url && !x.demo); });
      a.unshift(d); S.write(a); S.push(d);
      document.dispatchEvent(new CustomEvent('as:dossiers'));
      return d;
    },
    remove: function (id) {
      S.write(S.all().filter(function (d) { return d.id !== id; }));
      var sb = window.autoscopeSb;
      if (sb && AS.me.uid) sb.from('dossiers').delete().eq('id', id).then(function () {}, function () {});
      document.dispatchEvent(new CustomEvent('as:dossiers'));
    },
    addDemos: function () {
      AS.DEMOS.forEach(function (x, i) { var d = AS.demoDossier(i); d.id = 'demo-' + x.key + '-' + (AS.me.uid || 'x').slice(0, 6); d.createdAt = new Date(Date.now() - (3 - i) * 36e5).toISOString(); S.add(d); });
    },
    push: function (d) { // la table `dossiers` est facultative : en cas d'absence, le stockage local suffit
      var sb = window.autoscopeSb;
      if (!sb || !AS.me.uid || d.demo) return;
      sb.from('dossiers').upsert({ id: d.id, data: d, created_at: d.createdAt }).then(function () {}, function () {});
    },
    pull: function () {
      var sb = window.autoscopeSb;
      if (!sb || !AS.me.uid) return;
      sb.from('dossiers').select('id,data,created_at').order('created_at', { ascending: false }).limit(300).then(function (r) {
        if (!r || r.error || !r.data) return;
        var local = S.all(), ids = {};
        local.forEach(function (d) { ids[d.id] = 1; });
        var added = 0;
        r.data.forEach(function (row) { if (row.data && !ids[row.id]) { local.push(row.data); added++; } });
        if (added) { S.write(local); document.dispatchEvent(new CustomEvent('as:dossiers')); }
        // les dossiers créés hors ligne sont envoyés à leur tour
        var remote = {}; r.data.forEach(function (row) { remote[row.id] = 1; });
        local.forEach(function (d) { if (!remote[d.id]) S.push(d); });
      }, function () {});
    },
  };

  /* ================= composants d'interface partagés ================= */
  var ui = AS.ui = {};
  ui.score = function (s) { return '<span class="score ' + u.tone(s) + '">' + s + '</span>'; };
  ui.name = function (d) { return esc(AS.vehicleName(d.v)) + (d.v.year ? ' · ' + d.v.year : ''); };
  ui.sub = function (d) {
    var v = d.v, a = [];
    if (v.km) a.push(u.N(v.km) + ' km'); if (v.fuel) a.push(AS.fuelLabel(v.fuel)); if (v.city) a.push(esc(v.city));
    return a.join(' · ');
  };
  ui.verdict = function (d) { var vd = u.verdict(d.score); return '<span class="pill ' + vd.tone + '">' + vd.label + '</span>'; };
  ui.head = function (title, sub, actions) {
    return '<header class="page-head"><div><h1>' + title + '</h1>' + (sub ? '<p class="muted">' + sub + '</p>' : '') + '</div>' + (actions ? '<div class="row">' + actions + '</div>' : '') + '</header>';
  };
  ui.empty = function (title, text, actions) {
    return '<div class="empty card"><span class="empty-ico">' + u.icon('car') + '</span><h3>' + title + '</h3><p class="muted">' + text + '</p>' + (actions ? '<div class="row center">' + actions + '</div>' : '') + '</div>';
  };
  ui.emptyActions = function () {
    return '<button class="btn primary" type="button" data-go="analyse">Analyser une annonce</button><button class="btn" type="button" data-act="demos">Ajouter 3 exemples</button>';
  };
  /* aperçu verrouillé : le contenu reste visible mais flouté, avec un appel à passer au forfait requis */
  ui.gate = function (toolId, html) {
    if (AS.unlocked(toolId)) return html;
    var t = AS.TOOLS.filter(function (x) { return x.id === toolId; })[0];
    return '<div class="gate"><div class="gate-body" aria-hidden="true" inert>' + html + '</div><div class="gate-cta card"><span class="empty-ico">' + u.icon('lock') + '</span><h3>Inclus dans ' + esc(t.tag) + '</h3><p class="muted small">' + esc(t.name) + ' fait partie du forfait ' + esc(t.tag) + '. Passe au forfait pour l’utiliser avec tes dossiers.</p><button class="btn primary" type="button" data-go="abonnement">Voir les forfaits</button></div></div>';
  };
  ui.dossierSelect = function (id, selected, opts) {
    opts = opts || {};
    var all = S.all(), o = '<option value="">' + (opts.manual || 'Saisie manuelle') + '</option>';
    all.forEach(function (d) { o += '<option value="' + esc(d.id) + '"' + (d.id === selected ? ' selected' : '') + '>' + ui.name(d).replace(/&#183;/g, '·') + ' — ' + u.E(d.v.price) + (d.demo ? ' (exemple)' : '') + '</option>'; });
    return '<select class="select input" id="' + id + '">' + o + '</select>' + (all.length ? '' : '<a class="hint-link" href="#/dossiers" data-go="dossiers">Aucun dossier enregistré : en ajouter dans Mes dossiers</a>');
  };
  ui.field = function (id, label, val, unit, extra) {
    return '<div class="field"><label for="' + id + '">' + label + '</label><div class="with-unit"><input class="input" id="' + id + '" inputmode="decimal" value="' + esc(val) + '" ' + (extra || '') + '>' + (unit ? '<span>' + unit + '</span>' : '') + '</div></div>';
  };
  ui.num = function (el) { var v = parseFloat(String(el.value).replace(/\s/g, '').replace(',', '.')); return isFinite(v) ? v : 0; };
  ui.dossierBadge = function (d) { return d.demo ? '<span class="pill info">Exemple</span>' : ''; };

  /* ================= paywall ================= */
  AS.paywall = function (reason) {
    var m = $('#paywall');
    if (!m) { m = document.createElement('div'); m.id = 'paywall'; m.className = 'modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'pw-t'); document.body.appendChild(m); }
    var plans = AS.PLANS.filter(function (p) { return p.price > 0; }), paid = AS.tier() !== 'free';
    m.innerHTML = '<div class="modal-card paywall"><span class="empty-ico">' + u.icon('lock') + '</span><h2 id="pw-t">' + (paid ? 'Tu as utilisé toutes tes analyses du mois' : 'Tes analyses offertes sont utilisées') + '</h2>' +
      '<p class="sub">' + esc(reason || (paid ? 'Tes dossiers restent consultables. Passe à la formule supérieure ou demande un devis pour plus de volume.' : 'Tes dossiers restent consultables. Choisis une formule pour lancer de nouvelles analyses ou recherches.')) + '</p>' +
      '<div class="pw-plans"><button type="button" class="pw-plan pack" data-pay="pack"><span><b>' + esc(AS.PACK.name) + '</b><small>' + AS.PACK.credits + ' analyses · paiement unique, sans expiration</small></span><span class="pw-price">' + AS.price(AS.PACK.price) + '<small>unique</small></span></button>' + plans.map(function (p) {
        return '<button type="button" class="pw-plan' + (p.popular ? ' pop' : '') + '" data-pay="' + p.id + '"><span><b>' + esc(p.name) + '</b><small>' + esc(p.features[0].t) + '</small></span><span class="pw-price">' + AS.price(p.price) + '<small>' + esc(p.period) + '</small></span></button>';
      }).join('') + '<button type="button" class="pw-plan" data-quote><span><b>Entreprise</b><small>Volume, équipe, flotte : sur devis</small></span><span class="pw-price">Devis</span></button></div>' +
      '<p class="tiny muted" style="margin-top:12px">Paiement par carte sécurisé par Stripe. Sans engagement.</p>' +
      '<button class="link-btn" type="button" data-close-pw>Plus tard</button></div>';
    m.style.display = 'block';
    var first = $('[data-pay]', m); if (first) first.focus();
  };
  AS.closePaywall = function () { var m = $('#paywall'); if (m) m.style.display = 'none'; };
  AS.price = function (n) { return (n % 1 ? n.toFixed(2) : String(n)).replace('.', ',') + ' €'; };

  /* ================= routeur ================= */
  AS.routeId = function () {
    var r = (location.hash.match(/^#\/([\w-]+)/) || [])[1] || 'dashboard';
    return AS.views[r] ? r : 'dashboard';
  };
  AS.go = function (r, p) {
    if (AS.mode !== 'app') { if (AS.auth) AS.auth.open('signup'); return; }
    AS.nav = p || {};
    AS.closeDrawer();
    if (location.hash === '#/' + r) AS.route(); else location.hash = '#/' + r;
  };
  var curRoute = null;
  AS.route = function () {
    if (AS.mode !== 'app') return;
    var id = AS.routeId(), v = AS.views[id], host = $('#views');
    cleanups.splice(0).forEach(function (f) { try { f(); } catch (e) {} });
    curRoute = id;
    host.innerHTML = '<section class="view" data-view="' + id + '"></section>';
    var el = host.firstChild;
    document.title = v.title + ' · VELTO';
    try { v.render(el, AS.nav || {}); } catch (e) { console.error(e); el.innerHTML = ui.empty('Un problème est survenu', 'Recharge la page. Si le souci persiste, contacte le support.'); }
    AS.nav = {};
    if (AS.sidebar) AS.sidebar.setActive(id);
    window.scrollTo(0, 0);
    var main = $('.main'); if (main) main.scrollTop = 0;
    el.focus && el.setAttribute('tabindex', '-1');
  };

  /* ================= modes landing / application ================= */
  AS.setMode = function (mode) {
    AS.mode = mode;
    root.classList.toggle('app-on', mode === 'app');
    root.classList.toggle('auth-on', mode === 'auth');
    if (mode === 'app') {
      AS.refreshChrome();
      if (!location.hash.match(/^#\/[\w-]+/)) { var start = AS.prefs && AS.prefs.get('start'); history.replaceState(null, '', '#/' + (start && AS.views[start] ? start : 'dashboard')); }
      AS.route();
    } else if (mode === 'auth') {
      cleanups.splice(0).forEach(function (f) { try { f(); } catch (e) {} });
      window.scrollTo(0, 0);
    } else {
      cleanups.splice(0).forEach(function (f) { try { f(); } catch (e) {} });
      document.title = 'VELTO · Trouve la bonne voiture au bon prix';
      if (/^#\//.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
    }
  };

  /* ================= tiroir mobile ================= */
  AS.openDrawer = function () { root.classList.add('drawer-on'); var b = $('#burger'); if (b) b.setAttribute('aria-expanded', 'true'); };
  AS.closeDrawer = function () { root.classList.remove('drawer-on'); var b = $('#burger'); if (b) b.setAttribute('aria-expanded', 'false'); };

  /* ================= démarrage ================= */
  AS.boot = function () {
    applyTheme(u.ls('as_theme') || 'dark');

    // un seul gestionnaire de clics pour toute l'application
    document.addEventListener('click', function (e) {
      var t = e.target;
      var go = t.closest('[data-go]');
      if (go) { e.preventDefault(); AS.go(go.dataset.go); return; }
      var au = t.closest('[data-auth]');
      if (au) { e.preventDefault(); if (AS.mode === 'app') AS.go('dashboard'); else if (AS.auth) AS.auth.open(au.dataset.auth); return; }
      var act = t.closest('[data-act]');
      if (act && act.dataset.act === 'demos') { S.addDemos(); AS.toast('3 exemples ajoutés à tes dossiers'); AS.route(); return; }
      var pay = t.closest('[data-pay]');
      if (pay) { AS.closePaywall(); if (AS.openPay) AS.openPay(pay.dataset.pay); return; }
      if (t.closest('[data-quote]')) { e.preventDefault(); AS.closePaywall(); if (AS.quote) AS.quote.open(); return; }
      if (t.closest('[data-close-pw]') || t.id === 'paywall') AS.closePaywall();
    });
    addEventListener('keydown', function (e) { if (e.key === 'Escape') { AS.closePaywall(); AS.closeDrawer(); } });
    addEventListener('hashchange', function () { if (AS.mode === 'app') AS.route(); });

    var tb = $('#theme-btn'); if (tb) tb.addEventListener('click', AS.toggleTheme);
    var bg = $('#burger'); if (bg) bg.addEventListener('click', function () { root.classList.contains('drawer-on') ? AS.closeDrawer() : AS.openDrawer(); });
    var sc = $('#side-scrim'); if (sc) sc.addEventListener('click', AS.closeDrawer);

    // barre d'analyse du haut
    var tf = $('#top-form');
    if (tf) tf.addEventListener('submit', function (e) {
      e.preventDefault();
      var inp = $('#top-url'), val = inp.value.trim();
      if (!val) { inp.focus(); return; }
      inp.value = ''; AS.go('analyse', { url: val, run: true });
    });

    // barre latérale en verre
    var host = $('#side-host');
    if (host && AS.GlassSidebar) {
      var tools = AS.TOOLS.reduce(function (m, t) { m[t.id] = t; return m; }, {});
      var item = function (id, label, icon) { return { id: id, label: label, href: '#/' + id, icon: u.icon(icon) }; };
      AS.sidebar = AS.GlassSidebar(host, {
        brand: 'VELTO', brandDetail: 'Achat · Revente', brandLogo: true,
        groups: [
          { label: 'Aperçu', items: [item('dashboard', 'Tableau de bord', 'dash'), item('bons-plans', 'Bons plans', 'tag'), item('dossiers', 'Dossiers', 'folder'), item('assistant', 'Assistant IA', 'spark')] },
          { label: 'Outils', items: ['recherche', 'analyse', 'fiabilite', 'comparateur', 'marge', 'financement', 'negociation', 'checklist'].map(function (id) { return item(id, tools[id].name, tools[id].icon); }) },
          { label: 'Compte', items: [item('reglages', 'Réglages', 'cog'), item('abonnement', 'Abonnement', 'card')] },
        ],
        account: { id: 'reglages', name: 'Mon compte', detail: 'Découverte', initials: 'A', href: '#/reglages' },
        onNavigate: function (it, ev) { ev.preventDefault(); AS.go(it.id); },
      });
    }

    document.addEventListener('as:access', function () {
      AS.refreshChrome();
      var t = AS.tier();
      if (AS.mode === 'app' && AS._tier !== undefined && AS._tier !== t) AS.route();
      AS._tier = t;
      var l = AS.access ? AS.access.left : null;
      if (AS.mode === 'app' && AS._left !== undefined && AS._left !== l && /^(dashboard|abonnement)$/.test(AS.routeId())) AS.route();
      AS._left = l;
    });

    if (AS.report) AS.report.mountTopbar(); // bouton « Signaler un problème » (barre du haut)
    if (AS.landing) AS.landing.init();
    if (AS.auth) AS.auth.init(); else AS.setMode('landing');
  };
})(window.AS);
