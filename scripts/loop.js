/* loop.js — a faithful in-browser port of packages/detectors/src/loop.ts:
   same normalisation, same (signature, resultHash) match key, same sliding-window rate condition.
   Observes only. Mutates nothing. */
(function () {
  'use strict';

  // ---- normalisation (ported from detectors/normalise.ts; stripTempPaths=false as the detector defaults)
  var VOLATILE = [
    [/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/g, '<UUID>'],
    [/\bcall_[0-9a-zA-Z_]{8,}\b/g, '<CALLID>'],
    [/\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?/g, '<TS>'],
    [/\b1[6-9]\d{11}\b/g, '<EPOCHMS>'],
    [/\/var\/folders\/\S+/g, '<VARFOLDERS>'],
    [/\btmp\.\w{4,}\b/g, 'tmp.<T>'],
    [/\b[0-9a-f]{16,}\b/g, '<HEX>']
  ];
  var META = { description: 1, justification: 1 };

  function normValue(v) {
    if (Array.isArray(v)) return v.map(normValue);
    if (v && typeof v === 'object') {
      var out = {}, keys = Object.keys(v).filter(function (k) { return !META[k]; }).sort();
      keys.forEach(function (k) { out[k] = normValue(v[k]); });
      return out;
    }
    if (typeof v === 'string') {
      var s = v;
      VOLATILE.forEach(function (p) { s = s.replace(p[0], p[1]); });
      return s;
    }
    return v;
  }
  function signature(name, args) {
    var a = args;
    if (typeof a === 'string') { try { a = JSON.parse(a); } catch (e) { /* keep raw */ } }
    return name + ' ' + JSON.stringify(normValue(a));
  }
  function resultHash(text) {
    // FNV-1a 32-bit ×2 → 16 hex, standing in for sha256[:16] (no SubtleCrypto needed on file://)
    var h1 = 0x811c9dc5, h2 = 0x01000193;
    for (var i = 0; i < text.length; i++) {
      var ch = text.charCodeAt(i);
      h1 ^= ch; h1 = (h1 + ((h1 << 1) + (h1 << 4) + (h1 << 7) + (h1 << 3) + (h1 << 24))) >>> 0;
      h2 ^= ch; h2 = (h2 + ((h2 << 1) + (h2 << 4) + (h2 << 6) + (h2 << 14) + (h2 << 24))) >>> 0;
    }
    return ('00000000' + h1.toString(16)).slice(-8) + ('00000000' + h2.toString(16)).slice(-8);
  }

  // ---- the detector
  function Detector(threshold, windowMs) {
    this.N = threshold; this.W = windowMs;
    this.seen = {};      // key -> { times: [], name, args, sample, firstSeq }
    this.alarm = null;
  }
  Detector.prototype.observe = function (ev) {
    var key = signature(ev.name, ev.args) + '\u0000' + resultHash(ev.result || '');
    var rec = this.seen[key];
    if (!rec) {
      rec = this.seen[key] = { times: [], name: ev.name, args: ev.args, sample: ev.result || '', firstSeq: ev.seq, hashes: {} };
    }
    rec.times.push(ev.t);
    if (ev.result != null) rec.hashes[resultHash(ev.result)] = 1;
    var n = rec.times.length;
    var inWindow = rec.times.filter(function (t) { return ev.t - t <= this.W; }, this).length;
    var dup = n > 1;
    var fired = false;
    if (!this.alarm && n >= 2 && inWindow >= this.N) {
      // the detector never alarms on a call with no observed result
      if (ev.result != null) {
        fired = true;
        var first = rec.times[rec.times.length - this.N];
        this.alarm = {
          name: ev.name, n: n, fireSeq: ev.seq, fireT: ev.t,
          burstMs: ev.t - first, totalAtFire: n
        };
      }
    }
    return { dup: dup, fired: fired, alarm: this.alarm };
  };

  // ---- scenarios (ev.t is virtual ms in the session)
  function pad(n, w) { return ('00000000' + n.toString(16)).slice(-w); }
  var SCENES = {
    thrash: function () {
      var ev = [], t = 0, seq = 1;
      var noise = ['git status --short', 'ls packages', 'read loop.ts', 'grep -n "window" src'];
      for (var i = 0; i < 6; i++) { ev.push({ seq: seq++, t: t, name: 'bash', args: { command: noise[i % noise.length] }, result: 'ok ' + i }); t += 9000 + i * 700; }
      var same = "  export const DEFAULT_THRESHOLD = 5\n  export const DEFAULT_WINDOW_MS = 10 * 60 * 1000\n";
      var total = 140;  // the real one ran 891; the point is made by 20
      for (var k = 0; k < total; k++) {
        ev.push({ seq: seq++, t: t, name: 'bash', args: { command: "sed -n '21,33p' packages/detectors/src/loop.ts" }, result: same });
        t += 11600; // ~11.6 s, the measured cadence
      }
      return ev;
    },
    poll: function () {
      var ev = [], t = 0, seq = 1;
      var work = ['edit loop.ts', 'run vitest', 'read README.md', 'edit normalise.ts', 'run tsc'];
      for (var i = 0; i < 34; i++) {
        ev.push({ seq: seq++, t: t, name: i % 3 === 2 ? 'bash' : 'edit', args: { cmd: work[i % work.length], i: i }, result: 'changed ' + i });
        t += 60000 + i * 2000;
        if (i % 5 === 4) {
          ev.push({ seq: seq++, t: t, name: 'list_agents', args: {}, result: '[{"id":"forge","status":"running"}]' });
          t += 400000; // ~7 min between polls: never reaches N inside the window
        }
      }
      return ev;
    },
    mixed: function () {
      var a = SCENES.thrash(), b = SCENES.poll();
      var out = [], t = 0;
      // interleave: work, then a burst, then work
      var ia = 0, ib = 0;
      for (var r = 0; r < 6; r++) {
        var takeB = r % 2 === 0 ? 10 : 3, takeA = r === 3 ? 28 : (r === 5 ? 40 : 2);
        for (var j = 0; j < takeB && ib < b.length; j++) { var x = b[ib++]; x.t = t; x.seq = out.length + 1; out.push(x); t += 30000; }
        for (var j2 = 0; j2 < takeA && ia < a.length; j2++) { var y = a[ia++]; y.t = t; y.seq = out.length + 1; out.push(y); t += (y.name === 'bash' && /sed/.test(JSON.stringify(y.args))) ? 11600 : 20000; }
      }
      return out;
    }
  };

  window.ObserverLoop = { Detector: Detector, SCENES: SCENES, signature: signature, resultHash: resultHash };
})();
