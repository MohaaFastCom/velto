/* VELTO · site public : navbar, hero (analyse par lien ou recherche par critères), aperçu d'analyse animé, outils, score, signaux, tarifs, FAQ, page de connexion (aperçu). */
(function (AS) {
  'use strict';
  var u = AS.u, $ = u.$, $$ = u.$$, esc = u.esc, ui = AS.ui;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  AS.landing = {
    init: function () {
      /* ---------- navbar tubelight : lampe qui suit la section visible ---------- */
      var head = $('#l-head'), tube = $('#l-nav'), lamp = $('.tube-lamp', tube), tlinks = $$('a[data-sec]', tube), activeSec = '';
      function setActive(id) {
        activeSec = id; var cur = null;
        tlinks.forEach(function (a) { var on = a.dataset.sec === id; a.setAttribute('aria-current', on ? 'true' : 'false'); if (on) cur = a; });
        if (cur) { lamp.style.width = cur.offsetWidth + 'px'; lamp.style.transform = 'translateX(' + cur.offsetLeft + 'px)'; lamp.style.opacity = '1'; } else lamp.style.opacity = '0';
      }
      function spy() {
        head.classList.toggle('stuck', scrollY > 8);
        var id = '', line = innerHeight * 0.4;
        tlinks.forEach(function (a) { var s = document.getElementById(a.dataset.sec); if (s && s.getBoundingClientRect().top <= line) id = a.dataset.sec; });
        if (id !== activeSec) setActive(id);
      }
      var spyRaf = 0; spy();
      addEventListener('scroll', function () { if (!spyRaf) spyRaf = requestAnimationFrame(function () { spyRaf = 0; spy(); }); }, { passive: true });
      addEventListener('resize', function () { setActive(activeSec); });
      tlinks.forEach(function (a) { a.addEventListener('click', function () { setActive(a.dataset.sec); }); });

/* ---------- exemples calculés par le vrai moteur ---------- */
      var demos = AS.DEMOS.map(function (x, i) { return AS.demoDossier(i); });

      /* ---------- hero : deux modes ---------- */
      var modeBtns = $$('[data-hm]'), fLink = $('#hero-form'), fSearch = $('#hero-search');
      function mode(m) {
        modeBtns.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.hm === m)); });
        fLink.hidden = m !== 'link'; fSearch.hidden = m !== 'search';
      }
      modeBtns.forEach(function (b) { b.addEventListener('click', function () { mode(b.dataset.hm); }); });

      /* boutons « Essayer / Commencer » : retour à la barre d'analyse du hero, prête à recevoir le lien */
      document.addEventListener('click', function (e) {
        if (!e.target.closest('[data-hero]') || AS.mode === 'app') return;
        e.preventDefault();
        if (modeBtns[0] && fLink.hidden) modeBtns[0].click();
        scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
        setTimeout(function () { var i = $('#hero-url'); if (i) i.focus({ preventScroll: true }); }, reduce ? 0 : 500);
      });

      /* essai sans compte : le visiteur lance son analyse tout de suite, le compte lui est proposé après le résultat */
      function startGuest(form, msg) {
        var btn = $('button[type="submit"]', form); if (btn) { btn.disabled = true; btn.dataset.t = btn.textContent; btn.innerHTML = '<span class="spin"></span>' + btn.dataset.t; }
        AS.auth.guest(msg).then(function () { if (btn) { btn.disabled = false; btn.textContent = btn.dataset.t; } });
      }

      fLink.addEventListener('submit', function (e) {
        e.preventDefault();
        var inp = $('#hero-url'), v = inp.value.trim();
        if (!v) { inp.focus(); AS.toast('Colle d’abord le lien d’une annonce Leboncoin, ou choisis un exemple.'); return; }
        if (!AS.parseAdUrl(v)) { AS.toast('Lien invalide : il doit ressembler à leboncoin.fr/ad/voitures/…'); inp.focus(); return; }
        u.ls('as_pending_url', v);
        startGuest(e.currentTarget, 'Crée ton compte pour lancer l’analyse : 3 analyses ou recherches offertes.');
      });
      fSearch.addEventListener('submit', function (e) {
        e.preventDefault();
        var g = function (id) { return $('#hs-' + id).value.trim(); };
        var f = { budget: g('budget'), make: g('make'), model: g('model'), km: g('km'), ymin: g('ymin'), ymax: g('ymax'), fuel: g('fuel'), gear: g('gear') };
        if (!f.budget && !f.make && !f.model) { AS.toast('Indique au moins un budget, une marque ou un modèle.'); $('#hs-budget').focus(); return; }
        u.ls('as_pending_search', f);
        startGuest(e.currentTarget, 'Crée ton compte pour lancer la recherche : 3 analyses ou recherches offertes.');
      });

      /* ---------- aperçu d'analyse animé : étapes puis résultat ---------- */
      var demo = $('#demo'), steps = $$('.dstep', demo), out = $('#demo-out'), chips = $('#hero-chips');
      var cur = 0, timers = [], auto = true, visible = true;
      chips.innerHTML = AS.DEMOS.map(function (d, i) { return '<button class="chip" type="button" data-i="' + i + '" aria-pressed="' + (i === 0) + '">' + u.icon('car') + esc(d.chip) + '</button>'; }).join('');
      function fill(i) {
        var d = demos[i], vd = u.verdict(d.score), val = d.val, gap = d.gapEur, tone = gap == null ? '' : gap < 0 ? 'good' : 'bad';
        $$('.chip', chips).forEach(function (c) { c.setAttribute('aria-pressed', String(+c.dataset.i === i)); });
        $('#demo-name').textContent = AS.vehicleName(d.v) + (d.v.year ? ' · ' + d.v.year : '');
        $('#ds1').innerHTML = ui.sub(d);
        var rows = [['Prix affiché', u.E(d.v.price), ''], ['Cote estimée', val ? u.E(val.cote) : '—', ''],
          ['Écart à la cote', gap == null ? '—' : u.signed(gap) + (d.gapPct == null ? '' : ' (' + u.pct(-d.gapPct * 100) + ')'), tone],
          ['Coût réel au km', u.E2(d.cpk.cpk) + '/km', ''], ['À provisionner', u.E(d.prov), '']];
        var pos = d.gapPct == null ? null : Math.max(4, Math.min(96, 50 - d.gapPct * 150));
        out.innerHTML = '<div class="hc-top"><span class="ico-tile">' + u.icon('car') + '</span><div><h3>' + ui.name(d) + '</h3><p class="muted small">' + ui.sub(d) + '</p></div></div>' +
          '<div class="hc-main">' + ui.ring(d.score, 112) + '<dl class="hc-rows">' + rows.map(function (r) { return '<div><dt>' + r[0] + '</dt><dd class="num ' + r[2] + '">' + r[1] + '</dd></div>'; }).join('') + '</dl></div>' +
          '<div class="hc-verdict"><span class="pill big ' + vd.tone + '">' + vd.label + '</span><span class="muted small">' + esc(d.text) + '</span></div>' +
          (pos == null ? '' : '<div class="gauge"><span class="tiny muted">Position du prix par rapport à la cote</span><div class="g-track"><i class="g-tick"></i><i class="g-dot ' + tone + '" data-pos="' + pos.toFixed(1) + '"></i></div><div class="g-lab"><span>Sous la cote</span><b>Cote</b><span>Au-dessus</span></div></div>');
      }
      function gaugeIn() { var g = $('.g-dot', out); if (g) requestAnimationFrame(function () { requestAnimationFrame(function () { g.style.left = g.dataset.pos + '%'; }); }); }
      function play(i) {
        cur = i; fill(i);
        timers.forEach(clearTimeout); timers = [];
        demo.classList.remove('fin'); steps.forEach(function (s) { s.classList.remove('on', 'done'); });
        if (reduce) { steps.forEach(function (s) { s.classList.add('done'); }); demo.classList.add('fin'); gaugeIn(); return; }
        steps.forEach(function (s, k) {
          timers.push(setTimeout(function () { if (k) steps[k - 1].classList.replace('on', 'done'); s.classList.add('on'); }, 250 + k * 750));
        });
        timers.push(setTimeout(function () { steps[3].classList.replace('on', 'done'); demo.classList.add('fin'); gaugeIn(); }, 250 + 4 * 750));
        timers.push(setTimeout(function () { next(); }, 250 + 4 * 750 + 6500));
      }
      function next() { if (auto && visible && !document.hidden) play((cur + 1) % demos.length); else timers.push(setTimeout(next, 2000)); }
      chips.addEventListener('click', function (e) { var b = e.target.closest('[data-i]'); if (b) { auto = false; play(+b.dataset.i); } });
      if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { visible = en[0].isIntersecting; }, { threshold: .15 }).observe(demo);
      play(0);

      /* ---------- aperçus des deux modes ---------- */
      var d0 = demos[0], tr = function (good, up) { return '<span class="m-tr ' + (good ? 'good' : 'bad') + (up ? ' up' : '') + '">' + u.icon('arrow') + '</span>'; };
      var mrow = function (ico, name, val, tone, good, up) { return '<div class="m-row"><span class="m-tile">' + u.icon(ico) + '</span><span class="m-name">' + name + '</span><b class="num m-price ' + tone + '">' + val + '</b>' + tr(good, up) + '</div>'; };
      if ($('#mock-link')) $('#mock-link').innerHTML = mrow('car', ui.name(d0) + (d0.v.year ? ' · ' + d0.v.year : ''), u.E(d0.v.price), '', true, true) +
        (d0.gapEur == null ? '' : mrow('gauge', 'Écart à la cote', u.signed(d0.gapEur), d0.gapEur < 0 ? 'good' : 'bad', d0.gapEur < 0, false)) +
        mrow('euro', 'Gain net estimé à la revente', u.signed(d0.margin.margin), d0.margin.margin > 0 ? 'good' : 'bad', d0.margin.margin > 0, d0.margin.margin > 0);
      if ($('#mock-res')) $('#mock-res').innerHTML = demos.slice().sort(function (a, b) { return b.score - a.score; }).map(function (d) {
        return '<div class="m-row res"><span class="m-tile">' + u.icon('car') + '</span><span class="m-name"><b>' + ui.name(d) + (d.v.year ? ' · ' + d.v.year : '') + '</b><small>' + ui.sub(d) + '</small></span><b class="num m-price">' + u.E(d.v.price) + '</b><span class="score ' + u.tone(d.score) + '">' + d.score + '</span></div>';
      }).join('');

      /* ---------- outils ---------- */
      if ($('#site-tools')) $('#site-tools').innerHTML = AS.TOOLS.map(function (t) {
        var tone = t.tier === 'free' ? 'free' : t.tier === 'pro' ? 'pro' : '';
        return '<button class="tool" type="button" data-auth="signup" aria-label="' + esc(t.name) + ' : créer un compte"><span class="tool-top"><span class="tool-ico">' + u.icon(t.icon) + '</span><span class="tool-tag ' + tone + '">' + esc(t.tag) + '</span></span>' +
          '<span class="tool-bot"><span class="tool-txt"><b>' + esc(t.name) + '</b><small>' + esc(t.desc) + '</small></span><span class="tool-go" aria-hidden="true">' + u.icon('arrow') + '</span></span></button>';
      }).join('');
      if ($('#site-tools')) $('#site-tools').addEventListener('pointermove', function (e) {
        var c = e.target.closest('.tool'); if (!c) return;
        var r = c.getBoundingClientRect(); c.style.setProperty('--mx', (e.clientX - r.left) + 'px'); c.style.setProperty('--my', (e.clientY - r.top) + 'px');
      });

      /* ---------- tableau de bord : graphique ---------- */
      var stage = $('#site-peak');
      if (stage && AS.PeakChart) {
        var sample = { Jour: [180, 180, 420, 420, 560, 740, 740, 1180, 1180, 1420, 1760, 1760, 2240, 2610], Mois: [0, 420, 780, 1240, 1500, 2100, 2650, 3400, 4300, 5100, 6200, 7450], 'Année': [1200, 3900, 7400, 11800, 17450] };
        var lab = { Jour: sample.Jour.map(function (_, i) { return 'J-' + (13 - i); }), Mois: ['déc.', 'janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.'], 'Année': ['2022', '2023', '2024', '2025', '2026'] };
        var cur2 = 'Mois', w = Math.max(240, Math.min(400, stage.clientWidth || 360));
        var ch = AS.PeakChart(stage, { accent: '#7f93b8', filterExtra: 'brightness(1.1) contrast(1.06)', width: w, data: sample[cur2], labels: lab[cur2], value: 7450, valueSuffix: '€', title: 'Gain net estimé', caption: 'Exemple de gain net cumulé', updatedText: 'Exemple', periods: ['Jour', 'Mois', 'Année'], period: cur2, formatValue: function (v) { return u.E(v); },
          onPeriodChange: function (p) { var last = sample[p][sample[p].length - 1]; ch.update({ data: sample[p], labels: lab[p], value: last, period: p }); } });
      }

      /* ---------- score interactif ---------- */
      var lab = $('#score-lab'), labI = 0;
      lab.innerHTML = '<div class="sl-chips" id="sl-chips"></div><div class="sb" id="sb"><i class="sb-seg bad"></i><i class="sb-seg warn"></i><i class="sb-seg good"></i><span class="sb-mark" id="sb-mark"><b id="sb-val"></b><i></i></span></div>' +
        '<div class="sb-lab" id="sb-lab"><div class="bad"><b>À éviter</b><small>0 à 49</small></div><div class="warn"><b>À négocier</b><small>50 à 79</small></div><div class="good"><b>À saisir</b><small>80 à 100</small></div></div>' +
        '<div class="sl-line" id="sl-line"></div><div class="sl-w" id="sl-w"></div>';
      $('#sl-chips').innerHTML = '<span class="muted small">Exemples</span>' + demos.map(function (d, k) { return '<button class="chip" type="button" data-k="' + k + '" aria-pressed="false">' + esc(AS.vehicleName(d.v)) + ' <span class="mono">' + d.score + '</span></button>'; }).join('');
      function paintLab(k) {
        var d = demos[k], band = d.score >= 80 ? 2 : d.score >= 50 ? 1 : 0;
        $$('#sl-chips .chip').forEach(function (c) { c.setAttribute('aria-pressed', String(+c.dataset.k === k)); });
        $$('#sb .sb-seg').forEach(function (s, n) { s.classList.toggle('on', n === band); });
        $$('#sb-lab>div').forEach(function (s, n) { s.classList.toggle('on', n === band); });
        $('#sb-val').textContent = d.score; $('#sb-mark').style.left = d.score + '%';
        $('#sl-line').innerHTML = '<b>' + esc(AS.vehicleName(d.v)) + (d.v.year ? ' · ' + d.v.year : '') + '</b><span class="muted">' + u.E(d.v.price) + (d.val ? ' pour une cote de ' + u.E(d.val.cote) : '') + '</span>';
        $('#sl-w').innerHTML = AS.WEIGHTS.map(function (w) { var s = d.subs[w.id]; return '<div><div class="wrow-h"><span>' + esc(w.label) + '</span><b class="num">' + s + '</b></div><div class="meter"><i style="width:0" data-w="' + s + '"></i></div></div>'; }).join('') +
          '<div><div class="wrow-h"><span>Signaux d’alerte</span><b class="num ' + (d.malus ? 'bad' : 'good') + '">' + (d.malus ? '−' + d.malus : '0') + '</b></div><div class="meter"><i style="width:0;background:var(--bad)" data-w="' + Math.min(100, d.malus / AS.MALUS_MAX * 100) + '"></i></div></div>';
        requestAnimationFrame(function () { requestAnimationFrame(function () { $$('#sl-w .meter i').forEach(function (m) { m.style.width = m.dataset.w + '%'; }); }); });
      }
      $('#sl-chips').addEventListener('click', function (e) { var b = e.target.closest('[data-k]'); if (b) paintLab(+b.dataset.k); });
      $('#sb-mark').style.left = '0%'; paintLab(0);

      /* ---------- signaux d'alerte : texte d'annonce annoté ---------- */
      var sd = AS.SIGNAL_DEMO;
      var text = sd.parts.map(function (p) { return p[1] ? '<mark class="hl-' + sd.notes[p[1] - 1][0] + '" data-n="' + p[1] + '">' + esc(p[0]) + '<sup>' + p[1] + '</sup></mark>' : esc(p[0]); }).join('');
      if ($('#signal-demo')) $('#signal-demo').innerHTML = '<article class="card panel ad-demo"><div class="row between">' + u.plate(sd.plate) + '<b class="num">' + u.E(sd.price) + '</b></div><h3>' + esc(sd.title) + '</h3><p class="muted small">' + esc(sd.meta) + '</p><p class="ad-text">' + text + '</p></article>' +
        '<ol class="notes">' + sd.notes.map(function (n, i) { return '<li class="card note ' + n[0] + '"><span class="note-n">' + String(i + 1).padStart(2, '0') + '</span><div><b>' + esc(n[1]) + '</b><p class="small muted">' + esc(n[2]) + '</p></div></li>'; }).join('') + '</ol>';

      /* ---------- tarifs ---------- */
      ui.plansWithToggle($('#plans'), 'site');
      $('#plans').addEventListener('click', function (e) {
        var b = e.target.closest('[data-plan-pick]'); if (!b) return;
        var id = b.dataset.planPick;
        if (id === 'acheteur' || id === 'pro') { u.ls('as_plan_intent', id); u.ls('as_bill_intent', AS.billing); }
        AS.auth.open('signup');
      });

      /* ---------- Pack Particulier (paiement unique) : connexion d'abord, puis Stripe ---------- */
      var packHost = $('#pack-site');
      if (packHost && ui.packCard) {
        packHost.innerHTML = ui.packCard('site');
        packHost.addEventListener('click', function (e) {
          if (!e.target.closest('[data-plan-pick]')) return;
          u.ls('as_plan_intent', 'pack'); u.ls('as_bill_intent', 'month');
          AS.auth.open('signup', 'Crée ton compte ou connecte-toi pour acheter le Pack Particulier : 10 analyses, paiement unique.');
        });
      }

      /* ---------- FAQ ---------- */
      $('#faq-list').innerHTML = AS.FAQ.map(function (f, i) { return '<details class="faq-item card"' + (i === 0 ? ' open' : '') + '><summary>' + esc(f[0]) + '<span class="faq-i">' + u.icon('plus') + '</span></summary><p class="muted">' + esc(f[1]) + '</p></details>'; }).join('');

      /* ---------- page de connexion : aperçu de valeur ---------- */
      var st = $('#ap-stage');
      if (st) st.innerHTML = [demos[0], demos[1]].map(function (d) {
        return '<div class="ap-res"><div><b>' + ui.name(d) + '</b><small>' + ui.sub(d) + '</small>' + (d.gapEur == null ? '' : '<div class="gain">' + u.signed(d.gapEur) + ' vs la cote</div>') + '</div><span class="score ' + u.tone(d.score) + '">' + d.score + '</span></div>';
      }).join('');

      /* ---------- apparition au défilement (une seule fois) ---------- */
      var vis = $$('[data-vis]');
      if ('IntersectionObserver' in window && !reduce) {
        var io = new IntersectionObserver(function (en) { en.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('vis'); io.unobserve(x.target); } }); }, { threshold: .3 });
        vis.forEach(function (n) { io.observe(n); });
      } else vis.forEach(function (n) { n.classList.add('vis'); });

      /* ---------- footer en rideau : le texte géant et le contenu se révèlent avec le défilement ---------- */
      var cf = $('#cf');
      if (cf) {
        var giant = $('.cf-giant', cf), cmain = $('.cf-main', cf), still = matchMedia('(max-width:640px),(max-height:620px)'), raf2 = 0;
        var clamp01 = function (x) { return Math.max(0, Math.min(1, x)); };
        function curtain() {
          raf2 = 0;
          if (still.matches || reduce) { giant.removeAttribute('style'); cmain.removeAttribute('style'); return; }
          var r = cf.getBoundingClientRect(), vh = innerHeight, p = clamp01((vh - r.top) / (vh * .9)), q = clamp01((vh * .6 - r.top) / (vh * .6));
          giant.style.opacity = p; giant.style.transform = 'translate(-50%,' + ((1 - p) * 10) + 'vh) scale(' + (.8 + .2 * p) + ')';
          cmain.style.opacity = q; cmain.style.transform = 'translateY(' + ((1 - q) * 40) + 'px)';
        }
        addEventListener('scroll', function () { if (!raf2) raf2 = requestAnimationFrame(curtain); }, { passive: true });
        addEventListener('resize', curtain); curtain();
        $('#cf-top').addEventListener('click', function () { scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); });
        if (!reduce && matchMedia('(hover: hover)').matches) $$('[data-mag]', cf).forEach(function (el) {
          el.addEventListener('mousemove', function (e) { var r = el.getBoundingClientRect(); el.style.transform = 'translate(' + ((e.clientX - r.left - r.width / 2) * .25) + 'px,' + ((e.clientY - r.top - r.height / 2) * .25) + 'px)'; });
          el.addEventListener('mouseleave', function () { el.style.transform = ''; });
        });
      }

      /* ---------- titre rotatif (toutes les 5 s) : fondu + glissement vertical, cadre pointeur à chaque phrase ---------- */
      var h1 = $('#hero-h1'), h1Lines = h1 ? $$('.h1-line', h1) : [], h1i = 0, h1Vis = true;
      if (h1Lines.length) {
        h1.classList.add('ready');
        var swapLine = function (n) {
          if (n === h1i) return;
          var a = h1Lines[h1i], b = h1Lines[n];
          a.classList.remove('is-on'); a.classList.add('is-out'); a.setAttribute('aria-hidden', 'true');
          b.classList.remove('is-out'); b.classList.add('is-on'); b.removeAttribute('aria-hidden');
          h1i = n; setTimeout(function () { a.classList.remove('is-out'); }, 800);
        };
        setTimeout(function () { h1Lines[0].classList.add('is-on'); }, reduce ? 0 : 250);
        if (!reduce) {
          if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { h1Vis = en[0].isIntersecting; }).observe(h1);
          (function loop() { setTimeout(function () { if (!document.hidden && h1Vis) swapLine((h1i + 1) % h1Lines.length); loop(); }, 5000); })();
        }
      }

      /* ---------- apparition au défilement : opacity + translateY, décalage entre éléments qui entrent ensemble ---------- */
      if ('IntersectionObserver' in window && !reduce) {
        var SR = '.blk-head>*,.sec-head>*,.tools-head>*,.aud-card,.sec-sub,.stepper .st,.modes .mode,.aud-card,#site-tools .tool,.two>*,.score-lab,#signal-demo>*,.bill-wrap,#plans .plan,.stripe-line,.pack-card,.ent-band,.faq-item,.final-in>*';
        var srEls = $$(SR, $('main')).filter(function (el) { return !el.closest('.hero'); });
        var srIO = new IntersectionObserver(function (en) {
          var k = 0;
          en.forEach(function (x) {
            if (!x.isIntersecting) return;
            var el = x.target, d = Math.min(k++, 6) * 80;
            srIO.unobserve(el); el.style.transitionDelay = d + 'ms'; el.classList.add('sr-in');
            setTimeout(function () { el.removeAttribute('data-sr'); el.classList.remove('sr-in'); el.style.transitionDelay = ''; }, 900 + d);
          });
        }, { threshold: .12, rootMargin: '0px 0px -6% 0px' });
        srEls.forEach(function (el) { el.setAttribute('data-sr', ''); srIO.observe(el); });
      }
    },
  };
})(window.AS);
