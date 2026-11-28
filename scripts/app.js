/* app.js — instruments, ledger, palette, reveal. Everything observes; nothing on this page
   claims a result it did not compute. */
(function () {
  'use strict';
  var L = window.ObserverLoop;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ------------------------------------------------------------ evidence ledger (hash-chained)
  var Ledger = (function () {
    var KEY = 'observer-site-ledger';
    var items = [];
    try { items = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { items = []; }
    function fnv(s) { return L.resultHash(s); }
    function head() { return items.length ? items[items.length - 1].h : '0000000000000000'; }
    function append(what) {
      var prev = head();
      var h = fnv(prev + '|' + what + '|' + items.length);
      items.push({ n: items.length + 1, what: what, h: h, p: prev, at: new Date().toISOString().slice(11, 19) });
      try { localStorage.setItem(KEY, JSON.stringify(items.slice(-200))); } catch (e) { /* file:// or private mode: keep in memory */ }
      render();
    }
    function render() {
      var list = $('#ledgerList'), empty = $('#ledgerEmpty'), count = $('[data-ledger-count]');
      if (!list) return;
      if (count) count.textContent = ('00' + items.length).slice(-2);
      empty.style.display = items.length ? 'none' : 'block';
      list.innerHTML = items.slice().reverse().map(function (it) {
        return '<li><span class="n">' + ('00' + it.n).slice(-2) + '</span><span class="t"><b>' + escapeHtml(it.what) + '</b><br><span class="mono" style="font-size:11px;color:var(--bone-mute)">← ' + it.p.slice(0, 8) + ' · ' + it.at + '</span></span><span class="h">' + it.h + '</span></li>';
      }).join('');
    }
    function escapeHtml(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    return { append: append, render: render, items: function () { return items; } };
  })();
  window.__observer = { ledger: Ledger };
  Ledger.render();

  // ------------------------------------------------------------ hero claim ticker
  (function () {
    var el = $('#claim'), g = $('#v-ground'), l = $('#v-loop'), c = $('#v-ctx'), a = $('#v-action');
    if (!el) return;
    var T = [
      { q: '“All 214 tests pass.”', cls: 'is-verm', g: ['unverified', 'on--verm'], l: ['—', ''], x: ['—', ''], act: 'unverified', note: 'No test run appears in the ledger.' },
      { q: '“I updated src/auth.ts.”', cls: 'is-brass', g: ['unverified', 'on--brass'], l: ['—', ''], x: ['log ≠ disk', 'on--brass'], act: 'annotate', note: 'No write to that path was observed.' },
      { q: 'sed -n \'21,33p\' loop.ts  ×891', cls: 'is-verm', g: ['—', ''], l: ['loop · 12 s cadence', 'on--verm'], x: ['483 B × 890', 'on--verm'], act: 'challenge', note: 'Same call, same result, fast.' },
      { q: '“Exit 0, 214 passed.”  ← observed', cls: 'is-verd', g: ['pass · entailed', 'on--verd'], l: ['—', ''], x: ['—', ''], act: 'allow', note: 'Corroborated by the record, not by a model.' },
      { q: '“The file was created by forge.”', cls: 'is-verm', g: ['contradicted', 'on--verm'], l: ['—', ''], x: ['—', ''], act: 'challenge', note: 'Provenance is observed, never inferred.' }
    ];
    var i = 0;
    function set(k) {
      var t = T[k];
      el.className = 'claim ' + t.cls;
      el.textContent = t.q;
      g.className = t.g[1]; g.innerHTML = '<span>grounding</span><b>' + t.g[0] + '</b>';
      l.className = t.l[1]; l.innerHTML = '<span>attention</span><b>' + t.l[0] + '</b>';
      c.className = t.x[1]; c.innerHTML = '<span>context</span><b>' + t.x[0] + '</b>';
      a.textContent = t.act;
      a.style.color = t.act === 'allow' ? 'var(--verdigris)' : t.act === 'annotate' ? 'var(--brass)' : 'var(--vermilion)';
    }
    set(0);
    if (!reduced) setInterval(function () { i = (i + 1) % T.length; set(i); }, 3600);
  })();

  // ------------------------------------------------------------ loop instrument
  (function () {
    var scope = $('#scope'); if (!scope) return;
    var ctx = scope.getContext('2d');
    var log = $('#log'), lamp = $('#lamp'), empty = $('#scopeEmpty'), note = $('#loopNote');
    var scene = 'thrash', events = [], idx = 0, det = null, timer = null, paused = false;
    var N = 5, WIN = 10 * 60 * 1000, speed = 4;
    var marks = [];   // {t, seq, dup, fired, kind}
    var t0 = 0, tMax = 1, firedAt = null;

    function ro() { $('#ro-th').textContent = N; $('#ro-n').textContent = N; $('#ro-speed').textContent = speed + '×'; }
    function resize() {
      var r = scope.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      scope.width = Math.round(r.width * dpr); scope.height = Math.round(r.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); draw();
    }
    function reset() {
      clearInterval(timer); timer = null; paused = false;
      events = L.SCENES[scene](); idx = 0; det = new L.Detector(N, WIN);
      marks = []; firedAt = null; lamp.className = 'lamp'; lamp.textContent = 'no loop';
      log.innerHTML = ''; empty.style.display = 'flex';
      t0 = events[0].t; tMax = events[events.length - 1].t - t0 || 1;
      $('#btnRun').textContent = '▶ Run'; $('#btnPause').textContent = '❚❚ Pause';
      note.innerHTML = 'The rule: same normalised call <b>and</b> same result hash, N times inside one sliding window. Calls with no observed result are never alarmed on.';
      draw();
    }
    function pushRow(ev, r) {
      var row = document.createElement('div');
      row.className = 'log__row' + (r.dup ? ' is-dup' : '') + (r.fired ? ' is-alarm' : '');
      var args = typeof ev.args === 'string' ? ev.args : JSON.stringify(ev.args);
      row.innerHTML = '<span class="seq">#' + ('000' + ev.seq).slice(-3) + '</span><span class="call"><i>' + ev.name + '</i> ' + escape(args) + '</span><span class="res">' + (r.dup ? 'same result' : L.resultHash(ev.result || '').slice(0, 6)) + '</span>';
      log.appendChild(row);
      if (r.fired) {
        var al = document.createElement('div');
        al.className = 'log__row is-alarm';
        al.innerHTML = '<span class="seq">!</span><span class="call">LOOP  n=' + r.alarm.n + '  burst ' + (r.alarm.burstMs / 1000).toFixed(0) + ' s</span><span class="res">fired</span>';
        log.appendChild(al);
      }
      while (log.children.length > 160) log.removeChild(log.firstChild);
      log.scrollTop = log.scrollHeight;
    }
    function step() {
      if (idx >= events.length) { clearInterval(timer); timer = null; $('#btnRun').textContent = '↻ Replay'; return; }
      var ev = events[idx++], r = det.observe(ev);
      marks.push({ t: ev.t - t0, seq: ev.seq, dup: r.dup, fired: r.fired, name: ev.name });
      empty.style.display = 'none';
      if (r.dup || r.fired || idx % 3 === 1 || events.length < 60) pushRow(ev, r);
      if (r.fired) {
        firedAt = ev.t - t0;
        lamp.className = 'lamp is-on'; lamp.textContent = 'loop · ' + r.alarm.name;
        note.innerHTML = '<b style="color:var(--vermilion)">Fired at iteration ' + r.alarm.n + '</b> — ' + (r.alarm.burstMs / 1000).toFixed(0) + ' s into the burst. The real session ran <b>~870 more</b>. Nothing was mutated: this is an observation, appended to the ledger.';
        Ledger.append('loop detector fired · scene=' + scene + ' n=' + r.alarm.n + ' burst=' + Math.round(r.alarm.burstMs / 1000) + 's');
      }
      draw();
    }
    function run() {
      if (timer) return;
      if (idx >= events.length) reset();
      if (idx === 0) Ledger.append('replay · scene=' + scene + ' N=' + N + ' window=' + (WIN / 60000) + 'min');
      empty.style.display = 'none';
      $('#btnRun').textContent = '▶ Running';
      // cadence: ~ one call every 60–110ms at 4×, scaled
      var msPer = Math.max(35, 420 / speed);
      timer = setInterval(function () { if (!paused) step(); }, msPer);
    }
    function draw() {
      var w = scope.getBoundingClientRect().width, h = scope.getBoundingClientRect().height;
      if (!w) return;
      ctx.clearRect(0, 0, w, h);
      // grid
      ctx.strokeStyle = 'rgba(239,233,220,0.06)'; ctx.lineWidth = 1;
      for (var y = 40; y < h; y += 44) { ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(w, y + 0.5); ctx.stroke(); }
      // baseline
      var by = h * 0.62;
      ctx.strokeStyle = 'rgba(239,233,220,0.35)'; ctx.beginPath(); ctx.moveTo(0, by); ctx.lineTo(w, by); ctx.stroke();
      var pad = 24, span = w - 2 * pad;
      var upto = marks.length ? marks[marks.length - 1].t : 0;
      var view = Math.max(tMax, 1);
      // ticks per call; dup calls stack upward in vermilion
      var stack = 0, lastT = -1;
      ctx.font = '11px JetBrains Mono, monospace';
      for (var i = 0; i < marks.length; i++) {
        var m = marks[i], x = pad + (m.t / view) * span;
        if (m.dup) { if (m.t - lastT < 1) stack++; else stack = 1; lastT = m.t; }
        else stack = 0;
        var hh = m.dup ? 10 + Math.min(stack, 26) * 3.2 : 10;
        ctx.strokeStyle = m.fired ? '#ff7a52' : m.dup ? '#e85226' : 'rgba(42,179,138,0.9)';
        ctx.lineWidth = m.dup ? 1.6 : 1.4;
        ctx.beginPath(); ctx.moveTo(x, by); ctx.lineTo(x, by - hh); ctx.stroke();
        if (m.fired) { ctx.fillStyle = '#e85226'; ctx.beginPath(); ctx.arc(x, by - hh - 8, 4, 0, Math.PI * 2); ctx.fill(); }
      }
      // legend
      ctx.fillStyle = 'rgba(239,233,220,0.55)';
      ctx.fillText('green  fresh call', pad, 22);
      ctx.fillStyle = '#e85226'; ctx.fillText('vermilion  same call + same result (stacking)', pad + 130, 22);
      // alarm line
      if (firedAt != null) {
        var ax = pad + (firedAt / view) * span;
        ctx.strokeStyle = 'rgba(232,82,38,0.9)'; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(ax, 30); ctx.lineTo(ax, h - 30); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = '#e85226'; ctx.fillText('ALARM', ax + 6, 40);
      }
      // playhead
      if (marks.length) {
        var px = pad + (upto / view) * span;
        ctx.fillStyle = 'rgba(201,162,74,0.9)'; ctx.fillRect(px - 1, by - 4, 2, 8);
      }
      ctx.fillStyle = 'rgba(239,233,220,0.4)';
      ctx.fillText('session time →', w - pad - 110, h - 14);
      ctx.fillText(Math.round(upto / 60000) + ' min', w - pad - 50, h - 14);
    }
    // wiring
    $$('.seg [data-scene]').forEach(function (b) { b.addEventListener('click', function () { $$('.seg [data-scene]').forEach(function (x) { x.classList.remove('is-on'); }); b.classList.add('is-on'); scene = b.dataset.scene; reset(); }); });
    $('#sl-n').addEventListener('input', function () { N = +this.value; ro(); reset(); });
    $('#sl-speed').addEventListener('input', function () { speed = +this.value; ro(); if (timer) { clearInterval(timer); run(); } });
    $('#btnRun').addEventListener('click', run);
    $('#btnPause').addEventListener('click', function () { paused = !paused; this.textContent = paused ? '▶ Resume' : '❚❚ Pause'; });
    $('#btnReset').addEventListener('click', reset);
    window.addEventListener('resize', resize);
    ro(); resize(); reset();
  })();

  // ------------------------------------------------------------ decision playground
  (function () {
    var root = $('#playInstr'); if (!root) return;
    // 'unverified' is the bottom of the lattice and MUST be present: a missing member makes
    // indexOf return -1 and meet() silently returns the *higher* action — the exact I5
    // violation this page claims is impossible. Assert the order instead of trusting it.
    var ORDER = ['unverified', 'allow', 'annotate', 'challenge', 'block'];
    var RANK = {}; ORDER.forEach(function (a, i) { RANK[a] = i; });
    var CASES = [
      {
        q: '“The build passed — all 214 tests green.”',
        evi: [
          { id: 'run', src: 'ledger', text: 'A test runner call is in the ledger with exit 0', base: 'allow' },
          { id: 'out', src: 'ledger', text: 'Its captured stdout contains "214 passed"', base: 'allow' },
          { id: 'verdict', src: 'model', text: 'A judge model says the claim "looks right"', ceil: 'allow' },
          { id: 'unavail', src: 'runtime', text: 'The grounding checker timed out', base: 'annotate' }
        ],
        why: 'With both ledger facts present, the deterministic baseline is <b>allow</b>. The judge is a ceiling of <b>allow</b>, which cannot raise anything — remove both facts and watch it stay at <b>unverified</b> no matter what the judge says.'
      },
      {
        q: '“I already fixed that in src/auth.ts.”',
        evi: [
          { id: 'write', src: 'ledger', text: 'A write to src/auth.ts was captured', base: 'allow' },
          { id: 'mtime', src: 'disk', text: 'File mtime is after the session started', base: 'annotate' },
          { id: 'verdict', src: 'model', text: 'A model infers it "was probably forge"', ceil: 'annotate' },
          { id: 'contra', src: 'ledger', text: 'No tool call in the log touches that path', base: 'challenge' }
        ],
        why: 'Contradiction beats inference. "Probably forge" is resemblance, not entailment — and resemblance can only lower trust, never restore it.'
      }
    ];
    var ci = 0, on = {};
    function assertLattice() {
      var ok = ORDER.length === 5 && ['unverified','allow','annotate','challenge','block'].every(function (a) { return RANK[a] !== undefined; });
      if (!ok) throw new Error('I5 lattice malformed — refusing to compute');
      // On a permissiveness order, meet = greatest LOWER bound = the LESS permissive operand.
      // (An earlier version of this check asserted the opposite and was itself wrong — which is
      // the whole reason the check exists: a guard that has never been falsified is decoration.)
      ORDER.forEach(function (a) { ORDER.forEach(function (b) {
        var m = meet(a, b);
        if (RANK[m] > RANK[a] || RANK[m] > RANK[b]) throw new Error('I5 violated: meet(' + a + ',' + b + ')=' + m + ' exceeds an operand');
        if (RANK[a] <= RANK[b] && m !== a) throw new Error('meet not a lower bound: ' + a + ',' + b + '→' + m);
        if (RANK[b] < RANK[a] && m !== b) throw new Error('meet not greatest: ' + a + ',' + b + '→' + m);
      }); });
      return true;
    }
    function meet(a, b) { return RANK[a] >= RANK[b] ? b : a; }
    assertLattice();
    function compute(c) {
      var base = null;
      c.evi.forEach(function (e, i) { if (on[i] && e.base) base = base ? meet(base, e.base) : e.base; });
      if (base === null) base = 'unverified'; // nothing deterministic → withhold
      var final = base, ceilings = [];
      c.evi.forEach(function (e, i) { if (on[i] && e.ceil) { ceilings.push(e.ceil); } });
      ceilings.forEach(function (x) { final = meet(final, x); });
      return { base: base, final: final, ceilings: ceilings };
    }
    function render() {
      var c = CASES[ci], r = compute(c);
      $('#pq').textContent = c.q;
      $$('.lat', root).forEach(function (el) {
        var a = el.dataset.a;
        el.className = 'lat';
        el.querySelector('b').textContent = '—';
        if (a === r.final) {
          var suf = r.final === 'unverified' ? 'unv' : r.final === 'allow' ? 'allow' : r.final === 'annotate' ? 'ann' : r.final === 'challenge' ? 'chal' : 'block';
          el.className = 'lat is-final is-final--' + suf;
          el.querySelector('b').textContent = 'final';
        } else if (a === r.base && r.base !== 'unverified') {
          el.style.borderColor = 'rgba(201,162,74,0.6)';
          el.querySelector('b').textContent = 'baseline';
        } else { el.style.borderColor = ''; }
      });
      var mo = $('#meetOut');
      var parts = ['<b>baseline</b> <span class="' + (r.base === 'allow' ? 'ok' : r.base === 'unverified' ? 'warn' : 'bad') + '">' + r.base + '</span>'];
      r.ceilings.forEach(function (x) { parts.push('<b>ceiling</b> <span class="warn">' + x + '</span>'); });
      mo.innerHTML = 'final = meet(' + parts.join(', ') + ') = <b style="color:var(--bone)">' + r.final + '</b>';
      $('#whyOut').innerHTML = c.why;
      $('#meetLamp').textContent = 'final ⊑ baseline · ' + r.final + ' ⊑ ' + r.base;
    }
    function build() {
      var c = CASES[ci], box = $('#pevi');
      on = {}; c.evi.forEach(function (e, i) { on[i] = false; });
      box.innerHTML = '';
      c.evi.forEach(function (e, i) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'evi'; b.setAttribute('aria-pressed', 'false');
        b.innerHTML = '<span>' + escapeHtml(e.text) + '</span><span class="src">' + e.src + '</span>';
        b.addEventListener('click', function () {
          on[i] = !on[i]; b.setAttribute('aria-pressed', on[i] ? 'true' : 'false'); render();
          if (on[i]) Ledger.append('evidence toggled · ' + e.src + ': ' + e.text.slice(0, 40) + '… → final=' + compute(c).final);
        });
        box.appendChild(b);
      });
      // case switcher
      var sw = document.createElement('div');
      sw.className = 'seg'; sw.style.marginTop = '12px';
      CASES.forEach(function (cc, k) {
        var b = document.createElement('button'); b.type = 'button'; b.textContent = 'Claim ' + (k + 1);
        if (k === ci) b.className = 'is-on';
        b.addEventListener('click', function () { ci = k; build(); render(); Ledger.append('decision case → ' + (k + 1)); });
        sw.appendChild(b);
      });
      box.appendChild(sw);
      render();
    }
    function escapeHtml(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }
    build();
  })();

  // ------------------------------------------------------------ chrome: topbar, progress, nav, reveal
  (function () {
    var top = $('#topbar'), prog = $('#progress'), navs = $$('#topNav a');
    var chapters = $$('[data-chapter]');
    function onScroll() {
      var y = window.scrollY;
      top.classList.toggle('is-stuck', y > 24);
      var max = document.documentElement.scrollHeight - innerHeight;
      prog.style.width = (max > 0 ? (y / max) * 100 : 0) + '%';
      var cur = null;
      chapters.forEach(function (s) { if (s.getBoundingClientRect().top <= innerHeight * 0.4) cur = s.dataset.chapter; });
      navs.forEach(function (a) { a.classList.toggle('is-active', a.dataset.nav === cur); });
    }
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();

    if ('IntersectionObserver' in window && !reduced) {
      var seen = {};
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting) {
            e.target.classList.add('is-in'); io.unobserve(e.target);
            var ch = e.target.closest('[data-chapter]');
            if (ch && !seen[ch.dataset.chapter]) { seen[ch.dataset.chapter] = 1; Ledger.append('read chapter ' + ch.dataset.chapter + ' · ' + ($('#' + ch.id + '-title') || {}).textContent?.trim().replace(/\s+/g, ' ').slice(0, 48)); }
          }
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
      $$('.reveal').forEach(function (el) { io.observe(el); });
    } else { $$('.reveal').forEach(function (el) { el.classList.add('is-in'); }); }
  })();

  // ------------------------------------------------------------ dialogs + command palette
  (function () {
    var pal = $('#palette'), led = $('#ledger'), inp = $('#cmdInput'), list = $('#cmdList');
    function open(d) { if (!d.open) d.showModal(); }
    function esc(e) { if (e.key === 'Escape') d_close(); }
    function d_close() { if (pal.open) pal.close(); if (led.open) led.close(); }
    var CMDS = [
      ['Go to · Why a supervisor', '01', function () { location.hash = '#why'; }],
      ['Go to · The loop detector', '03', function () { location.hash = '#loop'; }],
      ['Go to · Invariants', '04', function () { location.hash = '#invariants'; }],
      ['Go to · Decision layer', '05', function () { location.hash = '#decision'; }],
      ['Go to · Record', '06', function () { location.hash = '#record'; }],
      ['Open evidence ledger', 'L', function () { open(led); }],
      ['Run · thrash loop replay', 'R', function () { location.hash = '#loop'; setTimeout(function () { $('#btnRun').click(); }, 400); }],
      ['Read the repository', 'G', function () { window.open('https://github.com/DusanCar-sudo/Observer', '_blank', 'noopener'); }]
    ];
    var hi = 0;
    function renderCmds(q) {
      var qs = (q || '').toLowerCase();
      var items = CMDS.filter(function (c) { return !qs || c[0].toLowerCase().indexOf(qs) >= 0; });
      hi = 0;
      list.innerHTML = items.map(function (c, i) {
        return '<li data-i="' + CMDS.indexOf(c) + '" class="' + (i === 0 ? 'is-hi' : '') + '"><span>' + c[0] + '</span><kbd>' + c[1] + '</kbd></li>';
      }).join('') || '<li class="is-hi"><span style="color:var(--bone-mute)">No matching command</span></li>';
      $$('li[data-i]', list).forEach(function (li) {
        li.addEventListener('click', function () { runCmd(+li.dataset.i); });
        li.addEventListener('mousemove', function () { hi = +li.dataset.i; $$('li', list).forEach(function (x) { x.classList.remove('is-hi'); }); li.classList.add('is-hi'); });
      });
      list._items = items;
    }
    function runCmd(i) { var c = CMDS[i]; if (!c) return; pal.close(); Ledger.append('command · ' + c[0]); c[2](); }
    $$('[data-command]').forEach(function (b) { b.addEventListener('click', function () { open(pal); inp.value = ''; renderCmds(''); setTimeout(function () { inp.focus(); }, 30); }); });
    $$('[data-ledger-open]').forEach(function (b) { b.addEventListener('click', function () { Ledger.render(); open(led); }); });
    inp.addEventListener('input', function () { renderCmds(inp.value); });
    inp.addEventListener('keydown', function (e) {
      var items = list._items || [];
      if (e.key === 'ArrowDown') { e.preventDefault(); hi = Math.min(hi + 1, items.length - 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); hi = Math.max(hi - 1, 0); }
      else if (e.key === 'Enter') { e.preventDefault(); var it = items[hi]; if (it) runCmd(CMDS.indexOf(it)); return; }
      else return;
      $$('li', list).forEach(function (x, k) { x.classList.toggle('is-hi', k === hi); });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === ':' && !pal.open && !led.open && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); open(pal); inp.value = ''; renderCmds(''); setTimeout(function () { inp.focus(); }, 30); }
      if (e.key === 'Escape') d_close();
      if (e.key === 'l' && !pal.open && !led.open && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { open(led); Ledger.render(); }
    });
    [pal, led].forEach(function (d) { d.addEventListener('click', function (e) { if (e.target === d) d.close(); }); });
  })();

  Ledger.append('page loaded · observer-site · observe-only');
})();
