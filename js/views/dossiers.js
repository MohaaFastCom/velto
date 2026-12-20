/* Vue · Dossiers : dossiers personnalisés (nom, couleur, voitures dans l'ordre voulu) + toutes les annonces analysées.
   Un dossier se glisse-dépose pour changer l'ordre (flèches ← → sur mobile). Source des listes « Pré-remplir avec un dossier ». */
(function (AS) {
  'use strict';
  var u = AS.u, $ = u.$, esc = u.esc, ui = AS.ui, S = AS.store, F = AS.folders;
  var state = { tab: 'folders', folder: null, q: '', sort: 'recent', color: F.COLORS[0] };

  /* ---------- fenêtre simple ---------- */
  function modal(html, mount) {
    var m = document.createElement('div');
    m.className = 'modal'; m.style.display = 'flex'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
    m.innerHTML = '<div class="modal-card fd-modal">' + html + '</div>';
    var close = function () { m.remove(); removeEventListener('keydown', k, true); };
    var k = function (e) { if (e.key === 'Escape') close(); };
    addEventListener('keydown', k, true);
    m.addEventListener('click', function (e) { if (e.target === m || e.target.closest('[data-x]')) close(); });
    document.body.appendChild(m);
    if (mount) mount(m, close);
    return close;
  }
  var dots = function (sel, name) {
    return '<div class="fd-dots" role="radiogroup" aria-label="Couleur du dossier">' + F.COLORS.map(function (c) {
      return '<button type="button" class="fd-dot" role="radio" data-color="' + c + '" aria-checked="' + (c === sel) + '" aria-label="Couleur ' + c + '" style="--c:' + c + '"></button>';
    }).join('') + '</div>';
  };
  function bindDots(root, onPick) {
    root.addEventListener('click', function (e) {
      var d = e.target.closest('.fd-dot'); if (!d) return;
      Array.prototype.forEach.call(root.querySelectorAll('.fd-dot'), function (x) { x.setAttribute('aria-checked', String(x === d)); });
      onPick(d.dataset.color);
    });
  }
  var plural = function (n, w) { return n + ' ' + w + (n > 1 ? 's' : ''); };

  /* ranger une annonce dans un ou plusieurs dossiers */
  function fileModal(dealId, done) {
    function body() {
      var fl = F.list();
      return '<h2>Ranger dans un dossier</h2><p class="sub">Coche les dossiers qui doivent contenir cette voiture.</p>' +
        '<div class="fd-pick">' + (fl.length ? fl.map(function (f) {
          var on = f.ids.indexOf(dealId) >= 0;
          return '<button type="button" class="fd-pick-row" data-f="' + esc(f.id) + '" aria-pressed="' + on + '">' + F.icon(f.color) + '<span>' + esc(f.name) + '<small>' + plural(F.count(f), 'voiture') + '</small></span><i class="fd-chk">' + u.icon('tick') + '</i></button>';
        }).join('') : '<p class="muted small">Aucun dossier pour l’instant : crée le premier ci-dessous.</p>') + '</div>' +
        '<form class="fd-quick" novalidate><input class="input" name="n" maxlength="40" placeholder="Nouveau dossier" aria-label="Nom du nouveau dossier"><button class="btn" type="submit">' + u.icon('plus') + 'Créer</button></form>' +
        '<button class="btn primary block" type="button" data-x>Terminé</button>';
    }
    modal(body(), function (m, close) {
      var card = m.querySelector('.modal-card');
      var redraw = function () { card.innerHTML = body(); if (done) done(); };
      card.addEventListener('click', function (e) {
        var r = e.target.closest('[data-f]'); if (!r) return;
        var f = F.get(r.dataset.f); if (!f) return;
        if (f.ids.indexOf(dealId) >= 0) F.unfile(f.id, dealId); else F.add(f.id, dealId);
        redraw();
      });
      card.addEventListener('submit', function (e) {
        e.preventDefault(); var v = card.querySelector('[name=n]').value;
        try { var f = F.create(v, F.COLORS[F.list().length % F.COLORS.length]); F.add(f.id, dealId); redraw(); } catch (err) { AS.toast(err.message); }
      });
    });
  }
  /* ajouter plusieurs annonces à un dossier */
  function addModal(fid, done) {
    var f = F.get(fid); if (!f) return;
    var rows = S.all().filter(function (d) { return f.ids.indexOf(d.id) < 0; });
    modal('<h2>Ajouter des voitures</h2><p class="sub">Dans « ' + esc(f.name) + ' ».</p><div class="fd-pick">' + (rows.length ? rows.map(function (d) {
      return '<label class="fd-pick-row"><input type="checkbox" value="' + esc(d.id) + '"><span>' + ui.name(d) + '<small>' + ui.sub(d) + ' · ' + u.E(d.v.price) + '</small></span>' + ui.score(d.score) + '</label>';
    }).join('') : '<p class="muted small">Toutes tes annonces sont déjà dans ce dossier. Analyses-en une nouvelle pour l’ajouter.</p>') + '</div>' +
      '<div class="row between"><button class="btn" type="button" data-x>Annuler</button><button class="btn primary" type="button" data-ok>Ajouter</button></div>', function (m, close) {
      m.querySelector('[data-ok]').addEventListener('click', function () {
        var ids = Array.prototype.map.call(m.querySelectorAll('input:checked'), function (i) { return i.value; });
        if (ids.length) { F.add(fid, ids); AS.toast(plural(ids.length, 'voiture') + ' ajoutée' + (ids.length > 1 ? 's' : '')); }
        close(); done();
      });
    });
  }

  AS.views.dossiers = {
    title: 'Dossiers',
    render: function (el, nav) {
      var picked = [], drag = null;
      if (nav && nav.folder) { state.folder = nav.folder; state.tab = 'folders'; }
      if (state.folder && !F.get(state.folder)) state.folder = null;

      /* ----- liste « toutes les annonces » ----- */
      function allRows() {
        var q = state.q.trim().toLowerCase();
        var rows = S.all().filter(function (d) { return !q || (AS.vehicleName(d.v) + ' ' + (d.v.version || '') + ' ' + (d.v.city || '')).toLowerCase().indexOf(q) >= 0; });
        var key = { recent: function (d) { return -new Date(d.createdAt || 0).getTime(); }, score: function (d) { return -d.score; }, prix: function (d) { return d.v.price; } }[state.sort];
        return rows.sort(function (a, b) { return key(a) - key(b); });
      }
      function foot(d, inFolder) {
        var on = picked.indexOf(d.id) >= 0, id = esc(d.id);
        var a = '<button class="btn sm primary" type="button" data-open="' + id + '">Analyser</button>' +
          '<button class="btn sm" type="button" data-pick="' + id + '" aria-pressed="' + on + '">' + (on ? 'Sélectionné' : 'Comparer') + '</button>';
        if (inFolder) return '<div class="vc-actions">' + a + '<span class="fd-mv"><button class="btn ghost sm" type="button" data-mv="-1" data-id="' + id + '" aria-label="Déplacer avant">←</button><button class="btn ghost sm" type="button" data-mv="1" data-id="' + id + '" aria-label="Déplacer après">→</button></span><button class="btn ghost sm" type="button" data-unfile="' + id + '" aria-label="Retirer de ce dossier">' + u.icon('x') + '</button></div>';
        var n = F.of(d.id).length;
        return '<div class="vc-actions">' + a + '<button class="btn sm" type="button" data-file="' + id + '">' + u.icon('folder') + (n ? n : 'Ranger') + '</button><button class="btn ghost sm" type="button" data-del="' + id + '" aria-label="Supprimer cette analyse">' + u.icon('x') + '</button></div>';
      }
      var card = function (d, inFolder) { return ui.dealCard(d, { foot: foot(d, inFolder), badge: AS.dealBadge ? AS.dealBadge(d) : '' }); };
      function bar() {
        var b = $('#ds-bar', el); if (!b) return;
        b.hidden = !picked.length; $('#ds-go', el).disabled = picked.length < 2; $('#ds-go', el).textContent = 'Comparer (' + picked.length + ')';
      }

      /* ----- vues ----- */
      function viewFolders() {
        var fl = F.list();
        return '<div class="fd-grid">' + fl.map(function (f) {
          return '<button type="button" class="fd-card" data-folder="' + esc(f.id) + '">' + F.icon(f.color) + '<span class="fd-badge">' + plural(F.count(f), 'voiture') + '</span><b>' + esc(f.name) + '</b></button>';
        }).join('') +
          '<form class="fd-new" id="fd-new" novalidate><div class="fd-new-ico">' + F.icon(state.color) + '<span class="fd-plus">' + u.icon('plus') + '</span></div>' +
          '<label class="sr" for="fd-name">Nom du dossier</label><input class="input" id="fd-name" maxlength="40" placeholder="Nom du dossier" autocomplete="off">' +
          dots(state.color) + '<button class="btn primary block" type="submit">Créer le dossier</button></form></div>' +
          (fl.length ? '' : '<p class="muted small fd-tip">Un dossier regroupe les voitures qui t’intéressent : tu les ranges dans l’ordre que tu veux, puis tu les compares.</p>');
      }
      function viewAll() {
        return '<div class="toolbar card"><div class="seg" role="group" aria-label="Trier par">' + [['recent', 'Récents'], ['score', 'Score'], ['prix', 'Prix']].map(function (s) { return '<button type="button" data-sort="' + s[0] + '" aria-pressed="' + (state.sort === s[0]) + '">' + s[1] + '</button>'; }).join('') + '</div>' +
          '<div class="field inline"><label class="sr" for="ds-q">Rechercher</label><input class="input" id="ds-q" type="search" placeholder="Rechercher un véhicule" value="' + esc(state.q) + '"></div><span class="muted small" id="ds-count"></span></div><div id="ds-list"></div>';
      }
      function paintAll() {
        var all = S.all(), rows = allRows(), host = $('#ds-list', el); if (!host) return;
        $('#ds-count', el).textContent = plural(all.length, 'analyse');
        if (!all.length) host.innerHTML = ui.empty('Aucune annonce enregistrée', 'Chaque annonce analysée est enregistrée ici. Tu pourras ensuite la ranger dans un dossier, la comparer, la financer ou négocier son prix.', ui.emptyActions());
        else if (!rows.length) host.innerHTML = ui.empty('Aucun résultat', 'Aucune annonce ne correspond à cette recherche.');
        else host.innerHTML = '<div class="vgrid">' + rows.map(function (d) { return card(d, false); }).join('') + '</div>';
        bar();
      }
      function viewFolder(f) {
        var cars = F.cars(f);
        return '<button class="link-btn fd-back" type="button" data-back>← Dossiers</button>' +
          '<header class="fd-head"><span class="fd-head-ico">' + F.icon(f.color) + '</span><div class="fd-head-t"><h1>' + esc(f.name) + '</h1>' +
          '<p class="muted small">' + plural(cars.length, 'voiture') + ' · coche-en 2 ou 3 pour les comparer</p></div>' +
          '<div class="row"><button class="btn" type="button" data-add>' + u.icon('plus') + 'Ajouter des voitures</button><button class="btn" type="button" data-rename>Renommer</button><button class="btn" type="button" data-recolor>Couleur</button><button class="btn danger" type="button" data-remove>Supprimer</button></div></header>' +
          (cars.length ? '<div class="vgrid fd-cars">' + cars.map(function (d) { return '<div class="fd-item" draggable="true" data-id="' + esc(d.id) + '">' + card(d, true) + '</div>'; }).join('') + '</div><p class="muted small fd-tip">Glisse une carte pour changer l’ordre, ou utilise les flèches.</p>'
            : ui.empty('Ce dossier est vide', 'Ajoute des voitures déjà analysées pour les ranger, les trier et les comparer.', '<button class="btn primary" type="button" data-add>Ajouter des voitures</button>'));
      }

      function paint() {
        var f = state.folder && F.get(state.folder), inner;
        if (f) inner = viewFolder(f);
        else inner = ui.head('Dossiers', 'Range les voitures qui t’intéressent, choisis la couleur de chaque dossier, puis compare.', '<button class="btn" type="button" data-go="analyse">' + u.icon('plus') + 'Analyser une annonce</button>') +
          '<div class="seg fd-tabs" role="group" aria-label="Affichage"><button type="button" data-tab="folders" aria-pressed="' + (state.tab === 'folders') + '">Mes dossiers</button><button type="button" data-tab="all" aria-pressed="' + (state.tab === 'all') + '">Toutes les annonces</button></div>' +
          (state.tab === 'folders' ? viewFolders() : viewAll());
        el.innerHTML = inner + '<div class="cmp-bar card" id="ds-bar" hidden><span class="small">Sélectionne 2 ou 3 voitures à comparer.</span><button class="btn primary sm" type="button" id="ds-go" disabled>Comparer</button></div>';
        if (!f && state.tab === 'all') paintAll(); else bar();
        document.title = (f ? f.name : 'Dossiers') + ' · VELTO';
      }
      paint();
      if (AS.adCheck) AS.adCheck.run(function () { var ids = S.all().map(function (d) { return d.id; }); picked = picked.filter(function (x) { return ids.indexOf(x) >= 0; }); paint(); });

      /* ----- événements ----- */
      el.addEventListener('click', function (e) {
        var t = e.target, x;
        if ((x = t.closest('[data-tab]'))) { state.tab = x.dataset.tab; paint(); return; }
        if ((x = t.closest('[data-folder]'))) { state.folder = x.dataset.folder; picked = []; paint(); window.scrollTo(0, 0); return; }
        if (t.closest('[data-back]')) { state.folder = null; picked = []; paint(); return; }
        if ((x = t.closest('[data-sort]'))) { state.sort = x.dataset.sort; paint(); return; }
        if ((x = t.closest('[data-open]'))) { AS.go('analyse', { id: x.dataset.open }); return; }
        if ((x = t.closest('[data-pick]'))) { var id = x.dataset.pick, i = picked.indexOf(id); if (i >= 0) picked.splice(i, 1); else if (picked.length < 3) picked.push(id); else AS.toast('3 voitures maximum'); paint(); return; }
        if ((x = t.closest('[data-del]'))) { S.remove(x.dataset.del); picked = picked.filter(function (p) { return p !== x.dataset.del; }); paint(); AS.toast('Analyse supprimée'); return; }
        if ((x = t.closest('[data-file]'))) { fileModal(x.dataset.file, paint); return; }
        if ((x = t.closest('[data-unfile]'))) { F.unfile(state.folder, x.dataset.unfile); picked = picked.filter(function (p) { return p !== x.dataset.unfile; }); paint(); AS.toast('Retirée du dossier'); return; }
        if ((x = t.closest('[data-mv]'))) { F.move(state.folder, x.dataset.id, +x.dataset.mv); paint(); return; }
        if (t.closest('[data-add]')) { addModal(state.folder, paint); return; }
        var f = state.folder && F.get(state.folder);
        if (f && t.closest('[data-rename]')) {
          modal('<h2>Renommer le dossier</h2><form novalidate><div class="field"><label for="fd-rn">Nom</label><input class="input" id="fd-rn" maxlength="40" value="' + esc(f.name) + '"></div><div class="row between mt-m"><button class="btn" type="button" data-x>Annuler</button><button class="btn primary" type="submit">Enregistrer</button></div></form>', function (m, close) {
            var inp = m.querySelector('input'); inp.focus(); inp.select();
            m.querySelector('form').addEventListener('submit', function (ev) { ev.preventDefault(); if (!inp.value.trim()) return; F.rename(f.id, inp.value); close(); paint(); });
          }); return;
        }
        if (f && t.closest('[data-recolor]')) {
          modal('<h2>Couleur du dossier</h2>' + dots(f.color) + '<button class="btn primary block mt-m" type="button" data-x>Terminé</button>', function (m) { bindDots(m, function (c) { F.recolor(f.id, c); paint(); }); }); return;
        }
        if (f && t.closest('[data-remove]')) {
          modal('<h2>Supprimer « ' + esc(f.name) + ' » ?</h2><p class="sub">Les voitures restent dans « Toutes les annonces » : seul le dossier disparaît.</p><div class="row between mt-m"><button class="btn" type="button" data-x>Annuler</button><button class="btn danger" type="button" data-yes>Supprimer</button></div>', function (m, close) {
            m.querySelector('[data-yes]').addEventListener('click', function () { F.remove(f.id); state.folder = null; picked = []; close(); paint(); AS.toast('Dossier supprimé'); });
          }); return;
        }
        if (t.closest('#ds-go')) AS.go('comparateur', { ids: picked.slice() });
      });
      el.addEventListener('submit', function (e) {
        if (e.target.id !== 'fd-new') return;
        e.preventDefault();
        try { var f = F.create($('#fd-name', el).value, state.color); AS.toast('Dossier « ' + f.name + ' » créé'); state.folder = f.id; paint(); }
        catch (err) { AS.toast(err.message); $('#fd-name', el).focus(); }
      });
      bindDots(el, function (c) { if (!state.folder) { state.color = c; var ico = $('.fd-new-ico', el); if (ico) ico.firstChild.outerHTML = F.icon(c); } });
      el.addEventListener('input', function (e) { if (e.target.id === 'ds-q') { state.q = e.target.value; paintAll(); } });

      /* glisser-déposer pour réordonner (dans un dossier) */
      var clear = function () { Array.prototype.forEach.call(el.querySelectorAll('.fd-item'), function (n) { n.classList.remove('over', 'drag'); }); };
      el.addEventListener('dragstart', function (e) { var it = e.target.closest && e.target.closest('.fd-item'); if (!it) return; drag = it.dataset.id; it.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', drag); } catch (x) {} });
      el.addEventListener('dragover', function (e) { var it = e.target.closest('.fd-item'); if (!drag || !it || it.dataset.id === drag) return; e.preventDefault(); Array.prototype.forEach.call(el.querySelectorAll('.fd-item.over'), function (n) { n.classList.remove('over'); }); it.classList.add('over'); });
      el.addEventListener('drop', function (e) {
        var it = e.target.closest('.fd-item'), f = state.folder && F.get(state.folder); if (!drag || !it || !f) return;
        e.preventDefault();
        var ids = f.ids.slice(), from = ids.indexOf(drag), to = ids.indexOf(it.dataset.id);
        if (from >= 0 && to >= 0) { ids.splice(to, 0, ids.splice(from, 1)[0]); F.reorder(f.id, ids); }
        drag = null; paint();
      });
      el.addEventListener('dragend', function () { drag = null; clear(); });
    },
  };
})(window.AS);
