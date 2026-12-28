/**
 * Demos of the silo (demos.js lists them after its own). "Downhold" starts on the landing of the Exchange (floor 24) of the city nearest the
 * origin of the sample world, looking across the bridge into the well and the spiral stair.
 *
 * The numbers come from the generated world of seed "penguin" (agents/.scratchpad/voxel23s/silo/demospot.mjs printed them: the site at
 * x 1316, z -2248, floor 0's slab at y 11, so floor 24's slab is at y -109). `node tests/demos_node.mjs downhold` checks the start.
 */

/** The start: feet on floor 24's landing street, looking toward -x (into the well), a little down. */
const START = {x: 1329.5, y: -108, z: -2247.5, yaw: Math.PI / 2, pitch: -0.2};
/** What the view is about: the middle of the well at eye height. */
const WELL = [1316.5, -106.5, -2247.5];
/** Most a well view may reach (blocks), and how near a block may stand in front of the middle before it counts as hiding it (the stair's inner rail). */
const WELL_WITHIN = 20, WELL_SIZE = 4;

export const DEMOS = [
  {
    id: "downhold", name: "Downhold (underground silo city)", icon: "mdi:stairs-down",
    blurb: "A city of 140 floors in a buried shaft round a spiral stair. Start at the market, with homes above and the farm floors below. Walk down to the engine halls and the Root at the bottom; people work, eat and sleep on every floor. Right click someone to talk, a note to read it. Places, under Downhold, has the hatch on the surface and more floors.",
    spec: {name: "Downhold (underground silo city)", seed: "penguin", mode: "survival", time: 0.3, give: [["trail_loaf", 6], ["torch", 8]], wear: ["hide_cap"], player: START},
    subject: {at: WELL, within: WELL_WITHIN, size: WELL_SIZE},
  },
];
