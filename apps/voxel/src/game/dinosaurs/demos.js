/**
 * The demo of Dinosaur Valley (demos.js lists it): it starts at the atlas row (dinosaurs/atlas.js), the nearest valley of the sample world, with balls to catch
 * dinosaurs and a sword to weaken them first.
 */
import {demoSpec, subjectOf} from "../universe/index.js";

/** What a visitor carries: Buddyballs of three tiers (the big ones need the better balls), a sword to weaken a dinosaur first, food, bandages, light. */
const KIT = [["twig_ball", 16], ["copper_ball", 8], ["iron_ball", 3], ["iron_sword", 1], ["trail_loaf", 6], ["berries", 8], ["bandage", 4], ["torch", 8]];
/** Late morning: the valley's mist is gone and the volcano's smoke shows against the sky. */
const MORNING = 0.2;

export const DINO_DEMOS = [
  {
    id: "dino_valley", name: "Dinosaur Valley", icon: "mdi:volcano",
    blurb: "A valley of tree ferns and cycads with a swamp lake, tar pits and a volcano. Long-necks and duck-bills graze, three-horns and plate-backs charge if you crowd them, raptors hunt in a pack and the big biped roars first. Weaken one, then throw a Buddyball.",
    get spec() { return demoSpec("dino_valley", {name: "Dinosaur Valley", mode: "survival", time: MORNING, give: KIT}); },
    get subject() { return subjectOf("dino_valley"); },
  },
];
