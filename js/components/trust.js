/* VELTO · confiance dans les résultats : repère les prix suspects (annonce à 1 €, prix sans rapport avec la cote)
   et choisit le badge affiché sur les cartes (exemple, prix à vérifier, baisse de prix). */
(function (AS) {
  'use strict';
  var esc = AS.u.esc;
  /* prix suspect : inconnu, inférieur à 300 €, ou inférieur à 30 % de la cote (erreur de prix, enchère, pièces, accident…) */
  AS.suspectPrice = function (d) {
    var p = d && d.v ? +d.v.price : 0, cote = d && d.val ? +d.val.cote : 0;
    if (!(p > 0)) return true;
    return p < 300 || (cote > 0 && p < cote * 0.3);
  };
  /* un seul badge par carte : exemple > prix à vérifier > baisse de prix */
  AS.dealBadge = function (d) {
    if (!d) return '';
    if (d.demo) return '<span class="vc-tag">Exemple</span>';
    if (AS.suspectPrice(d)) return '<span class="vc-tag warn" title="Prix très inférieur à la cote : vérifie l’annonce (erreur de prix, accident, pour pièces).">Prix à vérifier</span>';
    if (d.drop && d.drop.from > d.drop.to) return '<span class="vc-tag good" title="Prix de l’annonce baissé depuis ton analyse.">Baisse −' + esc(AS.u.E(d.drop.from - d.drop.to)) + '</span>';
    return '';
  };
})(window.AS);
