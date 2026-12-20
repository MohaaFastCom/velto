/* VELTO · page « Parle-nous de toi » : affichée une seule fois, juste après la création du compte, avant le tableau de bord.
   Appelée par auth.js (AS.welcome.check). Les réponses vont dans la table Supabase user_onboarding (voir supabase/onboarding.sql). */
(function (AS) {
  'use strict';
  var u = AS.u, esc = u.esc, root = null, finished = {};
  var USES = [['analyse', 'L’analyse d’annonces'], ['recherche', 'La recherche de voiture'], ['scanner', 'Le scanner du marché'], ['tout', 'Un peu de tout']];
  var WHO = [['particulier', 'Particulier'], ['pro', 'Professionnel ou revendeur']];
  var SRC = ['TikTok', 'Google', 'ChatGPT ou une IA', 'Instagram', 'YouTube', 'Reddit ou un forum', 'Un proche', 'Autre'];
  var COUNTRIES = ['France', 'Belgique', 'Suisse', 'Luxembourg', 'Autre'];
  var REGIONS = ['Auvergne-Rhône-Alpes', 'Bourgogne-Franche-Comté', 'Bretagne', 'Centre-Val de Loire', 'Corse', 'Grand Est', 'Hauts-de-France', 'Île-de-France', 'Normandie', 'Nouvelle-Aquitaine', 'Occitanie', 'Pays de la Loire', 'Provence-Alpes-Côte d’Azur', 'Outre-mer'];
  var label = function (list, v) { var r = list.filter(function (x) { return x[0] === v; })[0]; return r ? r[1] : ''; };

  function chips(name, items, req) {
    return items.map(function (x) { var v = Array.isArray(x) ? x[0] : x, t = Array.isArray(x) ? x[1] : x; return '<button type="button" class="wl-chip" data-k="' + name + '" data-v="' + esc(v) + '" aria-pressed="false">' + esc(t) + '</button>'; }).join('');
  }
  function build(usr) {
    var m = usr.user_metadata || {}, nm = (m.name || m.full_name || '').trim();
    root = document.createElement('div'); root.id = 'welcome'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'wl-t');
    root.innerHTML = '<div class="wl-shell"><form class="wl-card" novalidate>' +
      '<h2 id="wl-t">Parle-nous de toi</h2><p class="wl-sub">On s’en sert pour régler ton espace VELTO.</p>' +
      '<div class="wl-f"><label for="wl-first">Prénom <i>*</i></label><input class="input" id="wl-first" maxlength="40" autocomplete="given-name" placeholder="Ton prénom" value="' + esc(nm.split(' ')[0]) + '"></div>' +
      '<div class="wl-f"><span class="wl-l">Tu vas surtout utiliser… <i>*</i></span><div class="wl-chips">' + chips('use', USES) + '</div></div>' +
      '<div class="wl-f"><span class="wl-l">Tu es… <small>(facultatif)</small></span><div class="wl-chips">' + chips('who', WHO) + '</div></div>' +
      '<div class="wl-f"><span class="wl-l">Comment as-tu connu VELTO ? <small>(facultatif)</small></span><div class="wl-chips">' + chips('src', SRC) + '</div></div>' +
      '<div class="wl-row"><div class="wl-f"><label for="wl-country">Pays</label><select class="input" id="wl-country">' + COUNTRIES.map(function (c) { return '<option>' + c + '</option>'; }).join('') + '</select></div>' +
      '<div class="wl-f" id="wl-rg"><label for="wl-region">Région</label><select class="input" id="wl-region"><option value="">Choisis ta région</option>' + REGIONS.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="wl-foot"><p class="wl-err" id="wl-err" role="alert"></p><button class="btn primary" type="submit" id="wl-go">Continuer</button></div></form>' +
      '<aside class="wl-side" aria-hidden="true"><div class="wl-pc"><span class="wl-brand">VELTO</span><h3 id="wl-pn">Bienvenue</h3>' +
      '<dl><div><dt>Tu utilises</dt><dd id="wl-pu">—</dd></div><div><dt>Profil</dt><dd id="wl-pw">—</dd></div><div><dt>Région</dt><dd id="wl-pr">—</dd></div></dl></div></aside></div>';
    document.body.appendChild(root); document.documentElement.classList.add('wl-lock');
    var S = { use: '', who: '', src: '' }, q = function (s) { return root.querySelector(s); };
    var first = q('#wl-first'), country = q('#wl-country'), region = q('#wl-region'), err = q('#wl-err'), go = q('#wl-go');
    function prev() {
      var f = first.value.trim();
      q('#wl-pn').textContent = f ? 'Bienvenue, ' + f : 'Bienvenue';
      q('#wl-pu').textContent = label(USES, S.use) || '—'; q('#wl-pw').textContent = label(WHO, S.who) || '—';
      q('#wl-pr').textContent = country.value === 'France' ? (region.value || '—') : country.value;
      q('#wl-rg').style.display = country.value === 'France' ? '' : 'none';
    }
    root.addEventListener('click', function (e) {
      var b = e.target.closest('.wl-chip'); if (!b) return;
      var k = b.dataset.k, on = b.getAttribute('aria-pressed') === 'true';
      Array.prototype.forEach.call(root.querySelectorAll('.wl-chip[data-k="' + k + '"]'), function (c) { c.setAttribute('aria-pressed', 'false'); });
      S[k] = on && k !== 'use' ? '' : b.dataset.v; if (S[k]) b.setAttribute('aria-pressed', 'true');
      err.textContent = ''; prev();
    });
    [first, country, region].forEach(function (el) { el.addEventListener('input', function () { err.textContent = ''; prev(); }); });
    q('form').addEventListener('submit', async function (e) {
      e.preventDefault();
      var f = first.value.trim();
      if (!f) { err.textContent = 'Dis-nous ton prénom.'; first.focus(); return; }
      if (!S.use) { err.textContent = 'Dis-nous ce que tu vas surtout utiliser.'; return; }
      go.disabled = true;
      var reg = country.value === 'France' ? region.value : '', sb = AS.auth && AS.auth.sb;
      try {
        var r = await sb.from('user_onboarding').upsert({ user_id: usr.id, email: usr.email || null, first_name: f, usage: S.use, who: S.who || null, source: S.src || null, country: country.value, region: reg || null }, { onConflict: 'user_id' });
        if (r.error) console.warn('onboarding', r.error.message);
        var r2 = await sb.auth.updateUser({ data: { name: f, city: reg, onboarded: true } });
        if (r2.error) console.warn('onboarding', r2.error.message);
      } catch (x) { console.warn('onboarding', x); }
      finished[usr.id] = 1; u.ls('as_wl_' + usr.id, 1);
      AS.me.name = f; AS.me.city = reg; if (AS.refreshChrome) AS.refreshChrome();
      root.classList.add('out'); setTimeout(function () { root.remove(); root = null; document.documentElement.classList.remove('wl-lock'); }, 350);
    });
    prev(); setTimeout(function () { first.focus(); }, 60);
  }
  AS.welcome = { check: function (usr) {
    if (!usr || root || finished[usr.id] || (usr.user_metadata || {}).onboarded || u.ls('as_wl_' + usr.id)) return;
    build(usr);
  } };
})(window.AS);
