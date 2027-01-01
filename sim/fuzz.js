/* Tries to break the rules: plays random games, checks every invariant after every move,
 * and test-applies EVERY legal move at sampled positions. SIM = { from, to } seeds. */
(function () {
  var E = Engine, C = globalThis.SIM || { from: 1, to: 2000 }, seen = {}, branch = 0, moves = 0, games = 0, minMoves = 1e9, longest = 0;
  function rng(seed) { return function () { seed = (seed + 0x6D2B79F5) | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function bad(s, why, mv) { throw new Error(why + ' | last move ' + JSON.stringify(mv) + ' | ' + JSON.stringify(s)); }
  function check(s, mv, before, ev) {
    s.players.forEach(function (P) {
      if (!(P.coins >= 0) || P.coins !== Math.floor(P.coins)) bad(s, 'coins broken', mv);
      if (!s.districts[P.pos].alive) bad(s, 'pawn on a fallen district', mv);
      if (P.homeless !== !s.districts[P.home].alive) bad(s, 'homeless flag wrong', mv);
      if (P.shares < 0 || P.extra < 0) bad(s, 'shares or votes broken', mv);
      if (P.unmasked && !P.homeless && E.suspects(s, s.players.indexOf(P))[0] !== P.home) bad(s, 'unmasked wrongly', mv);
      if (E.suspects(s, s.players.indexOf(P)).indexOf(P.home) < 0) bad(s, 'clues rule out the true Home', mv);
      if (P.home === P.rival) bad(s, 'home equals rival', mv);
      if (P.not.indexOf(P.home) >= 0 || P.among.some(function (a) { return a.indexOf(P.home) < 0; })) bad(s, 'a clue lied', mv);
    });
    if (!/duel|casino/.test(s.phase) && Object.keys(s.bets).length) bad(s, 'bets left open', mv);
    if (Object.keys(s.bets).join() !== Object.keys(s.stakes).join() || Object.keys(s.stakes).some(function (q) { return !(s.stakes[q] >= 1 && s.stakes[q] <= 5) || +q === s.duel?.p || +q === s.duel?.who; })) bad(s, 'stakes broken', mv);
    if (s.deals.length && /round|final|over/.test(s.phase)) bad(s, 'a deal outlived its round', mv);
    if (new Set(s.board).size !== s.districts.length) bad(s, 'board broken', mv);
    var up = E.alive(s).length, fallen = s.districts.length - up;
    if (fallen !== s.fallen.length) bad(s, 'fallen count', mv);
    s.districts.forEach(function (D) { if (D.houses.length > s.rules.houseMax || (!D.alive && (D.houses.length || D.anvil))) bad(s, 'houses broken', mv); });
    if (s.phase !== 'over' && s.phase !== 'final') {
      var dn = E.danger(s);
      if (dn.length !== 3 || dn[0] === dn[1] || dn[1] === dn[2] || dn[0] === dn[2]) bad(s, 'not exactly three in danger', mv);
      dn.forEach(function (d) { if (!s.districts[d].alive || d === s.shield) bad(s, 'illegal nominee', mv); });
    }
    if (s.phase === 'act') E.legalMoves(s).forEach(function (m) {
      if (m.t === 'unmask' && (s.players[m.who].unmasked || E.suspects(s, m.who).length < 2)) bad(s, 'unmasking a Home everybody knows', m);
      if (m.t === 'power' && m.target !== undefined && E.at(s, s.players[E.current(s)].pos).id === 'observatory' && (s.players[m.target].among.length || E.suspects(s, m.target).length < 4)) bad(s, 'spying on somebody twice', m);
    });
    if (s.phase === 'over') { if (up !== s.districts.length - s.rounds) bad(s, 'wrong number of falls', mv); if (!s.winner.length) bad(s, 'no winner', mv); }
    else if (!E.legalMoves(s).length) bad(s, 'STUCK: no legal move', mv);
    // the event list must explain every coin (the TV animates from it)
    var delta = s.players.map(function (P, i) { return P.coins - before[i]; });
    ev.forEach(function (e) {
      if (e.e === 'coins') delta[e.p] -= e.n;
      if (e.e === 'pay') { delta[e.from] += e.n; delta[e.to] -= e.n; }
      if (e.e === 'tips') e.list.forEach(function (t) { delta[t.p] -= t.n; });
    });
    if (delta.some(function (x) { return x; })) bad(s, 'unexplained coins ' + delta, mv);
  }
  function fill(s, m, r) { var quiet = r() < .1 ? 1 : r() < .5 ? .3 : 0; return m.t === 'vote' ? { t: 'vote', votes: s.players.map(function () { return r() < quiet ? null : s.nominees[Math.floor(r() * 3)]; }) } : m; }
  for (var seed = C.from; seed < C.to; seed++) {
    var r = rng(seed), n = 3 + seed % 8, small = n <= E.SMALL.max && seed % 3 > 0, rounds = (small ? [3, 4, 5, 6] : [5, 6, 7, 8])[Math.floor(r() * 4)];
    // bias makes some games house-heavy, some broke, some power-heavy
    var bias = ['', 'build', 'power', 'unmask', 'busk'][seed % 5];
    var s = E.createGame({ players: E.range(n).map(function (i) { return { name: 'P' + i, color: i }; }), seed: seed, rounds: rounds, rules: Object.assign({}, seed % 4 === 0 ? { startCoins: 0 } : null, small ? E.SMALL.rules : null), places: small ? E.SMALL.places : E.N, board: seed % 6 ? 'mixed' : 'classic', chars: seed % 7 > 0 });
    var k = 0;
    while (s.phase !== 'over') {
      var list = E.legalMoves(s), pref = list.filter(function (m) { return m.t === bias; });
      if (seed % 9 === 0 || k % 37 === 0) list.concat(E.charMoves(s).slice(0, 40), E.betMoves(s)).forEach(function (m) {
        var b = s.players.map(function (P) { return P.coins; }), x = E.apply(s, fill(s, m, r)); branch++; check(x.state, m, b, x.events);
      });
      var mv = fill(s, pref.length && r() < 0.7 ? pref[Math.floor(r() * pref.length)] : list[Math.floor(r() * list.length)], r);
      if (s.phase === 'final' || (s.duel && s.duel.a)) s.players.forEach(function (P, i) { try { E.apply(s, { t: 'give', from: i, to: (i + 1) % n, n: 1 }); } catch (e) { return; } bad(s, 'a gift after the last fall, or between the rolls of a duel', null); });
      if (r() < 0.05 && E.dealsOpen(s)) { var f = Math.floor(r() * n), t = (f + 1) % n; if (s.players[f].coins) mv = { t: 'give', from: f, to: t, n: 1 + Math.floor(r() * s.players[f].coins) }; }
      var side = [], roll = r();
      if (roll < .12) side = E.charMoves(s); else if (roll < .5) side = E.betMoves(s);
      else if (roll < .55) { var df = Math.floor(r() * n), dt = (df + 1 + Math.floor(r() * (n - 1))) % n, dd = Math.floor(r() * s.districts.length), dn = 1 + Math.floor(r() * 6); if (E.canDeal(s, df, dt, dn, dd)) side = [{ t: 'deal', from: df, to: dt, n: dn, d: dd, keep: r() < .5 }]; }
      if (side.length) mv = side[Math.floor(r() * side.length)];
      var before = s.players.map(function (P) { return P.coins; });
      seen[s.phase + '>' + mv.t + (mv.t === 'power' ? ':' + E.at(s, s.players[E.current(s)].pos).id : mv.t === 'char' ? ':' + s.players[mv.p].char : mv.t === 'vote' && mv.votes.every(function (v) { return v === null; }) ? ':nobody' : '')] = 1; seen['sky:' + s.forecast] = 1;
      var o = E.apply(s, mv); s = o.state; check(s, mv, before, o.events); moves++; k++;
      if (k > 20000) bad({}, 'ENDLESS seed ' + seed, mv);
    }
    longest = Math.max(longest, k); games++;
  }
  print(JSON.stringify({ games: games, moves: moves, branches: branch, longest: longest, situations: Object.keys(seen).length }));
})();
