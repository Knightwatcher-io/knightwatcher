// Stops the page's clock for the website's pictures (tools/shots.sh site), so that it agrees with
// the sky. With tod= in the address the clock stops at that moment, local time, read as the page
// reads the hook (KW.state.todOf): HH:MM, HH:MM:SS or YYYY-MM-DDTHH:MM[:SS], a time with no date on
// 3 December 2026 with t= (the page's frozen sky day) and on 25 November 2026 without it. Without
// tod=, or with one the page would ignore, it stops at 22:46 on 25 November 2026, since a picture
// with no tod= shows the night of a wall without the weather. The address's t= freezes the scene but
// not the clock, which reads the time of day, so without this the pictures would change with the
// minute they were taken in. shots.sh puts it before the page's own scripts in a copy of web/
// outside the repository; it is never part of the page. A Date made with no arguments, and
// Date.now(), give that moment; a Date made from a value is a plain Date.
(function () {
  'use strict';
  const Plain = Date;
  const hook = k => { const m = String(location.hash).match(new RegExp('[#&]' + k + '=([^&]*)')); if (!m) return undefined; try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; } };
  function todAt(text, frozen) {
    const m = /^(?:(\d{4})-(\d\d)-(\d\d)T)?(\d\d):(\d\d)(?::(\d\d))?$/.exec(String(text));
    if (!m) return null;
    const h = +m[4], mi = +m[5], s = m[6] === undefined ? 0 : +m[6];
    if (h > 23 || mi > 59 || s > 59) return null;
    const dated = m[1] !== undefined, y = dated ? +m[1] : 2026, mo = dated ? +m[2] - 1 : (frozen ? 11 : 10), d = dated ? +m[3] : (frozen ? 3 : 25);
    const t = new Plain(2000, 0, 1, h, mi, s, 0);
    t.setFullYear(y, mo, d);
    if (dated && (y < 1970 || t.getFullYear() !== y || t.getMonth() !== mo || t.getDate() !== d)) return null;
    return t.getTime();
  }
  const tod = hook('tod'), at = tod === undefined ? null : todAt(tod, hook('t') !== undefined);
  const AT = at !== null ? at : new Plain(2026, 10, 25, 22, 46, 0, 0).getTime();
  class Stopped extends Plain {
    constructor(...args) { if (args.length) super(...args); else super(AT); }
    static now() { return AT; }
  }
  window.Date = Stopped;
})();
