/**
 * Demo of the Old Annex (DEMO RULE): the demo test facility of the sample world (demos.js LAB_SITE, a structure request), started at the bottom
 * of the Deep Lift with the Portal Gun in hand. `node tests/demos_node.mjs test_descent` checks the start.
 */

/** The sample world's demo test facility: the request demos.js makes for "test_facility" (the same site, so the two demos share one annex). */
const LAB_SITE = [300, 200];
/** The start: beside the Deep Lift's shaft on tier 4, facing chamber 10's door (vast/annex/places.js annexSpot for this site). */
const START = {x: 380.5, y: -220, z: 200.5, yaw: Math.PI / 2, pitch: 0};

export const DEMOS = [
  {
    id: "test_descent", name: "Test Facility: The Old Annex", icon: "mdi:elevator-down", blurb: "The bottom of the test facility's Deep Lift, two hundred blocks down: six older chambers on two tiers, the Portal Gun in your hand, and SADOS, who did not expect anyone to come down here.",
    spec: {name: "Test Facility: The Old Annex", seed: "penguin", mode: "survival", time: 0.3, give: [["portal_gun", 1], ["torch", 8], ["trail_loaf", 6]], wear: ["hide_cap"],
      extras: [{kind: "testlab", x: LAB_SITE[0], z: LAB_SITE[1]}], player: START},
    subject: {at: [376.5, -219, 200.5], within: 20},
  },
];
