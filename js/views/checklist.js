/* Vue · Checklist de visite : 21 points (OK / !), progression en temps réel, défauts envoyés chiffrés vers la Négociation. */
(function (AS) {
  'use strict';
  var u = AS.u, $ = u.$, esc = u.esc, ui = AS.ui, S = AS.store;
  var key = function () { return 'as_check_' + (AS.me.uid || 'anon'); };

  AS.views.checklist = {
    title: 'Checklist de visite',
    render: function (el, p) {
      var st = u.ls(key()) || {}, total = 0, sel = p.id || (st._dossier || '');
      AS.CHECK.forEach(function (g) { total += g.items.length; });

      function save() { u.ls(key(), st); }
      function counts() {
        var ok = 0, ko = 0;
        AS.CHECK.forEach(function (g) { g.items.forEach(function (i) { if (st[i.id] === 'ok') ok++; else if (st[i.id] === 'ko') ko++; }); });
        return { ok: ok, ko: ko, done: ok + ko };
      }
      function defects() {
        var out = [];
        AS.CHECK.forEach(function (g) { g.items.forEach(function (i) { if (st[i.id] === 'ko') out.push(i.fee ? { t: i.fee[0], v: i.fee[1] } : { t: i.t, v: 0 }); }); });
        return out;
      }
      function html() {
        return AS.CHECK.map(function (g) {
          return '<section class="card panel chk-group"><h3>' + esc(g.g) + '</h3><ul class="chk">' + g.items.map(function (i) {
            var s = st[i.id];
            return '<li class="chk-row' + (s ? ' ' + s : '') + '"><span class="chk-t">' + esc(i.t) + (i.fee ? '<small class="muted"> · ' + u.E(i.fee[1]) + ' si défaut</small>' : '') + '</span>' +
              '<span class="chk-b" role="group" aria-label="' + esc(i.t) + '"><button type="button" class="ok" data-id="' + i.id + '" data-v="ok" aria-pressed="' + (s === 'ok') + '">OK</button><button type="button" class="ko" data-id="' + i.id + '" data-v="ko" aria-pressed="' + (s === 'ko') + '" aria-label="Problème signalé">!</button></span></li>';
          }).join('') + '</ul></section>';
        }).join('');
      }
      function progress() {
        var c = counts(), pct = Math.round(c.done / total * 100);
        $('#k-bar', el).style.width = pct + '%';
        $('#k-txt', el).innerHTML = '<b class="num">' + c.done + ' / ' + total + '</b> points vérifiés · <span class="good">' + c.ok + ' OK</span> · <span class="' + (c.ko ? 'bad' : 'muted') + '">' + c.ko + ' défaut' + (c.ko > 1 ? 's' : '') + '</span>';
        var tot = defects().reduce(function (s, d) { return s + d.v; }, 0);
        $('#k-send', el).disabled = !c.ko;
        $('#k-tot', el).textContent = c.ko ? 'Défauts chiffrés : ' + u.E(tot) : 'Aucun défaut signalé';
      }

      el.innerHTML = ui.head('Checklist de visite', '21 points à vérifier sur place. Touche OK ou ! pour chaque point.', '<button class="btn" type="button" id="k-reset">Réinitialiser</button>') +
        '<section class="card panel chk-top"><div class="field"><label for="k-d">Véhicule visité (facultatif)</label>' + ui.dossierSelect('k-d', sel, { manual: 'Aucun dossier' }) + '</div>' +
        '<div class="chk-prog"><div class="meter"><i id="k-bar"></i></div><p id="k-txt" class="small"></p></div>' +
        '<div class="row between"><b class="num" id="k-tot"></b><button class="btn primary" type="button" id="k-send">Envoyer les défauts vers Négociation ' + u.icon('arrow') + '</button></div></section>' +
        '<div class="chk-grid" id="k-list">' + html() + '</div>';
      progress();

      el.addEventListener('click', function (e) {
        var b = e.target.closest('button[data-id]');
        if (b) {
          var id = b.dataset.id, v = b.dataset.v;
          if (st[id] === v) delete st[id]; else st[id] = v;
          save();
          var row = b.closest('.chk-row'); row.className = 'chk-row' + (st[id] ? ' ' + st[id] : '');
          u.$$('button', row).forEach(function (x) { x.setAttribute('aria-pressed', String(st[id] === x.dataset.v)); });
          progress(); return;
        }
        if (e.target.closest('#k-reset')) { st = { _dossier: $('#k-d', el).value }; save(); $('#k-list', el).innerHTML = html(); progress(); AS.toast('Checklist réinitialisée'); return; }
        if (e.target.closest('#k-send')) {
          var f = defects(); if (!f.length) { AS.toast('Aucun défaut signalé'); return; }
          AS.go('negociation', { fees: f, id: $('#k-d', el).value || undefined });
        }
      });
      $('#k-d', el).addEventListener('change', function (e) { st._dossier = e.target.value; save(); });
    },
  };
})(window.AS);
