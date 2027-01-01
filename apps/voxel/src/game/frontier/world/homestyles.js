/**
 * The things of the evening at home, registered into the rig layer's tables so that no generic rig file needs an edit (the way fishstyles.js does it): the lantern a household keeps on the peg of its tool
 * post by day, carries to the lantern place at dusk and sets down there lit. Imported once for its effect (eveningplans.js).
 *
 * Glossary: lantern = the carried lantern: its handle is the grip (the hand), the body hangs below the origin; lit = the real lantern block that stands at the lantern place from the moment it is set down
 * until it is taken up again (homekit.js; the block gives the light, the carried model has none).
 * Every size and colour here is invented, not approved by owner.
 */
import {MODELS} from "./rigthings.js";
import {THINGS} from "../../people/handwork.js";

/** Blocks from the grip down to the lantern's base: a lantern set on the ground has its origin this high. */
export const LANTERN_HEIGHT = 0.4;

/** Edge of the one speck that stands for "nothing": the stage merges the boxes of a model, and an empty model has no geometry to merge (page error seen in the browser). Too small to see; not approved by owner. */
const SPECK = 0.001;
MODELS.nothing = [{size: [SPECK, SPECK, SPECK], at: [0, 0, 0], hex: "#000000"}]; // a thing that is in a crate again: not drawn (the real lantern is the crate's item)
THINGS.lantern = {grips: {one_hand: {R: [0, 0, 0]}}, half: [0.1, 0.2, 0.1], holdRot: {one_hand: [0, 0, 0]}}; // carried hanging from the hand, like a pail
MODELS.lantern = [
  {size: [0.14, 0.03, 0.03], at: [0, -0.015, 0], hex: "#3a3e46"}, // the handle
  {size: [0.2, 0.04, 0.2], at: [0, -0.07, 0], hex: "#3a3e46"}, // the cap
  {size: [0.17, 0.24, 0.17], at: [0, -0.21, 0], hex: "#e8c458"}, // the glass
  {size: [0.2, 0.04, 0.2], at: [0, -LANTERN_HEIGHT + 0.02, 0], hex: "#3a3e46"}, // the base
];
