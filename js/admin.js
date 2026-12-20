/* VELTO · admin.js : connexion + tableau de bord. La vraie protection est en base (RLS + is_admin()) :
   ici on ne fait que masquer l'interface et afficher les données que Supabase accepte de renvoyer. */
(function () {
  'use strict';
  var SB_URL = 'https://akapxeqoktgbpkmvoabd.supabase.co';
  var SB_KEY = 'sb_publishable_C8LzRY7t0fzW22fX1b7yiQ_FgMd9dUa';
  var sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var n0 = function (n) { return (Number(n) || 0).toLocaleString('fr-FR'); };
  var eur = function (c) { return ((Number(c) || 0) / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }); };
  var pct = function (a, b) { if (!b) return null; var p = a / b * 100; return (p < 10 ? p.toFixed(1) : Math.round(p)).toString().replace('.', ',') + ' %'; };

  var days = 28, metric = 'signups', data = null;
  var todayParis = function () { return new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' }); };
  var shift = function (iso, d) { var t = new Date(iso + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + d); return t.toISOString().slice(0, 10); };
  var frDate = function (iso) { return new Date(iso + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' }); };

  function show(which) { $('#gate').hidden = which !== 'gate'; $('#dash').hidden = which !== 'dash'; }
  function say(sel, msg, bad) { var e = $(sel); e.textContent = msg || ''; e.className = 'msg' + (bad ? ' bad' : ''); }

  /* ---------- connexion ---------- */
  $('#login').addEventListener('submit', async function (e) {
    e.preventDefault();
    var f = new FormData(e.target);
    say('#gate-msg', 'Connexion…');
    var r = await sb.auth.signInWithPassword({ email: String(f.get('email')).trim(), password: String(f.get('password')) });
    if (r.error) return say('#gate-msg', 'E-mail ou mot de passe incorrect.', true);
    say('#gate-msg', '');
    start();
  });
  $('#logout').addEventListener('click', async function () { await sb.auth.signOut(); data = null; show('gate'); });

  /* ---------- chargement ---------- */
  async function start() {
    var s = (await sb.auth.getSession()).data.session;
    if (!s || (s.user && s.user.is_anonymous)) return show('gate');
    show('dash');
    $('#creas-form').day.value = todayParis();
    load();
  }

  async function load() {
    var to = todayParis(), from = shift(to, -(days - 1));
    $('#range-text').textContent = 'Du ' + frDate(from) + ' au ' + frDate(to) + '. Données réelles de ton site.';
    say('#status', 'Chargement…');
    var r = await sb.rpc('admin_overview', { p_from: from, p_to: to });
    if (r.error) {
      if (r.error.code === '42501' || /forbidden/i.test(r.error.message)) {
        await sb.auth.signOut(); show('gate');
        return say('#gate-msg', 'Accès refusé : ce compte n’est pas autorisé.', true);
      }
      return say('#status', 'Chargement impossible : ' + r.error.message + ' (le fichier analytics.sql est-il exécuté ?)', true);
    }
    data = r.data; say('#status', 'Mis à jour à ' + new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }));
    renderKpis(); renderFunnel(); renderChart(); renderSources(); loadCreas();
  }

  /* ---------- rendu ---------- */
  function renderKpis() {
    var d = data, per = days;
    var cards = [
      ['Créas', n0(d.creas.views), 'vues', n0(d.creas.posts) + ' posts publiés', 'Ouvrir les créas', '#creas'],
      ['Trafic', n0(d.visitors), 'visiteurs', n0(Math.round(d.visitors / per)) + ' par jour en moyenne', 'Ouvrir le trafic', '#sources-card'],
      ['Inscriptions', n0(d.signups), 'comptes', n0(d.active7) + ' actifs sur 7 jours', 'Ouvrir les inscriptions', '#daily-card'],
      ['Paiements', eur(d.subs.mrr_cents), 'mois', n0(d.subs.n) + ' abonnés · ARR ' + eur(d.subs.mrr_cents * 12), 'Ouvrir les paiements', '#funnel-card']
    ];
    $('#kpis').innerHTML = cards.map(function (c) {
      return '<article class="card kpi"><h2>' + c[0] + '</h2><p class="big"><b>' + esc(c[1]) + '</b><span>' + c[2] + '</span></p><p class="muted">' + esc(c[3]) + '</p><a class="link" href="' + c[5] + '">' + c[4] + '</a></article>';
    }).join('');
  }

  function renderFunnel() {
    var d = data, social = d.sources.filter(function (s) { return /instagram|tiktok|youtube|snapchat|facebook|^x$/.test(s.source); }).reduce(function (a, s) { return a + s.n; }, 0);
    var rows = [
      ['Vues des créas', n0(d.creas.posts) + ' posts publiés dans la période', d.creas.views],
      ['Visiteurs', n0(social) + ' venus des réseaux', d.visitors],
      ['Analyses lancées', 'invités compris', d.analysed],
      ['Inscriptions', n0(d.active7) + ' actifs sur 7 jours', d.signups],
      ['Pages de paiement', 'ouvertes par un visiteur', d.checkout],
      ['Paiements', eur(d.payments.cents) + ' encaissés', d.payments.n]
    ];
    var max = Math.max.apply(null, rows.map(function (r) { return r[2]; }).concat([1])), lm = Math.log10(max + 1);
    $('#funnel').innerHTML = rows.map(function (r, i) {
      var w = r[2] > 0 ? Math.max(3, Math.log10(r[2] + 1) / lm * 100) : 0;
      var p = i ? pct(r[2], rows[i - 1][2]) : null;
      return '<div class="frow"><div class="flabel"><b>' + r[0] + '</b><span>' + esc(r[1]) + '</span></div>' +
        '<div class="ftrack"><i style="width:' + w.toFixed(1) + '%"></i></div>' +
        '<div class="fval"><b>' + n0(r[2]) + '</b><span>' + (p ? p + ' de l’étape d’avant' : '&nbsp;') + '</span></div></div>';
    }).join('');
  }

  function renderChart() {
    var rows = data.daily || [], W = 560, H = 250, L = 34, B = 26, T = 10, vals = rows.map(function (r) { return r[metric]; });
    var max = Math.max.apply(null, vals.concat([1])), step = max <= 5 ? 1 : Math.ceil(max / 4 / 5) * 5, top = Math.ceil(max / step) * step;
    var bw = (W - L) / Math.max(rows.length, 1), g = '';
    for (var y = 0; y <= top; y += step) {
      var yy = H - B - (H - B - T) * y / top;
      g += '<line x1="' + L + '" x2="' + W + '" y1="' + yy + '" y2="' + yy + '" class="grid"/><text x="' + (L - 6) + '" y="' + (yy + 3) + '" text-anchor="end">' + y + '</text>';
    }
    var bars = rows.map(function (r, i) {
      var h = (H - B - T) * r[metric] / top, x = L + i * bw + bw * .2;
      return '<rect x="' + x.toFixed(1) + '" y="' + (H - B - h).toFixed(1) + '" width="' + Math.max(1.5, bw * .6).toFixed(1) + '" height="' + h.toFixed(1) + '"><title>' + frDate(r.day) + ' : ' + r[metric] + '</title></rect>';
    }).join('');
    var every = Math.ceil(rows.length / 6), lab = rows.map(function (r, i) {
      return i % every ? '' : '<text x="' + (L + i * bw + bw / 2).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle">' + frDate(r.day) + '</text>';
    }).join('');
    $('#chart').innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + (metric === 'signups' ? 'Inscriptions' : 'Visiteurs') + ' par jour">' + g + bars + lab + '</svg>';
    $('#daily-title').textContent = (metric === 'signups' ? 'Inscriptions' : 'Visiteurs') + ' par jour';
  }

  function renderSources() {
    var s = data.sources, max = Math.max.apply(null, s.map(function (x) { return x.n; }).concat([1]));
    $('#sources').innerHTML = s.length ? s.map(function (x) {
      return '<div class="srow"><span>' + esc(x.source) + '</span><div class="ftrack"><i style="width:' + (x.n / max * 100).toFixed(1) + '%"></i></div><b>' + n0(x.n) + '</b></div>';
    }).join('') : '<p class="muted">Aucune visite enregistrée sur la période. Les visites comptent dès que tracker.js est en ligne.</p>' +
      '<p class="muted">Astuce : mets <code>?utm_source=tiktok</code> à la fin du lien de ta bio pour voir d’où viennent tes visiteurs.</p>';
  }

  async function loadCreas() {
    var r = await sb.from('creator_stats').select('id,day,platform,posts,views').order('day', { ascending: false }).order('id', { ascending: false }).limit(12);
    if (r.error) return;
    $('#creas-table').innerHTML = r.data.length ? '<tr><th>Date</th><th>Plateforme</th><th>Posts</th><th>Vues</th><th></th></tr>' + r.data.map(function (x) {
      return '<tr><td>' + frDate(x.day) + '</td><td>' + esc(x.platform) + '</td><td>' + n0(x.posts) + '</td><td>' + n0(x.views) + '</td><td><button class="del" data-id="' + x.id + '" aria-label="Supprimer cette ligne">Supprimer</button></td></tr>';
    }).join('') : '<tr><td class="muted">Aucune saisie pour l’instant.</td></tr>';
  }

  /* ---------- actions ---------- */
  $('#creas-form').addEventListener('submit', async function (e) {
    e.preventDefault();
    var f = new FormData(e.target);
    var r = await sb.from('creator_stats').insert({ day: f.get('day'), platform: f.get('platform'), posts: +f.get('posts') || 0, views: +f.get('views') || 0 });
    if (r.error) return say('#status', 'Enregistrement impossible : ' + r.error.message, true);
    e.target.views.value = ''; load();
  });
  $('#creas-table').addEventListener('click', async function (e) {
    var b = e.target.closest('.del'); if (!b) return;
    var r = await sb.from('creator_stats').delete().eq('id', b.dataset.id);
    if (r.error) return say('#status', 'Suppression impossible : ' + r.error.message, true);
    load();
  });
  $('#refresh').addEventListener('click', load);
  $('#period').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    days = +b.dataset.d; [].forEach.call($('#period').children, function (x) { x.classList.toggle('on', x === b); }); load();
  });
  $('#metric').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || !data) return;
    metric = b.dataset.m; [].forEach.call($('#metric').children, function (x) { x.classList.toggle('on', x === b); }); renderChart();
  });

  start();
})();
