/* The medieval world's pack as it would be without what formats 1.9 and 1.10 added, for the tests that
   hold an older format to its rules by a pack made from the shipped one. off(p) takes the seasons' lent
   decorations, their palette set, the lent places and the preset's seasons (1.10), and the creatures,
   the stages, the trophies with their places and the lectern (1.9) off the pack p and returns it;
   before19(text) is a pack file's text with them taken off, at format 1.8. The scenes, the decorations that hang in
   them, the tally and the rest stay as the pack has them. */
'use strict';
function off(p) {
  const drop = (o, out) => { for (const k of Object.keys(o || {})) if (out(o[k])) delete o[k]; };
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
module.exports = { off, before19 };
