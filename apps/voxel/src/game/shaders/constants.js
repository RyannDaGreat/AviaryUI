/** Constants shared by the shader sources and the renderer. */

/** Number of dynamic lights the chunk shader supports (held lantern, muzzle flash, projectiles, explosions). */
export const MAX_DYNAMIC_LIGHTS = 6;

/**
 * Graphics presets by level (0 Fast, 1 Balanced, 2 Fancy): the values the Graphics sub-options take when a level is picked.
 * shadows: 0 off, 1 normal (one cascade), 2 high (two cascades); rays: volumetric light shafts; reflections: 0 sky only, 1 screen space (REFLECT_OFF = 2: off);
 * softEdges: bevel shading on outer block edges (on everywhere: it costs next to nothing).
 * volumetricClouds: the clouds are a soft raymarched volume instead of blocky faces (clouds/volume.js).
 * surfaceDetail: a normal for every texel of every block (textures/relief.js); an opt-in experiment, off on every level until the pictures and the cost are judged.
 */
/**
 * The saved value of the Reflections setting that means Off: no reflection or highlight on metal and polished things at all. Saved settings keep their old
 * numbers (0 sky only, 1 screen space), so Off is a new number, not a renumbering. Water keeps its own sky reflection on every level above Fast.
 */
export const REFLECT_OFF = 2;

export const GRAPHICS_PRESETS = [
  {shadows: 0, rays: false, reflections: 0, softEdges: true, surfaceDetail: false, volumetricClouds: false},
  {shadows: 1, rays: false, reflections: 0, softEdges: true, surfaceDetail: false, volumetricClouds: false},
  {shadows: 2, rays: true, reflections: 1, softEdges: true, surfaceDetail: false, volumetricClouds: true},
];

/** Dynamic lights actually looped over per quality level (0 Fast, 1 Balanced, 2 Fancy): the loop runs per pixel, so Fast keeps it short. */
export const LIGHTS_PER_QUALITY = [2, 4, MAX_DYNAMIC_LIGHTS];

/**
 * Glow mask of a lit texel (linear colour): texels whose strongest channel is above EMIT_MASK_FROM start to glow, full at EMIT_MASK_TO, so flames,
 * lamp panes and veins glow and sticks, stems and stone do not. The chunk shader's glow uses it.
 */
export const EMIT_MASK_FROM = 0.2, EMIT_MASK_TO = 0.6;

/** Linear depth written for sky pixels in the water pass copy (they are farther than anything): the water shader tells sky from land by it. */
export const SKY_DEPTH = 10000;
