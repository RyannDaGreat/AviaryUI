/* The demo levels in campaign order. Each is built once, at import. tests/beat.mjs proves every one can be beaten. */

import {firstSteps} from "./first-steps.js";
import {floeHopper} from "./floe-hopper.js";
import {curtainWalk} from "./curtain-walk.js";
import {geodeHollow} from "./geode-hollow.js";
import {cinderRush} from "./cinder-rush.js";
import {blizzardCitadel} from "./blizzard-citadel.js";
import {springTower} from "./spring-tower.js";

const demo = (id, theme, blurb, difficulty, level) => ({id, name: level.name, theme, blurb, difficulty, level});

export const DEMOS = [
  demo("first-steps", "glacier", "A gentle walk that teaches run, jump, stomp, blocks and springs.", 1, firstSteps),
  demo("floe-hopper", "glacier", "Hop between ice floes, outwit hopper hares and ride the lift to the cliff.", 2, floeHopper),
  demo("curtain-walk", "aurora", "A night walk on slick ice, over a spike bed and across a deep pit.", 3, curtainWalk),
  demo("geode-hollow", "cavern", "Find two keys, climb a spring shaft and cross crumbling stairs in the crystal caves.", 3, geodeHollow),
  demo("cinder-rush", "ember", "Race the clock over lava: cannons, lifts, hares and a charging walrus.", 4, cinderRush),
  demo("blizzard-citadel", "glacier", "The finale: two keys, a spring tower, a charging walrus and every trick so far.", 5, blizzardCitadel),
  demo("spring-tower", "aurora", "A short vertical hop from spring to spring, all the way up to the igloo.", 2, springTower),
];

export const CAMPAIGN = {name: "Grand Tour", levelIds: DEMOS.map(d => d.id)};
