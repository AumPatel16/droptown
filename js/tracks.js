/* The soundtracks. Every one is original, made in code, and has two moods: calm for the turns, tense for the vote.
 * level: [calm, tense] makes them equally loud, with the vote about 4 dB lower because people are talking then.
 * A track schedules one bar at a time: play(k, i, mode), where k is a small band (below) and i counts bars. */
(function (root) {
  'use strict';
  var S = root.Sound;
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  // The band. Times are in beats from the start of the bar. m = MIDI note number.
  function band(c, out, wet, t, beat, level) {
    function h(b, o) { o.v *= level; o.at = t + b * beat; o.wet = wet; S.hit(c, out, o); }
    var k = {
      len: beat,
      bass: function (b, m, d, v) { h(b, { f: hz(m), d: d * beat, v: v || .18, type: 'triangle', lp: 900 }); h(b, { f: hz(m + 12), d: d * beat * .7, v: (v || .18) * .22, type: 'sawtooth', lp: 700 }); },
      pluck: function (b, m, d, v, o) { h(b, Object.assign({ f: hz(m), d: d * beat, v: v || .05, type: 'triangle', lp: 2600 }, o)); },
      stab: function (b, ms, d, v, o) { ms.forEach(function (m, i) { h(b + i * .012, Object.assign({ f: hz(m), d: d * beat, v: v || .035, type: 'triangle', lp: 2200 }, o)); }); },
      pad: function (b, ms, d, v, lp) { ms.forEach(function (m) { [.996, 1.004].forEach(function (q) { h(b, { f: hz(m) * q, d: d * beat, v: v || .02, a: Math.min(.7, d * beat * .3), type: 'sawtooth', lp: lp || 1300 }); }); }); },
      horn: function (b, m, d, v) { [.997, 1.003].forEach(function (q) { h(b, { f: hz(m) * q, d: d * beat * 1.15, v: v || .05, a: .05, type: 'sawtooth', lp: 1900, sweep: 900, rev: .25 }); }); },
      reed: function (b, m, d, v) { h(b, { f: hz(m), d: d * beat * 1.1, v: v || .05, a: .015, type: 'square', lp: 1700, rev: .15 }); },
      twang: function (b, m, d, v) { h(b, { f: hz(m), d: Math.max(.35, d * beat * 1.2), v: v || .09, type: 'sawtooth', lp: 2600, sweep: 600, rev: .35 }); h(b, { f: hz(m) * 1.004, d: Math.max(.3, d * beat), v: (v || .09) * .5, type: 'square', lp: 1500, sweep: 500 }); },
      pan: function (b, m, d, v) { h(b, { f: hz(m), d: Math.max(.3, d * beat * 1.1), v: v || .1, rev: .2 }); h(b, { f: hz(m) * 2.002, d: Math.max(.2, d * beat * .6), v: (v || .1) * .5 }); h(b, { f: hz(m) * 3.01, d: .09, v: (v || .1) * .3 }); },
      bell: function (b, m, d, v, rev) { h(b, { f: hz(m), d: d * beat, v: v || .05, rev: rev }); h(b, { f: hz(m) * 3.01, d: d * beat * .3, v: (v || .05) * .3 }); },
      chip: function (b, m, d, v) { h(b, { f: hz(m), d: d * beat, v: v || .035, type: 'square', lp: 6000 }); },
      kick: function (b, v) { h(b, { f: 150, to: 46, d: .2, v: v || .3 }); h(b, { n: 1, d: .02, v: (v || .3) * .35, lp: 2200 }); },
      snare: function (b, v) { h(b, { n: 1, d: .13, v: v || .12, bp: 1900, q: .6 }); h(b, { f: 200, to: 150, d: .08, v: (v || .12) * .6, type: 'triangle' }); },
      hat: function (b, v, d) { h(b, { n: 1, d: d || .035, v: v || .03, hp: 7000 }); },
      shake: function (b, v) { h(b, { n: 1, d: .07, v: v || .03, hp: 5200, a: .025 }); },
      drum: function (b, m, v) { h(b, { f: hz(m) * 1.25, to: hz(m), d: .16, v: v || .16, type: 'triangle' }); h(b, { n: 1, d: .02, v: (v || .16) * .5, bp: 1500 }); },
      boom: function (b, v) { h(b, { f: 98, to: 55, d: .5, v: v || .3, type: 'triangle', rev: .3 }); h(b, { n: 1, d: .12, v: (v || .3) * .8, bp: 420, rev: .3 }); },
      wood: function (b, v) { h(b, { f: 1750, d: .045, v: v || .07 }); }
    };
    return k;
  }
  function tune(k, voice, bar, up, v) { bar.forEach(function (n) { k[voice](n[0], n[1] + (up || 0), n[2], v); }); }
  function beats(list, fn) { list.forEach(function (b) { fn(b); }); }
  var W = .64; // where the second half of a swung beat falls

  var T = S.tracks = [
    { id: 'lounge', name: 'Sky Lounge', text: 'Lazy jazz. The original.', bpm: 92, own: true },

    { id: 'swing', name: 'Casino Swing', text: 'Fast, cheeky, 1930s', bpm: 138, level: [0.74, 0.39],
      chords: [[38, [53, 57, 59, 62]], [38, [53, 57, 59, 62]], [43, [55, 58, 62, 64]], [45, [55, 61, 64]], [38, [53, 57, 59, 62]], [46, [56, 62, 65]], [40, [56, 58, 62]], [38, [53, 57, 59, 62]]],
      lead: [[[0, 74, .5], [W, 77, .3], [1, 81, .9], [2 + W, 80, .3], [3, 81, .8]], [[W, 77, .3], [1, 74, .9], [2, 69, 1.5]], [[0, 79, .5], [W, 82, .3], [1, 82, .5], [1 + W, 79, .3], [2, 76, .9], [3, 74, .6]], [[0, 73, .5], [W, 76, .3], [1, 79, .9], [2 + W, 76, .3], [3, 73, .8]],
        [[0, 74, .5], [W, 77, .3], [1, 81, .5], [1 + W, 86, 1], [3, 81, .6]], [[0, 82, 1.2], [1 + W, 80, .3], [2, 77, 1], [3 + W, 74, .3]], [[0, 76, .5], [W, 74, .3], [1, 70, .6], [2, 73, .5], [2 + W, 76, .3], [3, 79, .8]], [[0, 77, .5], [W, 76, .3], [1, 74, 1.7]]],
      play: function (k, i, mode) {
        if (mode === 'tense') { // the bass line slides down and the band whispers
          var low = [38, 37, 36, 35, 34, 33, 34, 33], r = low[i % 8]; beats([0, 1, 2, 3], function (b) { k.bass(b, r + (b === 2 ? 12 : 0), .45, .2); k.hat(b + W, .03); }); k.stab(1, [53, 57, 62], .16, .05); k.stab(2 + W, [53, 57, 62], .16, .05); k.kick(0, .3); k.kick(2, .22); k.snare(3 + W, .08);
          if (i % 4 === 3) beats([2, 2.33, 2.66, 3, 3.33], function (b) { k.drum(b, 45, .13); }); if (i % 2) k.reed(0, i % 4 === 1 ? 69 : 68, 1.4, .035); return;
        }
        var C = this.chords[i % 8], pass = (i >> 3) % 4; k.bass(0, C[0], .5, .2); k.bass(2, i % 8 === 6 ? 45 : C[0] + (C[0] === 40 ? 6 : 7), .5, .17); var ch = i % 8 === 6 ? [C[1], [55, 61, 64]] : [C[1], C[1]];
        k.stab(1, ch[0], .2, .05); k.stab(3, ch[1], .2, .05); beats([0, 1, 2, 3], function (b) { k.kick(b, b % 2 ? .12 : .24); k.hat(b + W, .035); }); k.snare(1, .06); k.snare(3, .06);
        if (pass === 0 || pass === 2) tune(k, pass ? 'horn' : 'reed', this.lead[i % 8], 0, pass ? .038 : .05); else if (i % 2) k.stab(2 + W, ch[1].map(function (m) { return m + 12; }), .25, .03, { type: 'sawtooth' });
      } },

    { id: 'agent', name: 'Secret Agent', text: 'Sneaky guitar and bongos', bpm: 112, level: [0.79, 0.42],
      chords: [[40, [55, 59, 64, 66]], [40, [55, 59, 64, 66]], [45, [57, 60, 64, 71]], [40, [55, 59, 64, 66]], [48, [58, 60, 64, 67], 1], [47, [57, 59, 63, 66], 1], [40, [55, 59, 64, 66]], [47, [57, 59, 63, 66], 1]],
      lead: [[[0, 64, .9], [1.5, 67, .4], [2, 66, 1.6]], [[0, 64, .4], [.5, 62, .4], [1, 59, 2.4]], [[0, 69, .9], [1.5, 72, .4], [2, 71, 1.6]], [[0, 67, .4], [.5, 66, .4], [1, 64, 2.4]], [[0, 70, .9], [1.5, 67, .4], [2, 64, 1.6]], [[0, 69, .9], [1.5, 66, .4], [2, 63, 1.6]], [[0, 64, .4], [.5, 67, .4], [1, 71, .9], [2.5, 74, .4], [3, 73, .9]], [[0, 71, 2], [3, 63, .8]]],
      play: function (k, i, mode) {
        beats([0, .5, 1, 1.5, 2, 2.5, 3, 3.5], function (b) { k.hat(b, b % 1 ? .018 : .032); });
        if (mode === 'tense') {
          [40, 40, 41, 40, 40, 40, 43, 41].forEach(function (m, n) { k.bass(n / 2, m, .32, .2); }); k.kick(0, .3); k.kick(2, .3); beats([1.75, 3.25, 3.5, 3.75], function (b) { k.drum(b, 57, .13); }); k.wood(1, .05); k.wood(3, .05);
          if (i % 2 === 0) { k.horn(0, i % 4 ? 53 : 52, 3.6, .035); k.horn(0, i % 4 ? 59 : 58, 3.6, .03); } else k.twang(3, i % 4 === 1 ? 52 : 53, .9, .07); return;
        }
        var C = this.chords[i % 8], P = C[2] ? [0, null, 0, 4, null, 7, 10, 7] : [0, null, 0, 3, null, 5, 6, 5], pass = (i >> 3) % 4; P.forEach(function (x, n) { if (x !== null) k.bass(n / 2, C[0] + x - (C[0] > 46 ? 12 : 0), .4, .2); });
        k.stab(1.5, C[1], .3, .028); k.stab(3.5, C[1], .22, .024); k.kick(0, .24); k.kick(2.5, .18); k.snare(1, .05); k.snare(3, .05); beats([.75, 1.25, 2.25, 2.75, 3.25], function (b, n) { k.drum(b, b === 2.25 || b === .75 ? 57 : 62, .07); });
        if (pass !== 1) tune(k, pass === 3 ? 'bell' : 'twang', this.lead[i % 8], pass === 3 ? 12 : 0, pass === 3 ? .05 : .085);
      } },

    { id: 'island', name: 'Island Breeze', text: 'Steel drums and sunshine', bpm: 106, level: [0.70, 0.35],
      chords: [[41, [57, 60, 65]], [46, [58, 62, 65]], [48, [58, 60, 64]], [41, [57, 60, 65]], [50, [57, 62, 65]], [43, [58, 62, 67]], [48, [58, 60, 64]], [41, [57, 60, 65]]],
      lead: [[[0, 77, .7], [.75, 81, .7], [1.5, 84, .5], [2, 81, .9], [3, 77, .5], [3.5, 79, .5]], [[0, 82, .7], [.75, 81, .7], [1.5, 79, .5], [2, 77, 1.2], [3.5, 74, .4]], [[0, 76, .7], [.75, 79, .7], [1.5, 82, .5], [2, 79, .9], [3, 76, .9]], [[0, 77, 1.4], [2, 72, .4], [2.5, 77, .4], [3, 81, .9]],
        [[0, 86, .7], [.75, 84, .7], [1.5, 81, .5], [2, 77, .9], [3, 81, .9]], [[0, 82, .7], [.75, 81, .7], [1.5, 79, .5], [2, 74, .9], [3, 79, .9]], [[0, 84, .7], [.75, 82, .7], [1.5, 79, .5], [2, 76, .9], [3, 79, .4], [3.5, 76, .4]], [[0, 77, 2]]],
      play: function (k, i, mode) {
        for (var n = 0; n < 16; n++) k.shake(n / 4, n % 4 === 2 ? .034 : .016);
        if (mode === 'tense') { // the sun goes in: drums and a low pan
          beats([0, .75, 1.5, 2, 2.75, 3.5], function (b) { k.drum(b, b % 1.5 ? 50 : 45, .17); }); beats([1, 3], function (b) { k.drum(b, 62, .1); }); k.kick(0, .32); k.kick(2.5, .28); k.bass(0, 38, 1, .2); k.bass(1.5, 38, .4, .16); k.bass(2.5, i % 2 ? 37 : 39, .9, .2);
          k.pan(0, 62, .6, .06); k.pan(.75, 65, .6, .05); k.pan(1.5, i % 2 ? 61 : 63, .9, .06); if (i % 4 === 3) beats([3, 3.25, 3.5, 3.75], function (b) { k.drum(b, 65, .12); }); return;
        }
        var C = this.chords[i % 8], r = C[0] > 47 ? C[0] - 12 : C[0], pass = (i >> 3) % 4; k.bass(0, r, .9, .2); k.bass(1.5, r + 7, .6, .16); k.bass(3, r + 12, .7, .16); beats([.5, 1.5, 2.5, 3.5], function (b) { k.stab(b, C[1], .2, .036); });
        k.kick(0, .24); k.kick(2, .2); k.snare(1.5, .05); k.snare(3, .06); beats(i % 2 ? [1, 2] : [0, 1.5, 3], function (b) { k.wood(b, .045); });
        if (pass !== 2) tune(k, 'pan', this.lead[i % 8], pass === 1 ? -12 : 0, pass === 1 ? .1 : .085); else beats([0, .5, 1, 1.5, 2, 2.5, 3, 3.5], function (b) { k.bell(b, C[1][(b * 2 + (b > 1.5)) % 3] + 12, .5, .035); });
      } },

    { id: 'arcade', name: 'Arcade', text: '8-bit bleeps, full speed', bpm: 144, level: [0.54, 0.35],
      chords: [[48, [60, 64, 67, 72]], [43, [59, 62, 67, 71]], [45, [57, 60, 64, 69]], [41, [57, 60, 65, 69]], [48, [60, 64, 67, 72]], [43, [59, 62, 67, 71]], [41, [57, 60, 65, 69]], [43, [59, 62, 67, 71]]],
      dark: [[45, [57, 60, 64, 69]], [45, [57, 60, 64, 69]], [41, [53, 57, 60, 65]], [40, [56, 59, 64, 68]]],
      lead: [[[0, 76, .5], [.5, 79, .5], [1, 84, 1], [2.5, 83, .4], [3, 79, 1]], [[0, 74, .5], [.5, 79, .5], [1, 83, 1], [2.5, 81, .4], [3, 79, 1]], [[0, 72, .5], [.5, 76, .5], [1, 81, 1], [2.5, 79, .4], [3, 76, 1]], [[0, 77, 1], [1, 76, .5], [1.5, 74, .5], [2, 72, 1.5]],
        [[0, 76, .5], [.5, 79, .5], [1, 84, .5], [1.5, 88, 1], [3, 84, 1]], [[0, 86, 1], [1, 83, .5], [1.5, 79, .5], [2, 74, 1.5]], [[0, 81, .5], [.5, 77, .5], [1, 81, .5], [1.5, 84, 1], [3, 81, 1]], [[0, 83, .5], [.5, 79, .5], [1, 83, .5], [1.5, 86, 2]]],
      play: function (k, i, mode) {
        var tense = mode === 'tense', C = tense ? this.dark[i % 4] : this.chords[i % 8], pass = (i >> 3) % 4, n;
        for (n = 0; n < 16; n++) k.chip(n / 4, C[1][tense ? n % 3 : [0, 1, 2, 3, 2, 1][n % 6]] + 12, .16, .017);
        for (n = 0; n < 8; n++) k.pluck(n / 2, C[0] - 12 + (n % 2 ? 12 : 0) + 12 * (C[0] < 44), .36, .1, { type: 'square', lp: 700 });
        beats([0, 1, 2, 3], function (b) { k.kick(b, .26); k.hat(b + .5, .035); }); k.snare(1, .1); k.snare(3, .1);
        if (tense) { k.snare(3.5, .08); k.snare(3.75, .08); if (i % 2 === 0) { k.chip(0, C[1][3] + 12, .9, .04); k.chip(1.5, C[1][2] + 12, .4, .035); k.chip(2, C[1][3] + 13, 1.4, .035); } } else if (pass !== 2) tune(k, 'chip', this.lead[i % 8], pass === 3 ? -12 : 0, .042);
      } },

    { id: 'epic', name: 'Grand Adventure', text: 'Big film music', bpm: 100, level: [0.90, 0.50],
      chords: [[38, [57, 62, 66]], [37, [57, 61, 64]], [47, [59, 62, 66]], [43, [59, 62, 67]], [38, [57, 62, 66]], [40, [55, 59, 64]], [48, [55, 60, 64]], [45, [57, 61, 64]]],
      dark: [[38, [57, 62, 65]], [46, [58, 62, 65]], [43, [58, 62, 67]], [45, [57, 61, 64]]],
      lead: [[[0, 69, 1.5], [1.5, 74, .5], [2, 78, 2]], [[0, 76, 1.5], [1.5, 73, .5], [2, 69, 2]], [[0, 71, 1.5], [1.5, 74, .5], [2, 78, 1], [3, 81, 1]], [[0, 79, 3], [3, 78, .9]], [[0, 78, 1], [1, 76, .5], [1.5, 74, .5], [2, 69, 2]], [[0, 71, 1.5], [1.5, 76, .5], [2, 79, 2]], [[0, 79, 1], [1, 76, 1], [2, 72, 2]], [[0, 73, 1.5], [1.5, 76, .5], [2, 81, 2]]],
      play: function (k, i, mode) {
        var tense = mode === 'tense', C = tense ? this.dark[i % 4] : this.chords[i % 8], r = C[0], pass = (i >> 3) % 4, n;
        k.pad(0, C[1], 4.3, tense ? .017 : .02, tense ? 900 : 1500); k.bass(0, r, 1.8, .19); k.bass(2, r, 1.8, .16);
        if (tense) { for (n = 0; n < 16; n++) k.pluck(n / 4, r + (n % 8 === 6 ? 13 : 12), .22, n % 4 ? .055 : .09, { type: 'sawtooth', lp: 1000 }); beats([0, .75, 1.5, 2, 3, 3.5], function (b) { k.boom(b, b === 0 ? .34 : .2); }); if (i % 2) k.horn(0, C[1][1], 3.4, .035); return; }
        for (n = 0; n < 8; n++) k.pluck(n / 2, C[1][n % 3] + 12, .3, .034, { type: 'sawtooth', lp: 2400 }); k.boom(0, .28); k.boom(2.5, .16); beats([1, 1.5, 1.75, 3, 3.5], function (b) { k.snare(b, .035); });
        if (pass !== 1) tune(k, 'horn', this.lead[i % 8], pass === 3 ? 0 : -12, .055); if (pass === 3) tune(k, 'horn', this.lead[i % 8], -12, .035); if (i % 8 === 0) k.hat(0, .07, 1.2);
      } },

    { id: 'drift', name: 'Cloud Drift', text: 'Quiet, good for talking', bpm: 66, level: [0.98, 0.64],
      chords: [[36, [55, 59, 62, 64]], [45, [55, 59, 60, 64]], [41, [57, 60, 64, 67]], [43, [57, 60, 62, 65]]],
      play: function (k, i, mode) {
        if (mode === 'tense') { // a heartbeat under a cold chord
          var x = i % 2; k.pad(0, x ? [57, 60, 63] : [57, 60, 64], 4.4, .02, 800); k.bass(0, x ? 44 : 45, 3.6, .15); beats([0, .35, 2, 2.35], function (b) { k.boom(b, b % 1 ? .15 : .24); }); beats([1, 3], function (b) { k.bell(b, x ? 75 : 76, 1.8, .03, .5); }); return;
        }
        var C = this.chords[i % 4], seed = (i * 7919 + 31) % 97; k.pad(0, C[1], 4.6, .021, 1100); k.bass(0, C[0] < 40 ? C[0] + 12 : C[0], 3.8, .13); k.pad(0, [C[1][3] + 12], 4.6, .008, 2000);
        for (var n = 0; n < 8; n++) { seed = (seed * 31 + 17) % 97; if (seed % 5 < 2) continue; k.bell(n / 2, C[1][seed % 4] + 12 + (seed % 7 === 0 ? 12 : 0), 2, .042, .6); }
      } }
  ];

  // Schedules one bar of a track at time t and returns how long it lasts.
  S.trackBar = function (c, out, wet, tr, i, t, mode) {
    var beat = 60 / tr.bpm; if (tr.own) S.bar(c, out, i, t, mode); else tr.play(band(c, out, wet, t, beat, tr.level[mode === 'tense' ? 1 : 0]), i, mode); return beat * 4;
  };
  T.by = function (id) { return T.filter(function (x) { return x.id === id; })[0]; };
})(typeof globalThis !== 'undefined' ? globalThis : this);
