/* Compteurs réels : total de dossiers analysés + analyses des 10 dernières minutes.
   Variables Netlify requises : SUPABASE_URL, SUPABASE_SERVICE_KEY (clé service_role, jamais côté navigateur). */
exports.handler = async function () {
  var U = process.env.SUPABASE_URL, K = process.env.SUPABASE_SERVICE_KEY;
  var H = { apikey: K, Authorization: 'Bearer ' + K, Prefer: 'count=exact', Range: '0-0' };
  async function count(q) { var r = await fetch(U + '/rest/v1/dossiers?select=id' + q, { headers: H }); return +(r.headers.get('content-range') || '').split('/')[1] || 0; }
  try {
    var since = new Date(Date.now() - 10 * 60000).toISOString();
    var res = await Promise.all([count(''), count('&created_at=gte.' + since)]);
    return { statusCode: 200, headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=60' }, body: JSON.stringify({ total: res[0], live: res[1] }) };
  } catch (e) { return { statusCode: 500, body: '{}' }; }
};
