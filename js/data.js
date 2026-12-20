/* VELTO · données statiques : plans, outils, FAQ, checklist, base de fiabilité (indicative), exemples de démonstration */
window.AS = window.AS || {};
(function (AS) {
  'use strict';

  AS.cfg = {
    STRIPE: (AS.config || {}).STRIPE || { acheteur: '', pro: '' },
    STRIPE_YEAR: (AS.config || {}).STRIPE_YEAR || { acheteur: '', pro: '' },
    STRIPE_PORTAL: (AS.config || {}).STRIPE_PORTAL || '',
    CONTACT_EMAIL: (AS.config || {}).CONTACT_EMAIL || '',
    QUOTE_FORM: (AS.config || {}).QUOTE_FORM || 'devis-entreprise',
    API: '/.netlify/functions/scan',      // recherche de marché (fonction existante, inchangée)
    AD_API: '/.netlify/functions/ad',     // analyse d'une annonce à partir de son lien
    CHECK_API: '/.netlify/functions/check-ads', // annonces retirées de Leboncoin (nettoyage des dossiers, sans crédit)
    FREE_ANALYSES: 3,                     // analyses ou recherches offertes à la création du compte
    BUYER_ANALYSES: 30,                   // par mois, formule Acheteur
    PRO_ANALYSES: 150,                    // par mois, formule Revendeur Pro
    FRAIS: 350,                           // carte grise et frais de dossier, estimation par défaut
    GARANTIE: 80,
    IMMO_PER_DAY: 8,
    DEMO_PREFIX: 'demo-',
  };

  /* ---------- pondération du score ---------- */
  AS.WEIGHTS = [
    { id: 'price', label: 'Prix face à la cote', w: 35, color: 'var(--c1)', desc: 'L’écart entre le prix affiché et la cote estimée du modèle, à cet âge et ce kilométrage.' },
    { id: 'history', label: 'Historique prouvé', w: 25, color: 'var(--c2)', desc: 'Carnet, factures, contrôle technique, propriétaires : ce que l’annonce démontre vraiment.' },
    { id: 'reliab', label: 'Fiabilité du modèle', w: 20, color: 'var(--c3)', desc: 'Pannes connues sur cette motorisation, au kilométrage de l’annonce.' },
    { id: 'liquid', label: 'Liquidité à la revente', w: 20, color: 'var(--c4)', desc: 'La demande sur le modèle et le délai de revente estimé.' },
  ];
  AS.MALUS_MAX = 30;

  /* ---------- outils ---------- */
  AS.TOOLS = [
    { id: 'recherche', icon: 'search', name: 'Recherche par critères', desc: 'Budget, marque, modèle, kilométrage, années, motorisation, boîte : VELTO lit le marché et classe les annonces par score.', tier: 'free', tag: 'Tous les plans' },
    { id: 'analyse', icon: 'link', name: 'Analyse d’annonce', desc: 'Colle un lien Leboncoin : score sur 100, cote estimée, signaux d’alerte et marge potentielle.', tier: 'free', tag: 'Tous les plans' },
    { id: 'fiabilite', icon: 'shield', name: 'Fiabilité du modèle', desc: 'Note sur 100, fiabilité par organe et pannes connues par tranche de kilomètres.', tier: 'buyer', tag: 'Acheteur' },
    { id: 'comparateur', icon: 'scale', name: 'Comparateur', desc: 'Deux ou trois dossiers côte à côte, la meilleure valeur surlignée sur chaque ligne.', tier: 'buyer', tag: 'Acheteur' },
    { id: 'marge', icon: 'euro', name: 'Marge achat-revente', desc: 'Marge nette, point mort et prix d’achat maximal avant d’appeler le vendeur.', tier: 'pro', tag: 'Revendeur Pro' },
    { id: 'financement', icon: 'bank', name: 'Simulateur de financement', desc: 'La mensualité d’un crédit auto et le budget maximal accessible.', tier: 'buyer', tag: 'Acheteur' },
    { id: 'negociation', icon: 'chat', name: 'Négociation', desc: 'Prix d’ouverture, cible et limite, plus un message prêt à envoyer au vendeur.', tier: 'buyer', tag: 'Acheteur' },
    { id: 'checklist', icon: 'list', name: 'Checklist de visite', desc: '21 points à vérifier sur place. Les défauts partent chiffrés vers la négociation.', tier: 'free', tag: 'Tous les plans' },
  ];

  /* ---------- plans (port de la section tarifs 21st.dev) ---------- */
  AS.billing = 'month'; // 'month' ou 'year' : choisi avec le bouton Mensuel / Annuel
  AS.PLANS = [
    { id: 'decouverte', name: 'Découverte', description: 'Pour essayer VELTO sur tes premières annonces, sans carte bancaire.', price: 0, button: 'Commencer gratuitement', variant: 'outline',
      features: [{ t: '3 analyses ou recherches offertes', i: 'link' }, { t: 'Score sur 100 et cote estimée', i: 'gauge' }, { t: 'Checklist de visite', i: 'list' }],
      includesTitle: 'Inclus aussi :', includes: ['Aperçu de tous les outils', 'Dossiers enregistrés automatiquement'] },
    { id: 'acheteur', name: 'Acheteur', description: 'Pour trouver ta prochaine voiture et négocier au meilleur prix.', price: 19.9, priceYear: 199, period: '/ mois', note: 'Sans engagement', button: 'Choisir Acheteur', variant: 'default', popular: true,
      features: [{ t: '30 analyses ou recherches par mois', i: 'link' }, { t: 'Accès aux bons plans', i: 'tag' }, { t: 'Fiabilité du modèle et pannes connues', i: 'shield' }, { t: 'Comparateur de dossiers', i: 'scale' }],
      includesTitle: 'Tout Découverte, plus :', includes: ['Simulateur de financement', 'Générateur de négociation', 'Checklist de visite vers la négociation'] },
    { id: 'pro', name: 'Revendeur Pro', description: 'Pour les marchands, garages et mandataires qui achètent pour revendre.', price: 69.9, priceYear: 699, period: '/ mois', note: 'Sans engagement', button: 'Choisir Revendeur Pro', variant: 'outline',
      features: [{ t: '150 analyses ou recherches par mois', i: 'link' }, { t: 'Scanner du marché en continu', i: 'radar' }, { t: 'Calculateur de marge achat-revente', i: 'euro' }],
      includesTitle: 'Tout Acheteur, plus :', includes: ['Scan limité aux gains nets supérieurs à 0 €', 'Point mort, prix d’achat maximal, immobilisation', 'Priorité sur les nouvelles annonces'] },
    { id: 'entreprise', name: 'Entreprise', description: 'Pour les groupes, flottes et réseaux de concessions qui ont besoin de volume.', price: null, priceLabel: 'Sur devis', note: 'Réponse sous 48 h ouvrées', button: 'Demander un devis', variant: 'dark', quote: true,
      features: [{ t: 'Volume d’analyses adapté à ton activité', i: 'link' }, { t: 'Accès pour plusieurs collaborateurs', i: 'user' }, { t: 'Prise en main de ton équipe', i: 'briefcase' }],
      includesTitle: 'Construit avec toi :', includes: ['Tout Revendeur Pro', 'Facturation et conditions sur mesure', 'Un interlocuteur dédié'] },
  ];


  AS.FAQ = [
    ['D’où viennent les annonces ?', 'VELTO lit les annonces publiques de Leboncoin et garde le lien vers chaque annonce d’origine. VELTO n’est affilié ni à Leboncoin ni à La Centrale.'],
    ['Quelle différence entre une analyse et une recherche ?', 'Une analyse part du lien d’une annonce précise : score, cote, signaux d’alerte, marge. Une recherche part de tes critères (budget, marque, modèle, kilométrage, années, motorisation, boîte) : VELTO lit le marché et classe les annonces par score. Chacune utilise 1 crédit.'],
    ['Comment est estimée la cote ?', 'VELTO utilise l’estimation de la plateforme quand elle existe, sinon la médiane des annonces comparables : même modèle, même énergie, âge proche, corrigée de l’écart de kilométrage. La cote est une estimation, avec un niveau de confiance affiché.'],
    ['Que contient le coût réel au kilomètre ?', 'Le carburant ou l’électricité, l’entretien, l’assurance, la décote et les réparations à provisionner, ramenés au kilomètre sur 4 ans à 15 000 km par an. Les hypothèses sont affichées avec le résultat.'],
    ['Un score élevé garantit-il une bonne affaire ?', 'Non. Au-dessus de 80, la voiture mérite une visite rapide. Vérifie toujours les papiers, le véhicule et le vendeur avant d’acheter : le score est une estimation, pas une promesse.'],
    ['Que se passe-t-il quand mes 3 analyses offertes sont utilisées ?', 'Tes dossiers restent consultables. Pour lancer de nouvelles analyses ou recherches, tu choisis la formule Acheteur ou Revendeur Pro, sans engagement.'],
    ['Revendeur Pro, c’est combien d’analyses ?', 'Revendeur Pro inclut 150 analyses ou recherches par mois, le calculateur de marge et le scan du marché en continu, qui ne garde que les bons plans à gain net positif. Le forfait Acheteur donne déjà accès à la page Bons plans. Au-delà, ou pour plusieurs collaborateurs, demande un devis Entreprise.'],
    ['Comment se passe le paiement ?', 'Le paiement par carte est sécurisé par Stripe. VELTO ne voit ni ne conserve ton numéro de carte. L’abonnement est mensuel, sans engagement, et tu peux le résilier à tout moment.'],
  ];


  /* ---------- checklist de visite : 21 points ---------- */
  AS.CHECK = [
    { g: 'Papiers', items: [
      { id: 'p1', t: 'Carte grise au nom du vendeur' },
      { id: 'p2', t: 'N° de série identique sur la carte grise et le châssis' },
      { id: 'p3', t: 'Contrôle technique de moins de 6 mois', fee: ['Contrôle technique à refaire', 90] },
      { id: 'p4', t: 'Carnet d’entretien et factures' },
      { id: 'p5', t: 'Certificat de situation administrative (non-gage)' } ] },
    { g: 'Extérieur', items: [
      { id: 'e1', t: 'Écarts de carrosserie réguliers' },
      { id: 'e2', t: 'Teinte homogène sur tous les panneaux', fee: ['Rayures et retouches de carrosserie', 250] },
      { id: 'e3', t: 'Usure des pneus uniforme', fee: ['Pneus à remplacer', 480] },
      { id: 'e4', t: 'Pas de trace d’humidité dans les feux' } ] },
    { g: 'Intérieur', items: [
      { id: 'i1', t: 'Usure du volant cohérente avec le kilométrage' },
      { id: 'i2', t: 'Tous les voyants s’éteignent au démarrage' },
      { id: 'i3', t: 'Climatisation froide en moins d’une minute', fee: ['Recharge ou réparation de la climatisation', 150] },
      { id: 'i4', t: 'Vitres, sièges et verrouillage électriques' } ] },
    { g: 'Moteur et mécanique', items: [
      { id: 'm1', t: 'Démarrage à froid sans fumée' },
      { id: 'm2', t: 'Pas de fuite sous le moteur' },
      { id: 'm3', t: 'Niveau et couleur de l’huile', fee: ['Vidange et filtres', 160] },
      { id: 'm4', t: 'Pas de bruit de courroie ou de chaîne', fee: ['Distribution à prévoir', 900] } ] },
    { g: 'Essai routier', items: [
      { id: 'r1', t: 'Ligne droite sans tirage' },
      { id: 'r2', t: 'Freinage sans vibration', fee: ['Plaquettes et disques', 360] },
      { id: 'r3', t: 'Passages de rapports sans à-coup' },
      { id: 'r4', t: 'Pas de bruit de suspension sur dos d’âne' } ] },
  ];

  /* frais proposés dans la négociation (les cases cochées partent dans le calcul) */
  AS.FEES = [
    { id: 'pneus', t: 'Pneus à remplacer', v: 480 },
    { id: 'freins', t: 'Plaquettes et disques', v: 360 },
    { id: 'distrib', t: 'Distribution à prévoir', v: 900 },
    { id: 'ct', t: 'Contrôle technique à refaire', v: 90 },
    { id: 'carro', t: 'Rayures et retouches de carrosserie', v: 250 },
    { id: 'vidange', t: 'Vidange et filtres', v: 160 },
  ];

  /* ---------- marques et modèles (saisie manuelle) ---------- */
  AS.MODELS = {
    RENAULT: ['Clio', 'Captur', 'Mégane', 'Twingo', 'Scénic', 'Kadjar', 'Arkana', 'Austral', 'Zoé', 'Kangoo'],
    PEUGEOT: ['108', '208', '2008', '308', '3008', '5008', '508', 'Partner'],
    CITROEN: ['C1', 'C3', 'C3 Aircross', 'C4', 'C5 Aircross', 'Berlingo', 'DS3'],
    VOLKSWAGEN: ['Up', 'Polo', 'Golf', 'T-Roc', 'Tiguan', 'Passat', 'Touran', 'Caddy'],
    AUDI: ['A1', 'A3', 'A4', 'A5', 'A6', 'Q2', 'Q3', 'Q5', 'Q7', 'TT'],
    BMW: ['Série 1', 'Série 2', 'Série 3', 'Série 4', 'Série 5', 'X1', 'X3', 'X5'],
    'MERCEDES-BENZ': ['Classe A', 'Classe B', 'Classe C', 'Classe E', 'CLA', 'GLA', 'GLC', 'Vito'],
    TOYOTA: ['Aygo', 'Yaris', 'Corolla', 'C-HR', 'RAV4', 'Auris', 'Prius'],
    FIAT: ['500', 'Panda', 'Tipo', '500X', 'Punto', 'Doblo'],
    DACIA: ['Sandero', 'Duster', 'Logan', 'Spring', 'Jogger', 'Lodgy'],
    FORD: ['Fiesta', 'Focus', 'Puma', 'Kuga', 'Mondeo'],
    OPEL: ['Corsa', 'Astra', 'Mokka', 'Crossland', 'Insignia'],
    HYUNDAI: ['i10', 'i20', 'i30', 'Tucson', 'Kona'],
    KIA: ['Picanto', 'Rio', 'Ceed', 'Sportage', 'Niro'],
    NISSAN: ['Micra', 'Juke', 'Qashqai', 'Leaf'],
    SEAT: ['Ibiza', 'Leon', 'Arona', 'Ateca'],
    SKODA: ['Fabia', 'Octavia', 'Kamiq', 'Karoq', 'Superb'],
    MAZDA: ['Mazda2', 'Mazda3', 'CX-3', 'CX-5'],
    TESLA: ['Model 3', 'Model Y'],
  };

  /* ---------- fiabilité : base indicative ----------
     Estimations générales issues de problèmes couramment signalés par famille de motorisation.
     Elles ne remplacent ni un diagnostic ni l'historique réel du véhicule. À faire valider / enrichir par un professionnel.
     issues : [km début, km fin, libellé, coût mini €, coût maxi €, probabilité 0-1] */
  AS.RELI = [
    { id: 'psa-puretech', name: 'PSA et Opel · essence 1.0 à 1.2 (PureTech et assimilés)', brands: ['peugeot', 'citroen', 'ds', 'opel'], fuel: 'essence', re: /puretech|1[.,]2|1[.,]0 ?vti|\b(82|110|130)\b/, from: 2013, score: 58,
      organs: [['Moteur', 52], ['Boîte', 76], ['Électronique', 70], ['Carrosserie', 82], ['Trains roulants', 78]],
      issues: [[50000, 110000, 'Courroie de distribution à bain d’huile : usure prématurée possible, remplacement à anticiper.', 900, 1300, .55], [60000, 130000, 'Consommation d’huile à surveiller entre deux vidanges.', 100, 400, .35], [80000, 200000, 'Bobines et bougies d’allumage.', 150, 350, .4]],
      note: 'Moteur apprécié à l’usage, mais l’entretien prouvé (distribution, huile) est décisif.' },
    { id: 'psa-hdi', name: 'PSA et Opel · diesel (HDi, BlueHDi, CDTI)', brands: ['peugeot', 'citroen', 'ds', 'opel'], fuel: 'diesel', score: 70,
      organs: [['Moteur', 72], ['Boîte', 76], ['Électronique', 68], ['Carrosserie', 80], ['Trains roulants', 74]],
      issues: [[80000, 160000, 'Filtre à particules et vanne EGR encrassés en usage urbain.', 500, 1500, .45], [90000, 180000, 'Injecteurs et pompe haute pression.', 600, 1800, .3], [100000, 220000, 'Système AdBlue / SCR (BlueHDi) : sonde, pompe, réservoir.', 400, 1200, .3], [120000, 220000, 'Embrayage et volant moteur.', 800, 1500, .4]],
      note: 'Mécanique éprouvée, coûts liés surtout à la dépollution.' },
    { id: 'vag-tdi', name: 'Groupe VW · diesel TDI', brands: ['volkswagen', 'audi', 'seat', 'skoda'], fuel: 'diesel', score: 68, dsg: true,
      organs: [['Moteur', 72], ['Boîte', 62], ['Électronique', 66], ['Carrosserie', 80], ['Trains roulants', 70]],
      issues: [[100000, 180000, 'Filtre à particules et vanne EGR.', 600, 1500, .45], [100000, 200000, 'Pompe à eau et thermostat.', 350, 700, .35], [120000, 220000, 'Embrayage et volant moteur bimasse.', 900, 1800, .4]],
      dsgIssue: [80000, 160000, 'Boîte DSG : mécatronique et embrayages, vidange de boîte à justifier.', 1200, 2800, .5],
      note: 'Moteur robuste ; la boîte DSG est le principal point de vigilance.' },
    { id: 'vag-tsi', name: 'Groupe VW · essence TSI / TFSI', brands: ['volkswagen', 'audi', 'seat', 'skoda'], fuel: 'essence', score: 74, dsg: true,
      organs: [['Moteur', 74], ['Boîte', 70], ['Électronique', 70], ['Carrosserie', 80], ['Trains roulants', 72]],
      issues: [[70000, 160000, 'Chaîne de distribution et tendeur (selon génération).', 800, 1600, .3], [80000, 200000, 'Consommation d’huile et bobines.', 150, 500, .35], [100000, 220000, 'Pompe à eau en plastique.', 300, 600, .35]],
      dsgIssue: [80000, 160000, 'Boîte DSG : vidange et mécatronique.', 1000, 2500, .4],
      note: 'Bon rendement, entretien régulier indispensable.' },
    { id: 'renault-dci', name: 'Renault, Dacia et Nissan · diesel dCi', brands: ['renault', 'dacia', 'nissan'], fuel: 'diesel', score: 74,
      organs: [['Moteur', 78], ['Boîte', 74], ['Électronique', 64], ['Carrosserie', 72], ['Trains roulants', 72]],
      issues: [[100000, 160000, 'Embrayage et volant moteur.', 700, 1300, .45], [120000, 220000, 'Injecteurs et vanne EGR.', 400, 1000, .35], [60000, 200000, 'Petits défauts électriques et de finition.', 50, 250, .5]],
      note: 'Mécanique simple et réparable à coût raisonnable.' },
    { id: 'renault-tce', name: 'Renault et Dacia · essence TCe', brands: ['renault', 'dacia'], fuel: 'essence', score: 68,
      organs: [['Moteur', 66], ['Boîte', 74], ['Électronique', 68], ['Carrosserie', 74], ['Trains roulants', 72]],
      issues: [[60000, 140000, 'Consommation d’huile et segments (petits TCe de première génération).', 300, 1200, .3], [80000, 160000, 'Chaîne de distribution (selon moteur).', 700, 1500, .25], [50000, 150000, 'Bobines et bougies.', 120, 300, .4]],
      note: 'Très répandu, bon marché à entretenir ; l’historique d’huile compte.' },
    { id: 'toyota-hybrid', name: 'Toyota et Lexus · hybride', brands: ['toyota', 'lexus'], fuel: 'hybride', score: 92,
      organs: [['Moteur', 93], ['Boîte', 96], ['Électronique', 88], ['Carrosserie', 86], ['Trains roulants', 88]],
      issues: [[150000, 300000, 'Batterie hybride : contrôle de capacité conseillé.', 80, 1500, .2], [100000, 200000, 'Pompe à eau.', 300, 500, .3], [60000, 250000, 'Disques de frein peu sollicités, à surveiller.', 150, 300, .4]],
      note: 'Référence de fiabilité de la catégorie ; le prix d’achat reste le critère principal.' },
    { id: 'toyota-ess', name: 'Toyota · essence', brands: ['toyota'], fuel: 'essence', score: 88,
      organs: [['Moteur', 90], ['Boîte', 88], ['Électronique', 86], ['Carrosserie', 84], ['Trains roulants', 86]],
      issues: [[100000, 220000, 'Pompe à eau et accessoires.', 300, 500, .3], [60000, 250000, 'Freins et consommables.', 200, 400, .5]], note: 'Mécanique sobre et durable.' },
    { id: 'bmw-diesel', name: 'BMW · diesel', brands: ['bmw'], fuel: 'diesel', score: 64,
      organs: [['Moteur', 66], ['Boîte', 76], ['Électronique', 60], ['Carrosserie', 76], ['Trains roulants', 62]],
      issues: [[100000, 180000, 'Chaîne de distribution et tendeur (selon moteur).', 1500, 3200, .35], [100000, 200000, 'Volant moteur bimasse et embrayage.', 900, 1600, .4], [80000, 200000, 'Entretien plus cher : bras de suspension, freins, pièces.', 400, 1200, .5]],
      note: 'Agréable à conduire, mais l’entretien est plus coûteux : exige un carnet complet.' },
    { id: 'mercedes', name: 'Mercedes-Benz', brands: ['mercedes-benz', 'mercedes'], score: 70,
      organs: [['Moteur', 72], ['Boîte', 74], ['Électronique', 64], ['Carrosserie', 76], ['Trains roulants', 68]],
      issues: [[90000, 200000, 'Électronique et capteurs d’aide à la conduite.', 300, 1500, .35], [100000, 220000, 'Suspension et trains roulants.', 400, 1400, .4], [80000, 200000, 'Entretien au-dessus de la moyenne.', 300, 900, .5]],
      note: 'Bon niveau global, pièces et main-d’œuvre chères.' },
    { id: 'ford-eco', name: 'Ford · essence EcoBoost', brands: ['ford'], fuel: 'essence', score: 68,
      organs: [['Moteur', 66], ['Boîte', 74], ['Électronique', 68], ['Carrosserie', 76], ['Trains roulants', 76]],
      issues: [[80000, 160000, 'Courroie de distribution à bain d’huile (1.0 EcoBoost).', 600, 1200, .4], [60000, 160000, 'Fuites et durites du circuit de refroidissement.', 200, 700, .3]],
      note: 'Châssis apprécié ; vérifier l’état de la distribution.' },
    { id: 'korea', name: 'Hyundai et Kia', brands: ['hyundai', 'kia'], score: 82,
      organs: [['Moteur', 82], ['Boîte', 82], ['Électronique', 78], ['Carrosserie', 82], ['Trains roulants', 80]],
      issues: [[100000, 220000, 'Embrayage et consommables.', 600, 1200, .3], [80000, 200000, 'Freins et suspension.', 250, 600, .4]],
      note: 'Bonne fiabilité globale, souvent encore sous garantie constructeur.' },
    { id: 'mazda', name: 'Mazda', brands: ['mazda'], score: 88,
      organs: [['Moteur', 90], ['Boîte', 88], ['Électronique', 82], ['Carrosserie', 78], ['Trains roulants', 86]],
      issues: [[60000, 200000, 'Corrosion de la carrosserie sur les modèles anciens.', 200, 900, .25], [100000, 250000, 'Consommables et freins.', 250, 500, .5]],
      note: 'Moteurs atmosphériques simples et fiables.' },
    { id: 'honda', name: 'Honda', brands: ['honda'], score: 86,
      organs: [['Moteur', 88], ['Boîte', 86], ['Électronique', 80], ['Carrosserie', 82], ['Trains roulants', 84]],
      issues: [[100000, 250000, 'Embrayage et consommables.', 600, 1100, .3]], note: 'Mécanique durable.' },
    { id: 'tesla', name: 'Tesla', brands: ['tesla'], score: 76,
      organs: [['Batterie et moteur', 88], ['Boîte', 92], ['Électronique', 66], ['Carrosserie et finition', 58], ['Trains roulants', 64]],
      issues: [[60000, 140000, 'Bras de suspension et rotules.', 300, 800, .4], [0, 250000, 'Écarts de finition et bruits parasites.', 100, 500, .5], [150000, 300000, 'Garantie batterie : vérifier le kilométrage restant.', 0, 0, .2]],
      note: 'Mécanique simple ; contrôle la finition et l’état de santé de la batterie.' },
    { id: 'fiat', name: 'Fiat', brands: ['fiat'], score: 62,
      organs: [['Moteur', 62], ['Boîte', 64], ['Électronique', 60], ['Carrosserie', 66], ['Trains roulants', 66]],
      issues: [[60000, 140000, 'Embrayage et boîte robotisée (selon version).', 700, 1500, .35], [50000, 160000, 'Petits défauts électriques.', 100, 400, .5]], note: 'Citadine économique, entretien à justifier.' },
    { id: 'nissan', name: 'Nissan', brands: ['nissan'], score: 72,
      organs: [['Moteur', 72], ['Boîte', 72], ['Électronique', 68], ['Carrosserie', 74], ['Trains roulants', 74]],
      issues: [[80000, 180000, 'Embrayage et volant moteur.', 700, 1400, .35], [60000, 160000, 'Turbo et dépollution (selon moteur).', 600, 1500, .25]], note: 'Niveau correct, à confirmer par l’historique.' },
    { id: 'suzuki', name: 'Suzuki', brands: ['suzuki'], score: 88,
      organs: [['Moteur', 88], ['Boîte', 86], ['Électronique', 82], ['Carrosserie', 80], ['Trains roulants', 84]],
      issues: [[100000, 250000, 'Consommables et freins.', 250, 500, .5]], note: 'Mécanique simple et légère.' },
    { id: 'mini', name: 'Mini', brands: ['mini'], score: 60,
      organs: [['Moteur', 60], ['Boîte', 70], ['Électronique', 58], ['Carrosserie', 70], ['Trains roulants', 62]],
      issues: [[70000, 140000, 'Chaîne de distribution et fuites d’huile selon moteur.', 900, 2200, .35], [60000, 160000, 'Électronique et capteurs.', 200, 900, .4]], note: 'Agréable à conduire, entretien exigeant.' },
  ];
  AS.RELI_GENERIC = {
    essence: { id: 'gen-ess', name: 'Essence · profil moyen du marché', score: 72, organs: [['Moteur', 74], ['Boîte', 74], ['Électronique', 68], ['Carrosserie', 74], ['Trains roulants', 72]],
      issues: [[60000, 140000, 'Distribution (courroie ou chaîne) selon moteur.', 500, 1300, .4], [80000, 180000, 'Embrayage et consommables.', 500, 1200, .35], [60000, 200000, 'Freins, pneus, batterie.', 250, 600, .6]], note: 'Modèle non répertorié : estimation générique par énergie.' },
    diesel: { id: 'gen-die', name: 'Diesel · profil moyen du marché', score: 66, organs: [['Moteur', 70], ['Boîte', 72], ['Électronique', 66], ['Carrosserie', 74], ['Trains roulants', 70]],
      issues: [[80000, 170000, 'Filtre à particules et vanne EGR.', 500, 1500, .45], [100000, 200000, 'Embrayage et volant moteur.', 800, 1500, .4], [100000, 220000, 'Injecteurs et turbo.', 600, 1800, .3]], note: 'Modèle non répertorié : estimation générique par énergie.' },
    hybride: { id: 'gen-hyb', name: 'Hybride · profil moyen du marché', score: 80, organs: [['Moteur', 82], ['Boîte', 84], ['Électronique', 76], ['Carrosserie', 78], ['Trains roulants', 78]],
      issues: [[150000, 300000, 'Batterie hybride : contrôle de capacité conseillé.', 80, 2000, .25], [100000, 200000, 'Pompe à eau et freins.', 300, 600, .4]], note: 'Modèle non répertorié : estimation générique par énergie.' },
    electrique: { id: 'gen-ev', name: 'Électrique · profil moyen du marché', score: 76, organs: [['Batterie et moteur', 84], ['Boîte', 90], ['Électronique', 68], ['Carrosserie', 74], ['Trains roulants', 70]],
      issues: [[0, 250000, 'État de santé de la batterie à faire certifier.', 0, 0, .3], [60000, 200000, 'Chargeur embarqué et pompe à chaleur.', 500, 1800, .2]], note: 'Modèle non répertorié : estimation générique par énergie.' },
  };

  /* modèles très demandés : meilleure liquidité à la revente */
  AS.POPULAR = /\b(clio|208|2008|308|3008|c3|c3 aircross|c4|sandero|duster|captur|golf|polo|t-roc|tiguan|yaris|corolla|c-hr|fiesta|focus|puma|corsa|astra|mokka|fabia|octavia|ibiza|leon|tucson|kona|i20|i30|qashqai|juke|500|panda|twingo|serie 1|classe a|a3|q3|model 3|zoe)\b/;

  /* ---------- exemples de démonstration (landing) : véhicules fictifs, analysés par le vrai moteur ---------- */
  AS.DEMOS = [
    { key: 'demo-308', chip: 'Peugeot 308 BlueHDi', v: { brand: 'Peugeot', model: '308', version: '1.5 BlueHDi 130', year: 2019, km: 82400, fuel: 'Diesel', gearbox: 'Manuelle', price: 12900, city: 'Nantes', zip: '44000', seller: 'private', title: 'Peugeot 308 1.5 BlueHDi 130 - carnet complet, 2 propriétaires', desc: 'Entretien à jour avec factures, carnet complet, contrôle technique de moins de 6 mois. 2 propriétaires.' }, cote: 14300, conf: .9, plate: 'GH-482-KT' },
    { key: 'demo-bmw', chip: 'BMW Série 1 116d', v: { brand: 'BMW', model: 'Série 1', version: '116d', year: 2018, km: 118000, fuel: 'Diesel', gearbox: 'Manuelle', price: 15900, city: 'Strasbourg', zip: '67000', seller: 'pro', title: 'BMW Série 1 116d Business', desc: 'Véhicule en bon état, quelques factures disponibles.' }, cote: 16600, conf: .75, plate: 'FP-217-BX' },
    { key: 'demo-tiguan', chip: 'Tiguan 2.0 TDI DSG', v: { brand: 'Volkswagen', model: 'Tiguan', version: '2.0 TDI 150 DSG', year: 2017, km: 149000, fuel: 'Diesel', gearbox: 'Automatique', price: 15300, city: 'Paris', zip: '75000', seller: 'private', title: 'Volkswagen Tiguan 2.0 TDI 150 DSG - prix ferme', desc: 'Très bon état, 149 000 km d’origine. Prix ferme, pas de négociation. Contrôle technique de 2021. Véhicule importé, première main.' }, cote: 17800, conf: .7, plate: 'TS-905-LA' },
  ];

  /* exemple d'annonce commentée (landing, section signaux d'alerte) */
  AS.SIGNAL_DEMO = {
    plate: 'TS-905-LA', title: 'Volkswagen Tiguan 2.0 TDI 150 DSG', meta: '2017 · 149 000 km · Paris · Particulier', price: 15300,
    parts: [['Très bon état, ', 0], ['entretien à jour', 1], [', ', 0], ['149 000 km d’origine', 2], ['. Boîte DSG. ', 0], ['Prix ferme', 3], [', pas de négociation. Contrôle technique ', 0], ['de 2021', 4], ['. Véhicule ', 0], ['importé', 5], [', première main.', 0]],
    notes: [
      ['warn', 'Aucune facture jointe', 'La dernière révision n’est pas datée. À demander avant tout déplacement.'],
      ['bad', 'Kilométrage incohérent', 'Le contrôle technique de 2024 indique 171 300 km, l’annonce affiche 149 000 km.'],
      ['warn', 'Prix 14 % sous la cote', 'Une annonce « prix ferme » aussi basse mérite une vérification supplémentaire.'],
      ['warn', 'Contrôle technique périmé', 'Un contrôle de moins de 6 mois est exigé à la vente d’un véhicule de plus de 4 ans.'],
      ['warn', 'Véhicule importé', 'Vérifie les documents d’import et le certificat de conformité.'],
    ],
  };
})(window.AS);
