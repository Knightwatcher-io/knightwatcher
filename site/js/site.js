/* Knightwatcher's website: the night sky over each page, and the live demo's frame on the home
   page. No request leaves the site. site/README.md describes the site. */
'use strict';

/* The night sky, drawn in big pixels: the battlement's banded sky, seeded stars, a crescent moon,
   two ridges and a far tower with one lit window. It is redrawn when the width changes. */
(function () {
  const cv = document.getElementById('skycv');
  if (!cv) return;
  const g = cv.getContext('2d');
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  let lastW = 0;
  function draw() {
    const r = cv.getBoundingClientRect(); if (!r.width) return;
    const P = r.width < 640 ? 2 : 3, W = Math.ceil(r.width / P), H = Math.ceil(r.height / P);
    if (W === lastW && cv.height === H) return; lastW = W;
    cv.width = W; cv.height = H;
    const bands = ['#010207', '#03050e', '#060a19', '#0a1024'];
    bands.forEach((c, i) => { g.fillStyle = c; g.fillRect(0, Math.floor(H * i / 4), W, Math.ceil(H / 4) + 1); });
    const R = rng(7), n = Math.round(W * H / 170);
    for (let i = 0; i < n; i++) {
      const x = Math.floor(R() * W), y = Math.floor(R() * H * .8), b = R();
      g.fillStyle = b > .85 ? '#ffffff' : b > .5 ? '#c9d3ea' : '#59627d';
      g.fillRect(x, y, 1, 1);
      if (b > .965) { g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(x - 1, y, 1, 1); g.fillRect(x + 1, y, 1, 1); g.fillRect(x, y - 1, 1, 1); g.fillRect(x, y + 1, 1, 1); }
    }
    // the moon, a crescent cut by a second disc
    const mx = Math.round(W * (W < 260 ? .84 : .82)), my = Math.round(H * (W < 260 ? .26 : .42)), mr = W < 260 ? 9 : 12;
    for (let y = -mr; y <= mr; y++) for (let x = -mr; x <= mr; x++) {
      const d = Math.hypot(x, y); if (d > mr) continue;
      if (Math.hypot(x - mr * .45, y + mr * .35) < mr * .92) continue;
      g.fillStyle = d < mr * .55 ? '#fffbe0' : d < mr * .85 ? '#fff3a0' : '#e2d17a'; g.fillRect(mx + x, my + y, 1, 1);
    }
    // two ridges, the far one darker
    [[11, '#060916', .3, 34], [23, '#0a0e1f', .18, 22]].forEach(([seed, col, amp, step]) => {
      const Q = rng(seed); g.fillStyle = col; let h = H * amp * .6;
      for (let x = 0; x < W; x += 2) {
        if (x % step === 0) h = Math.max(4, Math.min(H * amp, h + (Q() - .5) * H * amp * .9));
        g.fillRect(x, Math.floor(H - h), 2, Math.ceil(h));
      }
    });
    // a far tower, left of middle, with a lit window
    const tx = Math.round(W * .16), th = Math.round(H * .34), tw = W < 260 ? 10 : 14;
    g.fillStyle = '#0a0e1f'; g.fillRect(tx, H - th, tw, th);
    for (let i = 0; i < 3; i++) g.fillRect(tx + i * Math.round(tw / 2.4), H - th - 3, Math.round(tw / 4), 3);
    g.fillStyle = '#f7b733'; g.fillRect(tx + Math.round(tw / 2) - 1, H - th + 6, 2, 3);
  }
  draw();
  addEventListener('resize', draw);
})();

/* The demo's frame: the display's page, /demo/?demo, drawn at 1280 by 800 and scaled to the
   frame's width, so it keeps its own layout at every size and is letterboxed on an upright phone.
   Full screen puts the frame itself in full screen. Open the settings sets the frame's hash to one
   with set=knight, and Your devices to one with bar=dev, or bar=0 again, which the page's own
   listeners take up without a reload (docs/display.md): the settings screen opens, or the review
   bar shows its Devices row alone, or hides.
   In a small window or under a finger the settings cannot be used at the frame's scale, so while
   they are open, by the button or by a press and hold on the demo, the frame covers the window at
   its own size (.over in site.css), and goes back as they close. A window that becomes small with
   the settings open is covered then, and once covered the frame stays so until they close. The
   page behind it is inert while it covers, focus moves into the frame, and as the settings close
   after the button opened them focus goes back to the button. */
