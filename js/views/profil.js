/* Vue · Profil : remplacée par « Réglages » (js/views/reglages.js). On garde la route pour les anciens liens. */
(function (AS) {
  'use strict';
  AS.views.profil = { title: 'Réglages', render: function () { setTimeout(function () { AS.go('reglages'); }, 0); } };
})(window.AS);
