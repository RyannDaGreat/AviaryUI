/** Shared constants. Pure data. Pixel sizes are world pixels; one tile is TILE px. */

export const TILE = 16;  // px per tile; the art, atlas and physics are built on this
export const CHUNK = 32;  // tiles per chunk side; sim wakes chunks near the player
export const TICK_HZ = 60;  // fixed sim rate
export const DT = 1 / TICK_HZ;

export const SIZES = {  // world presets; the standard one meets the 4200 x 1200 requirement
  tiny: {w: 1400, h: 700, label: "Tiny 1400 x 700"},
  standard: {w: 4200, h: 1200, label: "Standard 4200 x 1200"},
  large: {w: 6300, h: 1800, label: "Large 6300 x 1800"},
};

/** Depth bands as fractions of world height (see DESIGN.md). */
export const BAND = {
  skyTop: 0.04, skyBottom: 0.16, surface: 0.27, dirtBottom: 0.38, cavernBottom: 0.8, deepBottom: 0.86,
};

export const LIQ = {NONE: 0, WATER: 1, LAVA: 2, SUNSAP: 3};  // values of World.liqType
export const LIQ_MAX = 255;  // a full cell

export const SHAPE = {FULL: 0, HALF: 1, SLOPE_R: 2, SLOPE_L: 3, SLOPE_CR: 4, SLOPE_CL: 5};
/* SHAPE: HALF = bottom half solid. SLOPE_R = solid triangle at bottom-right, surface rises to the right ("/").
   SLOPE_L = solid at bottom-left ("\"). SLOPE_CR = ceiling slope, solid at top-right. SLOPE_CL = solid at top-left. */

export const FPS_TARGET = 60;
