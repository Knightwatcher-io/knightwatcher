/* Work a test's sandboxes would otherwise repeat, done once per process, for the tests that load the
   page's scripts afresh many times over (scenes.test.js, knight.test.js and the others that require
   this). Only calls whose result depends on their arguments alone are kept, by those arguments:

   - KW.ed25519.verify(publicKey, message, signature), a boolean from three byte strings. The same
     pack verified in a hundred sandboxes is the same three byte strings each time. The verifier
     itself is held to RFC 8032 and node:crypto in ed25519.test.js, and a pack that fails to verify
     still fails here, since a false is kept as surely as a true.
   - KW.sky.costOf(set, parts) and KW.sky.setCost(set), the weather's worst frame over a scene's
     parts and over the reference scenes (sky.js), which the pack library works out each time it
     reads a pack of format 1.5. Each result is a flat object of numbers that depends on the plain
     data of its arguments alone, so they are its key, as JSON, and a copy of it is handed back each
     time, so that no sandbox shares an object with another.
   - KW.pack.read(text, opts), only for a caller that names a scope (below): the pack checked and
     compiled from its text. What read() gives is frozen whole, but for the few functions of a
     decoration's pixel shapes, each of which looks up a grid of its own and changes nothing. It
     depends on the text, on whether an unsigned pack is allowed, on the keys it is checked against
     (the sandbox's own when the options give none, since knight.test.js swaps one in), and on
     whether the sandbox has the verifier, the sky and the effects, which the counts step reads; all
     of that is its key. The first sandbox to read a text reads it in full, and the rest are handed
     its result, from which each compiles and draws its knight and its scenes as from its own. A
     read given a verifier of its own is made every time. read() itself is held to its rules by
     pack.test.js and the format tests, which call it directly.

   once(KW, scope) puts them in place in the sandbox whose KW it is, and returns KW. A sandbox
   without the verifier, the sky or the pack library is left as it is on that side. The results are
   kept apart for each scope, an object standing for the scripts the sandbox runs, such as the
   sources scenes.test.js draws from the tree or from git's HEAD; without one they are kept in a
   scope shared by every such caller, and no read is kept. */
'use strict';
const crypto = require('node:crypto');

const SHARED = {};
const scopes = new WeakMap();
const bytes = v => (typeof v === 'string' ? Buffer.from(v, 'utf8') : Buffer.from(v.buffer, v.byteOffset, v.byteLength));

/* Replaces o[name] with a function that keeps its results by key(...args), in kept under tag. A
   key of null means the call is made afresh. */
function keep(kept, o, name, tag, key, copy) {
  if (!o || typeof o[name] !== 'function' || o[name].once) return;
  const f = o[name];
  o[name] = Object.assign((...a) => {
    const k = key(...a);
    if (k === null) return f(...a);
    if (!kept.has(tag + ' ' + k)) kept.set(tag + ' ' + k, f(...a));
    return copy(kept.get(tag + ' ' + k));
  }, { once: true });
}

function once(KW, scope) {
  if (!KW) return KW;
  const s = scope || SHARED;
  if (!scopes.has(s)) scopes.set(s, new Map());
  const kept = scopes.get(s);
  keep(kept, KW.ed25519, 'verify', 'verify', (...a) => {
    const h = crypto.createHash('sha256');
    for (const v of a) { const b = bytes(v); h.update(String(b.length) + ':'); h.update(b); }
    return h.digest('hex');
  }, r => r);
  const flat = r => Object.assign({}, r);
  keep(kept, KW.sky, 'costOf', 'costOf', (set, parts) => JSON.stringify([set, parts]), flat);
  keep(kept, KW.sky, 'setCost', 'setCost', set => JSON.stringify(set), flat);
  if (scope) {
    const lib = KW.pack;
    keep(kept, lib, 'read', 'read', (text, opts) => {
      const o = opts !== null && typeof opts === 'object' ? opts : {};
      if (typeof text !== 'string' || typeof o.verify === 'function') return null;
      const keys = o.keys !== null && typeof o.keys === 'object' ? o.keys : lib.KEYS || {};
      const h = crypto.createHash('sha256');
      h.update(JSON.stringify([o.allowUnsigned === true, !!(KW.ed25519 && KW.ed25519.verify), !!KW.sky, !!KW.effects,
        Object.keys(keys).sort().map(id => { const v = keys[id]; return [id, ArrayBuffer.isView(v) ? bytes(v).toString('hex') : String(v)]; })]));
      h.update(text);
      return h.digest('hex');
    }, r => r);
  }
  return KW;
}

module.exports = { once };
