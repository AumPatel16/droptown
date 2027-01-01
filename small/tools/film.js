/* The small table's how-to-play film, played on the game's own 3D set. tools/film.py renders it frame by frame. */
(function () {
  'use strict';
  var W = World, D = Engine.DISTRICTS, FPS = 30, V = GL.V, C = ['#e4482f', '#2f7fd6', '#f2b41f', '#3fa65a'], L = ['M', 'D', 'P', 'S'], DARK = { 2: 1 };
  var F = window.FILM = { FPS: FPS };
  // Each spoken line, split where the caption changes.
  F.LINES = [
    ['Welcome to Droptown!', 'The city in the sky.', 'And it’s falling down.'],
    ['This is the small table game,', 'made for four or five players.', 'You each start with one house.', 'Your goal? Be the richest when the city lands.'],
    ['On your turn, you roll two dice.', 'One of them flies you around the city,', 'and the other one pays you.', 'You choose which is which.'],
    ['Then you do one thing where you land.', 'Build a house, and it pays you three coins', 'every time anyone visits.'],
    ['Or use the district’s power.', 'Steal. Duel. Gamble.', 'Every district is different,', 'and everyone else can bet on the duels.'],
    ['But here’s the catch: houses are heavy.', 'Each round, the storm,', 'and the two heaviest districts, are in danger.'],
    ['So you vote.', 'Argue. Bribe. Lie.', 'Then pick one on your phone, before the time runs out.', 'No pick? No vote.'],
    ['The loser falls.', 'Its houses are gone, and so is its power,', 'for the rest of the game.'],
    ['Now, your secret.', 'Everyone has a Home to save, and a Rival to sink.', 'Someone else might even share your Home.', 'But keep quiet!', 'If a player names your Home, you pay them.'],
    ['You also get a secret character,', 'with one special rule that only you have.', 'Reveal it at the perfect moment.'],
    ['And if your Home falls?', 'You get ten coins, and from then on, your vote counts twice.'],
    ['Six rounds, six drops,', 'and only one winner.', 'Good luck up there!']
  ];
  var GAP = [0.9, 1.1, 0.5, 0.6, 0.5, 0.6, 0.5, 1.3, 0.9, 0.7, 1.0, 0.8];
  var acts = [], els = [], sfx = [], next = 0, set = document.getElementById('set'), frame = 0;
  function at(t, fn) { acts.push({ t: t, fn: fn }); }
  function fx(t, n) { sfx.push([t, n]); }
  function clamp(x) { return Math.max(0, Math.min(1, x)); }
  function put(html, cls, t0, t1, o) { o = o || {}; var e = document.createElement('div'); e.className = cls; e.innerHTML = html; e.style.opacity = 0; set.appendChild(e); els.push(Object.assign({ e: e, a: t0, b: t1, cx: /cap|head|mid|big/.test(cls) }, o)); return e; }
  function pic(i) { return '<span class="pic" style="background-image:url(../media/d-' + D[i].id + '.jpg)"></span>'; }
  function chip(i) { return '<span class="chip" style="--c:' + C[i] + ';--ct:' + (DARK[i] ? '#142b38' : '#fff') + '">' + L[i] + '</span>'; }
  function pow(i, b, s) { return '<div class="pow">' + pic(i) + '<b>' + b + '</b><i>' + (s || D[i].name) + '</i></div>'; }
  var LOGO = 'DROPT'.split('').map(function (l) { return '<span>' + l + '</span>'; }).join('') + '<span class="o">O</span><span>W</span><span>N</span>';

  function GAPX(d) { return W.islandPoint(d)[0]; } function GAPZ(d) { return W.islandPoint(d)[2]; }

  F.prepare = function (marks) { // marks: for each line, [letter, second] pairs taken from the recording
    var dur = marks.map(function (m) { return m[m.length - 1][1]; });
    var c = [], t = 0; dur.forEach(function (d, i) { t += GAP[i]; c.push(t); t += d; }); F.cues = c; F.length = t + 2.2; F.frames = Math.round(F.length * FPS);
    // when the voice reaches a given letter of a line, and when a caption part or a word starts
    function when(i, n) { var m = marks[i], k = 1; while (k < m.length - 1 && m[k][0] <= n) k++; var a = m[k - 1], b = m[k]; return c[i] + a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (n - a[0]) / Math.max(1, b[0] - a[0]))); }
    function said(i, w) { return when(i, F.LINES[i].join(' ').indexOf(w)); }
    function word(i, k) { return when(i, k ? F.LINES[i].slice(0, k).join(' ').length + 1 : 0); }
    F.LINES.forEach(function (parts, i) { parts.forEach(function (p, k) { put(p, 'cap', word(i, k) - .05, k + 1 < parts.length ? word(i, k + 1) - .05 : c[i] + dur[i] + .35, { quick: 1 }); }); });

    W.init(document.getElementById('sky')); W.setMargins(.02, .02, .02, .11);
    var g = Engine.createGame({ seed: 4, places: 9, rounds: 6, players: C.map(function (x, i) { return { name: L[i], color: x }; }) });
    g.players.forEach(function (P, i) { P.pos = [4, 8, 1, 4][i]; });
    function reset(houses, storm) { g.districts.forEach(function (d) { d.houses = []; d.alive = true; }); (houses || []).forEach(function (h) { g.districts[h[0]].houses = h[1]; }); g.storm = storm === undefined ? null : storm; g.shield = null; W.sync(g); W.setDanger([]); W.setSpots({}); }

    // 0. the hook: the city, and a piece of it dropping
    at(0, function () { reset([[0, [0, 1]], [6, [3, 2]], [7, [1]], [5, [2, 0]], [3, [1]]]); W.setDay(3.9); W.shot({ eye: [-24, 4.2, 37], at: [0, 5.6, 0], fov: .66 }, 0); W.shot({ eye: [-14, 5, 28], at: [1.5, 5.2, 0], fov: .66 }, 6.5); });
    put(LOGO, 'big', .5, c[1] - .35); at(1, function () { W.fall(5); }); fx(1, 'creak'); fx(2.5, 'snap'); fx(2.85, 'fall'); fx(4.95, 'splash');
    // 1. the goal
    at(c[1] - .3, function () { reset(); W.setDay(1.2); W.shot('wide', 0); W.shot('board', 3.4); }); put('For 4 or 5 players', 'head', c[1], word(1, 2) - .25); fx(c[1], 'banner');
    [[4, 0], [8, 1], [1, 2], [7, 3]].forEach(function (h, i) { var w = word(1, 2) + .25 + i * .28; at(w, function () { W.addHouse(h[0], h[1]); }); fx(w, 'build'); }); put('Everybody starts with a house', 'head', word(1, 2), word(1, 3) - .15); put('Richest player wins', 'head', word(1, 3), c[2] - .3); fx(word(1, 3), 'banner');
    // 2. the dice
    var t2 = c[2]; at(t2 - .25, function () { W.shot({ eye: [0, 11.5, 11.4], at: [0, .2, .1], fov: .5 }, .8); W.pawnGlow(0); }); at(t2 + .25, function () { W.roll([5, 2], { at: [[-1.3, .1], [1.3, .1]] }); }); fx(t2 + .2, 'dice');
    var fly = word(2, 1) + .1, paid = word(2, 2) + .1, pick = word(2, 3);
    function die(html, cls, a, b, i) { put(html, 'tagx ' + cls, a, b, { at: function () { var q = W.dicePoint(i); return [q[0], q[1] + .75, q[2]]; } }); }
    die('Fly 5', '', fly, pick, 0); die('Earn 2', 'g', paid, pick, 1); die('Earn 5', 'g', pick, c[3] - .5, 0); die('Fly 2', '', pick, c[3] - .5, 1); fx(fly, 'hop'); fx(paid, 'coin'); fx(pick, 'click');
    // 3. land and build
    var t3 = c[3]; at(t3 - .5, function () { W.clearDice(); W.shot({ eye: [GAPX(6) * .85 + 3.2, 6.2, GAPZ(6) + 9.5], at: [GAPX(6), .7, GAPZ(6) + .4], fov: .46 }, 1.2); W.hop(0, [5, 6]); }); fx(t3 - .5, 'hop'); fx(t3 + .1, 'hop');
    var b = word(3, 1); at(b, function () { W.addHouse(6, 0); }); fx(b, 'build'); put('Build: 5 coins', 'tagx', b, b + 1.7, { at: function () { return W.islandPoint(6, 0, 2.15, 0); } });
    var v = word(3, 2) - .5; at(v - .4, function () { W.pawnGlow(-1); W.hop(3, [5, 6]); }); fx(v, 'hop'); put('+3 for you', 'tagx g', v + .8, c[4] - .2, { at: function () { return W.islandPoint(6, 0, 2.15, 0); } }); fx(v + .8, 'coin'); fx(v + 1, 'coin'); fx(v + 1.2, 'coin');
    // 4. powers
    var t4 = c[4]; put('', 'shade', t4 - .1, c[5] - .2, { plain: 1 }); 
    [[2, 'Steal', 'Thieves’ Den'], [6, 'Duel', 'Arena'], [0, 'Gamble', 'Casino']].forEach(function (q, i) { put(pow(q[0], q[1], q[2]), 'mid', said(4, q[1]) - .06, word(4, 2) + .1, { dx: (i - 1) * 42 }); fx(said(4, q[1]) - .06, 'vote'); });
    [2, 6, 0, 3, 4, 5, 7, 8, 9, 10, 11, 1].forEach(function (d, i) { put('<div class="pow" style="width:25rem">' + pic(d).replace('class="pic"', 'class="pic" style2') .replace('style="', 'style="height:17rem;') + '<b style="font-size:2.7rem;padding-bottom:1.6rem">' + D[d].power + '</b></div>', 'mid', word(4, 2) + .12 + i * .045, c[5] - .2, { dx: (i % 6 - 2.5) * 27, dy: i < 6 ? -13 : 14 }); }); fx(word(4, 2) + .15, 'banner');
    // 5. danger
    var t5 = c[5]; at(t5 - .3, function () { reset([[6, [0]], [1, [2]], [8, [3]]]); W.setDay(2.3); W.shot({ eye: [0, 22.4, 23.6], at: [0, -1, .9], fov: .66 }, 0); }); [[6, 1], [7, 2], [6, 2], [7, 1], [6, 3], [7, 0], [4, 1]].forEach(function (h, i) { at(t5 + i * .17, function () { W.addHouse(h[0], h[1]); }); fx(t5 + i * .17, 'build'); });
    var s5 = word(5, 1) - .25; at(s5, function () { W.moveStorm(3); W.shot({ eye: [0, 20.8, 24.6], at: [0, -1, .9], fov: .64 }, 3); }); fx(s5 + .9, 'thunder'); at(s5 + 1.1, function () { W.setDanger([3]); }); at(s5 + 2, function () { W.setDanger([3, 6, 7]); }); fx(s5 + 2, 'wrong');
    [[3, 'The storm', 1.1], [6, 'Weight 4', 2], [7, 'Weight 3', 2]].forEach(function (q) { put(q[1], 'tagx r', s5 + q[2], c[6] - .2, { at: function () { return W.islandPoint(q[0], q[0] === 3 ? -4.6 : 0, q[0] === 3 ? 1.2 : 3.4, 0); }, sc: .82 }); });
    // 6. the vote
    var t6 = c[6], e6 = c[7] - 1.15; put('', 'shade', t6 - .15, e6, { plain: 1 });
    [[3, 'Harbor'], [6, 'Arena'], [7, 'Foundry']].forEach(function (q, i) { put('<div class="pow" style="position:relative"><span class="num" style="position:absolute;left:1.6rem;top:1.6rem;width:8.4rem;height:8.4rem;border-radius:50%;background:#d9402a;color:#fff;font:700 5.6rem/8.4rem var(--display)">' + (i + 1) + '</span>' + pic(q[0]) + '<b style="padding-bottom:1.8rem">' + q[1] + '</b></div>', 'mid', t6 + i * .12, e6, { dx: (i - 1) * 42, dy: -14 }); }); fx(t6, 'banner');
    var pick6 = word(6, 2), end6 = word(6, 3); [.5, 1.1, 1.8, 9].forEach(function (d, i) { var on = Math.min(pick6 + d, end6), none = d > 8; put('<div class="hand">' + chip(i) + '?</div>', 'mid', word(6, 1) + i * .08, on, { dx: (i - 1.5) * 24, dy: 20, cut: 1 }); put('<div class="hand" style="color:' + (none ? '#ff8a73' : '#7fe0a8') + '">' + chip(i) + (none ? '✕' : '✓') + '</div>', 'mid', on, e6, { dx: (i - 1.5) * 24, dy: 20, pop: 1 }); fx(on, none ? 'wrong' : 'vote'); });
    put('Votes locked', 'tagx r mid', end6 + .1, e6, { dx: 0, dy: 33, cx: 1, sc: 1.2 }); [3, 2, 1].forEach(function (k) { fx(end6 - k * .6, 'tick'); });
    // 7. the fall
    var t7 = c[7]; at(t7 - 1.1, function () { W.setDanger([6]); W.shot('fall', 0, 6); W.fall(6); }); fx(t7 - 1.1, 'creak'); fx(t7 + .4, 'snap'); fx(t7 + .75, 'fall'); fx(t7 + 2.85, 'splash');
    put('Duel: gone for good', 'head', word(7, 1) + 1.2, c[8] - .5); fx(word(7, 1) + 1.2, 'wrong');
    // 8. the secret card
    var t8 = c[8]; at(t8 - .4, function () { W.clearRound(); W.setDanger([]); W.setDay(4.3); W.shot('wide', 0); W.shot({ eye: [0, 8, 33], at: [0, 0, 0], fov: .6 }, 9); }); put('', 'shade', t8 - .3, c[9] - .5, { plain: 1 });
    put('<div class="pow" style="width:52rem">' + pic(1).replace('style="', 'style="height:36rem;') + '<b style="color:#2f8a55">Your Home</b><i style="font-size:3.2rem">Save it: +18 coins</i></div>', 'mid', word(8, 1) - .1, c[9] - .5, { dx: -28, dy: -5 }); put('<div class="pow" style="width:52rem">' + pic(0).replace('style="', 'style="height:36rem;') + '<b style="color:#d9402a">Your Rival</b><i style="font-size:3.2rem">Sink it: +10 coins</i></div>', 'mid', said(8, 'and a Rival'), c[9] - .5, { dx: 28, dy: -5 }); fx(word(8, 1) - .1, 'shield'); fx(said(8, 'and a Rival'), 'vote'); fx(word(8, 3), 'drum');
    // 9. a secret character
    var t9c = c[9]; put('', 'shade', c[9] - .5, c[10] - .5, { plain: 1 }); put('One secret character each', 'head', t9c, c[10] - .5);
    [['The Smuggler', 'moves a house to another district'], ['The Ghost', 'moves any player’s vote'], ['The Insurer', 'gets paid when their houses fall']].forEach(function (q, i) { put('<div class="who"><b>' + q[0] + '</b><i>' + q[1] + '</i></div>', 'mid', word(9, 1) - .1 + i * .55, c[10] - .5, { dx: (i - 1) * 46, dy: 2 }); fx(word(9, 1) - .1 + i * .55, 'vote'); }); fx(word(9, 2), 'unveil');
    // 10. your Home falls
    var t9 = c[10]; at(t9 - .55, function () { W.setDay(5); W.shot('fall', 0, 1); W.fall(1); }); fx(t9 - .55, 'creak'); fx(t9 + .95, 'snap'); fx(t9 + 1.3, 'fall'); fx(t9 + 3.4, 'splash');
    put('+10 coins', 'tagx g mid', word(10, 1) + .3, c[11] - .4, { dx: -26, dy: 12, cx: 1, sc: 1.3 }); put('Your vote ×2', 'tagx r mid', said(10, 'your vote'), c[11] - .4, { dx: 26, dy: 12, cx: 1, sc: 1.3 }); fx(word(10, 1) + .3, 'coin'); fx(said(10, 'your vote'), 'right');
    // 11. goodbye
    var t10 = c[11]; at(t10 - .4, function () { reset([[0, [0, 1]], [3, [2]], [6, [3, 1]]]); [1, 2, 4, 5, 7, 8].forEach(function (d) { g.districts[d].alive = false; }); g.players.forEach(function (P, i) { P.pos = [0, 3, 6, 0][i]; }); W.sync(g); W.setDay(6); W.shot({ eye: [10, 5, 34], at: [0, 5.3, 0], fov: .68 }, 0); W.shot({ eye: [-4, 5.5, 33], at: [0, 5.3, 0], fov: .68 }, 8); }); put(LOGO, 'big', t10 + .3, 1e9); fx(word(11, 1), 'win');
    at(word(11, 1), function () { W.confetti(null, C, 140); });
    acts.sort(function (a, b) { return a.t - b.t; }); F.sfx = sfx; F.tense = [t6 - .2, t7 + 3]; return { frames: F.frames, length: F.length, cues: c };
  };

  function layout(t) {
    var rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    els.forEach(function (o) {
      if (t < o.a || t >= o.b) { if (o.on !== false) { o.e.style.opacity = 0; o.on = false; } return; } o.on = true;
      var i = clamp((t - o.a) / (o.quick ? .16 : .34)), out = clamp((o.b - t) / (o.cut ? .01 : .2)), k = 1 + 2.2 * Math.pow(i - 1, 3) + 1.2 * Math.pow(i - 1, 2), s = o.plain ? 1 : o.quick ? 1 : (.7 + .3 * k) * (o.pop ? 1 + .35 * (1 - i) : 1) * (o.sc || 1), y = o.plain || o.quick || o.pop ? 0 : (1 - k) * 5 * rem;
      o.e.style.opacity = o.cut ? 1 : Math.min(i * 1.5, 1) * out;
      if (o.at) { var q = W.project(o.at()); o.e.style.left = q.x + 'px'; o.e.style.top = q.y + 'px'; o.e.style.transform = 'translate(-50%,-50%) translateY(' + y + 'px) scale(' + s + ')'; }
      else if (o.plain) return; else o.e.style.transform = 'translate(-50%,' + (/mid/.test(o.e.className) ? '-50%' : '0') + ') translate(' + (o.dx || 0) * rem + 'px,' + ((o.dy || 0) * rem + y) + 'px) scale(' + s + ')';
    });
  }
  async function flush() { for (var i = 0; i < 12; i++) await null; }
  F.step = async function (show) { var t = frame / FPS; while (acts.length > next && acts[next].t <= t + 1e-6) { acts[next++].fn(); } W.skip = !show; W.tick(1 / FPS); await flush(); if (show) layout(t); frame++; return frame; };
  F.wind = async function (to) { while (frame < to) await F.step(false); };
  F.ready = async function () { await Promise.all(D.map(function (d) { var i = new Image(); i.src = '../media/d-' + d.id + '.jpg'; return i.decode(); })); await document.fonts.ready; };

  // Voice, effects and score, mixed to one WAV (base64).
  F.mix = async function (voices, level) { // level: 0 leaves the effects out, to check them against the voice
    var rate = 48000, c = new OfflineAudioContext(2, Math.ceil(F.length * rate), rate), out = c.createDynamicsCompressor(); out.threshold.value = -8; out.ratio.value = 6; out.connect(c.destination);
    var mu = c.createGain(), fxG = c.createGain(), vo = c.createGain(); mu.gain.value = 1.5; var fxv = .26 * (level === undefined ? 1 : level); fxG.gain.value = fxv; vo.gain.value = 2.1; mu.connect(out); fxG.connect(out);
    var hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 75; var pk = c.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 3200; pk.gain.value = 1.5; pk.Q.value = .8; var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 11500; var cp = c.createDynamicsCompressor(); cp.threshold.value = -20; cp.ratio.value = 2.5;
    vo.connect(hp); hp.connect(pk); pk.connect(lp); lp.connect(cp); cp.connect(out);
    for (var i = 0; i < voices.length; i++) { var b = await c.decodeAudioData(Uint8Array.from(atob(voices[i]), function (x) { return x.charCodeAt(0); }).buffer), s = c.createBufferSource(), even = c.createGain(), x = b.getChannelData(0), e = 0, k = 0; x.forEach(function (v) { if (Math.abs(v) > .01) { e += v * v; k++; } }); even.gain.value = .11 / Math.sqrt(e / k); s.buffer = b; s.connect(even); even.connect(vo); // every line equally loud
      s.start(F.cues[i]); mu.gain.setTargetAtTime(.6, F.cues[i] - .15, .08); fxG.gain.setTargetAtTime(fxv * .45, F.cues[i] - .1, .08); fxG.gain.setTargetAtTime(fxv, F.cues[i] + b.duration - .05, .05); mu.gain.setTargetAtTime(1.5, F.cues[i] + b.duration, .12); }
    var bar = 0; for (var t = .05; t < F.length - 2.6; t += Sound.barLength) Sound.bar(c, mu, bar++, t, t > F.tense[0] && t < F.tense[1] ? 'tense' : 'calm');
    F.sfx.forEach(function (x) { Sound.fxOn(c, fxG, x[1], Math.max(0, x[0])); });
    var r = await c.startRendering(), n = r.length, L = r.getChannelData(0), R = r.getChannelData(1), dv = new DataView(new ArrayBuffer(44 + n * 4)), str = function (o, x) { for (var i = 0; i < x.length; i++) dv.setUint8(o + i, x.charCodeAt(i)); }, peak = 0;
    str(0, 'RIFF'); dv.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 2, true); dv.setUint32(24, rate, true); dv.setUint32(28, rate * 4, true); dv.setUint16(32, 4, true); dv.setUint16(34, 16, true); str(36, 'data'); dv.setUint32(40, n * 4, true);
    for (i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); F.peak = peak; var g = .89 / peak; for (i = 0; i < n; i++) { dv.setInt16(44 + i * 4, L[i] * g * 32767, true); dv.setInt16(46 + i * 4, R[i] * g * 32767, true); }
    var u = new Uint8Array(dv.buffer), o = ''; for (i = 0; i < u.length; i += 32768) o += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(o);
  };
})();
