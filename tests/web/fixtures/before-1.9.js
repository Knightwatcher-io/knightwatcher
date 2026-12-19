/* The medieval world's pack as it would be without what formats 1.9 to 1.11 added, for the tests that
   hold an older format to its rules by a pack made from the shipped one. off11(p) takes the upgrades
   off the pack p (1.11): the section, its entry in provides, every layer that waits on one, the stamps
   only those layers use, the yard's still layer split after its sky joined again, and each scene an
   upgrade opens, the tavern, with its line in each season's layout and the pet's spot there, and
   returns it.
   off(p) takes those off too, and the seasons' lent decorations, their palette set, the lent places and
   the preset's seasons (1.10), and the creatures, the stages, the trophies with their places and the
   lectern (1.9), and returns it; before19(text) is a pack file's text with them taken off, at format
   1.8. The scenes, the decorations that hang in them, the tally and the rest stay as the pack has them. */
'use strict';
/* The stamps the shipped pack's upgrades use and nothing else does. */
const UPGRADE_STAMPS = ['stake'];
function off11(p) {
  if (!p.upgrades) return p;
  // a scene that is bought, wherever it is named
  for (const n of Object.values(p.upgrades).filter(u => u.opens).map(u => u.scene)) {
    delete p.scenes[n];
    for (const w of Object.values(p.worlds || {})) for (const o of Object.values(w.seasons || {})) delete o.layout[n];
    for (const m of Object.values(p.cast || {})) if (m.spots) delete m.spots[n];
  }
  delete p.upgrades;
  p.provides = p.provides.filter(k => k !== 'upgrades');
  const waits = l => (l.when || []).some(w => w.replace(/^!/, '').startsWith('own:'));
  for (const s of Object.values(p.scenes || {})) {
    for (const k of ['still', 'moving', 'over']) if (s[k]) s[k] = s[k].filter(l => !waits(l));
    // a layer that holds the sky mark alone, split from the one after it for the upgrades between
    const [a, b] = s.still || [];
    if (a && b && Object.keys(a).join() === 'shapes' && a.shapes.length === 1 && a.shapes[0].k === 'sky' && !b.when) s.still.splice(0, 2, Object.assign({}, b, { shapes: a.shapes.concat(b.shapes) }));
  }
  for (const n of UPGRADE_STAMPS) delete p.stamps[n];
  return p;
}
function off(p) {
  const drop = (o, out) => { for (const k of Object.keys(o || {})) if (out(o[k])) delete o[k]; };
  off11(p);
  // what format 1.10 added: the lent decorations, their palette set, the lent places and the seasons
  drop(p.decorations, d => d.lent);
  if (p.palettes) delete p.palettes.season;
  for (const w of Object.values(p.worlds || {})) delete w.seasons;
  for (const s of Object.values(p.scenes || {})) drop(s.decor, pl => pl.lent);
  drop(p.cast, m => m.role === 'creature');
  drop(p.decorations, d => 'milestone' in d);
  for (const s of Object.values(p.scenes || {})) {
    delete s.stages;
    if (s.realm) delete s.realm.lectern;
    drop(s.decor, pl => pl.kind === 'trophy');
  }
  for (const set of Object.values(p.props || {})) delete set.lectern;
  return p;
}
function before19(text) {
  const env = JSON.parse(text);
  off(env.pack).format = [1, 8];
  return JSON.stringify(env);
}
module.exports = { off, off11, before19 };
