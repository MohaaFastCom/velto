/* Barre latérale « verre liquide » — port en JavaScript simple du composant 21st.dev « Liquid Glass Expandable Sidebar »
   (Troy Lorents / Automate Flows, MIT). Mêmes classes .gn-*, même matière (flou, bords lumineux, réfraction SVG sous Chrome),
   même navigation repliable en rail d'icônes avec recherche et repère de sélection. Sans React ni GSAP : le repli
   passe par une transition CSS et le repère de sélection par un transform. */
window.AS = window.AS || {};
(function (AS) {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var ico = function (n) { return '<svg class="ico" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };

  function roundedDistance(x, y, hw, hh, r) {
    var dx = Math.abs(x) - hw + r, dy = Math.abs(y) - hh + r;
    return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
  }

  /* carte de déplacement mesurée sur la forme réelle du verre ; régénérée au redimensionnement */
  function refraction(scope, surface, distortion) {
    var chrome = /Chrome|Chromium|Edg/.test(navigator.userAgent) && !/CriOS/.test(navigator.userAgent);
    if (!distortion || !chrome || !(window.CSS && CSS.supports && CSS.supports('backdrop-filter', 'url(#lens)'))) return;
    var pref = matchMedia('(prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)');
    var svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'gn-filter-defs'); svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true');
    var defs = document.createElementNS(NS, 'defs'); svg.appendChild(defs); scope.appendChild(svg);
    var sig = '', frame = 0, id = 'gn' + Math.random().toString(36).slice(2, 7);
    function set(el, o) { for (var k in o) el.setAttribute(k, o[k]); }
    function build() {
      frame = 0;
      var w = surface.offsetWidth, h = surface.offsetHeight;
      if (pref.matches || !w || !h) { surface.style.removeProperty('--gn-displacement'); surface.style.removeProperty('--gn-lens-mask'); sig = ''; return; }
      var radius = Math.min(parseFloat(getComputedStyle(surface).borderTopLeftRadius) || 26, w / 2, h / 2);
      var s = [w, h, radius].join(':'); if (s === sig) return; sig = s;
      var map = document.createElement('canvas'); map.width = Math.min(224, Math.ceil(w / 2)); map.height = Math.min(256, Math.ceil(h / 2));
      var ctx = map.getContext('2d'); if (!ctx) return;
      var img = ctx.createImageData(map.width, map.height), bevel = Math.min(18, h / 4);
      var dist = function (x, y) { return roundedDistance(x - w / 2, y - h / 2, w / 2, h / 2, radius); };
      for (var r = 0; r < map.height; r++) for (var c = 0; c < map.width; c++) {
        var x = (c + .5) * w / map.width, y = (r + .5) * h / map.height, d = dist(x, y);
        var bend = d < 0 ? Math.sin(Math.min(1, -d / bevel) * Math.PI) : 0;
        var dx = dist(x + 1, y) - dist(x - 1, y), dy = dist(x, y + 1) - dist(x, y - 1), len = Math.hypot(dx, dy) || 1, p = (r * map.width + c) * 4;
        img.data[p] = 128 + dx / len * bend * 110; img.data[p + 1] = 128 + dy / len * bend * 110; img.data[p + 2] = 128; img.data[p + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      var fid = 'gn-optics-' + id, mid = fid + '-boundary';
      defs.innerHTML = '';
      var f = document.createElementNS(NS, 'filter'), lens = document.createElementNS(NS, 'feImage'), disp = document.createElementNS(NS, 'feDisplacementMap');
      set(f, { id: fid, x: '0', y: '0', width: '100%', height: '100%', 'color-interpolation-filters': 'sRGB' });
      set(lens, { href: map.toDataURL(), width: '100%', height: '100%', preserveAspectRatio: 'none', result: 'lens' });
      set(disp, { in: 'SourceGraphic', in2: 'lens', scale: String(distortion), xChannelSelector: 'R', yChannelSelector: 'G' });
      f.appendChild(lens); f.appendChild(disp); defs.appendChild(f);
      var mask = document.createElementNS(NS, 'mask'), rect = document.createElementNS(NS, 'rect');
      set(mask, { id: mid, maskUnits: 'userSpaceOnUse', maskContentUnits: 'userSpaceOnUse', x: '0', y: '0', width: String(w), height: String(h) });
      set(rect, { width: String(w), height: String(h), rx: String(radius), fill: 'white' });
      mask.appendChild(rect); defs.appendChild(mask);
      surface.style.setProperty('--gn-lens-mask', 'url(#' + mid + ')');
      surface.style.setProperty('--gn-displacement', 'url(#' + fid + ')');
    }
    var schedule = function () { if (!frame) frame = requestAnimationFrame(build); };
    new ResizeObserver(schedule).observe(surface);
    pref.addEventListener('change', schedule);
    schedule();
  }

  AS.GlassSidebar = function (host, o) {
    var expanded = o.defaultExpanded !== false, query = '', activeId = '', account = o.account || null;
    var material = { blur: 2, opacity: 0.08, saturation: 1.3, edge: 0.85, distortion: 20 };
    var uid = 'gnb' + Math.random().toString(36).slice(2, 6);

    var scope = document.createElement('div');
    scope.className = 'gn-scope';
    scope.setAttribute('data-motion', 'on');
    scope.style.cssText = '--gn-blur:' + material.blur + 'px;--gn-opacity:' + material.opacity + ';--gn-saturation:' + material.saturation + ';--gn-edge:' + material.edge + ';--gn-bend:' + (material.distortion / 60);
    scope.innerHTML =
      '<nav class="gn-sidebar" data-expanded="true" aria-label="' + esc(o.brand) + ' navigation" style="--gn-strength:1">' +
        '<div class="gn-sidebar-surface gn-material" data-gn-lens="sidebar" aria-hidden="true"></div>' +
        '<div class="gn-sidebar-brand">' + (o.brandLogo
          ? '<a class="gn-brand-logo" href="#/dashboard" aria-label="' + esc(o.brand) + ', tableau de bord"><span class="vlogo gn-full" role="img" aria-label="' + esc(o.brand) + '"></span><span class="vmark gn-mini" role="img" aria-label="' + esc(o.brand) + '"></span></a>'
          : '<span class="gn-sidebar-mark" aria-hidden="true"><span class="brand-mark">' + ico('gauge') + '</span></span><div class="gn-sidebar-brand-copy"><strong>' + esc(o.brand) + '</strong>' + (o.brandDetail ? '<small>' + esc(o.brandDetail) + '</small>' : '') + '</div>') +
          '<button type="button" data-gn="toggle" aria-expanded="true" aria-controls="' + uid + '" aria-label="Réduire la navigation">' + ico('left') + '</button></div>' +
        '<div class="gn-sidebar-search" data-gn="searchbox">' + ico('search') + '<input type="search" aria-label="Chercher une page" placeholder="Chercher une page" autocomplete="off"><button type="button" data-gn="clear" aria-label="Effacer la recherche" hidden>' + ico('x') + '</button></div>' +
        '<div class="gn-sidebar-body" id="' + uid + '"><div class="gn-sidebar-selection" aria-hidden="true"></div><div data-gn="groups"></div><p role="status" class="gn-sr-only" data-gn="status"></p></div>' +
        '<a class="gn-sidebar-account" data-gn="account"></a>' +
        '<button type="button" class="gn-logout" data-logout aria-label="Se déconnecter">' + ico('logout') + '<span class="gn-logout-label">Déconnexion</span></button>' +
      '</nav>';
    host.innerHTML = ''; host.appendChild(scope);

    var $ = function (s) { return scope.querySelector(s); };
    var nav = $('.gn-sidebar'), body = $('.gn-sidebar-body'), marker = $('.gn-sidebar-selection'), groupsEl = $('[data-gn="groups"]'), input = $('input'),
        toggleBtn = $('[data-gn="toggle"]'), clearBtn = $('[data-gn="clear"]'), searchBox = $('[data-gn="searchbox"]'), copy = $('.gn-sidebar-brand-copy'), acc = $('[data-gn="account"]'), status = $('[data-gn="status"]');

    function render() {
      var q = expanded ? query.trim().toLowerCase() : '', any = false, html = '';
      o.groups.forEach(function (g) {
        var items = g.items.filter(function (it) { return it.label.toLowerCase().indexOf(q) >= 0; });
        if (!items.length) return;
        any = true;
        html += '<div class="gn-sidebar-group">' + (expanded ? '<p>' + esc(g.label) + '</p>' : '') + '<ul aria-label="' + esc(g.label) + '">' + items.map(function (it) {
          var cur = it.id === activeId;
          return '<li><div class="gn-sidebar-row"><a href="' + esc(it.href) + '" data-id="' + esc(it.id) + '" data-selected="' + cur + '"' + (cur ? ' aria-current="page"' : '') + ' aria-label="' + esc(it.label) + '">' +
            '<span class="gn-sidebar-icon" aria-hidden="true">' + it.icon + '</span><span class="gn-sidebar-label" aria-hidden="true">' + esc(it.label) + '</span></a></div></li>';
        }).join('') + '</ul></div>';
      });
      groupsEl.innerHTML = html;
      status.className = any ? 'gn-sr-only' : 'gn-sidebar-empty';
      status.textContent = any ? (q ? 'Pages correspondantes affichées.' : '') : (q ? 'Aucune page. Essaie un autre nom.' : '');
      mark();
    }
    function mark() {
      var sel = body.querySelector('[data-selected="true"]');
      if (!sel) { marker.style.opacity = '0'; return; }
      var top = 0;
      for (var n = sel; n && n !== body; n = n.offsetParent) top += n.offsetTop;
      marker.style.height = sel.offsetHeight + 'px';
      marker.style.transform = 'translateY(' + top + 'px)';
      marker.style.opacity = '1';
    }
    function edges() {
      var rem = body.scrollHeight - body.clientHeight;
      body.dataset.scrollable = String(rem > 1); body.dataset.scrollStart = String(body.scrollTop > 1); body.dataset.scrollEnd = String(rem - body.scrollTop > 1);
    }
    function paintAccount() {
      if (!account) { acc.hidden = true; return; }
      acc.hidden = false; acc.setAttribute('href', account.href);
      if (!expanded) acc.setAttribute('aria-label', account.name); else acc.removeAttribute('aria-label');
      acc.innerHTML = '<span class="gn-sidebar-avatar" aria-hidden="true">' + esc(account.initials) + '</span><span class="gn-sidebar-label"><strong>' + esc(account.name) + '</strong> <small>' + esc(account.detail) + '</small></span>' + (expanded ? ico('chev') : '');
    }
    function setExpanded(v) {
      expanded = v;
      nav.setAttribute('data-expanded', String(v));
      copy.hidden = !v; searchBox.hidden = !v;
      toggleBtn.setAttribute('aria-expanded', String(v));
      toggleBtn.setAttribute('aria-label', v ? 'Réduire la navigation' : 'Ouvrir la navigation');
      toggleBtn.innerHTML = ico(v ? 'left' : 'right');
      if (!v) { query = ''; input.value = ''; clearBtn.hidden = true; }
      render(); paintAccount();
      // le repère suit la largeur qui s'anime
      var n = 0, t = setInterval(function () { mark(); if (++n > 24) clearInterval(t); }, 20);
      document.documentElement.classList.toggle('side-collapsed', !v);
    }

    toggleBtn.addEventListener('click', function () { setExpanded(!expanded); });
    input.addEventListener('input', function () { query = input.value; clearBtn.hidden = !query; render(); edges(); });
    input.addEventListener('keydown', function (e) { if (e.key === 'Escape' && query) { e.preventDefault(); e.stopPropagation(); input.value = ''; query = ''; clearBtn.hidden = true; render(); } });
    clearBtn.addEventListener('click', function () { input.value = ''; query = ''; clearBtn.hidden = true; render(); input.focus(); });
    body.addEventListener('scroll', edges, { passive: true });
    new ResizeObserver(function () { edges(); mark(); }).observe(body);
    function click(e) {
      var a = e.target.closest('a[href]'); if (!a || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      var id = a.dataset.id;
      if (id) { var it = null; o.groups.forEach(function (g) { g.items.forEach(function (x) { if (x.id === id) it = x; }); }); if (it && o.onNavigate) o.onNavigate(it, e); }
      else if (a === acc && o.onNavigate) o.onNavigate({ id: account.id || 'abonnement', label: account.name, href: account.href }, e);
    }
    scope.addEventListener('click', click);

    render(); paintAccount(); edges();
    if (!expanded) setExpanded(false);

    return {
      setActive: function (id) { activeId = id; render(); var a = body.querySelector('[data-selected="true"]'); if (a && a.scrollIntoView) { try { a.scrollIntoView({ block: 'nearest' }); } catch (e) {} } },
      setAccount: function (a) { account = Object.assign({}, account, a); paintAccount(); },
      setExpanded: setExpanded,
    };
  };
})(window.AS);
