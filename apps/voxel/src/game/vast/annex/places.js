/**
 * Places row of the Old Annex (DEMO RULE): the nearest natural test facility's Deep Lift room on tier 4, beside the shaft, facing chamber 10.
 */
import {DEEP_TIER} from "../../testlab/constants.js";
import {tierDir} from "../../testlab/plan.js";

/**
 * Pure function. The standing spot of an annex site's Deep Lift room: one block clear of the lift's cells on the chambers' side, facing the way
 * the tier runs (yaw 0 looks toward -z; the tiers run along x).
 *
 * @param {object} lab - testlab/plan.js planLab result's `lab` (needs `lifts` with the one named "deep")
 * @returns {{x: number, y: number, z: number, yaw: number, pitch: number, exact: boolean}}
 * @example annexSpot({lifts: [{name: "deep", x: 382, z: 200, half: 1, yBotFloor: -220}]}) // {x: 380.5, y: -220, z: 200.5, yaw: Math.PI / 2, pitch: 0, exact: true}
 */
export function annexSpot(lab) {
  const lift = lab.lifts.find(l => l.name === "deep"), dir = tierDir(DEEP_TIER);
  return {x: lift.x + dir * (lift.half + 1) + 0.5, y: lift.yBotFloor, z: lift.z + 0.5, yaw: -dir * Math.PI / 2, pitch: 0, exact: true};
}

export const PLACES = [
  {id: "testlab:old_annex", label: "Test Facility: the Old Annex", group: "Places to visit", blurb: "The bottom of the Deep Lift, two hundred blocks under a test facility: six older chambers that nobody finished closing down.", locate: (gen, from) => {
    const s = gen.vast?.nearest("annex", from.x, from.z) ?? null;
    return s && annexSpot(s.plan.lab);
  }},
];
