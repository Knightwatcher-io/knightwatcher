// A pack of format 1.11 with upgrades, for the tests: the shipped medieval world's pack with its own
// upgrades taken off, at format 1.10 (SHIPPED), made a pack of 1.11 in memory by additions invented here. Five upgrades: a banner over the
// battlement, a palisade and then a stone wall rising behind the yard's wall, a canopy over the house's
// bed, and a tavern, a sixth quiet scene that is bought, here the camp drawn again under another name.
// The yard's one still layer is split after its sky, as the plan for the palisade has it, with the two
// walls' layers between; the others are painted over what is there. tests/web/format-1.11.test.js
// checks a pack of 1.11 from the same additions.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const SIGN = require('../../../tools/sign-pack.js');
const { off11 } = require('./before-1.9.js');

/* The shipped pack's text, unsigned, as it was at format 1.10: its own upgrades, the shipped pack's 1.11
   additions, taken off (before-1.9.js), so that the additions here are the only ones. */
const SHIPPED = (() => {
  const env = JSON.parse(SIGN.withoutSig(fs.readFileSync(path.join(__dirname, '../../../web/packs/medieval.pack.json'), 'utf8')));
  off11(env.pack).format = [1, 10];
  return JSON.stringify(env);
})();
const plain = v => JSON.parse(JSON.stringify(v));
const rect = (x, y, w, h, fill) => ({ k: 'rect', p: [x, y], w, h, fill: fill || '@base.k' });

/* The upgrades, in the order of their prices. */
const UPGRADES = {
  'home.palisade': { name: 'Palisade', scene: 'yard', price: 800, view: [300, 110, 420, 280] },
  'home.flag': { name: 'Great banner', scene: 'battlement', price: 1500, view: [300, 0, 360, 240] },
  'home.canopy': { name: 'Four-poster', scene: 'house', price: 2500, view: [60, 200, 360, 240] },
  'home.stonewall': { name: 'Stone wall', scene: 'yard', price: 4000, view: [300, 60, 480, 320], after: 'home.palisade' },
  'home.tavern': { name: 'Tavern', scene: 'tavern', price: 12000, view: [0, 0, 900, 600], opens: true }
};

function additions(p) {
  p.format = [1, 11];
  p.provides.push('upgrades');
  p.upgrades = plain(UPGRADES);
  // the tavern: the camp under another name, in no preset's lists
  p.scenes.tavern = Object.assign(plain(p.scenes.camp), { name: 'Tavern' });
  // the yard's still layer split after its sky, with the palisade, while the wall is not owned, and the
  // wall between
  const yard = p.scenes.yard, first = yard.still[0];
  yard.still.splice(0, 1, { shapes: first.shapes.slice(0, 1) },
    { when: ['own:home.palisade', '!own:home.stonewall'], shapes: [rect(300, 150, 420, 40, '@base.g1')] },
    { when: ['own:home.stonewall'], shapes: [rect(300, 120, 480, 70, '@base.g2')] },
    { shapes: first.shapes.slice(1) });
  // the banner over the battlement, the canopy over the house's bed, each painted over the rest
  p.scenes.battlement.moving.push({ when: ['own:home.flag'], shapes: [rect(470, 20, 4, 120), rect(474, 24, 60, 40, '@base.g2')] });
  p.scenes.house.moving.push({ when: ['own:home.canopy', '!tv'], shapes: [rect(80, 330, 8, 150), rect(80, 330, 300, 12, '@base.g1')] });
}
/* The pack's text, unsigned, with the additions, and edit(pack) after them when given. */
function upgradePack(edit) {
  const env = JSON.parse(SHIPPED);
  additions(env.pack);
  if (edit) edit(env.pack);
  return JSON.stringify(env);
}

module.exports = { SHIPPED, UPGRADES, rect, additions, upgradePack };
