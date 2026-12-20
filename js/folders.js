/* VELTO · dossiers personnalisés : nom, couleur, voitures rangées dans l'ordre voulu.
   Stockage local (comme js/app.js) + synchronisation facultative avec la table `dossier_folders` (supabase/folders.sql).
   À charger après js/app.js. */
window.AS = window.AS || {};
(function (AS) {
  'use strict';
  var u = AS.u;
  var COLORS = ['#4d8dff', '#f5a524', '#a574e8', '#ef6a6a', '#f2c744', '#35c6a7', '#6fcf7f', '#f58bb8'];
  var key = function () { return 'as_folders_' + (AS.me.uid || 'anon'); };
  var read = function () { return u.ls(key()) || []; };
  var changed = function () { document.dispatchEvent(new CustomEvent('as:folders')); };
  var write = function (a) { u.ls(key(), a); changed(); };
  var now = function () { return new Date().toISOString(); };

  function push(f) {
    var sb = window.autoscopeSb;
    if (!sb || !AS.me.uid) return;
    sb.from('dossier_folders').upsert({ id: f.id, data: f, created_at: f.createdAt }).then(function () {}, function () {});
  }
  function save(f) { f.updatedAt = now(); write(read().map(function (x) { return x.id === f.id ? f : x; })); push(f); return f; }

  var F = AS.folders = {
    COLORS: COLORS,
    list: function () { return read().sort(function (a, b) { return String(a.createdAt).localeCompare(String(b.createdAt)); }); },
    get: function (id) { return read().filter(function (f) { return f.id === id; })[0] || null; },
    create: function (name, color) {
      name = String(name || '').trim().slice(0, 40);
      if (!name) throw new Error('Donne un nom au dossier.');
      var f = { id: 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: name, color: COLORS.indexOf(color) >= 0 ? color : COLORS[0], ids: [], createdAt: now(), updatedAt: now() };
      var a = read(); a.push(f); write(a); push(f); return f;
    },
    rename: function (id, name) { var f = F.get(id); name = String(name || '').trim().slice(0, 40); if (!f || !name) return null; f.name = name; return save(f); },
    recolor: function (id, color) { var f = F.get(id); if (!f || COLORS.indexOf(color) < 0) return null; f.color = color; return save(f); },
    remove: function (id) {
      write(read().filter(function (f) { return f.id !== id; }));
      var sb = window.autoscopeSb;
      if (sb && AS.me.uid) sb.from('dossier_folders').delete().eq('id', id).then(function () {}, function () {});
    },
    add: function (id, dealIds) { var f = F.get(id); if (!f) return; [].concat(dealIds).forEach(function (d) { if (f.ids.indexOf(d) < 0) f.ids.push(d); }); save(f); },
    unfile: function (id, dealId) { var f = F.get(id); if (!f) return; f.ids = f.ids.filter(function (x) { return x !== dealId; }); save(f); },
    reorder: function (id, ids) { var f = F.get(id); if (!f) return; f.ids = ids.slice(); save(f); },
    move: function (id, dealId, dir) {
      var f = F.get(id); if (!f) return; var i = f.ids.indexOf(dealId), j = i + dir;
      if (i < 0 || j < 0 || j >= f.ids.length) return;
      f.ids.splice(j, 0, f.ids.splice(i, 1)[0]); save(f);
    },
    of: function (dealId) { return F.list().filter(function (f) { return f.ids.indexOf(dealId) >= 0; }); },
    cars: function (f) { return (f.ids || []).map(function (id) { return AS.store.get(id); }).filter(Boolean); }, // les analyses supprimées disparaissent seules
    count: function (f) { return F.cars(f).length; },
    /* icône de dossier : la couleur passe par la variable --c */
    icon: function (color) {
      return '<svg class="fd-ico" style="--c:' + color + '" viewBox="0 0 160 120" aria-hidden="true"><path class="b" d="M10 26a10 10 0 0 1 10-10h38l12 12h70a10 10 0 0 1 10 10v66a10 10 0 0 1-10 10H20a10 10 0 0 1-10-10z"/><rect class="f" x="6" y="44" width="148" height="68" rx="12"/><path class="h" d="M6 56a12 12 0 0 1 12-12h124a12 12 0 0 1 12 12v1H6z"/></svg>';
    },
    pull: function () {
      var sb = window.autoscopeSb; if (!sb || !AS.me.uid) return;
      sb.from('dossier_folders').select('id,data').then(function (r) {
        if (!r || r.error || !r.data) return;
        var local = read(), byId = {}, remote = {}, dirty = false;
        local.forEach(function (f) { byId[f.id] = f; });
        r.data.forEach(function (row) {
          var d = row.data; if (!d) return; remote[row.id] = 1;
          var l = byId[row.id];
          if (!l) { local.push(d); dirty = true; }
          else if (String(d.updatedAt) > String(l.updatedAt)) { local[local.indexOf(l)] = d; dirty = true; }
        });
        if (dirty) write(local);
        local.forEach(function (f) { if (!remote[f.id]) push(f); });
      }, function () {});
    },
  };
  var pulled = '';
  document.addEventListener('as:access', function () { if (AS.me.uid && pulled !== AS.me.uid) { pulled = AS.me.uid; F.pull(); } });
})(window.AS);
