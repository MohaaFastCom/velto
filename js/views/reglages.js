/* Vue · Réglages : compte, forfait, préférences, suivi des annonces, données. Remplace la page Profil.
   Définit aussi AS.prefs (préférences enregistrées par compte sur cet appareil). */
(function (AS) {
  'use strict';
  var u = AS.u, $ = u.$, esc = u.esc, ui = AS.ui;
  var DEF = { start: 'dashboard', adCheck: true, priceToast: true };
  var pk = function () { return 'as_prefs_' + (AS.me.uid || 'anon'); };
  AS.prefs = {
    get: function (k) { var p = u.ls(pk()) || {}; return p[k] === undefined ? DEF[k] : p[k]; },
    set: function (k, v) { var p = u.ls(pk()) || {}; p[k] = v; u.ls(pk(), p); },
  };
  var STARTS = [['dashboard', 'Tableau de bord'], ['dossiers', 'Dossiers'], ['recherche', 'Recherche par critères'], ['assistant', 'Assistant IA']];

  function setTheme(t) {
    u.ls('as_theme', t); document.documentElement.setAttribute('data-theme', t);
    var use = document.querySelector('#theme-btn use'); if (use) use.setAttribute('href', t !== 'light' ? '#i-sun' : '#i-moon');
    document.dispatchEvent(new CustomEvent('as:theme'));
  }
  var toggle = function (id, k, title, text) {
    return '<div class="st-row"><div><label for="' + id + '">' + title + '</label><p class="muted small">' + text + '</p></div><button type="button" class="sw" id="' + id + '" role="switch" data-pref="' + k + '" aria-checked="' + AS.prefs.get(k) + '"><i></i></button></div>';
  };

  AS.views.reglages = {
    title: 'Réglages',
    render: function (el) {
      var theme = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark', pct = AS.usedPct();
      el.innerHTML = ui.head('Réglages', 'Ton compte, tes préférences et tes données.') +
        '<div class="st-grid"><div class="stack">' +
        '<section class="card panel st-sec"><h3>Compte</h3><div class="st-id"><span class="pf-avatar" aria-hidden="true">' + esc(AS.initials()) + '</span><div><b id="st-nm">' + esc(AS.me.name || 'Mon compte') + '</b><p class="muted small">Connecté avec ' + esc(AS.me.email) + '</p></div><span class="pill info">' + esc(AS.tierLabel()) + '</span></div>' +
        '<form id="st-form" class="fgrid" novalidate><div class="field"><label for="st-n">Nom</label><input class="input" id="st-n" value="' + esc(AS.me.name) + '" autocomplete="name"></div>' +
        '<div class="field"><label for="st-c">Ville</label><input class="input" id="st-c" value="' + esc(AS.me.city) + '" autocomplete="address-level2" placeholder="Pour classer les annonces proches"></div>' +
        '<div class="field full"><label for="st-e">E-mail</label><input class="input" id="st-e" value="' + esc(AS.me.email) + '" readonly></div></form>' +
        '<p class="modal-msg" id="st-msg" role="status"></p><div class="row"><button class="btn primary" type="submit" form="st-form">Enregistrer</button><button class="btn" type="button" id="st-pw">' + u.icon('lock') + 'Changer de mot de passe</button><button class="btn" type="button" data-logout>' + u.icon('logout') + 'Se déconnecter</button></div></section>' +
        '<section class="card panel st-sec"><h3>Forfait</h3><div class="row between"><b>' + esc(AS.tierLabel()) + '</b><span class="num small muted">' + esc(AS.quotaText()) + '</span></div><div class="meter"><i style="width:' + pct + '%"></i></div><div class="row"><button class="btn" type="button" data-go="abonnement">Gérer mon abonnement</button></div></section>' +
        '</div><div class="stack">' +
        '<section class="card panel st-sec"><h3>Préférences</h3>' +
        '<div class="st-row"><div><span class="lbl-t">Thème</span><p class="muted small">Apparence de l’application sur cet appareil.</p></div><div class="seg" role="group" aria-label="Thème"><button type="button" data-theme-set="dark" aria-pressed="' + (theme === 'dark') + '">Sombre</button><button type="button" data-theme-set="light" aria-pressed="' + (theme === 'light') + '">Clair</button></div></div>' +
        '<div class="st-row"><div><label for="st-start">Page d’ouverture</label><p class="muted small">Ce que tu vois en te connectant.</p></div><select class="select input st-sel" id="st-start">' + STARTS.map(function (s) { return '<option value="' + s[0] + '"' + (AS.prefs.get('start') === s[0] ? ' selected' : '') + '>' + s[1] + '</option>'; }).join('') + '</select></div></section>' +
        '<section class="card panel st-sec"><h3>Suivi des annonces</h3>' +
        toggle('st-ad', 'adCheck', 'Retirer les annonces supprimées', 'VELTO vérifie chaque jour tes annonces Leboncoin et retire celles qui n’existent plus, sans consommer de crédit.') +
        toggle('st-pt', 'priceToast', 'Prévenir des baisses de prix', 'Un message s’affiche quand le prix d’une annonce de tes dossiers baisse.') + '</section>' +
        '<section class="card panel st-sec"><h3>Données</h3>' +
        '<div class="st-row"><div><span class="lbl-t">Exporter mes données</span><p class="muted small">Tes analyses, dossiers et préférences, dans un fichier.</p></div><button class="btn" type="button" id="st-exp">' + u.icon('download') + 'Exporter</button></div>' +
        '<div class="st-row"><div><span class="lbl-t">Signaler un problème</span><p class="muted small">Un bug, une erreur de prix : écris-nous.</p></div><button class="btn" type="button" id="st-rep">Signaler</button></div>' +
        '<div class="st-row"><div><span class="lbl-t">Supprimer mon compte</span><p class="muted small">Efface ton compte et tes données. Définitif, traité sous 48 h.</p></div><button class="btn danger" type="button" id="st-del">Demander</button></div></section>' +
        '</div></div>';

      $('#st-pw', el).addEventListener('click', function () { AS.auth.openPassword(); });
      $('#st-form', el).addEventListener('submit', async function (e) {
        e.preventDefault(); var m = $('#st-msg', el);
        try { await AS.auth.saveProfile($('#st-n', el).value, $('#st-c', el).value); m.className = 'modal-msg ok'; m.textContent = 'Enregistré ✓'; $('.pf-avatar', el).textContent = AS.initials(); $('#st-nm', el).textContent = AS.me.name || 'Mon compte'; }
        catch (err) { m.className = 'modal-msg err'; m.textContent = AS.auth.errorText(err); }
      });
      el.addEventListener('click', function (e) {
        var t = e.target.closest('[data-theme-set]');
        if (t) { setTheme(t.dataset.themeSet); Array.prototype.forEach.call(el.querySelectorAll('[data-theme-set]'), function (b) { b.setAttribute('aria-pressed', String(b === t)); }); return; }
        var sw = e.target.closest('.sw');
        if (sw) { var on = sw.getAttribute('aria-checked') !== 'true'; sw.setAttribute('aria-checked', String(on)); AS.prefs.set(sw.dataset.pref, on); AS.toast('Préférence enregistrée'); }
      });
      $('#st-start', el).addEventListener('change', function (e) { AS.prefs.set('start', e.target.value); AS.toast('Préférence enregistrée'); });
      $('#st-rep', el).addEventListener('click', function () { if (AS.report) AS.report.open(); });
      $('#st-del', el).addEventListener('click', function () {
        if (!AS.report) return; AS.report.open();
        setTimeout(function () { var m = document.getElementById('rep-msg'); if (m && !m.value) m.value = 'Demande de suppression de mon compte VELTO (' + AS.me.email + ').'; }, 60);
      });
      $('#st-exp', el).addEventListener('click', function () {
        var data = { exporte_le: new Date().toISOString(), compte: { nom: AS.me.name, email: AS.me.email, ville: AS.me.city }, analyses: AS.store.all(), dossiers: AS.folders ? AS.folders.list() : [], preferences: u.ls(pk()) || {} };
        var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
        a.download = 'velto-mes-donnees.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
        AS.toast('Export prêt');
      });
    },
  };
})(window.AS);
