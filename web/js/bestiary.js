/* Knightwatcher: the Bestiary tab of the settings screen's Realm entry, and the trophy wall's view
   (docs/display.md, The bestiary and The trophy wall). js/settings.js calls both with its own
   helpers; the first does nothing but build elements, and the second only works out numbers.

   What the tab says of a creature and of a milestone is here, in the page's own words. The names of
   the foe and the pest are those of the members the household has chosen, a world that stages a
   creature of its own names it, and a trophy's own name is its pack's. */
(function (KW) {
  'use strict';
  const GREY = '#69748a', SIZE = 120;

  /* Each creature, by its id in KW.state.CREATURES: says, what its visit means; hint, shown until it
     is met; stage, the condition it plays in a scene, for the four that do; needs, the milestone whose
     reach says whether it can come at all; and count, the word after the number of times, for one that
     is not counted in visits. */
  const CREATURES = Object.freeze({
    goblin: { name: 'Goblin', says: 'Someone banned after failed logins.', hint: 'Small, and fond of doors that are not its own.', needs: 'goblin.1' },
    fly: { name: 'Fly', says: 'An advert blocked.', hint: 'A faint buzzing, wherever people browse.', needs: 'flies.1m', count: 'blocked' },
    rat: { name: 'Rats', says: 'A disk nearly full. More come as it fills.', hint: 'Something waits for the stores to overflow.', needs: 'rats.1', stage: 'disk_full' },
    ghost: { name: 'Ghost', says: 'A container unhealthy, failed or stuck restarting.', hint: 'It comes back, and back, and never quite wakes.', needs: 'ghost.1', stage: 'container_unhealthy' },
    troll: { name: 'Troll', says: 'An attack: a flood of failed logins.', hint: 'Something heavy is said to live beyond the wall.', needs: 'troll.1', stage: 'attack' },
    crow: { name: 'Crow', says: 'The internet down.', hint: 'It likes the look of the long rope.', needs: 'crow.1', stage: 'wan_down' }
  });
  const BAN = 'No ban list is read, so no ', SEC = ' (see [sources.security]).';
  const NO_BACKUP = 'No backup is read, so none is counted (see [sources.backup]).';
  /* Each milestone: what, its name; unit, what its count counts; first, the line of one that comes
     with a first time; more, a second line; and out, why it cannot come with the settings in use. */
  const VISIT = 'Comes with the first visit.';
  const MILESTONES = Object.freeze({
    'goblin.1': { what: 'The first goblin', first: VISIT, out: BAN + 'goblins come' + SEC },
    'stream.1': { what: 'The first stream', first: 'Comes with the first stream.', out: 'No media server is read, so no streams start (see [sources.streams]).' },
    'rats.1': { what: 'The first rats', first: VISIT, out: 'No disk is read, so no rats come (see [sources.host]).' },
    'ghost.1': { what: 'The first ghost', first: VISIT, out: 'No containers are read, so no ghost comes (see [sources.containers]).' },
    'troll.1': { what: 'The first troll', first: VISIT, out: BAN + 'troll comes' + SEC },
    'crow.1': { what: 'The first crow', first: VISIT, out: 'The internet is not watched, so no crow comes (see [sources.wan]).' },
    'goblin.100': { what: 'The 100th goblin', unit: 'goblins', out: BAN + 'goblins come' + SEC },
    'flies.1m': { what: 'A million flies', unit: 'flies', out: 'No ad blocker is read, so no flies come (see [sources.adblock]).' },
    'crates.1000': { what: 'The 1,000th crate', unit: 'crates', out: 'No library is read, so no crates come (see [sources.sonarr], [sources.radarr], [sources.lidarr] or [sources.imports]).' },
    'backups.500': { what: 'The 500th backup', unit: 'backups', out: NO_BACKUP },
    'backups.year': { what: 'A year without a failed backup', unit: 'days', more: 'Never once overdue.', out: NO_BACKUP },
    'watch.100': { what: '100 days on watch without a gap', unit: 'days' },
    'calm.month': { what: 'A month with no critical condition', unit: 'days', out: 'Nothing that could turn critical is read, so a calm month cannot be told (see [sources.wan] or [sources.security]).' }
  });
  const WORDS = Object.freeze({
    scope: 'Met and earned by the household, in every world.',
    old: 'The collector does not keep a bestiary yet; update it to the release with the bestiary.',
    unmet: 'Not met yet',
    none: 'None yet. The first will hang itself in the house, beside the sword.',
    noneElse: 'None yet. The first will hang itself.',
    noWall: ' This world has no wall to hang them on.',
    // the trophy wall's lines, in the Decorate page's line
    up: now => now + ' is on the wall.',
    swapped: (now, was) => now + ' is on the wall. ' + was + ' is in the stores.',
    changed: (a, b) => a + ' and ' + lower(b) + ' have changed places.',
    away: was => was + ' is in the stores.',
    chosen: name => name + ': tap a place to hang it, or drag it there.',
    picked: (name, stores) => name + (stores ? ': tap another place, or one below to swap.' : ': tap another place, or put it away.'),
    earned: n => (n === 1 ? 'The first trophy earned is up again.' : 'The first ' + (['', '', 'two', 'three', 'four', 'five', 'six'][n] || n) + ' earned are up again.'),
    earnedSame: 'The wall is already as earned.',
    empty: 'Every trophy earned is up. Drag one off the wall to put it away.',
    nothing: 'No trophy yet. The first will hang itself here.'
  });
  const lower = s => s.charAt(0).toLowerCase() + s.slice(1);
  const comma = n => Math.round(n).toLocaleString('en-GB');
  /* A moment, as the display's own date: 14 March 2026. */
  const dateOf = iso => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

  /* What the tab shows of the realm R (KW.state.realmOf's form, with a bestiary): { met, of,
     creatures, won, ahead }. api: trophy(id), the long name of a milestone's trophy or null;
     decOf(long), its decoration; hung, the long names on the wall; foe and critter, the names of the
     two chosen; and own(id), the creature the world in use stages of its own, or null.
     creatures is { id, met, name, says, seen, count, out }; won, newest first, { id, long, what, more,
     name, date, up }; and ahead, in the milestones' own order, { id, long, what, more, of, have,
     line, out }. */
  function model(R, api) {
    const b = R.bestiary, ids = KW.state.CREATURES.filter(id => CREATURES[id]), met = new Map(b.met.map(e => [e.id, e]));
    const ahead = new Map(b.ahead.map(m => [m.id, m])), order = KW.pack.MILESTONES.filter(id => MILESTONES[id]);
    const outOf = id => { const m = ahead.get(id); return m && m.reach === false ? MILESTONES[id].out || '' : ''; };
    const nameOf = id => { if (id === 'goblin') return api.foe; if (id === 'fly') return api.critter; const own = api.own(id); return own ? own.name : CREATURES[id].name; };
    const trophy = id => { const long = api.trophy(id), dec = long ? api.decOf(long) : null; return { long: dec ? long : null, name: dec ? dec.name : '' }; };
    return {
      met: ids.filter(id => met.has(id)).length, of: ids.length, most: order.length,
      creatures: ids.map(id => {
        const c = CREATURES[id], e = met.get(id);
        if (!e) { const out = outOf(c.needs); return { id, met: false, name: WORDS.unmet, says: out || c.hint, out: !!out }; }
        return { id, met: true, name: nameOf(id), says: c.says, seen: 'First seen ' + dateOf(e.first), count: comma(e.count) + ' ' + (c.count || (e.count === 1 ? 'visit' : 'visits')), out: false };
      }),
      won: R.trophies.filter(m => MILESTONES[m.id]).slice().reverse().map(m => {
        const t = trophy(m.id);
        return { id: m.id, long: t.long, what: MILESTONES[m.id].what, more: MILESTONES[m.id].more || '', name: t.name, date: dateOf(m.at), up: api.up(m.id) };
      }),
      ahead: order.filter(id => ahead.has(id)).map(id => {
        const m = ahead.get(id), w = MILESTONES[id], out = outOf(id), have = Math.max(0, Math.min(m.have, m.of));
        return { id, long: trophy(id).long, what: w.what, more: w.more || '', of: m.of, have, out: !!out, line: out || (m.of > 1 ? comma(have) + ' of ' + comma(m.of) + ' ' + (w.unit || '') : w.first || VISIT) };
      })
    };
  }

  /* ---- The pictures ------------------------------------------------------------------------------- */
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  /* Everything painted in c, in one colour. */
  function shade(c, colour) { const g = c.getContext('2d'); g.globalCompositeOperation = 'source-in'; g.fillStyle = colour; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'source-over'; return c; }
  /* The players of the scenes of the pack pack for the condition cond, the first scene's that stages
     it: kw.medieval's scenes have short names and every other pack's its own name before them. */
  function players(pack, cond) {
    for (const n of Object.keys(KW.scenes)) {
      if (pack === 'kw.medieval' ? n.indexOf('/') >= 0 : n.indexOf(pack + '/') !== 0) continue;
      const g = KW.scenes[n].stages;
      if (g && Object.prototype.hasOwnProperty.call(g, cond)) return g[cond].players;
    }
    return [];
  }
  /* The creature the pack pack stages of its own for the creature id, { name, creature, pose }, its
     first player in the first pose of its loop, or null: none for kw.medieval, whose are the page's. */
  function ownOf(pack, id) {
    const c = CREATURES[id], p = c && c.stage && pack !== 'kw.medieval' ? players(pack, c.stage)[0] : null;
    return p ? { name: p.creature.name || c.name, creature: p.creature, pose: p.loop.keys[0].pose[0] } : null;
  }
  /* A creature's picture, 120 by 120, or null where nothing draws it: the foe and the pest as the cast
     page has them, a world's own whole and as large as fits, and the medieval four in poses chosen for
     the card. Unmet it is a silhouette, the ghost's with its eyes left open and the crow's without the
     rope it sits on, so that each still has a shape of its own. */
  function portrait(id, api, unmet) {
    const c = canvas(SIZE, SIZE), g = c.getContext('2d'), own = api.own(id);
    if (id === 'goblin') { g.imageSmoothingQuality = 'high'; g.drawImage(api.foePicture, 0, 84, 168, 168, 1, 0, 118, 118); }
    else if (id === 'fly') { g.imageSmoothingEnabled = false; g.drawImage(api.critterPicture, 0, 15, 120, 90); }
    else if (own) {
      const [w, h] = own.creature.size, k = Math.min(SIZE / w, SIZE / h);
      g.imageSmoothingEnabled = k < 1; g.imageSmoothingQuality = 'high';
      g.drawImage(own.creature.pose(own.pose), (SIZE - w * k) / 2, (SIZE - h * k) / 2, w * k, h * k);
    } else {
      const p = players('kw.medieval', CREATURES[id].stage).find(q => q.who === 'creature.' + id), C = p ? p.creature : null;
      if (!C) return null;
      const put = (pose, x, y) => g.drawImage(C.pose(pose), x - C.anchor[0], y - C.anchor[1]);
      if (id === 'rat') { put('nib0', 78, 70); put('sniff', 52, 108); }
      else if (id === 'ghost') { g.setTransform(0.94, 0, 0, 0.94, 0, 0); put('drift0', 56, 122); g.setTransform(1, 0, 0, 1, 0, 0); }
      else if (id === 'troll') put('up', 50, 216);
      else {
        if (!unmet) { g.fillStyle = KW.draw.C.K; g.fillRect(28, 0, 10, 104); g.fillStyle = '#c99a5b'; g.fillRect(30, 0, 6, 102); }
        put('perch', 33, 72);
      }
    }
    if (unmet) {
      shade(c, GREY);
      if (id === 'ghost' && !own) { g.fillStyle = '#0e0b13'; for (const x of [41, 62]) { g.beginPath(); g.ellipse(x, 62, 5, 8, 0, 0, 7); g.fill(); } }
    }
    return c;
  }

  /* ---- The tab ------------------------------------------------------------------------------------
     Built into list from the realm R. api is model's and portrait's, with: el(tag, class, text); kept(
     key, make), which keeps a picture until the look changes; drawnItem(long, most), a decoration in
     a canvas; lectern(canvas), which draws the lectern into one 62 by 108 and says whether there is
     one; canHang, whether the world in use has a wall for the trophies; and wall(long or null), which
     opens the trophy wall with that trophy in hand, or none. */
  function build(list, R, api) {
    const { el } = api;
    if (!R || !R.bestiary) { list.appendChild(el('p', 'kws-line', R && R.problem ? R.problem : WORDS.old)); return; }
    const M = model(R, api), chipOf = (cls, pic) => { const c = el('span', cls); c.setAttribute('aria-hidden', 'true'); if (pic) c.appendChild(pic); return c; };
    const button = (text, focus, label, fn) => { const b = el('button', 'kws-btn krl-place', text); b.type = 'button'; b.dataset.focus = 'bs|' + focus; if (label) b.setAttribute('aria-label', label); b.addEventListener('click', fn); return b; };

    const top = el('div', 'krl-purse kbs-top'), figs = el('div', 'krl-figs'), book = canvas(62, 108), up = M.won.filter(m => m.up).length;
    if (api.lectern(book)) { book.className = 'kbs-book'; top.appendChild(book); }
    figs.appendChild(el('div', 'krl-total kbs-total', M.met + ' of ' + M.of + ' creatures met'));
    figs.appendChild(el('div', 'krl-saving', M.won.length + ' of ' + M.most + ' trophies earned' + (!M.won.length ? '.' : api.canHang ? ', ' + up + ' on the wall.' : '.' + WORDS.noWall)));
    top.appendChild(figs);
    if (api.canHang) { const b = button('TROPHY WALL', 'wall', '', () => api.wall(null)); b.classList.add('kbs-wallbtn'); top.appendChild(b); }
    list.appendChild(top);

    list.appendChild(el('p', 'krl-h', 'The creatures'));
    const grid = el('div', 'kbs-grid');
    for (const c of M.creatures) {
      const row = el('div', 'krl-item own kbs-entry' + (c.met ? '' : ' unmet') + (c.out ? ' out' : '')), info = el('div', 'krl-info');
      info.append(el('div', 'name', c.name), el('div', 'kbs-says', c.says));
      if (c.met) info.append(el('div', 'kbs-seen', c.seen), el('div', 'kbs-count', c.count));
      row.append(chipOf('chip', api.kept('bestiary|' + api.pack + '|' + c.id + '|' + c.met, () => portrait(c.id, api, !c.met))), info);
      grid.appendChild(row);
    }
    list.appendChild(grid);

    list.appendChild(el('p', 'krl-h', 'The trophies'));
    if (!M.won.length) list.appendChild(el('p', 'kws-line', !api.canHang ? 'None yet.' : api.pack === 'kw.medieval' ? WORDS.none : WORDS.noneElse));
    else {
      const mine = el('div', 'kbs-grid');
      for (const m of M.won) {
        const row = el('div', 'krl-item own kbs-trophy'), info = el('div', 'krl-info');
        info.appendChild(el('div', 'name', m.what));
        if (m.more) info.appendChild(el('div', 'kbs-says', m.more));
        if (m.name) info.appendChild(el('div', 'kbs-says', m.name));
        info.appendChild(el('div', 'kbs-seen', m.date));
        row.append(chipOf('chip', m.long ? api.drawnItem(m.long, 88) : null), info);
        if (m.up) row.appendChild(el('span', 'kbs-tag', 'ON THE WALL'));
        else if (m.long && api.canHang) row.appendChild(button('HANG IT', m.id, 'Hang the trophy: ' + m.name, () => api.wall(m.long)));
        mine.appendChild(row);
      }
      list.appendChild(mine);
    }

    if (!M.ahead.length) return;
    list.appendChild(el('p', 'krl-h', 'Still ahead'));
    const rest = el('div', 'kbs-grid');
    for (const m of M.ahead) {
      const row = el('div', 'krl-item own kbs-trophy ahead' + (m.out ? ' out' : '')), info = el('div', 'krl-info');
      info.appendChild(el('div', 'name', m.what));
      if (m.more) info.appendChild(el('div', 'kbs-says', m.more));
      if (m.of > 1) {
        const bar = el('div', 'kbs-bar'), fill = el('i');
        fill.style.width = Math.floor(m.have / m.of * 100) + '%'; bar.appendChild(fill);
        for (const [k, v] of [['role', 'progressbar'], ['aria-valuemin', 0], ['aria-valuenow', m.have], ['aria-valuemax', m.of], ['aria-label', m.what]]) bar.setAttribute(k, v);
        info.appendChild(bar);
      }
      info.appendChild(el('div', m.of > 1 && !m.out ? 'kbs-seen' : 'kbs-says', m.line));
      row.append(chipOf('chip', m.long ? shade(api.drawnItem(m.long, 88), GREY) : null), info);
      rest.appendChild(row);
    }
    list.appendChild(rest);
  }

  /* ---- The trophy wall's view ----------------------------------------------------------------------
     The part of the scene the wall shows, { x, y, w, h, s }: w by h of the grid from (x, y), at s CSS
     pixels to the grid pixel, on a stage W by H. places are the trophy places with their boxes, [x0,
     y0, x1, y1]. The medieval house's is 304 by 190 about the sword; another world's is the places'
     own bounds with 40 pixels round them, widened to the scene's shape. On a stage too small for a
     place to be touch pixels with its neighbour clear of it, it comes closer, about the places, as far
     as they still all fit, and then shows as much as the stage holds. */
  const HOUSE = Object.freeze({ x: 588, y: 132, w: 304, h: 190 });
  function viewOf(scene, boxes, W, H, touch, grid) {
    const x0 = Math.min(...boxes.map(b => b[0])), y0 = Math.min(...boxes.map(b => b[1])), x1 = Math.max(...boxes.map(b => b[2])), y1 = Math.max(...boxes.map(b => b[3]));
    const shape = grid[0] / grid[1], inside = (v, size, most) => Math.max(0, Math.min(most - size, v));
    let v = HOUSE;
    if (scene !== 'house') {
      const w = Math.min(grid[0], Math.max(x1 - x0 + 80, (y1 - y0 + 80) * shape)), h = w / shape;
      v = { x: inside((x0 + x1 - w) / 2, w, grid[0]), y: inside((y0 + y1 - h) / 2, h, grid[1]), w, h };
    }
    const fit = Math.max(0.1, Math.min(W / v.w, H / v.h));
    // the least scale at which no two places' buttons, each at least touch across, meet
    const mid = b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    let need = 0;
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach(b => { const p = mid(a), q = mid(b); need = Math.max(need, touch / Math.max(1, Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]))); }));
    const most = Math.min(W / (x1 - x0 + 1), H / (y1 - y0 + 1)), s = Math.max(fit, Math.min(need, most));
    if (s === fit) return { x: v.x, y: v.y, w: v.w, h: v.h, s };
    const w = Math.min(grid[0], W / s), h = Math.min(grid[1], H / s), hold = (at, size, a, b, all) => inside(Math.max(b + .5 - size, Math.min(a - .5, at)), size, all);
    return { x: hold(v.x + (v.w - w) / 2, w, x0, x1, grid[0]), y: hold(v.y + (v.h - h) / 2, h, y0, y1, grid[1]), w, h, s };
  }

  KW.bestiaryPage = { WORDS, CREATURES, MILESTONES, model, build, portrait, ownOf, viewOf };
})(typeof window !== 'undefined' ? (window.KW = window.KW || {}) : {});
