// Analyse d'une annonce Leboncoin à partir de son lien (complète scan.js, qui reste inchangé).
//
// POST { adUrl }            -> vérifie la session et le crédit, lance un run Apify sur l'annonce, renvoie { runId, scansRemaining }
// GET  ?runId=...           -> { status } tant que le run tourne
//                              puis { status:'SUCCEEDED', item, estimate:true }          si Leboncoin fournit sa propre estimation
//                              ou   { status:'COMPS', item, compsRunId }                  sinon : un 2e run (annonces comparables) est lancé, SANS débiter de crédit
// GET  ?runId=...&comps=1   -> { status } puis { status:'SUCCEEDED', items } pour le run de comparables
//
// Un crédit = une analyse : le run de comparables n'est lancé que par le serveur, une seule fois par run d'annonce
// (marqueur AUTOSCOPE_COMPS dans le key-value store du run), jamais sur demande du navigateur.
const API = 'https://api.apify.com/v2';
const ACTOR = process.env.APIFY_ACTOR || 'blackfalcondata~leboncoin-car-scraper';
const SB_URL = process.env.SUPABASE_URL || 'https://akapxeqoktgbpkmvoabd.supabase.co';
const SB_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_C8LzRY7t0fzW22fX1b7yiQ_FgMd9dUa';
const NO_CREDITS = 'Plus d’analyse disponible : choisis une formule pour continuer.';
const AD_RE = /^https:\/\/(?:www\.|m\.)?leboncoin\.fr\/(?:ad\/)?voitures\/(\d{6,12})(?:\.htm)?\/?(?:[?#].*)?$/i;

const res = (code, body) => ({ statusCode: code, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const sbH = (jwt) => ({ apikey: SB_KEY, Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' });
const bearer = (event) => ((event.headers || {}).authorization || (event.headers || {}).Authorization || '').replace(/^Bearer\s+/i, '').trim();

async function getUser(jwt) {
  if (!jwt) return null;
  try {
    const r = await fetch(`${SB_URL}/auth/v1/user`, { headers: { apikey: SB_KEY, Authorization: `Bearer ${jwt}` } });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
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

const mapItem = (x) => ({
  url: x.url, title: x.title, price: x.price, city: x.city, zipcode: x.zipcode, sellerType: x.sellerType,
  vehicle: x.vehicle,
  specs: x.specs,
  attributes: { car_price_min: x.attributes?.car_price_min, car_price_max: x.attributes?.car_price_max, regdate: x.attributes?.regdate, mileage: x.attributes?.mileage, fuel: x.attributes?.fuel, gearbox: x.attributes?.gearbox, brand: x.attributes?.brand || x.attributes?.u_car_brand, model: x.attributes?.model || x.attributes?.u_car_model },
  description: typeof x.description === 'string' ? x.description.slice(0, 4000) : undefined,
  img: x.imageUrls?.[0] || x.thumbUrls?.[0],
  date: x.firstPublicationDate || x.publishedAt || x.publishedDate || x.listedAt || x.date || x.createdAt || null,
});
const num = (v) => { const n = parseFloat(String(v ?? '').replace(/[^\d.]/g, '')); return isFinite(n) && n > 0 ? n : undefined; };
const pick = (...c) => c.find((k) => k !== undefined && k !== null && k !== '');

async function readRun(id, H) {
  const run = (await (await fetch(`${API}/actor-runs/${id}`, { headers: H })).json()).data;
  if (!run) throw new Error('Run introuvable');
  return run;
}
async function readItems(run, H, limit) {
  return (await (await fetch(`${API}/datasets/${run.defaultDatasetId}/items?clean=true&limit=${limit}`, { headers: H })).json());
}
async function startComps(adRun, item, H) {
  // un seul run de comparables par run d'annonce : le marqueur vit dans le key-value store du run d'annonce
  const kv = `${API}/key-value-stores/${adRun.defaultKeyValueStoreId}/records/AUTOSCOPE_COMPS`;
  const prev = await fetch(kv, { headers: H });
  if (prev.ok) { const j = await prev.json().catch(() => null); if (j && j.runId) return j.runId; }
  const v = item.vehicle || {}, sp = item.specs || {}, a = item.attributes || {};
  const brand = String(pick(v.brand, v.make, sp.brand, sp.make, a.brand) || '').toUpperCase();
  if (!/^[A-Z-]{2,20}$/.test(brand)) return null;
  const year = num(pick(v.year, sp.year, a.regdate)), km = num(pick(v.mileageKm, v.mileage, sp.mileageKm, sp.mileage, a.mileage)), price = num(item.price);
  const input = { make: brand, maxResults: 80, includeDetails: false };
  if (year) { input.yearMin = Math.round(year) - 2; input.yearMax = Math.round(year) + 2; }
  if (km) input.mileageMax = Math.round(km * 1.5);
  if (price) input.priceMax = Math.min(60000, Math.round(price * 1.6));
  const r = await fetch(`${API}/acts/${ACTOR}/runs`, { method: 'POST', headers: H, body: JSON.stringify(input) });
  const d = await r.json();
  if (!r.ok) return null;
  await fetch(kv, { method: 'PUT', headers: H, body: JSON.stringify({ runId: d.data.id }) }).catch(() => {});
  return d.data.id;
}

exports.handler = async (event) => {
  const token = process.env.APIFY_TOKEN;
  if (!token) return res(500, { error: 'APIFY_TOKEN non configuré dans Netlify' });
  const jwt = bearer(event);
  const user = await getUser(jwt);
  if (!user) return res(401, { error: 'Connexion requise : connectez-vous pour analyser une annonce.' });
  const H = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  try {
    if (event.httpMethod === 'POST') {
      let body = {};
      try { body = JSON.parse(event.body || '{}'); } catch { return res(400, { error: 'Requête invalide' }); }
      const m = AD_RE.exec(String(body.adUrl || '').trim());
      if (!m) return res(400, { error: 'Lien invalide : colle l’adresse d’une annonce voiture Leboncoin (leboncoin.fr/ad/voitures/…).', code: 'bad_url' });
      const access = await getAccess(jwt, user.id);
      if (!access) return res(403, { error: 'Profil introuvable : déconnecte-toi puis reconnecte-toi, ou contacte le support.' });
      if (!access.is_pro && !(access.scans_remaining > 0)) return res(402, { error: NO_CREDITS, code: 'no_credits' });
      if (user.is_anonymous && !(await guestGate(jwt, event))) return res(429, { error: ANON_LIMIT, code: 'anon_limit' });
      const input = { startUrls: [{ url: `https://www.leboncoin.fr/ad/voitures/${m[1]}` }], maxResults: 1, includeDetails: true };
      const r = await fetch(`${API}/acts/${ACTOR}/runs`, { method: 'POST', headers: H, body: JSON.stringify(input) });
      const d = await r.json();
      if (!r.ok) return res(r.status, { error: d.error?.message || 'Erreur Apify' });
      const left = await consumeScan(jwt); // débité une fois le run réellement lancé
      if (left === null) {
        await fetch(`${API}/actor-runs/${d.data.id}/abort`, { method: 'POST', headers: H }).catch(() => {});
        return res(402, { error: NO_CREDITS, code: 'no_credits' });
      }
      return res(200, { runId: d.data.id, scansRemaining: left });
    }

    const q = event.queryStringParameters || {};
    if (!/^\w{10,30}$/.test(q.runId || '')) return res(400, { error: 'runId invalide' });
    const run = await readRun(q.runId, H);
    if (run.status !== 'SUCCEEDED') return res(200, { status: run.status });

    if (q.comps === '1') {
      const raw = await readItems(run, H, 200);
      return res(200, { status: 'SUCCEEDED', items: raw.map(mapItem) });
    }
    const raw = await readItems(run, H, 1);
    if (!raw.length) return res(200, { status: 'NOT_FOUND', error: 'Annonce introuvable ou retirée.' });
    const item = mapItem(raw[0]);
    const a = item.attributes || {};
    if (num(a.car_price_min) && num(a.car_price_max)) return res(200, { status: 'SUCCEEDED', item, estimate: true });
    const compsRunId = await startComps(run, raw[0], H);
    if (!compsRunId) return res(200, { status: 'SUCCEEDED', item, estimate: false });
    return res(200, { status: 'COMPS', item, compsRunId });
  } catch (e) {
    return res(500, { error: e.message });
  }
};
