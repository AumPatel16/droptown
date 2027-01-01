/* The floating city: builds the scene, holds what is on the board, and plays the animations. */
(function (root) {
  'use strict';
  var M = GL.M, V = GL.V, Q = GL.Q, Mesh = GL.Mesh, E = root.Engine, TAU = Math.PI * 2;
  var W = root.World = {}, R, canvas, meshes = {}, items = [], now = 0, tweens = [], parts = [], isl = [], pawns = [], links = [], dice = [];
  var state = { storm: null, stormPos: [0, 9, 0], stormA: 0, shield: null, shieldA: 0, danger: [], day: 0.12, shake: 0, spot: {}, speed: 1 };
  W.speed = 1;

  function seeded(n) { return function () { n = (n * 16807) % 2147483647; return n / 2147483647; }; }

  // ---------- clock: every animation runs on it, so the film can be rendered frame by frame ----------
  var ease = {
    lin: function (t) { return t; }, io: function (t) { return t < 0.5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3) / 2; }, out: function (t) { return 1 - Math.pow(1 - t, 3); },
    in: function (t) { return t * t * t; }, back: function (t) { var c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
    bounce: function (t) { var n = 7.5625, d = 2.75; if (t < 1/d) return n*t*t; if (t < 2/d) return n*(t -= 1.5/d)*t + .75; if (t < 2.5/d) return n*(t -= 2.25/d)*t + .9375; return n*(t -= 2.625/d)*t + .984375; }
  };
  function tween(dur, fn, e) { return new Promise(function (res) { fn(0); tweens.push({ t: 0, d: dur, fn: fn, e: ease[e || 'io'], res: res }); }); }
  function wait(d) { return new Promise(function (res) { tweens.push({ t: 0, d: d, fn: null, e: ease.lin, res: res }); }); }
  W.tween = tween; W.wait = wait; W.ease = ease; W.time = function () { return now; };

  // ---------- where things are ----------
  // Four districts across the back, four across the front, two down each side. A plain ring squeezes the side ones together
  // on screen, so their labels land on the neighbour in front.
  var SPOTS = [[4.3, -10], [12.4, -9.4], [16.6, -4.6], [16.9, 3.5], [11.5, 8.9], [3.9, 9.8]];
  // The small table has nine: three across the back, two down each side, two across the front.
  var SPOTS9 = [[0, -10.2], [9.2, -9.8], [16, -4.4], [14.6, 4.6], [5.2, 9.6], [-5.2, 9.6], [-14.6, 4.6], [-16, -4.4], [-9.2, -9.8]];
  function islandPos(d) { if (board.length === 9) return [SPOTS9[d][0], 0, SPOTS9[d][1]]; var q = SPOTS[d < 6 ? d : 11 - d]; return [d < 6 ? q[0] : -q[0], 0, q[1]]; }
  function arc(k, n, r, spread) { var a = n === 1 ? 0 : -spread / 2 + spread * k / (n - 1); return [Math.sin(a) * r, 0, Math.cos(a) * r]; }
  function houseSlot(k) { var p = arc(k, 6, 1.42, 2.5); return p; }

  // ---------- models ----------
  var WALL = '#f3e4c4', STONE = '#cfc3ad', DARK = '#3c4a57', GOLD = '#f0b13a', RED = '#d8492f', TEAL = '#2b8c8c', BRICK = '#a8492f', WOOD = '#8a5a34', ROOF = '#2f5d73', GLASS = '#5fc0a5', GREEN = '#6ea84f';
  var GROUND = { casino: '#c9524a', lighthouse: '#8fbf6a', den: '#7d6a86', harbor: '#d9b777', observatory: '#7f93b8', greenhouse: '#79b356', arena: '#dfbd82', foundry: '#8b8178', townhall: '#9ac070', clocktower: '#c7a987', exchange: '#8fa6a3', weather: '#76a7a0', bank: '#a9b58a', market: '#6f7f8e', cannon: '#b98d6a', scrapyard: '#a58a6c', press: '#a7a08f', fair: '#d99a8a' };

  function rock(m, seed, R0, top) {
    var r = seeded(seed * 97 + 11), seg = 18, rings = [[R0, 0], [R0 * 1.02, -.28], [R0 * .93, -.62], [R0 * .72, -1.35], [R0 * .46, -2.2], [R0 * .2, -3.1]], cols = [top, '#c9925c', '#a8744a', '#8a5f49', '#74524a'];
    var jit = rings.map(function (_, j) { return E.range(seg).map(function () { return 1 + (r() - .5) * (j < 2 ? .07 : .26); }); });
    var jy = rings.map(function (_, j) { return E.range(seg).map(function () { return j < 2 ? 0 : (r() - .5) * .45; }); });
    jit[1] = jit[0];
    function P(j, i) { i %= seg; var a = i / seg * TAU, q = rings[j][0] * jit[j][i]; return [Math.cos(a) * q, rings[j][1] + jy[j][i], Math.sin(a) * q]; }
    for (var j = 0; j < rings.length - 1; j++) for (var i = 0; i < seg; i++) { var c = GL.lin(cols[j]).map(function (x) { return x * (0.9 + r() * .2); }); m.quad(P(j+1, i+1), P(j+1, i), P(j, i), P(j, i+1), c); }
    for (i = 0; i < seg; i++) { m.tri([0, 0, 0], P(0, i+1), P(0, i), GL.lin(top)); m.tri([0, -3.7, 0], P(5, i), P(5, i+1), GL.lin(cols[4])); }
  }
  function tree(m, x, z, s, c) { m.cyl(x, 0, z, .06*s, .05*s, .3*s, 6, WOOD); m.cyl(x, .22*s, z, .3*s, 0, .55*s, 9, c || '#4f8f4a'); m.cyl(x, .5*s, z, .22*s, 0, .45*s, 9, c || '#5a9c50'); }
  function windows(m, x, y, z, nx, ny, dx, dy, w, h) { for (var i = 0; i < nx; i++) for (var j = 0; j < ny; j++) m.box(x + (i - (nx-1)/2) * dx, y + j * dy, z, w, h, .03, '#51718a', 2); }

  var build = {
    casino: function (m) {
      m.cyl(0, 0, -.35, 1.15, 1.15, .12, 28, GOLD); m.cyl(0, .12, -.35, .98, .98, .85, 28, WALL);
      for (var i = 0; i < 14; i++) { var a = i / 14 * TAU; m.push([Math.sin(a) * .99, .5, -.35 + Math.cos(a) * .99], Q.axis([0,1,0], a)); m.box(0, -.2, 0, .2, .45, .04, i % 2 ? '#51718a' : RED, i % 2 ? 2 : 0); m.pop(); }
      m.cyl(0, .97, -.35, 1.22, 1.02, .16, 28, RED); m.ball(0, 1.13, -.35, .86, 24, function (i) { return i % 4 < 2 ? GOLD : '#fff3d6'; }, 0, .95, 0, 1);
      m.cyl(0, 1.93, -.35, .05, .05, .3, 8, GOLD); m.ball(0, 2.32, -.35, .16, 10, '#ffd257', 3);
      m.push([.98, .2, .35], Q.mul(Q.axis([0,1,0], .5), Q.id)); m.box(0, -.2, 0, .32, .32, .32, '#fffaf0'); m.box(0, -.05, .165, .07, .07, .01, RED); m.pop();
    },
    lighthouse: function (m) {
      for (var i = 0; i < 5; i++) m.cyl(0, i * .46, -.45, .56 - i * .055, .56 - (i+1) * .055, .46, 22, i % 2 ? '#fffaf0' : RED);
      m.cyl(0, 2.3, -.45, .46, .46, .09, 22, DARK); m.cyl(0, 2.39, -.45, .2, .2, .36, 14, '#ffe08a', 3); m.cyl(0, 2.75, -.45, .38, 0, .36, 18, DARK);
      m.box(-.95, 0, -.25, .7, .42, .5, '#fffaf0'); m.gable(-.95, .42, -.25, .82, .3, .62, RED); windows(m, -.95, .12, .02, 2, 1, .3, 0, .14, .18); tree(m, .95, -.4, .9); tree(m, 1.2, .1, .6);
    },
    den: function (m) {
      m.push([-.1, 0, -.45], Q.axis([0,0,1], .035)); m.box(0, 0, 0, 1.5, .8, 1, '#7a5140'); m.box(.05, .8, 0, 1.7, .7, 1.12, '#8d6250'); m.gable(.05, 1.5, 0, 1.9, .75, 1.35, '#4b3a63');
      windows(m, -.1, .2, .51, 3, 1, .45, 0, .2, .3); windows(m, .05, .98, .57, 3, 1, .5, 0, .24, .3); m.box(-.7, 1.6, -.1, .22, .9, .22, '#5c4038'); m.pop();
      m.cyl(1.05, 0, .1, .04, .04, 1, 6, DARK); m.ball(1.05, 1.08, .1, .13, 10, '#ff9a3c', 3); m.cyl(-1.15, 0, .15, .16, .16, .32, 12, WOOD); m.cyl(-1.35, 0, -.2, .16, .16, .32, 12, WOOD);
    },
    harbor: function (m) {
      m.box(-.55, 0, -.55, .95, .62, .8, WALL); m.gable(-.55, .62, -.55, 1.12, .42, .96, TEAL); windows(m, -.55, .18, -.14, 2, 1, .4, 0, .2, .26);
      m.box(.9, .1, -.5, 1.1, .08, 1.5, WOOD); for (var i = 0; i < 3; i++) { m.cyl(.45, 0, -1.1 + i * .6, .05, .05, .3, 6, '#6d4527'); m.cyl(1.35, 0, -1.1 + i * .6, .05, .05, .3, 6, '#6d4527'); }
      m.box(.15, 0, -1.05, .12, 1.7, .12, DARK); m.box(.5, 1.62, -1.05, 1, .1, .1, DARK); m.box(.92, 1.15, -1.05, .2, .2, .2, GOLD); m.box(.92, 1.3, -1.05, .03, .35, .03, DARK);
    },
    observatory: function (m) {
      m.cyl(0, 0, -.4, 1.05, 1, .7, 26, '#e9e2d3'); m.cyl(0, .7, -.4, 1.08, 1.08, .1, 26, GOLD); m.ball(0, .8, -.4, .95, 26, function (i) { return i === 6 || i === 7 ? '#22303d' : '#8fb0c9'; }, 0, 1, 0, 1);
      m.push([.05, 1.35, .05], Q.axis([1,0,0], .85)); m.cyl(0, 0, 0, .17, .2, 1.05, 14, GOLD); m.cyl(0, 1.05, 0, .24, .24, .12, 14, DARK); m.pop();
      for (var i = 0; i < 7; i++) { var a = -1.1 + i * .37; m.push([Math.sin(a) * 1.04, .22, -.4 + Math.cos(a) * 1.04], Q.axis([0,1,0], a)); m.box(0, 0, 0, .2, .3, .04, '#51718a', 2); m.pop(); }
    },
    greenhouse: function (m) {
      m.box(0, 0, -.5, 2, .22, 1.1, '#e9e2d3'); m.push([0, .22, -.5], Q.axis([0,0,1], Math.PI / 2)); 
      for (var i = 0; i < 9; i++) { var a = i / 9 * Math.PI, b = (i + 1) / 9 * Math.PI, r = .58, c = GL.lin(i % 2 ? GLASS : '#8fdcc4'); m.quad([Math.sin(a)*r, 1, -Math.cos(a)*r], [Math.sin(b)*r, 1, -Math.cos(b)*r], [Math.sin(b)*r, -1, -Math.cos(b)*r], [Math.sin(a)*r, -1, -Math.cos(a)*r], c, 0); }
      m.pop(); m.cyl(-1, .22, -.5, .001, .001, .001, 3, WALL);
      for (var s = -1; s <= 1; s += 2) for (i = 0; i < 9; i++) { a = i / 9 * Math.PI; b = (i + 1) / 9 * Math.PI; var p = [s, .22, -.5], q = [s, .22 + Math.sin(a) * .58, -.5 - Math.cos(a) * .58], u = [s, .22 + Math.sin(b) * .58, -.5 - Math.cos(b) * .58]; if (s > 0) m.tri(p, u, q, GL.lin('#8fd0c0')); else m.tri(p, q, u, GL.lin('#8fd0c0')); }
      for (i = -2; i <= 2; i++) m.push([i * .5, .22, -.5], Q.axis([0,0,1], Math.PI / 2)).ring(0, 0, 0, .59, .025, 24, '#fffaf0').pop();
      [[-1.3,.25],[1.35,.15],[-1,.55],[1,.6]].forEach(function (t, k) { m.box(t[0], 0, t[1], .4, .1, .26, WOOD); for (var z = 0; z < 3; z++) m.ball(t[0] - .12 + z * .12, .15, t[1], .08, 7, ['#e8743b', '#f0c93a', '#d8492f'][(k + z) % 3]); });
    },
    arena: function (m) {
      var n = 20; for (var i = 0; i < n; i++) { var a = i / n * TAU, h = Math.cos(a) > .75 ? .55 : Math.cos(a) > .2 ? .85 : 1.25; m.push([Math.sin(a) * 1.02, 0, -.35 + Math.cos(a) * 1.02], Q.axis([0,1,0], a)); m.box(0, 0, 0, .3, h, .24, i % 2 ? '#ecd9b0' : '#e0c897'); m.box(0, .1, .125, .14, .32, .01, '#6b5138'); if (h > .8) m.box(0, h - .32, .125, .12, .2, .01, '#51718a', 2); m.pop(); }
      m.cyl(0, 0, -.35, .92, .92, .06, 24, '#e8b56a'); [-1, 0, 1].forEach(function (k) { m.cyl(k * .75, 1.1, -1.2 + Math.abs(k) * .3, .03, .03, .75, 6, DARK); m.box(k * .75 + .17, 1.6, -1.2 + Math.abs(k) * .3, .32, .22, .02, k ? RED : GOLD); });
    },
    foundry: function (m) {
      m.box(-.15, 0, -.5, 1.6, .85, 1, BRICK); m.gable(-.15, .85, -.5, 1.75, .4, 1.15, DARK); windows(m, -.15, .25, .01, 3, 1, .48, 0, .26, .38);
      m.cyl(.95, 0, -.7, .24, .17, 2.1, 14, BRICK); m.cyl(.95, 2.1, -.7, .21, .21, .12, 14, DARK); m.cyl(.5, 0, -1.1, .2, .14, 1.7, 14, BRICK); m.cyl(.5, 1.7, -1.1, .18, .18, .1, 14, DARK);
      m.box(1.1, 0, .2, .3, .2, .25, WOOD); m.box(1.1, .2, .2, .22, .12, .16, DARK); m.box(1.1, .32, .2, .46, .13, .2, DARK); m.cyl(-1.3, 0, 0, .22, .2, .24, 12, DARK); m.cyl(-1.3, .24, 0, .16, .16, .03, 12, '#ff7a2f', 3);
    },
    townhall: function (m) {
      m.box(0, 0, -.45, 2, .14, 1.35, STONE); m.box(0, .14, -.55, 1.7, .8, 1, WALL); for (var i = 0; i < 6; i++) m.cyl(-.75 + i * .3, .14, .08, .07, .06, .8, 10, '#fffaf0');
      m.box(0, .94, -.38, 1.9, .1, 1.2, STONE); m.push([0, 1.04, -.38], Q.axis([0,1,0], Math.PI/2)); m.gable(0, 0, 0, 1.15, .38, 1.85, '#e4d3b0'); m.pop();
      m.cyl(0, 1.2, -.5, .42, .42, .32, 18, WALL); m.ball(0, 1.52, -.5, .44, 18, TEAL, 0, 1, 0, 1); m.cyl(0, 1.92, -.5, .03, .03, .6, 6, DARK); m.box(.17, 2.28, -.5, .34, .2, .02, GOLD);
      windows(m, 0, .32, -.04, 5, 1, .3, 0, .13, .36);
    },
    clocktower: function (m) {
      m.box(0, 0, -.45, .95, .2, .95, STONE); m.box(0, .2, -.45, .78, 1.55, .78, '#e8b68a'); m.box(0, 1.75, -.45, .96, .1, .96, GOLD); m.box(0, 1.85, -.45, .86, .75, .86, WALL);
      m.push([0, 2.22, -.01], Q.axis([1,0,0], Math.PI/2)); m.cyl(0, 0, 0, .32, .32, .03, 24, '#fffaf0', 3); m.cyl(0, .005, 0, .36, .36, .02, 24, DARK); m.box(0, .035, -.1, .045, .02, .2, DARK); m.box(.08, .035, 0, .18, .02, .045, RED); m.pop();
      m.cyl(0, 2.6, -.45, .72, 0, .95, 4, ROOF, 0, true); windows(m, 0, .45, -.05, 2, 3, .32, .42, .13, .24); tree(m, -1, -.3, .85, '#c97b3a'); tree(m, 1.05, -.45, 1, '#d8953f'); m.box(-.95, 0, .3, .5, .08, .16, WOOD);
    },
    exchange: function (m) {
      m.box(0, 0, -.5, 1.5, .8, 1.05, '#d9cfbb'); m.box(0, .8, -.5, 1.1, .75, .82, '#e6dcc8'); m.box(0, 1.55, -.5, .7, .7, .6, '#f0e8d6'); m.box(0, 2.25, -.5, .34, .4, .34, GOLD, 0, .5); m.cyl(0, 2.65, -.5, .03, 0, .5, 6, GOLD);
      m.box(0, .78, -.5, 1.56, .06, 1.1, GOLD); m.box(0, 1.53, -.5, 1.16, .06, .88, GOLD); windows(m, 0, .16, .04, 5, 2, .27, .32, .13, .22); windows(m, 0, .92, -.075, 4, 2, .24, .3, .11, .2); windows(m, 0, 1.68, -.185, 2, 2, .24, .28, .11, .18);
      m.cyl(1.15, 0, -.1, .2, .2, .07, 14, GOLD); m.cyl(1.15, .07, -.1, .2, .2, .07, 14, '#d99a25'); m.cyl(1.18, .14, -.08, .2, .2, .07, 14, GOLD);
    },
    weather: function (m) {
      m.cyl(-.1, 0, -.45, .8, .7, .55, 8, '#dfe6e2', 0, true); windows(m, -.1, .15, .24, 2, 1, .4, 0, .2, .2); m.cyl(-.1, .55, -.45, .2, .12, 1.75, 10, '#f3f0e6'); m.cyl(-.1, 1, -.45, .24, .24, .08, 14, GOLD); m.cyl(-.1, 1.5, -.45, .2, .2, .08, 14, GOLD);
      m.ball(-.1, 2.42, -.45, .2, 14, '#9ff0ff', 3); m.box(1.05, 0, -.3, .35, .5, .35, '#fffaf0'); m.gable(1.05, .5, -.3, .45, .18, .45, RED); m.cyl(-1.15, 0, .1, .04, .04, .9, 6, DARK); m.cyl(-1.15, .8, .1, .16, .05, .06, 10, RED);
    },
    bank: function (m) { // a vault with a great round door
      m.box(0, 0, -.5, 1.9, .16, 1.3, STONE); m.box(0, .16, -.55, 1.65, 1.35, 1.05, '#d8dcc8'); m.box(0, 1.51, -.55, 1.85, .14, 1.25, GOLD); m.box(0, 1.65, -.55, 1.3, .3, .85, '#c3c9b0');
      m.push([0, .82, -.02], Q.axis([1,0,0], Math.PI/2)); m.cyl(0, 0, 0, .56, .56, .08, 28, DARK); m.cyl(0, .08, 0, .46, .46, .06, 28, '#8d9aa3'); m.cyl(0, .14, 0, .14, .14, .07, 14, GOLD); m.pop();
      for (var i = 0; i < 6; i++) { m.push([0, .82, .14], Q.axis([0,0,1], i / 6 * TAU)); m.box(0, .1, 0, .06, .3, .05, GOLD); m.pop(); }
      for (i = -1; i <= 1; i += 2) { m.box(i * .72, .16, .02, .16, 1.35, .14, '#eef0e2'); m.cyl(i * 1.18, 0, .25, .2, .2, .07, 14, GOLD); m.cyl(i * 1.2, .07, .25, .2, .2, .07, 14, '#d99a25'); m.cyl(i * 1.16, .14, .25, .2, .2, .07, 14, GOLD); }
      m.cyl(0, 1.95, -.55, .3, .3, .1, 20, GOLD); m.cyl(0, 2.05, -.55, .3, .3, .1, 20, '#d99a25'); m.cyl(0, 2.15, -.55, .3, .3, .1, 20, GOLD);
    },
    market: function (m) { // dark stalls under striped awnings, lit by lanterns
      m.box(0, 0, -.85, 2.2, 1.35, .45, '#39424f'); m.box(0, 1.35, -.85, 2.35, .12, .6, '#59405f'); windows(m, 0, .55, -.62, 4, 1, .5, 0, .2, .32);
      [[-.75, '#8b54c9'], [.1, TEAL], [.92, RED]].forEach(function (s, k) { var x = s[0]; m.box(x, 0, -.1, .62, .34, .4, WOOD); for (var i = 0; i < 4; i++) m.push([x - .27 + i * .18, 1.02, -.12], Q.axis([1,0,0], .45)).box(0, 0, 0, .18, .05, .8, i % 2 ? '#fff3d6' : s[1]).pop(); m.cyl(x - .32, 0, .2, .03, .03, .88, 6, DARK); m.cyl(x + .32, 0, .2, .03, .03, .88, 6, DARK); for (i = 0; i < 3; i++) m.ball(x - .18 + i * .18, .4, -.05, .08, 7, ['#e8743b', GOLD, '#7fb8d8'][(i + k) % 3]); });
      m.cyl(-1.3, 0, -.45, .04, .04, 1.7, 6, DARK); m.ball(-1.3, 1.78, -.45, .16, 10, '#ff9a3c', 3); m.cyl(1.4, 0, -.45, .04, .04, 1.7, 6, DARK); m.ball(1.4, 1.78, -.45, .16, 10, '#b98cff', 3);
    },
    cannon: function (m) { // a circus cannon on a turntable
      m.cyl(0, 0, -.4, 1.05, 1.05, .16, 28, '#7d5236'); m.cyl(0, .16, -.4, .9, .9, .06, 28, GOLD);
      for (var s = -1; s <= 1; s += 2) { m.push([s * .5, .62, -.45], Q.axis([0,0,1], Math.PI/2)); m.cyl(0, -.06, 0, .46, .46, .12, 18, RED); m.cyl(0, -.08, 0, .14, .14, .16, 10, GOLD); m.pop(); m.box(s * .33, .3, -.45, .12, .75, .5, WOOD); }
      m.push([0, .72, -.35], Q.mul(Q.axis([0,1,0], .55), Q.axis([1,0,0], .72))); m.cyl(0, -.55, 0, .3, .34, .3, 18, DARK); m.cyl(0, -.25, 0, .36, .3, 1.75, 18, '#2f7f80'); m.cyl(0, .25, 0, .37, .37, .1, 18, GOLD); m.cyl(0, .85, 0, .35, .35, .1, 18, GOLD); m.cyl(0, 1.5, 0, .32, .42, .2, 18, RED); m.cyl(0, 1.7, 0, .3, .3, .01, 18, '#10181f'); m.pop();
      for (var i = 0; i < 3; i++) m.ball(-1.2 + (i % 2) * .3, .15 + (i === 2 ? .24 : 0), .1 + (i === 1 ? .1 : 0), .16, 12, DARK); m.box(1.15, 0, -.1, .34, .3, .34, WOOD); m.cyl(1.15, .3, -.1, .03, .03, .55, 6, DARK); m.box(1.3, .7, -.1, .28, .18, .02, GOLD);
    },
    scrapyard: function (m) { // a crane with a wrecking ball, and what it left
      m.box(-.55, .12, -.6, .95, .5, .8, GOLD); m.box(-.4, .62, -.55, .5, .5, .55, '#f3d27a'); m.box(-.4, .72, -.265, .34, .28, .02, '#51718a', 2); m.box(-.55, 0, -.6, 1.15, .16, 1, DARK);
      m.push([-.2, .6, -.6], Q.axis([0,0,1], -.62)); m.box(0, 0, 0, .13, 2.4, .13, RED); m.box(.12, .1, 0, .05, 2.1, .08, DARK); m.pop();
      m.cyl(1.19, 1.38, -.6, .02, .02, 1.17, 6, DARK); m.ball(1.19, 1.12, -.6, .33, 16, '#2b333b');
      var r = seeded(9); for (var i = 0; i < 16; i++) { var c = ['#a8492f', '#8b8178', '#cfc3ad', '#8a5a34'][i % 4]; m.push([.95 + (r() - .5) * 1.1, .06 + r() * .22, -.25 + (r() - .5) * .8], Q.axis([r(), r(), r()], r() * 3)); m.box(0, 0, 0, .18 + r() * .2, .12, .14 + r() * .12, c); m.pop(); }
      m.box(-1.3, 0, .1, .3, .5, .06, WOOD); m.box(-1.3, .32, .14, .42, .26, .03, GOLD);
    },
    press: function (m) { // a printing house with a paper roll running over the roof
      m.box(0, 0, -.55, 1.9, .95, 1, '#c9beab'); m.box(0, .95, -.55, 2.02, .1, 1.1, DARK); m.box(-.45, 1.05, -.6, .85, .7, .75, '#b5a890'); m.box(-.45, 1.75, -.6, .97, .09, .87, DARK); windows(m, 0, .2, -.04, 5, 1, .36, 0, .2, .42); windows(m, -.45, 1.22, -.215, 2, 1, .36, 0, .2, .3);
      m.push([.62, 1.42, -.55], Q.axis([1,0,0], Math.PI/2)); m.cyl(0, -.4, 0, .34, .34, .8, 22, '#fffaf0'); m.cyl(0, -.43, 0, .1, .1, .86, 10, RED); m.pop(); m.box(.98, .7, -.55, .03, .75, .74, '#fffaf0'); m.box(1.12, .68, -.55, .3, .03, .74, '#fffaf0');
      for (var i = 0; i < 5; i++) { m.box(1.18, i * .09, .28, .5, .08, .36, i % 2 ? '#e4dccb' : '#fffaf0'); m.box(-1.25, i * .09, .2, .46, .08, .34, i % 2 ? '#fffaf0' : '#e4dccb'); } m.box(1.18, .45, .28, .34, .012, .06, DARK); m.box(1.18, .45, .2, .4, .012, .03, '#7c7f83'); m.box(-1.25, .45, .2, .3, .012, .05, DARK);
      m.cyl(-.45, 1.84, -.6, .03, .03, .5, 6, DARK); m.box(-.28, 2.12, -.6, .32, .2, .02, RED);
    },
    fair: function (m) { // the big wheel's stand (the wheel itself turns), a tent and a stall
      for (var s = -1; s <= 1; s += 2) { m.push([.35, 1.45, -.62 + s * .2], Q.axis([0,0,1], .33)); m.box(0, -1.5, 0, .09, 1.55, .07, DARK); m.pop(); m.push([.35, 1.45, -.62 + s * .2], Q.axis([0,0,1], -.33)); m.box(0, -1.5, 0, .09, 1.55, .07, DARK); m.pop(); }
      m.push([.35, 1.45, -.62], Q.axis([1,0,0], Math.PI/2)); m.cyl(0, -.28, 0, .09, .09, .56, 12, GOLD); m.pop(); m.box(.35, 0, -.62, 1.5, .1, .8, WOOD);
      m.cyl(-1.1, 0, -.35, .52, .5, .55, 14, function (i) { return i % 2 ? '#fff3d6' : RED; }); m.cyl(-1.1, .55, -.35, .64, .02, .62, 14, function (i) { return i % 2 ? '#fff3d6' : RED; }); m.cyl(-1.1, 1.15, -.35, .02, .02, .3, 6, DARK); m.box(-.98, 1.34, -.35, .22, .13, .02, GOLD);
      m.box(1.3, 0, .15, .5, .36, .3, TEAL); for (var i = 0; i < 4; i++) m.box(1.12 + i * .12, .72, .15, .12, .05, .46, i % 2 ? '#fff3d6' : TEAL); m.cyl(1.08, .36, .3, .02, .02, .36, 6, DARK); m.cyl(1.52, .36, .3, .02, .02, .36, 6, DARK);
    }
  };

  function makeMeshes() {
    function up(name, f) { var m = new Mesh(); f(m); meshes[name] = R.upload(m); }
    E.DISTRICTS.forEach(function (D, i) { up('isl' + i, function (m) { rock(m, i + 1, 2.2, GROUND[D.id]); m.cyl(0, 0, .55, 1.72, 1.72, .025, 30, '#e8d7b0'); m.push([0, .02, -.1], Q.id, 1.08); build[D.id](m); m.pop(); }); });
    up('hub', function (m) {
      rock(m, 77, 4.1, '#d8c49a'); m.cyl(0, 0, 0, 3.9, 3.9, .1, 48, '#c08a3a'); m.cyl(0, .1, 0, 3.55, 3.55, .06, 48, '#2f6b6b'); m.ring(0, .18, 0, 3.72, .13, 60, GOLD);
      for (var i = 0; i < 24; i++) { var a = i / 24 * TAU; m.push([0, .161, 0], Q.axis([0,1,0], a)); m.box(0, 0, 2.1, i % 2 ? .05 : .12, .006, 2.2, '#4d8f88'); m.pop(); }
      m.cyl(0, .16, 0, .95, .95, .012, 32, GOLD); m.cyl(0, .172, 0, .8, .8, .012, 32, '#d8492f');
      for (i = 0; i < 12; i++) { a = (i + .5) / 12 * TAU; m.cyl(Math.sin(a) * 3.72, .1, -Math.cos(a) * 3.72, .16, .13, .42, 10, DARK); m.ball(Math.sin(a) * 3.72, .6, -Math.cos(a) * 3.72, .13, 10, '#ffd257', 3); }
    });
    up('house', function (m) { m.box(0, 0, 0, .46, .36, .4, [1, 1, 1], 1); m.gable(0, .36, 0, .58, .3, .52, [.38, .38, .38], 1); m.box(0, 0, .205, .12, .2, .02, '#fff6df', 2); m.box(.13, .4, -.08, .08, .3, .08, [.7, .7, .7], 1); });
    up('balloon', function (m) {
      m.ball(0, 1.05, 0, .46, 20, function (i) { return i % 5 === 0 ? [.93, .9, .82] : [1, 1, 1]; }, function (i) { return i % 5 === 0 ? 0 : 1; }, 1.08); m.cyl(0, .5, 0, .13, .28, .16, 14, [1, 1, 1], 1);
      m.box(0, .1, 0, .26, .2, .26, WOOD); m.box(0, .28, 0, .3, .04, .3, '#c08a3a'); [[-1,-1],[1,-1],[1,1],[-1,1]].forEach(function (k) { m.box(k[0] * .11, .3, k[1] * .11, .02, .26, .02, DARK); });
    });
    up('anvil', function (m) { m.box(0, 0, 0, .5, .14, .36, '#2b333b'); m.box(0, .14, 0, .28, .16, .22, '#2b333b'); m.box(0, .3, 0, .7, .2, .3, '#3a444e'); m.cyl(0, .5, 0, .06, .05, .14, 8, GOLD); });
    up('link', function (m) { m.ring(0, 0, 0, .12, .035, 10, '#7b6a52'); });
    up('plank', function (m) { m.box(0, 0, 0, .3, .05, .13, '#e9cf98'); });
    up('dome', function (m) { m.ball(0, 0, 0, 2.55, 36, '#8ff0e4', 0, 1.1, 0, 1); });
    up('ringMark', function (m) { m.ring(0, 0, 0, 2.42, .07, 48, [1, 1, 1], 1); });
    up('pin', function (m) { m.cyl(0, 0, 0, 0, .62, .9, 4, [1, 1, 1], 1, true); m.cyl(0, .9, 0, .26, .26, .75, 4, [1, 1, 1], 1, true); });
    up('cube', function (m) { m.box(0, -.5, 0, 1, 1, 1, [1, 1, 1], 1); });
    up('puff', function (m) { m.ball(0, 0, 0, 1, 14, [1, 1, 1], 1); });
    up('bolt', function (m) { var p = [[0,0],[.35,-1.2],[-.1,-1.3],[.3,-2.6],[-.15,-2.7],[.15,-4.2]], c = GL.lin('#fff2a8'); for (var i = 0; i < 5; i++) { var a = p[i], b = p[i+1]; m.quad([a[0]-.07,a[1],0],[b[0]-.07,b[1],0],[b[0]+.07,b[1],0],[a[0]+.07,a[1],0], c, 3); } });
    up('storm', function (m) { var r = seeded(5); for (var i = 0; i < 15; i++) { var a = r() * TAU, q = r() * 1.6; m.ball(Math.cos(a) * q * 1.2, r() * .5, Math.sin(a) * q * .8, .5 + r() * .55, 12, r() > .5 ? '#4b5768' : '#3a4453', 0, .75); } });
    up('drop', function (m) { m.box(0, 0, 0, .025, .5, .025, '#cfe4f2'); });
    up('rotor', function (m) { for (var i = 0; i < 3; i++) { m.push([0,0,0], Q.axis([0,0,1], i / 3 * TAU)); m.box(0, .06, 0, .12, .8, .03, '#fffaf0', 0, .5); m.pop(); } m.ball(0, 0, .03, .1, 10, RED); });
    up('wheel', function (m) {
      m.push([0,0,0], Q.axis([1,0,0], Math.PI/2)); m.ring(0, -.16, 0, 1.12, .04, 36, RED); m.ring(0, .16, 0, 1.12, .04, 36, RED); m.pop();
      for (var i = 0; i < 10; i++) { m.push([0,0,0], Q.axis([0,0,1], i / 10 * TAU)); m.box(0, 0, -.16, .04, 1.12, .03, '#fff3d6'); m.box(0, 0, .16, .04, 1.12, .03, '#fff3d6'); m.box(0, 1.1, 0, .05, .05, .34, GOLD); m.ball(0, 1.24, 0, .17, 10, ['#f0b13a', '#2b8c8c', '#d8492f', '#8b54c9', '#6ea84f'][i % 5]); m.ball(0, 1.12, .2, .045, 6, '#ffe08a', 3); m.pop(); }
    });
    up('ship', function (m) { m.ball(0, 1, 0, .42, 18, function (i) { return i % 6 < 3 ? TEAL : '#fff3d6'; }, 0, .8); m.box(0, .3, 0, .6, .2, .28, WOOD); m.box(0, .48, 0, .66, .05, .32, GOLD); });
    up('die', dieMesh);
    // cloud sea: one tile, repeated so it can drift for ever
    up('sea', function (m) { var r = seeded(42); for (var i = 0; i < 62; i++) { var x = (r() - .5) * 60, z = (r() - .5) * 60, s = 1.3 + r() * 2.8, n = 3 + Math.floor(r() * 3); for (var k = 0; k < n; k++) m.ball(x + (r() - .5) * s * 2.4, r() * .8, z + (r() - .5) * s * 1.5, s * (.5 + r() * .5), 18, [1, 1, 1], 1, .55); } });
    up('islet', function (m) { rock(m, 31, 1, '#8fbf6a'); tree(m, .1, .1, 1.3); tree(m, -.4, .3, .8); });
  }
  function dieMesh(m) {
    // rounded cube: push points of a subdivided cube out from a smaller cube
    var n = 8, r = .16, h = .5, cream = GL.lin('#fff8e8');
    function P(p) { var c = p.map(function (x) { return Math.max(-h + r, Math.min(h - r, x)); }), d = V.sub(p, c), l = V.len(d), nn = l > 1e-6 ? V.mul(d, 1 / l) : null; return { p: nn ? V.add(c, V.mul(nn, r)) : p, n: nn }; }
    var F = [[[1,0,0],[0,1,0],[0,0,1]], [[-1,0,0],[0,0,1],[0,1,0]], [[0,1,0],[0,0,1],[1,0,0]], [[0,-1,0],[1,0,0],[0,0,1]], [[0,0,1],[1,0,0],[0,1,0]], [[0,0,-1],[0,1,0],[1,0,0]]];
    F.forEach(function (f) {
      function g(i, j) { var a = h * Math.tan((i / n * 2 - 1) * .7854), b = h * Math.tan((j / n * 2 - 1) * .7854), q = P(V.add(V.mul(f[0], h), V.add(V.mul(f[1], a), V.mul(f[2], b)))); if (!q.n) q.n = f[0]; return q; }
      for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) [[i,j],[i+1,j],[i+1,j+1],[i,j],[i+1,j+1],[i,j+1]].forEach(function (k) { var q = g(k[0], k[1]); m.vert(q.p, q.n, cream, 1); });
    });
    var pip = { 1: [[0,0]], 2: [[-1,-1],[1,1]], 3: [[-1,-1],[0,0],[1,1]], 4: [[-1,-1],[1,1],[-1,1],[1,-1]], 5: [[-1,-1],[1,1],[-1,1],[1,-1],[0,0]], 6: [[-1,-1],[1,1],[-1,1],[1,-1],[-1,0],[1,0]] };
    // face value -> axis (opposite faces add up to 7)
    [[1,[0,1,0],[1,0,0],[0,0,1]],[6,[0,-1,0],[1,0,0],[0,0,-1]],[2,[0,0,1],[1,0,0],[0,-1,0]],[5,[0,0,-1],[1,0,0],[0,1,0]],[3,[1,0,0],[0,0,1],[0,1,0]],[4,[-1,0,0],[0,0,1],[0,-1,0]]].forEach(function (f) {
      pip[f[0]].forEach(function (c) {
        var o = V.add(V.mul(f[1], .503), V.add(V.mul(f[2], c[0] * .24), V.mul(f[3], c[1] * .24))), R0 = f[0] === 1 ? .13 : .088, col = GL.lin(f[0] === 1 ? RED : '#1d3440');
        for (var i = 0; i < 14; i++) { var a = i / 14 * TAU, b = (i + 1) / 14 * TAU; function E1(t) { return V.add(o, V.add(V.mul(f[2], Math.cos(t) * R0), V.mul(f[3], Math.sin(t) * R0))); } var A = E1(a), B = E1(b); if (V.dot(V.cross(V.sub(A, o), V.sub(B, o)), f[1]) > 0) m.tri(o, A, B, col); else m.tri(o, B, A, col); }
      });
    });
  }
  var UPQ = { 1: Q.id, 6: Q.axis([1,0,0], Math.PI), 2: Q.axis([1,0,0], -Math.PI/2), 5: Q.axis([1,0,0], Math.PI/2), 3: Q.axis([0,0,1], Math.PI/2), 4: Q.axis([0,0,1], -Math.PI/2) };

  // ---------- light through the day (one step per round) ----------
  function L3(h) { return GL.lin(h); }
  var DAY = [ // top, horizon, deep, sun colour+power, ambient, ground bounce, haze, cloud tint, night, sun height
    { top: '#5d9fc4', hor: '#f7c9a4', deep: '#5f9fae', sun: '#ffcfa0', p: 2.3, amb: '#a9c4d8', gnd: '#8a7f86', fog: '#eabfa6', cloud: '#ffe3cf', night: 0, h: .55 },
    { top: '#2f86bd', hor: '#cfe9ea', deep: '#3c94ad', sun: '#fff0d0', p: 2.6, amb: '#b5d6e6', gnd: '#7f958c', fog: '#b9dde0', cloud: '#ffffff', night: 0, h: .95 },
    { top: '#2c7fb8', hor: '#d9efe6', deep: '#2f8ca6', sun: '#fff3da', p: 2.7, amb: '#b9dbe6', gnd: '#83978a', fog: '#b4dcdc', cloud: '#ffffff', night: 0, h: 1.05 },
    { top: '#3b86ad', hor: '#fbe0a8', deep: '#3f8f9c', sun: '#ffdd9a', p: 2.7, amb: '#bccfcf', gnd: '#94866c', fog: '#ecd3a4', cloud: '#fff1d3', night: 0, h: .75 },
    { top: '#4a5f9a', hor: '#ff9d5c', deep: '#6d6f93', sun: '#ff9c55', p: 2.6, amb: '#a99fc0', gnd: '#8c5f5c', fog: '#ea9470', cloud: '#ffc39d', night: .35, h: .48 },
    { top: '#272f63', hor: '#b5718f', deep: '#3f4a7c', sun: '#d9a0b4', p: 1.5, amb: '#7a80b6', gnd: '#4a466c', fog: '#665f92', cloud: '#9c95c6', night: .8, h: .6 },
    { top: '#0d1638', hor: '#3d5488', deep: '#1b2c56', sun: '#a9c3ff', p: 1.15, amb: '#5a6ea8', gnd: '#2f3a5e', fog: '#2c4170', cloud: '#7088bb', night: 1, h: .9 }
  ].map(function (d) { ['top', 'hor', 'deep', 'sun', 'amb', 'gnd', 'fog', 'cloud'].forEach(function (k) { d[k] = L3(d[k]); }); return d; });
  function env() {
    var x = Math.max(0, Math.min(DAY.length - 1.001, state.day)), i = Math.floor(x), t = x - i, a = DAY[i], b = DAY[i + 1], o = {};
    ['top', 'hor', 'deep', 'sun', 'amb', 'gnd', 'fog', 'cloud'].forEach(function (k) { o[k] = V.mix(a[k], b[k], t); });
    ['p', 'night', 'h'].forEach(function (k) { o[k] = a[k] + (b[k] - a[k]) * t; });
    o.sunCol = o.sun; o.sun = V.mul(o.sun, o.p); o.amb = V.mul(o.amb, .95); o.gnd = V.mul(o.gnd, .75); o.time = now;
    o.light = [-.62, o.h + .25, .5]; o.sunDir = [-.45, .02 + Math.max(0, o.h - .4) * .25, -1];
    var fl = state.flash || 0; if (fl > 0) { o.sun = V.add(o.sun, [fl, fl, fl * 1.2]); }
    return o;
  }

  // ---------- camera ----------
  var cam = { eye: [0, 17, 23], at: [0, -1, .6], fov: .62, ox: 0, oy: 0 }, goal = null, drift = 1;
  var SHOTS = {
    board: function () { return { eye: [0, 22.4, 23.6], at: [0, -1, .9], fov: .575 }; },
    dice: function () { return { eye: [0, 13.4, 13.2], at: [0, 0, .5], fov: .52 }; },
    title: function () { return { eye: [-15, 5.6, 32], at: [-.6, 5.9, 0], fov: .7 }; },
    wide: function () { return { eye: [0, 10, 38], at: [0, 0, 0], fov: .6 }; }
  };
  W.setMargins = function (l, r, t, b, ease) { state.want = [l, r, t, b]; if (!ease) state.margin = state.want; }; // panel sizes as fractions of the screen
  W.shot = function (name, dur, arg) {
    var g;
    if (name === 'island') { var p = islandPos(arg); g = { eye: [p[0] * .72, 8.2, p[2] + 13.5], at: [p[0], .3, p[2] + .1], fov: .5 }; }
    else if (name === 'fall') { p = islandPos(arg); g = { eye: [p[0] * .55, 9.5, p[2] + 17], at: [p[0], -1, p[2]], fov: .55 }; }
    else if (name === 'close') { p = islandPos(arg); g = { eye: [p[0] * .85 + 1.5, 4.6, p[2] + 9], at: [p[0], .9, p[2]], fov: .48 }; }
    else if (typeof name === 'object') g = name;
    else g = SHOTS[name]();
    var a = { eye: cam.eye.slice(), at: cam.at.slice(), fov: cam.fov }, id = (goal = {});
    if (!dur) { cam.eye = g.eye; cam.at = g.at; cam.fov = g.fov; return Promise.resolve(); }
    return tween(dur, function (t) { if (goal !== id) return; cam.eye = V.mix(a.eye, g.eye, t); cam.at = V.mix(a.at, g.at, t); cam.fov = a.fov + (g.fov - a.fov) * t; });
  };
  function camera() {
    var asp = canvas.width / canvas.height, m = state.margin || [0, 0, 0, 0], sh = state.shake, sway = [Math.sin(now * .13) * .55 * drift, Math.sin(now * .17) * .22 * drift, 0];
    var eye = V.add(cam.eye, sway), at = cam.at; if (sh > 0) { eye = V.add(eye, [Math.sin(now * 71) * sh, Math.sin(now * 83) * sh, 0]); }
    // fit: narrower free area -> wider view
    var fw = 1 - m[0] - m[1], fh = 1 - m[2] - m[3], need = 2.1, have = asp * fw / fh, k = Math.max(1, need / have) / fh;
    var fov = 2 * Math.atan(Math.tan(cam.fov / 2) * k);
    var P = M.persp(fov, asp, .5, 220, m[0] - m[1], m[3] - m[2]);
    return { eye: eye, vp: M.mul(P, M.look(eye, at, [0, 1, 0])) };
  }
  var lastCam = null;
  W.project = function (p) { if (!lastCam) return null; var q = M.point(lastCam.vp, p), r = canvas.getBoundingClientRect(); return { x: r.left + (q[0] * .5 + .5) * r.width, y: r.top + (.5 - q[1] * .5) * r.height, w: q[3], s: 26 / q[3] }; };
  W.islandPoint = function (d, x, y, z) { var I = isl[d], p = islandPos(d); return [p[0] + (x || 0), p[1] + I.y + (y || 0), p[2] + (z || 0)]; };
  W.pawnPoint = function (p) { var a = pawns[p]; return a ? [a.p[0], a.p[1] + 1.9, a.p[2]] : [0, 0, 0]; };

  // ---------- board contents ----------
  var board = E.range(12);                                    // which district stands in each place
  W.setBoard = function (b) { board = b || E.range(12); };
  W.reset = function (colors) {
    isl = board.map(function (_, d) { return { alive: true, y: 0, rot: Q.id, houses: [], anvil: 0, glow: 0, s: 1, ph: d * 1.7, bob: 1 }; });
    pawns = (colors || []).map(function (c) { return { c: GL.lin(c), d: 0, p: [0, -99, 0], hop: 0, tilt: 0 }; });
    parts = []; dice = []; state.storm = null; state.shield = null; state.stormA = 0; state.shieldA = 0; state.danger = []; state.spot = {}; state.colors = (colors || []).map(GL.lin);
    relink();
  };
  W.setColors = function (colors) { state.colors = colors.map(GL.lin); pawns.forEach(function (p, i) { if (state.colors[i]) p.c = state.colors[i]; }); };
  // Put everything exactly where the saved game says, with no animation.
  W.sync = function (s) {
    W.setBoard(s.board);
    if (pawns.length !== s.players.length || isl.length !== board.length) W.reset(s.players.map(function (p) { return p.color; }));
    s.districts.forEach(function (D, d) {
      var I = isl[d]; I.alive = D.alive; I.y = D.alive ? 0 : -60; I.rot = Q.id; I.bob = 1; I.anvil = D.anvil / s.rules.anvil; I.houses = D.houses.map(function (o) { return { o: o, s: 1 }; });
    });
    s.players.forEach(function (P, p) { pawns[p].d = P.pos; }); seat(0);
    state.storm = s.storm; state.stormA = s.storm === null ? 0 : 1; if (s.storm !== null) state.stormPos = stormAt(s.storm);
    state.shield = s.shield; state.shieldA = s.shield === null ? 0 : 1; relink();
  };
  W.setDanger = function (list) { state.danger = list || []; };
  W.setSpots = function (map) { state.spot = map || {}; };        // { district: hex colour } -> light column
  W.setDay = function (x, dur) { var a = state.day; if (!dur) { state.day = x; return Promise.resolve(); } return tween(dur, function (t) { state.day = a + (x - a) * t; }); };
  W.dayForRound = function (r, total) { return total <= 1 ? 0 : (r - 1) / (total - 1) * (DAY.length - 1); };
  function stormAt(d) { var p = islandPos(d); return [p[0], 3.1, p[2] - .6]; }

  function slot(d, k, n) { var p = islandPos(d), a = arc(k, n, 2.5, Math.min(2.7, .52 * (n - 1) + .0001)); return [p[0] + a[0], -.38 + (n > 5 && k % 2 ? .55 : 0), p[2] + a[2] * .92 + .05]; }
  function seat(dur) { // spread the balloons that share a district
    var ps = [];
    E.range(isl.length).forEach(function (d) { var here = pawns.filter(function (p) { return p.d === d && !p.moving; }); here.forEach(function (p, k) { var to = slot(d, k, here.length); if (!dur) p.p = to; else { var from = p.p.slice(); ps.push(tween(dur, function (t) { if (!p.moving) p.p = V.mix(from, to, t); })); } }); });
    return Promise.all(ps);
  }
  function relink() { // rope bridges between neighbours that still fly, chains to the middle
    links = [];
    var up = E.range(isl.length).filter(function (d) { return isl[d] && isl[d].alive; });
    up.forEach(function (d, i) {
      var e = up[(i + 1) % up.length], a = islandPos(d), b = islandPos(e), gap = (e - d + isl.length) % isl.length, len = V.len(V.sub(b, a)), dirv = V.norm(V.sub(b, a)), n = Math.max(2, Math.round((len - 4.5) / .36));
      var yaw = Math.atan2(-dirv[2], dirv[0]), mid = V.mul(V.add(a, b), .5), out = V.norm([mid[0] / 16, 0, mid[2] / 10]), bow = gap > 1 ? (gap - 1) * 1.5 : 0;
      for (var k = 0; k <= n; k++) { var t = k / n, q = V.add(V.add(a, V.mul(dirv, 2.25)), V.mul(dirv, (len - 4.5) * t)), sag = Math.sin(t * Math.PI); links.push({ kind: 'plank', p: [q[0] + out[0] * bow * sag, -.1 - sag * .25, q[2] + out[2] * bow * sag], q: Q.axis([0,1,0], yaw + Math.PI / 2 * 0), d: d }); }
    });
    E.range(isl.length).forEach(function (d) {
      if (!isl[d] || !isl[d].alive) return;
      var b = islandPos(d), l = V.len(b), u = V.norm(b), a = V.mul(u, 3.9), n = Math.max(3, Math.round((l - 6) / .24)), yaw = Math.atan2(-u[2], u[0]);
      for (var k = 0; k <= n; k++) { var t = k / n; links.push({ kind: 'link', p: [a[0] + u[0] * (l - 6) * t, -.02 - Math.sin(t * Math.PI) * .45, a[2] + u[2] * (l - 6) * t], q: Q.mul(Q.axis([0,1,0], yaw), Q.axis([1,0,0], k % 2 ? Math.PI / 2 : 0)), d: d }); }
    });
  }

  // ---------- animations ----------
  W.roll = function (vals, opt) { // throws dice onto the plaza; resolves when they stop
    opt = opt || {}; var col = opt.tint || [1, 1, 1], n = vals.length, r = seeded(1 + Math.floor(now * 997) % 99991 + vals[0] * 7);
    if (!opt.keep) dice = [];
    var made = vals.map(function (v, i) {
      var d = { v: v, s: opt.size || 1.25, tint: col, p: [0, 9, 0], q: Q.id, glow: 0 }; dice.push(d);
      var ex = opt.at ? opt.at[i][0] : (n === 1 ? 0 : -1.15 + 2.3 * i), ez = opt.at ? opt.at[i][1] : .15 + (r() - .5) * .5, sx = ex + (opt.from || 7) * (r() > .5 ? 1 : .7), sz = 5 + r() * 2;
      var fin = Q.mul(Q.axis([0,1,0], (r() - .5) * .7), UPQ[v]), ax = V.norm([r() - .5, r() * .4, -.9 + r() * .3]), turns = 11 + r() * 6, dl = i * .09, H = .16 + d.s / 2;
      return tween(1.15 + dl, function (t) {
        var u = Math.max(0, (t * (1.15 + dl) - dl) / 1.15), e = 1 - Math.pow(1 - u, 2.2), k = 1 - ease.bounce(Math.min(1, u * 1.08));
        d.p = [sx + (ex - sx) * e, H + k * 5.2 + Math.abs(Math.sin(u * 9)) * (1 - u) * .25, sz + (ez - sz) * e]; d.q = Q.mul(Q.axis(ax, turns * Math.pow(1 - u, 1.6)), fin);
      }, 'lin').then(function () { d.p = [ex, H, ez]; d.q = fin; });
    });
    return Promise.all(made);
  };
  W.clearDice = function () { var ds = dice.slice(); return tween(.25, function (t) { ds.forEach(function (d) { d.k = 1 - t; }); }, 'in').then(function () { dice = dice.filter(function (d) { return ds.indexOf(d) < 0; }); }); };
  W.glowDie = function (i, v) { if (dice[i]) dice[i].glow = v; };
  W.dicePoint = function (i) { return dice[i] ? V.add(dice[i].p, [0, .9, 0]) : [0, 1, 0]; };

  W.hop = function (p, path, onStep) {
    var P = pawns[p]; P.moving = true;
    var go = path.reduce(function (c, d, i) {
      return c.then(function () {
        var a = P.p.slice(), last = i === path.length - 1, b = V.add(islandPos(d), [0, last ? .3 : 1.4, last ? 2 : 1.2]), h = Math.min(4, 1 + V.len(V.sub(b, a)) * .16), lean = (b[0] - a[0]) > 0 ? -1 : 1;
        P.d = d;
        return tween(.36 + (path.length === 1 ? .25 : 0), function (t) { P.p = V.mix(a, b, t); P.p[1] += Math.sin(t * Math.PI) * h; P.tilt = Math.sin(t * Math.PI) * .28 * lean; }, i === 0 ? 'io' : 'lin').then(function () { if (onStep) onStep(d, last); });
      });
    }, Promise.resolve());
    return go.then(function () { P.moving = false; P.tilt = 0; dust(P.p, 5, .25); return seat(.3); });
  };
  W.addHouse = function (d, o) {
    var h = { o: o, s: 0, y: 3 }; isl[d].houses.push(h);
    return tween(.55, function (t) { h.s = Math.min(1, t * 2); h.y = 3 * (1 - t); }, 'bounce').then(function () { h.y = 0; dust(V.add(W.islandPoint(d), [0, .1, 1.4]), 7, .3); });
  };
  W.takeHouse = function (d, from, to) { var h = isl[d].houses.filter(function (x) { return x.o === from; })[0]; if (!h) return wait(.1); return tween(.6, function (t) { h.s = 1 + Math.sin(t * Math.PI) * .7; h.turn = t * TAU; if (t > .5) h.o = to; }).then(function () { h.s = 1; h.turn = 0; }); };
  W.shoot = function (p, d, on) { // the Cannon: a very high, very fast arc
    var P = pawns[p], from = P.p.slice(), to = V.add(islandPos(d), [0, 0, 2.3]), cannon = board.map(function (k) { return E.DISTRICTS[k].id; }).indexOf('cannon'), start = cannon >= 0 && isl[cannon].alive ? V.add(islandPos(cannon), [0, 1.6, .4]) : from; P.moving = true;
    return tween(.55, function (t) { P.p = V.add(V.mix(from, start, t), [0, Math.sin(t * Math.PI) * 2, 0]); }).then(function () { return wait(.35); }).then(function () {
      if (on) on('boom'); dust(start, 16, .8); state.shake = .35;
      return tween(1.25, function (t) { P.p = V.add(V.mix(start, to, t), [0, Math.sin(t * Math.PI) * 8.5, 0]); P.tilt = t * TAU * 3; state.shake = .35 * Math.max(0, 1 - t * 3); }, 'lin');
    }).then(function () { if (on) on('land'); P.tilt = 0; P.moving = false; P.d = d; dust(P.p, 10, .5); return seat(.35); });
  };
  function takeOff(d, o) { var H = isl[d].houses, k = -1; H.forEach(function (h, i) { if (h.o === o) k = i; }); return k < 0 ? null : H.splice(k, 1)[0]; }
  W.wreck = function (d, o) { var p = V.add(W.islandPoint(d), [0, .3, 1.4]); state.shake = .3; tween(.5, function (t) { state.shake = .3 * (1 - t); }); takeOff(d, o); dust(p, 14, .55); for (var i = 0; i < 14; i++) { var a = Math.random() * TAU; parts.push({ mesh: 'cube', p: p.slice(), v: [Math.cos(a) * 3, 2 + Math.random() * 4, Math.sin(a) * 3], s: .1 + Math.random() * .16, life: 1.5, t: 0, tint: state.colors[o] || [1, 1, 1], g: -12, spin: 7, ax: [Math.random(), Math.random(), Math.random()] }); } return wait(.8); };
  W.smuggle = function (d, o, to) { takeOff(d, o); dust(V.add(W.islandPoint(d), [0, .2, 1.4]), 8, .4); return wait(.45).then(function () { return W.addHouse(to, o); }); };
  W.dropAnvil = function (d, on) { var I = isl[d]; I.anvilY = 14; I.anvil++; return tween(.95, function (t) { I.anvilY = 14 * (1 - t); }, 'in').then(function () { I.anvilY = 0; if (on) on(); dust(V.add(W.islandPoint(d), [0, .3, .3]), 22, .7); state.shake = .5; tween(.7, function (t) { state.shake = .5 * (1 - t); }); return tween(.6, function (t) { I.y = -Math.sin(t * Math.PI) * .7; }); }); };
  W.moveStorm = function (d, on) {
    var to = stormAt(d), from = state.storm === null ? [to[0], 13, to[2] - 9] : state.stormPos.slice(), a0 = state.stormA; state.storm = d;
    return tween(1, function (t) { state.stormPos = V.mix(from, to, t); state.stormA = a0 + (1 - a0) * t; }).then(function () { if (on) on(); return W.strike(d); });
  };
  W.strike = function (d) { var b = { p: V.add(islandPos(d), [(Math.random() - .5) * 1.4, 4.1, .3]), t: 0 }; state.bolt = b; return tween(.35, function (t) { state.flash = Math.max(0, 1.6 - t * 2.2) * (Math.sin(t * 40) > -.3 ? 1 : .2); }, 'lin').then(function () { state.flash = 0; state.bolt = null; }); };
  W.setShield = function (d) { state.shield = d; return tween(.6, function (t) { state.shieldA = t; }, 'out'); };
  W.sail = function (p, d) { return W.hop(p, [d]); };

  function dust(p, n, s) { for (var i = 0; i < n; i++) { var a = Math.random() * TAU; parts.push({ mesh: 'puff', p: p.slice(), v: [Math.cos(a) * (1 + Math.random()), .6 + Math.random(), Math.sin(a) * (1 + Math.random())], s: s * (.4 + Math.random() * .6), life: .8, t: 0, tint: [1, .97, .9], g: 0, grow: 1.2, fade: .8, drag: 3 }); } }
  W.confetti = function (d, colors, n) { var p = d === null ? [0, 7, 4] : V.add(islandPos(d), [0, 3, 0]); for (var i = 0; i < (n || 60); i++) { var a = Math.random() * TAU, q = Math.random() * 4; parts.push({ mesh: 'cube', p: p.slice(), v: [Math.cos(a) * q, 4 + Math.random() * 5, Math.sin(a) * q], s: [.16, .02, .1], life: 3, t: 0, tint: GL.lin(colors[i % colors.length]), g: -6, spin: 6 + Math.random() * 6, ax: [Math.random(), Math.random(), Math.random()], drag: .8 }); } };

  // The big moment: chains snap, the island tips, breaks up and drops through the clouds.
  W.fall = function (d, on) {
    var I = isl[d], p0 = islandPos(d); on = on || function () {}; I.falling = true;
    on('creak');
    return tween(1.5, function (t) { state.shake = .05 + t * .12; I.y = -t * .5 + Math.sin(t * 60) * .03; I.rot = Q.axis([1, 0, .6], Math.sin(t * 9) * .03 + t * .06); }, 'lin').then(function () {
      on('snap'); I.alive = false; relink();
      links.concat(); for (var i = 0; i < 26; i++) parts.push({ mesh: 'link', p: V.add(V.mul(p0, .35 + Math.random() * .5), [0, 0, 0]), v: [(Math.random() - .5) * 5, 2 + Math.random() * 4, (Math.random() - .5) * 5], s: 1.2, life: 2.4, t: 0, tint: [1,1,1], g: -14, spin: 9, ax: [Math.random(), Math.random(), 1] });
      state.shake = .4;
      return tween(.35, function (t) { state.shake = .4 * (1 - t * .6); I.y = -.5 - t * .5; });
    }).then(function () {
      on('fall'); var rocks = 34;
      for (var i = 0; i < rocks; i++) { var a = Math.random() * TAU, q = Math.random() * 2.2; parts.push({ mesh: 'cube', p: V.add(p0, [Math.cos(a) * q, -Math.random() * 1.5, Math.sin(a) * q]), v: [Math.cos(a) * 2.4, Math.random() * 4, Math.sin(a) * 2.4], s: .12 + Math.random() * .38, life: 3, t: 0, tint: GL.lin(['#a8744a', '#8a5f49', '#c9925c', '#74524a'][i % 4]), g: -13, spin: 5, ax: [Math.random(), Math.random(), Math.random()] }); }
      dust(V.add(p0, [0, -1, 0]), 16, 1);
      return tween(2.1, function (t) { I.y = -1 - 26 * t * t; I.rot = Q.mul(Q.axis([1, .2, .5], .06 + t * 1.3), Q.id); state.shake = .22 * (1 - t); }, 'lin');
    }).then(function () { on('splash'); for (var i = 0; i < 26; i++) { var a = Math.random() * TAU; parts.push({ mesh: 'puff', p: V.add(p0, [Math.cos(a) * 1.5, -11, Math.sin(a) * 1.5]), v: [Math.cos(a) * 4, 5 + Math.random() * 6, Math.sin(a) * 4], s: .8 + Math.random() * 1.2, life: 2.2, t: 0, tint: [1, .98, .94], g: -3, grow: 1, fade: .9, drag: 1.4 }); } state.shake = 0; I.falling = false; I.houses = []; I.anvil = 0; I.y = -60; I.rot = Q.id; if (state.shield === d) state.shield = null; return wait(.7); });
  };
  W.clearRound = function () { var a = state.stormA, b = state.shieldA; return tween(.6, function (t) { state.stormA = a * (1 - t); state.shieldA = b * (1 - t); state.stormPos[1] += .06; }).then(function () { state.storm = null; state.shield = null; }); };
  W.parachute = function (p, d) { return W.hop(p, [d]); };
  W.balloonLift = function (p) { var P = pawns[p], y = P.p[1]; return tween(.7, function (t) { P.p[1] = y + Math.sin(t * Math.PI) * .7; }); };

  // ---------- drawing ----------
  var B4 = function (p, q, s) { return M.trs(p, q || Q.id, s || 1); };
  function draw() {
    var en = env(), list = items; list.length = 0;
    function add(mesh, m, o) { o = o || {}; o.mesh = meshes[mesh]; o.m = m; list.push(o); }
    // cloud sea
    var sp = 60, cx = (now * .5) % sp;
    for (var i = -2; i <= 2; i++) for (var j = -2; j <= 1; j++) add('sea', B4([i * sp + cx, -13.5, j * sp - 8]), { tint: V.mul(V.mix(en.cloud, en.deep, .1), 1.06), soft: 1, cast: false });
    for (i = 0; i < 7; i++) add('islet', B4([-44 + i * 15 + Math.sin(i * 5) * 5, -5.5 + Math.sin(now * .3 + i) * .4 + (i % 3) * 2.4, -30 - (i * 37 % 26)], Q.axis([0,1,0], i), 1.1 + (i % 3) * .6), { cast: false });
    add('hub', B4([0, Math.sin(now * .5) * .05, 0]));
    for (i = 0; i < links.length; i++) { var l = links[i], I = isl[l.d]; if (I.falling && l.kind === 'link') { add(l.kind, B4(V.add(l.p, [0, Math.sin(now * 50 + i) * .05, 0]), l.q), { glow: [.5, .08, 0], cast: false }); } else add(l.kind, B4(l.p, l.q), { cast: l.kind === 'plank' ? undefined : false }); }
    for (var d = 0; d < isl.length; d++) {
      I = isl[d]; if (!I.alive && !I.falling) continue;
      var p = islandPos(d), bob = I.falling ? 0 : Math.sin(now * .8 + I.ph) * .07 * I.bob, base = B4([p[0], I.y + bob, p[2]], I.rot, I.s), dz = state.danger.indexOf(d) >= 0, pulse = .5 + .5 * Math.sin(now * 4);
      add('isl' + board[d], base, { glow: I.glow ? [I.glow, I.glow * .8, I.glow * .3] : dz ? [.16 * pulse, 0, 0] : null });
      I.houses.forEach(function (h, k) { var s = houseSlot(k), a = Math.atan2(s[0], s[2]); add('house', M.mul(base, B4([s[0], .03 + (h.y || 0), s[2] * .86 + .1], Q.axis([0,1,0], a * .6 + (h.turn || 0)), 1.12 * h.s + .0001)), { tint: state.colors[h.o] }); });
      for (var k = 0; k < I.anvil; k++) add('anvil', M.mul(base, B4([-.15 + (k % 2) * .5, .03 + Math.floor(k / 2) * .62 + (k === I.anvil - 1 ? I.anvilY || 0 : 0), .62], Q.axis([0,1,0], .4 + k), 1.25)));
      var id = E.DISTRICTS[board[d]].id;
      if (id === 'fair') add('wheel', M.mul(base, B4([.38, 1.6, -.77], Q.axis([0,0,1], now * .35), 1.08)));
      if (id === 'weather') add('rotor', M.mul(base, B4([-.11, 1.95, -.2], Q.axis([0,0,1], now * 1.7), .85)));
      if (id === 'harbor') add('ship', M.mul(base, B4([1.1, .75 + Math.sin(now * 1.1) * .08, -.75], Q.axis([0,1,0], .5), .95)));
      if (dz) add('ringMark', M.mul(base, B4([0, -.12, 0], Q.id, 1 + pulse * .035)), { tint: [.9, .035 + .05 * pulse, .02], cast: false, flat: 1 });
      if (state.spot[d]) add('pin', M.mul(base, B4([0, 3.5 + Math.abs(Math.sin(now * 3.4)) * .55, 0], Q.axis([0,1,0], now * 1.6))), { tint: V.mul(GL.lin(state.spot[d]), 1.25), glow: V.mul(GL.lin(state.spot[d]), .35), cast: false });
      if (state.spot[d]) add('ringMark', M.mul(base, B4([0, .06, 0], Q.id, .93)), { tint: GL.lin(state.spot[d]), flat: 1, cast: false });
      if (state.shield === d && state.shieldA > 0) add('dome', M.mul(base, B4([0, -.1, 0], Q.id, state.shieldA)), { alpha: .75, fres: 1.6, soft: 1, cast: false, glow: [.05, .25, .22] });
    }
    pawns.forEach(function (P, i) { if (P.p[1] < -50) return; var y = Math.sin(now * 1.6 + i * 1.3) * .06; add('balloon', B4([P.p[0], P.p[1] + y, P.p[2]], Q.axis([0,0,1], P.tilt + Math.sin(now * 1.1 + i) * .03), P.big || 1), { tint: P.c, glow: P.glow ? V.mul(P.c, .35 + .25 * Math.sin(now * 5)) : null }); });
    dice.forEach(function (x) { add('die', B4(x.p, x.q, x.s * (x.k === undefined ? 1 : Math.max(.001, x.k))), { tint: x.tint, glow: x.glow ? [x.glow * .4, x.glow * .25, 0] : null }); });
    if (state.storm !== null && state.stormA > .02) {
      var sP = V.add(state.stormPos, [0, Math.sin(now * .9) * .12, 0]); add('storm', B4(sP, Q.axis([0,1,0], Math.sin(now * .2) * .3), state.stormA * .72), { soft: .5, glow: state.flash ? [.5, .5, .7] : null });
      for (i = 0; i < 26; i++) { var h = (i * .618 + now * 1.5) % 1; add('drop', B4([sP[0] + Math.sin(i * 12.9) * 1.4, sP[1] - .2 - h * 2.8, sP[2] + .5 + Math.cos(i * 7.3) * 1.2]), { cast: false, alpha: .55 * state.stormA, soft: 1 }); }
    }
    if (state.bolt) add('bolt', B4(state.bolt.p), { cast: false });
    parts.forEach(function (q) { var f = q.t / q.life, s = q.s; if (q.grow) s = q.s * (1 + f * q.grow); if (!q.fade && f > .75) s = typeof s === 'number' ? s * (1 - f) * 4 : s.map(function (x) { return x * (1 - f) * 4; }); add(q.mesh, B4(q.p, q.spin ? Q.axis(q.ax, q.t * q.spin) : Q.id, s), { tint: q.tint, alpha: q.fade ? Math.max(.01, q.fade * (1 - f)) : 1, soft: q.fade ? 1 : 0, cast: !q.fade }); });
    lastCam = camera(); R.render(list, en, lastCam); W.night = en.night;
  }

  // One step of time. The game calls it from requestAnimationFrame; the film renderer calls it with a fixed dt.
  W.tick = function (dt) {
    dt *= W.speed; now += dt;
    if (state.want && state.margin !== state.want) state.margin = V.mix(state.margin, state.want, 1 - Math.exp(-dt * 5));
    var run = tweens; tweens = [];
    run.forEach(function (w) { w.t += dt; var t = Math.min(1, w.t / w.d); if (w.fn) w.fn(w.e(t)); if (t >= 1) w.res(); else tweens.push(w); });
    parts = parts.filter(function (q) { q.t += dt; q.v[1] += q.g * dt; if (q.drag) q.v = V.mul(q.v, Math.max(0, 1 - q.drag * dt)); q.p = V.add(q.p, V.mul(q.v, dt)); return q.t < q.life; });
    if (W.skip) lastCam = camera(); else draw(); // the film renderer skips drawing while it winds forward
  };
  W.busy = function () { return tweens.length; };
  W.pawnGlow = function (p) { pawns.forEach(function (x, i) { x.glow = i === p; x.big = i === p ? 1.18 : 1; }); };
  W.resize = function () { var dpr = Math.min(root.devicePixelRatio || 1, 2), w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr), cap = 2560; if (w > cap) { h = Math.round(h * cap / w); w = cap; } if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } };
  W.start = function () {
    var last = 0; function frame(t) { var dt = Math.min(.05, (t - last) / 1000 || .016); last = t; W.resize(); W.tick(dt); if (W.onframe) W.onframe(); requestAnimationFrame(frame); } requestAnimationFrame(frame);
  };
  W.init = function (c) { canvas = c; W.resize(); R = new GL.Renderer(c); makeMeshes(); W.reset([]); };
  // A square postcard of one district, used for cards and labels (tools/portraits.py saves them as files).
  W.portrait = function (type, size, day) {
    var d = type % 12, was = board; board = E.range(12); board[d] = type;
    var keep = [cam.eye, cam.at, cam.fov, state.day, drift, canvas.width, canvas.height, state.margin, now], p = islandPos(d);
    W.reset([]); isl.forEach(function (I, i) { if (i !== d) I.alive = false; }); links = []; meshes.hub0 = meshes.hub; meshes.hub = { vao: meshes.hub.vao, n: 0 };
    canvas.width = canvas.height = size; state.margin = state.want = null; state.day = day; drift = 0; now = 3 + d;
    cam.eye = [p[0] + 2.2, 3.1, p[2] + 11]; cam.at = [p[0], .35, p[2]]; cam.fov = .44; draw(); var url = canvas.toDataURL('image/jpeg', .9);
    meshes.hub = meshes.hub0; cam.eye = keep[0]; cam.at = keep[1]; cam.fov = keep[2]; state.day = keep[3]; drift = keep[4]; canvas.width = keep[5]; canvas.height = keep[6]; state.margin = state.want = keep[7]; now = keep[8]; board = was; W.reset([]); return url;
  };
  W.DRIFT = function (x) { drift = x; };
})(typeof globalThis !== 'undefined' ? globalThis : this);
