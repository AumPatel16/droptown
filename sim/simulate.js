/* Balance report, one section per process. Use sim/run.sh to run them all at once.
 * SIM = { section: 'main' | 'style:<name>' | 'size:<n>', games, rules, rounds } */
(function () {
  var E = Engine, B = Bots, C = globalThis.SIM || {}, G = C.games || 400;
  function rng(seed) { return function () { seed = (seed + 0x6D2B79F5) | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function play(n, seed, styles) {
    var r = rng(seed * 7919 + 13), ps = E.range(n).map(function (i) { return { name: 'P' + i, color: i, cpu: true }; });
    var s = E.createGame({ players: ps, seed: seed, rounds: C.rounds, places: C.places, rules: C.rules, board: C.board || 'mixed', chars: C.chars !== false }), tells = B.newTells(n);
    var log = { act: {}, landed: {}, lead: [], moves: 0, tie: 0, unR: 0, unW: 0, bets: 0, used: {}, byP: E.range(n).map(function () { return {}; }), first: null };
    while (s.phase !== 'over') {
      var p = s.phase === 'tie' ? E.underdog(s) : E.current(s), mv, extra = [];
      if (s.phase === 'act') extra = [p]; if (s.phase === 'reveal') extra = E.range(n).sort(function () { return r() - .5; });
      extra.forEach(function (q) { var m = s.players[q].char && B.chooseChar(s, q, styles[q], r); if (m) { log.used[s.players[q].char] = 1; var y = E.apply(s, m, true); B.observe(tells, y.events); } });
      if (E.betsOpen(s)) E.range(n).forEach(function (q) { var m = B.chooseBet(s, q, r); if (m) { log.bets++; E.apply(s, m, true); } });
      if (s.phase === 'vote') {
        mv = { t: 'vote', votes: E.range(n).map(function (q) { return B.chooseVote(s, q, styles[q], r); }) };
        log.lead.push(E.range(n).map(function (q) { return s.players[q].coins + s.rules.houseEnd * E.houseCount(s, q); }));
      } else mv = B.choose(s, tells, styles[p], r);
      if (s.phase === 'act') {
        var id = E.at(s, s.players[p].pos).id, key = mv.t === 'power' ? id : mv.t;
        log.landed[id] = (log.landed[id] || 0) + 1; log.act[key] = (log.act[key] || 0) + 1; log.byP[p][key] = (log.byP[p][key] || 0) + 1;
      }
      if (s.phase === 'tie') log.tie++;
      if (log.first === null && s.order.length) log.first = s.order[0];
      var x = E.apply(s, mv, true); s = x.state; B.observe(tells, x.events);
      x.events.forEach(function (e) { if (e.e === 'unmask') { if (e.right) log.unR++; else log.unW++; } });
      if (++log.moves > 5000) throw new Error('endless game, seed ' + seed);
    }
    return { s: s, log: log };
  }
  function pct(a, b) { return (100 * a / b).toFixed(1) + '%'; }
  function avg(a) { return a.reduce(function (x, y) { return x + y; }, 0) / a.length; }
  function pad(x, n) { x = String(x); while (x.length < n) x += ' '; return x; }
  function all(n, st) { return E.range(n).map(function () { return st; }); }
  if (C.smartBuild) B.STYLES.smart.build = C.smartBuild;
  var part = (C.section || 'main').split(':');

  if (part[0] === 'main') {
    var act = {}, landed = {}, seat = [0, 0, 0, 0, 0, 0, 0], tot = [], wt = [], margin = [], hw = [0, 0, 0, 0], ties = 0, uR = 0, uW = 0, shared = 0, leadWin = [], actWin = {}, parts = { coins: 0, houses: 0, rival: 0, home: 0 };
    for (var g = 0; g < G; g++) {
      var o = play(7, g + 1, all(7, 'smart')), s = o.s, L = o.log, k;
      for (k in L.act) act[k] = (act[k] || 0) + L.act[k];
      for (k in L.landed) landed[k] = (landed[k] || 0) + L.landed[k];
      s.final.forEach(function (f, q) {
        tot.push(f.total); var w = s.winner.indexOf(q) >= 0 ? 1 / s.winner.length : 0;
        seat[(q - L.first + 7) % 7] += w;
        if (f.home) { hw[0] += w; hw[1]++; } else { hw[2] += w; hw[3]++; }
        for (k in parts) parts[k] += f[k];
        for (k in L.byP[q]) { actWin[k] = actWin[k] || [0, 0]; actWin[k][0] += w * L.byP[q][k]; actWin[k][1] += L.byP[q][k]; }
      });
      var so = s.final.map(function (f) { return f.total; }).sort(function (a, b) { return b - a; });
      wt.push(so[0]); margin.push(so[0] - so[1]); if (s.winner.length > 1) shared++;
      ties += L.tie; uR += L.unR; uW += L.unW;
      L.lead.forEach(function (row, i) { var m = Math.max.apply(null, row), who = row.indexOf(m); leadWin[i] = (leadWin[i] || 0) + (s.winner.indexOf(who) >= 0 ? 1 : 0); });
    }
    print('7 smart players, ' + G + ' games: avg ' + avg(tot).toFixed(1) + ', winner ' + avg(wt).toFixed(1) + ', margin ' + avg(margin).toFixed(1) + ', shared wins ' + pct(shared, G));
    print('score made of: ' + Object.keys(parts).map(function (k) { return k + ' ' + (parts[k] / tot.length).toFixed(1); }).join(', '));
    print('win rate by seat (fair 14.3%): ' + seat.map(function (x) { return pct(x, G); }).join(' '));
    print('Home stands (' + pct(hw[1], tot.length) + ' of players): wins ' + pct(hw[0], hw[1]) + '. Home fell: wins ' + pct(hw[2], hw[3]));
    print('visible leader before vote N wins: ' + leadWin.map(function (x) { return pct(x, G); }).join(' '));
    print('ties ' + (ties / G).toFixed(2) + '/game, unmaskings ' + ((uR + uW) / G).toFixed(2) + '/game, right ' + pct(uR, uR + uW));
    print(pad('action', 14) + pad('per game', 10) + pad('chosen there', 14) + 'user wins');
    Object.keys(act).sort(function (a, b) { return act[b] - act[a]; }).forEach(function (k) {
      print(pad(k, 14) + pad((act[k] / G).toFixed(2), 10) + pad(landed[k] ? pct(act[k], landed[k]) : '-', 14) + pct(actWin[k][0], actWin[k][1]));
    });
  }
  if (part[0] === 'chars') { // does any secret character, or any starting board, win too often?
    var cw = {}, cn = {}, cu = {}, sum = {}, nb = 0;
    for (g = 0; g < G; g++) {
      var z = play(7, g + 1 + (C.from || 0), all(7, 'smart')); nb += z.log.bets;
      z.s.players.forEach(function (P, q) { var id = P.char; cn[id] = (cn[id] || 0) + 1; sum[id] = (sum[id] || 0) + z.s.final[q].total; cu[id] = (cu[id] || 0) + (P.charKnown ? 1 : 0); if (z.s.winner.indexOf(q) >= 0) cw[id] = (cw[id] || 0) + 1 / z.s.winner.length; });
    }
    print('CHARS ' + JSON.stringify({ w: cw, n: cn, u: cu, s: sum, bets: nb, games: G }));
  }
  if (part[0] === 'style') {
    var w = 0;
    for (var i = 0; i < G; i++) { var c = i % 7, r = play(7, i + 1, E.range(7).map(function (q) { return q === c ? part[1] : 'smart'; })); if (r.s.winner.indexOf(c) >= 0) w += 1 / r.s.winner.length; }
    print('one ' + pad(part[1], 10) + ' vs six smart: wins ' + pct(w, G));
  }
  if (part[0] === 'size') {
    var n = +part[1], a = [], m = [], h = 0, mv = 0;
    for (var j = 0; j < G; j++) { var q = play(n, j + 1, all(n, 'smart')); var t = q.s.final.map(function (f) { if (f.home) h++; return f.total; }).sort(function (x, y) { return y - x; }); a.push(avg(t)); m.push(t[0] - t[1]); mv += q.log.moves; }
    print(pad(n + ' players', 12) + 'avg ' + avg(a).toFixed(1) + ', margin ' + avg(m).toFixed(1) + ', homes saved ' + pct(h, n * G));
  }
})();
