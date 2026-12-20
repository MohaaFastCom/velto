/* VELTO · carte véhicule partagée (Bons plans, Mes dossiers).
   Mode `locked` : les données rentables sont remplacées par des valeurs factices floutées, jamais envoyées au DOM. */
(function (AS) {
  'use strict';
  var u = AS.u, esc = u.esc, ui = AS.ui;

  function photo(d) {
    var v = d.v || {}, s = v.image || v.img || v.photo || v.picture || v.thumbnail || (v.images && v.images[0]) || (v.photos && v.photos[0]) || d.image || d.img || d.photo || '';
    if (s && typeof s === 'object') s = s.url || s.src || '';
    return /^https:\/\//.test(s) ? s : '';
  }
  var bl = function (t) { return '<span class="bl" aria-hidden="true">' + t + '</span>'; };

  /* o : { locked, foot (html), badge (html) } */
  ui.dealCard = function (d, o) {
    o = o || {};
    var v = d.v || {}, lock = !!o.locked, img = photo(d);
    var gain = d.margin ? d.margin.margin : null;
    var media = (img ? '<img src="' + esc(img) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">' : '') + '<span class="vc-ph" aria-hidden="true">' + u.icon('car') + '</span>';
    var meta = [v.year, v.km ? u.N(v.km) + ' km' : ''].filter(Boolean).join(' · ');
    var score = lock ? bl('00') : '<b class="num">' + d.score + '</b>';
    var gainTxt = lock ? bl('+0 000 €') : (gain == null ? '—' : u.signed(gain));
    var rows = [
      ['Valeur marché', lock ? bl('00 000 €') : (d.val ? u.E(d.val.cote) : '—')],
      ['Vendeur', lock ? bl('Xxxxxxxxxx') : (v.seller === 'pro' ? 'Professionnel' : v.seller === 'private' ? 'Particulier' : '—')],
      ['Lieu', lock ? bl('Xxxxxxxx · 00 km') : (esc(v.city || '—') + (v.zip ? ' · ' + esc(String(v.zip).slice(0, 2)) : ''))],
      ['Confiance', lock ? bl('00 %') : d.score + ' %'],
    ];
    var foot = o.foot || (lock
      ? '<button class="btn block unlock" type="button" data-go="abonnement">' + u.icon('lock') + 'Voir tous les détails</button>'
      : '<button class="btn block primary" type="button" data-open="' + esc(d.id) + '">Voir tous les détails</button>');
    return '<article class="vcard' + (lock ? ' locked' : '') + '" data-id="' + esc(d.id) + '">' +
      '<div class="vc-media">' + media + '<span class="vc-badge">' + esc(meta || 'Véhicule') + '</span>' + (o.badge || '') +
      '<span class="vc-score ' + (lock ? 'neutral' : u.tone(d.score)) + '">' + score + '</span>' +
      '<div class="vc-title"><h3>' + esc(AS.vehicleName(v)) + '</h3><p>' + esc(v.version || v.title || '') + '</p></div></div>' +
      '<div class="vc-body"><div class="vc-price"><div><b class="num">' + u.E(v.price) + '</b><span>Prix demandé</span></div>' +
      '<div class="vc-gain"><b class="num ' + (!lock && gain > 0 ? 'good' : !lock && gain < 0 ? 'bad' : 'good') + '">' + gainTxt + '</b><span>' + (lock ? 'Gain net masqué' : 'Gain net') + '</span></div></div>' +
      '<dl class="vc-rows">' + rows.map(function (r) { return '<div><dt>' + r[0] + '</dt><dd class="num">' + r[1] + '</dd></div>'; }).join('') + '</dl>' +
      '<div class="vc-foot">' + foot + '</div></div></article>';
  };
})(window.AS);
