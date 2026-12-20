/* VELTO · moteur : utilitaires, normalisation d'annonce, cote, fiabilité, coût au km, score sur 100, marge.
   Tout est calculé côté navigateur à partir des données renvoyées par les fonctions Netlify. */
window.AS = window.AS || {};
(function (AS) {
  'use strict';
  var cfg = AS.cfg;

  /* ================= utilitaires ================= */
  var u = AS.u = {};
  u.$ = function (s, r) { return (r || document).querySelector(s); };
  u.$$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var nf0 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
  u.N = function (n) { return nf0.format(Math.round(n || 0)).replace('-', '−'); };
  u.E = function (n) { return u.N(n) + ' €'; };
  u.E2 = function (n) { return (Math.round(n * 100) / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €'; };
  u.signed = function (n) { return (n >= 0 ? '+' : '−') + u.E(Math.abs(n)); };
  u.pct = function (n, d) { d = d == null ? 1 : d; return (n < 0 ? '−' : '') + Math.abs(n).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }) + ' %'; };
  u.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  u.url = function (s) { return /^https:\/\//.test(s || '') ? u.esc(s) : '#'; };
  u.norm = function (s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); };
  u.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  u.round = function (v, step) { return Math.round(v / step) * step; };
  u.med = function (a) { a = a.slice().sort(function (x, y) { return x - y; }); var m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
  u.quant = function (a, q) { a = a.slice().sort(function (x, y) { return x - y; }); var i = (a.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return a[lo] + (a[hi] - a[lo]) * (i - lo); };
  u.sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  u.uid = function () { return 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };
  u.ls = function (k, v) {
    try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; }
  };
  u.tone = function (s) { return s >= 80 ? 'good' : s >= 50 ? 'warn' : 'bad'; };
  u.verdict = function (s) { return s >= 80 ? { tone: 'good', label: 'À saisir', short: 'Déplace-toi' } : s >= 50 ? { tone: 'warn', label: 'À négocier', short: 'Négocie le prix' } : { tone: 'bad', label: 'À éviter', short: 'Passe ton chemin' }; };
  u.icon = function (n, cls) { return '<svg class="ico' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; };
  u.debounce = function (fn, ms) { var t; return function () { var a = arguments, c = this; clearTimeout(t); t = setTimeout(function () { fn.apply(c, a); }, ms); }; };
  u.plate = function (t) { return '<span class="plate"><b>F</b><i>' + u.esc(t) + '</i></span>'; };
  u.thisYear = function () { return new Date().getFullYear(); };

  /* ================= lien d'annonce ================= */
  AS.parseAdUrl = function (raw) {
    var s = String(raw || '').trim();
    var m = /^https:\/\/(?:www\.|m\.)?leboncoin\.fr\/(?:ad\/)?voitures\/(\d{6,12})(?:\.htm)?\/?(?:[?#].*)?$/i.exec(s);
    return m ? { id: m[1], url: 'https://www.leboncoin.fr/ad/voitures/' + m[1] } : null;
  };

  /* ================= normalisation d'une annonce renvoyée par scan.js / ad.js ================= */
  function pick() { for (var i = 0; i < arguments.length; i++) { var k = arguments[i]; if (k !== undefined && k !== null && k !== '') return k; } }
  function numOf(k) { if (k === undefined || k === null) return; var m = parseFloat(String(k).replace(/[^\d.]/g, '')); return isFinite(m) && m > 0 ? m : undefined; }
  function cap(s) { s = String(s || ''); return s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : ''; }
  function fuelKey(f) {
    var n = u.norm(f);
    if (!n) return '';
    if (/electr/.test(n)) return 'electrique';
    if (/hybri/.test(n)) return 'hybride';
    if (/diesel|gazole/.test(n)) return 'diesel';
    if (/essence|sp ?9|e85|ethanol/.test(n)) return 'essence';
    if (/gpl|gnv|gaz/.test(n)) return 'gpl';
    return n;
  }
  AS.fuelKey = fuelKey;
  AS.fuelLabel = function (k) { return { essence: 'Essence', diesel: 'Diesel', hybride: 'Hybride', electrique: 'Électrique', gpl: 'GPL' }[k] || (k ? cap(k) : '—'); };

  AS.normalizeItem = function (x) {
    x = x || {};
    var v = x.vehicle || {}, sp = x.specs || {}, a = x.attributes || {};
    var price = numOf(x.price);
    var brand = pick(v.brand, v.make, sp.brand, sp.make, a.brand, a.u_car_brand) || '';
    var model = pick(v.model, sp.model, a.model, a.u_car_model) || '';
    var fuel = fuelKey(pick(v.fuel, sp.fuel, a.fuel));
    var gb = u.norm(pick(v.gearbox, sp.gearbox, a.gearbox) || '');
    var st = String(x.sellerType || '').toLowerCase();
    var lo = numOf(a.car_price_min), hi = numOf(a.car_price_max);
    return {
      url: x.url || '', title: x.title || '', desc: x.description || x.desc || '',
      brand: /^[A-Z\- ]+$/.test(brand) ? brand.split(/[ -]/).map(cap).join(brand.indexOf('-') > 0 ? '-' : ' ') : brand,
      model: model, version: pick(v.version, sp.version) || '',
      year: numOf(pick(v.year, sp.year, a.regdate, a.year)), km: numOf(pick(v.mileageKm, v.mileage, sp.mileageKm, sp.mileage, a.mileage)),
      fuel: fuel, gearbox: gb ? (/auto|robot|dsg|edc|cvt/.test(gb) ? 'Automatique' : 'Manuelle') : '',
      price: price, city: x.city || '', zip: String(x.zipcode || ''), seller: st === 'pro' ? 'pro' : 'private',
      img: x.img || '', date: x.date || null,
      estMin: lo, estMax: hi,
    };
  };
  AS.vehicleName = function (v) {
    var n = (v.brand + ' ' + v.model).trim();
    return n || v.title || 'Véhicule';
  };

  /* ================= cote estimée ================= */
  function sameModel(a, b) { return a.model && b.model && u.norm(a.brand + '|' + a.model) === u.norm(b.brand + '|' + b.model); }
  AS.estimate = function (v, comps) {
    if (v.estMin > 0 && v.estMax > 0) {
      var c = (v.estMin + v.estMax) / 2;
      return { cote: Math.round(c), conf: .9, source: 'platform', n: 0, low: v.estMin, high: v.estMax };
    }
    comps = (comps || []).filter(function (z) { return z.price > 0 && z.url !== v.url; });
    var tiers = [
      [function (z) { return sameModel(z, v) && z.fuel === v.fuel && (!v.year || !z.year || Math.abs(z.year - v.year) <= 2); }, 3, 0],
      [function (z) { return sameModel(z, v) && z.fuel === v.fuel; }, 3, .06],
      [function (z) { return sameModel(z, v); }, 3, .1],
      [function (z) { return sameModel(z, v); }, 2, .16],
    ];
    for (var t = 0; t < tiers.length; t++) {
      var set = comps.filter(tiers[t][0]);
      if (set.length >= tiers[t][1]) {
        var adj = set.map(function (z) {
          var p = z.price, d = 0;
          if (v.km && z.km) d += (z.km - v.km) * 0.05;
          if (v.year && z.year && v.year !== z.year) d += z.price * 0.055 * (v.year - z.year);
          d = u.clamp(d, -.25 * p, .25 * p);
          return p + d;
        });
        return { cote: Math.round(u.med(adj)), conf: Math.max(.3, Math.min(.88, .42 + set.length * .035 - tiers[t][2])), source: 'comps', n: set.length, low: Math.round(u.quant(adj, .25)), high: Math.round(u.quant(adj, .75)) };
      }
    }
    return null;
  };

  /* ================= fiabilité ================= */
  AS.matchReliability = function (v) {
    var b = u.norm(v.brand), txt = u.norm([v.model, v.version, v.title].join(' ')), best = null, bs = -1;
    AS.RELI.forEach(function (f) {
      if (f.brands.indexOf(b) < 0) return;
      var s = 1;
      if (f.fuel) { if (f.fuel === v.fuel) s += 3; else if (v.fuel) return; }
      if (f.re && f.re.test(txt)) s += 2;
      if (f.from && v.year && v.year < f.from) s -= 2;
      if (s > bs) { bs = s; best = f; }
    });
    if (best) return { fam: best, matched: true };
    return { fam: AS.RELI_GENERIC[v.fuel] || AS.RELI_GENERIC.essence, matched: false };
  };
  AS.reliability = function (v) {
    var m = AS.matchReliability(v), f = m.fam, km = v.km || 0, age = v.year ? u.thisYear() - v.year : 0;
    var score = f.score, organs = f.organs.map(function (o) { return [o[0], o[1]]; }), issues = f.issues.slice();
    if (f.dsg && v.gearbox === 'Automatique' && f.dsgIssue) {
      issues.push(f.dsgIssue); score -= 5;
      organs.forEach(function (o) { if (o[0] === 'Boîte') o[1] = u.clamp(o[1] - 14, 0, 100); });
    }
    if (km > 150000) score -= Math.min(10, (km - 150000) / 25000 * 2);
    if (age > 12) score -= 4;
    score = Math.round(u.clamp(score, 10, 98));
    var near = 0, horizon = 0;
    var list = issues.map(function (i) {
      var a = i[0], b = i[1], avg = (i[3] + i[4]) / 2, p = i[5];
      var state = km > b ? 'past' : km >= a ? 'now' : km >= a - 30000 ? 'soon' : 'later';
      if (state === 'now') { near += avg * p; horizon += avg * p; }
      else if (state === 'soon') { near += avg * p * .6; horizon += avg * p * .8; }
      else if (state === 'later' && a <= km + 60000) { horizon += avg * p * .6; }
      return { from: a, to: b, text: i[2], min: i[3], max: i[4], p: p, state: state };
    }).sort(function (x, y) { return x.from - y.from; });
    return { id: f.id, name: f.name, matched: m.matched, score: score, organs: organs, issues: list, provision: Math.round(near / 50) * 50, horizon: Math.round(horizon / 50) * 50, note: f.note };
  };

  /* ================= coût réel au kilomètre ================= */
  var CONS = { essence: [6.4, 1.8, 'L/100 km', '€/L'], diesel: [5.2, 1.72, 'L/100 km', '€/L'], hybride: [4.6, 1.8, 'L/100 km', '€/L'], gpl: [8, .95, 'L/100 km', '€/L'], electrique: [16, .25, 'kWh/100 km', '€/kWh'] };
  AS.CONS = CONS;
  var PREMIUM = /^(bmw|audi|mercedes|mercedes-benz|tesla|mini|lexus|volvo|porsche)$/;
  AS.costPerKm = function (v, rel, o) {
    o = o || {};
    var kmYear = o.kmYear || 15000, years = o.years || 4, total = kmYear * years;
    var c = CONS[v.fuel] || CONS.essence;
    var energy = total * c[0] / 100 * c[1];
    var age = v.year ? u.thisYear() - v.year : 5, km = v.km || 0;
    var perKmMaint = .034 + (age > 8 ? .008 : 0) + (km > 100000 ? .008 : 0) + (PREMIUM.test(u.norm(v.brand)) ? .014 : 0) - (v.fuel === 'electrique' ? .012 : 0);
    var maint = total * perKmMaint;
    var insurance = 650 * years;
    var rate = age > 5 ? .10 : .13, value = v.price || 0;
    var depr = value - value * Math.pow(1 - rate, years);
    var prov = rel ? rel.horizon : 0;
    var sum = energy + maint + insurance + depr + prov;
    return {
      cpk: Math.round(sum / total * 100) / 100, total: Math.round(sum), kmTotal: total, kmYear: kmYear, years: years,
      parts: [['Énergie', Math.round(energy)], ['Entretien', Math.round(maint)], ['Assurance', Math.round(insurance)], ['Décote', Math.round(depr)], ['Réparations à provisionner', Math.round(prov)]],
    };
  };

  /* ================= liquidité, historique ================= */
  AS.liquidity = function (v, gapPct) {
    var s = 55, txt = u.norm([v.brand, v.model].join(' ')), age = v.year ? u.thisYear() - v.year : 6;
    if (AS.POPULAR.test(txt)) s += 18;
    if (v.price) s += v.price < 10000 ? 6 : v.price < 18000 ? 4 : v.price > 30000 ? -10 : 0;
    if (v.km) s += v.km > 150000 ? -12 : v.km < 80000 ? 4 : 0;
    if (age > 12) s -= 10;
    if (v.fuel === 'diesel' && v.year && v.year < 2015) s -= 8;
    if (v.fuel === 'hybride') s += 6;
    if (v.fuel === 'electrique') s -= 4;
    if (gapPct > 0) s += Math.min(10, gapPct * 40);
    return Math.round(u.clamp(s, 10, 98));
  };
  AS.history = function (v) {
    var d = u.norm(v.desc + ' ' + v.title), s = 50, hits = 0;
    var hit = function (re, pts) { if (re.test(d)) { s += pts; hits++; } };
    hit(/carnet/, 12);
    if (/factur/.test(d) && !/(sans|pas de|aucune) factur/.test(d)) { s += 12; hits++; }
    hit(/entretien (a jour|complet|suivi|effectue|regulier)|a jour/, 8);
    var ctY = /controle technique[^0-9]{0,25}(20\d\d)/.exec(d);
    if (/controle technique/.test(d) && !/(sans|pas de) controle/.test(d) && !(ctY && u.thisYear() - +ctY[1] >= 2)) { s += 6; hits++; }
    hit(/premiere main|1ere main|un seul proprietaire|1 proprietaire|1er proprietaire/, 8);
    hit(/garantie/, 6);
    if (/(sans|pas de|aucune) (facture|carnet)/.test(d)) s -= 14;
    if (/en l.etat/.test(d)) s -= 10;
    if (v.seller === 'pro') s += 8;
    if (!hits && v.seller !== 'pro') s -= 6;
    if (d.length > 300) s += 4;
    return { score: Math.round(u.clamp(s, 12, 98)), proven: hits > 0 };
  };

  /* ================= signaux d'alerte ================= */
  var BAD_RE = /accident|epave|non roulant|\bhs\b|pour pieces|a reparer|en panne|sinistre|hors service|a rehabiliter|barree|moteur (hs|casse|grippe)/;
  AS.flags = function (v, val, hist) {
    var f = [], m = 0, txt = u.norm(v.title + ' ' + v.desc), age = v.year ? u.thisYear() - v.year : null;
    var add = function (lvl, t, mal) { f.push({ lvl: lvl, t: t }); m += mal || 0; };
    if (BAD_RE.test(txt)) add('bad', 'L’annonce mentionne un état dégradé (accident, panne ou « pour pièces »).', 20);
    if (!v.year || !v.km) add('warn', 'Annonce incomplète : ' + (!v.year ? 'année' : 'kilométrage') + ' non renseigné.', 5);
    if (age != null && v.km && age >= 2) {
      var per = v.km / age;
      if (per < 4000) add('warn', 'Kilométrage très bas pour l’âge (' + u.N(per) + ' km par an) : demande le contrôle technique pour confirmer.', 6);
      else if (per > 30000) add('warn', 'Kilométrage très élevé pour l’âge (' + u.N(per) + ' km par an).', 4);
    }
    if (val && v.price) {
      var gap = (val.cote - v.price) / val.cote;
      if (gap > .35) add('bad', 'Prix ' + u.N(gap * 100) + ' % sous la cote : trop bas pour être vrai, risque d’arnaque ou de défaut caché.', 14);
      else if (gap > .25) add('warn', 'Prix ' + u.N(gap * 100) + ' % sous la cote : vérifie l’historique et l’état avant de t’engager.', 8);
      else if (gap < -.08) add('warn', 'Prix ' + u.N(-gap * 100) + ' % au-dessus de la cote : marge de négociation importante.', 0);
      if (val.source === 'comps' && val.conf < .55) add('warn', 'Cote peu fiable (' + val.n + ' annonce' + (val.n > 1 ? 's' : '') + ' comparable' + (val.n > 1 ? 's' : '') + ') : élargis ta recherche pour confirmer.', 0);
    } else add('warn', 'Cote non estimable : pas assez d’annonces comparables.', 0);
    if (/import/.test(txt)) add('warn', 'Véhicule importé : vérifie les documents d’import et le certificat de conformité.', 4);
    var ct = /controle technique[^0-9]{0,25}(20\d\d)/.exec(txt);
    if (ct && u.thisYear() - +ct[1] >= 2) add('warn', 'Contrôle technique de ' + ct[1] + ' : il doit dater de moins de 6 mois à la vente (véhicule de plus de 4 ans).', 4);
    if (/prix ferme/.test(txt)) add('warn', 'Annonce « prix ferme » : peu de marge de négociation affichée.', 2);
    if (!hist.proven && v.seller !== 'pro') add('warn', 'Historique non vérifiable dans l’annonce : demande carnet et factures.', 0);
    else if (hist.score >= 75) add('ok', 'Historique solide mentionné dans l’annonce (carnet, factures ou contrôle technique).', 0);
    if (v.seller === 'pro') add('ok', 'Vendeur professionnel : garantie légale de conformité applicable.', 0);
    if (!f.some(function (x) { return x.lvl !== 'ok'; })) add('ok', 'Aucun signal d’alerte détecté dans l’annonce.', 0);
    (v.extraFlags || []).forEach(function (x) { add(x.lvl, x.t, x.malus); });
    return { list: f, malus: Math.min(AS.MALUS_MAX, m) };
  };

  /* ================= marge achat-revente ================= */
  AS.margin = function (v, cote, liq, o) {
    o = o || {};
    var age = v.year ? u.thisYear() - v.year : 5, km = v.km || 0;
    var sale = o.sale != null ? o.sale : u.round((cote || v.price) * .97, 10);
    var remise = o.remise != null ? o.remise : u.clamp(u.round(150 + km * .0035 + Math.max(0, age - 4) * 40, 50), 150, 900);
    var frais = o.frais != null ? o.frais : cfg.FRAIS, gar = o.garantie != null ? o.garantie : cfg.GARANTIE;
    var days = o.days != null ? o.days : Math.round(14 + (100 - (liq || 60)) * .35);
    var immo = days * (o.perDay != null ? o.perDay : cfg.IMMO_PER_DAY), target = o.target != null ? o.target : 600;
    var cost = v.price + remise + frais + gar + immo, margin = sale - cost;
    var breakEven = sale - remise - frais - gar - immo;
    return { sale: sale, remise: remise, frais: frais, garantie: gar, immo: immo, days: days, target: target, cost: Math.round(cost), margin: Math.round(margin),
      pct: v.price ? margin / v.price * 100 : 0, breakEven: Math.round(breakEven), maxBuy: Math.round(breakEven - target) };
  };

  /* ================= analyse complète d'un véhicule ================= */
  function questions(d) {
    var q = [];
    var fam = d.rel;
    var now = fam.issues.filter(function (i) { return i.state === 'now' || i.state === 'soon'; }).sort(function (a, b) { return b.p * (b.min + b.max) - a.p * (a.min + a.max); })[0];
    if (now) q.push('« ' + now.text.replace(/\.$/, '') + ' » : peux-tu envoyer la facture correspondante ?');
    q.push('Peux-tu m’envoyer le carnet d’entretien et les factures ?');
    q.push('Le contrôle technique date de combien de mois ?');
    if (d.flags.some(function (f) { return f.lvl === 'bad' && /kilom/i.test(f.t); })) q.unshift('Peux-tu envoyer le dernier contrôle technique pour confirmer le kilométrage ?');
    q.push(d.gapPct != null && d.gapPct > 0.03 ? 'Le prix est-il négociable avec un paiement rapide ?' : 'Quelle est ta marge de négociation si je viens cette semaine ?');
    return q.slice(0, 4);
  }
  AS.analyse = function (vRaw, comps, opts) {
    opts = opts || {};
    var v = Object.assign({}, vRaw);
    v.fuel = fuelKey(v.fuel);
    if (v.gearbox && !/^(Automatique|Manuelle)$/.test(v.gearbox)) v.gearbox = /auto|robot|dsg|edc|cvt/.test(u.norm(v.gearbox)) ? 'Automatique' : 'Manuelle';
    var val = opts.val || AS.estimate(v, comps);
    var gapEur = val && v.price ? v.price - val.cote : null, gapPct = val && v.price ? (val.cote - v.price) / val.cote : null;
    var priceScore = val && v.price ? u.clamp(50 + gapPct * 320, 0, 100) : 50;
    var hist = AS.history(v), rel = AS.reliability(v), liq = AS.liquidity(v, gapPct || 0), fl = AS.flags(v, val, hist);
    var subs = { price: Math.round(priceScore), history: hist.score, reliab: rel.score, liquid: liq };
    var raw = AS.WEIGHTS.reduce(function (s, w) { return s + subs[w.id] * w.w / 100; }, 0);
    var score = Math.round(u.clamp(raw - fl.malus, 0, 99));
    var cpk = AS.costPerKm(v, rel);
    var mg = AS.margin(v, val ? val.cote : v.price, liq);
    var d = {
      id: opts.id || u.uid(), url: v.url || '', createdAt: opts.createdAt || new Date().toISOString(), demo: !!opts.demo, plate: opts.plate || '',
      v: v, val: val, gapEur: gapEur, gapPct: gapPct, subs: subs, malus: fl.malus, score: score, flags: fl.list,
      cpk: cpk, prov: rel.provision, rel: rel, margin: mg, liq: liq,
    };
    d.asks = questions(d);
    var vd = u.verdict(score);
    d.text = score >= 80 ? 'Prix sous la cote et bon profil global. À visiter rapidement.' : score >= 50
      ? (gapPct != null && gapPct > .02 ? 'Base correcte, prix sous la cote. Prépare des arguments pour négocier.' : 'Base correcte, mais peu d’avance sur la cote. Négocie avant de te déplacer.')
      : 'Trop de risques pour le prix demandé. Passe ton chemin sauf preuve du contraire.';
    d.verdict = vd.label;
    return d;
  };
  /* un dossier est un « bon plan » s'il est sous la cote et si le gain net estimé est positif */
  AS.isGoodDeal = function (d) { return d.gapEur != null && d.gapEur < 0 && d.margin.margin > 0; };

  /* ================= démos ================= */
  AS.demoDossier = function (i) {
    var s = AS.DEMOS[i];
    var v = Object.assign({ url: '', img: '' }, s.v);
    if (i === 2) v.extraFlags = [
      { lvl: 'bad', t: 'Kilométrage incohérent : le contrôle technique de 2024 indique 171 300 km, l’annonce affiche 149 000 km.', malus: 16 },
      { lvl: 'warn', t: 'Aucune facture jointe : la dernière révision n’est pas datée.', malus: 4 }];
    var d = AS.analyse(v, [], { val: { cote: s.cote, conf: s.conf, source: 'demo', n: 0, low: s.cote * .94, high: s.cote * 1.05 }, id: s.key, demo: true, plate: s.plate });
    return d;
  };

  /* ================= filtres de scan (recherche de marché) ================= */
  AS.cleanFilters = function (f) {
    var n = function (v) { v = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isFinite(v) && v > 0 ? v : null; };
    var t = function (v) { return String(v == null ? '' : v).trim(); };
    var y = function (v) { v = parseInt(v, 10); return v >= 1950 && v <= 2100 ? v : null; };
    return { pmin: n(f.priceMin), pmax: n(f.priceMax) || n(f.budget), make: t(f.make) || null, model: t(f.model) || null, km: n(f.km), clean: f.clean === '1' || f.clean === 'on' || f.clean === true,
      ymin: y(f.yearMin), ymax: y(f.yearMax), fuel: t(f.fuel) || null, gear: t(f.gear) || null };
  };
  AS.passes = function (x, F) {
    if (F.pmin && x.price < F.pmin) return false;
    if (F.pmax && x.price > F.pmax) return false;
    if (F.model && !u.norm([x.model, x.version, x.title].join(' ')).includes(u.norm(F.model))) return false;
    if (F.km && x.km && x.km > F.km) return false;
    if (F.make && x.brand && !u.norm(x.brand).includes(u.norm(F.make))) return false;
    if (F.ymin && x.year && x.year < F.ymin) return false;
    if (F.ymax && x.year && x.year > F.ymax) return false;
    if (F.fuel && x.fuel && x.fuel !== F.fuel) return false;
    if (F.gear && x.gearbox && x.gearbox !== F.gear) return false;
    if (F.clean && BAD_RE.test(u.norm(x.title))) return false;
    return true;
  };
  /* items bruts d'un scan de marché → dossiers (la cote vient de l'estimation de la plateforme, sinon des autres annonces du scan) */
  AS.dossiersFromScan = function (items, f) {
    var F = AS.cleanFilters(f || {});
    var all = (items || []).map(AS.normalizeItem).filter(function (x) { return x.price > 0; });
    var keep = all.filter(function (x) { return AS.passes(x, F); });
    var out = [];
    keep.forEach(function (x) {
      var val = AS.estimate(x, all);
      if (!val) return;
      out.push(AS.analyse(x, all, { val: val }));
    });
    out.sort(function (a, b) { return b.score - a.score; });
    return { dossiers: out.slice(0, 100), received: (items || []).length, priced: all.length, filtered: keep.length };
  };
})(window.AS);
