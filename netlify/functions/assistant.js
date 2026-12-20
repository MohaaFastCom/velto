// POST { messages:[{role,content}], context:[string] } -> { reply }
// Variable Netlify requise : ANTHROPIC_API_KEY (jamais dans le navigateur). Facultative : ASSISTANT_MODEL.
const SB_URL = process.env.SUPABASE_URL || 'https://akapxeqoktgbpkmvoabd.supabase.co';
const SB_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_C8LzRY7t0fzW22fX1b7yiQ_FgMd9dUa';
const MODEL = process.env.ASSISTANT_MODEL || 'claude-haiku-5-5';
const res = (code, body) => ({ statusCode: code, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

async function getUser(event) { // même vérification que scan.js : le jeton Supabase est contrôlé auprès de Supabase
  const jwt = ((event.headers || {}).authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!jwt) return null;
  try {
    const r = await fetch(`${SB_URL}/auth/v1/user`, { headers: { apikey: SB_KEY, Authorization: `Bearer ${jwt}` } });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

// limite simple par compte (30 messages / 10 min). Elle vit dans la mémoire de la fonction : c'est un garde-fou, pas un quota exact.
const hits = new Map();
function limited(uid) {
  const now = Date.now(), a = (hits.get(uid) || []).filter((t) => now - t < 600000);
  a.push(now); hits.set(uid, a);
  return a.length > 30;
}

const SYSTEM = `Tu es l'assistant de VELTO, un site français qui aide à acheter une voiture d'occasion au bon prix et à la revendre avec marge.
Tu réponds en français, en tutoyant, de façon claire, concrète et honnête. Tu réponds à toutes les questions, pas seulement à celles sur l'auto.
Pour l'automobile tu es expert du marché français : cote, négociation (prix d'ouverture, cible, limite), fiabilité des motorisations, contrôle technique, carte grise, assurance, financement, arnaques, achat-revente.
Règles : tu n'as pas accès aux annonces en direct ni au web ; tes chiffres sont des estimations et tu le dis quand c'est important. Sur le juridique, la fiscalité ou le financement, donne les repères utiles et rappelle de vérifier auprès d'un professionnel. Reste bref : va à l'essentiel, listes courtes, pas de remplissage.
Les scores VELTO sont sur 100 (prix face à la cote, historique prouvé, fiabilité, liquidité à la revente) ; ne les invente jamais.`;

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return res(405, { error: 'Méthode non autorisée' });
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return res(500, { error: 'ANTHROPIC_API_KEY non configurée dans Netlify.' });
  const user = await getUser(event);
  if (!user) return res(401, { error: 'Connexion requise : connecte-toi pour utiliser l’assistant.' });
  if (user.is_anonymous) return res(403, { error: 'Crée ton compte gratuit pour utiliser l’assistant.', code: 'account_required' });
  if (limited(user.id)) return res(429, { error: 'Trop de messages en peu de temps. Réessaie dans quelques minutes.' });

  let body; try { body = JSON.parse(event.body || '{}'); } catch { return res(400, { error: 'Requête invalide.' }); }
  let msgs = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) })).slice(-12);
  while (msgs.length && msgs[0].role !== 'user') msgs.shift();
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return res(400, { error: 'Pose ta question.' });

  const ctx = (Array.isArray(body.context) ? body.context : []).filter((c) => typeof c === 'string').slice(0, 10).map((c) => '- ' + c.slice(0, 220));
  const system = SYSTEM + (ctx.length ? `\n\nDossiers enregistrés par l'utilisateur (données VELTO, à utiliser s'il les évoque) :\n${ctx.join('\n')}` : '');

  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: MODEL, max_tokens: 900, system, messages: msgs }),
    });
    const d = await r.json();
    if (!r.ok) { console.error('Assistant refusé', r.status, JSON.stringify(d).slice(0, 300)); return res(502, { error: 'L’assistant est indisponible pour le moment (code ' + r.status + '). Réessaie dans un instant.' }); }
    const reply = (d.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
    return res(200, { reply: reply || 'Je n’ai pas de réponse pour le moment, reformule ta question.' });
  } catch (e) {
    console.error('Assistant injoignable', e.message);
    return res(502, { error: 'L’assistant est injoignable. Réessaie dans un instant.' });
  }
};
