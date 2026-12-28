/* Game-wide constants. World units are pixels of the pixel art: one tile is TILE px. The simulation runs at a fixed
   STEP_HZ; every speed is in px per step, every time in steps, so the physics is the same on every display. */

export const TILE = 16;  // one tile in art pixels; every sprite is drawn on this grid
export const STEP_HZ = 60;  // fixed simulation rate: speeds and timers below assume it
export const ENEMY_GRAVITY = 0.3;  // px per step squared, for enemies (a hopper's hop height derives its launch speed from it)
export const MAX_STEPS_PER_FRAME = 5;  // after a long stall (tab hidden), skip time instead of fast-forwarding seconds of play

/* Player physics. Tuned by feel (measured by agents/.scratchpad/platform/tests/metrics.mjs): a held standing jump rises
   about 4 tiles, a tap about 1.3; a running jump rises 5 and spans about 8. */
export const PHYS = {
  walkSpeed: 1.6,  // top speed without the run button
  runSpeed: 2.6,  // top speed while running
  groundAccel: 0.085,  // speed gained per step on the ground, towards the top speed
  runAccel: 0.11,  // faster build-up once running
  groundDecel: 0.12,  // friction when no direction is held
  skidDecel: 0.22,  // pressing against the motion: a quick, visible skid turn
  airAccel: 0.075,  // steering in the air: a little weaker than on the ground
  airDecel: 0.03,  // the air keeps momentum when the stick is released
  iceFactor: 0.18,  // on ice, acceleration and friction are scaled down to this
  gravity: 0.2,  // rising with the jump button held
  gravityRelease: 0.65,  // rising after the button is released: a short hop (variable jump height)
  gravityFall: 0.36,  // falling is a little heavier than rising, so jumps feel snappy, not floaty
  maxFall: 6.2,  // terminal speed, under one tile per step so nothing tunnels through floors
  jumpSpeed: 5.15,  // take-off speed
  jumpRunBonus: 0.6,  // extra take-off speed at full run speed (higher running jumps)
  doubleJumpSpeed: 4.3,  // the wing charm's second jump
  stompBounce: 3.8,  // bounce off a stomped enemy (held jump: higher)
  stompBounceHeld: 5.0,
  springSpeed: 6.8,  // a normal spring
  superSpringSpeed: 8.7,  // a super spring
  coyoteSteps: 6,  // a jump still counts this long after walking off a ledge
  bufferSteps: 7,  // a jump pressed this long before landing fires on landing
  hurtInvulnSteps: 100,  // blinking time after a hit
  starSteps: 600,  // aurora shard invincibility (10 s)
  snowballCooldown: 14,  // steps between snowballs
};

/* Player hitboxes (px), anchored at the bottom centre. The small penguin fits a one-tile gap; the big one needs two. */
export const PLAYER_SMALL = {w: 10, h: 14};
export const PLAYER_BIG = {w: 12, h: 26};

export const CAMERA = {
  viewTilesHigh: 15,  // play view shows this many tiles from top to bottom
  lookAhead: 36,  // px the camera leads in the running direction
  lerp: 0.12,  // camera follow smoothing per step
  deadZoneY: 24,  // px the player may move vertically before the camera follows (while grounded)
};

export const THEMES = ["glacier", "aurora", "cavern", "ember"];  // SEMANTIC BINDING: theme-list (art.js palettes, backgrounds.js, music.js TRACKS)
export const THEME_NAMES = {glacier: "Glacier", aurora: "Aurora Night", cavern: "Crystal Cavern", ember: "Ember Springs"};

export const DEFAULT_TIME_LIMIT = 300;  // seconds; 0 means no limit
export const HURRY_SECONDS = 60;  // the music speeds up and the clock turns red below this
