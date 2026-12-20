/* Vue · Assistant IA : un chat qui répond à toutes les questions (auto, négociation, revente, et le reste).
   Les réponses viennent de la fonction Netlify `assistant` (clé ANTHROPIC_API_KEY côté serveur). */
(function (AS) {
  'use strict';
  var u = AS.u, $ = u.$, esc = u.esc, ui = AS.ui, S = AS.store;
  var API = '/.netlify/functions/assistant', MAX = 40;
  var SUGGEST = [
    'Comment négocier une voiture à 12 000 € sous la cote ?',
    'Quels signaux d’alerte repérer dans une annonce Leboncoin ?',
    'Diesel ou essence pour 15 000 km par an ?',
    'Comment calculer ma marge sur un achat-revente ?',
    'Quels documents demander au vendeur avant d’acheter ?',
    'Explique-moi la différence entre cote et prix demandé.',
  ];
  var key = function () { return 'as_chat_' + (AS.me.uid || 'anon'); };

  /* texte → HTML sûr : on échappe tout, puis gras, code, listes et paragraphes */
  function md(t) {
    var out = [], list = null;
    var inline = function (s) { return esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>'); };
    var close = function () { if (list) { out.push('</' + list + '>'); list = null; } };
    String(t).split('\n').forEach(function (line) {
      var ul = /^\s*[-•*]\s+(.*)/.exec(line), ol = /^\s*\d+[.)]\s+(.*)/.exec(line);
      if (ul || ol) { var tag = ul ? 'ul' : 'ol'; if (list !== tag) { close(); out.push('<' + tag + '>'); list = tag; } out.push('<li>' + inline((ul || ol)[1]) + '</li>'); }
      else if (!line.trim()) close();
      else { close(); out.push('<p>' + inline(line.replace(/^#+\s*/, '')) + '</p>'); }
    });
    close(); return out.join('');
  }
  function context() {
    return S.all().filter(function (d) { return !d.demo; }).slice(0, 8).map(function (d) {
      var v = d.v || {}, m = d.margin && d.margin.margin != null ? ', marge estimée ' + Math.round(d.margin.margin) + ' €' : '';
      return AS.vehicleName(v) + (v.year ? ' ' + v.year : '') + (v.km ? ', ' + v.km + ' km' : '') + ', ' + v.price + ' € demandés, score ' + d.score + '/100' + m;
    });
  }

  AS.views.assistant = {
    title: 'Assistant IA',
    render: function (el) {
      var msgs = (u.ls(key()) || []).slice(-MAX), busy = false;
      el.innerHTML = ui.head('Assistant IA', 'Pose n’importe quelle question : achat, négociation, mécanique, revente… et le reste aussi.', '<button class="btn" type="button" id="as-new">' + u.icon('plus') + 'Nouvelle conversation</button>') +
        '<section class="card as-chat"><div class="as-msgs" id="as-msgs" role="log" aria-live="polite"></div>' +
        '<form class="as-form" id="as-form" novalidate><label class="sr" for="as-in">Ton message</label><textarea class="input" id="as-in" rows="1" maxlength="2000" placeholder="Écris ta question…"></textarea>' +
        '<button class="btn primary as-send" type="submit" aria-label="Envoyer">' + u.icon('send') + '</button></form>' +
        '<p class="tiny faint as-note">L’assistant peut se tromper : vérifie les montants et les informations importantes. Il voit tes derniers dossiers pour répondre à tes questions sur eux.</p></section>';
      var box = $('#as-msgs', el), inp = $('#as-in', el);

      function bubble(m) { return '<div class="as-m ' + m.role + (m.error ? ' err' : '') + '"><div class="as-b">' + (m.role === 'user' ? '<p>' + esc(m.content).replace(/\n/g, '<br>') + '</p>' : md(m.content)) + '</div></div>'; }
      function paint(typing) {
        if (!msgs.length && !typing) {
          box.innerHTML = '<div class="as-empty"><span class="as-spark">' + u.icon('spark') + '</span><h2>Comment puis-je t’aider ?</h2><p class="muted">Demande-moi un avis sur une annonce, un prix à proposer, un risque à vérifier, ou n’importe quelle autre question.</p><div class="as-sug">' +
            SUGGEST.map(function (s) { return '<button type="button" class="chip" data-s="' + esc(s) + '">' + esc(s) + '</button>'; }).join('') + '</div></div>';
          return;
        }
        box.innerHTML = msgs.map(bubble).join('') + (typing ? '<div class="as-m assistant"><div class="as-b as-typing" aria-label="L’assistant écrit"><i></i><i></i><i></i></div></div>' : '');
        box.scrollTop = box.scrollHeight;
      }
      var save = function () { u.ls(key(), msgs.slice(-MAX)); };

      async function send(text) {
        text = String(text || '').trim(); if (!text || busy) return;
        busy = true; msgs.push({ role: 'user', content: text }); save(); inp.value = ''; grow(); paint(true);
        try {
          var s = AS.auth && AS.auth.sb ? (await AS.auth.sb.auth.getSession()).data.session : null;
          if (!s) throw new Error('Connecte-toi pour utiliser l’assistant.');
          var history = msgs.filter(function (m) { return !m.error; }).map(function (m) { return { role: m.role, content: m.content }; });
          var r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.access_token }, body: JSON.stringify({ messages: history, context: context() }) });
          var j = {}; try { j = await r.json(); } catch (e) {}
          if (!r.ok) throw new Error(j.error || 'Erreur ' + r.status);
          msgs.push({ role: 'assistant', content: j.reply });
        } catch (err) {
          msgs.push({ role: 'assistant', content: (err && err.message) || 'Une erreur est survenue. Réessaie.', error: true });
        }
        busy = false; save(); paint(); if (matchMedia('(min-width:700px)').matches) inp.focus();
      }
      function grow() { inp.style.height = 'auto'; inp.style.height = Math.min(160, inp.scrollHeight) + 'px'; }

      $('#as-form', el).addEventListener('submit', function (e) { e.preventDefault(); send(inp.value); });
      inp.addEventListener('input', grow);
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(inp.value); } });
      box.addEventListener('click', function (e) { var s = e.target.closest('[data-s]'); if (s) send(s.dataset.s); });
      $('#as-new', el).addEventListener('click', function () { if (busy) return; msgs = []; save(); paint(); inp.focus(); });
      paint();
    },
  };
})(window.AS);
