/* VELTO · retire de « Mes dossiers » et « Bons plans » les annonces supprimées de Leboncoin et repère les baisses de prix.
   Une fois par jour et par annonce, au plus 20 annonces par visite, sans débiter de crédit (fonction Netlify `check-ads`).
   Règle de sécurité : on ne supprime que si Leboncoin n'a pas renvoyé l'annonce ALORS que le lecteur a bien lu d'autres annonces
   du même lot ; si rien n'a pu être lu, on attend une 2e vérification. Au moindre doute ou erreur : on ne supprime rien. */
(function (AS) {
  'use strict';
  var u = AS.u, S = AS.store, KEY = 'as_ad_checks', DAY = 864e5, MAX = 20, busy = false, cb = null;
  var adId = function (d) { var m = /leboncoin\.fr\/(?:ad\/)?voitures\/(\d{6,12})/i.exec(String(d.url || (d.v && d.v.url) || '')); return m ? m[1] : null; };

  async function api(url, opts) {
    var r = await fetch(url, opts), j = {};
    try { j = await r.json(); } catch (e) {}
    if (!r.ok) throw new Error(j.error || 'Erreur ' + r.status);
    return j;
  }
  function done(j, memo, byId) {
    var now = Date.now(), gone = 0, drops = 0, miss = {}, prices = j.prices || {};
    (j.missing || []).forEach(function (id) { miss[id] = 1; });
    (j.checked || []).forEach(function (id) {
      var m = memo[id] || { miss: 0 };
      m.t = now; m.miss = miss[id] ? (m.miss || 0) + 1 : 0;
      if (miss[id] && (j.healthy || m.miss >= 2)) { (byId[id] || []).forEach(function (d) { S.remove(d.id); gone++; }); delete memo[id]; }
      else memo[id] = m;
      var p = +prices[id]; // baisse de prix : on garde le prix d'analyse et on mémorise le nouveau prix (badge « Baisse »)
      if (!miss[id] && p > 0) (byId[id] || []).forEach(function (d) {
        var base = +d.v.price, cur = d.drop ? d.drop.to : base;
        if (!(base > 0) || p === cur) return;
        if (p < base) d.drop = { from: base, to: p, at: new Date().toISOString() }; else delete d.drop;
        S.add(d); if (p < cur) drops++;
      });
    });
    u.ls(KEY, memo);
    if (gone || drops) {
      var msg = [];
      if (gone) msg.push(gone + ' annonce' + (gone > 1 ? 's' : '') + ' supprimée' + (gone > 1 ? 's' : '') + ' de Leboncoin retirée' + (gone > 1 ? 's' : '') + ' de tes dossiers');
      if (drops && !(AS.prefs && AS.prefs.get('priceToast') === false)) msg.push(drops + ' baisse' + (drops > 1 ? 's' : '') + ' de prix détectée' + (drops > 1 ? 's' : ''));
      if (msg.length) AS.toast(msg.join(' · ')); if (cb) cb(gone + drops);
    }
  }
  async function check() {
    var memo = u.ls(KEY) || {}, now = Date.now(), byId = {};
    S.all().forEach(function (d) { var id = !d.demo && adId(d); if (id) (byId[id] = byId[id] || []).push(d); });
    var due = Object.keys(byId).filter(function (id) { return !memo[id] || now - memo[id].t > DAY; })
      .sort(function (a, b) { return ((memo[a] || {}).t || 0) - ((memo[b] || {}).t || 0); }).slice(0, MAX);
    if (!due.length) return;
    var urls = due.map(function (id) { return 'https://www.leboncoin.fr/ad/voitures/' + id; });
    var start = await api(AS.cfg.CHECK_API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ urls: urls }) });
    for (var i = 0; i < 40; i++) {
      await u.sleep(3000);
      var j = await api(AS.cfg.CHECK_API + '?runId=' + encodeURIComponent(start.runId));
      if (j.status === 'SUCCEEDED') return done(j, memo, byId);
      if (/FAILED|ABORT|TIMED/.test(j.status || '')) return;
    }
  }
  AS.adCheck = {
    run: function (onChange) {
      cb = onChange || null;
      if (busy || !AS.me || (AS.prefs && AS.prefs.get('adCheck') === false)) return;
      busy = true;
      check().catch(function (e) { console.warn('ad-check :', e && e.message); }).then(function () { busy = false; });
    }
  };
})(window.AS);
