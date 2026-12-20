/* VELTO · demande de devis Entreprise.
   Les demandes partent vers Netlify Forms (formulaire « devis-entreprise » déclaré dans index.html) :
   elles apparaissent dans Netlify → Forms, avec notification par email réglable. Hors Netlify, on propose l'email de secours (AS.config.CONTACT_EMAIL). */
(function (AS) {
  'use strict';
  var u = AS.u, esc = u.esc, box = null, prev = null;

  function close() { if (!box) return; box.style.display = 'none'; if (prev && prev.focus) prev.focus(); }
  function field(id, label, type, ac, extra) { return '<div class="field' + (extra && extra.full ? ' full' : '') + '"><label for="q-' + id + '">' + label + '</label><input class="input" id="q-' + id + '" name="' + id + '" type="' + (type || 'text') + '" autocomplete="' + (ac || 'off') + '"' + (extra && extra.req ? ' required' : '') + '></div>'; }

  function open() {
    prev = document.activeElement;
    if (!box) {
      box = document.createElement('div'); box.id = 'quote'; box.className = 'modal';
      box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'q-title');
      document.body.appendChild(box);
      box.addEventListener('click', function (e) { if (e.target === box || e.target.closest('[data-qclose]')) close(); });
      addEventListener('keydown', function (e) { if (e.key === 'Escape' && box.style.display !== 'none') close(); });
    }
    var mail = AS.cfg.CONTACT_EMAIL;
    box.innerHTML = '<div class="modal-card quote-card"><p class="eyebrow qc-eyebrow">Entreprise · sur devis</p><h2 id="q-title">Parlons de ton volume</h2>' +
      '<p class="sub">Flotte, réseau, équipe de plusieurs personnes : décris ton activité, on te répond sous 48 h ouvrées avec une proposition adaptée.</p>' +
      '<form id="q-form" novalidate>' +
      field('nom', 'Nom', 'text', 'name', { req: 1 }) + field('societe', 'Société', 'text', 'organization') +
      field('email', 'Email professionnel', 'email', 'email', { req: 1 }) + field('telephone', 'Téléphone (facultatif)', 'tel', 'tel') +
      '<div class="field"><label for="q-activite">Activité</label><select class="select input" id="q-activite" name="activite"><option>Garage / marchand</option><option>Concession / réseau</option><option>Mandataire</option><option>Flotte d’entreprise</option><option>Loueur</option><option>Autre</option></select></div>' +
      '<div class="field"><label for="q-volume">Analyses par mois</label><select class="select input" id="q-volume" name="volume"><option>Moins de 300</option><option>300 à 1 000</option><option>1 000 à 5 000</option><option>Plus de 5 000</option></select></div>' +
      '<div class="field full"><label for="q-message">Ton besoin</label><textarea class="input" id="q-message" name="message" rows="3" placeholder="Nombre de collaborateurs, outils souhaités, calendrier…"></textarea></div>' +
      '<input type="text" name="bot-field" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;opacity:0;height:0">' +
      '<p id="q-msg" role="alert" class="modal-msg full"></p>' +
      '<button class="btn primary block full" type="submit" id="q-go">Envoyer ma demande</button></form>' +
      '<button class="link-btn" type="button" data-qclose style="width:100%;margin-top:8px">Fermer</button>' +
      (mail ? '<p class="tiny muted" style="text-align:center">Tu préfères écrire ? <a href="mailto:' + esc(mail) + '"><b>' + esc(mail) + '</b></a></p>' : '') + '</div>';
    var me = AS.me || {}, f = box.querySelector('#q-form');
    if (me.name) f.nom.value = me.name; if (me.email) f.email.value = me.email;
    f.addEventListener('submit', submit);
    box.style.display = 'flex';
    f.nom.focus();
  }

  async function submit(e) {
    e.preventDefault();
    var f = e.target, msg = box.querySelector('#q-msg'), btn = box.querySelector('#q-go'), label = btn.textContent;
    var mailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.value.trim());
    if (!f.nom.value.trim() || !mailOk) { msg.className = 'modal-msg err full'; msg.textContent = 'Indique ton nom et un email valide.'; return; }
    var data = new URLSearchParams(new FormData(f)); data.set('form-name', AS.cfg.QUOTE_FORM);
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span>' + label; msg.textContent = '';
    try {
      var r = await fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: data.toString() });
      if (!r.ok) throw new Error('send');
      box.querySelector('.quote-card').innerHTML = '<span class="empty-ico" style="margin:0 auto 14px">' + u.icon('tick') + '</span><h2 style="text-align:center">Demande envoyée</h2><p class="sub" style="text-align:center">Merci ! On revient vers toi sous 48 h ouvrées à l’adresse indiquée.</p><button class="btn primary block" type="button" data-qclose style="margin-top:22px">Fermer</button>';
    } catch (err) {
      var mail = AS.cfg.CONTACT_EMAIL;
      msg.className = 'modal-msg err full';
      msg.innerHTML = 'Envoi impossible pour le moment.' + (mail ? ' Écris-nous à <a href="mailto:' + esc(mail) + '"><b>' + esc(mail) + '</b></a>.' : ' Réessaie dans un instant.');
      btn.disabled = false; btn.textContent = label;
    }
  }

  AS.quote = { open: open, close: close };
})(window.AS);
