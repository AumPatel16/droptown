/* Taps around on a phone page like a restless player. Used by tools/phonetest.py */
window.THUMBS = function (seed) {
  function r() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  function pick(a) { return a[Math.floor(r() * a.length)]; }
  var log = window.TLOG = { taps: 0, votes: 0, final: {}, seen: {} }, V = function () { return PHONE.view; }; window.confirm = function () { return true; };
  setInterval(function () {
    var v = V(); if (!v || !v.name || v.stage === 'lobby') return; if (/undefined|NaN|\bnull\b|\[object/.test(document.body.innerText)) log.bad = 'broken text: ' + document.getElementById('main').innerText.slice(0, 200); var b = v.ballot; if (b) log.final[b.id] = { vote: b.vote, closed: b.closed };
    if (v.roll && r() < .45) { var go = document.querySelector('[data-do=roll]'), end = document.querySelector('[data-do=take]'); if (!go) { var back = document.querySelector('nav [data-tab=now]'); if (back) back.click(); return; } var hitb = end && r() < .5 ? end : go; log.taps++; log.seen[hitb.dataset.do] = (log.seen[hitb.dataset.do] || 0) + 1; hitb.click(); return; } // people roll when it is their turn
    var h = document.getElementById('hold'); if (h && r() < .1) { h.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); if (!/Save it|It fell/.test(h.innerHTML)) log.bad = 'card did not open'; window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); if (/Save it/.test(h.innerHTML)) log.bad = 'card stayed open'; return; }
    var sel = document.querySelector('main select'); if (sel && r() < .3) { sel = pick(Array.from(document.querySelectorAll('main select'))); sel.selectedIndex = Math.floor(r() * sel.options.length); sel.dispatchEvent(new Event('change', { bubbles: true })); return; }
    var all = Array.from(document.querySelectorAll('main button:not(:disabled), nav button')).filter(function (b) { return !b.classList.contains('hold') && b.dataset.do !== 'leave'; });
    var hot = all.filter(function (b) { return /char|deal|roll|take/.test(b.dataset.do) || b.dataset.stake || b.dataset.ans || b.dataset.vote || b.dataset.bet; }); var t = hot.length && r() < .6 ? pick(hot) : pick(all); if (!t) return;
    log.taps++; Object.keys(t.dataset).forEach(function (k) { var n = k === 'do' ? t.dataset.do : k; log.seen[n] = (log.seen[n] || 0) + 1; }); t.click();
  }, 210);
};