(function () {
  const screen = document.getElementById('screen'), frame = document.getElementById('demoframe');
  if (!screen || !frame) return;
  function fit() { frame.style.transform = 'scale(' + (screen.clientWidth / 1280) + ')'; }
  fit();
  if (window.ResizeObserver) new ResizeObserver(fit).observe(screen); else addEventListener('resize', fit);

  const CRAMPED = '(max-width: 900px), (max-height: 500px), (pointer: coarse)';
  const cramped = matchMedia(CRAMPED);
  let settings = null;   // the settings screen's element in the frame's own document
  let was = false;       // whether the settings were open when cover() last ran
  let opener = null;     // the button that opened them, to give focus back to as they close
  let sheltered = [];    // what cover() made inert, and no other element
  /* While the frame covers the window the page behind it cannot be reached: everything outside
     the frame and its ancestors, the siblings of each on the way up to the body, is inert, except
     what was inert already, which is left as it was. */
  function shelter(on) {
    if (!on) { for (const el of sheltered) el.removeAttribute('inert'); sheltered = []; return; }
    if (sheltered.length) return;
    for (let node = frame; node && node.parentNode && node !== document.body; node = node.parentNode) {
      for (const el of node.parentNode.children) {
        if (el !== node && !el.hasAttribute('inert')) { el.setAttribute('inert', ''); sheltered.push(el); }
      }
    }
  }
  function cover() {
    const open = !!settings && !settings.hidden, over = frame.classList.contains('over');
    const on = open && (over || cramped.matches);
    frame.classList.toggle('over', on);
    document.documentElement.classList.toggle('covered', on);
    shelter(on);
    if (on && !over) frame.focus();
    if (was && !open && opener) opener.focus();
    if (!open) opener = null;
    was = open;
  }
  // a window narrowed or turned with the settings open is covered then, not at the next open
  if (cramped.addEventListener) cramped.addEventListener('change', cover); else if (cramped.addListener) cramped.addListener(cover);
  /* Watches the settings of the page in the frame. The page reloads itself as its settings close
     after a change, so it is looked up again at each load. */
  const watch = window.MutationObserver ? new MutationObserver(cover) : null;
  function meet() {
    try { settings = frame.contentDocument.getElementById('kws'); } catch (e) { settings = null; }
    if (watch) { watch.disconnect(); if (settings) watch.observe(settings, { attributes: true, attributeFilter: ['hidden'] }); }
    cover();
  }
  frame.addEventListener('load', meet);
  meet();

  document.getElementById('b-full').addEventListener('click', () => {
    const f = frame.requestFullscreen || frame.webkitRequestFullscreen;
    if (f) { const p = f.call(frame); if (p && p.catch) p.catch(() => {}); }
  });

  /* The frame's window, whose address can be read and set since the frame is the site's own; null
     for a frame that cannot be reached, and the button then does nothing. setHash sets one key of
     its hash, keeping the rest. */
  function frameHash() {
    try { const w = frame.contentWindow; return typeof w.location.hash === 'string' ? w : null; } catch (e) { return null; }
  }
  function setHash(w, key, value) {
    const rest = w.location.hash.slice(1).split('&').filter(kv => kv && !kv.startsWith(key + '='));
    w.location.hash = rest.concat(key + '=' + value).join('&');
  }

  const set = document.getElementById('b-set');
  set.addEventListener('click', () => {
    const w = frameHash();
    if (!w) return;
    opener = set;
    setHash(w, 'set', 'knight');
    frame.focus();
  });

  // Your devices shows the review bar's Devices row alone, and a second press hides it again; the
  // button reads the frame's own hash each time, since the demo may have changed its bar since
  const dev = document.getElementById('b-dev');
  dev.addEventListener('click', () => {
    const w = frameHash();
    if (!w) return;
    const open = !/[#&]bar=dev(&|$)/.test(w.location.hash);
    setHash(w, 'bar', open ? 'dev' : '0');
    dev.setAttribute('aria-pressed', String(open));
  });
})();
