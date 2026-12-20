// POST  -> démarre un run Apify et renvoie { runId }
// GET ?runId=... -> renvoie { status } puis { status:'SUCCEEDED', items } à la fin
const API = 'https://api.apify.com/v2';
const ACTOR = process.env.APIFY_ACTOR || 'blackfalcondata~leboncoin-car-scraper';
// Auth : le jeton Supabase envoyé par le navigateur est vérifié auprès de Supabase (clé publique uniquement)
const SB_URL = process.env.SUPABASE_URL || 'https://akapxeqoktgbpkmvoabd.supabase.co';
const SB_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_C8LzRY7t0fzW22fX1b7yiQ_FgMd9dUa';
async function getUser(event) {
  const jwt = ((event.headers || {}).authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!jwt) return null;
  try {
    const r = await fetch(`${SB_URL}/auth/v1/user`, { headers: { apikey: SB_KEY, Authorization: `Bearer ${jwt}` } });
    if (!r.ok) console.error('Supabase auth/v1/user refusé', r.status, (await r.text()).slice(0, 200));
    return r.ok ? await r.json() : null;
  } catch (e) { console.error('Supabase auth/v1/user injoignable', e.message); return null; }
}
// Accès bêta : scans restants (table `profiles`, RPC `consume_scan`), toujours avec le jeton de l'utilisateur
const NO_CREDITS = 'Plus de scan disponible : choisis une formule pour débloquer le scanner.';
const sbH = (jwt) => ({ apikey: SB_KEY, Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' });
async function getAccess(jwt, uid) {
  try {
    const r = await fetch(`${SB_URL}/rest/v1/profiles?select=is_pro,scans_remaining&id=eq.${encodeURIComponent(uid)}`, { headers: sbH(jwt) });
    return r.ok ? ((await r.json())[0] || null) : null;
  } catch { return null; }
}
async function consumeScan(jwt) { // débit atomique côté base : renvoie le solde (-1 = illimité) ou null s'il n'y a plus de crédit
  try {
    const r = await fetch(`${SB_URL}/rest/v1/rpc/consume_scan`, { method: 'POST', headers: sbH(jwt), body: '{}' });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
// Essai sans compte : un compte invité (auth anonyme) est limité par réseau, via la fonction SQL velto_anon_gate (voir supabase/guest-scans.sql).
// On n'envoie qu'une empreinte de l'adresse IP, jamais l'adresse elle-même.
const crypto = require('crypto');
const ipHash = (event) => {
  const h = event.headers || {};
  const ip = h['x-nf-client-connection-ip'] || String(h['x-forwarded-for'] || '').split(',')[0].trim();
  return ip ? crypto.createHash('sha256').update(ip + (process.env.IP_SALT || 'velto')).digest('hex') : null;
};
async function guestGate(jwt, event) { // false = ce réseau a atteint sa limite d'essais sans compte
  try {
    const r = await fetch(`${SB_URL}/rest/v1/rpc/velto_anon_gate`, { method: 'POST', headers: sbH(jwt), body: JSON.stringify({ p_ip: ipHash(event) }) });
    return r.ok ? (await r.json()) !== false : true; // fonction absente ou erreur : on laisse passer, le solde du compte reste le garde-fou
  } catch { return true; }
}
const ANON_LIMIT = 'Trop d’essais sans compte depuis ce réseau : crée ton compte gratuit pour utiliser tes analyses offertes.';

const res = (code, body) => ({ statusCode: code, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

exports.handler = async (event) => {
  const token = process.env.APIFY_TOKEN;
  if (!token) return res(500, { error: 'APIFY_TOKEN non configuré dans Netlify' });
  const user = await getUser(event);
  if (!user) return res(401, { error: 'Connexion requise : connectez-vous pour lancer un scan.' });
  const H = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  try {
    if (event.httpMethod === 'POST') {
      const f = JSON.parse(event.body || '{}');
      const jwt = ((event.headers || {}).authorization || '').replace(/^Bearer\s+/i, '').trim();
      const access = await getAccess(jwt, user.id);
      if (!access) return res(403, { error: 'Profil introuvable : déconnecte-toi puis reconnecte-toi, ou contacte le support.' });
      if (!access.is_pro && !(access.scans_remaining > 0)) return res(402, { error: NO_CREDITS, code: 'no_credits' });
      if (user.is_anonymous && !(await guestGate(jwt, event))) return res(429, { error: ANON_LIMIT, code: 'anon_limit' });
      const max = Math.min(Math.max(+f.priceMax || +f.budget || 25000, 1500), 35000);
      const min = Math.min(Math.max(+f.priceMin || 0, 0), max - 500);
      // on scrape plus large que la fourchette (-30 % / +50 %) pour avoir des annonces de référence (cote) ;
      // le filtre strict min/max est appliqué à l'affichage côté navigateur
      const input = { maxResults: 80, priceMax: Math.round(max * 1.5), includeDetails: false };
      if (min > 0) input.priceMin = Math.round(min * 0.7);
      const city = (f.city || '').trim();
      if (city && !/^toute la france$/i.test(city) && /^[\p{L}\s'-]{2,40}$/u.test(city)) input.cityName = city;
      const zip = String(f.zip || '').trim(); // code postal + rayon (km) : transmis au scraper uniquement s'ils sont renseignés
      if (/^\d{5}$/.test(zip)) { delete input.cityName; input.zipcode = zip; input.radius = [30, 100, 200].includes(+f.radius) ? +f.radius : 30; }
      if (/^[A-Za-z-]{2,20}$/.test(f.make || '')) input.make = f.make;
      if (+f.km > 0) input.mileageMax = +f.km;
      const ymin = Math.trunc(+f.yearMin), ymax = Math.trunc(+f.yearMax); // années min / max (recherche par critères)
      if (ymin >= 1990 && ymin <= 2100) input.yearMin = ymin;
      if (ymax >= 1990 && ymax <= 2100) input.yearMax = ymax;
      const r = await fetch(`${API}/acts/${ACTOR}/runs`, { method: 'POST', headers: H, body: JSON.stringify(input) });
      const d = await r.json();
      if (!r.ok) { // 401 / 402 renvoyés tels quels déconnecteraient l'utilisateur ou afficheraient le paywall à tort
        console.error('Apify démarrage refusé', r.status, JSON.stringify(d).slice(0, 300));
        return res(r.status === 429 ? 429 : 502, { error: 'Le lecteur d’annonces est indisponible pour le moment (code Apify ' + r.status + '). Réessaie dans un instant.' });
      }
      const left = await consumeScan(jwt); // le scan n'est débité qu'une fois le run réellement lancé
      if (left === null) { // crédit épuisé entre-temps (requêtes simultanées) : on annule le run
        await fetch(`${API}/actor-runs/${d.data.id}/abort`, { method: 'POST', headers: H }).catch(() => {});
        return res(402, { error: NO_CREDITS, code: 'no_credits' });
      }
      return res(200, { runId: d.data.id, scansRemaining: left });
    }
    const id = (event.queryStringParameters || {}).runId;
    if (!/^\w{10,30}$/.test(id || '')) return res(400, { error: 'runId invalide' });
    const rr = await fetch(`${API}/actor-runs/${id}`, { headers: H });
    if (!rr.ok) { console.error('Apify suivi refusé', rr.status); return res(502, { error: 'Le lecteur d’annonces est indisponible pour le moment (code Apify ' + rr.status + ').' }); }
    const run = (await rr.json()).data;
    if (run.status !== 'SUCCEEDED') return res(200, { status: run.status });
    const dr = await fetch(`${API}/datasets/${run.defaultDatasetId}/items?clean=true&limit=200`, { headers: H });
    if (!dr.ok) { console.error('Apify résultats refusés', dr.status); return res(502, { error: 'Impossible de lire les résultats (code Apify ' + dr.status + ').' }); }
    const raw = await dr.json();
    const items = raw.map((x) => ({
      url: x.url, title: x.title, price: x.price, city: x.city, zipcode: x.zipcode, sellerType: x.sellerType,
      vehicle: x.vehicle,
      specs: x.specs,
      attributes: { car_price_min: x.attributes?.car_price_min, car_price_max: x.attributes?.car_price_max, regdate: x.attributes?.regdate, mileage: x.attributes?.mileage, fuel: x.attributes?.fuel, gearbox: x.attributes?.gearbox, brand: x.attributes?.brand || x.attributes?.u_car_brand, model: x.attributes?.model || x.attributes?.u_car_model },
      img: x.imageUrls?.[0] || x.thumbUrls?.[0],
      date: x.firstPublicationDate || x.publishedAt || x.publishedDate || x.listedAt || x.date || x.createdAt || null,
    }));
    return res(200, { status: 'SUCCEEDED', items });
  } catch (e) {
    return res(500, { error: e.message });
  }
};
