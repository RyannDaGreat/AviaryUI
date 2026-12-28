/**
 * State the zone design shares between the creatures that run on the main thread (machines3.js: the anti-tank gun) and the runtime (zones_rt.js, which writes it each frame): module state,
 * like hostage.js `line`. `driving`: the player is driving a vehicle. `shells`: anti-tank shells in the air, {lands: game seconds (mobs.time), at: [x, z] world} where each was aimed.
 */
export const zoneState = {driving: false, shells: []};
