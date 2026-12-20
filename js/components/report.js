/* VELTO · « Signaler un problème » : bouton dans la barre du haut + fenêtre d'envoi.
   Le message part vers le formulaire Netlify « signalement » (voir index.html), qui t'envoie un e-mail
   (Netlify → Forms → signalement → Settings & notifications → Email notification).
   Si l'envoi échoue, un lien propose d'écrire par e-mail à la place (le code d'erreur est affiché). */
(function (AS) {
  'use strict';
  var u = AS.u, esc = u.esc;
  var TO = (AS.config && AS.config.REPORT_EMAIL) || 'mohaaaaecom@gmail.com';
  var modal = null, opener = null;

  function context() {
    var tier = ''; try { tier = AS.tierLabel(); } catch (e) {}
    return {
      page: location.hash || '/', compte: (AS.me && AS.me.email) || '', uid: (AS.me && AS.me.uid) || '', plan: tier,
      appareil: navigator.userAgent, ecran: innerWidth + 'x' + innerHeight, date: new Date().toISOString()
    };
  }
  function build() {
    modal = document.createElement('div');
    modal.id = 'report'; modal.className = 'modal'; modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true'); modal.setAttribute('aria-labelledby', 'rep-t');
    modal.innerHTML = '<div class="modal-card rep-card"><h2 id="rep-t">Signaler un problème</h2>' +
      '<p class="sub">Dis-nous ce qui ne marche pas : le message arrive directement par e-mail.</p>' +
      '<form id="rep-form" novalidate>' +
      '<div class="field"><label for="rep-msg">Que s’est-il passé ?</label><textarea class="input" id="rep-msg" rows="5" maxlength="2000" placeholder="Ex. : la recherche reste bloquée sur « Lecture des annonces »."></textarea></div>' +
      '<div class="field"><label for="rep-mail">Ton e-mail (pour te répondre)</label><input class="input" id="rep-mail" type="email" autocomplete="email" placeholder="toi@exemple.fr"></div>' +
      '<p class="modal-msg" id="rep-st" role="status"></p>' +
      '<button class="btn primary block" type="submit" id="rep-go">Envoyer</button>' +
      '<button class="link-btn" type="button" data-close>Annuler</button></form>' +
      '<p class="tiny faint rep-note">Joint automatiquement : la page, ton forfait et ton navigateur.</p></div>';
    document.body.appendChild(modal);
    modal.addEventListener('click', function (e) { if (e.target === modal || e.target.closest('[data-close]')) close(); });
    modal.querySelector('#rep-form').addEventListener('submit', send);
  }
  function open() {
    if (!modal) build();
    opener = document.activeElement;
    var m = modal.querySelector('#rep-mail'); if (!m.value && AS.me && AS.me.email) m.value = AS.me.email;
    modal.querySelector('#rep-st').textContent = ''; modal.querySelector('#rep-st').className = 'modal-msg';
    modal.style.display = 'flex';
    setTimeout(function () { modal.querySelector('#rep-msg').focus(); }, 30);
  }
  function close() { if (!modal) return; modal.style.display = 'none'; if (opener && opener.focus) opener.focus(); }
  addEventListener('keydown', function (e) { if (e.key === 'Escape' && modal && modal.style.display === 'flex') close(); });

  function send(e) {
    e.preventDefault();
    var msg = modal.querySelector('#rep-msg'), mail = modal.querySelector('#rep-mail'), st = modal.querySelector('#rep-st'), go = modal.querySelector('#rep-go');
    var say = function (t, ok) { st.textContent = t; st.className = 'modal-msg ' + (ok ? 'ok' : 'err'); };
    var text = msg.value.trim();
    if (text.length < 10) { say('Décris le problème en quelques mots (10 caractères minimum).'); msg.focus(); return; }
    var c = context(), data = Object.assign({ 'form-name': 'signalement', 'bot-field': '', message: text, email: mail.value.trim() }, c);
    go.disabled = true; say('Envoi…', true);
    fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(data).toString() })
      .then(function (r) {
        if (!r.ok) throw new Error('http ' + r.status);
        msg.value = ''; close(); AS.toast('Merci, ton signalement est envoyé.');
      })
      .catch(function (err) { // secours : lien vers l'application mail (rien ne s'ouvre tout seul) ; le code d'erreur aide à comprendre la cause
        var m = /http (\d+)/.exec((err && err.message) || ''), code = m ? 'erreur ' + m[1] : 'réseau';
        var body = text + '\n\n—\nPage : ' + c.page + '\nCompte : ' + c.compte + '\nForfait : ' + c.plan + '\nNavigateur : ' + c.appareil;
        st.className = 'modal-msg err';
        st.innerHTML = 'Envoi impossible (' + esc(code) + '). <a href="mailto:' + esc(TO) + '?subject=' + encodeURIComponent('Problème sur VELTO') + '&body=' + encodeURIComponent(body) + '" style="text-decoration:underline">Envoyer par e-mail à la place</a>';
      })
      .then(function () { go.disabled = false; });
  }

  /* bouton « Signaler un problème » dans la barre du haut, à côté du bouton de thème (structure connue : #theme-btn) */
  function mountTopbar() {
    if (document.getElementById('rep-top')) return;
    var theme = document.getElementById('theme-btn'); if (!theme || !theme.parentNode) return;
    var b = document.createElement('button');
    b.id = 'rep-top'; b.type = 'button'; b.className = 'icon-btn'; b.title = 'Signaler un problème'; b.setAttribute('aria-label', 'Signaler un problème');
    b.innerHTML = u.icon('alert'); b.addEventListener('click', open);
    theme.parentNode.insertBefore(b, theme);
  }
  AS.report = { open: open, mountTopbar: mountTopbar };
})(window.AS);
