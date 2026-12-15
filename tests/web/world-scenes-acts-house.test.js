// The checks world-scenes.test.js makes that the house and the court of the medieval world's pack act
// as the code scenes do, frame by frame: the bed and the seat. They run in a process of their own
// beside world-scenes.test.js, as the yard's and the smithy's do in world-scenes-acts.test.js. Run
// with: node --test 'tests/web/**/*.test.js'
'use strict';
process.env.WORLD_SCENES_PART = 'acts:bed,seat';
require('./world-scenes.test.js');
