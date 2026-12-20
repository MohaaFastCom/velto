/* VELTO · tracker.js : enregistre les vraies étapes du funnel dans Supabase (analytics_events).
   Rien de personnel : un identifiant aléatoire par navigateur, la page, la source (instagram, tiktok, youtube…).
   À charger APRÈS js/auth.js. Les paiements ne passent jamais par ici : ils viennent du webhook Stripe. */
window.AS = window.AS || {};
(function (AS) {
  'use strict';
  if (/admin\.html/.test(location.pathname)) return;

  var get = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var set = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
  var client = function () { return AS.auth && AS.auth.sb; };

  var vid = get('velto_vid');
  if (!vid) {
    vid = window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
    set('velto_vid', vid);
  }

  /* source du visiteur : ?utm_source=tiktok (ou ?src=tiktok) en priorité, sinon le site d'où il vient */
  var NAMES = [['instagram', /instagram|^l\.ig|^ig\./], ['tiktok', /tiktok/], ['youtube', /youtube|youtu\.be/], ['google', /google/],
    ['facebook', /facebook|^fb\.|^l\.facebook/], ['snapchat', /snap/], ['x', /^t\.co$|twitter|^x\.com$/]];
  function detect() {
    var p = new URLSearchParams(location.search), s = (p.get('utm_source') || p.get('src') || '').toLowerCase();
    if (!s && document.referrer) {
      try { var h = new URL(document.referrer).hostname.replace(/^www\./, ''); if (h !== location.hostname) s = h; } catch (e) {}
    }
    if (!s) return null;
    for (var i = 0; i < NAMES.length; i++) if (NAMES[i][1].test(s)) return NAMES[i][0];
    return s.slice(0, 40);
  }
  var found = detect();
  if (found) set('velto_src', found);
  var src = get('velto_src') || 'direct';

  function track(event, meta) {
    var c = client();
    if (!c) return Promise.resolve();
    var row = { visitor_id: vid, event: event, path: (location.hash || '#/').slice(0, 200), source: src };
    if (meta) row.meta = meta;
    return Promise.resolve(c.from('analytics_events').insert(row)).then(function () {}, function () {});
  }
  AS.track = track;

  /* 1) pages vues (une fois par page et par session) */
  var seen = {};
  function view() {
    var k = location.hash || '#/';
    if (seen[k]) return;
    seen[k] = 1;
    track('page_view');
  }
  view();
  addEventListener('hashchange', view);

  /* 2) analyse lancée : le solde de crédits baisse d'exactement 1 */
  var prev = null;
  document.addEventListener('as:access', function () {
    var left = AS.access && AS.access.loaded ? AS.access.left | 0 : null;
    if (left === null) return;
    if (prev !== null && left === prev - 1) track('scan');
    prev = left;
  });

  /* 3) page de paiement ouverte : on attend 600 ms au plus que l'événement parte avant la redirection Stripe */
  function wrapPay() {
    if (!AS.openPay || AS.openPay.__tracked) return;
    var orig = AS.openPay;
    AS.openPay = function (planId) {
      var self = this, args = arguments;
      Promise.race([track('checkout_open', { plan: planId }), new Promise(function (r) { setTimeout(r, 600); })])
        .then(function () { orig.apply(self, args); });
    };
    AS.openPay.__tracked = true;
  }
  wrapPay();
  document.addEventListener('DOMContentLoaded', wrapPay);
})(window.AS);
