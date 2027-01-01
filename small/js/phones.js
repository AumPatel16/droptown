/* The TV's side of the phones: who has joined, what each phone may see, and what the phones ask for.
 * The game itself decides everything through the host object it passes to Phones.start. */
(function (root) {
  'use strict';
  var KEY = 'droptown-small.room', room = null, link = null, host = null, tick = Date.now();
  var P = root.Phones = { kind: null, urls: [], pick: 0, up: false };
  function keep() { try { localStorage.setItem(KEY, JSON.stringify({ id: room.id, key: room.key, kind: room.kind, at: Date.now(), seats: room.seats.filter(function (s) { return s.name; }).map(function (s) { return { tok: s.tok, name: s.name }; }) })); } catch (e) {} }
  function saved() { try { var r = JSON.parse(localStorage.getItem(KEY)); return r && Date.now() - r.at < 12 * 36e5 ? r : null; } catch (e) { return null; } }
  function tellServer() { if (P.kind === 'local') fetch('net/room', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Droptown': '1' }, body: JSON.stringify({ id: room.id }) }).catch(function () {}); }
  function setUrls(list) { P.urls = list.map(function (u) { return u + '#' + room.id + (P.kind === 'relay' ? '.' + room.key : ''); }); }

  P.start = async function (h) {
    host = h; var how = await Net.detect(); if (!how.kind || !how.tv || !how.urls.length) return false;
    room = saved(); if (!room || room.kind !== how.kind) room = { id: Net.random(6), key: Net.random(16), kind: how.kind, seats: [] };
    room.seats = room.seats.map(function (s) { return { tok: s.tok, name: s.name, seen: 0, ack: 0, v: 0, last: '' }; });
    P.kind = how.kind; setUrls(how.urls); keep(); tellServer();
    link = Net.open({ kind: P.kind, room: room.id, key: room.key, tv: true, on: got, state: function (up) { P.up = up; if (up) tellServer(); } });
    setInterval(P.push, 350); return true;
  };
  P.refresh = async function () { var how = await Net.detect(); if (how.kind === P.kind && how.urls && how.urls.length) setUrls(how.urls); };
  P.url = function () { return P.urls[P.pick % P.urls.length]; };
  P.seat = function (name) { return room ? room.seats.filter(function (s) { return s.name === name; })[0] || null : null; };
  P.has = function (name) { return !!P.seat(name); };                                   // this player has joined with a phone
  P.awake = function (name) { var s = P.seat(name); return !!s && Date.now() - s.seen < 15000; };
  P.bind = function (seat, name) { room.seats.forEach(function (s) { if (s !== seat && s.name === name) s.name = null; }); seat.name = name; seat.note = null; keep(); };
  P.drop = function (name) { var s = P.seat(name); if (s) { s.name = null; keep(); } };

  function got(m) {
    if (!m || typeof m.tok !== 'string' || !/^[a-f0-9]{16,64}$/.test(m.tok)) return;
    var s = room.seats.filter(function (x) { return x.tok === m.tok; })[0];
    if (!s) { room.seats = room.seats.filter(function (x) { return x.name || Date.now() - x.seen < 6e5; }); if (room.seats.length > 40) return; s = { tok: m.tok, name: null, seen: 0, ack: 0, v: 0, last: '' }; room.seats.push(s); }
    s.seen = Date.now();
    if (m.k === 'hi') return send(s, m.v !== s.v);
    if (typeof m.i !== 'number' || m.i <= s.ack) return send(s, false);                // a repeat: just confirm it again
    s.ack = m.i;
    try { if (m.k === 'join') host.join(s, m); else if (m.k === 'leave') { s.name = null; keep(); } else if (s.name) host.act(s.name, m, s); } catch (e) { console.error('phone message', m.k, e); }
    send(s, true);
  }
  function send(s, full) {
    if (full || !s.last) look(s); var m = { v: s.v, ack: s.ack, left: host.left(s.name) }; if (full) m.view = JSON.parse(s.last); link.seat(s.tok, m);
  }
  function look(s) { // while the TV is animating, phones keep the old picture, so they never give away a result early
    if (s.last && host.frozen() && s.name === s.was) return false; var j = JSON.stringify(host.view(s)); if (j === s.last) return false; s.last = j; s.was = s.name; s.v = ++tick; return true;
  }
  P.push = function () { if (link) room.seats.forEach(function (s) { if (Date.now() - s.seen < 3e5 && look(s)) send(s, true); }); };
})(typeof globalThis !== 'undefined' ? globalThis : this);
