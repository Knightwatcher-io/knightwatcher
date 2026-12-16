/* Knightwatcher: the drawing primitives, the palette, and the view they draw into.
   Every file of the page shares the one namespace object, KW. */
(function (KW) {
  'use strict';

  /* The view. Every scene is composed on a 960 by 600 grid with the ground at 530. The engine
     places the knight in units of U grid pixels. The canvas is cut to the screen's own
     shape in whole device pixels, so its real edges lie outside the grid: HL, HR and HT. fit() in
     main.js sets them, and every backdrop is filled out to them. X0 and Y0 place the grid on the
     canvas, LW and LH are the canvas's size, and SC is one canvas pixel in CSS pixels. */
  const V = KW.view = { HW: 960, HH: 600, HFL: 530, U: 5, HL: 0, HR: 960, HT: 0, X0: 0, Y0: 0, LW: 960, LH: 600, SC: 1 };

  /* Everything draws into ctx: the display's canvas, or a backdrop's while that is being painted. */
  let ctx = null;
  const setCtx = c => { ctx = c; }, getCtx = () => ctx;

  function alpha(a) { ctx.globalAlpha = a; }
  /* A soft light: one smooth sprite of its colour, as strong as the three discs it replaced
     (docs/page.md, The effects). Those were discs of radius r, 0.7r and 0.42r at alpha a times 0.5,
     0.8 and 1, stacked, and glowProfile(a, d) is their opacity at a distance d of r from the middle
     with each disc's edge softened over 0.03r either side of it, so the light has no rings. The
     opacity is not proportional to a, since the stacked discs saturate as a nears 1, so each
     sprite is made for one level of a, in steps of 1/64, and a glow takes the level at or above
     its own a and draws it at the alpha that brings it down to a. The sprite is made as pixels
     with a 4 by 4 ordered dither, and drawn scaled to 1.03r, which the outer disc's softened edge
     reaches. Sprites are kept for each colour and level, the most recently drawn GLOW_KEEP of
     them, at 64 KB each: the medieval world's scenes use 62 in all their phases. glowScale(k)
     sets how strongly the glows drawn after it burn, the phase's fire outdoors, and returns the
     scale before; a glow's a is scaled before its level is found. A glow costs a pack 3 fills and
     1 glow, as before. */
  const GLOW = 128, GLOW_KEEP = 128, GLOW_LEVELS = 64, GLOW_EDGE = 0.03;
  const DISCS = [[1, .5], [.7, .8], [.42, 1]];
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const glows = new Map();
  let glowK = 1;
  /* How many glows have been drawn, and the colour and alpha of the last, for the tests
     (tests/web/sky.test.js, world-props.test.js, props.test.js). */
  const stats = { glows: 0, colour: null, a: null };
  function glowScale(k) { const was = glowK; glowK = k; return was; }
  function glowProfile(a, d) {
    let clear = 1;
    for (const [k, f] of DISCS) {
      const q = Math.max(0, Math.min(1, (d - k + GLOW_EDGE) / (2 * GLOW_EDGE)));
      clear *= 1 - a * f * (1 - q * q * (3 - 2 * q));
    }
    return 1 - clear;
  }
  // the level for an a over 0 and up to 1: its number of 64ths, and its value
  function glowLevel(a) {
    const n = Math.max(1, Math.ceil(a * GLOW_LEVELS - 1e-9));
    return [n, n / GLOW_LEVELS];
  }
  function glowSprite(c, n, level) {
    const key = c + ' ' + n, had = glows.get(key);
    if (had) { glows.delete(key); glows.set(key, had); return had; }
    const cv = document.createElement('canvas'); cv.width = GLOW; cv.height = GLOW;
    const g = cv.getContext('2d'), img = g.createImageData ? g.createImageData(GLOW, GLOW) : null;
    if (img && img.data) {
      // a hex colour, or rgb(r,g,b) as the device lamps spell theirs
      const m = /^#([0-9a-f]{6})$/i.exec(c), r = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(c);
      const rgb = m ? [parseInt(m[1], 16) >> 16 & 255, parseInt(m[1], 16) >> 8 & 255, parseInt(m[1], 16) & 255] : r ? [+r[1], +r[2], +r[3]] : [255, 255, 255];
      // the profile read along the sprite's radius, 1.03 of the glow's, once, 4 samples to a pixel,
      // and looked up for each pixel
      const T = GLOW * 2, line = new Float32Array(T + 1);
      for (let i = 0; i <= T; i++) line[i] = glowProfile(level, i / T * (1 + GLOW_EDGE));
      const px = img.data;
      for (let y = 0; y < GLOW; y++) for (let x = 0; x < GLOW; x++) {
        const u = (x + .5) / GLOW * 2 - 1, v = (y + .5) / GLOW * 2 - 1, d = Math.sqrt(u * u + v * v), p = (y * GLOW + x) * 4;
        const o = d >= 1 ? 0 : line[Math.round(d * T)];
        px[p] = rgb[0]; px[p + 1] = rgb[1]; px[p + 2] = rgb[2];
        px[p + 3] = Math.max(0, Math.min(255, Math.floor(o * 255 + (BAYER[(y & 3) * 4 + (x & 3)] + .5) / 16)));
      }
      g.putImageData(img, 0, 0);
    }
    if (glows.size >= GLOW_KEEP) glows.delete(glows.keys().next().value);
    glows.set(key, cv); return cv;
  }
  function glow(x, y, r, c, a) {
    stats.glows++; stats.colour = c; stats.a = a;
    // without a document to make the sprite in (the tests' bare sandboxes), the three discs
    if (typeof document === 'undefined') {
      ctx.fillStyle = c;
      for (const [k, f] of DISCS) { ctx.globalAlpha = a * f * glowK; ctx.beginPath(); ctx.arc(x, y, r * k, 0, 6.2832); ctx.fill(); }
      ctx.globalAlpha = 1; return;
    }
    const k = Math.min(1, a * glowK); if (!(k > 0) || !(r > 0)) return;
    const [n, level] = glowLevel(k);
    const s0 = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = true; ctx.globalAlpha = Math.min(1, k / level);
    const R = r * (1 + GLOW_EDGE);
    ctx.drawImage(glowSprite(c, n, level), x - R, y - R, R * 2, R * 2);
    ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = s0;
  }
  function hash(n) { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n = n ^ (n >>> 4); n = Math.imul(n, 0x27d4eb2d); n = n ^ (n >>> 15); return n >>> 0; }
  const lerp = (a, b, q) => a + (b - a) * q, clamp01 = q => Math.max(0, Math.min(1, q)), ease = q => 1 - (1 - q) * (1 - q);

  /* ---- The primitives ------------------------------------------------------------------------
     Shapes are filled row by row in whole pixels, and a shape's colour may be a list of
     [fraction, colour] bands across its width, which shades a curve the way its outline runs. */
  const C = { K: '#1a1524', W: '#ffffff', S0: '#f6f9fc', S1: '#d8e0ea', S2: '#aab6c6', S3: '#7d899b', S4: '#525c6e',
    R0: '#ff8676', R1: '#ff4a3d', R2: '#cc352c', R3: '#8f231d', F0: '#ffe3c4', F1: '#f6cda4', F2: '#e2ad82',
    B0: '#6f9eff', B1: '#3f74e0', B2: '#2f59b6', B3: '#213f86', G0: '#ffe28a', G1: '#ffb000', G2: '#c98600', G3: '#8f5c00',
    N0: '#b98045', N1: '#96622f', N2: '#70461f', N3: '#4c2e12' };
  const STEEL = [[.12, C.S0], [.58, C.S1], [.84, C.S2], [1, C.S3]], STEEL2 = [[.14, C.S1], [.6, C.S2], [1, C.S3]], STEEL3 = [[.2, C.S2], [.7, C.S3], [1, C.S4]];
  const GOLD = [[.3, C.G0], [.75, C.G1], [1, C.G2]], LEATHER = [[.2, C.N0], [.65, C.N1], [1, C.N2]];

  function Rh(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
  function hrow(y, x0, x1, b) {
    if (x1 < x0) return;
    if (typeof b === 'string') { ctx.fillStyle = b; ctx.fillRect(x0, y, x1 - x0 + 1, 1); return; }
    const w = x1 - x0 + 1; let p = 0;
    for (const [f, c] of b) { const e = Math.round(w * f); if (e > p) { ctx.fillStyle = c; ctx.fillRect(x0 + p, y, e - p, 1); p = e; } }
  }
  function hcol(x, y0, y1, b) {
    if (y1 < y0) return;
    if (typeof b === 'string') { ctx.fillStyle = b; ctx.fillRect(x, y0, 1, y1 - y0 + 1); return; }
    const h = y1 - y0 + 1; let p = 0;
    for (const [f, c] of b) { const e = Math.round(h * f); if (e > p) { ctx.fillStyle = c; ctx.fillRect(x, y0 + p, 1, e - p); p = e; } }
  }
  function ell(cx, cy, rx, ry, b, c0, c1) {
    cy = Math.round(cy); const n = Math.ceil(ry);
    for (let dy = -n; dy <= n; dy++) {
      const y = cy + dy; if ((c0 != null && y < c0) || (c1 != null && y > c1)) continue;
      const q = 1 - (dy * dy) / (ry * ry); if (q < 0) continue;
      const hw = rx * Math.sqrt(q); hrow(y, Math.round(cx - hw), Math.round(cx + hw), b);
    }
  }
  function rrect(x, y, w, h, r, b, c0, c1) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h); r = Math.min(r, w / 2, h / 2);
    for (let j = 0; j < h; j++) {
      const yy = y + j; if ((c0 != null && yy < c0) || (c1 != null && yy > c1)) continue;
      const d = j < r ? r - j - .5 : j >= h - r ? j - (h - r) + .5 : 0, ins = d > 0 ? r - Math.sqrt(Math.max(0, r * r - d * d)) : 0;
      hrow(yy, Math.round(x + ins), Math.round(x + w - 1 - ins), b);
    }
  }
  /* A convex polygon, filled by rows, or by columns when the bands should run along a level shape. */
  function poly(pts, b, cols) {
    const A = cols ? 0 : 1, B = cols ? 1 : 0; let mn = 1e9, mx = -1e9;
    for (const p of pts) { mn = Math.min(mn, p[A]); mx = Math.max(mx, p[A]); }
    for (let v = Math.ceil(mn); v <= Math.floor(mx); v++) {
      let lo = 1e9, hi = -1e9;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], q = pts[(i + 1) % pts.length], a = p[A], c = q[A];
        if ((a <= v && c >= v) || (c <= v && a >= v)) {
          if (a === c) { lo = Math.min(lo, p[B], q[B]); hi = Math.max(hi, p[B], q[B]); }
          else { const w = p[B] + (q[B] - p[B]) * (v - a) / (c - a); lo = Math.min(lo, w); hi = Math.max(hi, w); }
        }
      }
      if (hi >= lo) { if (cols) hcol(v, Math.round(lo), Math.round(hi), b); else hrow(v, Math.round(lo), Math.round(hi), b); }
    }
  }
  function strip(x0, y0, x1, y1, hw0, hw1, b) {
    const dx = x1 - x0, dy = y1 - y0, n = Math.hypot(dx, dy) || 1, px = -dy / n, py = dx / n;
    poly([[x0 - px * hw0, y0 - py * hw0], [x1 - px * hw1, y1 - py * hw1], [x1 + px * hw1, y1 + py * hw1], [x0 + px * hw0, y0 + py * hw0]], b, Math.abs(dx) > Math.abs(dy));
  }
  /* A rectangle shaded in bands from top to bottom, for beams, shelves and ledges. */
  function Rv(x, y, w, h, b) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    if (typeof b === 'string') { ctx.fillStyle = b; ctx.fillRect(x, y, w, h); return; }
    let p = 0; for (const [f, c] of b) { const e = Math.round(h * f); if (e > p) { ctx.fillStyle = c; ctx.fillRect(x, y + p, w, e - p); p = e; } }
  }
  /* A shape given pixel by pixel: f(i, j) returns the colour at (x + i, y + j), or null for clear.
     Each pixel is painted once, so a shape drawn at partial alpha shows no seams where its parts
     overlap. */
  function pix(x, y, w, h, f) {
    x = Math.round(x); y = Math.round(y);
    for (let j = 0; j < h; j++) {
      let run = null, i0 = 0;
      for (let i = 0; i <= w; i++) {
        const c = i < w ? f(i, j) : null;
        if (c !== run) { if (run) { ctx.fillStyle = run; ctx.fillRect(x + i0, y + j, i - i0, 1); } run = c; i0 = i; }
      }
    }
  }
  const hsh = (a, b) => hash(Math.round(a) * 7919 + b * 104729 + 13);
  function dith(x, y, w, h, c) { ctx.fillStyle = c; x = Math.round(x); y = Math.round(y); for (let j = 0; j < h; j += 2) for (let i = (j / 2 % 2) * 2; i < w; i += 4) ctx.fillRect(x + i, y + j, 2, 2); }

  /* The tally's figures (docs/scenes.md, The tally): a 5 by 7 font of the seventeen glyphs the purse
     and its rate need, digits, comma, point, k, M, plus, slash and h, each a row of five bits a line.
     The zero is open, with nothing inside it and its corners filled, so that from across a room it
     reads as a ring and an 8 as two. A glyph is drawn as its runs, [row, first column, length], one
     fillRect a run, at k times its size with a gap of one pixel (k at that size) between glyphs; a
     character the font lacks is a space. */
  const FONT = Object.freeze({
    '0': ['01110', '11011', '10001', '10001', '10001', '11011', '01110'],
    '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
    '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
    '3': ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
    '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
    '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
    '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
    '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
    '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
    '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
    ',': ['00000', '00000', '00000', '00000', '00110', '00010', '00100'],
    '.': ['00000', '00000', '00000', '00000', '00000', '00110', '00110'],
    'k': ['10000', '10000', '10010', '10100', '11000', '10100', '10010'],
    'M': ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
    '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
    '/': ['00000', '00001', '00010', '00100', '01000', '10000', '00000'],
    'h': ['10000', '10000', '10110', '11001', '10001', '10001', '10001']
  });
  const RUNS = {};
  for (const ch of Object.keys(FONT)) {
    const out = [];
    FONT[ch].forEach((r, j) => { for (let i = 0; i < 5;) { if (r[i] !== '1') { i++; continue; } let n = 1; while (i + n < 5 && r[i + n] === '1') n++; out.push(Object.freeze([j, i, n])); i += n; } });
    RUNS[ch] = Object.freeze(out);
  }
  Object.freeze(RUNS);
  /* The width of s drawn at k times: six pixels a glyph, the last one's gap left off. */
  const textW = (s, k) => (s.length ? s.length * 6 * k - k : 0);
  /* Draws s at k times from (x, y), its top left, in the colour c, and returns how many fillRects
     it took. */
  function text(s, x, y, k, c) {
    let cx = Math.round(x), n = 0;
    for (const ch of String(s)) {
      for (const [j, i, w] of RUNS[ch] || []) { Rh(cx + i * k, y + j * k, w * k, k, c); n++; }
      cx += 6 * k;
    }
    return n;
  }
  const font = Object.freeze({ FONT, RUNS, textW, text, h: 7 });

  KW.draw = { C, STEEL, STEEL2, STEEL3, GOLD, LEATHER, setCtx, getCtx,
    alpha, glow, glowScale, glowProfile, stats, hash, lerp, clamp01, ease, Rh, Rv, hrow, hcol, ell, rrect, poly, strip, pix, hsh, dith, font };
  KW.scenes = KW.scenes || {};
})(window.KW = window.KW || {});
