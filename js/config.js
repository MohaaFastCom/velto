/* VELTO · réglages à renseigner avant la mise en ligne. Ce fichier est le seul à modifier pour brancher Stripe et le contact. */
window.AS = window.AS || {};
AS.config = {
  /* Liens de paiement Stripe (mensuels). VELTO ajoute automatiquement prefilled_email et client_reference_id. */
  STRIPE: {
    acheteur: 'https://buy.stripe.com/6oUeVfcs69EP6Ly4DA4ow01',
    pro: 'https://buy.stripe.com/cNieVf2Rw7wH8TG1ro4ow00'
  },

  /* Liens de paiement Stripe ANNUELS (199 € et 699 €). */
  STRIPE_YEAR: {
    acheteur: 'https://buy.stripe.com/fZueVf4ZE4kv3zmgmi4ow04',
    pro: 'https://buy.stripe.com/dRmfZj9fU5ozgm83zw4ow02'
  },

  /* Portail client Stripe (gérer ou résilier son abonnement). Facultatif. */
  STRIPE_PORTAL: '',

  /* Adresse de contact : sert de secours si le formulaire de devis ne peut pas partir (hors Netlify). Facultatif. */
  CONTACT_EMAIL: '',

  /* Nom du formulaire Netlify qui reçoit les demandes de devis (voir le formulaire caché dans index.html). */
  QUOTE_FORM: 'devis-entreprise',
};
