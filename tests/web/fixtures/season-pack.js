// A pack of format 1.10 with a season, for the tests: the shipped medieval world's pack, of format 1.9,
// made a pack of 1.10 in memory by additions invented here. A still wreath and candles whose flames
// move, the shipped candlestick lent and named again; a still lent place and an open one on the
// battlement and a still one in the camp; and Midwinter's layout, the wreath in two scenes and the
// candles in a lent place and in a decoration place. tests/web/format-1.10.test.js checks a pack of
// 1.10 from the same additions, and tests/web/world-seasons.test.js lays its season on the page.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const SIGN = require('../../../tools/sign-pack.js');

const SHIPPED = SIGN.withoutSig(fs.readFileSync(path.join(__dirname, '../../../web/packs/medieval.pack.json'), 'utf8'));
const plain = v => JSON.parse(JSON.stringify(v));
const rect = (x, y, w, h, fill) => ({ k: 'rect', p: [x, y], w, h, fill: fill || '@base.k' });

// a still wreath, and candles whose flames move: the shipped candlestick, lent and named again
const wreath = more => Object.assign({ name: 'Holly wreath', fits: ['hang'], box: [64, 72], lent: true, shapes: [rect(-30, 4, 60, 60, '@base.g2'), rect(-2, 0, 4, 8)] }, more);
const place = (kind, x, y, w, h, still) => Object.assign({ kind, x, y, w, h, lent: true }, still ? { still: true } : {});

function additions(p) {
  p.format = [1, 10];
  p.decorations['season.wreath'] = wreath();
  p.decorations['season.candles'] = Object.assign(plain(p.decorations.candle), { name: 'Midwinter candles', lent: true });
  // a still lent place and an open one on the battlement, and a still one in the camp
  Object.assign(p.scenes.battlement.decor, { season1: place('hang', 160, 417, 64, 72, true), season2: place('surface', 880, 464, 48, 48) });
  p.scenes.camp.decor.season1 = place('hang', 200, 386, 64, 84, true);
  // the wreath in two scenes, and the candles in a lent place and in a decoration place
  p.worlds['world.medieval'].seasons = { midwinter: { layout: {
    battlement: { season1: 'season.wreath', season2: 'season.candles', decor1: 'season.candles' },
    camp: { season1: 'season.wreath' } } } };
}
/* The pack's text, unsigned, with the additions, and edit(pack) after them when given. */
function seasonPack(edit) {
  const env = JSON.parse(SHIPPED);
  additions(env.pack);
  if (edit) edit(env.pack);
  return JSON.stringify(env);
}

module.exports = { SHIPPED, rect, wreath, place, additions, seasonPack };
