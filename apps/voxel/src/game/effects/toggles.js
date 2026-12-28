/**
 * The effect switches of round 2.1 as data, apart from the effects code so the settings can import them without the renderer.
 */
/**
 * Effects switches shown in Settings (Graphics, Effects): [setting key, label, what it does]. All default to on.
 * `fxFalls` also turns the rushing look of falling water on the water faces on or off.
 */
export const EFFECT_TOGGLES = [
  ["fxFalls", "Waterfalls", "Rushing water, white water, plunge pools, spray and mist"],
  ["fxBubbles", "Bubbles", "Bubbles from the seabed, swimmers, falls and vents"],
  ["fxSplash", "Splashes and wakes", "Splash on entering water, ripples behind swimmers"],
  ["fxFireflies", "Fireflies", "Blinking lights over meadows, woods, bogs and water at dusk and night"],
  ["fxLeaves", "Falling leaves", "Leaves drift down from tree crowns"],
  ["fxEmbers", "Embers and smoke", "Sparks over campfires, torches and lava; smoke and steam from chimneys"],
  ["fxDust", "Dust motes", "Specks in lit air under a roof or near lamps"],
  ["fxBreath", "Cold breath", "Visible breath in cold places"],
  ["fxCaves", "Cave ambience", "Drips from wet ceilings, spores, heat flecks over lava"],
  ["fxReactive", "Reactive effects", "Leaves, petals, dust and ripples react to you, creatures, vehicles, shots and blasts (turns itself down on a slow frame rate)"],
  ["fxStreaks", "Motion blur", "Stars, the sun and moon, snow, sparks and fast shots draw as short streaks along their motion when you move or turn"],
];
/** Default values of the effect switches (merged into the settings defaults). */
export const EFFECT_DEFAULTS = Object.fromEntries(EFFECT_TOGGLES.map(([key]) => [key, true]));
