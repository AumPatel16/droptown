/* Plays the real interface by clicking random buttons. Used by tools/playtest.py */
window.MONKEY = function (seed, games) {
  function r() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  var last = '', since = performance.now(), log = window.MLOG = { clicks: 0, seen: {}, stuck: null, games: 0 }, chaos = 0;
  function pick(a) { return a[Math.floor(r() * a.length)]; }
  var iv = setInterval(function () {
    log.games = window.GAME_OVER || 0; if (window.STOP && GAME.state && window.STOP(GAME.state)) { log.stopped = 1; return clearInterval(iv); }
    var now = performance.now(), S = GAME.state, sig = (S ? JSON.stringify([S.phase, S.turn, S.round, S.rng, S.players.map(function (p) { return p.coins; })]) : 'none') + document.querySelectorAll('.sg').length + (document.querySelector('.peek h2') || {}).textContent;
    if (sig !== last) { last = sig; since = now; } else if (now - since > 15000 && !log.stuck) { log.stuck = { sig: sig, dock: document.getElementById('dock').innerText, stage: document.getElementById('stage').innerText, screen: document.getElementById('screen').innerText.slice(0, 300) }; }
    if (/undefined|NaN|\bnull\b|\[object/.test(document.body.innerText) && !log.stuck) log.stuck = 'broken text: ' + (/.{0,60}(undefined|NaN|\bnull\b|\[object).{0,60}/.exec(document.body.innerText) || [])[0];
    if (log.games >= games) return clearInterval(iv);
    var hold = document.querySelector('.hold'); if (hold && !hold.dataset.m) { hold.dataset.m = 1; hold.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1 })); hold.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1 })); return; }
    var root = ['modal', 'screen', 'stage', 'dock'].map(function (i) { return document.getElementById(i); }).filter(function (e) { return e.className && e.querySelector('button:not(:disabled)'); })[0];
    if (S && !GAME.busy && !(root && root.id === 'screen') && r() < (S.phase === 'final' && !log.seen.lastGift ? 1 : .03) && !document.getElementById('modal').className) { if (S.phase === 'final') { log.seen.lastGift = 1; var late = document.getElementById('bDeal'); if (late) log.stuck = 'coins can be given after the end'; } var m = document.getElementById(pick(['bDeal', 'bDeal', 'bUndo', 'bMenu'])); if (m && !m.disabled) { log.seen[m.id] = 1; m.click(); return; } }
    if (!root) return; if (root.id === 'dock' && root.querySelector('[data-phone]') && now - since < 9000) { log.waited = (log.waited || 0) + 1; return; } // this player rolls on a phone
    var done = root.querySelector('[data-done]:not(:disabled)'); if (done && r() < .7) { done.click(); log.clicks++; return; }
    var give = root.querySelector('[data-k=give]'); if (give && !give.disabled && r() < .5) { log.seen.gifts = (log.seen.gifts || 0) + 1; log.clicks++; give.click(); return; }
    var b = Array.from(root.querySelectorAll('button:not(:disabled)')).filter(function (b) { return !/film|full|quit|new|music|fx|speed/.test(b.dataset.k || '') && !b.classList.contains('hold'); });
    if (!b.length) return; b = pick(b); log.seen[(b.dataset.k || b.dataset.a || 'other').replace(/^\d+$/, '#')] = 1; log.clicks++; b.click();
  }, 45);
};
