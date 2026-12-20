# VELTO

Site + application pour acheter au bon prix et revendre avec la bonne marge. Front statique (HTML/CSS/JS), backend Netlify Functions + Supabase.

## Lancer
Servir le dossier en HTTP (`python3 -m http.server`) ou le déployer sur Netlify. Les fonctions `netlify/functions/scan.js` et `ad.js` demandent la variable `APIFY_TOKEN`.

## Structure
- `index.html` : site public (navbar, accueil, tarifs, FAQ, footer), page de connexion / inscription (`#connexion`, `#inscription`) et application (`#/dashboard`, `#/recherche`, `#/analyse`…).
- `js/config.js` : **le seul fichier à modifier avant la mise en ligne** : liens de paiement Stripe, email de contact, nom du formulaire de devis.
- `js/auth.js` : authentification Supabase (Google, email), crédits (`profiles`, RPC `consume_scan`), paiement Stripe.
- `js/views/recherche.js` : recherche par critères (budget, marque, modèle, km, années, motorisation, boîte, ville). `analyse.js` : analyse par lien d’annonce. Les deux consomment 1 crédit.
- `js/quote.js` : demande de devis Entreprise (Netlify Forms, formulaire `devis-entreprise`).
- `supabase/plans.sql` : fonctions d’activation de formule et de renouvellement mensuel des crédits.
- `assets/` : logo VELTO en version claire et sombre (le site choisit automatiquement selon le thème).

## Formules
Découverte 0 € (3 analyses ou recherches offertes) · Acheteur 19,90 €/mois (50 par mois) · Revendeur Pro 69,90 €/mois (150 par mois, plus d’« illimité ») · Entreprise sur devis.

## Brancher Stripe
1. Dans Stripe, crée un *Payment Link* par formule (abonnement mensuel 19,90 € et 69,90 €).
2. Colle les liens dans `js/config.js` (`STRIPE.acheteur`, `STRIPE.pro`). VELTO ajoute `prefilled_email` et `client_reference_id` (id du compte Supabase).
3. Après paiement, active le compte : `select public.velto_activate('<id du compte>', 'pro');` (voir `supabase/plans.sql`). Un webhook Stripe (`checkout.session.completed`, `invoice.paid`) peut automatiser cette étape.
4. Facultatif : `STRIPE_PORTAL` = lien du portail client Stripe pour gérer ou résilier l’abonnement.

Tant qu’aucun lien n’est renseigné, la fenêtre de paiement invite à contacter VELTO au lieu d’un bouton cassé.

## Devis Entreprise
Le formulaire part vers Netlify Forms : les demandes arrivent dans *Netlify → Forms → devis-entreprise*, avec notification par email réglable. Renseigne `CONTACT_EMAIL` dans `config.js` pour proposer un email de secours.
