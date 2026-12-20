// Vérifie quelles annonces Leboncoin ont été retirées, pour nettoyer « Mes dossiers » et « Bons plans ». Ne débite AUCUN crédit.
//
// POST { urls: [...] }  -> lance UN run Apify pour 20 annonces au plus, renvoie { runId }
// GET  ?runId=...       -> { status } tant que le run tourne, puis
//                          { status:'SUCCEEDED', checked:[ids], missing:[ids], healthy:true|false }
//
// missing = annonces demandées que Leboncoin n'a pas renvoyées.
// healthy = au moins une annonce de la liste a bien été lue : le lecteur fonctionne, donc « missing » = vraiment retirée.
// Si healthy est faux (rien lu du tout), le navigateur ne supprime qu'après une 2e vérification : une panne du lecteur
// ne doit jamais effacer des dossiers.
const API = 'https://api.apify.com/v2';
const ACTOR = process.env.APIFY_ACTOR || 'blackfalcondata~leboncoin-car-scraper';
const SB_URL = process.env.SUPABASE_URL || 'https://akapxeqoktgbpkmvoabd.supabase.co';
const SB_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_C8LzRY7t0fzW22fX1b7yiQ_FgMd9dUa';
const AD_RE = /^https:\/\/(?:www\.|m\.)?leboncoin\.fr\/(?:ad\/)?voitures\/(\d{6,12})(?:\.htm)?\/?(?:[?#].*)?$/i;
const MAX_ADS = 20;

const res = (code, body) => ({ statusCode: code, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const bearer = (event) => ((event.headers || {}).authorization || (event.headers || {}).Authorization || '').replace(/^Bearer\s+/i, '').trim();
const idOf = (s) => { const m = /(\d{6,12})/.exec(String(s || '')); return m ? m[1] : null; };

async function getUser(jwt) {
  if (!jwt) return null;
  try {
    const r = await fetch(`${SB_URL}/auth/v1/user`, { headers: { apikey: SB_KEY, Authorization: `Bearer ${jwt}` } });
    if (!r.ok) console.error('Supabase auth/v1/user refusé', r.status);
    return r.ok ? await r.json() : null;
  } catch (e) { console.error('Supabase auth/v1/user injoignable', e.message); return null; }
}
const upstream = (what, status) => { // un refus d'Apify ne doit jamais ressembler à un 401 (déconnexion) ou un 402 (paywall)
  console.error('Apify', what, status);
  return res(502, { error: 'Vérification indisponible pour le moment (code Apify ' + status + ').' });
};

exports.handler = async (event) => {
  const token = process.env.APIFY_TOKEN;
  if (!token) return res(500, { error: 'APIFY_TOKEN non configuré dans Netlify' });
  const user = await getUser(bearer(event));
  if (!user) return res(401, { error: 'Connexion requise.' });
  const H = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  try {
    if (event.httpMethod === 'POST') {
      let body = {};
      try { body = JSON.parse(event.body || '{}'); } catch { return res(400, { error: 'Requête invalide' }); }
      const ids = [...new Set((Array.isArray(body.urls) ? body.urls : []).map((u) => (AD_RE.exec(String(u).trim()) || [])[1]).filter(Boolean))].slice(0, MAX_ADS);
      if (!ids.length) return res(400, { error: 'Aucune annonce Leboncoin à vérifier.' });
      const input = { startUrls: ids.map((id) => ({ url: `https://www.leboncoin.fr/ad/voitures/${id}` })), maxResults: ids.length, includeDetails: true };
      const r = await fetch(`${API}/acts/${ACTOR}/runs`, { method: 'POST', headers: H, body: JSON.stringify(input) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return upstream('démarrage', r.status);
      return res(200, { runId: d.data.id });
    }

    const id = (event.queryStringParameters || {}).runId;
    if (!/^\w{10,30}$/.test(id || '')) return res(400, { error: 'runId invalide' });
    const rr = await fetch(`${API}/actor-runs/${id}`, { headers: H });
    if (!rr.ok) return upstream('suivi', rr.status);
    const run = (await rr.json()).data;
    if (!run) return res(404, { error: 'Vérification introuvable' });
    if (run.status !== 'SUCCEEDED') return res(200, { status: run.status });
    // les annonces demandées sont relues depuis l'entrée du run : le navigateur n'a pas à les renvoyer
    const ir = await fetch(`${API}/key-value-stores/${run.defaultKeyValueStoreId}/records/INPUT`, { headers: H });
    if (!ir.ok) return upstream('entrée', ir.status);
    const input = await ir.json();
    const asked = (input.startUrls || []).map((s) => (AD_RE.exec(String(s.url || '')) || [])[1]);
    if (!asked.length || asked.some((x) => !x)) return res(400, { error: 'Ce run n’est pas une vérification d’annonces.' });
    const dr = await fetch(`${API}/datasets/${run.defaultDatasetId}/items?clean=true&limit=100`, { headers: H });
    if (!dr.ok) return upstream('résultats', dr.status);
    const items = await dr.json();
    const found = new Set();
    (Array.isArray(items) ? items : []).forEach((x) => { [x.url, x.id, x.listId, x.adId].forEach((v) => { const i = idOf(v); if (i) found.add(i); }); });
    const missing = asked.filter((x) => !found.has(x));
    return res(200, { status: 'SUCCEEDED', checked: asked, missing, healthy: asked.some((x) => found.has(x)) });
  } catch (e) {
    console.error('check-ads', e.message);
    return res(500, { error: e.message });
  }
};
