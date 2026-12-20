/* Vue · Analyse d'annonce : lien Leboncoin → fonction Netlify `ad` → score, cote, signaux, marge → dossier enregistré. */
(function (AS) {
  'use strict';
  var u = AS.u, $ = u.$, esc = u.esc, ui = AS.ui, S = AS.store;

  /* ---------- composants d'affichage partagés (aussi utilisés par la landing) ---------- */
  ui.ring = function (score, size) {
    var r = 44, c = 2 * Math.PI * r, tone = u.tone(score);
    return '<div class="ring ' + tone + '" style="--s:' + (size || 112) + 'px"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="' + r + '" class="rg-bg"/><circle cx="50" cy="50" r="' + r + '" class="rg-fg" stroke-dasharray="' + (c * score / 100).toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 50 50)"/></svg><div class="rg-txt"><b>' + score + '</b><span>/100</span></div></div>';
  };
  ui.stats = function (d) {
    var gap = d.gapEur, tone = gap == null ? '' : gap < 0 ? 'good' : gap > 0 ? 'bad' : '';
    var val = d.val;
    var src = !val ? 'Cote indisponible' : val.source === 'platform' ? 'Estimation de la plateforme' : val.source === 'demo' ? 'Exemple' : val.n + ' annonces comparables';
    var cells = [
      ['Prix affiché', u.E(d.v.price), ''],
      ['Cote estimée', val ? u.E(val.cote) : '—', src],
      ['Écart à la cote', gap == null ? '—' : u.signed(gap), gap == null ? '' : u.pct(-d.gapPct * 100), tone],
      ['Coût réel au km', u.E2(d.cpk.cpk) + '/km', 'sur ' + d.cpk.years + ' ans, ' + u.N(d.cpk.kmYear) + ' km/an'],
      ['Frais à prévoir', u.E(d.prov), 'pannes probables à court terme'],
      ['Marge estimée', u.signed(d.margin.margin), u.pct(d.margin.pct), d.margin.margin > 0 ? 'good' : 'bad'],
    ];
    return '<div class="stats">' + cells.map(function (c) { return '<div class="stat card"><span class="lbl">' + c[0] + '</span><b class="num ' + (c[3] || '') + '">' + c[1] + '</b><small class="muted">' + (c[2] || '&nbsp;') + '</small></div>'; }).join('') + '</div>';
  };
  ui.dossier = function (d) {
    var v = d.v, vd = u.verdict(d.score);
    var img = /^https:\/\//.test(v.img || '') ? '<img class="d-img" src="' + esc(v.img) + '" alt="" loading="lazy">' : '';
    var weights = AS.WEIGHTS.map(function (w) {
      var s = d.subs[w.id];
      return '<div class="wrow"><div class="wrow-h"><span>' + esc(w.label) + '</span><b class="num">' + s + ' <small class="muted">× ' + w.w + ' %</small></b></div><div class="meter"><i style="width:' + s + '%;background:' + w.color + '"></i></div></div>';
    }).join('');
    var malus = '<div class="wrow"><div class="wrow-h"><span>Signaux d’alerte</span><b class="num ' + (d.malus ? 'bad' : 'good') + '">' + (d.malus ? '−' + d.malus : '0') + ' <small class="muted">/ −' + AS.MALUS_MAX + '</small></b></div><div class="meter"><i style="width:' + Math.min(100, d.malus / AS.MALUS_MAX * 100) + '%;background:var(--bad)"></i></div></div>';
    var flags = d.flags.length ? d.flags.map(function (f) {
      return '<li class="flag ' + f.lvl + '">' + u.icon(f.lvl === 'good' ? 'tick' : 'alert') + '<span>' + esc(f.t) + (f.malus ? ' <b class="num">−' + f.malus + '</b>' : '') + '</span></li>';
    }).join('') : '<li class="flag good">' + u.icon('tick') + '<span>Aucun signal d’alerte détecté dans l’annonce.</span></li>';
    var parts = d.cpk.parts.map(function (p) { return '<div><dt>' + esc(p[0]) + '</dt><dd>' + u.E(p[1]) + '</dd></div>'; }).join('');
    var link = /^https:\/\//.test(d.url || '') ? '<a class="btn" href="' + u.url(d.url) + '" target="_blank" rel="noopener noreferrer">Voir l’annonce ' + u.icon('arrow') + '</a>' : '';
    return '<article class="dossier">' +
      '<div class="card panel d-top"><div class="d-id">' + img + '<div><h2>' + ui.name(d) + '</h2><p class="muted">' + ui.sub(d) + '</p><div class="row mt-s">' + ui.verdict(d) + ui.dossierBadge(d) + '<span class="pill">' + (v.seller === 'pro' ? 'Professionnel' : 'Particulier') + '</span>' + (d.plate ? u.plate(d.plate) : '') + '</div></div></div>' +
      '<div class="d-score">' + ui.ring(d.score) + '<div><b class="verdict ' + vd.tone + '">' + vd.label + '</b><p class="muted small">' + esc(d.text) + '</p></div></div></div>' +
      ui.stats(d) +
      '<div class="cols"><section class="card panel"><h3>Détail du score</h3><div class="wrows">' + weights + malus + '</div></section>' +
      '<section class="card panel"><h3>Signaux d’alerte</h3><ul class="flags">' + flags + '</ul></section></div>' +
      '<div class="cols"><section class="card panel"><h3>Coût réel au kilomètre</h3><dl class="ledger">' + parts + '<div><dt><b>Total sur ' + d.cpk.years + ' ans</b></dt><dd>' + u.E(d.cpk.total) + '</dd></div></dl><p class="small muted mt-s">Hypothèses : ' + u.N(d.cpk.kmYear) + ' km par an, énergie, entretien, assurance, décote et réparations à provisionner.</p></section>' +
      '<section class="card panel"><div class="panel-h"><h3>À demander au vendeur</h3><button class="btn sm" type="button" data-copy-asks>' + u.icon('copy') + 'Copier</button></div><ul class="bullets">' + d.asks.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul></section></div>' +
      '<div class="row d-actions">' + link +
      '<button class="btn" type="button" data-to="fiabilite">Fiabilité du modèle</button><button class="btn" type="button" data-to="negociation">Négocier le prix</button><button class="btn" type="button" data-to="marge">Marge de revente</button><button class="btn" type="button" data-to="comparateur">Comparer</button></div></article>';
  };

  /* ---------- appel du backend : lancement, suivi du run, comparables ---------- */
  async function api(url, opts) {
    var r = await fetch(url, opts), j = {};
    try { j = await r.json(); } catch (e) {}
    if (!r.ok) { var err = new Error(j.error || 'Erreur ' + r.status); err.code = j.code || r.status; throw err; }
    return j;
  }
  async function poll(url, onTick) {
    for (var i = 0; i < 70; i++) {
      var j = await api(url);
      if (j.status === 'SUCCEEDED' || j.status === 'COMPS') return j;
      if (j.status === 'NOT_FOUND') throw new Error(j.error || 'Annonce introuvable ou retirée.');
      if (/FAILED|ABORT|TIMED/.test(j.status || '')) throw new Error('La lecture de l’annonce a échoué. Réessaie dans un instant.');
      if (onTick) onTick(i);
      await u.sleep(2500);
    }
    throw new Error('Délai dépassé : réessaie dans quelques minutes.');
  }
  AS.analyseUrl = async function (raw, onStep) {
    var p = AS.parseAdUrl(raw);
    if (!p) { var e = new Error('Lien invalide : colle l’adresse d’une annonce voiture Leboncoin (leboncoin.fr/ad/voitures/…).'); e.code = 'bad_url'; throw e; }
    var step = onStep || function () {};
    step('Lecture de l’annonce…');
    var start = await api(AS.cfg.AD_API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ adUrl: p.url }) });
    var j = await poll(AS.cfg.AD_API + '?runId=' + encodeURIComponent(start.runId));
    var item = AS.normalizeItem(j.item), comps = [];
    item.url = item.url || p.url;
    if (j.status === 'COMPS' && j.compsRunId) {
      step('Recherche d’annonces comparables…');
      try { var c = await poll(AS.cfg.AD_API + '?runId=' + encodeURIComponent(j.compsRunId) + '&comps=1'); comps = (c.items || []).map(AS.normalizeItem); } catch (err) { comps = []; }
    }
    step('Calcul du score…');
    var d = AS.analyse(item, comps, {});
    d.url = item.url;
    S.add(d);
    return d;
  };

  /* ---------- vue ---------- */
  AS.views.analyse = {
    title: 'Analyse d’annonce',
    render: function (el, p) {
      var busy = false;
      var chips = AS.DEMOS.map(function (d, i) { return '<button class="chip" type="button" data-demo="' + i + '">' + esc(d.chip) + '</button>'; }).join('');
      el.innerHTML = ui.head('Analyse d’annonce', 'Colle un lien Leboncoin : score sur 100, cote estimée, signaux d’alerte et marge potentielle.') +
        '<form class="card panel urlform" id="a-form" novalidate><label class="sr" for="a-url">Lien de l’annonce</label><div class="urlbox"><input id="a-url" type="url" placeholder="https://www.leboncoin.fr/ad/voitures/…" autocomplete="off"><button class="btn primary" type="submit" id="a-go">Analyser</button></div>' +
        '<div class="row between"><div class="chips"><span class="muted small">Sans crédit :</span><span class="row">' + chips + '</span></div><p class="small muted" id="a-quota"></p></div></form>' +
        '<div id="a-status" aria-live="polite"></div><div id="a-out"></div>';
      var form = $('#a-form', el), inp = $('#a-url', el), out = $('#a-out', el), st = $('#a-status', el), go = $('#a-go', el);

      function quota() {
        var a = AS.access, t = AS.tier(), q = $('#a-quota', el);
        if (!a) { q.textContent = ''; return; }
        q.textContent = a.pro ? 'Analyses illimitées' : t === 'free' ? 'Chaque analyse utilise 1 de tes ' + AS.cfg.FREE_ANALYSES + ' analyses gratuites · ' + AS.quotaText() : '1 analyse = 1 crédit · ' + AS.quotaText();
      }
      quota();
      var onAcc = function () { quota(); }; document.addEventListener('as:access', onAcc); AS.onLeave(function () { document.removeEventListener('as:access', onAcc); });

      function show(d) {
        AS.last = d.id; AS.lastDossier = d;
        out.innerHTML = ui.dossier(d);
        out.scrollIntoView && out.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      out.addEventListener('click', function (e) {
        var to = e.target.closest('[data-to]');
        if (to) { var d = AS.lastDossier; AS.go(to.dataset.to, d ? { id: d.id, ids: [d.id] } : {}); return; }
        if (e.target.closest('[data-copy-asks]') && AS.lastDossier) AS.copy(AS.lastDossier.asks.map(function (a) { return '• ' + a; }).join('\n'), 'Questions copiées');
      });

      function fail(err) {
        if (err.code === 'no_credits' || err.code === 402) { st.innerHTML = ''; AS.paywall(); return; }
        if (err.code === 'auth') { st.innerHTML = ''; return; }
        st.innerHTML = '<div class="callout err">' + u.icon('alert') + '<span>' + esc(err.message || 'Analyse impossible.') + '</span></div>';
      }
      async function run(raw) {
        if (busy) return;
        if (!AS.parseAdUrl(raw)) { st.innerHTML = ''; fail({ message: 'Lien invalide : colle l’adresse d’une annonce voiture Leboncoin (leboncoin.fr/ad/voitures/…).' }); return; }
        if (!AS.canAnalyse()) { AS.paywall(); return; }
        busy = true; go.disabled = true; out.innerHTML = '';
        var say = function (t) { st.innerHTML = '<div class="callout"><span class="spin"></span>' + esc(t) + '<span class="muted small"> Cela prend en général de 10 à 40 secondes.</span></div>'; };
        say('Lecture de l’annonce…');
        try { var d = await AS.analyseUrl(raw, say); st.innerHTML = ''; show(d); AS.toast('Dossier enregistré'); }
        catch (err) { fail(err); }
        finally { busy = false; go.disabled = false; }
      }
      form.addEventListener('submit', function (e) { e.preventDefault(); var v = inp.value.trim(); if (!v) { inp.focus(); return; } run(v); });
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-demo]'); if (!b) return;
        var d = AS.demoDossier(+b.dataset.demo); d.id = 'demo-' + AS.DEMOS[+b.dataset.demo].key + '-' + (AS.me.uid || 'x').slice(0, 6);
        S.add(d); st.innerHTML = ''; show(d);
      });

      // ouverture d'un dossier existant, ou lancement automatique depuis la barre du haut / la landing
      var d0 = (p.id && S.get(p.id)) || (!p.url && AS.last && S.get(AS.last));
      if (d0) show(d0);
      if (p.url) { inp.value = p.url; if (p.run) run(p.url); }
    },
  };
})(window.AS);
