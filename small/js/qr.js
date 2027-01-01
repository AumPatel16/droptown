/* Small QR encoder: byte mode, error level M, versions 1-10. Returns a matrix of 0/1. */
(function (root) {
  'use strict';
  var EC = [0,10,16,26,18,24,16,18,22,22,26], BL = [0,1,1,1,2,2,4,4,4,5,5], TOTAL = [0,26,44,70,100,134,172,196,242,292,346], AL = [0,[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50]];
  var EXP = [], LOG = []; for (var i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 285; }
  function mul(a, b) { return a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0; }
  function rs(data, n) { var g = [1], i, j; for (i = 0; i < n; i++) { var h = g.concat([0]); for (j = 0; j < g.length; j++) h[j + 1] ^= mul(g[j], EXP[i]); g = h; } var r = data.concat(new Array(n).fill(0)); for (i = 0; i < data.length; i++) { var c = r[i]; if (c) for (j = 0; j < g.length; j++) r[i + j] ^= mul(g[j], c); } return r.slice(data.length); }
  function bch(v, poly, len) { var d = v << (len), top = poly.toString(2).length; while (d.toString(2).length >= top && d) d ^= poly << (d.toString(2).length - top); return (v << len) | d; }
  root.QR = function (text) {
    var bytes = Array.from(new TextEncoder().encode(text)), v = 1, cap; for (; v <= 10; v++) { cap = TOTAL[v] - EC[v] * BL[v]; if (bytes.length + (v < 10 ? 2 : 3) <= cap) break; } if (v > 10) throw new Error('Too long for a QR code');
    var bits = []; function put(x, n) { for (var i = n - 1; i >= 0; i--) bits.push(x >> i & 1); }
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach(function (b) { put(b, 8); }); put(0, Math.min(4, cap * 8 - bits.length)); while (bits.length % 8) bits.push(0);
    var cw = []; for (var i = 0; i < bits.length; i += 8) cw.push(parseInt(bits.slice(i, i + 8).join(''), 2)); for (var pad = 236; cw.length < cap; pad ^= 253) cw.push(pad);
    var nb = BL[v], short = Math.floor(cap / nb), longs = cap % nb, blocks = [], ecs = [], p = 0; for (i = 0; i < nb; i++) { var l = short + (i >= nb - longs ? 1 : 0); blocks.push(cw.slice(p, p + l)); ecs.push(rs(blocks[i], EC[v])); p += l; }
    var out = []; for (i = 0; i <= short; i++) blocks.forEach(function (b) { if (i < b.length) out.push(b[i]); }); for (i = 0; i < EC[v]; i++) ecs.forEach(function (b) { out.push(b[i]); });
    var n = 17 + 4 * v, best = null;
    for (var mask = 0; mask < 8; mask++) {
      var m = [], f = []; for (i = 0; i < n; i++) { m.push(new Array(n).fill(0)); f.push(new Array(n).fill(0)); }
      var set = function (r, c, val) { if (r >= 0 && c >= 0 && r < n && c < n) { m[r][c] = val ? 1 : 0; f[r][c] = 1; } };
      [[0,0],[0,n-7],[n-7,0]].forEach(function (o) { for (var r = -1; r < 8; r++) for (var c = -1; c < 8; c++) set(o[0]+r, o[1]+c, r >= 0 && r < 7 && c >= 0 && c < 7 && (r === 0 || r === 6 || c === 0 || c === 6 || (r > 1 && r < 5 && c > 1 && c < 5))); });
      AL[v].forEach(function (r) { AL[v].forEach(function (c) { if (f[r][c]) return; for (var a = -2; a < 3; a++) for (var b = -2; b < 3; b++) set(r+a, c+b, Math.max(Math.abs(a), Math.abs(b)) !== 1); }); });
      for (i = 8; i < n - 8; i++) { if (!f[6][i]) set(6, i, i % 2 === 0); if (!f[i][6]) set(i, 6, i % 2 === 0); }
      var fmt = bch(mask, 1335, 10) ^ 21522; // level M = 00
      for (i = 0; i < 15; i++) { var b = fmt >> i & 1; if (i < 6) set(i, 8, b); else if (i < 8) set(i + 1, 8, b); else set(n - 15 + i, 8, b); if (i < 8) set(8, n - 1 - i, b); else if (i < 9) set(8, 7, b); else set(8, 14 - i, b); }
      set(n - 8, 8, 1);
      if (v > 6) { var ver = bch(v, 7973, 12); for (i = 0; i < 18; i++) { b = ver >> i & 1; set(Math.floor(i / 3), i % 3 + n - 11, b); set(i % 3 + n - 11, Math.floor(i / 3), b); } }
      var k = 0, up = true; for (var c = n - 1; c > 0; c -= 2) { if (c === 6) c--; for (var s = 0; s < n; s++) { var r = up ? n - 1 - s : s; for (var q = 0; q < 2; q++) { var cc = c - q; if (f[r][cc]) continue; var bit = k < out.length * 8 ? out[k >> 3] >> (7 - k % 8) & 1 : 0; k++; var inv = [(r+cc)%2, r%2, cc%3, (r+cc)%3, (Math.floor(r/2)+Math.floor(cc/3))%2, r*cc%2 + r*cc%3, (r*cc%2 + r*cc%3)%2, ((r+cc)%2 + r*cc%3)%2][mask] === 0; m[r][cc] = bit ^ (inv ? 1 : 0); } } up = !up; }
      var pen = 0, dark = 0; for (r = 0; r < n; r++) for (var way = 0; way < 2; way++) { var run = 0, prev = -1, str = ''; for (c = 0; c < n; c++) { var z = way ? m[c][r] : m[r][c]; str += z; if (!way) dark += z; if (z === prev) { run++; if (run === 5) pen += 3; else if (run > 5) pen++; } else { run = 1; prev = z; } } pen += 40 * (str.split('10111010000').length + str.split('00001011101').length - 2); }
      for (r = 0; r < n - 1; r++) for (c = 0; c < n - 1; c++) if (m[r][c] === m[r][c+1] && m[r][c] === m[r+1][c] && m[r][c] === m[r+1][c+1]) pen += 3; pen += 10 * Math.floor(Math.abs(dark * 20 / (n * n) - 10));
      if (!best || pen < best.pen) best = { pen: pen, m: m };
    }
    return best.m;
  };
  root.QR.svg = function (text) { var m = root.QR(text), n = m.length, d = ''; m.forEach(function (r, y) { r.forEach(function (v, x) { if (v) d += 'M' + (x + 4) + ' ' + (y + 4) + 'h1v1h-1z'; }); }); return '<svg viewBox="0 0 ' + (n + 8) + ' ' + (n + 8) + '" shape-rendering="crispEdges" role="img" aria-label="QR code"><path fill="#fff" d="M0 0h' + (n + 8) + 'v' + (n + 8) + 'H0z"/><path fill="#142b38" d="' + d + '"/></svg>'; };
})(typeof globalThis !== 'undefined' ? globalThis : this);
