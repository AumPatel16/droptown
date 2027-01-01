/* Carries messages between the TV and the phones. Two ways, chosen by how the page was opened:
 *   local  the game runs from play.py on a computer; phones on the same Wi-Fi talk to that computer and nothing leaves the house.
 *   relay  the game is on a public https page; messages go through public MQTT relays, encrypted with a key that is only in the QR code.
 * Everything is best effort: the TV holds the truth and repeats it, the phone repeats what has not been confirmed. */
(function (root) {
  'use strict';
  var Net = root.Net = {}, BROKERS = root.TEST_BROKERS || ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
  function random(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return Array.from(a, function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join(''); }
  Net.random = random;

  Net.detect = async function () {
    var here = location.href.replace(/[#?].*$/, '').replace(/[^\/]*$/, '');
    if (location.protocol === 'http:') { try { var r = await fetch(here + 'net/info', { cache: 'no-store' }), i = await r.json(); return { kind: 'local', tv: i.tv, urls: i.urls, room: i.room }; } catch (e) { return { kind: null }; } }
    if (location.protocol === 'https:' && root.top === root.self && root.crypto && crypto.subtle && !/(^|\.)claude/.test(location.hostname)) return { kind: 'relay', tv: true, urls: [here + 'phone.html'] };
    return { kind: null };
  };

  // o: { kind, room, key, tv, token, on(message), state(connected) }
  Net.open = function (o) { return o.kind === 'local' ? local(o) : relay(o); };

  function local(o) {
    var es, again, closed = false, base = location.href.replace(/[#?].*$/, '').replace(/[^\/]*$/, '') + 'net/';
    function pub(topic, body) { return fetch(base + 'pub', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Droptown': '1' }, body: JSON.stringify({ t: o.room + '/' + topic, m: JSON.stringify(body) }) }).then(function (r) { return r.ok; }, function () { return false; }); }
    function open() {
      clearTimeout(again); if (closed) return; es = new EventSource(base + 'sub?t=' + (o.tv ? o.room + '/up' : o.room + '/s-' + o.token));
      es.onopen = function () { o.state(true); }; es.onerror = function () { o.state(false); if (es.readyState === 2) { es.close(); clearTimeout(again); again = setTimeout(open, 1500); } };
      es.onmessage = function (e) { try { o.on(JSON.parse(e.data)); } catch (x) {} };
    }
    open();
    return { up: function (m) { return pub('up', m); }, seat: function (token, m) { return pub('s-' + token, m); }, wake: function () { es.onopen = es.onerror = es.onmessage = null; es.close(); open(); }, close: function () { closed = true; clearTimeout(again); es.close(); } }; // wake: a phone that slept may hold a line that looks open but is dead, so always dial again
  }

  // ---------- the relay: a very small MQTT 3.1.1 client (send once, no storage) with AES-GCM on every message ----------
  var te = new TextEncoder(), td = new TextDecoder();
  function hex(s) { return new Uint8Array(s.match(/../g).map(function (x) { return parseInt(x, 16); })); }
  async function sha(s) { var h = new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(s))); return h; }
  async function keyOf(s) { return crypto.subtle.importKey('raw', await sha('droptown ' + s), 'AES-GCM', false, ['encrypt', 'decrypt']); }
  function mqtt(url, topics, on, state) {
    var ws, ping, again, closed = false, buf = new Uint8Array(0), up = false, wait = 1000;
    function str(s) { var b = te.encode(s); return [b.length >> 8, b.length & 255].concat(Array.from(b)); }
    function send(type, body) { var n = body.length, len = []; do { var x = n % 128; n = Math.floor(n / 128); len.push(n ? x | 128 : x); } while (n); var out = new Uint8Array(1 + len.length + body.length); out[0] = type; out.set(len, 1); out.set(body, 1 + len.length); if (ws && ws.readyState === 1) ws.send(out); }
    function parse() {
      for (;;) {
        var n = 0, k = 1, m = 1; if (buf.length < 2) return; for (;;) { if (k >= buf.length) return; var b = buf[k++]; n += (b & 127) * m; m *= 128; if (!(b & 128)) break; }
        if (buf.length < k + n) return; var type = buf[0] >> 4, body = buf.slice(k, k + n); buf = buf.slice(k + n);
        if (type === 2) { if (body[1]) { ws.close(); return; } send(0x82, [0, 1].concat(topics.reduce(function (a, t) { return a.concat(str(t), [0]); }, []))); }
        if (type === 9) { up = true; wait = 1000; state(); }
        if (type === 3) { var l = body[0] * 256 + body[1]; on(td.decode(body.slice(2, 2 + l)), body.slice(2 + l)); }
      }
    }
    function open() {
      clearTimeout(again); if (closed) return; try { ws = new WebSocket(url, 'mqtt'); } catch (e) { return; } ws.binaryType = 'arraybuffer';
      ws.onopen = function () { buf = new Uint8Array(0); send(0x10, str('MQTT').concat([4, 2, 0, 40], str('dt' + random(9)))); clearInterval(ping); ping = setInterval(function () { send(0xC0, []); }, 20000); };
      ws.onmessage = function (e) { var a = new Uint8Array(e.data), j = new Uint8Array(buf.length + a.length); j.set(buf); j.set(a, buf.length); buf = j; parse(); };
      ws.onclose = function () { clearInterval(ping); up = false; state(); if (!closed) { clearTimeout(again); again = setTimeout(open, wait = Math.min(15000, wait * 1.7)); } };
    }
    open();
    return { pub: function (topic, bytes) { var h = str(topic), a = new Uint8Array(h.length + bytes.length); a.set(h); a.set(bytes, h.length); send(0x30, a); }, get up() { return up; }, wake: function (stale) { if (!ws || !(stale || ws.readyState === 3)) return; ws.onopen = ws.onmessage = ws.onclose = null; clearInterval(ping); try { ws.close(); } catch (e) {} up = false; state(); wait = 1000; open(); }, close: function () { closed = true; clearInterval(ping); clearTimeout(again); if (ws) ws.close(); } };
  }
  function relay(o) {
    var root0 = 'droptown/' + o.room + '/', seen = {}, order = [], links = [], roomKey = keyOf(o.key), seats = {}, was = null;
    function seatOf(token) { return seats[token] = seats[token] || Promise.all([sha('seat ' + token), keyOf(o.key + token)]).then(function (r) { return { topic: root0 + 's-' + Array.from(r[0].slice(0, 10), function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join(''), key: r[1] }; }); }
    async function put(topic, key, m) {
      var iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, te.encode(JSON.stringify({ i: random(6), m: m })))), a = new Uint8Array(12 + c.length); a.set(iv); a.set(c, 12);
      var ok = false; links.forEach(function (l) { if (l.up) { ok = true; l.pub(topic, a); } }); return ok;
    }
    async function got(topic, bytes) {
      try {
        var key = o.tv ? await roomKey : (await seatOf(o.token)).key, x = JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12))));
        if (seen[x.i]) return; seen[x.i] = 1; order.push(x.i); if (order.length > 400) delete seen[order.shift()]; o.on(x.m); // both relays deliver a copy
      } catch (e) {} // not ours, or damaged
    }
    function state() { var up = links.some(function (l) { return l.up; }); if (up !== was) { was = up; o.state(up); } }
    (o.tv ? Promise.resolve(root0 + 'up') : seatOf(o.token).then(function (s) { return s.topic; })).then(function (t) { links = BROKERS.map(function (b) { return mqtt(b, [t], got, state); }); });
    return { up: async function (m) { return put(root0 + 'up', await roomKey, m); }, seat: async function (token, m) { var s = await seatOf(token); return put(s.topic, s.key, m); }, wake: function (stale) { links.forEach(function (l) { l.wake(stale); }); }, close: function () { links.forEach(function (l) { l.close(); }); } };
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
