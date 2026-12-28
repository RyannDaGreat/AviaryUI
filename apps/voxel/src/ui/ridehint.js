/**
 * Pure function. The key hint line of the ride HUD (RideHud.svelte). A coaster train runs on its own: at the first station it leaves by itself, at the
 * end station the ride is over; a cart on ordinary rails is steered.
 *
 * @param {{coaster: boolean, held: boolean, end: boolean}} ride - HUD data of the ride (rails/runtime.js `hud`): `held` stopped in a station, `end` that station is the last
 * @returns {string}
 *
 * @example rideHint({coaster: true, held: true, end: false}) // "The train leaves on its own, Shift out"
 * @example rideHint({coaster: true, held: true, end: true}) // "End of the ride, Shift out"
 * @example rideHint({coaster: true, held: false, end: false}) // "Hold on, Shift out"
 * @example rideHint({coaster: false, held: false, end: false}) // "W push, S brake, A D branch, Shift out"
 */
export function rideHint({coaster, held, end}) {
  if (!coaster) return "W push, S brake, A D branch, Shift out";
  if (end) return "End of the ride, Shift out";
  return held ? "The train leaves on its own, Shift out" : "Hold on, Shift out";
}
