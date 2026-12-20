// Webhook Stripe -> met à jour `profiles` dans Supabase (plan, crédits, résiliation, Pack Particulier).
const crypto = require('crypto');
const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const WH_SECRET = process.env.STRIPE_WEBHOOK_SECRET;
const PACK_LINK = process.env.STRIPE_PACK_PAYMENT_LINK || ''; // facultatif : id du lien de paiement du pack (plink_...), en plus du montant

const PLANS = { acheteur: 30, pro: 150 };
// Pack Particulier : 10 crédits, paiement unique de 9,90 € (990 centimes), sans abonnement
const PACK = { credits: 10, amount: 990 };
// plan déduit du montant payé (centimes) : mensuel ou annuel
const planFromAmount = (c) => ([1990, 19900].includes(c) ? 'acheteur' : [6990, 69900].includes(c) ? 'pro' : null);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const out = (code, body) => ({ statusCode: code, body: typeof body === 'string' ? body : JSON.stringify(body) });
const H = () => ({ apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, 'Content-Type': 'application/json' });

function verify(raw, header) {
  if (!header || !WH_SECRET) return false;
  const p = Object.fromEntries(header.split(',').map((s) => s.split('=')));
  if (!p.t || !p.v1) return false;
  if (Math.abs(Date.now() / 1000 - +p.t) > 300) return false;
  const sig = crypto.createHmac('sha256', WH_SECRET).update(`${p.t}.${raw}`).digest('hex');
  try { return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(p.v1)); } catch { return false; }
}

async function patch(filter, data) {
  const r = await fetch(`${SB_URL}/rest/v1/profiles?${filter}`, {
    method: 'PATCH',
    headers: { ...H(), Prefer: 'return=representation' },
    body: JSON.stringify(data),
  });
  const rows = r.ok ? await r.json() : [];
  if (!r.ok) throw new Error('Supabase ' + r.status);
  return rows;
}
async function getByCustomer(cid) {
  const r = await fetch(`${SB_URL}/rest/v1/profiles?select=id,plan,scans_remaining&stripe_customer_id=eq.${encodeURIComponent(cid)}`, { headers: H() });
  return r.ok ? ((await r.json())[0] || null) : null;
}
// profil par id (client_reference_id), sinon par email : sert à ne jamais faire baisser un solde existant
async function findProfile(uid, email) {
  const q = async (f) => {
    const r = await fetch(`${SB_URL}/rest/v1/profiles?select=id,scans_remaining&${f}&limit=1`, { headers: H() });
    return r.ok ? ((await r.json())[0] || null) : null;
  };
  let p = uid && UUID.test(uid) ? await q(`id=eq.${encodeURIComponent(uid)}`) : null;
  if (!p && email) p = await q(`email=eq.${encodeURIComponent(email)}`);
  return p;
}
// Pack : ajoute +10 crédits via la fonction SQL velto_grant_credits (incrément atomique, une seule fois par session Stripe)
async function grantPack(sessionId, uid, email) {
  const r = await fetch(`${SB_URL}/rest/v1/rpc/velto_grant_credits`, {
    method: 'POST',
    headers: H(),
    body: JSON.stringify({ p_session: sessionId, p_user: uid && UUID.test(uid) ? uid : null, p_email: email || null, p_n: PACK.credits }),
  });
  if (!r.ok) throw new Error('Supabase RPC ' + r.status);
  return r.json(); // 'ok' | 'duplicate' | 'not_found'
}
// Journal des paiements pour le dashboard admin : jamais bloquant, une seule ligne par session Stripe (doublons ignorés)
async function logPayment(o, kind) {
  try {
    const uid = o.client_reference_id && UUID.test(o.client_reference_id) ? o.client_reference_id : null;
    await fetch(`${SB_URL}/rest/v1/analytics_events?on_conflict=event,ref`, {
      method: 'POST',
      headers: { ...H(), Prefer: 'resolution=ignore-duplicates,return=minimal' },
      body: JSON.stringify({ visitor_id: 'stripe:' + String(o.id).slice(-24), event: 'payment', source: 'stripe', user_id: uid, amount_cents: o.amount_total | 0, ref: o.id, meta: { kind } }),
    });
  } catch (e) { /* les stats ne doivent jamais faire échouer un paiement */ }
}
const isPack = (s) => s.mode === 'payment' && (s.amount_total === PACK.amount || (PACK_LINK && s.payment_link === PACK_LINK));

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return out(405, 'POST only');
  if (!SB_URL || !SB_KEY || !WH_SECRET) return out(500, 'Variables Netlify manquantes');
  const raw = event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body;
  if (!verify(raw, event.headers['stripe-signature'])) return out(400, 'Signature invalide');
  const ev = JSON.parse(raw);
  const o = ev.data.object;
  try {
    /* ---- Pack Particulier : paiement unique, sans changer de formule ---- */
    if ((ev.type === 'checkout.session.completed' || ev.type === 'checkout.session.async_payment_succeeded') && isPack(o)) {
      if (o.payment_status !== 'paid') return out(200, 'Paiement en attente'); // moyen de paiement différé : on attend async_payment_succeeded
      const email = (o.customer_details || {}).email || o.customer_email || null;
      const res = await grantPack(o.id, o.client_reference_id, email);
      if (res === 'not_found') return out(500, 'Profil introuvable'); // Stripe réessaiera
      await logPayment(o, 'pack');
      return out(200, res === 'duplicate' ? 'Pack déjà crédité' : 'Pack crédité');
    }

    if (ev.type === 'checkout.session.completed') {
      const plan = planFromAmount(o.amount_total);
      if (!plan) return out(200, 'Montant inconnu, ignoré');
      const email = (o.customer_details || {}).email || o.customer_email || null;
      // on repart du solde actuel : s'abonner ne fait jamais perdre des crédits déjà achetés
      const cur = ((await findProfile(o.client_reference_id, email)) || {}).scans_remaining | 0;
      const data = { plan, is_pro: false, scans_remaining: Math.max(cur, PLANS[plan]), stripe_customer_id: o.customer || null, billing: o.amount_total > 10000 ? 'year' : 'month' };
      let rows = [];
      if (o.client_reference_id && UUID.test(o.client_reference_id)) rows = await patch(`id=eq.${encodeURIComponent(o.client_reference_id)}`, data);
      if (!rows.length && email) rows = await patch(`email=eq.${encodeURIComponent(email)}`, data);
      if (!rows.length) return out(500, 'Profil introuvable'); // Stripe réessaiera
      await logPayment(o, plan);
    }
    if (ev.type === 'invoice.paid' && o.billing_reason === 'subscription_cycle') { // renouvellement mensuel
      const p = await getByCustomer(o.customer);
      // remonte au quota du mois, sans jamais descendre : les crédits du pack restent
      if (p && PLANS[p.plan]) await patch(`id=eq.${p.id}`, { scans_remaining: Math.max(p.scans_remaining | 0, PLANS[p.plan]) });
    }
    if (ev.type === 'customer.subscription.deleted') { // résiliation
      const p = await getByCustomer(o.customer);
      // on retire le quota de l'abonnement, on garde ce qui dépasse (crédits de pack non utilisés)
      if (p) await patch(`id=eq.${p.id}`, { plan: 'decouverte', is_pro: false, scans_remaining: Math.max(0, (p.scans_remaining | 0) - (PLANS[p.plan] || 0)) });
    }
    return out(200, 'ok');
  } catch (e) {
    return out(500, e.message);
  }
};
