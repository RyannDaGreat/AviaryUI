/**
 * Game constants. Units: world pixels (x right, y DOWN), seconds. Angles in the public API are degrees,
 * 0 = barrel points right, 90 = up, 180 = left.
 */
export const W = 1280;            // world width in pixels
export const H = 720;             // world height in pixels
export const GRAVITY = 380;       // px/s^2, pulls everything down
export const VMAX = 640;          // muzzle speed at power 100 (px/s): about a 1000 px range at 45 degrees
export const STEP = 1 / 120;      // physics step in seconds (the view calls update(1/60) and gets two steps)
export const TANK_R = 14;         // hit circle of a tank, centred TANK_CY above the feet
export const TANK_CY = 9;         // height of the hit circle's centre above the feet
export const BARREL_PIVOT = 13;   // height of the barrel pivot above the feet
export const BARREL_LEN = 19;     // pivot to muzzle
export const TANK_HALF = 9;       // half width of the area under the tracks used to find the ground
export const CLIMB = 2.2;         // steepest slope a tank drives up (pixels up per pixel along)
export const DRIVE_SPEED = 55;    // px/s while driving
export const MAX_FALL_SAFE = 45;  // a drop shorter than this does no damage
export const WIND_MAX = 48;       // px/s^2 at wind strength "normal"
export const BEDROCK_ROWS = 10;   // thickness of the indestructible floor
export const SETTLE_MARGIN = 44;  // how far past a crater the settling search looks for floating dirt
export const MAX_CHUNK = 90000;   // a floating piece with more pixels than this stays put: moving it costs too much per frame
export const BEDROCK_SAFE_Y = H - BEDROCK_ROWS;
export const RUBBER_KEEP = 0.92;       // share of its speed a shell keeps when it bounces off rubber ground
export const RUBBER_LIFT = 1.5;        // px a bounced shell is moved off the rubber so it does not hit it again at once
export const RUBBER_MAX_BOUNCES = 40;  // a shell that bounces more often than this explodes: without a cap a trapped shell bounces for ever and the turn never ends
export const DEFAULT_HP = 100;
export const DEFAULT_FUEL = 120;  // pixels of driving per turn

/** Wind multipliers by setting name. */
export const WIND_LEVELS = {none: 0, low: 0.4, normal: 1, gale: 1.9};

/** AI levels, weakest first: aim error in degrees / power points (one standard deviation) and what they know. */
export const AI_LEVELS = [
  {id: "rookie", name: "Rookie", angleErr: 9, powerErr: 14, windKnow: 0.5, smart: 0.0, moves: 0.1},
  {id: "cadet", name: "Cadet", angleErr: 5, powerErr: 8, windKnow: 0.8, smart: 0.35, moves: 0.25},
  {id: "veteran", name: "Veteran", angleErr: 2.6, powerErr: 4, windKnow: 1, smart: 0.7, moves: 0.4},
  {id: "ace", name: "Ace", angleErr: 1.1, powerErr: 1.8, windKnow: 1, smart: 0.92, moves: 0.55},
  {id: "sniper", name: "Sniper", angleErr: 0.25, powerErr: 0.5, windKnow: 1, smart: 1, moves: 0.7},
];
