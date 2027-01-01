/* Computer players. Also the test pilots for sim/simulate.js.
 * They only use what a person at the table could know: public state, their own card,
 * and "tells" (suspicion weights built from what everybody has watched happen). */
(function (root) {
  'use strict';
  var E = root.Engine;

  // ---------- tells: how suspicious each district looks as each player's Home ----------
  function newTells(n) { return E.range(n).map(function () { return E.range(E.N).map(function () { return 1; }); }); }
  function observe(tells, events) {
    events.forEach(function (e) {
      if (e.e === 'swap') Object.keys(tells[e.p]).forEach(function (d) { tells[e.p][d] = 1; });
      if (e.e === 'votes') e.votes.forEach(function (v, q) {
        if (v === null) return;
        Object.keys(e.tally).forEach(function (n) { tells[q][n] *= +n === v ? 0.25 : 1.2; });
      });
      if (e.e === 'shield') tells[e.p][e.d] *= 2.5;
      if (e.e === 'anvil') tells[e.p][e.d] *= 0.3;
      if (e.e === 'storm') tells[e.p][e.d] *= 0.4;
      if (e.e === 'build') tells[e.p][e.d] *= 1.4;
    });
    return tells;
  }
  function belief(s, tells, q) {
    var sus = E.suspects(s, q), sum = 0, best = null;
    sus.forEach(function (d) { sum += tells[q][d]; if (best === null || tells[q][d] > tells[q][best]) best = d; });
    return { d: best, p: best === null ? 0 : tells[q][best] / sum };
  }

  // ---------- judging the future ----------
  function survival(s, d, dangerNow) {
    if (!s.districts[d].alive) return 0;
    var A = E.alive(s).length, voted = s.phase === 'round' || s.phase === 'final' || s.phase === 'over';
    var falls = s.rounds - s.round + (voted ? 0 : 1);
    if (falls <= 0) return 1;
    var now = voted ? 0 : dangerNow.indexOf(d) >= 0 ? 0.3 : 0.03;
    var left = voted ? falls : falls - 1, A2 = voted ? A : A - 1;
    var base = Math.max(0, (A2 - left) / A2);
    var heavy = Math.min(0.25, 0.04 * E.weight(s, d));
    return (1 - now) * Math.max(0.05, base - (left > 0 ? heavy : 0));
  }
  function houseValue(s, d, dangerNow) {
    var A = E.alive(s).length, S = survival(s, d, dangerNow), left = Math.max(0, s.rounds - s.round);
    var perRound = s.players.length / A * s.rules.tip;
    var turnsLeft = s.order.length ? (s.order.length - 1 - s.turn) / s.order.length : 0;
    return perRound * (turnsLeft * (s.forecast === 'gold' ? 2 : 1) + left * (1 + S) / 2 * 0.85) + s.rules.houseEnd * S;
  }
  // What losing district d would cost player p.
  function stake(s, p, d, style, dn) {
    var P = s.players[p], v = 0, R = s.rules, S = survival(s, d, dn);
    s.districts[d].houses.forEach(function (o) { if (o === p) v += houseValue(s, d, dn); });
    if (P.home === d) v += (R.homeEnd - R.relief) * style.home * Math.max(S, 0.3);
    if (P.rival === d) v -= R.rivalEnd * style.home;
    if (P.pos === d) v += R.rescue;
    return v;
  }

  var STYLES = {
    smart:     { home: 1, build: 1.5, power: 0, unmask: 0, noise: 0.8 },
    builder:   { home: 1, build: 6, power: -4, unmask: -9, noise: 0.8 },
    schemer:   { home: 1, build: -3, power: 4, unmask: 0, noise: 0.8 },
    detective: { home: 1, build: 0, power: 0, unmask: 3, noise: 0.8 },
    drifter:   { home: 0, build: 0, power: 0, unmask: 0, noise: 0.8 },   // ignores its secret card
    miser:     { home: 1, build: -99, power: 0, unmask: 0, noise: 0.8 }, // never builds
    casual:    { home: 0.6, build: 1, power: 1, unmask: -1, noise: 3 },
    random:    null
  };

  function threat(s, q, p) { // how much p wants to hurt q: richer is a better target
    return s.players[q].coins + 5 * E.houseCount(s, q);
  }

  function scoreAction(s, p, mv, tells, style, r) {
    var R = s.rules, P = s.players[p], d = P.pos, dn = E.danger(s), v = 0;
    function shift(change) { // effect of a changed danger list on the things p cares about
      var t = E.clone(s); change(t);
      var dn2 = E.danger(t), sum = 0;
      E.alive(s).forEach(function (x) {
        var a = dn.indexOf(x) >= 0, b = dn2.indexOf(x) >= 0;
        if (a === b) return;
        var st = stake(s, p, x, style, dn);
        sum += (a ? 0.27 : -0.27) * st;
      });
      return sum;
    }
    switch (mv.t) {
      case 'busk': return R.busk;
      case 'build':
        v = houseValue(s, d, dn) - E.houseCost(s) + shift(function (t) { t.districts[d].houses.push(p); });
        if (P.rival === d) v -= 2; if (P.home === d) v -= 1;
        return v + style.build;
      case 'unmask':
        var b = belief(s, tells, mv.who), pr = mv.guess === b.d ? b.p : 0;
        if (P.home === mv.guess) pr *= 0.8;
        return pr * Math.min(R.unmaskWin, s.players[mv.who].coins) - (1 - pr) * R.unmaskLose + style.unmask;
      case 'power':
        var x = mv.target, sp = style.power;
        switch (E.at(s, d).id) {
          case 'casino': return 4.4 + sp;
          case 'bank': return R.interest * (s.rounds - s.round) * (.6 + .4 * survival(s, d, dn)) - R.share + sp;
          case 'market': // worth most when somebody you care about is in danger
            var hot = dn.map(function (z) { return stake(s, p, z, style, dn); }); return R.fateCoins + .12 * (Math.max.apply(null, hot) - Math.min.apply(null, hot)) + sp;
          case 'fair': return R.fair * (s.players.length - 1) * .417 + sp;
          case 'press': return R.fateCoins + (x === undefined ? 0 : .5 + 0.02 * threat(s, x, p)) + sp;
          case 'scrapyard':
            if (x === undefined) return R.fateCoins + sp;
            return R.fateCoins + .22 * houseValue(s, x.d, dn) + .02 * threat(s, x.p, p) + shift(function (t) { var H = t.districts[x.d].houses; H.splice(H.indexOf(x.p), 1); }) + sp;
          case 'cannon':
            var mine = 0, theirs = 0; s.districts[x.to].houses.forEach(function (o) { if (o === p) mine++; else theirs++; });
            return R.fateCoins + (mine - .2 * theirs) * R.tip * (s.forecast === 'gold' ? 2 : 1) + (dn.indexOf(x.to) >= 0 ? .3 : 0) + .01 * threat(s, x.who, p) + sp;
          case 'townhall': return R.taxBase + R.tax * s.players.filter(function (Q) { return Q.coins > P.coins; }).length + sp;
          case 'greenhouse': return R.harvest * E.houseCount(s, p) + sp;
          case 'den': return Math.min(R.steal, s.players[x].coins) + 0.03 * threat(s, x, p) + sp;
          case 'arena': return 0.556 * Math.min(R.duelWin, s.players[x].coins) - 0.444 * R.duelLose + 0.03 * threat(s, x, p) + sp;
          case 'clocktower': return 6 + sp;
          case 'harbor':
            var t = E.clone(s); t.players[p].pos = x;
            var own = s.districts[x].houses.filter(function (o) { return o === p; }).length;
            var best = R.busk;
            if (t.districts[x].houses.length < R.houseMax && P.coins >= E.houseCost(s)) best = Math.max(best, houseValue(s, x, dn) - E.houseCost(s) + style.build);
            if (E.at(s, x).id !== 'harbor') { var T = E.powerTargets(t, x, p); if (T) best = Math.max(best, quick(t, p, x)); }
            return best + own * R.tip + sp;
          case 'exchange': return houseValue(s, x.d, dn) - R.takeover + 1 + 0.03 * threat(s, x.p, p) + sp;
          case 'lighthouse': return R.fateCoins + shift(function (t) { t.shield = x; }) + sp;
          case 'foundry': return R.fateCoins + 1.3 * shift(function (t) { t.districts[x].anvil += R.anvil; }) - 0.05 * stake(s, p, x, style, dn) + sp;
          case 'weather': return R.fateCoins + shift(function (t) { t.storm = x; }) + sp;
          case 'observatory':
            if (x === undefined) return R.fateCoins + sp;
            return R.fateCoins + 0.8 + 0.02 * threat(s, x, p) - 0.6 * s.players[x].among.length + sp;
        }
    }
    return v;
  }
  function quick(s, p, x) { // rough worth of a power without choosing its target
    var R = s.rules, id = E.at(s, x).id;
    if (id === 'townhall') return R.taxBase + R.tax * s.players.filter(function (Q) { return Q.coins > s.players[p].coins; }).length;
    if (id === 'greenhouse') return R.harvest * E.houseCount(s, p);
    if (id === 'bank') return R.interest * (s.rounds - s.round) * .8 - R.share;
    if (id === 'fair') return R.fair * (s.players.length - 1) * .417;
    return { market: 4, press: 3.6, scrapyard: 4.5, cannon: 4.2, casino: 4.4, den: 5, arena: 3, clocktower: 6, exchange: 4.5, lighthouse: 4.5, foundry: 4, weather: 4, observatory: 3.8 }[id] || 2;
  }

  // Best (score, move) for the 'act' phase, with target lists trimmed so it stays fast.
  function bestAct(s, p, tells, style, r) {
    var best = null, moves = E.legalMoves(s);
    var seen = {};
    moves.forEach(function (m) {
      if (m.t === 'unmask') { var b = belief(s, tells, m.who); if (m.guess !== b.d) return; }
      var v = scoreAction(s, p, m, tells, style, r) + (r() - 0.5) * style.noise;
      if (!best || v > best.v) best = { v: v, m: m };
    });
    return best;
  }

  function choose(s, tells, styleName, r) {
    var style = STYLES[styleName] || null, moves = E.legalMoves(s), p = E.current(s);
    r = r || Math.random;
    if (s.phase === 'vote') return { t: 'vote', votes: s.players.map(function (_, q) { return chooseVote(s, q, styleName, r); }) };
    if (s.phase === 'tie') return { t: 'tie', choice: chooseVote(s, E.underdog(s), styleName, r, s.tied) };
    if (moves.length === 1) return moves[0];
    if (!style) return moves[Math.floor(r() * moves.length)];
    if (s.phase === 'split') {
      var best = null, dn = E.danger(s);
      moves.forEach(function (m) {
        var t = E.clone(s), to = E.step(s, s.players[p].pos, m.steps, E.dir(s)).pop();
        t.players[p].pos = to; t.players[p].coins += s.dice[1 - m.die]; t.phase = 'act'; t.done = [];
        var a = bestAct(t, p, tells, style, function () { return 0.5; });
        var v = s.dice[1 - m.die] + (a ? a.v : 0) + (r() - 0.5) * style.noise;
        v += s.districts[to].houses.filter(function (o) { return o === p; }).length * s.rules.tip;
        if (dn.indexOf(to) >= 0) v -= 0.33 * s.rules.rescue;
        if (!best || v > best.v) best = { v: v, m: m };
      });
      return best.m;
    }
    if (s.phase === 'act') return bestAct(s, p, tells, style, r).m;
    if (s.phase === 'casino') return s.pot.rolls > 0 && s.pot.n >= 9 ? { t: 'casinoStop' } : { t: 'casinoRoll' };
    return moves[0];
  }

  function chooseVote(s, q, styleName, r, list) {
    var style = STYLES[styleName]; list = list || s.nominees; r = r || Math.random;
    if (!style) return list[Math.floor(r() * list.length)];
    var dn = s.nominees, lead = null, leadV = -1;
    s.players.forEach(function (_, x) { if (x !== q && threat(s, x, q) > leadV) { leadV = threat(s, x, q); lead = x; } });
    var flip = s.forecast === 'opposite' && !(s.phase === 'tie') ? -1 : 1, best = null;
    list.forEach(function (d) {
      var v = stake(s, q, d, style, dn);
      v -= 0.6 * s.districts[d].houses.filter(function (o) { return o === lead; }).length;
      v -= 0.15 * s.districts[d].houses.filter(function (o) { return o !== q; }).length;
      v = flip * v + (r() - 0.5) * (style.noise + 1);
      if (!best || v < best.v) best = { v: v, d: d };
    });
    return best.d;
  }

  // Secret characters: is now a good moment? Returns a move or null. Asked on the owner's turn, and after the votes are shown.
  function chooseChar(s, p, styleName, r) {
    var style = STYLES[styleName]; r = r || Math.random; if (!E.charTargets(s, p)) return null;
    var P = s.players[p], id = P.char, dn = s.nominees || E.danger(s), all = E.charMoves(s).filter(function (m) { return m.p === p; });
    if (!style) return r() < .15 ? all[Math.floor(r() * all.length)] : null;
    function fallCost(t) { var v = E.verdict(t); return v.reduce(function (a, d) { return a + stake(t, p, d, style, dn); }, 0) / v.length; }
    if (E.CH[id].when === 'reveal') {
      var base = fallCost(s), best = null;
      all.forEach(function (m) { var t = E.apply(s, m).state, g = base - fallCost(t); if (!best || g > best.g) best = { g: g, m: m }; });
      return best && best.g > (s.round >= s.rounds ? .5 : 5) ? best.m : null;
    }
    if (s.phase !== 'act') return null;
    var late = s.round >= s.rounds - 1, top = null;
    if (id === 'saboteur') {
      all.forEach(function (m) { var t = E.apply(s, m).state, d2 = E.danger(t), g = 0; E.alive(s).forEach(function (x) { var a = dn.indexOf(x) >= 0, b = d2.indexOf(x) >= 0; if (a !== b) g += (a ? .27 : -.27) * stake(s, p, x, style, dn); }); if (!top || g > top.g) top = { g: g, m: m }; });
      return top && top.g > (late ? .5 : 2.5) ? top.m : null;
    }
    if (id === 'smuggler') { // carry a doomed house of mine to safety
      all.forEach(function (m) { if (m.target.p !== p) return; var g = houseValue(s, m.target.to, dn) - houseValue(s, m.target.d, dn); if (!top || g > top.g) top = { g: g, m: m }; });
      return top && top.g > (late ? .5 : 3) ? top.m : null;
    }
    return null;
  }
  function chooseBet(s, p, r) { r = r || Math.random; if (!E.canBet(s, p) || s.bets[p] !== undefined || r() < .45) return null; var L = E.betRange(s, p); return { t: 'bet', p: p, side: r() < (s.phase === 'duel' ? .4 : .5) ? 1 : 0, n: Math.max(L[0], Math.min(L[1], 1 + Math.floor(r() * 4), Math.floor(s.players[p].coins / 3))) }; }

  root.Bots = { chooseChar: chooseChar, chooseBet: chooseBet,  newTells: newTells, observe: observe, belief: belief, choose: choose, chooseVote: chooseVote, STYLES: STYLES };
})(typeof globalThis !== 'undefined' ? globalThis : this);
