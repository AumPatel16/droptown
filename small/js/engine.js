/* DROPTOWN rules engine. Pure logic: no DOM, no timers, no Math.random.
 * state is plain JSON, so it can be saved, undone and simulated.
 * apply(state, move) returns { state, events }; events drive the animations. */
(function (root) {
  'use strict';

  var RULES = {
    startCoins: 10,
    startHouses: 0,       // houses each player owns before the first round, where they stand
    houseCost: 5,
    boomCost: 3,
    houseMax: 6,          // houses that fit in one district
    tip: 2,               // paid to a house's owner whenever anybody lands there
    houseEnd: 8,          // a standing house at the end
    homeEnd: 18,          // your Home is still flying at the end
    rivalEnd: 10,         // your Rival has fallen by the end
    relief: 10,            // paid when your Home falls
    rescue: 3,            // paid when you are standing on a falling district
    busk: 2,              // the action that is always possible
    unmaskWin: 8,
    unmaskLose: 4,
    fateCoins: 3,         // bonus that comes with the four "fate" powers
    steal: 5,
    takeover: 5,
    tax: 1,
    taxBase: 2,
    harvest: 2,
    duelWin: 8,
    duelLose: 3,
    anvil: 3,
    casinoMaxRolls: 8,
    share: 5,             // price of a share in the Bank
    interest: 3,          // what a share pays at the start of every round
    fair: 2,              // Fairground: for every player you beat
    bet: 2,               // side bets: the stake at the Casino, and the usual one at the Arena. You win the same again.
    betMax: 5,            // the Arena lets you choose 1 to this many. Not the Casino: that player decides when to stop, so big bets there could be arranged.
    chMayor: 2,           // characters: votes the Mayor adds
    chJudge: 4, chSmuggler: 4,
    chInsurer: 4, chArchitect: 2, chTycoon: 1, chPickpocket: 1, chGambler: 5, chAcrobat: 5
  };

  // Small table, for 3 to 5 players. On 12 districts most votes would have a choice that hurts nobody, and hardly anybody
  // would land on your houses. A smaller city fixes the first, a house to start with and better tips the second.
  var SMALL = { max: 5, places: 9, rounds: 6, quick: 4, rules: { startHouses: 1, tip: 3 } };

  // 18 districts; a game uses 12. The first 12, in this order, are the classic board from the video.
  var DISTRICTS = [
    { id: 'casino',      name: 'Casino',        kind: 'coins',  power: 'Push your luck',   text: 'Roll a die again and again to grow a pot. Stop any time to keep it. A 1 or 2 loses it all.' },
    { id: 'lighthouse',  name: 'Lighthouse',    kind: 'fate',   power: 'Shield',           text: 'Take 3 coins and shield any district. It cannot be put in danger this round.' },
    { id: 'den',         name: 'Thieves’ Den', kind: 'attack', power: 'Steal',        text: 'Steal 5 coins from any player.' },
    { id: 'harbor',      name: 'Harbor',        kind: 'move',   power: 'Set sail',         text: 'Fly to any other district, then build there or use its power.' },
    { id: 'observatory', name: 'Observatory',   kind: 'info',   power: 'Spy',              text: 'Take 3 coins and spy on a player, once each. The telescope names 3 districts. One is their Home.' },
    { id: 'greenhouse',  name: 'Greenhouse',    kind: 'coins',  power: 'Harvest',          text: 'Take 2 coins for every house you own.' },
    { id: 'arena',       name: 'Arena',         kind: 'attack', power: 'Duel',             text: 'Challenge a player. You both roll 2 dice. Win or tie: take 8 coins. Lose: pay them 3.' },
    { id: 'foundry',     name: 'Foundry',       kind: 'fate',   power: 'Drop an anvil',    text: 'Take 3 coins and drop an anvil on any district. It adds 3 weight for good.' },
    { id: 'townhall',    name: 'Town Hall',     kind: 'coins',  power: 'Tax the rich',     text: 'Take 2 coins from the bank, plus 1 from every player richer than you.' },
    { id: 'clocktower',  name: 'Clock Tower',   kind: 'move',   power: 'Extra time',       text: 'Take another whole turn right now. Works once per turn.' },
    { id: 'exchange',    name: 'Exchange',      kind: 'attack', power: 'Hostile takeover', text: 'Pay 5 coins to a house’s owner and that house becomes yours. They cannot refuse.' },
    { id: 'weather',     name: 'Storm Station', kind: 'fate',   power: 'Move the storm',   text: 'Take 3 coins and move the storm over any district.' },
    { id: 'bank',        name: 'Bank',          kind: 'coins',  power: 'Buy a share',      text: 'Pay 5 coins for a share. It pays you 3 at the start of every round, until the Bank falls.' },
    { id: 'market',      name: 'Black Market',  kind: 'fate',   power: 'Buy a vote',       text: 'Take 3 coins, and your vote counts one more this round.' },
    { id: 'cannon',      name: 'Cannon',        kind: 'move',   power: 'Fire!',            text: 'Take 3 coins and shoot any other player to any district.' },
    { id: 'scrapyard',   name: 'Scrapyard',     kind: 'attack', power: 'Wrecking ball',    text: 'Take 3 coins and knock down one house of another player.' },
    { id: 'press',       name: 'Newspaper',     kind: 'info',   power: 'Front page',       text: 'Take 3 coins and print another player’s secret Rival for all to see.' },
    { id: 'fair',        name: 'Fairground',    kind: 'coins',  power: 'Beat the crowd',   text: 'Everybody rolls one die. Take 2 coins for each player you beat.' }
  ];
  var N = 12;                                   // places on the board, unless the game is set up with fewer
  var IDX = {};
  DISTRICTS.forEach(function (d, i) { IDX[d.id] = i; });

  var FORECASTS = [
    { id: 'clear',    name: 'Clear Skies',    text: 'No surprises this round.' },
    { id: 'gold',     name: 'Gold Rush',      text: 'Houses pay double tips this round.' },
    { id: 'boom',     name: 'Building Boom',  text: 'Houses cost 3 coins this round, not 5.' },
    { id: 'open',     name: 'Open Skies',     text: 'Move up to the number on your die. Stop anywhere on the way.' },
    { id: 'headwind', name: 'Headwind',       text: 'Everybody flies backwards this round.' },
    { id: 'robin',    name: 'Robin Hood',     text: 'The richest player gives 1 coin to everybody else, right now.' },
    { id: 'lips',     name: 'Loose Lips',     text: 'Everyone’s card leaks: one district that is not their Home.' },
    { id: 'topsy',    name: 'Topsy-Turvy',    text: 'The lightest districts are in danger this round, not the heaviest.' },
    { id: 'opposite', name: 'Opposite Day',   text: 'The district with the fewest votes falls.' },
    { id: 'underdog', name: 'Underdog Day',   text: 'The poorest player’s vote counts three times.' },
    { id: 'seven',    name: 'Lucky Seven',    text: 'Roll a total of 7 and win 7 coins.' }
  ];
  // Secret characters. when: 'turn' = once, on your own turn; 'reveal' = once, after the votes are shown; 'auto' = works by itself.
  var CHARS = [
    { id: 'smuggler',   name: 'Smuggler',     when: 'turn',   need: 'move',     text: 'Once, on your turn: move any house to another district, and take 4 coins.' },
    { id: 'saboteur',   name: 'Saboteur',     when: 'turn',   need: 'district', text: 'Once, on your turn: drop an anvil on any district. It adds 3 weight.' },
    { id: 'agent',      name: 'Double Agent', when: 'reveal', need: null,       text: 'Once, after the votes are shown: swap your Home and your Rival. Both must still fly.' },
    { id: 'ghost',      name: 'Ghost',        when: 'reveal', need: 'revote',   text: 'Once, after the votes are shown: move any player’s vote to another district.' },
    { id: 'mayor',      name: 'Mayor',        when: 'reveal', need: null,       text: 'Once, after the votes are shown: add 2 votes to the district you voted for.' },
    { id: 'judge',      name: 'Judge',        when: 'reveal', need: 'player',   text: 'Once, after the votes are shown: cancel one player’s vote. They pay you 4 coins.' },
    { id: 'insurer',    name: 'Insurer',      when: 'auto',   need: null,       text: 'Each time a house of yours falls, get 4 coins.' },
    { id: 'architect',  name: 'Architect',    when: 'auto',   need: null,       text: 'Each time you build a house, get 2 coins back.' },
    { id: 'tycoon',     name: 'Tycoon',       when: 'auto',   need: null,       text: 'Each time another player lands on your houses, get 1 extra coin.' },
    { id: 'pickpocket', name: 'Pickpocket',   when: 'auto',   need: null,       text: 'When you land, take 1 coin from every player already there.' },
    { id: 'gambler',    name: 'Gambler',      when: 'auto',   need: null,       text: 'Each time you roll doubles, get 5 coins.' },
    { id: 'acrobat',    name: 'Acrobat',      when: 'auto',   need: null,       text: 'Standing on a district when it falls: get 5 coins. You never pay.' }
  ];
  var CH = {};
  CHARS.forEach(function (c) { CH[c.id] = c; });
  var FC = {};
  FORECASTS.forEach(function (f) { FC[f.id] = f; });

  // ---------- random numbers (seeded, stored in the state) ----------
  function rnd(s) {
    s.rng = (s.rng + 0x6D2B79F5) | 0;
    var t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function die(s) { return 1 + Math.floor(rnd(s) * 6); }
  function shuffle(s, a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rnd(s) * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // ---------- setup ----------
  function createGame(cfg) {
    var n = cfg.players.length;
    if (n < 3 || n > 10) throw new Error('Droptown needs 3 to 10 players');
    var size = cfg.places || N, rounds = cfg.rounds || Math.min(7, size - 3);
    if (rounds > size - 3) throw new Error('Too many rounds for this city'); // the last vote needs three districts in danger and one that can be shielded
    var s = {
      v: 2, rng: (cfg.seed >>> 0) | 0, rounds: rounds, rules: Object.assign({}, RULES, cfg.rules || {}),
      round: 0, phase: 'round', first: 0, turn: 0, order: [],
      storm: null, shield: null, forecast: 'clear', deck: [],
      dice: null, dbl: false, clockUsed: false, extra: false, done: [], pot: null,
      nominees: null, tally: null, tied: null, winner: null, final: null,
      votes: null, powers: null, cut: null, bonus: null, duel: null, bets: {}, stakes: {}, deals: [],
      board: range(size), history: [], fallen: [], players: [], districts: []
    };
    for (var d = 0; d < size; d++) s.districts.push({ alive: true, houses: [], anvil: 0 });
    var spots = shuffle(s, range(size)), homes = dealSecrets(s, n, null), rivals = dealSecrets(s, n, homes);
    for (var i = 0; i < n; i++) {
      s.players.push({
        name: cfg.players[i].name, color: cfg.players[i].color, cpu: !!cfg.players[i].cpu,
        coins: s.rules.startCoins, pos: spots[i], home: homes[i], rival: rivals[i],
        homeless: false, unmasked: false, not: [], among: [],
        char: null, charKnown: false, charUsed: false, shares: 0, extra: 0, rivalKnown: false,
        stats: { tips: 0, lost: 0, stolen: 0, robbed: 0, unmasks: 0, sunk: 0, built: 0, bets: 0 }
      });
    }
    for (var h = 0; h < s.rules.startHouses; h++) s.players.forEach(function (P, p) { s.districts[P.pos].houses.push(p); });
    if (cfg.board === 'mixed') s.board = dealBoard(s);
    if (cfg.chars) shuffle(s, CHARS.map(function (c) { return c.id; })).slice(0, n).forEach(function (c, i) { s.players[i].char = c; });
    s.deck = shuffle(s, FORECASTS.slice(1).map(function (f) { return f.id; }));
    s.first = Math.floor(rnd(s) * n);
    return s;
  }
  // 12 of the 18 districts, or 9. Every kind of power is there, and neighbours are mixed so no stretch is all coins or all fights.
  var LEAST = { coins: 2, fate: 2, attack: 2, move: 1, info: 1 };
  function dealBoard(s) {
    var size = s.board.length;
    for (;;) {
      var b = shuffle(s, range(DISTRICTS.length)).slice(0, size), kinds = b.map(function (k) { return DISTRICTS[k].kind; });
      var twins = kinds.filter(function (k, i) { return k === kinds[(i + 1) % size]; }).length;
      if (twins <= 1 && Object.keys(LEAST).every(function (k) { return kinds.filter(function (x) { return x === k; }).length >= LEAST[k]; })) return b;
    }
  }
  // Brings a game saved by the first version up to date.
  function upgrade(s) {
    if (!s.stakes) { s.stakes = {}; s.rules = Object.assign({}, RULES, s.rules); }
    if (s.v >= 2) return s; s.v = 2; s.rules = Object.assign({}, RULES, s.rules); s.board = range(N); s.bets = {}; s.deals = []; s.history = []; s.votes = s.powers = s.cut = s.bonus = s.duel = null;
    s.players.forEach(function (P) { P.char = null; P.charKnown = P.charUsed = P.rivalKnown = false; P.shares = P.extra = 0; P.stats.bets = 0; }); return s;
  }
  // At most two players share a Home (and at most two share a Rival); nobody's Rival is their own Home.
  function dealSecrets(s, n, avoid) {
    for (;;) {
      var bag = shuffle(s, range(s.districts.length).concat(range(s.districts.length))).slice(0, n);
      if (!avoid || bag.every(function (d, i) { return d !== avoid[i]; })) return bag;
    }
  }
  function range(n) { var a = []; for (var i = 0; i < n; i++) a.push(i); return a; }

  // ---------- questions about the state ----------
  function at(s, d) { return DISTRICTS[s.board[d]]; }
  function alive(s) { return range(s.districts.length).filter(function (d) { return s.districts[d].alive; }); }
  function weight(s, d) { return s.districts[d].houses.length + s.districts[d].anvil; }
  function current(s) { return s.order.length ? s.order[s.turn] : s.first; }
  function houseCost(s) { return s.forecast === 'boom' ? s.rules.boomCost : s.rules.houseCost; }
  function step(s, from, n, dir) {
    var path = [], d = from, size = s.districts.length;
    while (path.length < n) { do { d = (d + dir + size) % size; } while (!s.districts[d].alive); path.push(d); }
    return path;
  }
  function dir(s) { return s.forecast === 'headwind' ? -1 : 1; }

  // The three districts in danger right now. Always exactly 3 while 4 or more districts fly.
  // Storm first, then the two heaviest. Ties go to whichever is closest clockwise from the storm.
  function danger(s) {
    var from = s.storm === null ? 0 : s.storm, size = s.districts.length;
    var c = alive(s).filter(function (d) { return d !== s.shield; });
    var out = s.storm !== null && s.storm !== s.shield && s.districts[s.storm].alive ? [s.storm] : [];
    var sign = s.forecast === 'topsy' ? 1 : -1;
    c = c.filter(function (d) { return d !== out[0]; }).sort(function (a, b) {
      return sign * (weight(s, a) - weight(s, b)) || ((a - from + size) % size) - ((b - from + size) % size);
    });
    return out.concat(c).slice(0, 3);
  }
  function houseCount(s, p) {
    var n = 0; s.districts.forEach(function (d) { if (d.alive) d.houses.forEach(function (o) { if (o === p) n++; }); });
    return n;
  }
  // Fewest coins; ties: fewer houses, then later in this round's turn order.
  function underdog(s) {
    return range(s.players.length).sort(function (a, b) {
      return s.players[a].coins - s.players[b].coins || houseCount(s, a) - houseCount(s, b) || s.order.indexOf(b) - s.order.indexOf(a);
    })[0];
  }
  function richest(s) {
    return range(s.players.length).sort(function (a, b) {
      return s.players[b].coins - s.players[a].coins || houseCount(s, b) - houseCount(s, a) || s.order.indexOf(a) - s.order.indexOf(b);
    })[0];
  }
  function votePower(s, p) {
    var v = s.players[p].homeless ? 2 : 1;
    if (s.forecast === 'underdog' && underdog(s) === p) v = 3;
    return v + s.players[p].extra;
  }
  // Deals close when the last district has fallen.
  function dealsOpen(s) { return s.phase !== 'final' && s.phase !== 'over' && !(s.duel && s.duel.a); } // not between the two rolls of a duel, or a player about to lose could hide their coins with a friend
  function canGive(s, from, to, n) { return dealsOpen(s) && n > 0 && n === Math.floor(n) && from !== to && !!s.players[from] && !!s.players[to] && s.players[from].coins >= n; }
  // A private promise that pays by itself: from pays to n coins if district d falls this round (or survives, when keep is set).
  function canDeal(s, from, to, n, d) {
    var open = s.deals.filter(function (x) { return x.from === from; }), owed = open.reduce(function (a, x) { return a + x.n; }, 0);
    return s.round > 0 && /^(roll|split|act|casino|duel|vote)$/.test(s.phase) && canGive(s, from, to, n) && open.length < 3 && owed + n <= s.players[from].coins && !!s.districts[d] && s.districts[d].alive;
  }
  // Side bets are open before a duel is rolled and before the first roll at the Casino.
  function betsOpen(s) { return (s.phase === 'duel' && !s.duel.a) || (s.phase === 'casino' && s.pot.rolls === 0); }
  function stake(s, p) { return s.bets[p] === undefined ? 0 : s.stakes[p] || s.rules.bet; }
  function betRange(s, p) { var own = s.players[p].coins + stake(s, p); return s.phase === 'duel' ? [1, Math.min(s.rules.betMax, own)] : [s.rules.bet, Math.min(s.rules.bet, own)]; } // least and most this player can bet
  // Whose dice are next. In a duel the challenger rolls first, then the other player.
  function roller(s) { return s.phase === 'duel' ? (s.duel.a ? s.duel.who : s.duel.p) : current(s); }
  function canBet(s, p) { return betsOpen(s) && !!s.players[p] && p !== current(s) && !(s.duel && s.duel.who === p) && betRange(s, p)[1] >= betRange(s, p)[0]; }
  // What counts right now: votes, minus cancelled ones, plus the Mayor's.
  function tallyNow(s) {
    var t = {}; s.nominees.forEach(function (n) { t[n] = s.bonus[n] || 0; });
    s.votes.forEach(function (v, q) { if (v !== null && !s.cut[q]) t[v] += s.powers[q]; });
    return t;
  }
  function verdict(s) { // the districts that would fall as things stand
    var t = tallyNow(s), v = s.nominees.map(function (n) { return t[n]; }), mark = (s.forecast === 'opposite' ? Math.min : Math.max).apply(null, v);
    return s.nominees.filter(function (n) { return t[n] === mark; });
  }
  // Can this player's secret character be used at this moment? Returns its targets, or null.
  function charTargets(s, p) {
    var P = s.players[p], c = P && CH[P.char]; if (!c || P.charUsed || c.when === 'auto') return null;
    if (c.when === 'reveal' ? s.phase !== 'reveal' : !(/^(roll|split|act)$/.test(s.phase) && current(s) === p)) return null;
    var up = alive(s), list = [];
    switch (c.id) {
      case 'smuggler':
        up.forEach(function (d) { s.districts[d].houses.forEach(function (o, i, H) { if (H.indexOf(o) === i) list.push({ d: d, p: o }); }); });
        var room = up.filter(function (d) { return s.districts[d].houses.length < s.rules.houseMax; });
        list = list.filter(function (h) { return room.some(function (d) { return d !== h.d; }); });
        return list.length ? { type: 'move', list: list, to: room } : null;
      case 'saboteur': return { type: 'district', list: up };
      case 'agent': return s.districts[P.home].alive && s.districts[P.rival].alive ? { type: 'none' } : null;
      case 'ghost': list = range(s.players.length).filter(function (q) { return s.votes[q] !== null && !s.cut[q]; }); return list.length ? { type: 'revote', list: list, to: s.nominees.slice() } : null;
      case 'mayor': return s.votes[p] === null || s.cut[p] ? null : { type: 'none' };
      case 'judge': list = range(s.players.length).filter(function (q) { return q !== p && s.votes[q] !== null && !s.cut[q]; }); return list.length ? { type: 'player', list: list } : null;
    }
    return null;
  }
  // Could anybody still have a trick left after the votes are shown? Judged only from what the table knows.
  function lastTricks(s) { return s.players.some(function (P) { return P.char && !P.charUsed && (!P.charKnown || CH[P.char].when === 'reveal'); }); }
  function hidden(s, p) { return !s.players[p].homeless && !s.players[p].unmasked; }
  // Districts that could still be this player's Home, from public clues only.
  function suspects(s, p) {
    var P = s.players[p];
    if (P.unmasked || P.homeless) return [P.home];
    return alive(s).filter(function (d) {
      return P.not.indexOf(d) < 0 && !(P.rivalKnown && P.rival === d) && P.among.every(function (set) { return set.indexOf(d) >= 0; });
    });
  }

  // Who or what can the power at district d be pointed at? null = cannot be used now.
  function powerTargets(s, d, p) {
    var id = at(s, d).id, others = range(s.players.length).filter(function (q) { return q !== p; }), list;
    switch (id) {
      case 'casino': case 'fair': case 'market': return { type: 'none' };
      case 'bank': return s.players[p].coins >= s.rules.share ? { type: 'none' } : null;
      case 'cannon': return { type: 'shot', list: others, to: alive(s) };
      case 'press':
        list = others.filter(function (q) { return !s.players[q].rivalKnown; });
        return list.length ? { type: 'player', list: list } : { type: 'none' };
      case 'scrapyard':
        list = []; alive(s).forEach(function (x) { others.forEach(function (q) { if (s.districts[x].houses.indexOf(q) >= 0) list.push({ d: x, p: q }); }); });
        return list.length ? { type: 'house', list: list } : { type: 'none' };
      case 'townhall': return { type: 'none' };
      case 'greenhouse': return houseDistricts(s, p).length ? { type: 'none' } : null;
      case 'clocktower': return s.clockUsed ? null : { type: 'none' };
      case 'den': case 'arena':
        list = others.filter(function (q) { return s.players[q].coins > 0; });
        return list.length ? { type: 'player', list: list } : null;
      case 'observatory':
        list = others.filter(function (q) { return hidden(s, q) && suspects(s, q).length > 3; }); // the telescope names 3 districts: once a Home is down to 3 or fewer, by an earlier look or otherwise, it has nothing new to say
        return list.length ? { type: 'player', list: list } : { type: 'none' };
      case 'harbor': return { type: 'district', list: alive(s).filter(function (x) { return x !== d; }) };
      case 'lighthouse': case 'foundry': return { type: 'district', list: alive(s) };
      case 'weather': return { type: 'district', list: alive(s).filter(function (x) { return x !== s.storm; }) };
      case 'exchange':
        if (s.players[p].coins < s.rules.takeover) return null;
        list = [];
        alive(s).forEach(function (x) {
          others.forEach(function (q) { if (s.districts[x].houses.indexOf(q) >= 0) list.push({ d: x, p: q }); });
        });
        return list.length ? { type: 'house', list: list } : null;
    }
    return null;
  }
  function houseDistricts(s, p) { return alive(s).filter(function (d) { return s.districts[d].houses.indexOf(p) >= 0; }); }
  function whyNot(s, what) {
    var p = current(s), P = s.players[p], d = P.pos;
    if (s.done.indexOf(what) >= 0) return 'Already done this turn';
    if (what === 'build') {
      if (s.districts[d].houses.length >= s.rules.houseMax) return 'This district is full';
      if (P.coins < houseCost(s)) return 'Costs ' + houseCost(s) + ' coins';
      return null;
    }
    if (what === 'power') {
      if (powerTargets(s, d, p)) return null;
      return { greenhouse: 'You own no houses yet', clocktower: 'Already used this turn', exchange: P.coins < s.rules.takeover ? 'Costs ' + s.rules.takeover + ' coins' : 'No houses to take', den: 'Nobody has coins', arena: 'Nobody has coins', bank: 'Costs ' + s.rules.share + ' coins' }[at(s, d).id];
    }
    if (what === 'unmask') return unmaskTargets(s, p).length ? null : 'Nobody left to unmask';
    return null;
  }
  function unmaskTargets(s, p) { return range(s.players.length).filter(function (q) { return q !== p && hidden(s, q) && suspects(s, q).length > 1; }); } // with one district left there is nothing to guess: everybody knows it

  // Every legal move. The list is never empty until the game is over.
  function legalMoves(s) {
    var m = [], p = current(s);
    switch (s.phase) {
      case 'round': return [{ t: 'round' }];
      case 'roll': return [{ t: 'roll' }];
      case 'split':
        [0, 1].forEach(function (i) {
          if (i === 1 && s.dbl) return;
          for (var k = s.forecast === 'open' ? 1 : s.dice[i]; k <= s.dice[i]; k++) m.push({ t: 'split', die: i, steps: k });
        });
        return m;
      case 'act':
        m.push({ t: 'busk' });
        if (!whyNot(s, 'build')) m.push({ t: 'build' });
        if (!whyNot(s, 'power')) {
          var T = powerTargets(s, s.players[p].pos, p);
          if (T.type === 'none') m.push({ t: 'power' });
          else if (T.type === 'shot') T.list.forEach(function (q) { T.to.forEach(function (x) { if (x !== s.players[q].pos) m.push({ t: 'power', target: { who: q, to: x } }); }); });
          else T.list.forEach(function (x) { m.push({ t: 'power', target: x }); });
        }
        if (!whyNot(s, 'unmask')) unmaskTargets(s, p).forEach(function (q) {
          suspects(s, q).forEach(function (d) { m.push({ t: 'unmask', who: q, guess: d }); });
        });
        return m;
      case 'casino':
        m.push({ t: 'casinoRoll' });
        if (s.pot.rolls > 0) m.push({ t: 'casinoStop' });
        return m;
      case 'duel': return [{ t: 'duel' }];
      case 'vote': return [{ t: 'vote' }]; // needs votes: one nominee per player, or null for no vote
      case 'reveal': return [{ t: 'drop' }];
      case 'tie': return s.tied.map(function (d) { return { t: 'tie', choice: d }; });
      case 'final': return [{ t: 'final' }];
    }
    return m;
  }

  // Extra things people may do without it being their move: characters and side bets.
  function charMoves(s) {
    var m = [];
    s.players.forEach(function (_, p) {
      var T = charTargets(s, p); if (!T) return;
      if (T.type === 'none') m.push({ t: 'char', p: p });
      else if (T.type === 'revote') T.list.forEach(function (q) { T.to.forEach(function (x) { if (x !== s.votes[q]) m.push({ t: 'char', p: p, target: { who: q, to: x } }); }); });
      else if (T.type === 'move') T.list.forEach(function (h) { T.to.forEach(function (x) { if (x !== h.d) m.push({ t: 'char', p: p, target: { d: h.d, p: h.p, to: x } }); }); });
      else T.list.forEach(function (x) { m.push({ t: 'char', p: p, target: x }); });
    });
    return m;
  }
  function betMoves(s) { var m = []; s.players.forEach(function (_, p) { if (canBet(s, p)) { m.push({ t: 'bet', p: p, side: null }); betRange(s, p).forEach(function (n) { [0, 1].forEach(function (x) { m.push({ t: 'bet', p: p, side: x, n: n }); }); }); } }); return m; }

  // ---------- changing the state ----------
  function clone(s) { return JSON.parse(JSON.stringify(s)); }

  function apply(state, mv, inPlace) {
    var s = inPlace ? state : clone(state), ev = [], R = s.rules;
    function emit(e, o) { ev.push(Object.assign({ e: e }, o)); }
    function gain(p, n, why, extra) {
      if (!n) return 0;
      if (n < 0) n = -Math.min(-n, s.players[p].coins);
      s.players[p].coins += n;
      if (n) emit('coins', Object.assign({ p: p, n: n, why: why }, extra));
      return n;
    }
    function pay(from, to, n, why) {
      n = Math.min(n, s.players[from].coins);
      if (n > 0) { s.players[from].coins -= n; s.players[to].coins += n; emit('pay', { from: from, to: to, n: n, why: why }); }
      return n;
    }
    function land(p) {
      var d = s.players[p].pos, by = {}, mult = s.forecast === 'gold' ? 2 : 1;
      s.districts[d].houses.forEach(function (o) { by[o] = (by[o] || 0) + R.tip * mult; });
      var list = Object.keys(by).map(function (o) { s.players[o].coins += by[o]; s.players[o].stats.tips += by[o]; return { p: +o, n: by[o] }; });
      if (list.length) emit('tips', { d: d, list: list });
      list.forEach(function (t) { if (t.p !== p && auto(t.p, 'tycoon')) gain(t.p, R.chTycoon, 'char'); });
      var here = range(s.players.length).filter(function (q) { return q !== p && s.players[q].pos === d && s.players[q].coins > 0; });
      if (here.length && auto(p, 'pickpocket')) here.forEach(function (q) { s.players[p].stats.stolen += pay(q, p, R.chPickpocket, 'pocket'); });
    }
    function auto(p, id) { // a character that works by itself: shown to everybody the first time
      var P = s.players[p]; if (P.char !== id) return false;
      if (!P.charKnown) { P.charKnown = true; emit('char', { p: p, id: id }); }
      return true;
    }
    function settle(side) { // side bets pay out
      var list = Object.keys(s.bets).map(function (q) { return { p: +q, won: s.bets[q] === side, n: stake(s, q) }; });
      s.bets = {}; s.stakes = {}; if (!list.length) return;
      emit('bets', { side: side, list: list });
      list.forEach(function (b) { if (b.won) { gain(b.p, b.n * 2, 'betwin'); s.players[b.p].stats.bets++; } });
    }
    function spend(what) {           // one action used; doubles give two different ones
      s.done.push(what);
      if (s.done.length >= (s.dbl ? 2 : 1)) return endTurn();
      s.phase = 'act';
    }
    function endTurn() {
      s.dice = null; s.dbl = false; s.done = []; s.pot = null;
      if (s.extra) { s.extra = false; s.phase = 'roll'; emit('again', { p: current(s) }); return; }
      s.clockUsed = false;
      s.turn++;
      if (s.turn < s.order.length) { s.phase = 'roll'; emit('turn', { p: current(s) }); return; }
      s.turn = s.order.length - 1;
      s.nominees = danger(s); s.phase = 'vote';
      emit('nominees', { list: s.nominees.slice() });
    }
    function fall(d) {
      var D = s.districts[d], lost = {};
      emit('fall', { d: d });
      var deals = s.deals, name = at(s, d).id; s.deals = [];
      D.houses.forEach(function (o) { lost[o] = (lost[o] || 0) + 1; s.players[o].stats.lost++; });
      D.alive = false; D.houses = []; D.anvil = 0;
      s.fallen.push(d); s.history[s.history.length - 1].fell = d;
      s.storm = null; s.shield = null;
      if (Object.keys(lost).length) emit('housesLost', { d: d, lost: lost });
      Object.keys(lost).forEach(function (o) { if (auto(+o, 'insurer')) gain(+o, R.chInsurer * lost[o], 'char'); });
      if (name === 'bank') { var out = []; s.players.forEach(function (P, p) { if (P.shares) out.push({ p: p, n: P.shares }); P.shares = 0; }); if (out.length) emit('bankrupt', { d: d, list: out }); }
      s.players.forEach(function (P, p) {
        if (P.pos !== d) return;
        P.pos = step(s, d, 1, 1)[0];
        emit('parachute', { p: p, from: d, to: P.pos });
        if (auto(p, 'acrobat')) gain(p, R.chAcrobat, 'char'); else gain(p, -R.rescue, 'rescue');
      });
      s.players.forEach(function (P, p) {
        if (P.home !== d) return;
        P.homeless = true; P.unmasked = true;
        emit('homeless', { p: p, d: d });
        gain(p, R.relief, 'relief');
      });
      deals.forEach(function (x) { if ((x.d === d) !== !!x.keep) pay(x.from, x.to, x.n, 'deal'); });
      s.players.forEach(function (P) { P.extra = 0; });
      s.nominees = s.tied = s.votes = s.powers = s.cut = s.bonus = null;
      if (s.round >= s.rounds) { s.phase = 'final'; emit('landing', {}); }
      else { s.phase = 'round'; s.first = (s.first + 1) % s.players.length; }
    }

    if (mv.t === 'give') {           // bribes and deals, until the last district falls
      if (!canGive(s, mv.from, mv.to, mv.n)) throw new Error('Illegal gift');
      pay(mv.from, mv.to, mv.n, 'gift');
      return { state: s, events: ev };
    }

    if (mv.t === 'deal') {           // both sides have agreed; nobody else sees the terms
      if (!canDeal(s, mv.from, mv.to, mv.n, mv.d)) throw new Error('Illegal deal');
      s.deals.push({ from: mv.from, to: mv.to, n: mv.n, d: mv.d, keep: !!mv.keep }); emit('deal', {});
      return { state: s, events: ev };
    }
    if (mv.t === 'bet') {
      if (!canBet(s, mv.p) || [0, 1, null].indexOf(mv.side) < 0) throw new Error('Illegal bet');
      var had = stake(s, mv.p), lim = betRange(s, mv.p), put = mv.side === null ? 0 : mv.n === undefined ? Math.min(R.bet, lim[1]) : mv.n;
      if (put !== Math.floor(put) || (mv.side !== null && !(put >= lim[0] && put <= lim[1]))) throw new Error('Illegal stake');
      if (mv.side === null) { delete s.bets[mv.p]; delete s.stakes[mv.p]; } else { s.bets[mv.p] = mv.side; s.stakes[mv.p] = put; }
      gain(mv.p, had - put, 'bet');
      return { state: s, events: ev };
    }
    if (mv.t === 'char') {
      var CT = charTargets(s, mv.p), c = s.players[mv.p], X = mv.target;
      if (!CT || (CT.type !== 'none' && !(CT.type === 'revote' ? X && CT.list.indexOf(X.who) >= 0 && CT.to.indexOf(X.to) >= 0 && s.votes[X.who] !== X.to : CT.type === 'move' ? X && X.d !== X.to && CT.to.indexOf(X.to) >= 0 && CT.list.some(function (h) { return h.d === X.d && h.p === X.p; }) : CT.list.indexOf(X) >= 0))) throw new Error('Illegal character move ' + JSON.stringify(mv) + ' in phase ' + s.phase);
      c.charUsed = c.charKnown = true; emit('char', { p: mv.p, id: c.char, target: X });
      if (c.char === 'smuggler') { var from = s.districts[X.d].houses; from.splice(from.indexOf(X.p), 1); s.districts[X.to].houses.push(X.p); emit('smuggle', { d: X.d, p: X.p, to: X.to }); gain(mv.p, R.chSmuggler, 'char'); }
      if (c.char === 'saboteur') { s.districts[X].anvil += R.anvil; emit('anvil', { p: mv.p, d: X }); }
      if (c.char === 'agent') { // everything the table knew about one card is now true of the other
        var h = c.home, k = c.unmasked; c.home = c.rival; c.rival = h; c.unmasked = c.rivalKnown; c.rivalKnown = k; c.not = []; c.among = [];
        emit('swap', { p: mv.p });
      }
      if (c.char === 'ghost') { s.votes[X.who] = X.to; emit('revote', { p: mv.p, who: X.who, d: X.to, tally: tallyNow(s) }); }
      if (c.char === 'mayor') { var to = s.votes[mv.p]; s.bonus[to] = (s.bonus[to] || 0) + R.chMayor; emit('stuff', { p: mv.p, d: to, n: R.chMayor, tally: tallyNow(s) }); }
      if (c.char === 'judge') { s.cut[X] = true; emit('cancel', { p: mv.p, who: X, tally: tallyNow(s) }); pay(X, mv.p, R.chJudge, 'fine'); }
      return { state: s, events: ev };
    }

    var p = current(s), P = s.players[p], d = P.pos;
    function need(ok) { if (!ok) throw new Error('Illegal move ' + JSON.stringify(mv) + ' in phase ' + s.phase); }

    switch (mv.t) {
      case 'round':
        need(s.phase === 'round');
        s.round++;
        s.order = range(s.players.length).map(function (i) { return (s.first + i) % s.players.length; });
        s.turn = 0;
        var up = alive(s);
        s.storm = up[Math.floor(rnd(s) * up.length)];
        s.forecast = s.round === 1 ? 'clear' : s.deck.pop();
        emit('round', { round: s.round, forecast: s.forecast, storm: s.storm });
        s.order.forEach(function (q) { if (s.players[q].shares) gain(q, R.interest * s.players[q].shares, 'bank'); });
        if (s.forecast === 'robin') {
          var rich = richest(s);
          s.order.forEach(function (q) { if (q !== rich) pay(rich, q, 1, 'robin'); });
        }
        if (s.forecast === 'lips') {
          s.players.forEach(function (Q, q) {
            if (!hidden(s, q)) return;
            var can = suspects(s, q).filter(function (x) { return x !== Q.home; });
            if (!can.length) return;
            var x = can[Math.floor(rnd(s) * can.length)];
            Q.not.push(x); emit('leak', { p: q, d: x });
          });
        }
        s.phase = 'roll'; emit('turn', { p: current(s) });
        break;

      case 'roll':
        need(s.phase === 'roll');
        s.dice = [die(s), die(s)];
        s.dbl = s.dice[0] === s.dice[1];
        s.done = [];
        emit('roll', { p: p, dice: s.dice.slice(), dbl: s.dbl });
        if (s.forecast === 'seven' && s.dice[0] + s.dice[1] === 7) gain(p, 7, 'seven');
        if (s.dbl && auto(p, 'gambler')) gain(p, R.chGambler, 'char');
        s.phase = 'split';
        break;

      case 'split':
        need(s.phase === 'split' && (mv.die === 0 || mv.die === 1));
        var k = mv.steps || s.dice[mv.die];
        need(k === s.dice[mv.die] || (s.forecast === 'open' && k >= 1 && k <= s.dice[mv.die]));
        gain(p, s.dice[1 - mv.die], 'die');
        var path = step(s, d, k, dir(s));
        P.pos = path[path.length - 1];
        emit('move', { p: p, from: d, path: path });
        land(p);
        s.phase = 'act';
        break;

      case 'busk':
        need(s.phase === 'act');
        gain(p, R.busk, 'busk');
        spend('busk' + s.done.length);
        break;

      case 'build':
        need(s.phase === 'act' && !whyNot(s, 'build'));
        gain(p, -houseCost(s), 'build');
        s.districts[d].houses.push(p); P.stats.built++;
        emit('build', { p: p, d: d });
        if (auto(p, 'architect')) gain(p, R.chArchitect, 'char');
        spend('build');
        break;

      case 'unmask':
        need(s.phase === 'act' && !whyNot(s, 'unmask') && unmaskTargets(s, p).indexOf(mv.who) >= 0 && s.districts[mv.guess] && s.districts[mv.guess].alive);
        var right = s.players[mv.who].home === mv.guess;
        emit('unmask', { p: p, who: mv.who, d: mv.guess, right: right });
        if (right) { s.players[mv.who].unmasked = true; P.stats.unmasks++; pay(mv.who, p, R.unmaskWin, 'unmask'); }
        else { if (s.players[mv.who].not.indexOf(mv.guess) < 0) s.players[mv.who].not.push(mv.guess); pay(p, mv.who, R.unmaskLose, 'unmask'); }
        spend('unmask');
        break;

      case 'power':
        need(s.phase === 'act' && !whyNot(s, 'power'));
        var T = powerTargets(s, d, p), id = at(s, d).id, x = mv.target;
        if (T.type === 'shot') need(x && T.list.indexOf(x.who) >= 0 && T.to.indexOf(x.to) >= 0 && x.to !== s.players[x.who].pos);
        if (T.type === 'player' || T.type === 'district') need(T.list.indexOf(x) >= 0);
        if (T.type === 'house') need(x && T.list.some(function (h) { return h.d === x.d && h.p === x.p; }));
        emit('power', { p: p, d: d, id: id, target: x });
        if (id === 'casino') { s.pot = { n: 0, rolls: 0 }; s.bets = {}; s.stakes = {}; s.phase = 'casino'; break; }
        if (id === 'arena') { s.duel = { p: p, who: x }; s.bets = {}; s.stakes = {}; s.phase = 'duel'; break; }
        if (id === 'harbor') {
          P.pos = x; emit('sail', { p: p, from: d, to: x }); land(p); // the new district's power is still available
          break;
        }
        if (id === 'clocktower') { s.clockUsed = true; s.extra = true; }
        if (id === 'townhall') {
          gain(p, R.taxBase, 'power');
          var mine = P.coins - R.taxBase;
          range(s.players.length).forEach(function (q) { if (q !== p && s.players[q].coins > mine) pay(q, p, R.tax, 'tax'); });
        }
        if (id === 'greenhouse') gain(p, R.harvest * houseCount(s, p), 'power');
        if (id === 'den') { var got = pay(x, p, R.steal, 'steal'); P.stats.stolen += got; s.players[x].stats.robbed += got; }
        if (id === 'bank') { gain(p, -R.share, 'share'); P.shares++; }
        if (id === 'market') { gain(p, R.fateCoins, 'power'); P.extra++; emit('extra', { p: p, n: P.extra }); }
        if (id === 'press') { gain(p, R.fateCoins, 'power'); if (T.type === 'player') { s.players[x].rivalKnown = true; emit('scoop', { p: p, who: x, d: s.players[x].rival }); } }
        if (id === 'scrapyard') { gain(p, R.fateCoins, 'power'); if (T.type === 'house') { var W = s.districts[x.d].houses; W.splice(W.indexOf(x.p), 1); emit('wreck', { p: p, who: x.p, d: x.d }); } }
        if (id === 'cannon') { gain(p, R.fateCoins, 'power'); var was = s.players[x.who].pos; s.players[x.who].pos = x.to; emit('shot', { p: p, who: x.who, from: was, to: x.to }); land(x.who); }
        if (id === 'fair') {
          var rolls = s.players.map(function () { return die(s); }), beat = rolls.filter(function (r) { return r < rolls[p]; }).length;
          emit('fair', { p: p, rolls: rolls, beat: beat }); gain(p, R.fair * beat, 'power');
        }
        if (id === 'exchange') {
          pay(p, x.p, R.takeover, 'takeover');
          var H = s.districts[x.d].houses; H[H.indexOf(x.p)] = p;
          emit('takeover', { p: p, who: x.p, d: x.d });
        }
        if (id === 'lighthouse') { gain(p, R.fateCoins, 'power'); s.shield = x; emit('shield', { p: p, d: x }); }
        if (id === 'foundry') { gain(p, R.fateCoins, 'power'); s.districts[x].anvil += R.anvil; emit('anvil', { p: p, d: x }); }
        if (id === 'weather') { gain(p, R.fateCoins, 'power'); s.storm = x; emit('storm', { p: p, d: x }); }
        if (id === 'observatory') {
          gain(p, R.fateCoins, 'power');
          if (T.type === 'player') {
            var Q = s.players[x], pool = shuffle(s, suspects(s, x).filter(function (y) { return y !== Q.home; })).slice(0, 2);
            var set = pool.concat([Q.home]).sort(function (m, n) { return m - n; });
            Q.among.push(set); emit('spy', { p: p, who: x, set: set });
          }
        }
        spend('power');
        break;

      case 'duel':
        need(s.phase === 'duel');
        if (!s.duel.a) { s.duel.a = [die(s), die(s)]; emit('duelroll', { p: p, who: s.duel.who, a: s.duel.a }); break; } // the challenger's dice; the other player answers
        var foe = s.duel.who, a = s.duel.a, b = [die(s), die(s)], won = a[0] + a[1] >= b[0] + b[1]; s.duel = null;
        emit('duel', { p: p, who: foe, a: a, b: b, won: won });
        if (won) P.stats.stolen += pay(foe, p, R.duelWin, 'duel'); else pay(p, foe, R.duelLose, 'duel');
        settle(won ? 0 : 1); spend('power');
        break;

      case 'casinoRoll':
        need(s.phase === 'casino');
        var r = die(s); s.pot.rolls++;
        if (r <= 2) { emit('casino', { p: p, roll: r, pot: 0, bust: true }); s.pot = null; settle(1); spend('power'); break; }
        s.pot.n += r;
        emit('casino', { p: p, roll: r, pot: s.pot.n, bust: false });
        if (s.pot.rolls >= R.casinoMaxRolls) { gain(p, s.pot.n, 'casino'); s.pot = null; settle(0); spend('power'); }
        break;

      case 'casinoStop':
        need(s.phase === 'casino' && s.pot.rolls > 0);
        gain(p, s.pot.n, 'casino'); s.pot = null; settle(0); spend('power');
        break;

      case 'vote':
        need(s.phase === 'vote' && mv.votes && mv.votes.length === s.players.length && mv.votes.every(function (v) { return v === null || s.nominees.indexOf(v) >= 0; }));
        s.votes = mv.votes.slice(); s.powers = s.players.map(function (_, q) { return votePower(s, q); });
        s.cut = s.players.map(function () { return false; }); s.bonus = {};
        emit('votes', { votes: s.votes.slice(), powers: s.powers.slice(), tally: tallyNow(s) });
        s.phase = 'reveal';
        break;

      case 'drop': // no more tricks: the votes count as they stand. Nobody voted at all? Then all three are tied.
        need(s.phase === 'reveal');
        s.tally = tallyNow(s); s.tied = verdict(s);
        s.votes.forEach(function (v, q) { if (s.tied.length === 1 && v === s.tied[0] && !s.cut[q]) s.players[q].stats.sunk++; });
        s.history.push({ round: s.round, votes: s.votes.map(function (v, q) { return s.cut[q] ? null : v; }), fell: null });
        emit('verdict', { tally: s.tally, tied: s.tied.slice() });
        if (s.tied.length > 1) { s.phase = 'tie'; emit('tie', { p: underdog(s), tied: s.tied.slice() }); }
        else fall(s.tied[0]);
        break;

      case 'tie':
        need(s.phase === 'tie' && s.tied.indexOf(mv.choice) >= 0);
        fall(mv.choice);
        break;

      case 'final':
        need(s.phase === 'final');
        s.final = s.players.map(function (Q, q) {
          var h = houseCount(s, q) * R.houseEnd, home = Q.homeless ? 0 : R.homeEnd, riv = s.districts[Q.rival].alive ? 0 : R.rivalEnd;
          return { coins: Q.coins, houses: h, rival: riv, home: home, total: Q.coins + h + riv + home };
        });
        var best = Math.max.apply(null, s.final.map(function (f) { return f.total; }));
        s.winner = range(s.players.length).filter(function (q) { return s.final[q].total === best; });
        s.phase = 'over';
        emit('final', { final: s.final, winner: s.winner.slice() });
        break;

      default: need(false);
    }
    return { state: s, events: ev };
  }

  root.Engine = {
    RULES: RULES, SMALL: SMALL, DISTRICTS: DISTRICTS, IDX: IDX, N: N, CHARS: CHARS, CH: CH, at: at, upgrade: upgrade,
    canDeal: canDeal, canBet: canBet, betRange: betRange, stake: stake, roller: roller, betsOpen: betsOpen, betMoves: betMoves, charTargets: charTargets, charMoves: charMoves, lastTricks: lastTricks, tallyNow: tallyNow, verdict: verdict, FORECASTS: FORECASTS, FC: FC,
    createGame: createGame, legalMoves: legalMoves, apply: apply, clone: clone,
    alive: alive, weight: weight, current: current, danger: danger, houseCost: houseCost, houseCount: houseCount,
    houseDistricts: houseDistricts, underdog: underdog, richest: richest, votePower: votePower, suspects: suspects, hidden: hidden, dealsOpen: dealsOpen, canGive: canGive,
    powerTargets: powerTargets, whyNot: whyNot, unmaskTargets: unmaskTargets, step: step, dir: dir, range: range
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
