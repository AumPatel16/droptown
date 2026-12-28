/* All sound is made in code: the effects, the mixing desk, the volume controls and the first soundtrack. The others are in tracks.js. */
(function (root) {
  'use strict';
  var A = root.Sound = {}, ctx, fxBus, muBus, noiseBuf;

  function noise(c) { var b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0), s = 1; for (var i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823.5 - 1; } return b; }
  // The echo of a very large space, one per output.
  var rooms = typeof WeakMap === 'undefined' ? null : new WeakMap();
  function room(c, out) {
    var r = rooms && rooms.get(out); if (r) return r;
    var n = Math.floor(c.sampleRate * 2.2), b = c.createBuffer(2, n, c.sampleRate); for (var k = 0; k < 2; k++) for (var d = b.getChannelData(k), y = 0, i = 0; i < n; i++) { y += (rnd() * 2 - 1 - y) * .45; d[i] = y * Math.pow(1 - i / n, 3.2); }
    r = c.createConvolver(); r.buffer = b; r.connect(out); if (rooms) rooms.set(out, r); return r;
  }
  // One shaped tone or noise burst. o: f, to (glide), t (delay), d (length), v, type, a (attack), n (noise), lp/bp/hp filter
  function hit(c, out, o) {
    var t = (o.at !== undefined ? o.at : c.currentTime) + (o.t || 0), g = c.createGain(), src, d = o.d || .2;
    if (o.n) { src = c.createBufferSource(); src.buffer = noiseBuf && noiseBuf.sampleRate === c.sampleRate ? noiseBuf : (noiseBuf = noise(c)); src.loop = true; }
    else { src = c.createOscillator(); src.type = o.type || 'sine'; src.frequency.setValueAtTime(o.f, t); if (o.to) src.frequency.exponentialRampToValueAtTime(o.to, t + d); }
    var last = src;
    ['lp', 'hp', 'bp'].forEach(function (k) { if (o[k]) { var f = c.createBiquadFilter(); f.type = { lp: 'lowpass', hp: 'highpass', bp: 'bandpass' }[k]; f.frequency.setValueAtTime(o[k], t); if (o.sweep) f.frequency.exponentialRampToValueAtTime(o.sweep, t + d); f.Q.value = o.q || .8; last.connect(f); last = f; } });
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.v || .2, t + (o.a || .004)); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    last.connect(g); g.connect(out); if (o.rev) { var send = c.createGain(); send.gain.value = o.rev; g.connect(send); send.connect(room(c, o.wet || out)); }
    if (o.n) src.start(t, rnd() * 1.6); else src.start(t); src.stop(t + d + .03);
  }
  A.hit = hit;
  function bell(c, out, f, t, v, d) { hit(c, out, { f: f, at: t, d: d || .5, v: v, type: 'sine' }); hit(c, out, { f: f * 3.01, at: t, d: (d || .5) * .3, v: v * .35 }); }

  var rnd = Math.random;
  function crack(h, t, v, rev) { h({ n: 1, t: t, d: .03 + rnd() * .09, v: v, bp: 600 + rnd() * 2400, q: 1.6, rev: rev }); }
  function metal(h, t, f, v, d, rev) { [[1, 1], [1.007, .8], [2.76, .85], [2.79, .6], [5.4, .5], [8.93, .28]].forEach(function (p) { h({ f: f * p[0], t: t, d: d / Math.pow(p[0], .45), v: v * p[1], rev: rev }); }); }
  function brass(h, t, notes, d, v) { notes.forEach(function (f) { [.994, 1.006].forEach(function (k) { h({ f: f * k, t: t, d: d, v: v, a: Math.min(.05, d * .2), type: 'sawtooth', lp: 1700, sweep: 500, rev: .25 }); }); }); }

  var FX = {
    click: function (h) { h({ f: 620, to: 420, d: .06, v: .12, type: 'triangle' }); },
    dice: function (h) { [0, .11, .2, .36, .47, .66, .74, .9].forEach(function (t, i) { h({ n: 1, t: t + .18, d: .05, v: .5 - i * .045, bp: 1500 + (i * 577 % 900), q: 2 }); h({ f: 260 + (i * 71 % 120), t: t + .18, d: .06, v: .2 - i * .018, type: 'triangle' }); }); },
    coin: function (h) { h({ f: 1318, d: .08, v: .1, type: 'square', lp: 5000 }); h({ f: 1976, t: .07, d: .28, v: .1, type: 'square', lp: 5000 }); },
    lose: function (h) { h({ f: 420, to: 210, d: .25, v: .14, type: 'triangle' }); },
    hop: function (h) { h({ n: 1, d: .3, v: .13, bp: 500, sweep: 1500, a: .1 }); h({ f: 330, to: 520, d: .16, v: .05 }); },
    build: function (h) { h({ f: 150, to: 70, d: .22, v: .5 }); h({ n: 1, d: .07, v: .3, lp: 1600 }); h({ f: 784, t: .12, d: .35, v: .09 }); h({ f: 1175, t: .2, d: .45, v: .08 }); },
    shield: function (h) { [523, 659, 784, 1047].forEach(function (f, i) { h({ f: f, t: i * .07, d: .7, v: .08 }); }); },
    // ---- trouble. TV and laptop speakers cannot play deep bass, so these carry their weight in the middle range: grit, splinters, metal and a big room.
    drum: function (h) { for (var i = 0; i < 26; i++) { h({ n: 1, t: i * .055, d: .07, v: .25 + i * .03, bp: 900, q: 1 }); h({ f: 190, to: 120, t: i * .055, d: .06, v: .05 + i * .008, type: 'triangle' }); } },
    creak: function (h) { // rock groans, then cracks that come faster and faster
      for (var i = 0; i < 8; i++) { var f = 150 + rnd() * 110; h({ f: f, to: f * (.62 + rnd() * .2), t: i * .185, d: .24, v: .45 + i * .06, a: .05, type: 'sawtooth', bp: 620 + rnd() * 500, q: 3, rev: .25 }); }
      for (i = 0; i < 16; i++) crack(h, 1.5 * (1 - Math.pow(1 - i / 16, 1.7)), .5 + i * .07, .2);
      h({ n: 1, d: 1.6, v: 1.1, lp: 600, a: 1.3 });
    },
    snap: function (h) { // the chains go
      h({ n: 1, d: .16, v: 1.5, hp: 500, rev: .5 }); h({ n: 1, d: .45, v: 1.8, bp: 1100, q: .7, rev: .5 }); h({ f: 130, to: 45, d: .5, v: .55, type: 'square', lp: 900 });
      [0, .07, .16].forEach(function (t, i) { metal(h, t, 760 + i * 330, .26 - i * .05, .55, .4); }); for (var i = 0; i < 8; i++) crack(h, .05 + rnd() * .3, .8, .2);
    },
    fall: function (h) { // a long rush downwards with rubble breaking off
      h({ n: 1, d: 2.2, v: 1.3, bp: 1900, sweep: 260, q: .9, a: .2, rev: .2 }); h({ n: 1, d: 2.2, v: .9, lp: 700, a: .4 });
      [1, 1.06].forEach(function (k) { h({ f: 460 * k, to: 62 * k, d: 2.1, v: .22, a: .1, type: 'sawtooth', lp: 1500, rev: .3 }); });
      for (var i = 0; i < 30; i++) crack(h, rnd() * 1.9, .35 + rnd() * .5, .12);
    },
    splash: function (h) { // the crash: two hits, then debris raining down
      [[0, 1], [.2, .7]].forEach(function (b) {
        h({ n: 1, t: b[0], d: .4, v: 3 * b[1], hp: 350, rev: .8 }); h({ n: 1, t: b[0], d: 1.5, v: 4.2 * b[1], bp: 700, sweep: 260, q: .6, rev: .7 });
        h({ f: 120, to: 34, t: b[0], d: .9, v: .6 * b[1], type: 'square', lp: 800 }); h({ f: 62, to: 28, t: b[0], d: 1.1, v: .6 * b[1] });
      });
      h({ n: 1, t: .1, d: 2.4, v: 1.1, lp: 1300, sweep: 200, a: .05, rev: .4 }); for (var i = 0; i < 36; i++) { var t = .15 + Math.pow(rnd(), 1.5) * 2; crack(h, t, .95 * (1 - t / 2.6), .3); }
    },
    whistle: function (h) { h({ f: 2300, to: 520, d: .95, v: .2, a: .06, rev: .25 }); h({ f: 2330, to: 512, d: .95, v: .1, a: .06, type: 'triangle' }); h({ n: 1, d: .95, v: .5, bp: 2600, sweep: 700, q: 2, a: .5 }); }, // something heavy is coming down
    anvil: function (h) { // CLANG, a second bounce, cracked ground, then a dark chord
      metal(h, 0, 410, .42, 2.4, .5); h({ n: 1, d: .05, v: 1.6, hp: 1800 }); h({ n: 1, d: .4, v: 2, bp: 850, q: .7, rev: .5 }); h({ f: 150, to: 48, d: .4, v: .6, type: 'square', lp: 1000 });
      metal(h, .34, 436, .16, 1.1, .4); h({ n: 1, t: .34, d: .14, v: .7, bp: 1000 }); for (var i = 0; i < 14; i++) crack(h, .04 + rnd() * .7, .7, .25);
      brass(h, .62, [98, 138.6, 196], 1.5, .17);
    },
    boom: function (h) { h({ n: 1, d: .18, v: 2.2, hp: 300, rev: .7 }); h({ n: 1, d: 1.1, v: 2.4, bp: 650, sweep: 240, q: .6, rev: .7 }); h({ f: 150, to: 38, d: .7, v: .7, type: 'square', lp: 900 }); h({ f: 900, to: 2600, t: .12, d: 1, v: .1, a: .1, rev: .3 }); }, // the Cannon
    unveil: function (h) { h({ n: 1, d: .5, v: .9, bp: 700, sweep: 3600, q: 2, a: .4 }); brass(h, .42, [220, 277.2, 329.6, 440], 1.3, .15); metal(h, .42, 880, .12, 1.4, .5); }, // a secret character steps forward
    gust: function (h) { h({ n: 1, d: 1.3, v: .7, bp: 420, sweep: 1500, q: 2, a: .7 }); h({ n: 1, t: .2, d: 1.2, v: .4, bp: 900, sweep: 500, q: 4, a: .5 }); },
    thunder: function (h) {
      h({ n: 1, d: .1, v: 1.2, hp: 1100, rev: .5 }); h({ n: 1, t: .04, d: .3, v: 1.2, bp: 1900, sweep: 600, q: .7, rev: .6 }); for (var i = 0; i < 9; i++) crack(h, rnd() * .45, .9 - i * .05, .4);
      h({ n: 1, t: .1, d: 2.6, v: 1.1, lp: 1100, sweep: 180, a: .06, rev: .4 }); h({ n: 1, t: .7, d: 1.6, v: 1, bp: 420, q: .8, a: .3, rev: .4 });
    },
    danger: function (h) { brass(h, 0, [146.8, 155.6], .2, .19); brass(h, .26, [138.6, 146.8], .6, .21); }, // "uh-oh": a new district has turned red
    trouble: function (h) { brass(h, 0, [146.8, 207.7], .2, .2); brass(h, .24, [138.6, 196], .2, .2); brass(h, .5, [73.4, 130.8, 185], 1.9, .22); h({ n: 1, t: .5, d: .5, v: 1.1, bp: 500, rev: .5 }); }, // dun, dun, DUUUN
    doom: function (h) { [1, 1.51, 2.08, 2.92, 3.76, 5.1].forEach(function (k, i) { h({ f: 131 * k, d: 3 - i * .35, v: .2 - i * .023, rev: .5 }); }); h({ n: 1, d: .5, v: 1.1, bp: 600, rev: .6 }); brass(h, .1, [73.4, 110, 155.6], 2.1, .17); }, // a gong over low brass
    thief: function (h) { [523, 494, 466, 440, 415].forEach(function (f, i) { h({ f: f, t: i * .085, d: .12, v: .24, type: 'triangle' }); h({ f: f / 2, t: i * .085, d: .1, v: .12, type: 'square', lp: 1200 }); }); h({ n: 1, t: .46, d: .13, v: .8, bp: 2600, q: 2 }); [0, .05, .09, .15].forEach(function (t, i) { h({ f: 2100 + i * 390, t: .5 + t, d: .14, v: .1, type: 'square', lp: 6000 }); }); },
    clash: function (h) { [0, .2, .46].forEach(function (t, i) { metal(h, t, 1180 + i * 170, .2, .5 + i * .25, .35); h({ n: 1, t: t, d: .07, v: .8, hp: 2500 }); }); h({ n: 1, t: .4, d: .16, v: .5, bp: 3000, sweep: 5200, q: 3, a: .1 }); },
    stamp: function (h) { h({ n: 1, d: .16, v: 1.7, bp: 700, rev: .4 }); h({ f: 170, to: 55, d: .25, v: .6, type: 'square', lp: 900 }); brass(h, .2, [116.5, 164.8, 233], .9, .16); },
    bust: function (h) { [[311, 0], [294, .24], [277, .48]].forEach(function (n) { brass(h, n[1], [n[0]], .22, .3); }); h({ f: 262, to: 131, t: .72, d: 1, v: .3, type: 'sawtooth', lp: 1300, rev: .2 }); for (var i = 0; i < 12; i++) h({ f: 1800 + rnd() * 3800, t: rnd() * .3, d: .2 + rnd() * .25, v: .07 }); h({ n: 1, d: .25, v: .8, hp: 3000 }); },
    rubble: function (h) { h({ n: 1, d: .6, v: 1.4, bp: 900, q: .6, rev: .4 }); for (var i = 0; i < 26; i++) { var t = Math.pow(rnd(), 1.4) * 1.1; h({ n: 1, t: t, d: .04 + rnd() * .06, v: 1.1 - t * .6, bp: 900 + rnd() * 2600, q: 3, rev: .15 }); } for (i = 0; i < 7; i++) h({ f: 2300 + rnd() * 3000, t: .1 + rnd() * .5, d: .3, v: .05 }); },
    tick: function (h) { h({ f: 900, d: .05, v: .2, type: 'square', lp: 2500 }); },
    go: function (h) { h({ f: 880, d: .5, v: .22, type: 'square', lp: 3000 }); h({ f: 1320, d: .5, v: .14, type: 'square', lp: 3000 }); },
    right: function (h) { [523, 659, 784, 1047].forEach(function (f, i) { h({ f: f, t: i * .09, d: .4, v: .15, type: 'triangle' }); }); },
    wrong: function (h) { [311, 294, 277, 262].forEach(function (f, i) { h({ f: f, to: i === 3 ? 196 : f, t: i * .2, d: i === 3 ? .8 : .19, v: .16, type: 'sawtooth', lp: 1100 }); }); },
    banner: function (h) { [392, 523, 659].forEach(function (f, i) { h({ f: f, t: i * .08, d: .35, v: .1, type: 'triangle' }); }); },
    vote: function (h) { h({ f: 240, to: 110, d: .14, v: .35 }); h({ n: 1, d: .04, v: .3, bp: 1800 }); },
    win: function (h) { [[523,0],[523,.16],[523,.32],[698,.48],[880,.8],[784,1.02],[880,1.18],[1047,1.4]].forEach(function (n) { h({ f: n[0], t: n[1], d: n[1] > 1.3 ? 1.6 : .3, v: .16, type: 'square', lp: 2600 }); h({ f: n[0] / 2, t: n[1], d: .3, v: .14, type: 'triangle' }); }); }
  };
  A.names = Object.keys(FX);
  A.fxOn = function (c, out, name, at) { FX[name](function (o) { o.at = at; hit(c, out, o); }); };

  // ---------- score: 8-bar loop, 92 bpm, swung ----------
  var CH = [[41,[57,60,64,67]],[38,[57,60,65,69]],[43,[58,62,65,69]],[36,[58,64,67,70]],[45,[55,60,64,67]],[38,[54,60,63,69]],[43,[58,62,65,69]],[36,[58,62,64,69]]];
  var TENSE = [[38,[57,62,65]],[38,[57,62,65]],[34,[58,62,65]],[33,[57,61,64]]];
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  var BEAT = 60 / 92;
  A.barLength = BEAT * 4;
  // Schedules one bar at time t. The film uses the same function with an offline context.
  A.bar = function (c, out, i, t, mode) {
    var sw = BEAT * .62;
    if (mode === 'tense') {
      var h = TENSE[i % 4];
      for (var b = 0; b < 4; b++) { hit(c, out, { f: mtof(h[0]), at: t + b * BEAT, d: .3, v: .2, type: 'triangle' }); hit(c, out, { n: 1, at: t + b * BEAT, d: .03, v: .05, hp: 6000 }); hit(c, out, { n: 1, at: t + (b + .5) * BEAT, d: .02, v: .03, hp: 6000 }); }
      [0, 1.5, 3].forEach(function (b, k) { hit(c, out, { f: mtof(h[1][k % 3] + 12), at: t + b * BEAT, d: .5, v: .035, type: 'triangle' }); });
      return;
    }
    var C = CH[i % 8], seed = (i * 7919 + 13) % 97;
    [[0, 0], [1, 7], [2, 12], [3, 7]].forEach(function (n) { hit(c, out, { f: mtof(C[0] + n[1]), at: t + n[0] * BEAT, d: .42, v: n[0] % 2 ? .13 : .19, type: 'triangle', lp: 700 }); });
    for (b = 0; b < 4; b++) { hit(c, out, { n: 1, at: t + b * BEAT, d: b % 2 ? .11 : .05, v: b % 2 ? .055 : .025, hp: 5000 }); hit(c, out, { n: 1, at: t + b * BEAT + sw, d: .03, v: .022, hp: 7000 }); }
    [[0, 1.2], [sw + BEAT, .5]].forEach(function (s) { C[1].forEach(function (m, k) { hit(c, out, { f: mtof(m), at: t + s[0] + k * .012, d: s[1], v: .028, type: 'triangle', lp: 1800 }); }); });
    for (var k = 0; k < 8; k++) { seed = (seed * 31 + 17) % 97; if (seed % 5 < 2 || (i % 4 === 3 && k > 4)) continue; bell(c, out, mtof(C[1][seed % C[1].length] + 12 + (seed % 11 === 0 ? 12 : 0)), t + Math.floor(k / 2) * BEAT + (k % 2 ? sw : 0), .045, .55); }
  };

  // The mixing desk. The limiter only catches real peaks, so a crash stays much louder than the music.
  A.desk = function (c) {
    var lim = c.createDynamicsCompressor(), m = c.createGain(), fx = c.createGain(), mu = c.createGain(); lim.threshold.value = -7; lim.knee.value = 6; lim.ratio.value = 9; lim.attack.value = .002; lim.release.value = .16;
    m.gain.value = LOUD; fx.gain.value = .8; m.connect(lim);
    var half = c.createGain(), soft = c.createWaveShaper(), cv = new Float32Array(2049); half.gain.value = .5; // rounds off whatever still gets past, so nothing crackles
    for (var i = 0; i < cv.length; i++) { var u = (i / 1024 - 1) * 2, a = Math.abs(u); cv[i] = (u < 0 ? -1 : 1) * (a < .6 ? a : .6 + .36 * Math.tanh((a - .6) / .36)); }
    soft.curve = cv; lim.connect(half); half.connect(soft); soft.connect(c.destination); fx.connect(m); mu.connect(m); return { fx: fx, mu: mu };
  };
  var LOUD = 1.5, MUSIC = 1.3, QUIET = { creak: 5, snap: 3.5, whistle: 2.6, anvil: 2.2, thunder: 1.8, doom: 2.6, trouble: 2, rubble: 1.2, bust: 1.4, boom: 1.4, unveil: 1.6 }; // seconds the music steps back
  // ---------- what plays, and how loud. 70 is the level the game was mixed at, 0 is silent, 100 is about twice as strong. ----------
  var KEY = 'droptown.sound', next = 0, bar = 0, mode = 'calm', lane = null, now = null, timer;
  A.vol = { music: 70, fx: 70, video: 100 }; A.track = 'lounge';                       // a track's id, or 'mix' for a new one every round
  try { var kept = JSON.parse(localStorage.getItem(KEY)); if (kept) { ['music', 'fx', 'video'].forEach(function (k) { if (kept.vol && kept.vol[k] >= 0 && kept.vol[k] <= 100) A.vol[k] = Math.round(kept.vol[k]); }); if (typeof kept.track === 'string') A.track = kept.track; } } catch (e) {}
  function keep() { try { localStorage.setItem(KEY, JSON.stringify({ vol: A.vol, track: A.track })); } catch (e) {} }
  function curve(v) { return Math.pow(v / 70, 2); }
  function musicLevel() { return A.ducked ? 0 : MUSIC * curve(A.vol.music); }
  function glide(g, v, s) { var t = ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(v, t, s); }
  A.setVolume = function (what, v) {
    var was = A.vol[what]; A.vol[what] = Math.max(0, Math.min(100, Math.round(v))); keep(); if (!ctx) return;
    if (what === 'music') { if (!was && A.vol.music) { next = 0; fill(); } glide(muBus.gain, musicLevel(), .04); } if (what === 'fx') glide(fxBus.gain, .8 * curve(A.vol.fx), .02);
  };
  function pickNow() { var T = A.tracks; if (A.track !== 'mix') return T.by(A.track) || T[0]; var rest = T.filter(function (x) { return x !== now; }); return rest[Math.floor(rnd() * rest.length)]; }
  function begin() { // each track gets its own lane, so the old one can fade while the new one starts
    var tr = pickNow(); if (tr === now && lane) return; now = tr; if (!ctx) return; var old = lane, t = ctx.currentTime;
    if (old) { old.gain.setTargetAtTime(0, t, .12); setTimeout(function () { old.disconnect(); }, 1500); }
    lane = ctx.createGain(); lane.connect(muBus); bar = 0; next = t + (old ? .25 : .1); fill();
  }
  function fill() { if (!lane || ctx.state !== 'running') return; if (next < ctx.currentTime) next = ctx.currentTime + .1; while (next < ctx.currentTime + 1.1) { var on = A.vol.music > 0 && !A.ducked; next += on ? A.trackBar(ctx, lane, muBus, now, bar, next, mode) : 240 / now.bpm; bar++; } }
  A.setTrack = function (id) { A.track = id; keep(); begin(); };
  A.newRound = function () { if (A.track === 'mix') begin(); };
  A.playing = function () { return now ? now.id : null; };
  A.mode = function (m) { mode = m; };
  A.unlock = function () {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    var C = root.AudioContext || root.webkitAudioContext; if (!C) return;
    ctx = new C(); var desk = A.desk(ctx); fxBus = desk.fx; muBus = desk.mu; muBus.gain.value = 0; fxBus.gain.value = .8 * curve(A.vol.fx); room(ctx, fxBus); room(ctx, muBus); noiseBuf = noise(ctx);
    begin(); timer = setInterval(fill, 250); glide(muBus.gain, musicLevel(), .15);
  };
  // k stretches a sound so it keeps up with the game speed.
  A.play = function (n, k) {
    if (!ctx || !A.vol.fx || !FX[n]) return; k = k || 1; FX[n](function (o) { o.t = (o.t || 0) * k; if (k !== 1) { o.d = (o.d || .2) * k; o.a = (o.a || .004) * k; } hit(ctx, fxBus, o); });
    if (QUIET[n] && A.vol.music && !A.ducked) { var g = muBus.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(musicLevel() * .22, t, .06); g.setTargetAtTime(musicLevel(), t + QUIET[n] * k, .5); }
  };
  A.duck = function (on) { if (A.ducked && !on) next = 0; A.ducked = on; if (muBus) glide(muBus.gain, musicLevel(), .15); };
})(typeof globalThis !== 'undefined' ? globalThis : this);
