// The frame budget sky.test.js holds: every scene of the medieval world in every phase, weather
// state and wind, and through the fades, from code and from kw.medieval, within 16 000 fills, 24
// glows and 256 blits in a frame. It runs in a process of its own beside sky.test.js. Run with:
// node --test 'tests/web/**/*.test.js'
'use strict';
process.env.SKY_PART = 'budget';
require('./sky.test.js');
