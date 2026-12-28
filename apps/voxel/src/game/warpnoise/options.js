/**
 * Options of the warped-noise view as data, apart from the GPU code so the settings can import them without three.js.
 * Fixed behaviour, not options (owner, msg 194): coordinates are always rounded and the view always works at device pixels.
 */

/** Display modes, in the order of the options panel: [id, label, what it shows]. */
export const WARP_MODES = [
  ["noise", "Noise", "The warped noise itself"],
  ["mix", "Scene + noise", "The picture with the noise added on top"],
  ["dither", "Dither", "Each pixel black or white (or one of 8 colours): the warped noise is the threshold"],
  ["motion", "Motion", "The motion of every pixel since the last frame: colour is the direction, strength the speed; black pixels were just uncovered and get fresh noise"],
  ["stars", "Stars", "A starfield: a pixel is a star where its warped noise falls under the star chance"],
];

/** Stereo for red and cyan glasses: off, or an anaglyph made from the one rendered view and its depth. */
export const WARP_STEREO = [["off", "Off"], ["anaglyph", "Red and cyan"]];

/** Star colours: plain white, or the colour of the scene under the star at full brightness. */
export const STAR_COLORS = [["white", "White"], ["scene", "Scene colour"]];

/**
 * Default options. Saved with the settings (settings.js `warp`); whether the view is on is not saved (P turns it on each session).
 *   mode            one of WARP_MODES
 *   blue            blue noise: a high pass of the noise for display (the warp itself keeps white noise); blueSteps passes, 1 to 10
 *   grey            one noise channel for all three colours (Noise), luminance dither in black and white (Dither)
 *   uniform         show the noise as uniform 0..1 values (its normal CDF) instead of the Gaussian values
 *   threshold       Noise mode shows black or white at thresholdValue (0..1 on the uniform values)
 *   lock            freeze the noise on the screen (no warp): compare with the warped version
 *   carry           keep each pixel's rounding remainder and carry it with the noise, so slow motion (under a pixel a frame) still moves
 *                   the noise; off, motion under half a pixel per frame is rounded away and the noise slides against the world
 *   mixStrength     noise strength in Scene + noise
 *   starDensity     log10 of the share of pixels holding a star where the scene is white
 *   starFloor       share of that density black keeps (see math.js starChance)
 *   starGamma       gamma on the scene brightness before it sets the density; below 1 lifts the shadows
 *   starSize        side of a star's square in device pixels
 *   starColor       one of STAR_COLORS
 *   stereo          one of WARP_STEREO
 *   stereoSwap      red on the right eye instead of the left (how the glasses are worn)
 *   eyeDistance     distance between the two eye cameras in blocks
 *   depthShift      pixels the two views are slid apart, so the far scene sits behind the screen instead of on it
 */
export const WARP_DEFAULTS = {
  mode: "dither", blue: false, blueSteps: 2, grey: false, uniform: true, threshold: false, thresholdValue: 0.5, lock: false, carry: true,
  mixStrength: 0.25, starDensity: -1.5, starFloor: 0.1, starGamma: 0.8, starSize: 2, starColor: "white",
  stereo: "off", stereoSwap: false, eyeDistance: 0.12, depthShift: 0,
};
