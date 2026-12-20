/* Peak Chart — port en JavaScript simple du composant 21st.dev « Peak Chart » (Louis Studios).
   Même rendu canvas (champ lumineux, grille, ligne comète, point, bulle de survol) et mêmes réglages,
   sans React : AS.PeakChart(hôte, options) renvoie { update(options), destroy() }. */
window.AS = window.AS || {};
(function (AS) {
  'use strict';

  var CW = 540, CH = 696, CR = 56, HN = CH / CW, RN = CR / CW, BX = 0.32 * CW, BY = 0.16 * CW;

  var FIELD_FILL = '#1678ff';
  var FIELD_SHADES = [
    { shape: [0.4748, 0.8152, 0.7509, 0.8801, 0.7026], color: '#000000', opacity: 1.0 },
    { shape: [0.3741, 0.2723, 0.7371, 0.3009, 0.1168], color: '#020000', opacity: 1.0 },
    { shape: [0.7846, 0.0251, 0.3833, 0.1301, -0.5566], color: '#2e85ff', opacity: 0.4756 },
    { shape: [0.6206, -0.2018, 0.1282, 0.5909, 0.2754], color: '#3584ff', opacity: 0.3146 },
    { shape: [0.6000, 1.2391, 0.8270, 0.2111, -1.6357], color: '#000d1e', opacity: 1.0 },
    { shape: [0.0964, 0.5388, 1000.0, 0.1285, 0.5421], color: '#000005', opacity: 0.2298 }
  ];
  var FIELD_RIMS = [
    { shape: [0.1207, -0.0365, 0.0492], color: '#2667ff', opacity: 1.0 },
    { shape: [0.0667, -0.0166, 0.0176], color: '#467dff', opacity: 1.0 },
    { shape: [0.0370, -0.0134, 0.0154], color: '#c2ffff', opacity: 0.8091 }
  ];
  var HALO = { cx: 0.4996, cy: 0.6438, sx: 0.2498, sy: 0.2433, opacity: 0.845, color: '#0e50ff' };
  var BREATH_GAIN = 0.42, GRAIN = 1.7;

  var PLOT_X0 = 20.29, PLOT_X1 = 503.69, PLOT_TOP = 158.49, PLOT_BOTTOM = 385.28;
  var LINE_W = 7.1, LINE_COLOR = '#6496e2', LINE_FALLOFF = 108, LINE_POWER = 1.44, LINE_CENTER = 12;
  var DOT_R = 13, DOT_DX = 8, DOT_DY = 2.6;
  var GRID_DX = 40.64, GRID_DY = 40.07, GRID_Y0 = 468.7, GRID_COLOR = '#5a87e1', GRID_ALPHA = 0.23;

  var T_GRID = 0.9, T_DRAW0 = 0.25, T_DRAW = 2.1, T_NUM0 = 1.0, T_NUM = 1.7, T_ARROW = 2.65, T_REST = 3.3, T_BREATH = 4.6, T_MORPH = 0.75;

  var BASE_ACCENT = '#4f8ef7';
  var DOT_TOP = '#2680ff', DOT_MID = '#75aafa', DOT_BOTTOM = '#d0e4fd', DOT_GLOW = '#287dff', PULSE_COLOR = '#78afff';

  /* ---------- maths ---------- */
  var clamp01 = function (x) { return x < 0 ? 0 : x > 1 ? 1 : x; };
  var smooth = function (x) { var t = clamp01(x); return t * t * (3 - 2 * t); };
  var easeInOut = function (x) { var t = clamp01(x); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  var easeOut = function (x) { return 1 - Math.pow(1 - clamp01(x), 3); };
  var backOut = function (x) { var t = clamp01(x), c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  function erf(x) {
    var s = x < 0 ? -1 : 1, a = Math.abs(x), t = 1 / (1 + 0.3275911 * a);
    var y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
    return s * y;
  }
  var phi = function (x) { return 0.5 * (1 + erf(x / Math.SQRT2)); };
  function sdf(u, v) {
    var qx = Math.abs(u - 0.5) - (0.5 - RN), qy = Math.abs(v - HN / 2) - (HN / 2 - RN);
    var ox = Math.max(qx, 0), oy = Math.max(qy, 0);
    return Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0) - RN;
  }
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function rgbOf(color) {
    var c = String(color).trim();
    var hex = /^#([0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-f])/i.exec(c);
    if (hex) {
      var h = hex[1].length === 3 ? hex[1].split('').map(function (d) { return d + d; }).join('') : hex[1];
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    }
    var m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(c);
    return m ? [+m[1], +m[2], +m[3]] : [0, 0, 0];
  }
  var rgba = function (color, a) { return 'rgba(' + rgbOf(color).join(',') + ',' + a.toFixed(4) + ')'; };
  function hslOf(color) {
    if (!/^\s*(#|rgb)/i.test(color)) return null;
    var c = rgbOf(color).map(function (v) { return v / 255; }), r = c[0], g = c[1], b = c[2];
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (d === 0) return [0, 0];
    var sat = d / (1 - Math.abs(2 * l - 1));
    var h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [(h * 60 + 360) % 360, sat];
  }

  /* ---------- couches statiques ---------- */
  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }
  function buildField(px, seed) {
    var w = Math.round(px), h = Math.round(px * HN);
    var rest = makeCanvas(w, h), lift = makeCanvas(w, h);
    var c1 = rest.getContext('2d'), c2 = lift.getContext('2d');
    var i1 = c1.createImageData(w, h), i2 = c2.createImageData(w, h), d1 = i1.data, d2 = i2.data;
    var rand = rng(seed), fill = rgbOf(FIELD_FILL);
    var shades = FIELD_SHADES.map(function (o) {
      var s = o.shape;
      return { cx: s[0], cy: s[1], isx: 1 / Math.abs(s[2]), isy: 1 / Math.abs(s[3]), c: Math.cos(s[4]), s: Math.sin(s[4]), rgb: rgbOf(o.color), a: o.opacity };
    });
    var rims = FIELD_RIMS.map(function (o) { return { off: o.shape[0], sp: o.shape[1], sg: o.shape[2], rgb: rgbOf(o.color), a: o.opacity }; });
    var k2 = 1 + BREATH_GAIN;
    for (var j = 0; j < h; j++) {
      var v = (j + 0.5) / w;
      for (var i = 0; i < w; i++) {
        var u = (i + 0.5) / w;
        var r = fill[0], g = fill[1], b = fill[2], q, o, du, dv, x, y, m;
        for (q = 0; q < shades.length; q++) {
          o = shades[q];
          du = u - o.cx; dv = v - o.cy;
          x = (o.c * du + o.s * dv) * o.isx;
          y = (-o.s * du + o.c * dv) * o.isy;
          m = o.a * Math.exp(-0.5 * (x * x + y * y));
          r += m * (o.rgb[0] - r); g += m * (o.rgb[1] - g); b += m * (o.rgb[2] - b);
        }
        var r2 = r, g2 = g, b2 = b;
        for (q = 0; q < rims.length; q++) {
          o = rims[q];
          var vs = v + o.off, dx = Math.min(u, 1 - u), dy = Math.min(vs, HN - vs);
          var ratio = Math.min(1, phi((-sdf(u, vs) - o.sp) / o.sg) / Math.max(1e-9, phi((Math.min(dx, dy) - o.sp) / o.sg)));
          var k = 1 - phi((dx - o.sp) / o.sg) * phi((dy - o.sp) / o.sg) * ratio;
          m = o.a * k;
          r += m * (o.rgb[0] - r); g += m * (o.rgb[1] - g); b += m * (o.rgb[2] - b);
          var m2 = Math.min(1, m * k2);
          r2 += m2 * (o.rgb[0] - r2); g2 += m2 * (o.rgb[1] - g2); b2 += m2 * (o.rgb[2] - b2);
        }
        var n = (rand() + rand() + rand() - 1.5) * 2 * GRAIN, p = (j * w + i) * 4;
        d1[p] = r + n; d1[p + 1] = g + n; d1[p + 2] = b + n; d1[p + 3] = 255;
        d2[p] = r2 + n; d2[p + 1] = g2 + n; d2[p + 2] = b2 + n; d2[p + 3] = 255;
      }
    }
    c1.putImageData(i1, 0, 0);
    c2.putImageData(i2, 0, 0);
    return { rest: rest, lift: lift };
  }
  function buildHalo(px) {
    var s = 0.25;
    var w = Math.max(8, Math.round((CW + 2 * BX) * px * s / CW)), h = Math.max(8, Math.round((CH + 2 * BY) * px * s / CW));
    var c = makeCanvas(w, h), ctx = c.getContext('2d'), img = ctx.createImageData(w, h), hc = rgbOf(HALO.color);
    for (var j = 0; j < h; j++) {
      var v = ((j + 0.5) / h * (CH + 2 * BY) - BY) / CW;
      for (var i = 0; i < w; i++) {
        var u = ((i + 0.5) / w * (CW + 2 * BX) - BX) / CW;
        var a = (u - HALO.cx) / HALO.sx, e = (v - HALO.cy) / HALO.sy;
        var k = Math.exp(-0.5 * (a * a + e * e)) * HALO.opacity, p = (j * w + i) * 4;
        img.data[p] = hc[0]; img.data[p + 1] = hc[1]; img.data[p + 2] = hc[2]; img.data[p + 3] = Math.min(255, k * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }
  function buildGrid(px) {
    var w = Math.round(px), h = Math.round(px * HN), c = makeCanvas(w, h), ctx = c.getContext('2d'), s = px / CW, k;
    ctx.scale(s, s);
    ctx.strokeStyle = GRID_COLOR;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (k = -6; k <= 6; k++) { var x = CW / 2 + GRID_DX * k; ctx.moveTo(x, 250); ctx.lineTo(x, CH); }
    for (k = -6; k <= 6; k++) { var y = GRID_Y0 + GRID_DY * k; if (y < 250 || y > CH) continue; ctx.moveTo(0, y); ctx.lineTo(CW, y); }
    ctx.stroke();
    var mw = 64, mh = Math.round(64 * HN), m = makeCanvas(mw, mh), mc = m.getContext('2d'), img = mc.createImageData(mw, mh);
    for (var j = 0; j < mh; j++) {
      var yy = (j + 0.5) / mh * CH, my = smooth((yy - 350) / 230);
      for (var i = 0; i < mw; i++) {
        var xx = (i + 0.5) / mw * CW, mx = Math.exp(-0.5 * Math.pow((xx - CW / 2) / 92, 2));
        img.data[(j * mw + i) * 4 + 3] = Math.round(255 * GRID_ALPHA * mx * my);
      }
    }
    mc.putImageData(img, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(m, 0, 0, w, h);
    return c;
  }

  /* ---------- courbe : spline monotone, sans dépassement (le point repose sur le sommet) ---------- */
  function buildCurve(data) {
    var vals = data.length >= 2 ? data : data.length === 1 ? [data[0], data[0]] : [0, 0];
    var n = vals.length, lo = Infinity, hi = -Infinity, pk = 0, i;
    for (i = 0; i < n; i++) { if (vals[i] < lo) lo = vals[i]; if (vals[i] > hi) { hi = vals[i]; pk = i; } }
    var span = hi - lo || 1;
    var yv = vals.map(function (v) { return hi === lo ? (PLOT_TOP + PLOT_BOTTOM) / 2 : PLOT_TOP + (1 - (v - lo) / span) * (PLOT_BOTTOM - PLOT_TOP); });
    var h = (PLOT_X1 - PLOT_X0) / (n - 1), sl = [], m = [];
    for (i = 0; i < n - 1; i++) sl.push((yv[i + 1] - yv[i]) / h);
    m.push(sl[0]);
    for (i = 1; i < n - 1; i++) {
      var a = sl[i - 1], b = sl[i];
      m.push((Math.sign(a) + Math.sign(b)) * Math.min(Math.abs(a), Math.abs(b), 0.25 * Math.abs(a + b)));
    }
    m.push(sl[n - 2]);
    var ys = new Float32Array(CW + 1);
    for (var x = 0; x <= CW; x++) {
      var y;
      if (x <= PLOT_X0) y = yv[0] + (x - PLOT_X0) * m[0];
      else if (x >= PLOT_X1) y = yv[n - 1] + (x - PLOT_X1) * m[n - 1];
      else {
        var t = (x - PLOT_X0) / h, k = Math.min(n - 2, Math.floor(t)), f = t - k, f2 = f * f, f3 = f2 * f;
        y = (2 * f3 - 3 * f2 + 1) * yv[k] + (f3 - 2 * f2 + f) * h * m[k] + (-2 * f3 + 3 * f2) * yv[k + 1] + (f3 - f2) * h * m[k + 1];
      }
      ys[x] = y;
    }
    return { ys: ys, peakX: PLOT_X0 + pk * h, lo: lo, hi: hi, n: n };
  }
  function curveY(ys, x) {
    var xc = Math.max(0, Math.min(CW, x)), i = Math.min(CW - 1, Math.floor(xc)), f = xc - i;
    return ys[i] * (1 - f) + ys[i + 1] * f;
  }
  var lineAlpha = function (d) { return Math.exp(-Math.pow(Math.abs(d) / LINE_FALLOFF, LINE_POWER)); };

  /* ---------- chronologie ---------- */
  function inverseEase(target) {
    var lo = 0, hi = 1;
    for (var i = 0; i < 24; i++) { var m = (lo + hi) / 2; if (easeInOut(m) < target) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  function frameAt(t, loop) {
    var f = {
      grid: smooth(t / T_GRID), draw: easeInOut((t - T_DRAW0) / T_DRAW), erase: 0,
      dotS: backOut((t - T_DRAW0) / 0.4), dotA: smooth((t - T_DRAW0) / 0.2),
      num: easeOut((t - T_NUM0) / T_NUM), numA: smooth((t - T_NUM0) / 0.45), numY: 1 - easeOut((t - T_NUM0) / 0.7),
      arrow: backOut((t - T_ARROW) / 0.45), arrowA: smooth((t - T_ARROW) / 0.18), breath: 0
    };
    if (loop > 0) {
      var L = loop, out = function (a, d) { return 1 - smooth((t - (L - a)) / d); };
      f.erase = easeInOut((t - (L - 1.4)) / 1.15);
      var dk = out(1.05, 0.45); f.dotA *= dk; f.dotS *= 0.6 + 0.4 * dk;
      var nk = out(1.3, 0.55); f.numA *= nk; f.arrowA *= nk; f.numY -= (1 - nk) * 0.7;
      f.grid *= out(1.1, 0.85);
      var s = (((t - (L - 2.2)) % L) + L) % L;
      f.breath = s < T_BREATH ? Math.pow(Math.sin((Math.PI * s) / T_BREATH), 2) : 0;
    } else if (t > T_REST) {
      f.breath = 0.6 * Math.pow(Math.sin((Math.PI * (t - T_REST)) / 7), 2);
    }
    return f;
  }

  var DEFAULTS = {
    data: [60, 75, 91, 110, 120, 122, 116, 106, 96, 89, 88, 95, 112, 150, 339, 384, 400, 388, 318, 240],
    labels: null, value: 400, valueSuffix: '%', decimals: 0, title: 'Conversion rate', caption: 'Increase vs last month', updatedText: 'Data updated 2h ago',
    trend: 'up', periods: ['Weekly', 'Monthly', 'Yearly'], period: 'Monthly', onPeriodChange: null, accent: BASE_ACCENT, width: 420, loop: 0,
    formatValue: null, empty: '',
    font: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
  };

  AS.PeakChart = function (host, opts) {
    var o = Object.assign({}, DEFAULTS, opts || {});
    var u = o.width / CW;
    var px = function (n) { return (n * u).toFixed(3) + 'px'; };
    var el = function (tag, css, parent, attrs) {
      var e = document.createElement(tag);
      if (css) Object.assign(e.style, css);
      if (attrs) for (var k in attrs) e.setAttribute(k, attrs[k]);
      if (parent) parent.appendChild(e);
      return e;
    };
    var font = o.font;
    var textBase = { position: 'absolute', whiteSpace: 'nowrap', fontFamily: font, fontStretch: '110%', fontWeight: '300', margin: '0', lineHeight: '1' };

    var live = {
      curve: buildCurve(o.data), from: null, morph: 1, labels: o.labels, value: o.value, shownValue: 0, valueFrom: 0, valueT: 1,
      hover: null, hoverX: 0, hoverMix: 0, fmt: o.formatValue, suffix: o.valueSuffix, decimals: o.decimals, loop: o.loop, kick: function () {}
    };
    var open = false, current = o.period;

    /* ---------- DOM ---------- */
    var root = el('div', { display: 'inline-block' }, host);
    var card = el('div', { position: 'relative', width: o.width + 'px', height: (o.width * HN) + 'px', borderRadius: px(CR), flex: 'none', fontFamily: font, color: '#fff', userSelect: 'none', webkitUserSelect: 'none' }, root, { 'data-peak-chart': '' });
    var canvas = el('canvas', { position: 'absolute', left: '0', top: '0', pointerEvents: 'none' }, card, { 'aria-hidden': 'true' });
    var surface = el('div', { position: 'absolute', left: '0', top: px(96), width: '100%', height: px(330), touchAction: 'pan-y', cursor: 'crosshair' }, card);
    var updated = el('p', Object.assign({}, textBase, { left: px(45.6), top: px(43.6), fontSize: px(18.6), fontStretch: '107.7%', fontWeight: '200', color: '#99a3b6' }), card);

    var pill = el('button', { position: 'absolute', right: px(46), top: px(35), height: px(37), borderRadius: px(18.5), border: '0', padding: '0 ' + px(19.8) + ' 0 ' + px(19.4), display: 'flex', alignItems: 'flex-start', gap: px(6.72), background: 'rgba(255,255,255,0.13)', cursor: 'pointer', color: '#b9cdf2', fontFamily: font, outlineOffset: '2px' }, card, { type: 'button', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-label': 'Période' });
    var periodEl = el('span', Object.assign({}, textBase, { position: 'relative', display: 'block', marginTop: px(10.6), fontSize: px(17.2), fontStretch: '115%', fontWeight: '200', color: '#acc1e7' }), pill);
    var chev = el('span', { flex: 'none', marginTop: px(15.9), width: px(12), height: px(7), display: 'block', transition: 'transform .2s ease' }, pill);
    chev.innerHTML = '<svg viewBox="0 0 12 7" aria-hidden="true" style="width:100%;height:100%;overflow:visible"><path d="M0.8 0.8 L6 6 L11.2 0.8" fill="none" stroke="#9fb7e0" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>';

    var menu = el('div', { position: 'absolute', right: px(46), top: px(80), minWidth: px(150), padding: px(6), borderRadius: px(16), zIndex: '3', background: 'rgba(20,34,64,0.55)', border: '1px solid rgba(255,255,255,0.12)', boxShadow: '0 18px 40px -12px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.08)', backdropFilter: 'blur(18px) saturate(150%)', webkitBackdropFilter: 'blur(18px) saturate(150%)', transformOrigin: 'top right', transition: 'opacity .18s ease, transform .22s cubic-bezier(.2,.9,.3,1.2), visibility .22s' }, card, { role: 'listbox', 'aria-label': 'Période' });

    var readout = el('div', { position: 'absolute', left: '0', top: '0', opacity: '0', pointerEvents: 'none', zIndex: '2', display: 'flex', alignItems: 'baseline', gap: px(7), padding: px(7) + ' ' + px(11), borderRadius: px(11), background: 'rgba(18,36,72,0.55)', border: '1px solid rgba(160,195,255,0.18)', backdropFilter: 'blur(10px)', webkitBackdropFilter: 'blur(10px)', whiteSpace: 'nowrap', fontFamily: font, fontStretch: '116%' }, card, { 'aria-hidden': 'true' });
    var readVal = el('span', { fontSize: px(16), fontWeight: '600', color: '#fff' }, readout);
    var readLab = el('span', { fontSize: px(12.5), color: '#9fb0cc' }, readout);

    var titleEl = el('p', Object.assign({}, textBase, { left: '0', right: '0', textAlign: 'center', top: px(441.4), fontSize: px(20.2), fontStretch: '115%', fontWeight: '200', color: '#9298a5' }), card);
    var numBox = el('div', { position: 'absolute', left: '0', right: '0', top: px(469), display: 'flex', justifyContent: 'center', opacity: '0' }, card);
    var valueEl = el('div', { position: 'relative', fontFamily: font, fontWeight: '500', fontSize: px(89.2), lineHeight: '1', letterSpacing: px(-0.5), whiteSpace: 'nowrap', marginLeft: px(-8.5) }, numBox);
    var digitsWrap = el('span', { position: 'relative', display: 'inline-block', fontVariantNumeric: 'tabular-nums', fontStretch: '106%' }, valueEl);
    var ghost = el('span', { visibility: 'hidden' }, digitsWrap);
    var digits = el('span', { position: 'absolute', right: '0', top: '0' }, digitsWrap);
    var suffixEl = el('span', { display: 'inline-block', fontStretch: '76%', marginLeft: px(1.5), marginRight: px(-4), transform: 'scaleX(0.93)', transformOrigin: '0 50%' }, valueEl);
    var arrow = null;
    var captionEl = el('p', Object.assign({}, textBase, { left: '0', right: '0', textAlign: 'center', top: px(560.9), fontSize: px(11.6), fontStretch: '108%', fontWeight: '250', color: '#9299a8' }), card);
    var emptyEl = el('div', { position: 'absolute', left: px(60), right: px(60), top: px(210), textAlign: 'center', fontFamily: font, fontWeight: '500', fontSize: px(21), lineHeight: '1.35', color: '#cfe0ff', textShadow: '0 1px 12px rgba(0,20,80,.6)', pointerEvents: 'none', display: 'none' }, card);

    function fmtDigits(v) { return v.toLocaleString('fr-FR', { minimumFractionDigits: live.decimals, maximumFractionDigits: live.decimals }); }

    function buildArrow() {
      if (arrow) { arrow.remove(); arrow = null; }
      if (o.trend === 'none') return;
      arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      arrow.setAttribute('viewBox', '0 0 8 8');
      arrow.setAttribute('aria-hidden', 'true');
      Object.assign(arrow.style, { position: 'absolute', left: '100%', marginLeft: px(5.5), top: px(16.4), width: px(7), height: px(7), overflow: 'visible', transformOrigin: '0% 100%', opacity: '0' });
      if (o.trend === 'down') arrow.style.rotate = '90deg';
      arrow.innerHTML = '<path d="M0.6 7.4 L7.2 0.8 M2 0.6 L7.4 0.6 L7.4 6" fill="none" stroke="' + (o.trend === 'down' ? '#f08a8a' : '#93cfa2') + '" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>';
      valueEl.appendChild(arrow);
    }
    function buildMenu() {
      menu.innerHTML = '';
      o.periods.forEach(function (p) {
        var b = el('button', { display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', height: px(36), padding: '0 ' + px(12), border: '0', borderRadius: px(10), background: p === current ? 'rgba(255,255,255,0.09)' : 'transparent', cursor: 'pointer', color: p === current ? '#e6eeff' : '#aebcd6', fontFamily: font, fontStretch: '116%', fontSize: px(15.5), textAlign: 'left' }, menu, { type: 'button', role: 'option', 'aria-selected': String(p === current) });
        b.appendChild(document.createTextNode(p));
        if (p === current) {
          var c = el('span', { width: px(12), height: px(9), display: 'block' }, b);
          c.innerHTML = '<svg viewBox="0 0 12 9" aria-hidden="true" style="width:100%;height:100%"><path d="M1 4.6 L4.4 8 L11 1" fill="none" stroke="#9fc0ff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>';
        }
        b.addEventListener('click', function () { choose(p); });
        b.addEventListener('pointerenter', function () { if (p !== current) b.style.background = 'rgba(255,255,255,0.06)'; });
        b.addEventListener('pointerleave', function () { if (p !== current) b.style.background = 'transparent'; });
      });
    }
    function setOpen(v) {
      open = v;
      pill.setAttribute('aria-expanded', String(v));
      chev.style.transform = v ? 'rotate(180deg)' : 'none';
      menu.style.opacity = v ? '1' : '0';
      menu.style.transform = v ? 'none' : 'translateY(' + px(-6) + ') scale(0.96)';
      menu.style.visibility = v ? 'visible' : 'hidden';
    }
    function choose(p) {
      setOpen(false);
      if (p === current) return;
      current = p;
      periodEl.textContent = p;
      buildMenu();
      if (o.onPeriodChange) o.onPeriodChange(p);
    }
    function paintTexts() {
      updated.textContent = o.updatedText;
      periodEl.textContent = current;
      titleEl.textContent = o.title;
      captionEl.textContent = o.caption;
      suffixEl.textContent = o.valueSuffix;
      var fin = fmtDigits(live.value);
      ghost.textContent = fin;
      if (!digits.textContent) digits.textContent = fin;
      emptyEl.textContent = o.empty || '';
      emptyEl.style.display = o.empty ? 'block' : 'none';
    }
    paintTexts(); buildArrow(); buildMenu(); setOpen(false);

    pill.addEventListener('click', function () { setOpen(!open); });
    var onDown = function (e) { if (!open) return; var t = e.target; if (menu.contains(t) || pill.contains(t)) return; setOpen(false); };
    var onKey = function (e) { if (open && e.key === 'Escape') { setOpen(false); pill.focus(); } };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);

    function onMove(e) {
      var r = card.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * CW, nx = Math.max(PLOT_X0, Math.min(PLOT_X1, x));
      if (live.hover === null && live.hoverMix < 0.02) live.hoverX = nx;
      live.hover = nx; live.kick();
    }
    function onLeave() { live.hover = null; live.kick(); }
    surface.addEventListener('pointermove', onMove);
    surface.addEventListener('pointerdown', onMove);
    surface.addEventListener('pointerleave', onLeave);
    surface.addEventListener('pointercancel', onLeave);

    /* teinte : tout accent différent de celui de l'illustration décale la teinte du canvas */
    (function () {
      var a = hslOf(o.accent), b = hslOf(BASE_ACCENT);
      if (!a || !b) return;
      var d = a[0] - b[0]; if (d > 180) d -= 360; if (d < -180) d += 360;
      var k = b[1] > 0 ? a[1] / b[1] : 1;
      if (Math.abs(d) < 0.5 && Math.abs(k - 1) < 0.02) return;
      canvas.style.filter = 'hue-rotate(' + d.toFixed(1) + 'deg) saturate(' + k.toFixed(3) + ')' + (o.filterExtra ? ' ' + o.filterExtra : '');
    })();

    /* ---------- boucle de rendu ---------- */
    var ctx = canvas.getContext('2d'), raf = 0, io = null, destroyed = false;
    var reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    var bxc = Math.ceil(BX * u), byc = Math.ceil(BY * u), bx = bxc * dpr, by = byc * dpr;
    canvas.width = Math.ceil(CW * u * dpr + 2 * bx);
    canvas.height = Math.ceil(CH * u * dpr + 2 * by);
    canvas.style.left = (-bxc) + 'px'; canvas.style.top = (-byc) + 'px';
    canvas.style.width = (canvas.width / dpr) + 'px'; canvas.style.height = (canvas.height / dpr) + 'px';

    var fieldPx = Math.min(o.width * dpr, Math.max(o.width, 700));
    var built = buildField(fieldPx, 11), field = built.rest, bright = built.lift;
    var grid = buildGrid(o.width * dpr), halo = buildHalo(o.width);
    var tLand = function (frac) { return T_DRAW0 + T_DRAW * inverseEase(frac); };
    var clock = reduce ? T_REST + 0.01 : 0, started = reduce, visible = true, last = performance.now();

    function roundRect() {
      ctx.beginPath();
      ctx.moveTo(CR, 0); ctx.arcTo(CW, 0, CW, CH, CR); ctx.arcTo(CW, CH, 0, CH, CR); ctx.arcTo(0, CH, 0, 0, CR); ctx.arcTo(0, 0, CW, 0, CR);
      ctx.closePath();
    }

    function draw(dt) {
      var L = live, loopS = L.loop > 0 ? Math.max(6, L.loop) : 0, hovering = L.hover !== null;
      if (started && !reduce) {
        var tl = loopS ? clock % loopS : clock;
        var frozen = hovering && tl >= T_REST && (!loopS || tl < loopS - 2.2);
        if (!frozen) clock += dt;
      }
      var t = loopS ? clock % loopS : clock;
      var F = started ? frameAt(t, loopS) : frameAt(0, 0);
      if (reduce) F.breath = 0;

      if (L.morph < 1) L.morph = reduce ? 1 : Math.min(1, L.morph + dt / T_MORPH);
      var mk = easeInOut(L.morph), C = L.curve, mixing = L.from && L.morph < 1;
      var ys = mixing ? new Float32Array(CW + 1) : C.ys;
      if (mixing) for (var x = 0; x <= CW; x++) ys[x] = L.from.ys[x] + (C.ys[x] - L.from.ys[x]) * mk;
      var peakX = mixing ? L.from.peakX + (C.peakX - L.from.peakX) * mk : C.peakX;
      var lo = mixing ? L.from.lo + (C.lo - L.from.lo) * mk : C.lo;
      var hi = mixing ? L.from.hi + (C.hi - L.from.hi) * mk : C.hi;

      var landed = t >= tLand((peakX + DOT_DX) / CW) && F.erase <= 0 && F.dotA > 0.99;
      var wantHover = hovering && (landed || reduce);
      if (L.hover !== null) L.hoverX = reduce ? L.hover : L.hoverX + (L.hover - L.hoverX) * (1 - Math.exp(-dt * 14));
      L.hoverMix = reduce ? (wantHover ? 1 : 0) : L.hoverMix + ((wantHover ? 1 : 0) - L.hoverMix) * (1 - Math.exp(-dt * 10));

      if (L.valueT < 1) L.valueT = reduce ? 1 : Math.min(1, L.valueT + dt / 0.9);
      var target = L.valueFrom + (L.value - L.valueFrom) * easeOut(L.valueT), shown = target * F.num;
      L.shownValue = shown;
      var txt = fmtDigits(shown);
      if (digits.textContent !== txt) digits.textContent = txt;
      numBox.style.opacity = String(F.numA);
      numBox.style.transform = 'translateY(' + (F.numY * 5 * u).toFixed(2) + 'px)';
      var blur = Math.abs(F.numY) * 6 * u;
      numBox.style.filter = blur > 0.05 ? 'blur(' + blur.toFixed(2) + 'px)' : '';
      if (arrow) { arrow.style.opacity = String(F.arrowA); arrow.style.transform = 'scale(' + Math.max(0, F.arrow).toFixed(3) + ')'; }

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      var s = dpr * u;
      ctx.setTransform(s, 0, 0, s, bx, by);
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(halo, -BX, -BY, CW + 2 * BX, CH + 2 * BY);
      ctx.save();
      roundRect(); ctx.clip();
      ctx.drawImage(field, 0, 0, CW, CH);
      if (F.breath > 0.001) { ctx.globalAlpha = F.breath; ctx.drawImage(bright, 0, 0, CW, CH); }
      if (F.grid > 0.001) { ctx.globalAlpha = F.grid; ctx.drawImage(grid, 0, 0, CW, CH); }
      ctx.globalAlpha = 1;

      var x0 = F.erase * CW, x1 = F.draw * CW;
      if (x1 - x0 > 0.5) {
        var g = ctx.createLinearGradient(0, 0, CW, 0), head = 0.95 * (1 - smooth((F.draw - 0.8) / 0.2));
        for (var i = 0; i <= 54; i++) {
          var xx = (i / 54) * CW, a = lineAlpha(xx - peakX - LINE_CENTER);
          if (head > 0.001 && xx <= x1 + 10) a = Math.max(a, head * Math.exp(-Math.max(0, x1 - xx) / 70));
          if (F.erase > 0) a *= smooth((xx - x0) / 60);
          g.addColorStop(i / 54, rgba(LINE_COLOR, a));
        }
        ctx.strokeStyle = g; ctx.lineWidth = LINE_W; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath();
        var a0 = Math.floor(x0);
        ctx.moveTo(x0, curveY(ys, x0));
        for (var q = a0 + 1; q < x1; q++) ctx.lineTo(q, ys[q]);
        ctx.lineTo(x1, curveY(ys, x1));
        ctx.stroke();
      }

      if (F.dotA > 0.001) {
        var restX = peakX + DOT_DX, baseX = Math.min(x1, restX);
        var dx = baseX + (L.hoverX - baseX) * L.hoverMix;
        var dy = curveY(ys, dx) + DOT_DY * (1 - L.hoverMix) * clamp01(baseX / restX);
        var sinceLand = t - tLand(restX / CW);
        var pulse = sinceLand > 0 && sinceLand < 1.1 && !reduce ? sinceLand / 1.1 : -1;
        ctx.globalAlpha = F.dotA;
        ctx.translate(dx, dy);
        ctx.scale(F.dotS, F.dotS);
        var boost = pulse >= 0 ? Math.sin(Math.PI * Math.min(1, pulse * 1.6)) : 0;
        var hg = ctx.createRadialGradient(0, 0, 0, 0, 0, 30);
        var ha = function (k) { return rgba(DOT_GLOW, Math.min(1, k * (1 + 0.9 * boost))); };
        hg.addColorStop(0, ha(0.47)); hg.addColorStop(15 / 30, ha(0.47)); hg.addColorStop(17 / 30, ha(0.41));
        hg.addColorStop(19 / 30, ha(0.31)); hg.addColorStop(21 / 30, ha(0.17)); hg.addColorStop(23 / 30, ha(0.1));
        hg.addColorStop(25 / 30, ha(0.06)); hg.addColorStop(27 / 30, ha(0.03)); hg.addColorStop(1, ha(0));
        ctx.fillStyle = hg;
        ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.fill();
        if (pulse >= 0) {
          var rr = DOT_R + 26 * easeOut(pulse);
          ctx.strokeStyle = rgba(PULSE_COLOR, 0.55 * (1 - pulse) * (1 - pulse));
          ctx.lineWidth = 2.2 * (1 - pulse) + 0.6;
          ctx.beginPath(); ctx.arc(0, 0, rr, 0, Math.PI * 2); ctx.stroke();
        }
        var bg = ctx.createLinearGradient(0, -DOT_R, 0, DOT_R);
        bg.addColorStop(0, DOT_TOP); bg.addColorStop(0.45, DOT_MID); bg.addColorStop(1, DOT_BOTTOM);
        ctx.fillStyle = bg;
        ctx.beginPath(); ctx.arc(0, 0, DOT_R, 0, Math.PI * 2); ctx.fill();
        ctx.setTransform(s, 0, 0, s, bx, by);
        ctx.globalAlpha = 1;

        readout.style.opacity = L.hoverMix.toFixed(3);
        readout.style.transform = 'translate(' + (dx * u).toFixed(1) + 'px, ' + ((dy - 26) * u).toFixed(1) + 'px) translate(-50%, -100%) scale(' + (0.92 + 0.08 * L.hoverMix).toFixed(3) + ')';
        if (L.hoverMix > 0.01) {
          var v = lo + ((PLOT_BOTTOM - curveY(ys, dx)) / (PLOT_BOTTOM - PLOT_TOP)) * (hi - lo);
          var rt = L.fmt ? L.fmt(v) : Math.round(v).toLocaleString('fr-FR') + L.suffix;
          if (readVal.textContent !== rt) readVal.textContent = rt;
          var idx = Math.round(((Math.max(PLOT_X0, Math.min(PLOT_X1, dx)) - PLOT_X0) / (PLOT_X1 - PLOT_X0)) * (C.n - 1));
          var lab = (L.labels && L.labels[idx]) || '';
          if (readLab.textContent !== lab) readLab.textContent = lab;
          readLab.style.display = lab ? '' : 'none';
        }
      }
      ctx.restore();
    }
    function busy() {
      if (!started) return false;
      if (reduce) return live.morph < 1 || Math.abs(live.hoverMix - (live.hover !== null ? 1 : 0)) > 0.001;
      return true;
    }
    function tick() {
      raf = 0;
      if (destroyed) return;
      var now = performance.now(), dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      draw(dt);
      if (visible && !document.hidden && busy()) raf = requestAnimationFrame(tick);
    }
    function kick() {
      if (!destroyed && !raf && visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick); }
    }
    live.kick = kick;
    draw(0);
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(function (es) {
        var e = es[0]; visible = e.isIntersecting;
        if (visible) { started = true; kick(); } else if (raf) { cancelAnimationFrame(raf); raf = 0; }
      });
      io.observe(card);
    } else { started = true; kick(); }
    var onVis = function () { if (!document.hidden) kick(); };
    document.addEventListener('visibilitychange', onVis);

    /* ---------- mises à jour ---------- */
    function update(n) {
      n = n || {};
      var L = live;
      if (n.labels !== undefined) { o.labels = n.labels; L.labels = n.labels; }
      if (n.formatValue !== undefined) { o.formatValue = n.formatValue; L.fmt = n.formatValue; }
      ['title', 'caption', 'updatedText', 'valueSuffix', 'empty'].forEach(function (k) { if (n[k] !== undefined) o[k] = n[k]; });
      if (n.valueSuffix !== undefined) L.suffix = n.valueSuffix;
      if (n.decimals !== undefined) { o.decimals = n.decimals; L.decimals = n.decimals; }
      if (n.period !== undefined && n.period !== current) { current = n.period; buildMenu(); }
      if (n.periods) { o.periods = n.periods; buildMenu(); }
      if (n.trend !== undefined && n.trend !== o.trend) { o.trend = n.trend; buildArrow(); }
      if (n.data) {
        var nextC = buildCurve(n.data), t = easeInOut(L.morph);
        if (L.from && L.morph < 1) {
          var ys = new Float32Array(CW + 1);
          for (var x = 0; x <= CW; x++) ys[x] = L.from.ys[x] + (L.curve.ys[x] - L.from.ys[x]) * t;
          L.from = { ys: ys, n: L.curve.n, lo: L.curve.lo, hi: L.curve.hi, peakX: L.from.peakX + (L.curve.peakX - L.from.peakX) * t };
        } else L.from = L.curve;
        L.curve = nextC; L.morph = 0;
      }
      if (n.value !== undefined && n.value !== L.value) { L.valueFrom = L.shownValue; L.value = n.value; L.valueT = 0; }
      paintTexts();
      L.kick();
    }
    function destroy() {
      destroyed = true;
      if (raf) cancelAnimationFrame(raf);
      if (io) io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
      root.remove();
    }
    return { update: update, destroy: destroy, el: card };
  };
})(window.AS);
