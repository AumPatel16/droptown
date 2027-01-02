/* Everything the table sees: screens, prompts, votes, reveals. Rules live in engine.js, the 3D city in world.js. */
(function () {
  'use strict';
  var E = Engine, W = World, D = E.DISTRICTS, $ = function (id) { return document.getElementById(id); };
  var COLORS = ['#e4482f', '#2f7fd6', '#f2b41f', '#3fa65a', '#8b54c9', '#ee7ab0', '#19b3b0', '#f58a3c', '#3d4a57', '#f6f1e4'];
  var LIGHT = { '#f2b41f': 1, '#ee7ab0': 1, '#19b3b0': 1, '#f58a3c': 1, '#f6f1e4': 1 };
  var S = null, tells = null, undo = [], epoch = 0, busy = false, shown = [], voteEnds = 0, roster = [], len = 7, playing = false, live = false, game = 0, drawLobby = null, overText = '', SAVE = 'droptown-small.save', ROSTER = 'droptown-small.roster';
  var store = { get: function (k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set: function (k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };

  var opts = Object.assign({ board: 'mixed', chars: true, small: true }, store.get('droptown-small.opts'));
  var ballot = null, betWin = null, trickWin = null, rollAsk = null, threw = {}, offers = [], said = {}, giving = {};  // what the phones are being asked right now

  // ---------- small helpers ----------
  function lay() { D = S ? S.board.map(function (k) { return E.DISTRICTS[k]; }) : E.DISTRICTS.slice(0, 12); } // D[place] = the district standing there
  function people() { return E.range(S.players.length).filter(function (p) { return !S.players[p].cpu; }); }
  function onPhone(p) { return Phones.has(S.players[p].name); }
  function the(id) { return E.CH[id].name; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function ink(c) { return LIGHT[c] ? '#142b38' : '#fff'; }
  function nm(p) { return esc(S.players[p].name); }
  function chipOf(P, cls) { return '<span class="chip ' + (cls || '') + '" style="--c:' + P.color + ';--ct:' + ink(P.color) + '">' + esc(Array.from(P.name)[0].toUpperCase()) + '</span>'; }
  function chip(p, cls) { return chipOf(S.players[p], cls); }
  function pill(p, cls, extra) { var P = S.players[p]; return '<span class="who-pill ' + (cls || '') + '" style="--c:' + P.color + ';--ct:' + ink(P.color) + '">' + nm(p) + (extra || '') + '</span>'; }
  function either(list) { return list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + ' or ' + list[list.length - 1]; }
  function pic(d, cls) { return '<span class="pic ' + (cls || '') + '" style="background-image:url(media/d-' + D[d].id + '.jpg)" role="img" aria-label="' + D[d].name + '"></span>'; }
  function coins(n) { return '<span class="coin"></span>' + n; }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  var ICON = { s: '<svg viewBox="0 0 24 24" role="img" aria-label="Storm"><path d="M7 15a5 5 0 0 1 .6-9.9A6 6 0 0 1 19 7a4 4 0 0 1-1 8h-3l1-3h-4l-3 6h3l-2 5 6-7h-3"/></svg>', h: '<svg viewBox="0 0 24 24" role="img" aria-label="Shielded"><path d="M12 2l8 3v7c0 5-3.500 8-8 10-4.500-2-8-5-8-10V5z"/></svg>', w: '<svg viewBox="0 0 24 24"><path d="M9 7a3 3 0 1 1 6 0h3l3 14H3L6 7zm2 0h2a1 1 0 1 0-2 0z"/></svg>' };
  function show(id, html) { var el = $(id); el.innerHTML = html; el.className = 'on'; return el; }
  function hide(id) { var el = $(id); el.className = ''; el.innerHTML = ''; }
  // Shows HTML with [data-k] buttons and resolves with the key that was clicked. Keyboard: Space/Enter = .go, digits = data-n.
  var keyHandler = null;
  function choice(el) {
    return new Promise(function (res) {
      function pick(b) { if (!b || b.disabled) return; Sound.unlock(); Sound.play('click'); keyHandler = null; el.onclick = null; res(b.dataset.k); }
      el.onclick = function (e) { var b = e.target.closest('[data-k]'); if (b && el.contains(b)) pick(b); };
      keyHandler = function (e) {
        if (e.key === ' ' || e.key === 'Enter') { if (document.activeElement && document.activeElement.dataset && document.activeElement.dataset.k) return false; var g = el.querySelector('[data-k].go'); if (g) { pick(g); return true; } }
        var b = /^[0-9]$/.test(e.key) && el.querySelector('[data-n="' + e.key + '"]'); if (b) { pick(b); return true; } return false;
      };
    });
  }
  document.addEventListener('keydown', function (e) {
    if (/INPUT|TEXTAREA/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
    if ($('modal').className) { if (e.key === 'Escape') closeModal(); return; }
    if (e.key === 'f') return fullscreen(); if (e.key === 'm' && !e.repeat) return muteMusic();
    if (keyHandler && keyHandler(e)) e.preventDefault();
  });
  function fullscreen() { if (document.fullscreenElement) document.exitFullscreen(); else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () {}); }

  // ---------- title, film, lobby ----------
  function title() {
    epoch++; game++; busy = live = false; onClose = null; S = null; playing = false; drawLobby = null; ballot = betWin = trickWin = rollAsk = null; lay(); document.body.classList.remove('playing'); W.reset(COLORS.slice(0, 7)); W.setMargins(0, 0, 0, 0); W.setDay(3.75); W.shot('title', 0); W.DRIFT(3); W.pawnGlow(-1); Sound.mode('calm');
    var demo = E.createGame({ seed: 11, players: COLORS.slice(0, 7).map(function (c, i) { return { name: 'P' + i, color: c }; }) });
    [[0, [0, 1]], [1, [2]], [3, [3, 4]], [5, [5, 6, 0]], [6, [1, 2]], [8, [4]], [9, [6, 3]]].forEach(function (x) { demo.districts[x[0]].houses = x[1]; }); W.sync(demo);
    hide('stage'); hide('modal'); hide('dock');
    var saved = store.get(SAVE), logo = '<h1 class="logo" aria-label="Droptown">' + 'DROPT'.split('').map(function (l) { return '<span>' + l + '</span>'; }).join('') + '<span class="o">O</span><span>W</span><span>N</span></h1>';
    var el = show('screen', '<div class="title">' + logo + '<p class="edition">Small table, for 4 or 5 players</p><p class="tagl">The city is falling out of the sky. Every round, you vote on which piece goes next.</p><div class="btns"><button class="btn go" data-k="play">Play</button>' +
      (saved && saved.s ? '<button class="btn" data-k="resume">Resume round ' + Math.max(1, saved.s.round) + '</button>' : '') + '<button class="btn ghost" data-k="film">Watch the rules</button><button class="btn ghost" data-sound>Music</button></div></div>');
    el.querySelector('[data-sound]').onclick = function (e) { e.stopPropagation(); soundPanel(); };
    choice(el).then(async function (k) {
      if (k === 'resume') return resume(saved);
      if (k === 'film') { await film(); return title(); }
      await film(); lobby();
    });
  }
  function film() {
    return new Promise(function (res) {
      var f = $('film'), v = $('video'), done = false;
      function end() { if (done) return; done = true; v.pause(); f.hidden = true; Sound.duck(false); v.onended = v.onerror = null; res(); }
      Sound.unlock(); Sound.duck(true); f.hidden = false; v.volume = Sound.vol.video / 100; v.currentTime = 0; v.onended = end; v.onerror = end; $('skip').onclick = end;
      keyHandler = function (e) { if (e.key === 'Escape' || e.key === ' ') { end(); return true; } };
      var p = v.play(); if (p && p.catch) p.catch(function (err) { if (err && err.name === 'NotAllowedError') { v.muted = true; v.play().catch(end); } else end(); });
    });
  }
  function nextColor() { return COLORS.filter(function (c) { return !roster.some(function (r) { return r.color === c; }); })[0]; }
  var BOTS = ['Amelia', 'Otto', 'Bessie', 'Felix', 'Greta', 'Hugo', 'Ines', 'Jasper', 'Kiki', 'Lars'];
  function isSmall() { return true; } // this copy of the game is always the small table
  function lastRound(l) { return !isSmall() ? l : l === 7 ? E.SMALL.rounds : Math.min(l, E.SMALL.quick); } // a smaller city lands sooner
  function lobby() {
    playing = false; W.shot('wide', 1.6); Phones.refresh(); if (!roster.length) roster = (store.get(ROSTER) || []).slice(0, E.SMALL.max);
    var el = show('screen', '<div class="card lobby"><div class="top"><div><h2>Who’s playing?</h2><p>3 to 5 players, best with 4 or 5. Sit in this order, or shuffle it.</p></div><div class="joinhint"></div></div><div class="cols"><div>' +
      '<form class="add"><input maxlength="12" placeholder="Type a name, press Enter" aria-label="Player name" autocomplete="off"><button class="btn dark" type="submit">Add player</button><button class="btn" type="button" data-a="bot">Add computer</button></form><div class="seats"></div><div class="choices"><div class="seg" role="group" aria-label="Game length"><button data-len="7">Full game<small></small></button><button data-len="5">Quick<small></small></button></div><div class="seg" role="group" aria-label="Which districts"><button data-opt="board" data-v="mixed">New city<small></small></button><button data-opt="board" data-v="classic">Classic<small></small></button></div><div class="seg" role="group" aria-label="Secret characters"><button data-opt="chars" data-v="1">Characters<small>one secret each</small></button><button data-opt="chars" data-v="">Without<small>simpler</small></button></div></div></div><div class="joinbox"></div></div>' +
      '<div class="foot"><div style="display:flex;gap:1.4rem"><button class="btn small" data-a="back">Back</button><button class="btn small" data-a="shuffle">Shuffle seats</button><button class="btn small" data-a="sound">Music and volume</button></div><button class="btn go" data-a="start"></button></div></div>');
    var input = el.querySelector('input'); keyHandler = null;
    function draw() {
      el.querySelector('.seats').innerHTML = roster.map(function (r, i) { return '<div class="seat">' + chipOf(r, 's') + '<span class="nm">' + esc(r.name) + '</span>' + (r.cpu ? '<span class="cpu">computer</span>' : Phones.has(r.name) ? '<span class="cpu on">on phone</span>' : '') + '<button class="x" data-x="' + i + '" aria-label="Remove ' + esc(r.name) + '">✕</button></div>'; }).join('') || '<p class="empty">Add everybody at the table. Short of people? Add computer players and they will play their own turns.</p>';
      el.querySelectorAll('[data-len]').forEach(function (b) { b.setAttribute('aria-pressed', +b.dataset.len === len); }); el.querySelectorAll('[data-opt]').forEach(function (b) { b.setAttribute('aria-pressed', typeof opts[b.dataset.opt] === 'boolean' ? !!b.dataset.v === opts[b.dataset.opt] : b.dataset.v === opts[b.dataset.opt]); });
      var sm = isSmall(), places = sm ? E.SMALL.places : E.N; [['[data-len="7"]', lastRound(7) + ' rounds'], ['[data-len="5"]', lastRound(5) + ' rounds'], ['[data-v=mixed]', places + ' of ' + E.DISTRICTS.length + ', dealt'], ['[data-v=classic]', 'same ' + places]].forEach(function (x) { el.querySelector(x[0] + ' small').textContent = x[1]; });
      var jb = el.querySelector('.joinbox'), want = Phones.kind ? Phones.url() : 'none'; if (jb.dataset.u !== want) { jb.dataset.u = want; jb.innerHTML = joinHTML(); }
      var go = el.querySelector('[data-a=start]'), n = roster.length; go.disabled = n < 3; go.textContent = n < 3 ? 'Add ' + plural(3 - n, 'more player') : 'Start with ' + n + ' players';
      el.querySelector('[type=submit]').disabled = el.querySelector('[data-a=bot]').disabled = n >= E.SMALL.max; store.set(ROSTER, roster);
    }
    drawLobby = draw; el.add = add;
    function add(name, cpu) { if (roster.length >= E.SMALL.max || !name) return; var base = name, k = 2; while (roster.some(function (r) { return r.name.toLowerCase() === name.toLowerCase(); })) name = base.slice(0, 10) + ' ' + k++; roster.push({ name: name, color: nextColor(), cpu: !!cpu }); Sound.play('build'); draw(); return name; }
    el.querySelector('form').onsubmit = function (e) { e.preventDefault(); Sound.unlock(); add(input.value.trim()); input.value = ''; input.focus(); };
    el.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return; Sound.unlock();
      if (b.dataset.x) { Phones.drop(roster[+b.dataset.x].name); roster.splice(+b.dataset.x, 1); draw(); } if (b.dataset.opt) { opts[b.dataset.opt] = typeof opts[b.dataset.opt] === 'boolean' ? !!b.dataset.v : b.dataset.v; store.set('droptown-small.opts', opts); draw(); } if (b.dataset.addr) { Phones.pick++; draw(); } if (b.dataset.len) { len = +b.dataset.len; draw(); }
      var a = b.dataset.a; if (a) Sound.play('click');
      if (a === 'bot') add(BOTS.filter(function (n) { return !roster.some(function (r) { return r.name === n; }); })[0], true);
      if (a === 'sound') soundPanel();
      if (a === 'shuffle') { for (var i = roster.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = roster[i]; roster[i] = roster[j]; roster[j] = t; } draw(); }
      if (a === 'back') { el.onclick = null; drawLobby = null; title(); } if (a === 'start') { el.onclick = null; drawLobby = null; begin(); }
    };
    draw(); input.focus();
  }

  // ---------- secret cards ----------
  function secretHTML(p) {
    var P = S.players[p], R = S.rules, c = P.char && E.CH[P.char];
    return '<div class="sec' + (c ? ' three' : '') + '"><div class="sv">' + pic(P.home, 'full') + '<div class="tx"><b>Your Home. Save it.</b><h3>' + D[P.home].name + '</h3><p>+' + R.homeEnd + ' coins if it still flies at the end.</p></div></div><div class="sk">' + pic(P.rival, 'full') + '<div class="tx"><b>Your Rival. Sink it.</b><h3>' + D[P.rival].name + '</h3><p>+' + R.rivalEnd + ' coins if it has fallen by the end.</p></div></div>' + (c ? '<div class="sc2"><div class="tx"><b>Your character</b><h3>' + c.name + '</h3><p>' + c.text + '</p></div></div>' : '') + '</div>';
  }
  function joinHTML() { // the code that brings a phone into the game
    if (!Phones.kind) return '<div class="nophone"><h3>Voting on phones</h3><p>Phones cannot join this version of the game. Run it on your own computer, or from its public web address, and a code to scan appears here.</p></div>';
    var u = Phones.url(); return '<div class="qr">' + QR.svg(u) + '<h3>Scan to join</h3><p>' + (Phones.kind === 'local' ? 'Phones must be on the same Wi-Fi.<br><b>' + esc(u.replace(/^http:\/\//, '').replace(/\/?#.*$/, '')) + '</b>' : 'Nothing to install.') + '</p>' + (Phones.urls.length > 1 ? '<button class="btn small" data-addr="1" data-k="addr">Not opening? Try another code</button>' : '') + '</div>';
  }
  async function peek(p, last) {
    var ep = game;
    var el = show('screen', '<div class="card peek">' + chip(p) + '<h2>' + nm(p) + ' only!</h2><p class="lead">Everybody else: eyes shut. ' + nm(p) + ' has a secret card to memorize.</p><div style="display:flex;gap:3rem;align-items:center">' +
      '<button class="hold" aria-label="Hold to see the card"><span class="shut">Press and hold to look<small>Mouse, or the space bar. It hides again when you let go.</small></span></button>' + '</div>' +
      '<div class="foot" style="justify-content:center"><button class="btn go" data-k="ok" disabled>' + (last || 'Got it. Next player') + '</button></div></div>'); el.classList.add('dim');
    var h = el.querySelector('.hold'), shut = h.innerHTML, ok = el.querySelector('[data-k]');
    function open() { if (h.dataset.o) return; h.dataset.o = 1; h.innerHTML = secretHTML(p); ok.disabled = false; } function close() { if (!h.dataset.o) return; delete h.dataset.o; h.innerHTML = shut; }
    h.onpointerdown = function (e) { Sound.unlock(); if (h.setPointerCapture) try { h.setPointerCapture(e.pointerId); } catch (x) {} open(); }; h.onpointerup = h.onpointercancel = h.onlostpointercapture = close; h.oncontextmenu = function (e) { e.preventDefault(); };
    var kd = function (e) { if (e.key === ' ') { e.preventDefault(); e.stopPropagation(); open(); } }, ku = function (e) { if (e.key === ' ') close(); }; document.addEventListener('keydown', kd, true); document.addEventListener('keyup', ku, true); window.addEventListener('blur', close);
    await choice(el); document.removeEventListener('keydown', kd, true); document.removeEventListener('keyup', ku, true); window.removeEventListener('blur', close); Sound.play('shield');
    if (ep === game) hide('screen');
  }

  // ---------- starting, saving, undoing ----------
  async function begin() {
    var ep = ++epoch, seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0; if (window.TEST_SEED) seed = window.TEST_SEED++;
    S = E.createGame({ players: roster, seed: seed, rounds: lastRound(len), places: isSmall() ? E.SMALL.places : E.N, rules: isSmall() ? E.SMALL.rules : null, board: opts.board, chars: opts.chars }); lay(); game++; busy = live = false; playing = true; threw = {}; ballot = betWin = trickWin = rollAsk = null; offers = []; said = {}; giving = {}; overText = ''; tells = Bots.newTells(S.players.length); undo = [];
    W.reset(S.players.map(function (p) { return p.color; })); W.sync(S); W.setDay(0, 1); W.DRIFT(1);
    var phones = people().filter(onPhone), humans = people().filter(function (p) { return !onPhone(p); });
    if (phones.length) {
      var eq = show('screen', '<div class="card peek"><h2>Look at your phone</h2><p class="lead">Your secret card is there. Press and hold it to see your Home, your Rival' + (opts.chars ? ' and your character' : '') + '. Tell nobody the truth. Two players can have the same Home, so you may have a secret ally.</p><div class="pills">' + phones.map(function (p) { return pill(p); }).join('') + '</div><button class="btn go" data-k="ok">' + (humans.length ? 'Next: players without a phone' : 'Everybody has looked. Start') + '</button></div>'); eq.classList.add('dim'); await choice(eq); if (ep !== epoch) return;
    }
    if (humans.length) {
      var el = show('screen', '<div class="card peek"><h2>Secret cards</h2><p class="lead">One at a time, ' + (phones.length ? 'everyone without a phone' : 'everyone') + ' looks at a secret card. Your Home: save it. Your Rival: sink it.' + (opts.chars ? ' Your character: one special rule, only for you.' : '') + ' Tell nobody the truth. Two players can have the same Home, so you may have a secret ally.</p><button class="btn go" data-k="ok">Start with ' + nm(humans[0]) + '</button></div>'); el.classList.add('dim'); await choice(el); if (ep !== epoch) return;
      for (var i = 0; i < humans.length; i++) { await peek(humans[i], i === humans.length - 1 ? 'Got it. Start the game' : 'Got it. ' + nm(humans[i + 1]) + ' is next'); if (ep !== epoch) return; }
    }
    enter();
  }
  function resume(o) { S = E.upgrade(o.s); lay(); game++; busy = false; playing = true; threw = {}; ballot = betWin = trickWin = rollAsk = null; offers = []; said = {}; giving = {}; overText = ''; tells = o.tells; undo = []; roster = S.players.map(function (p) { return { name: p.name, color: p.color, cpu: p.cpu }; }); W.reset(S.players.map(function (p) { return p.color; })); W.DRIFT(1); enter(); }
  function enter() {
    hide('screen'); document.body.classList.add('playing'); document.body.classList.toggle('many', S.players.length > 8); frameBoard(0); live = true; refresh(); loop();
  }
  function save() { store.set(SAVE, S.phase === 'over' ? null : { s: S, tells: tells }); }
  function refresh() { // draw everything straight from the state
    shown = S.players.map(function (p) { return p.coins; }); W.sync(S); W.setDay(W.dayForRound(Math.max(1, S.round), S.rounds), S.round ? .8 : 0); W.shot('board', 1); hide('stage'); hide('modal'); $('banner').innerHTML = ''; W.clearDice(); drawAll();
  }
  var red = []; // districts shown in danger; a warning sounds when a new one joins them
  function redden(quiet) { var now = E.danger(S), fresh = now.some(function (d) { return red.indexOf(d) < 0; }); red = now; W.setDanger(now); if (fresh && !quiet) Sound.play('danger'); }
  function thunder() { Sound.play('thunder'); }
  function drawAll() { drawPlayers(); drawTop(); drawLabels(); red = S.round && !/^(round|final|over)$/.test(S.phase) ? E.danger(S) : []; W.setDanger(red); W.pawnGlow(/roll|split|act|casino|duel/.test(S.phase) ? E.roller(S) : -1); }

  // ---------- always-visible parts ----------
  // The list runs in turn order, from the player who starts the round at the top, and says who is done and who is still to go.
  function lineUp() { return S.phase === 'round' || !S.order.length ? E.range(S.players.length).map(function (i) { return (S.first + i) % S.players.length; }) : S.order; }
  function turnState(p) { // '' while nobody is taking turns, such as during the vote
    if (S.phase === 'round') return p === S.first ? 'first' : 'wait'; if (!/^(roll|split|act|casino|duel)$/.test(S.phase)) return '';
    var i = S.order.indexOf(p); return i < S.turn ? 'done' : i === S.turn ? 'now' : i === S.turn + 1 ? 'next' : 'wait';
  }
  var TURN = { first: 'First', done: 'Done', now: 'Now', next: 'Next', wait: 'To go' };
  function drawPlayers() {
    var line = lineUp(), was = {}; line.forEach(function (p) { var el = $('pl' + p); if (el) was[p] = el.offsetTop; });
    var on = /roll|split|act|casino|duel/.test(S.phase) ? E.roller(S) : S.phase === 'tie' ? E.underdog(S) : -1;
    $('players').innerHTML = line.map(function (p) {
      var P = S.players[p], st = turnState(p), sus = E.suspects(S, p), info = '';
      // The house count always comes first, and every clue stays on show, so nobody has to remember anything.
      if (P.homeless) info = D[P.home].name + ' fell <span class="tag r">Votes ×2</span>';
      else if (known(p)) info = '<span class="home">' + pic(P.home) + 'Home: ' + D[P.home].name + '</span>';
      else if (sus.length <= Math.max(3, ruledOut(p).length)) info = '<span class="cl">Home: ' + either(sus.map(function (d) { return D[d].name; })) + '?</span>';
      else if (ruledOut(p).length) info = '<span class="cl">Home is not: ' + ruledOut(p).map(function (d) { return D[d].name; }).join(', ') + '</span>';
      info = '<span class="hs"><span class="house" style="--c:' + P.color + '"></span>' + plural(E.houseCount(S, p), 'house') + (P.cpu ? ', computer' : '') + '</span>' + (P.charKnown ? '<span class="ch' + (P.charUsed ? ' used' : '') + '">' + the(P.char) + '</span>' : '') + info;
      if (P.rivalKnown) info += '<span class="rv">Rival: ' + D[P.rival].name + '</span>';
      if (P.shares) info += '<span class="tag g">' + plural(P.shares, 'share') + '</span>'; if (P.extra) info += '<span class="tag r">+' + plural(P.extra, 'vote') + '</span>';
      return '<div class="pl' + (p === on ? ' on' : '') + (st ? ' t-' + st : '') + '" id="pl' + p + '" style="--c:' + P.color + '">' + chip(p) + (st === 'done' ? '<i class="tick" aria-hidden="true">✓</i>' : '') + (st ? '<span class="st">' + TURN[st] + '</span>' : '') + '<div class="nm">' + nm(p) + '</div><div class="co"><span class="coin"></span><span class="cv">' + shown[p] + '</span></div><div class="in">' + info + '</div></div>';
    }).join('');
    line.forEach(function (p) { var el = $('pl' + p), dy = was[p] === undefined ? 0 : was[p] - el.offsetTop; if (Math.abs(dy) > 30) el.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }], { duration: 700 / Math.min(4, W.speed), easing: 'cubic-bezier(.3,0,.2,1)' }); }); // a new round: everybody slides to their new place
  }
  function drawTop() {
    var F = E.FC[S.forecast], pips = ''; for (var i = 1; i <= S.rounds; i++) pips += '<i class="' + (i <= S.fallen.length ? 'd' : i === S.round ? 'n' : '') + '"></i>';
    $('top').innerHTML = '<div class="round"><b>Round ' + Math.max(1, S.round) + ' of ' + S.rounds + '</b><div class="pips" aria-hidden="true">' + pips + '</div></div>' + (S.round && S.forecast !== 'clear' && !/round|final|over/.test(S.phase) ? '<div class="sky"><b>' + F.name + '</b><span>' + F.text + '</span></div>' : '') +
      '<div class="tools">' + (E.dealsOpen(S) ? '<button class="btn dark small" id="bDeal">Give coins</button>' : '') + '<button class="btn dark small" id="bUndo"' + (undo.length ? '' : ' disabled') + '>Undo</button><button class="btn dark small" id="bMenu">Menu</button></div>';
    if ($('bDeal')) $('bDeal').onclick = function () { if (!busy && E.dealsOpen(S)) dealModal(); }; $('bUndo').onclick = doUndo; $('bMenu').onclick = menuModal;
  }
  function drawLabels(pick) { // pick: { districts: [...], numbers: {d: n} } while a district is being chosen
    var dz = S.round && !/^(round|final|over)$/.test(S.phase) ? E.danger(S) : [];
    $('labels').innerHTML = E.alive(S).map(function (d) {
      var w = E.weight(S, d), c = pick ? (pick.districts.indexOf(d) >= 0 ? ' pick' : ' dim') : '';
      return '<button class="lb' + (dz.indexOf(d) >= 0 ? ' dz' : '') + c + '" data-d="' + d + '"><span class="nm">' + (pick && pick.numbers && pick.numbers[d] ? '<span class="n">' + pick.numbers[d] + '</span>' : '') + D[d].name + (S.storm === d ? ICON.s : '') + (S.shield === d ? ICON.h : '') + '<span class="w" title="Weight">' + ICON.w + w + '</span></span>' + livesHere(d) + '</button>';
    }).join('');
    labelEls = Array.from($('labels').children).map(function (el) { return { el: el, d: +el.dataset.d, w: el.offsetWidth, h: el.offsetHeight }; }); place();
  }
  function known(p) { var P = S.players[p]; return !P.homeless && (P.unmasked || E.suspects(S, p).length === 1); }
  function ruledOut(p) { var sus = E.suspects(S, p); return E.alive(S).filter(function (d) { return sus.indexOf(d) < 0; }); } // flying districts that the clues say are not this player's Home
  function livesHere(d) { // once a Home is public, the board says whose it is
    var who = E.range(S.players.length).filter(function (p) { return known(p) && S.players[p].home === d; });
    return who.length ? '<span class="hm">' + who.map(function (p) { return '<i style="--c:' + S.players[p].color + '"></i>' + nm(p); }).join(' and ') + (who.length > 1 ? ' live here' : ' lives here') + '</span>' : '';
  }
  var labelEls = [];
  function place() { // every label hangs just under its own island and points at it; neighbours that would touch slide apart sideways
    if (!document.body.classList.contains('playing')) return;
    var at = labelEls.map(function (L) { var q = W.project(W.islandPoint(L.d, 0, -.6, 2.35)); if (!q) return null; var s = Math.max(.82, Math.min(1.1, q.s * .98)); return { L: L, x: q.x, y: q.y, s: s, w: L.w * s, h: L.h * s, dx: 0 }; }).filter(Boolean);
    for (var n = 0; n < 3; n++) for (var i = 0; i < at.length; i++) for (var j = i + 1; j < at.length; j++) {
      var a = at[i], b = at[j]; if (a.y > b.y + b.h || b.y > a.y + a.h) continue;
      var left = a.x < b.x ? a : b, right = left === a ? b : a, over = left.x + left.dx + left.w / 2 + 8 - (right.x + right.dx - right.w / 2);
      if (over > 0) { left.dx -= over / 2; right.dx += over / 2; }
    }
    var wall = $('players').getBoundingClientRect().right;
    at.forEach(function (q) {
      var most = q.w * .36, half = q.w / 2 + 10; q.dx = Math.max(wall + half - q.x, Math.min(innerWidth - half - q.x, q.dx)); q.dx = Math.max(-most, Math.min(most, q.dx)); // stay on the screen and clear of the player list
      q.L.el.style.transform = 'translate(' + (q.x + q.dx).toFixed(1) + 'px,' + q.y.toFixed(1) + 'px) translate(-50%,0) scale(' + q.s.toFixed(3) + ')';
      q.L.el.style.setProperty('--tip', (-q.dx / q.s).toFixed(1) + 'px');
    });
  }
  W.onframe = place;
  $('labels').onclick = function (e) { var b = e.target.closest('.lb'); if (!b) return; if (labelPick) labelPick(+b.dataset.d); else infoModal(+b.dataset.d); };
  var labelPick = null;

  function bump(p, n) {
    shown[p] += n; var el = $('pl' + p); if (!el) return; el.querySelector('.cv').textContent = shown[p];
    var x = document.createElement('span'); x.className = 'pop' + (n < 0 ? ' neg' : ''); x.textContent = (n > 0 ? '+' : '−') + Math.abs(n); el.appendChild(x);
    x.animate([{ opacity: 0, transform: 'translateY(1.5rem)' }, { opacity: 1, transform: 'none', offset: .2 }, { opacity: 1, offset: .7 }, { opacity: 0, transform: 'translateY(-2.4rem)' }], { duration: 1500 }).onfinish = function () { x.remove(); };
  }
  function centre(el) { var r = el.getBoundingClientRect(); return { x: r.right - r.width * .2, y: r.top + r.height / 2 }; }
  function fly(from, to, n) { // coins sail across the screen
    n = Math.min(n, 9); var f = $('fly'); if (!from || !to) return;
    for (var i = 0; i < n; i++) (function (i) {
      var c = document.createElement('span'); c.className = 'coin'; f.appendChild(c); var mx = (from.x + to.x) / 2 + (i % 3 - 1) * 60, my = Math.min(from.y, to.y) - 90 - i * 12;
      c.animate([{ transform: 'translate(' + from.x + 'px,' + from.y + 'px) scale(.4)' }, { transform: 'translate(' + mx + 'px,' + my + 'px) scale(1.25)', offset: .5 }, { transform: 'translate(' + to.x + 'px,' + to.y + 'px) scale(.7)' }], { duration: 650 / Math.min(4, W.speed), delay: i * 55, easing: 'cubic-bezier(.4,0,.3,1)', fill: 'both' }).onfinish = function () { c.remove(); };
    })(i);
  }
  function at(d) { return W.project(W.islandPoint(d, 0, 1, .5)); }
  async function banner(h, sub, p, dur, low) {
    $('banner').className = low ? 'low' : ''; var P = p === undefined || p === null ? null : S.players[p]; $('banner').innerHTML = '<div class="bn in-up"' + (P ? ' style="--c:' + P.color + ';--ct:' + ink(P.color) + '"' : '') + '><h2>' + h + '</h2>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>';
    await W.wait(dur || 1.5); var b = $('banner').firstChild; if (b) { b.classList.remove('in-up'); b.classList.add('out'); } await W.wait(.25); $('banner').innerHTML = '';
  }

  // ---------- playing the event list ----------
  var ACT = {
    round: async function (e) {
      drawTop(); W.setDay(W.dayForRound(e.round, S.rounds), 2.5); W.shot('board', .9); Sound.mode('calm'); Sound.newRound(); Sound.play(e.round === S.rounds ? 'trouble' : 'banner'); var F = E.FC[e.forecast];
      var go1 = nm(S.order[0]) + ' goes first'; await banner('Round ' + e.round, e.round === 1 ? go1 + '. One die moves you, the other pays you.' + (S.rules.startHouses ? ' Small table: you all start with a house, and houses pay ' + S.rules.tip + '.' : '') : e.round === S.rounds ? 'The last round! ' + go1 + '. After the vote, the city lands.' : go1, null, e.round === 1 || e.round === S.rounds ? 2.2 : 1.6);
      if (e.forecast !== 'clear') { Sound.play('banner'); await banner(F.name, F.text, null, 3); }
      Sound.play('gust', 1 / W.speed); await W.moveStorm(e.storm, thunder); drawLabels(); redden(true); if (e.round === 1) await banner('The storm is over the ' + D[e.storm].name, 'Red districts are in danger: the storm’s, plus the two heaviest.', null, 3);
    },
    turn: async function (e) { drawAll(); var fin = $('pl' + S.order[S.turn - 1]); if (fin) fin.classList.add('just'); Sound.play('banner'); W.balloonLift(e.p); await W.wait(.15); },
    again: async function (e) { drawAll(); await banner('Extra turn!', nm(e.p) + ' goes again', e.p, 1.1); },
    roll: async function (e) {
      hide('dock'); W.shot('dice', .7); Sound.play('dice'); await W.wait(.12); await W.roll(e.dice); if (e.dbl) { Sound.play('right'); await banner('Doubles!', 'Two actions this turn', e.p, 1.2, true); } else await W.wait(.35);
    },
    coins: async function (e) {
      if (e.why === 'bank') Sound.play('coin');
      bump(e.p, e.n); var el = $('pl' + e.p); if (e.n > 0) { Sound.play('coin'); fly(e.why === 'die' ? W.project([0, 1, 0]) : e.why === 'relief' || e.why === 'seven' ? { x: innerWidth * .6, y: innerHeight * .4 } : at(S.players[e.p].pos), centre(el), e.n); } else Sound.play('lose');
      await W.wait(e.why === 'die' ? .3 : /betwin|bank/.test(e.why) ? .2 : .55);
    },
    pay: async function (e) { if (/steal|pocket|fine/.test(e.why)) Sound.play('thief'); if (e.why === 'deal') { Sound.play('stamp'); toast('A secret deal pays out: ' + nm(e.from) + ' pays ' + nm(e.to)); await W.wait(.6); } bump(e.from, -e.n); fly(centre($('pl' + e.from)), centre($('pl' + e.to)), e.n); await W.wait(e.why === 'tax' || e.why === 'robin' ? .12 : .35); bump(e.to, e.n); Sound.play('coin'); await W.wait(e.why === 'tax' || e.why === 'robin' ? .12 : .5); },
    move: async function (e) { W.clearDice(); W.shot('board', .6); W.setSpots({}); await W.hop(e.p, e.path, function () { Sound.play('hop'); }); },
    sail: async function (e) { Sound.play('hop'); await W.sail(e.p, e.to); drawAll(); },
    tips: async function (e) { for (var i = 0; i < e.list.length; i++) { var t = e.list[i]; fly(at(e.d), centre($('pl' + t.p)), t.n); Sound.play('coin'); await W.wait(.16); (function (t) { W.wait(.5).then(function () { bump(t.p, t.n); }); })(t); } await W.wait(.75); },
    build: async function (e) { Sound.play('build'); await W.addHouse(e.d, e.p); drawLabels(); redden(); await W.wait(.25); },
    power: async function (e) { if (e.id === 'arena' && S.duel) { Sound.play('clash'); return banner(nm(S.duel.p) + ' against ' + nm(S.duel.who), 'Highest total wins. ' + nm(S.duel.p) + ' wins ties.', S.duel.p, 1.5); } if (/casino|harbor|arena|fair/.test(e.id)) return; await banner(D[e.d].power, null, e.p, .8); },
    casino: async function (e) { hide('dock'); Sound.play('dice'); W.shot('dice', .5); await W.roll([e.roll]); if (e.bust) { Sound.play('bust'); await banner('Bust!', 'A ' + e.roll + '. The pot is gone.', null, 1.5, true); W.clearDice(); W.shot('board', .7); } else { Sound.play('coin'); await W.wait(.15); } },
    duelroll: async function (e) { hide('dock'); W.shot('dice', .6); Sound.play('dice'); await W.roll(e.a, { tint: pale(e.p), size: 1.05, at: [[-2.3, -.7], [-.95, -.7]] }); await W.wait(.5); },
    duel: async function (e) {
      hide('dock'); W.shot('dice', .6); var a = e.a[0] + e.a[1], b = e.b[0] + e.b[1];
      Sound.play('dice'); await W.roll(e.b, { tint: pale(e.who), size: 1.05, keep: true, at: [[.95, .8], [2.3, .8]] }); await W.wait(.3);
      Sound.play(e.won ? 'right' : 'wrong'); await banner(nm(e.won ? e.p : e.who) + ' wins', nm(e.p) + ' ' + a + ', ' + nm(e.who) + ' ' + b, e.won ? e.p : e.who, 2, true); W.clearDice(); W.shot('board', .7);
    },
    takeover: async function (e) { Sound.play('stamp'); await W.takeHouse(e.d, e.who, e.p); await banner('Hostile takeover', nm(e.p) + ' now owns ' + nm(e.who) + '’s house in the ' + D[e.d].name, e.p, 1.8); },
    shield: async function (e) { Sound.play('shield'); await W.setShield(e.d); drawLabels(); redden(); await banner('Shielded', 'The ' + D[e.d].name + ' is safe this round', e.p, 1.6); },
    anvil: async function (e) { Sound.play('whistle', 1 / W.speed); await W.dropAnvil(e.d, function () { Sound.play('anvil'); }); drawLabels(); redden(true); await W.wait(.6); },
    storm: async function (e) { Sound.play('gust', 1 / W.speed); await W.moveStorm(e.d, thunder); drawLabels(); redden(true); await W.wait(.3); },
    char: async function (e) { // a secret character steps forward
      var c = E.CH[e.id]; hide('dock'); Sound.play('unveil'); $('banner').className = 'over'; var P = S.players[e.p];
      $('banner').innerHTML = '<div class="bn in-up" style="--c:' + P.color + ';--ct:' + ink(P.color) + '"><h2>' + nm(e.p) + ' is the ' + c.name + '!</h2><p>' + c.text + '</p></div>'; drawPlayers(); await W.wait(c.when === 'auto' ? 2.8 : 3.4); $('banner').innerHTML = ''; $('banner').className = '';
    },
    revote: async function (e) { tallyStage(); Sound.play('vote'); say2(nm(e.p) + ' moves ' + (e.who === e.p ? 'their own' : nm(e.who) + '’s') + ' vote to the ' + D[e.d].name); await W.wait(1.8); },
    stuff: async function (e) { tallyStage(); Sound.play('stamp'); say2(plural(e.n, 'more vote') + ' for the ' + D[e.d].name); await W.wait(1.8); },
    cancel: async function (e) { tallyStage(); Sound.play('stamp'); say2(nm(e.who) + '’s vote does not count'); await W.wait(1.8); },
    swap: async function (e) { tallyStage(); Sound.play('clash'); say2(nm(e.p) + '’s Home and Rival have swapped'); await W.wait(2.2); drawPlayers(); },
    smuggle: async function (e) { Sound.play('thief'); await W.smuggle(e.d, e.p, e.to); Sound.play('build'); drawLabels(); redden(); await banner('Smuggled!', nm(e.p) + '’s house is now in the ' + D[e.to].name, null, 1.8); },
    extra: async function (e) { drawPlayers(); await banner('Vote bought', nm(e.p) + '’s vote counts ×' + E.votePower(S, e.p) + ' this round', e.p, 1.8); },
    scoop: async function (e) { Sound.play('stamp'); show('stage', '<div class="scene in-up"><div class="paper"><h2>EXTRA! EXTRA!</h2><p>' + nm(e.who) + ' wants the ' + D[e.d].name + ' gone</p>' + pic(e.d, 'full') + '</div></div>'); await W.wait(3.6); hide('stage'); drawPlayers(); },
    wreck: async function (e) { Sound.play('whistle', .6 / W.speed); await W.wait(.45); Sound.play('rubble'); await W.wreck(e.d, e.who); drawLabels(); redden(); await banner('Knocked down!', nm(e.who) + ' lost a house in the ' + D[e.d].name, e.p, 1.6); },
    shot: async function (e) { hide('dock'); W.shot('board', .5); banner(nm(e.p) + ' fires ' + nm(e.who) + '!', 'Next stop: the ' + D[e.to].name, e.who, 1.4); await W.shoot(e.who, e.to, function (n) { Sound.play(n === 'boom' ? 'boom' : 'rubble'); }); drawAll(); },
    fair: async function (e) {
      Sound.play('dice'); var mine = e.rolls[e.p]; show('stage', '<div class="scene in-up"><h2>' + nm(e.p) + ' against everybody</h2><div class="crowd">' + e.rolls.map(function (r, q) { return '<div class="' + (q === e.p ? 'me' : r < mine ? 'beat' : '') + '">' + chip(q) + '<b>' + nm(q) + '</b><i>' + r + '</i></div>'; }).join('') + '</div><h2 class="v">' + (e.beat ? 'Beats ' + e.beat + ' and takes ' + plural(e.beat * S.rules.fair, 'coin') : 'Beats nobody') + '</h2></div>'); await W.wait(1); Sound.play(e.beat ? 'right' : 'wrong'); await W.wait(2.4); hide('stage');
    },
    bankrupt: async function (e) { Sound.play('bust'); await banner('The Bank has failed', 'Shares gone: ' + e.list.map(function (x) { return nm(x.p) + ' ' + x.n; }).join(', '), null, 2.4); },
    bets: async function (e) { var side = function (won) { return e.list.filter(function (b) { return b.won === won; }).map(function (b) { return nm(b.p) + ' ' + b.n; }).join(', '); }, w = side(true), l = side(false); await banner('Side bets', (w ? 'Won: ' + w : 'Nobody won') + (l ? '. Lost: ' + l : ''), null, 2.2, true); },
    spy: async function (e) {
      Sound.play('drum'); show('stage', '<div class="scene in-up"><h2>' + nm(e.who) + ' lives in ' + (e.set.length === 1 ? 'the' : 'one of these') + '</h2><div class="row">' + e.set.map(function (d) { return '<div class="clue">' + pic(d, 'full') + D[d].name + '</div>'; }).join('') + '</div></div>'); await W.wait(4); hide('stage'); drawPlayers();
    },
    unmask: async function (e) {
      Sound.play('drum'); show('stage', '<div class="scene in-up"><h2>' + nm(e.p) + ' says ' + nm(e.who) + ' lives in the ' + D[e.d].name + '</h2><div class="row">' + pic(e.d, 'full big-pic') + '</div><h2 class="v" style="min-height:7rem"></h2></div>'); await W.wait(2.4);
      Sound.play(e.right ? 'right' : 'wrong'); var v = document.querySelector('#stage .v'); if (v) { v.style.color = e.right ? '#7fe0a8' : '#ff9d86'; v.textContent = e.right ? 'Right! Unmasked.' : 'Wrong!'; } await W.wait(2); hide('stage'); drawPlayers();
    },
    votes: async function (e) {
      Sound.mode('tense'); var N = S.nominees; show('stage', posters(N, 'tally')); var run = {}, none = []; N.forEach(function (d) { run[d] = 0; });
      for (var p = 0; p < e.votes.length; p++) {
        var d = e.votes[p]; if (d === null) { none.push(p); continue; } await W.wait(.42); var el = document.querySelector('[data-po="' + d + '"]'); if (!el) return;
        run[d] += e.powers[p]; el.querySelector('.tally').textContent = run[d]; el.querySelector('.chips').insertAdjacentHTML('beforeend', pill(p, 'in-up', e.powers[p] > 1 ? ' ×' + e.powers[p] : '')); Sound.play('vote');
      }
      if (none.length) { say2('No vote: ' + none.map(nm).join(', ')); await W.wait(.6); } await W.wait(.5);
    },
    verdict: async function (e) {
      var h = document.querySelector('#stage h2'); if (!h) return; say2(''); if (Object.keys(e.tally).every(function (d) { return !e.tally[d]; })) { h.textContent = 'Nobody voted!'; await W.wait(1.6); }
      if (e.tied.length === 1) { document.querySelector('[data-po="' + e.tied[0] + '"]').classList.add('lose'); h.textContent = 'The ' + D[e.tied[0]].name + ' falls' + (S.forecast === 'opposite' ? ': fewest votes' : ''); Sound.play('doom'); await W.wait(2.1); hide('stage'); }
    },
    tie: async function (e) { document.querySelector('#stage h2').textContent = 'A tie!'; Sound.play('trouble'); await W.wait(1.4); hide('stage'); drawPlayers(); await banner('The underdog decides', nm(e.p) + ' has the fewest coins, so ' + nm(e.p) + ' breaks the tie', e.p, 2.2); },
    fall: async function (e) {
      hide('stage'); hide('dock'); $('labels').innerHTML = ''; labelEls = []; W.setDanger([]); W.shot('fall', 1.2, e.d); await W.wait(.7); banner('Goodbye, ' + D[e.d].name, 'Nobody can use “' + D[e.d].power + '” again', null, 2.4);
      await W.fall(e.d, function (n) { Sound.play(n, /creak|fall/.test(n) ? 1 / W.speed : 1); }); W.clearRound(); drawTop();
    },
    housesLost: async function (e) { Sound.play('rubble'); await banner('Houses lost', Object.keys(e.lost).map(function (p) { return nm(p) + ' ' + e.lost[p]; }).join(', '), null, 1.9); },
    parachute: async function (e) { Sound.play('hop'); await W.parachute(e.p, e.to); },
    homeless: async function (e) { Sound.play('trouble'); show('stage', '<div class="scene in-up"><div style="display:grid;place-items:center">' + chip(e.p) + '</div><h2 style="margin-top:2rem">It was ' + nm(e.p) + '’s Home!</h2><p class="lead">' + nm(e.p) + ' gets ' + S.rules.relief + ' coins, and from now on their vote counts twice.</p></div>'); await W.wait(3.2); hide('stage'); drawPlayers(); },
    leak: async function () {}, nominees: async function () {},
    landing: async function () { W.shot('board', 1.5); }
  };
  async function animate(events) {
    var leaks = events.filter(function (e) { return e.e === 'leak'; }), told = false;
    for (var i = 0; i < events.length; i++) {
      var e = events[i];
      if (e.e === 'leak') { if (!told) { told = true; Sound.play('banner'); show('stage', '<div class="scene"><h2>Loose Lips</h2><p class="lead">These districts are not their Homes.</p><div class="leaks">' + leaks.map(function (l) { return '<div>' + pic(l.d) + '<span><b>' + nm(l.p) + '</b> does not live in the ' + D[l.d].name + '</span></div>'; }).join('') + '</div></div>'); await W.wait(6); hide('stage'); } continue; }
      if (ACT[e.e]) await ACT[e.e](e);
    }
  }
  async function play(mv, noUndo) {
    var before = E.clone(S), r = E.apply(S, mv), ep = epoch; if (!noUndo && !(mv.t === 'round')) { undo.push(JSON.stringify({ s: before, tells: tells })); if (undo.length > 60) undo.shift(); }
    S = r.state; tells = Bots.observe(JSON.parse(JSON.stringify(tells)), r.events); save(); if (!/^(give|char)$/.test(mv.t)) threw = landed(r.events); busy = true; labelPick = rollAsk = null; W.setSpots({}); hide('dock');
    await animate(r.events); if (ep !== epoch) return; busy = false; S.players.forEach(function (P, p) { if (P.coins !== shown[p]) console.error('coin display drift', mv.t, p, shown[p], P.coins); }); shown = S.players.map(function (p) { return p.coins; }); drawAll();
  }
  function landed(ev) { // dice thrown outside the normal turn, so the phones of those players can show them as well
    var T = {}; ev.forEach(function (e) {
      if (e.e === 'duelroll') T[e.p] = { d: e.a, foe: S.players[e.who].name };
      if (e.e === 'duel') { T[e.p] = { d: e.a, won: e.won }; T[e.who] = { d: e.b, won: !e.won }; }
      if (e.e === 'casino') T[e.p] = { d: [e.roll], bust: !!e.bust };
    }); return T;
  }
  function doUndo() { // back to the last decision a person made
    if (busy || !undo.length) return; var o; do { o = JSON.parse(undo.pop()); } while (undo.length && isCpu(o.s)); S = o.s; threw = {}; ballot = betWin = trickWin = rollAsk = null; offers = []; tells = o.tells; epoch++; voteEnds = 0; save(); refresh(); loop();
  }
  function pale(p) { return GL.V.mix(GL.lin(S.players[p].color), [1, 1, 1], .45); }
  function isCpu(s) { return /roll|split|act|casino|duel/.test(s.phase) ? s.players[E.roller(s)].cpu : s.phase === 'tie' ? s.players[E.underdog(s)].cpu : false; }

  // ---------- the main loop: decide, play, repeat ----------
  async function loop() {
    var ep = ++epoch;
    while (S.phase !== 'over') {
      var mv = await decide(ep); if (ep !== epoch) return;
      await play(mv); if (ep !== epoch) return;
    }
    finale();
  }
  async function decide(ep) {
    var p = E.current(S);
    if (S.phase === 'round') {
      if (S.players.every(function (P) { return P.cpu; })) { await W.wait(.5); return { t: 'round' }; }
      var up = E.alive(S).length; dock('<div class="ask" style="margin:0"><h2>' + (S.round ? up + ' districts still fly' : 'Everyone ready?') + '</h2><span class="sub">' + nm(S.first) + ' goes first.</span><button class="btn go" data-k="go">' + (S.round ? 'Start round ' + (S.round + 1) : 'Start the game') + ' <span class="key">space</span></button></div>'); await choice($('dock')); return { t: 'round' };
    }
    if (S.phase === 'vote') return voteFlow(ep);
    if (S.phase === 'reveal') return revealFlow(ep);
    if (E.betsOpen(S)) { await betFlow(ep); if (ep !== epoch) return; }
    if (S.phase === 'final') { if (!S.players.every(function (P) { return P.cpu; })) { dock('<div class="ask" style="margin:0"><h2>The city has landed</h2><span class="sub">No more deals.</span><button class="btn go" data-k="go">Count the coins <span class="key">space</span></button></div>'); await choice($('dock')); } return { t: 'final' }; }
    if (isCpu(S)) { if (S.phase !== 'roll') await W.wait(S.phase === 'casino' ? .4 : .7); else await W.wait(.35); if (ep !== epoch) return; return (S.phase === 'act' && Bots.chooseChar(S, p, 'smart')) || Bots.choose(S, tells, 'smart'); }
    if (S.phase === 'tie') return tiePrompt();
    if (S.phase === 'roll') { W.clearDice(); W.shot('board', .6); return rollPrompt(p, nm(p) + ', roll the dice', '', { t: 'roll' }); }
    if (S.phase === 'duel') { // each of the two rolls their own dice
      if (S.duel.a) { W.shot('dice', .6); var a = S.duel.a[0] + S.duel.a[1]; return rollPrompt(S.duel.who, nm(S.duel.who) + ', your roll', nm(p) + ' has ' + a + '. ' + (a < 12 ? 'You need ' + (a + 1) + (a < 11 ? ' or more.' : '.') : 'Nothing beats that.'), { t: 'duel' }); }
      W.clearDice(); W.shot('dice', .6); return rollPrompt(p, nm(p) + ', roll against ' + nm(S.duel.who), '', { t: 'duel' });
    }
    if (S.phase === 'split') return splitPrompt(p);
    if (S.phase === 'casino') {
      rollAsk = turnKey(); dock('<div class="ask" style="margin:0;gap:3rem"><div class="pot">' + coins(S.pot.n) + '</div><div><h2>' + (S.pot.rolls ? 'In the pot' : 'The pot is empty') + '</h2><p class="sub">3 to 6 adds to it. A 1 or 2 loses it all.' + (onPhone(p) ? '<br>Play here or on your phone.' : '') + '</p></div><button class="btn' + (S.pot.rolls ? '' : ' go') + '" data-k="casinoRoll" data-n="1">' + (S.pot.rolls ? 'Roll again' : 'Roll') + '</button>' + (S.pot.rolls ? '<button class="btn go" data-k="casinoStop" data-n="2">Take ' + S.pot.n + ' coins</button>' : '') + '</div>');
      return { t: await choice($('dock')) };
    }
    return actPrompt(p);
  }
  // Dice can be rolled on the player's phone or here. Whichever comes first counts.
  function turnKey() { return [S.round, S.turn, S.phase, S.done.length, S.extra, S.clockUsed, S.pot ? S.pot.rolls : '', S.duel && S.duel.a ? 2 : 1].join('.'); }
  function charButton(p) { return !onPhone(p) && mayTrick(p) && /^(roll|split|act)$/.test(S.phase) ? '<button class="btn small end" id="bChar" data-p="' + p + '">Use my character</button>' : ''; } // the same for every character, so it gives nothing away
  async function rollPrompt(p, title, sub, mv) {
    rollAsk = turnKey(); var ph = onPhone(p); if (ph) sub = (sub ? sub + ' ' : '') + 'Tap Roll on your phone, or roll here.';
    dock('<div class="ask" style="margin:0"' + (ph ? ' data-phone' : '') + '>' + chip(p) + '<div><h2>' + title + '</h2>' + (sub ? '<p class="sub">' + sub + '</p>' : '') + '</div>' + charButton(p) + '<button class="btn go" data-k="go">Roll <span class="key">space</span></button></div>'); await choice($('dock')); return mv;
  }
  function dock(html) { var el = $('dock'); el.innerHTML = '<div class="panel in-up">' + html + '</div>'; el.className = 'on'; var b = $('bChar'); if (b) b.onclick = function () { b.blur(); if (!busy) charModal(false, +b.dataset.p); }; frameBoard(el.firstChild.offsetHeight); return el; }
  function frameBoard(h) { W.setMargins(.222, 0, .105, Math.max(.265, Math.min(.5, (h || 0) / innerHeight + .115)), true); } // keep the front districts clear of the prompt
  function owners(d) { var by = {}; S.districts[d].houses.forEach(function (o) { by[o] = (by[o] || 0) + 1; }); return Object.keys(by).map(function (o) { return '<span class="house" style="--c:' + S.players[o].color + '" title="' + nm(o) + '"></span>' + (by[o] > 1 ? '×' + by[o] : ''); }).join(' '); }

  async function splitPrompt(p) {
    W.shot('board', .8); var P = S.players[p], mv = E.legalMoves(S).map(function (m) { m.to = E.step(S, P.pos, m.steps, E.dir(S)).pop(); m.pay = S.dice[1 - m.die]; return m; }), spots = {}, nums = {}, many = mv.length > 2, dz = E.danger(S);
    mv.forEach(function (m, i) { spots[m.to] = P.color; nums[m.to] = nums[m.to] ? nums[m.to] + '/' + (i + 1) : i + 1; }); W.setSpots(spots); drawLabels({ districts: mv.map(function (m) { return m.to; }), numbers: nums });
    var body = many ? '<div class="opts many-o">' + mv.map(function (m, i) { return '<button class="opt mini" data-k="' + i + '"' + (i < 9 ? ' data-n="' + (i + 1) + '"' : '') + '>' + pic(m.to) + D[m.to].name + '<small>Fly ' + m.steps + ', earn ' + m.pay + '</small></button>'; }).join('') + '</div>'
      : '<div class="opts">' + mv.map(function (m, i) { var own = owners(m.to); return '<button class="opt dest" data-k="' + i + '" data-n="' + (i + 1) + '">' + pic(m.to) + '<span class="tx"><span class="do"><span><i class="diePic" style="font-style:normal">' + S.dice[m.die] + '</i>Fly ' + m.steps + '</span><span class="e">Earn ' + m.pay + '</span></span><h3>' + D[m.to].name + '</h3><p>' + D[m.to].text + '</p><span class="who">' + own + (dz.indexOf(m.to) >= 0 ? ' <span class="warn">In danger</span>' : '') + '</span></span></button>'; }).join('') + '</div>';
    dock('<div class="ask">' + chip(p, 's') + '<h2>' + (S.dbl ? 'Doubles: fly, earn, then act twice' : many ? 'One die to fly, the other to earn' : 'Which die do you fly with?') + '</h2><span class="sub">' + (S.dbl ? '' : 'The other one pays you.') + '</span>' + charButton(p) + '</div>' + body);
    var k = await new Promise(function (res) { labelPick = function (d) { var hits = mv.filter(function (m) { return m.to === d; }); if (hits.length === 1) { Sound.play('click'); res(mv.indexOf(hits[0])); } }; choice($('dock')).then(res); });
    labelPick = null; keyHandler = null; W.setSpots({}); var m = mv[+k]; return { t: 'split', die: m.die, steps: m.steps };
  }

  async function actPrompt(p) {
    for (;;) {
      W.setSpots({}); labelPick = null; drawLabels(); W.shot('board', .8); W.clearDice();
      var P = S.players[p], d = P.pos, X = D[d], nb = E.whyNot(S, 'build'), np = E.whyNot(S, 'power'), nu = E.whyNot(S, 'unmask'), cost = E.houseCost(S), left = (S.dbl ? 2 : 1) - S.done.length;
      dock('<div class="ask">' + chip(p, 's') + '<h2>' + nm(p) + ' is at the ' + X.name + '</h2><span class="sub">' + (left > 1 ? 'Doubles: do two different things.' : S.dbl ? 'One more action.' : 'Do one thing.') + '</span>' + charButton(p) + '</div><div class="opts">' +
        '<button class="opt act" data-k="build" data-n="1"' + (nb ? ' disabled' : '') + '><h3>Build a house<span class="price">' + coins(cost) + '</span></h3><p>' + (nb ? nb + '.' : 'Pays you ' + S.rules.tip + ' each time anyone lands here. Worth ' + S.rules.houseEnd + ' at the end.') + '</p></button>' +
        '<button class="opt act power" data-k="power" data-n="2"' + (np ? ' disabled' : '') + '><h3>' + X.power + '</h3><p>' + (np ? np + '.' : X.id === 'observatory' && E.powerTargets(S, d, p).type === 'none' ? 'Nobody left to spy on. Take 3 coins.' : X.text) + '</p></button>' +
        '<button class="opt act" data-k="unmask" data-n="3"' + (nu ? ' disabled' : '') + '><h3>Unmask</h3><p>' + (nu ? nu + '.' : 'Name a player’s Home. Right: take ' + S.rules.unmaskWin + '. Wrong: pay ' + S.rules.unmaskLose + '.') + '</p></button>' +
        '<button class="opt act" data-k="busk" data-n="4" style="width:19rem"><h3>Busk</h3><p>Take ' + S.rules.busk + ' coins.</p></button></div>');
      var k = await choice($('dock'));
      if (k === 'busk' || k === 'build') return { t: k };
      if (k === 'power') { var T = E.powerTargets(S, d, p); if (T.type === 'none') return { t: 'power' }; var x = await pickTarget(T, X, p); if (x !== null) return { t: 'power', target: x }; }
      if (k === 'unmask') {
        var who = await pickPlayer(E.unmaskTargets(S, p), 'Whose Home do you know?', p, E.unmaskTargets(S, p).length < S.players.length - 1 ? 'Homes that everybody knows are not listed.' : ''); if (who === null) continue;
        var g = await pickDistrict(E.suspects(S, who), 'Where does ' + nm(who) + ' live?', p); if (g !== null) return { t: 'unmask', who: who, guess: g };
      }
    }
  }
  var QUESTION = { den: 'Steal ' + E.RULES.steal + ' coins from whom?', arena: 'Who do you challenge?', observatory: 'Who do you spy on?', harbor: 'Fly to which district?', lighthouse: 'Shield which district?', foundry: 'Drop the anvil on which district?', weather: 'Send the storm to which district?', exchange: 'Take over which house?', press: 'Whose secret Rival do we print?', scrapyard: 'Knock down which house?', cannon: 'Who goes in the cannon?' };
  async function pickShot(T, p) { var who = await pickPlayer(T.list, QUESTION.cannon, p); if (who === null) return null; var to = await pickDistrict(T.to.filter(function (d) { return d !== S.players[who].pos; }), 'Shoot ' + nm(who) + ' to which district?', p); return to === null ? null : { who: who, to: to }; }
  function pickTarget(T, X, p) { return T.type === 'shot' ? pickShot(T, p) : T.type === 'player' ? pickPlayer(T.list, QUESTION[X.id], p, X.id === 'observatory' && T.list.length < S.players.length - 1 ? 'Homes already down to 3 or fewer are not listed.' : '') : T.type === 'district' ? pickDistrict(T.list, QUESTION[X.id], p) : pickHouse(T.list, QUESTION[X.id], p); }
  var CANCEL = '<button class="btn small end" data-k="x">Back</button>';
  async function pickPlayer(list, q, p, sub) { dock('<div class="ask">' + chip(p, 's') + '<h2>' + q + '</h2>' + (sub ? '<span class="sub">' + sub + '</span>' : '') + CANCEL + '</div><div class="opts many-o">' + list.map(function (o, i) { return '<button class="opt person" data-k="' + o + '" data-n="' + (i + 1) % 10 + '">' + chip(o) + nm(o) + '<small>' + plural(S.players[o].coins, 'coin') + '</small></button>'; }).join('') + '</div>'); var k = await choice($('dock')); return k === 'x' ? null : +k; }
  async function pickDistrict(list, q, p) {
    var spots = {}; list.forEach(function (d) { spots[d] = S.players[p].color; }); W.setSpots(spots); drawLabels({ districts: list }); var dz = E.danger(S);
    dock('<div class="ask">' + chip(p, 's') + '<h2>' + q + '</h2>' + '<span class="sub">Click it here or on the board.</span>' + CANCEL + '</div><div class="opts grid">' + list.map(function (d) { return '<button class="opt tiny" data-k="' + d + '">' + pic(d) + '<span>' + D[d].name + '<small class="' + (dz.indexOf(d) >= 0 ? 'warn' : '') + '">' + (dz.indexOf(d) >= 0 ? 'In danger' : 'Weight ' + E.weight(S, d)) + '</small></span></button>'; }).join('') + '</div>');
    var k = await new Promise(function (res) { labelPick = function (d) { if (list.indexOf(d) >= 0) { Sound.play('click'); res(d); } }; choice($('dock')).then(res); }); labelPick = null; keyHandler = null; W.setSpots({}); return k === 'x' ? null : +k;
  }
  async function pickHouse(list, q, p) { dock('<div class="ask">' + chip(p, 's') + '<h2>' + q + '</h2><span class="sub">' + (q === QUESTION.exchange ? 'You pay the owner ' + S.rules.takeover + '.' : '') + '</span>' + CANCEL + '</div><div class="opts many-o">' + list.map(function (h, i) { return '<button class="opt mini" data-k="' + i + '">' + pic(h.d) + D[h.d].name + '<small><span class="house" style="--c:' + S.players[h.p].color + '"></span>' + nm(h.p) + '</small></button>'; }).join('') + '</div>'); var k = await choice($('dock')); return k === 'x' ? null : { d: list[+k].d, p: list[+k].p }; }
  async function tiePrompt() { var p = E.underdog(S); dock('<div class="ask">' + chip(p, 's') + '<h2>' + nm(p) + ', which one falls?</h2></div><div class="opts">' + S.tied.map(function (d, i) { return '<button class="opt mini" style="width:26rem" data-k="' + d + '" data-n="' + (i + 1) + '">' + pic(d) + D[d].name + '<small>' + (owners(d) || 'No houses') + '</small></button>'; }).join('') + '</div>'); return { t: 'tie', choice: +(await choice($('dock'))) }; }

  // ---------- the vote ----------
  function posters(N, mode) {
    return '<div class="scene"><h2>' + (mode === 'tally' ? 'The votes are in' : S.forecast === 'opposite' ? 'Opposite Day: the fewest votes falls' : 'Which one do we drop?') + '</h2><div class="row">' + N.map(function (d, i) {
      var here = E.range(S.players.length).filter(function (p) { return S.players[p].pos === d; }), own = owners(d);
      return '<div class="poster" data-po="' + d + '">' + pic(d) + '<span class="num">' + (i + 1) + '</span>' + (mode === 'tally' ? '<span class="tally">0</span>' : '') + '<div class="tx"><h3>' + D[d].name + '</h3>' + (mode === 'tally' ? '<div class="chips"></div>' : '<p>If it falls, nobody can use <b>' + D[d].power + '</b> again.</p><div class="foot">' + (own ? 'Houses ' + own : 'No houses') + '</div>' + (here.length ? '<div class="foot" style="margin:0">Standing there ' + here.map(function (p) { return pill(p); }).join('') + '</div>' : '')) + '</div></div>';
    }).join('') + '</div>' + (mode === 'tally' ? '<p class="lead say"></p><div class="last"></div></div>' : '');
  }
  function tallyStage() { // the count as it stands, drawn without animation
    var t = E.tallyNow(S), el = show('stage', posters(S.nominees, 'tally'));
    S.nominees.forEach(function (d) {
      var c = el.querySelector('[data-po="' + d + '"]'); c.querySelector('.tally').textContent = t[d];
      c.querySelector('.chips').innerHTML = E.range(S.players.length).filter(function (p) { return S.votes[p] === d; }).map(function (p) { return pill(p, S.cut[p] ? 'cut' : '', S.powers[p] > 1 ? ' ×' + S.powers[p] : ''); }).join('') + (S.bonus[d] ? '<span class="who-pill" style="--c:var(--ink);--ct:#fff">+' + S.bonus[d] + '</span>' : '');
    });
    var none = E.range(S.players.length).filter(function (p) { return S.votes[p] === null; }); if (none.length) say2('No vote: ' + none.map(nm).join(', ')); return el;
  }
  function say2(t) { var el = document.querySelector('#stage .say'); if (el) el.innerHTML = t; } // the line under the posters
  function until(test, each) { var ep = epoch; return new Promise(function (res) { var iv = setInterval(function () { if (each && ep === epoch) each(); if (test()) { clearInterval(iv); res(); } }, 120); }); }
  function clock(t) { var s = Math.max(0, Math.ceil(t / 1000)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }

  async function voteFlow(ep) {
    var N = S.nominees, n = S.players.length, folk = people(), ph = folk.filter(onPhone), hands = folk.filter(function (p) { return !onPhone(p); });
    Sound.mode('tense'); hide('dock');
    function cpus(votes) { return votes.map(function (v, p) { return S.players[p].cpu ? Bots.chooseVote(S, p, 'smart') : v; }); }
    if (!folk.length) { await W.wait(.8); if (ep !== epoch) return; return { t: 'vote', votes: cpus(E.range(n).map(function () { return null; })) }; }
    var strong = E.range(n).filter(function (p) { return E.votePower(S, p) > 1; }).map(function (p) { return nm(p) + ' ×' + E.votePower(S, p); });
    var loud = strong.length ? '<br>Louder votes: ' + strong.join(', ') : '';
    if (!ph.length) { // nobody has joined with a phone: count down and hold up fingers
      if (!voteEnds) { voteEnds = Date.now() + 60000; Sound.play('thunder'); }
      var el = show('stage', posters(N, 'talk') + '<p class="lead">Argue, bribe, lie. Then everybody holds up 1, 2 or 3 fingers at the same moment. No fingers, no vote.' + loud + '</p><div class="acts"><span class="timer"></span><button class="btn ghost" data-k="deal">Give coins</button><button class="btn go" data-k="go">Count us down <span class="key">space</span></button></div></div>');
      var tick = setInterval(function () { var t = el.querySelector('.timer'); if (!t || ep !== epoch) return clearInterval(tick); var s = Math.max(0, Math.ceil((voteEnds - Date.now()) / 1000)); t.textContent = s ? clock(s * 1000) : 'Time!'; if (s && s <= 5 && t.dataset.s !== '' + s) Sound.play('tick'); t.dataset.s = s; }, 200);
      var k = await choice(el); clearInterval(tick); if (ep !== epoch) return;
      if (k === 'deal') { hide('stage'); dealModal(true); return new Promise(function () {}); }
      var v0 = await fingers(ep, hands, 'Fingers up!'); if (ep !== epoch) return; voteEnds = 0; return { t: 'vote', votes: cpus(v0) };
    }
    // phones: whatever is picked when the time is up counts, and nothing can be changed after that
    if (!ballot || ballot.round !== S.round) { ballot = { id: S.round + '.' + Math.random().toString(36).slice(2, 8), round: S.round, ends: Date.now() + (window.TEST_VOTE || 90000), votes: {}, ready: {}, more: 0, closed: false }; Sound.play('thunder'); }
    var B = ballot, sc = show('stage', posters(N, 'talk') + '<p class="lead">Argue, bribe, lie. Vote on your phone. When the time is up, your vote is locked. Nothing picked, no vote.' + loud + '</p><div class="pills votes"></div><div class="acts"><span class="timer"></span><button class="btn ghost" data-k="deal">Give coins</button>' + (B.more < 3 ? '<button class="btn ghost" data-k="more">+30 seconds</button>' : '') + '<button class="btn go" data-k="last">Last 10 seconds <span class="key">space</span></button></div></div>'), sec = -1, asked = null;
    (async function () { while (ep === epoch && !B.closed) { asked = await choice(sc); if (ep !== epoch || B.closed) return; if (asked === 'more') { B.ends = Math.max(Date.now(), B.ends) + (window.TEST_VOTE ? 500 : 30000); if (++B.more >= 3) sc.querySelector('[data-k=more]').remove(); } if (asked === 'last') B.ends = Math.min(B.ends, Date.now() + (window.TEST_VOTE ? 900 : 10000)); if (asked === 'deal') return; } })();
    await until(function () { return ep !== epoch || asked === 'deal' || Date.now() >= B.ends || ph.every(function (p) { return B.ready[p]; }); }, function () {
      var t = sc.querySelector('.timer'), s = Math.max(0, Math.ceil((B.ends - Date.now()) / 1000)); if (!t || ep !== epoch) return; if (s !== sec) { sec = s; t.textContent = clock(s * 1000); t.classList.toggle('low', s <= 10); if (s && s <= 10) Sound.play('tick'); }
      var html = folk.map(function (p) { var st = !onPhone(p) ? 'no phone' : B.ready[p] ? 'done' : B.votes[p] !== undefined && B.votes[p] !== null ? 'picked' : Phones.awake(S.players[p].name) ? 'nothing yet' : 'phone asleep'; return '<span class="vs ' + (st === 'done' || st === 'picked' ? 'ok' : '') + '">' + pill(p) + st + '</span>'; }).join(''), box = sc.querySelector('.votes'); if (box.dataset.h !== html) { box.dataset.h = html; box.innerHTML = html; }
    });
    if (ep !== epoch) return; if (asked === 'deal') { hide('stage'); dealModal(true); return new Promise(function () {}); }
    keyHandler = null; sc.onclick = null; sc.querySelector('h2').textContent = 'Votes are locked'; sc.querySelector('.acts').innerHTML = ''; Sound.play('go'); B.ends = Math.min(B.ends, Date.now()); await W.wait(.9); B.closed = true; if (ep !== epoch) return; // a moment for taps that were already on their way
    var votes = E.range(n).map(function (p) { return B.votes[p] === undefined ? null : B.votes[p]; });
    if (hands.length) { var hv = await fingers(ep, hands, either(hands.map(nm)).replace(' or ', ' and ') + ': fingers up!'); if (ep !== epoch) return; hands.forEach(function (p) { votes[p] = hv[p]; }); }
    ballot = null; return { t: 'vote', votes: cpus(votes) };
  }
  async function fingers(ep, who, call) { // countdown, then type in what they held up
    for (var c = 3; c > 0; c--) { show('stage', '<div class="count in-up">' + c + '</div>'); Sound.play('tick'); await W.wait(.8); if (ep !== epoch) return; }
    show('stage', '<div class="count go in-up">' + call + '</div>'); Sound.play('go'); await W.wait(1.8); if (ep !== epoch) return;
    var N = S.nominees, el = $('stage'), votes = S.players.map(function () { return null; }), seen = {}, cur = 0;
    return new Promise(function (res) {
      function draw() {
        while (cur < who.length && seen[who[cur]]) cur++; var none = who.filter(function (p) { return votes[p] === null; }).length;
        el.innerHTML = '<div class="scene"><h2>Enter the votes</h2><p class="lead">' + N.map(function (d, i) { return (i + 1) + ' ' + D[d].name; }).join(' &nbsp; ') + '</p><div class="ballots">' + who.map(function (p, i) { return '<div class="ballot' + (i === cur ? ' cur' : '') + '">' + chip(p, 's') + '<span class="nm">' + nm(p) + '</span>' + N.map(function (d, j) { return '<button class="v' + (votes[p] === d ? ' y' : '') + '" data-p="' + p + '" data-v="' + j + '" aria-label="' + nm(p) + ' votes ' + D[d].name + '">' + (j + 1) + '</button>'; }).join('') + '</div>'; }).join('') + '</div><p class="lead">Click, or type 1, 2, 3 down the list. 0 means no vote.</p><button class="btn go" style="margin-top:2.6rem" data-done>' + (none ? 'Done, ' + none + ' without a vote' : 'Done') + ' <span class="key">space</span></button></div>';
      }
      function put(p, j) { votes[p] = votes[p] === N[j] ? null : j < 0 ? null : N[j]; seen[p] = true; Sound.play('vote'); draw(); }
      function done() { el.onclick = null; keyHandler = null; res(votes); }
      el.onclick = function (e) { var b = e.target.closest('button'); if (!b) return; if (b.dataset.v) { put(+b.dataset.p, +b.dataset.v); } else if ('done' in b.dataset) done(); };
      keyHandler = function (e) { if (/^[0123]$/.test(e.key) && cur < who.length) { put(who[cur], +e.key - 1); return true; } if (e.key === 'Backspace') { if (cur > 0) { cur--; delete seen[who[cur]]; votes[who[cur]] = null; } draw(); return true; } if (e.key === ' ' || e.key === 'Enter') { done(); return true; } };
      draw();
    });
  }

  // ---------- last tricks: the votes are on the table, and a secret character may still change everything ----------
  function mayTrick(p) { var P = S.players[p]; return !!P.char && !P.charUsed && (!P.charKnown || E.CH[P.char].when !== 'auto'); }
  function handTricks() { return S && S.players[0].char ? people().filter(function (p) { return !onPhone(p) && mayTrick(p); }) : []; } // people who must use the TV for it
  async function revealFlow(ep) {
    if (!document.querySelector('#stage .chips')) tallyStage(); hide('dock'); await W.wait(.7); if (ep !== epoch) return;
    for (var p = 0; p < S.players.length; p++) { var m = S.players[p].cpu && S.players[p].char && Bots.chooseChar(S, p, 'smart'); if (m) return m; }
    var could = function (q) { var P = S.players[q]; return mayTrick(q) && (!P.charKnown || E.CH[P.char].when === 'reveal'); }, folk = people().filter(could), byHand = folk.filter(function (q) { return !onPhone(q); });
    if (!folk.length) { await W.wait(.6); if (ep !== epoch) return; return { t: 'drop' }; }
    var phones = folk.length > byHand.length, el = $('stage'), box = el.querySelector('.last'), asked = null, sec = -1; trickWin = { ends: Date.now() + (phones ? window.TEST_TRICK || 7000 : 0), hold: 0 }; var T = trickWin;
    box.innerHTML = '<b>Any last tricks?</b><span class="timer"></span>' + (byHand.length ? '<button class="btn ghost" data-k="char">Use a character</button><button class="btn go" data-k="drop">Drop it <span class="key">space</span></button>' : '');
    if (byHand.length) (async function () { while (ep === epoch && trickWin === T) { asked = await choice(el); if (asked === 'char') return; if (asked === 'drop') return; } })();
    await until(function () { return ep !== epoch || asked === 'char' || (Date.now() >= Math.max(T.ends, T.hold) && (!byHand.length || asked === 'drop')); }, function () { var t = box.querySelector('.timer'), s = Math.max(0, Math.ceil((T.ends - Date.now()) / 1000)), held = T.hold > Date.now(); if (!t) return; var x = held ? 'Somebody is up to something…' : phones && s ? '' + s : ''; if (t.textContent !== x) { t.textContent = x; if (!held && s && s <= 3) Sound.play('tick'); } });
    if (ep !== epoch) return; keyHandler = null; el.onclick = null; trickWin = null;
    if (asked === 'char') { charModal(true); return new Promise(function () {}); }
    return { t: 'drop' };
  }
  function ask(title, list) { // a pop-up with one button per answer; resolves with its index, or null
    return new Promise(function (res) {
      modal('<h2>' + title + '</h2><div class="pickrow">' + list.map(function (x, i) { return '<button class="person" data-k="' + i + '">' + x + '</button>'; }).join('') + '</div><button class="btn" data-k="x">Back</button>').onclick = function (e) { var b = e.target.closest('[data-k]'); if (!b) return; Sound.play('click'); if (b.dataset.k !== 'x') { onClose = null; res(+b.dataset.k); } closeModal(); };
      onClose = function () { res(null); }; // Back, or the Escape key
    });
  }
  async function charModal(fromVote, me) { // for people without a phone. me: the player whose turn it is
    var ep = epoch, back = function () { if (fromVote && ep === epoch) loop(); }, who = me === undefined ? handTricks() : [me], w = me === undefined ? await ask('Whose character?', who.map(function (p) { return chip(p, 's') + nm(p); })) : 0; if (w === null || ep !== epoch) return back();
    var p = who[w], T = E.charTargets(S, p); if (!T || busy) { await ask('Not right now. Some characters work after the vote or by themselves, and the Smuggler needs a house to move.', []); return back(); }
    var c = E.CH[S.players[p].char], x, i, place = function (d) { return pic(d) + D[d].name; };
    if (T.type === 'player') { i = await ask('The ' + c.name + ': whose vote?', T.list.map(function (q) { return chip(q, 's') + nm(q); })); if (i === null) return back(); x = T.list[i]; }
    if (T.type === 'district') { i = await ask('The ' + c.name + ': which district?', T.list.map(place)); if (i === null) return back(); x = T.list[i]; }
    if (T.type === 'revote') { i = await ask('The ' + c.name + ': move whose vote?', T.list.map(function (q) { return chip(q, 's') + nm(q); })); if (i === null) return back(); var q = T.list[i], to = T.to.filter(function (d) { return d !== S.votes[q]; }); i = await ask('To which district?', to.map(place)); if (i === null) return back(); x = { who: q, to: to[i] }; }
    if (T.type === 'move') { i = await ask('The ' + c.name + ': move which house?', T.list.map(function (h) { return '<span class="house" style="--c:' + S.players[h.p].color + '"></span>' + nm(h.p) + ', ' + D[h.d].name; })); if (i === null) return back(); var h = T.list[i], rooms = T.to.filter(function (d) { return d !== h.d; }); i = await ask('To which district?', rooms.map(place)); if (i === null) return back(); x = { d: h.d, p: h.p, to: rooms[i] }; }
    if (T.type === 'none') { i = await ask('Reveal the ' + c.name + ' and use it now?', ['Yes, use it']); if (i === null) return back(); }
    var mv = { t: 'char', p: p, target: x }; if (ep !== epoch || !(await remote(mv, function () { return legalChar(mv); }))) back();
  }
  function legalChar(mv) { try { E.apply(S, mv); return true; } catch (e) { return false; } }

  // ---------- side bets ----------
  async function betFlow(ep) {
    var key = [S.round, S.turn, S.phase, S.done.length, S.extra, S.clockUsed].join(), duel = S.phase === 'duel', p = E.current(S); if (betWin && betWin.key === key && betWin.closed) return;
    var A = duel ? [S.players[p].name + ' wins', S.players[S.duel.who].name + ' wins'] : [S.players[p].name + ' takes the money', S.players[p].name + ' goes bust'];
    if (!betWin || betWin.key !== key) { betWin = { key: key, id: Math.random().toString(36).slice(2, 8), ends: Date.now() + (window.TEST_BET || 15000), touch: Date.now(), pass: {}, closed: false, a: A[0], b: A[1], q: duel ? 'Side bets: who wins the duel?' : 'Side bets: how does this end?' }; S.players.forEach(function (P, q) { var m = P.cpu && Bots.chooseBet(S, q); if (m) quiet(m); }); }
    var B = betWin, can = people().filter(function (q) { return E.canBet(S, q); }), hands = can.filter(function (q) { return !onPhone(q); }), ph = can.filter(onPhone), go = false, sec = -1, amt = {}, grace = window.TEST_BET ? 300 : 2500;
    if (!can.length) { B.closed = true; await W.wait(.5); return; }
    hide('dock'); Sound.play('banner'); var el = show('stage', '<div class="scene"><h2>' + B.q + '</h2><p class="lead">' + (ph.length ? 'Bet on your phone. ' : '') + (duel ? '1 to ' + S.rules.betMax : S.rules.bet) + ' coins. Guess right and win the same again.' + (duel ? ' ' + nm(p) + ' wins ties.' : '') + '</p><div class="betrows"></div><div class="acts"><span class="timer"></span>' + (hands.length ? '<button class="btn go" data-k="go">' + (ph.length ? 'Done here' : 'No more bets') + ' <span class="key">space</span></button>' : '') + '</div></div>');
    function much(q) { var L = E.betRange(S, q); return Math.max(L[0], Math.min(L[1], E.stake(S, q) || amt[q] || S.rules.bet)); }
    function draw() {
      var html = E.range(S.players.length).filter(function (q) { return can.indexOf(q) >= 0 || S.bets[q] !== undefined; }).map(function (q) { var b = S.bets[q]; return '<div class="ballot">' + chip(q, 's') + '<span class="nm">' + nm(q) + '</span>' + (hands.indexOf(q) >= 0 ? (duel ? '<button class="bq" data-q="' + q + '" data-s="-1" aria-label="Fewer">−</button><span class="bamt">' + coins(much(q)) + '</span><button class="bq" data-q="' + q + '" data-s="1" aria-label="More">+</button>' : '') + [0, 1].map(function (i) { return '<button class="bv' + (b === i ? ' y' : '') + '" data-q="' + q + '" data-i="' + i + '">' + (duel ? nm(i ? S.duel.who : p) : esc(i ? B.b : B.a)) + '</button>'; }).join('') : '<span class="bs' + (b !== undefined ? ' in' : '') + '">' + (b !== undefined ? '<span class="bamt">' + coins(E.stake(S, q)) + '</span>' + esc(b ? B.b : B.a) : B.pass[q] ? 'No bet' : Phones.awake(S.players[q].name) ? '…' : 'Phone asleep. Unlock it!') + '</span>') + '</div>'; }).join(''), box = el.querySelector('.betrows'); if (box && box.dataset.h !== html) { box.dataset.h = html; box.innerHTML = html; }
    }
    el.onclick = function (e) { var b = e.target.closest('button'); if (!b) return; if (b.dataset.q) { var q = +b.dataset.q, i = +b.dataset.i, on = S.bets[q]; if (!E.canBet(S, q)) return; if (b.dataset.s) { var L = E.betRange(S, q); amt[q] = Math.max(L[0], Math.min(L[1], much(q) + +b.dataset.s)); if (on !== undefined) quiet({ t: 'bet', p: q, side: on, n: amt[q] }); Sound.play('click'); } else { amt[q] = much(q); quiet({ t: 'bet', p: q, side: on === i ? null : i, n: amt[q] }); Sound.play('coin'); } draw(); } else if (b.dataset.k) go = true; };
    keyHandler = hands.length ? function (e) { if (e.key === ' ' || e.key === 'Enter') { go = true; return true; } } : null;
    await until(function () { // whoever uses the TV can finish early, but never cuts off a phone that has not answered yet
      return ep !== epoch || (go && !ph.length) || (ph.length && Date.now() >= B.ends) || ((go || !hands.length) && Date.now() - B.touch > grace && ph.every(function (q) { return S.bets[q] !== undefined || B.pass[q]; }));
    }, function () { draw(); var done = go && el.querySelector('.acts [data-k]'); if (done && !done.disabled) { done.disabled = true; done.textContent = 'Waiting for the phones'; } var t = el.querySelector('.timer'), s = Math.max(0, Math.ceil((B.ends - Date.now()) / 1000)); if (t && ph.length && s !== sec) { sec = s; t.textContent = s; if (s && s <= 3) Sound.play('tick'); } });
    if (ep !== epoch) return; B.closed = true; el.onclick = null; keyHandler = null; draw(); await W.wait(.5); if (ep === epoch) hide('stage');
  }

  // ---------- what the phones may see and do ----------
  function quiet(mv) { var r = E.apply(S, mv); S = r.state; save(); r.events.forEach(function (e) { if (e.e === 'coins') bump(e.p, e.n); if (e.e === 'pay') { bump(e.from, -e.n); bump(e.to, e.n); } }); } // a change that needs no scene of its own
  async function remote(mv, ok) { // a move that arrives while the table is doing something else: wait for a quiet moment, play it, then ask again
    var g = game; while (busy) await W.wait(.05); if (g !== game || !live || !ok()) return false;
    epoch++; labelPick = null; keyHandler = null; trickWin = null; if (S.phase !== 'reveal') hide('stage'); await play(mv); loop(); return true;
  }
  function toast(t) { var el = document.createElement('div'); el.className = 'toast in-up'; el.innerHTML = t; $('toasts').appendChild(el); setTimeout(function () { el.classList.add('out'); setTimeout(function () { el.remove(); }, 400); }, 3400); }
  function find(name) { return S ? S.players.map(function (P) { return P.name; }).indexOf(name) : -1; }
  function phoneView(seat) {
    var list = playing && S ? S.players : roster, name = seat.name, i = list.map(function (P) { return P.name; }).indexOf(name);
    if (i < 0 || list[i].cpu) return { name: null, note: seat.note || '', open: !!drawLobby && roster.length < E.SMALL.max, seats: list.filter(function (P) { return !P.cpu; }).map(function (P) { return { n: P.name, c: P.color, taken: Phones.has(P.name) }; }), offers: [], city: [] };
    if (!playing) return { app: 6, name: name, color: list[i].color, stage: 'lobby', offers: [], city: [] };
    var P = S.players[i], c = P.char && E.CH[P.char], dz = S.round && !/^(round|final|over)$/.test(S.phase) ? E.danger(S) : [], can = c && !busy ? E.charTargets(S, i) : null, on = /roll|split|act|casino|duel/.test(S.phase) ? E.roller(S) : -1;
    if (can && can.type === 'revote') can.votes = S.votes; if (c && c.when === 'reveal' && !trickWin) can = null;
    var mine = function (d) { return S.districts[d].houses.filter(function (o) { return o === i; }).length; };
    return {
      app: 6, name: name, color: P.color, stage: S.phase === 'over' ? 'over' : S.round ? 'play' : 'cards', end: overText || 'The city has landed', me: i, round: S.round, rounds: S.rounds, coins: P.coins, power: E.votePower(S, i), opposite: S.forecast === 'opposite',
      yourTurn: on === i, line: on >= 0 ? S.order : null, at: S.turn, turn: on >= 0 ? S.players[on].name : '', sky: S.round && S.forecast !== 'clear' ? { name: E.FC[S.forecast].name, text: E.FC[S.forecast].text } : null,
      players: S.players.map(function (Q, q) { return { n: Q.name, c: Q.color, cpu: Q.cpu, homeless: Q.homeless, homes: E.suspects(S, q).map(function (d) { return D[d].name; }), not: known(q) || Q.homeless ? [] : ruledOut(q).map(function (d) { return D[d].name; }), houses: E.houseCount(S, q), rival: Q.rivalKnown ? D[Q.rival].name : '', char: Q.charKnown ? the(Q.char) : '' }; }),
      card: { home: { id: D[P.home].id, name: D[P.home].name, up: S.districts[P.home].alive }, rival: { id: D[P.rival].id, name: D[P.rival].name, up: S.districts[P.rival].alive }, homeEnd: S.rules.homeEnd, rivalEnd: S.rules.rivalEnd },
      char: c ? { id: c.id, name: c.name, text: c.text, auto: c.when === 'auto', used: P.charUsed, known: P.charKnown, can: can, why: c.id === 'smuggler' && !P.charUsed && !can && !busy && on === i && /^(roll|split|act)$/.test(S.phase) ? 'Your character needs a house to move, and there are none in the city right now.' : '' } : null, trick: !!(trickWin && can && c.when === 'reveal'), trickHeld: !!(trickWin && trickWin.by === i),
      city: D.map(function (X, d) { return { id: X.id, name: X.name, power: X.power, text: X.text, up: S.districts[d].alive, w: E.weight(S, d), dz: dz.indexOf(d) >= 0, storm: S.storm === d, mine: mine(d) }; }),
      ballot: S.phase === 'vote' && ballot ? { id: ballot.id, closed: ballot.closed, vote: ballot.votes[i] === undefined ? null : ballot.votes[i], ready: !!ballot.ready[i], list: S.nominees.map(function (d) { return { d: d, id: D[d].id, name: D[d].name, power: D[d].power, mine: mine(d) }; }) } : null,
      bet: betWin && !betWin.closed && E.canBet(S, i) || (betWin && !betWin.closed && E.betsOpen(S) && i !== E.current(S) && !(S.duel && S.duel.who === i)) ? { id: betWin.id, q: betWin.q.replace('Side bets: ', '').replace(/^./, function (x) { return x.toUpperCase(); }), a: betWin.a, b: betWin.b, stake: S.rules.bet, ties: S.duel ? S.players[S.duel.p].name : '', min: E.betRange(S, i)[0], max: E.betRange(S, i)[1], n: E.stake(S, i) || S.rules.bet, mine: S.bets[i] === undefined ? null : S.bets[i], pass: !!betWin.pass[i], broke: !E.canBet(S, i) } : null,
      side: betWin && betWin.closed && /^(casino|duel)$/.test(S.phase) && i !== E.current(S) && !(S.duel && S.duel.who === i) ? { n: E.stake(S, i), on: S.bets[i] === undefined ? '' : S.bets[i] ? betWin.b : betWin.a } : null,
      roll: live && rollAsk && rollAsk === turnKey() && on === i ? { id: rollAsk, kind: S.phase, pot: S.pot ? S.pot.n : 0, rolls: S.pot ? S.pot.rolls : 0, foe: S.duel ? S.players[S.duel.p === i ? S.duel.who : S.duel.p].name : '', beat: S.duel && S.duel.a ? S.duel.a[0] + S.duel.a[1] : 0 } : null,
      dice: S.phase === 'split' && on === i ? S.dice : null, threw: threw[i] || null, waits: !!(S.duel && S.duel.a),
      dealsOpen: live && E.dealsOpen(S), canSecret: live && S.round > 0 && /^(roll|split|act|casino|duel|vote)$/.test(S.phase), said: said[name] || '',
      offers: offers.filter(function (o) { return o.to === i; }), deals: S.deals.filter(function (x) { return x.from === i || x.to === i; }).concat(offers.filter(function (o) { return o.from === i; }).map(function (o) { return { from: o.from, to: o.to, n: o.n, d: o.d, keep: o.keep, wait: true }; })),
      history: S.history, cast: S.players[0].char ? E.CHARS.map(function (x) { return { name: x.name, text: x.text }; }) : []
    };
  }
  Phones.host = {
    view: phoneView, frozen: function () { return busy; },
    left: function (name) { var p = playing ? find(name) : -1; if (p < 0) return null; if (S.phase === 'vote' && ballot) return Math.max(0, ballot.ends - Date.now()); if (trickWin) return Math.max(0, Math.max(trickWin.ends, trickWin.hold) - Date.now()); if (betWin && !betWin.closed) return Math.max(0, betWin.ends - Date.now()); return null; },
    join: function (seat, m) {
      var name = String(m.name || '').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, '').trim().slice(0, 12), list = playing && S ? S.players : roster, hit = list.filter(function (P) { return !P.cpu && P.name.toLowerCase() === name.toLowerCase(); })[0]; seat.note = null; if (!name) return;
      if (hit) { var other = Phones.seat(hit.name); if (other && other !== seat) { if (m.fresh) { seat.note = hit.name + ' has already joined. Tap the name if that is you.'; return; } if (playing) toast(esc(hit.name) + '’s card moved to another phone'); } Phones.bind(seat, hit.name); if (playing) toast(esc(hit.name) + ' is on the phone'); }
      else if (drawLobby && roster.length < E.SMALL.max) { var got = $('screen').add(name); if (got) Phones.bind(seat, got); } else { seat.note = 'The game has started. Pick a name from the list.'; return; }
      if (drawLobby) drawLobby();
    },
    act: function (name, m) {
      var p = playing ? find(name) : -1; if (p < 0) return; var to = +m.to, n = Math.floor(+m.n), other = S.players[to];
      if (m.k === 'vote' && ballot && !ballot.closed && m.b === ballot.id && S.phase === 'vote' && (m.d === null || S.nominees.indexOf(m.d) >= 0)) { ballot.votes[p] = m.d; ballot.ready[p] = false; }
      if (m.k === 'ready' && ballot && !ballot.closed && m.b === ballot.id) ballot.ready[p] = !!m.on;
      if (m.k === 'bet' && betWin && !betWin.closed && m.b === betWin.id) (async function () { // a tap that lands while coins are crossing the table waits its turn instead of getting lost
        var B = betWin; while (busy) await W.wait(.05); if (betWin !== B || B.closed || !E.betsOpen(S)) return; B.touch = Date.now();
        if (m.side === null) { if (S.bets[p] !== undefined) quiet({ t: 'bet', p: p, side: null }); B.pass[p] = true; }
        else if ((m.side === 0 || m.side === 1) && E.canBet(S, p)) { var lim = E.betRange(S, p); quiet({ t: 'bet', p: p, side: m.side, n: Math.max(lim[0], Math.min(lim[1], Math.floor(+m.n) || S.rules.bet)) }); Sound.play('coin'); }
      })();
      if (m.k === 'roll' && /^(roll|duel|casino)$/.test(S.phase) && m.r === turnKey() && E.roller(S) === p) { // the phone only throws the dice; where to fly is still picked on the TV
        var mvR = { t: S.phase === 'casino' ? (m.stop ? 'casinoStop' : 'casinoRoll') : S.phase }; remote(mvR, function () { return rollAsk === m.r && turnKey() === m.r && E.legalMoves(S).some(function (x) { return x.t === mvR.t; }); });
      }
      if (m.k === 'give' && other && !giving[p]) {
        var mv0 = { t: 'give', from: p, to: to, n: n }, ok0 = function () { return live && E.canGive(S, p, to, n); }, told = function (ok) { giving[p] = false; said[name] = ok ? 'You gave ' + plural(n, 'coin') + ' to ' + other.name + '.' : 'That was not possible.'; };
        giving[p] = true; said[name] = 'Sending…';
        (async function () { // during a vote or a round of bets the gift crosses quietly, so the clock and the screen stay as they are
          var g = game; while (busy) await W.wait(.05); if (g !== game) return;
          if (!/^(vote|reveal)$/.test(S.phase) && !(betWin && !betWin.closed)) return told(await remote(mv0, ok0));
          if (!ok0()) return told(false); quiet(mv0); Sound.play('coin'); toast(nm(p) + ' gives ' + nm(to) + ' ' + plural(n, 'coin')); told(true);
        })();
      }
      if (m.k === 'offer' && other && !other.cpu) {
        if (!onPhone(to)) said[name] = other.name + ' has no phone, so secret deals do not reach them.'; else if (!E.canDeal(S, p, to, n, m.d)) said[name] = 'That deal is not possible. You can promise at most the coins you have, in up to 3 deals.';
        else { offers = offers.filter(function (o) { return !(o.from === p && o.to === to); }); offers.push({ id: Math.random().toString(36).slice(2, 8), from: p, to: to, n: n, d: m.d, keep: !!m.keep, round: S.round }); said[name] = 'Offered to ' + other.name + '.'; }
      }
      if (m.k === 'answer') { var o = offers.filter(function (x) { return x.id === m.id && x.to === p; })[0]; if (!o) return; offers = offers.filter(function (x) { return x !== o; }); var from = S.players[o.from].name; if (m.yes && o.round === S.round && E.canDeal(S, o.from, o.to, o.n, o.d)) { quiet({ t: 'deal', from: o.from, to: o.to, n: o.n, d: o.d, keep: o.keep }); said[from] = name + ' accepted your deal.'; said[name] = 'Deal with ' + from + ' agreed.'; Sound.play('stamp'); toast('Somebody just made a secret deal'); } else { said[from] = m.yes ? 'The deal with ' + name + ' came too late.' : name + ' said no.'; if (m.yes) said[name] = 'That deal came too late.'; } }
      if (m.k === 'hold' && trickWin && E.charTargets(S, p)) { trickWin.hold = Date.now() + 15000; trickWin.by = p; }
      if (m.k === 'char') { var mv = { t: 'char', p: p, target: m.target === null ? undefined : m.target }; if (trickWin) trickWin.hold = Date.now() + 4000; remote(mv, function () { return legalChar(mv); }); }
    }
  };

  // ---------- the end ----------
  async function finale() {
    var ep = epoch, F = S.final, n = F.length, R = S.rules, order = E.range(n).sort(function (a, b) { return (F[a].total) - (F[b].total); }), max = Math.max.apply(null, F.map(function (f) { return f.total; })), sum = E.range(n).map(function () { return 0; });
    onClose = null; hide('modal'); $('top').innerHTML = ''; document.body.classList.remove('playing'); W.setDay(6, 3); W.setMargins(0, 0, 0, 0); W.shot('wide', 2); Sound.mode('calm'); // the top buttons go: nothing left to undo or look up
    var el = show('screen', '<div class="fin' + (n > 8 ? ' tight' : '') + '"><h2>The city has landed</h2><p class="step"></p><div class="bars">' + E.range(n).map(function (p) { return '<div class="bar" data-b="' + p + '"><span class="nm">' + chip(p, 's') + '<span>' + nm(p) + (S.players[p].char ? '<small>' + the(S.players[p].char) + '</small>' : '') + '</span></span><span class="sc"><span class="ho">' + (S.players[p].homeless ? 'Home: ' + D[S.players[p].home].name + ', fell' : '') + '</span><span class="rv"></span></span><span class="tr"></span><span class="tt">0</span></div>'; }).join('') + '</div><div class="after"></div></div>'); el.classList.add('dim');
    function add(p, v, cls, html) { if (v) { var t = el.querySelector('[data-b="' + p + '"]'), g = document.createElement('span'); g.className = 'sg ' + cls; g.innerHTML = html || ''; t.querySelector('.tr').appendChild(g); g.offsetWidth; g.style.width = v / max * 100 + '%'; sum[p] += v; t.querySelector('.tt').textContent = sum[p]; } }
    function tell(p, cls, t) { el.querySelector('[data-b="' + p + '"] .' + cls).textContent = t; }
    function step(t) { el.querySelector('.step').textContent = t; } var alive = function () { return ep === epoch; };
    step('Coins in hand'); await W.wait(1); for (var p = 0; p < n; p++) { add(p, F[p].coins, 'c0', F[p].coins); Sound.play('coin'); await W.wait(.16); if (!alive()) return; } await W.wait(1.2);
    step('Houses still standing: ' + R.houseEnd + ' coins each'); await W.wait(.8); for (p = 0; p < n; p++) { add(p, F[p].houses, 'c1', F[p].houses); if (F[p].houses) { Sound.play('build'); await W.wait(.25); } if (!alive()) return; } await W.wait(1.2);
    step('Secret Rivals: ' + R.rivalEnd + ' coins if yours fell'); await W.wait(1); for (var i = 0; i < n; i++) { p = order[i]; step(S.players[p].name + ' wanted the ' + D[S.players[p].rival].name + ' gone' + (F[p].rival ? '. It fell!' : '. Still flying.')); tell(p, 'rv', 'Rival: ' + D[S.players[p].rival].name + (F[p].rival ? ', fell' : '')); add(p, F[p].rival, 'c2', F[p].rival); Sound.play(F[p].rival ? 'right' : 'lose'); await W.wait(1.35); if (!alive()) return; }
    step('Secret Homes: ' + R.homeEnd + ' coins if yours survived'); await W.wait(1.4); for (i = 0; i < n; i++) { p = order[i]; if (S.players[p].homeless) continue; step(S.players[p].name + ' lived in the ' + D[S.players[p].home].name + ' all along'); tell(p, 'ho', 'Home: ' + D[S.players[p].home].name); add(p, F[p].home, 'c3', F[p].home); Sound.play('right'); await W.wait(1.6); if (!alive()) return; }
    Sound.play('drum'); step('And the winner is'); await W.wait(1.5); if (!alive()) return; Sound.play('win'); S.winner.forEach(function (w) { el.querySelector('[data-b="' + w + '"]').classList.add('win'); }); el.querySelector('h2').textContent = S.winner.map(function (w) { return S.players[w].name; }).join(' and ') + (S.winner.length > 1 ? ' share the crown' : ' wins!');
    step(S.winner.length > 1 ? 'Dead level on ' + max + ' coins' : 'With ' + max + ' coins'); overText = el.querySelector('h2').textContent; W.confetti(null, COLORS, 160); setTimeout(function () { W.confetti(null, COLORS, 120); }, 700);
    function top(k) { var b = E.range(n).sort(function (x, y) { return S.players[y].stats[k] - S.players[x].stats[k]; })[0]; return S.players[b].stats[k] > 0 ? { p: b, v: S.players[b].stats[k] } : null; }
    var A = [['tips', 'Best landlord', 'coins in tips'], ['lost', 'Unluckiest', 'houses lost to the clouds'], ['stolen', 'Biggest thief', 'coins taken'], ['unmasks', 'Best detective', 'Homes unmasked'], ['bets', 'Best gambler', 'side bets won'], ['sunk', 'Demolition expert', 'votes for the district that fell']].map(function (a) { var t = top(a[0]); return t ? '<div><b>' + a[1] + ': ' + nm(t.p) + '</b>' + t.v + ' ' + (t.v === 1 ? a[2].replace(/^(\w+)s\b/, '$1') : a[2]) + '</div>' : ''; }).filter(Boolean).slice(0, 4).join('');
    el.querySelector('.after').innerHTML = '<div class="awards">' + A + '</div><div style="display:flex;gap:2rem;justify-content:center"><button class="btn go" data-k="again">Play again</button><button class="btn" data-k="new">Change players</button></div>'; store.set(SAVE, null);
    window.GAME_OVER = (window.GAME_OVER || 0) + 1; var k = await choice(el); el.onclick = null; if (k === 'again') begin(); else lobby();
  }

  // ---------- pop-up windows ----------
  function modal(html) { Sound.unlock(); var el = show('modal', '<div class="card in-up">' + html + '</div>'); return el; }
  function closeModal() { var f = onClose; onClose = null; $('modal').onclick = null; hide('modal'); if (f) f(); } var onClose = null;
  function rulesHTML() {
    var R = S ? S.rules : E.RULES;
    return '<h2>How to play</h2><button class="btn small shutx" data-k="x">Close</button><div class="rules"><div class="cols3"><section><h3>Goal</h3><p>Be the richest when the city lands. Your card holds two secrets: a Home to save (+' + R.homeEnd + ') and a Rival to sink (+' + R.rivalEnd + '). Two players can share a Home, never three.</p></section><section><h3>Your turn</h3><ul><li>Roll two dice, here or on your phone. One flies you clockwise, the other pays you.</li><li>Then do one thing: build a house (' + R.houseCost + '), use the district’s power, unmask a player, or busk for ' + R.busk + '.</li><li>Doubles: do two different things.</li></ul></section><section><h3>Your character</h3><p>One special rule, only for you. Secret until you use it. There are ' + E.CHARS.length + ': ' + E.CHARS.map(function (x) { return x.name; }).join(', ') + '.</p></section><section><h3>Houses</h3><p>' + (R.startHouses ? 'Small table: everybody starts with one. ' : '') + 'Pay ' + R.tip + ' whenever anyone lands there. Worth ' + R.houseEnd + ' at the end. Up to ' + R.houseMax + ' fit in a district, and each adds 1 weight.</p></section><section><h3>The vote</h3><p>Three districts are in danger: the one under the storm and the two heaviest. Vote on your phone before the time is up, or hold up fingers. No vote picked, no vote counted. One district falls. Its houses and its power are gone. Anyone standing there pays ' + R.rescue + '. If it was your Home, you get ' + R.relief + ' coins and your vote counts twice from then on. The poorest player breaks ties.</p></section><section><h3>Deals</h3><p>Give coins to anyone, any time until the last district falls. Promises are not binding, except secret deals made on phones: those pay by themselves.</p></section><section><h3>Side bets</h3><p>Before a duel, everyone else has 15 seconds to bet 1 to ' + R.betMax + ' coins on who wins. Before a turn at the Casino, ' + R.bet + ' coins on how it ends.</p></section></div>' +
      '<div class="plist">' + D.map(function (d, i) { return '<div class="' + (S && !S.districts[i].alive ? 'gone' : '') + '">' + pic(i) + '<span><b>' + d.name + ': ' + d.power + '</b>' + d.text + '</span></div>'; }).join('') + '</div></div>';
  }
  function soundPanel() { // pick a soundtrack, set three volumes. Everything changes at once, so you hear what you choose.
    var last = { music: 70, fx: 70, video: 100 }, rows = [['music', 'Music'], ['fx', 'Sound effects'], ['video', 'Rules video']];
    var el = modal('<h2>Music and volume</h2><div class="tracks">' + Sound.tracks.concat([{ id: 'mix', name: 'Surprise me', text: 'A different one every round' }]).map(function (t) { return '<button data-t="' + t.id + '"><b>' + t.name + '</b><small>' + t.text + '</small></button>'; }).join('') + '</div><div class="vols">' +
      rows.map(function (r) { return '<label for="v-' + r[0] + '">' + r[1] + '</label><input type="range" id="v-' + r[0] + '" min="0" max="100" step="5" data-v="' + r[0] + '"><output></output><button class="btn small" data-m="' + r[0] + '"></button>'; }).join('') + '</div><div class="foot"><p>Every soundtrack gets tense when you vote. Press M to switch the music off and on.</p><button class="btn go" data-k="x">Close</button></div>');
    function draw() {
      el.querySelectorAll('[data-t]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.t === Sound.track); b.classList.toggle('live', Sound.track === 'mix' && b.dataset.t === Sound.playing()); });
      rows.forEach(function (r) { var i = $('v-' + r[0]), v = Sound.vol[r[0]]; if (+i.value !== v) i.value = v; i.style.setProperty('--at', v + '%'); i.nextSibling.textContent = v ? v + '%' : 'Off'; el.querySelector('[data-m="' + r[0] + '"]').textContent = v ? 'Mute' : 'Turn on'; });
    }
    el.oninput = function (e) { var k = e.target.dataset.v; if (k) { Sound.setVolume(k, +e.target.value); draw(); } };
    el.onchange = function (e) { if (e.target.dataset.v === 'fx') Sound.play('coin'); };
    el.onclick = function (e) {
      var b = e.target.closest('button'); if (e.target === el || (b && b.dataset.k)) { el.oninput = el.onchange = null; Sound.play('click'); return closeModal(); } if (!b) return;
      if (b.dataset.t) Sound.setTrack(b.dataset.t); var m = b.dataset.m; if (m) { var v = Sound.vol[m]; if (v) last[m] = v; Sound.setVolume(m, v ? 0 : last[m]); if (m === 'fx') Sound.play('coin'); } draw();
    };
    draw();
  }
  var unmute = 70;
  function muteMusic() { var v = Sound.vol.music; if (v) unmute = v; Sound.unlock(); Sound.setVolume('music', v ? 0 : unmute); toast(v ? 'Music off' : 'Music on'); }
  function menuModal() {
    var el = modal('<h2>Menu</h2><div class="menu"><button class="btn" data-k="rules">Rules and powers</button><button class="btn" data-k="film">Watch the video</button>' + (Phones.kind ? '<button class="btn" data-k="phones">Join with a phone</button>' : '') + '<button class="btn" data-k="peek">Look at my card again</button><button class="btn" data-k="full">Full screen</button><button class="btn" data-k="sound">Music and volume</button><button class="btn" data-k="speed">Speed: ' + (W.speed > 1.3 ? 'fast' : 'normal') + '</button><button class="btn" data-k="quit">Leave game</button><button class="btn go" data-k="x">Back to the game</button></div>');
    el.onclick = function (e) {
      var b = e.target.closest('[data-k]'), k = b ? b.dataset.k : e.target === el ? 'x' : null; if (!k) return; Sound.play('click');
      if (k === 'x') closeModal(); if (k === 'rules') { modal(rulesHTML()).onclick = function (e) { if (e.target === el || e.target.closest('[data-k]')) closeModal(); }; }
      if (k === 'film') { closeModal(); var kh = keyHandler, at0 = epoch; film().then(function () { if (at0 === epoch) keyHandler = kh; }); } if (k === 'full') { fullscreen(); closeModal(); }
      if (k === 'sound') soundPanel(); if (k === 'speed') { W.speed = W.speed > 1.3 ? 1.2 : 2; menuModal(); }
      if (k === 'phones') { var pm = modal('<h2>Join with a phone</h2><div class="joinbox">' + joinHTML() + '</div><button class="btn go" data-k="x">Close</button>'); pm.onclick = function (e) { var b = e.target.closest('[data-k]'); if (e.target !== pm && !b) return; if (b && b.dataset.k === 'addr') { Phones.pick++; pm.querySelector('.joinbox').innerHTML = joinHTML(); } else closeModal(); }; }
      if (k === 'peek') { modal('<h2>Who wants to look?</h2><div class="pickrow">' + E.range(S.players.length).filter(function (p) { return !S.players[p].cpu && !onPhone(p); }).map(function (p) { return '<button class="person" data-k="' + p + '">' + chip(p, 's') + nm(p) + '</button>'; }).join('') + '</div><button class="btn" data-k="x">Back</button>').onclick = function (e) { var b = e.target.closest('[data-k]'); if (!b) return; closeModal(); if (b.dataset.k !== 'x') { var kh = keyHandler, at0 = epoch; peek(+b.dataset.k, 'Done').then(function () { if (at0 === epoch) keyHandler = kh; }); } }; }
      if (k === 'quit') { closeModal(); save(); title(); }
    };
  }
  function infoModal(d) {
    var X = D[d], el = modal('<div style="display:flex;gap:3.4rem;align-items:center"><span style="flex:none">' + pic(d, 'full big-pic') + '</span><div><h2 style="margin-bottom:1rem">' + X.name + '</h2><p><b>' + X.power + '.</b> ' + X.text + '</p><p style="margin-top:1.4rem">Weight ' + E.weight(S, d) + '. ' + (S.districts[d].houses.length ? 'Houses: ' + E.range(S.players.length).filter(function (p) { return S.districts[d].houses.indexOf(p) >= 0; }).map(function (p) { return nm(p) + ' ' + S.districts[d].houses.filter(function (o) { return o === p; }).length; }).join(', ') + '.' : 'No houses yet.') + '</p><button class="btn go" data-k="x" style="margin-top:2.4rem">Close</button></div></div>');
    el.onclick = function (e) { if (e.target === el || e.target.closest('[data-k]')) closeModal(); };
  }
  function dealModal(fromVote) {
    var from = null, to = null, n = 1, all = E.range(S.players.length); onClose = fromVote ? async function () { var g = game; while (busy) await W.wait(.05); if (g === game) loop(); } : null; // a phone's gift may be crossing the table right now
    function row(sel, key, skip) { return '<div class="pickrow">' + all.filter(function (p) { return p !== skip; }).map(function (p) { return '<button class="person" data-' + key + '="' + p + '" aria-pressed="' + (p === sel) + '">' + chip(p, 's') + nm(p) + (key === 'f' ? '<small>' + S.players[p].coins + '</small>' : '') + '</button>'; }).join('') + '</div>'; }
    function draw() {
      var max = from === null ? 0 : S.players[from].coins; n = Math.max(1, Math.min(n, max || 1));
      var el = modal('<h2>Give coins</h2><p>Who gives?</p>' + row(from, 'f') + '<p>Who gets them?</p>' + row(to, 'o', from) + '<div class="foot"><div style="display:flex;gap:1.4rem;align-items:center"><button class="btn small" data-m="-1" aria-label="Fewer">−</button><span class="pot" style="font-size:4.4rem">' + coins(n) + '</span><button class="btn small" data-m="1" aria-label="More">+</button><button class="btn small" data-m="5">+5</button></div><div style="display:flex;gap:1.4rem"><button class="btn" data-k="x">Cancel</button><button class="btn go" data-k="give"' + (from === null || to === null || !max ? ' disabled' : '') + '>' + (from !== null && to !== null ? 'Give ' + n + ' to ' + nm(to) : 'Give') + '</button></div></div>');
      el.firstChild.classList.remove('in-up');
      el.onclick = async function (e) {
        var b = e.target.closest('button'); if (!b) return; Sound.play('click');
        if (b.dataset.f) { from = +b.dataset.f; if (to === from) to = null; draw(); } if (b.dataset.o) { to = +b.dataset.o; draw(); } if (b.dataset.m) { n += +b.dataset.m; draw(); } if (b.dataset.k === 'x') closeModal();
        if (b.dataset.k === 'give') {
          onClose = null; closeModal(); while (busy) await W.wait(.05); // a computer may have moved while this window was open
          if (E.canGive(S, from, to, n)) { epoch++; hide('stage'); await play({ t: 'give', from: from, to: to, n: n }); loop(); } else if (fromVote) loop();
        }
      };
    } draw();
  }

  // ---------- go ----------
  window.GAME = { get state() { return S; }, get busy() { return busy; }, get ballot() { return ballot; }, opts: opts, start: function (r, n) { roster = r; len = n || 7; begin(); } };
  try { W.init($('sky')); } catch (err) { document.body.innerHTML = '<p style="padding:4rem;color:#fff">Droptown needs a browser that can draw 3D. Try the latest Chrome, Edge or Safari. (' + esc(err.message) + ')</p>'; return; }
  W.speed = 1.2; lay(); title(); W.start(); Phones.start(Phones.host).then(function (ok) { if (ok && drawLobby) drawLobby(); });
})();
