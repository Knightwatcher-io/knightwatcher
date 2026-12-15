// The checks world-scenes.test.js makes that the yard and the smithy of the medieval world's pack act
// as the code scenes do, frame by frame: the training at the target and the work at the anvil. They
// run in a process of their own beside world-scenes.test.js, as the house's and the court's do in
// world-scenes-acts-house.test.js. Run with: node --test 'tests/web/**/*.test.js'
'use strict';
process.env.WORLD_SCENES_PART = 'acts:target,anvil';
require('./world-scenes.test.js');
