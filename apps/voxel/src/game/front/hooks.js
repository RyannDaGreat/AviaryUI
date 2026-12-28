import {payCredits, GUN_UNLOCKS, unlockLine} from "./armory.js";

/**
 * HOOK POINT: what happens when a mission starts or ends, by mission id (route.js MISSIONS). `onMissionStart[id](runtime)` and `onMissionEnd[id](runtime)` get the FrontRuntime.
 * Other agents add their own entries here (fleet290: the carrier deck and the airfield; weapons290: a gun that unlocks) without editing runtime.js. Nothing is listed by default.
 */
export const HOOKS = {
  /** Run for every mission that ends, after `onMissionEnd[id]`; `rt.last` is the result of the attempt just finished. The Armory's credits are paid here (armory.js). */
  onAnyMissionEnd: [payCredits],
  onMissionStart: {},
  onMissionEnd: Object.fromEntries(GUN_UNLOCKS.map(([id]) => [id, rt => rt.say(unlockLine(id))])), // Act IV: a finished mission puts a gun on sale at the Armory (armory.js)
};
