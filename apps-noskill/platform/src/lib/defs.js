// Shared definitions: tiles, entities, themes, sprite manifest. Pure data, no DOM.
export const TS = 16; // tile size in logical pixels

export const T = {
  EMPTY: 0, GROUND: 1, STONE: 2, ICE: 3, BRICK: 4, BONUS: 5, POWER: 6, USED: 7,
  ONEWAY: 8, CRUMBLE: 9, CONV_R: 10, CONV_L: 11,
  SPIKE_U: 12, SPIKE_D: 13, SPIKE_L: 14, SPIKE_R: 15,
  LAVA: 16, LADDER: 17,
  // decor (non-colliding wherever placed)
  TUFT: 32, FLOWER: 33, BUSH: 34, TRUNK: 35, CANOPY: 36, CRYSTAL: 37, ICICLE: 38,
  PILLAR: 39, CHAIN: 40, TORCH: 41, FENCE: 42, CLOUD: 43, WALL: 44, MUSHROOM: 45,
  ROCK: 46, LAMP: 47,
};

// cat: palette category. solid: blocks movement. top: only blocks from above.
export const TILE_DEFS = {
  [T.GROUND]: { name: 'Ground', cat: 'solid', solid: true, auto: true },
  [T.STONE]: { name: 'Stone block', cat: 'solid', solid: true, auto: true },
  [T.ICE]: { name: 'Slippery ice', cat: 'solid', solid: true, auto: true, slippery: true },
  [T.BRICK]: { name: 'Brick (breakable)', cat: 'solid', solid: true, breakable: true },
  [T.BONUS]: { name: 'Coin block', cat: 'solid', solid: true, anim: true },
  [T.POWER]: { name: 'Power block', cat: 'solid', solid: true, anim: true },
  [T.USED]: { name: 'Used block', cat: 'solid', solid: true },
  [T.ONEWAY]: { name: 'One-way plank', cat: 'solid', top: true },
  [T.CRUMBLE]: { name: 'Crumble block', cat: 'solid', solid: true },
  [T.CONV_R]: { name: 'Conveyor →', cat: 'solid', solid: true, anim: true, conveyor: 1 },
  [T.CONV_L]: { name: 'Conveyor ←', cat: 'solid', solid: true, anim: true, conveyor: -1 },
  [T.SPIKE_U]: { name: 'Spikes up', cat: 'hazard', hazard: 'u' },
  [T.SPIKE_D]: { name: 'Spikes down', cat: 'hazard', hazard: 'd' },
  [T.SPIKE_L]: { name: 'Spikes left', cat: 'hazard', hazard: 'l' },
  [T.SPIKE_R]: { name: 'Spikes right', cat: 'hazard', hazard: 'r' },
  [T.LAVA]: { name: 'Lava / hot goo', cat: 'hazard', hazard: 'all', auto: true, anim: true },
  [T.LADDER]: { name: 'Ladder / vine', cat: 'hazard', climb: true, auto: true },
  [T.TUFT]: { name: 'Tuft', cat: 'decor', decor: true },
  [T.FLOWER]: { name: 'Flower', cat: 'decor', decor: true },
  [T.BUSH]: { name: 'Bush', cat: 'decor', decor: true },
  [T.TRUNK]: { name: 'Trunk', cat: 'decor', decor: true },
  [T.CANOPY]: { name: 'Canopy', cat: 'decor', decor: true },
  [T.CRYSTAL]: { name: 'Crystal', cat: 'decor', decor: true, anim: true },
  [T.ICICLE]: { name: 'Icicle', cat: 'decor', decor: true },
  [T.PILLAR]: { name: 'Pillar', cat: 'decor', decor: true, auto: true },
  [T.CHAIN]: { name: 'Chain', cat: 'decor', decor: true, auto: true },
  [T.TORCH]: { name: 'Torch', cat: 'decor', decor: true, anim: true },
  [T.FENCE]: { name: 'Fence', cat: 'decor', decor: true },
  [T.CLOUD]: { name: 'Cloud', cat: 'decor', decor: true },
  [T.WALL]: { name: 'Back wall', cat: 'decor', decor: true, auto: true },
  [T.MUSHROOM]: { name: 'Mushroom', cat: 'decor', decor: true },
  [T.ROCK]: { name: 'Rock', cat: 'decor', decor: true },
  [T.LAMP]: { name: 'Lamp post', cat: 'decor', decor: true },
};
export const tileDef = (id) => TILE_DEFS[id] || null;
export const isSolidTile = (id) => !!(TILE_DEFS[id] && TILE_DEFS[id].solid);
export const AUTOTILES = Object.keys(TILE_DEFS).filter((k) => TILE_DEFS[k].auto).map(Number);
export const TILE_ORDER_SOLID = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
export const TILE_ORDER_HAZARD = [12, 13, 14, 15, 16, 17];
export const TILE_ORDER_DECOR = [32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47];

// Entities. w,h in tiles; anchor = bottom-left cell; extends up and right.
// prop types: num {min,max,step}, bool, sel {options:[[value,label]...]}, text
const DIR = { type: 'sel', label: 'Facing', options: [[1, 'Right'], [-1, 'Left']], def: 1 };
const PATH_PROPS = {
  axis: { type: 'sel', label: 'Motion', options: [['h', 'Horizontal'], ['v', 'Vertical'], ['c', 'Circle']], def: 'h' },
  range: { type: 'num', label: 'Range (tiles)', min: 1, max: 24, step: 1, def: 5 },
  speed: { type: 'num', label: 'Speed', min: 10, max: 120, step: 5, def: 40 },
};
const COLOR = { type: 'sel', label: 'Colour', options: [['gold', 'Gold'], ['ruby', 'Ruby'], ['azure', 'Azure']], def: 'gold' };

export const ENT_DEFS = {
  start: { label: 'Penguin start', cat: 'core', w: 1, h: 1, unique: true, props: {} },
  goal: { label: 'Igloo goal', cat: 'core', w: 2, h: 2, props: {} },
  checkpoint: { label: 'Checkpoint', cat: 'core', w: 1, h: 2, props: {} },
  sign: { label: 'Sign', cat: 'core', w: 1, h: 1, props: { text: { type: 'text', label: 'Message', def: 'Hello, penguin!' } } },

  crab: { label: 'Shell Crab', cat: 'enemy', w: 1, h: 1, props: { dir: DIR, ledge: { type: 'bool', label: 'Turn at ledges', def: true }, speed: { type: 'num', label: 'Speed', min: 10, max: 80, step: 2, def: 30 } } },
  urchin: { label: 'Spike Urchin', cat: 'enemy', w: 1, h: 1, props: { dir: DIR, ledge: { type: 'bool', label: 'Turn at ledges', def: false }, speed: { type: 'num', label: 'Speed', min: 10, max: 80, step: 2, def: 24 } } },
  bat: { label: 'Cave Flutter', cat: 'enemy', w: 1, h: 1, props: { dir: DIR, range: { type: 'num', label: 'Patrol (tiles)', min: 1, max: 16, step: 1, def: 5 }, amp: { type: 'num', label: 'Wave height', min: 0, max: 6, step: 0.5, def: 1.5 }, speed: { type: 'num', label: 'Speed', min: 10, max: 90, step: 2, def: 40 } } },
  hopper: { label: 'Leap Frog', cat: 'enemy', w: 1, h: 1, props: { power: { type: 'num', label: 'Jump power', min: 150, max: 420, step: 10, def: 260 }, interval: { type: 'num', label: 'Interval (s)', min: 0.4, max: 4, step: 0.1, def: 1.4 } } },
  cannon: { label: 'Snow Cannon', cat: 'enemy', w: 1, h: 1, props: { dir: DIR, interval: { type: 'num', label: 'Interval (s)', min: 0.6, max: 6, step: 0.1, def: 2.2 }, speed: { type: 'num', label: 'Shot speed', min: 40, max: 200, step: 5, def: 85 } } },
  drone: { label: 'Buzz Drone', cat: 'enemy', w: 1, h: 1, props: { speed: { type: 'num', label: 'Speed', min: 10, max: 80, step: 2, def: 32 }, range: { type: 'num', label: 'Sight (tiles)', min: 2, max: 16, step: 1, def: 8 } } },
  slammer: { label: 'Ice Slammer', cat: 'enemy', w: 2, h: 2, props: { range: { type: 'num', label: 'Trigger width (tiles)', min: 1, max: 6, step: 1, def: 2 } } },
  walrus: { label: 'Boss: Grand Walrus', cat: 'enemy', w: 2, h: 2, unique: true, props: { hp: { type: 'num', label: 'Hit points', min: 1, max: 12, step: 1, def: 4 } } },

  coin: { label: 'Coin', cat: 'item', w: 1, h: 1, props: {} },
  gem: { label: 'Aurora Gem', cat: 'item', w: 1, h: 1, props: {} },
  fish: { label: 'Fish snack (+heart)', cat: 'item', w: 1, h: 1, props: {} },
  feather: { label: 'Wing Feather (double jump)', cat: 'item', w: 1, h: 1, props: {} },
  orb: { label: 'Snow Orb (snowballs)', cat: 'item', w: 1, h: 1, props: {} },
  star: { label: 'Aurora Star (invincible)', cat: 'item', w: 1, h: 1, props: {} },
  hourglass: { label: 'Hourglass (+20s)', cat: 'item', w: 1, h: 1, props: {} },
  key: { label: 'Key', cat: 'item', w: 1, h: 1, props: { color: COLOR } },

  door: { label: 'Locked door', cat: 'mech', w: 1, h: 2, props: { color: COLOR } },
  spring: { label: 'Spring', cat: 'mech', w: 1, h: 1, props: { power: { type: 'num', label: 'Power', min: 300, max: 700, step: 20, def: 480 } } },
  platform: { label: 'Glide platform', cat: 'mech', w: 3, h: 1, resizable: true, props: { width: { type: 'num', label: 'Width (tiles)', min: 1, max: 8, step: 1, def: 3 }, ...PATH_PROPS } },
  dropplat: { label: 'Drop platform', cat: 'mech', w: 3, h: 1, resizable: true, props: { width: { type: 'num', label: 'Width (tiles)', min: 1, max: 8, step: 1, def: 3 } } },
  saw: { label: 'Frost saw', cat: 'mech', w: 1, h: 1, props: { ...PATH_PROPS, axis: { ...PATH_PROPS.axis, def: 'h' }, range: { ...PATH_PROPS.range, def: 4 }, speed: { ...PATH_PROPS.speed, def: 50 } } },
};
export const ENT_CATS = [['core', 'Core'], ['enemy', 'Enemies'], ['item', 'Items'], ['mech', 'Mechanics']];

export function entDefaults(type) {
  const d = ENT_DEFS[type]; const p = {};
  if (d) for (const k in d.props) p[k] = d.props[k].def;
  return p;
}
export function entSize(e) {
  const d = ENT_DEFS[e.type] || { w: 1, h: 1 };
  const w = d.resizable && e.props && e.props.width ? e.props.width : d.w;
  return { w, h: d.h };
}
// inclusive cell rect of entity
export function entRect(e) {
  const s = entSize(e);
  return { x0: e.x, y0: e.y - s.h + 1, x1: e.x + s.w - 1, y1: e.y };
}

export const THEMES = {
  ice: { name: 'Frostbite Fields', music: 'frost', backdrop: 'ice' },
  forest: { name: 'Pine Hollow', music: 'pines', backdrop: 'forest' },
  cave: { name: 'Crystal Caverns', music: 'crystal', backdrop: 'cave' },
  volcano: { name: 'Ember Forge', music: 'ember', backdrop: 'volcano' },
};
export const THEME_LIST = Object.keys(THEMES);
export const BACKDROPS = { ice: 'Aurora peaks', forest: 'Pine hills', cave: 'Crystal depths', volcano: 'Ember sky', night: 'Starry night', none: 'Plain sky' };
export const MUSIC = { frost: 'Frost Frolic', pines: 'Pine Hollow Hike', crystal: 'Crystal Drift', ember: 'Ember March', night: 'Night Waddle', boss: 'Walrus Rumble', none: 'Silence' };

// Sprite manifest: name -> {n frames, w, h px}. All face RIGHT. Used by getSprite(name, frame, theme).
export const SPRITES = {
  hero_idle: { n: 4, w: 16, h: 16 }, hero_run: { n: 6, w: 16, h: 16 }, hero_jump: { n: 1, w: 16, h: 16 },
  hero_fall: { n: 1, w: 16, h: 16 }, hero_duck: { n: 1, w: 16, h: 16 }, hero_slide: { n: 1, w: 16, h: 16 },
  hero_hurt: { n: 1, w: 16, h: 16 }, hero_climb: { n: 2, w: 16, h: 16 }, hero_wall: { n: 1, w: 16, h: 16 },
  hero_dead: { n: 1, w: 16, h: 16 }, hero_win: { n: 4, w: 16, h: 16 },
  fx_wings: { n: 2, w: 16, h: 16 },
  crab_walk: { n: 2, w: 16, h: 16 }, crab_squash: { n: 1, w: 16, h: 16 },
  urchin_walk: { n: 2, w: 16, h: 16 }, bat_fly: { n: 2, w: 16, h: 16 },
  hopper_idle: { n: 1, w: 16, h: 16 }, hopper_jump: { n: 1, w: 16, h: 16 },
  cannon: { n: 1, w: 16, h: 16 }, cannonball: { n: 1, w: 8, h: 8 }, snowball: { n: 1, w: 8, h: 8 },
  drone: { n: 2, w: 16, h: 16 },
  slammer_idle: { n: 1, w: 32, h: 32 }, slammer_angry: { n: 1, w: 32, h: 32 },
  walrus_walk: { n: 2, w: 32, h: 32 }, walrus_hurt: { n: 1, w: 32, h: 32 }, walrus_charge: { n: 2, w: 32, h: 32 },
  coin: { n: 4, w: 16, h: 16 }, gem: { n: 4, w: 16, h: 16 }, fish: { n: 2, w: 16, h: 16 },
  feather: { n: 2, w: 16, h: 16 }, orb: { n: 2, w: 16, h: 16 }, star: { n: 2, w: 16, h: 16 },
  hourglass: { n: 2, w: 16, h: 16 },
  key_gold: { n: 2, w: 16, h: 16 }, key_ruby: { n: 2, w: 16, h: 16 }, key_azure: { n: 2, w: 16, h: 16 },
  door_gold: { n: 1, w: 16, h: 32 }, door_ruby: { n: 1, w: 16, h: 32 }, door_azure: { n: 1, w: 16, h: 32 },
  sign: { n: 1, w: 16, h: 16 },
  spring: { n: 2, w: 16, h: 16 }, // frame 0 compressed, 1 extended
  checkpoint_off: { n: 1, w: 16, h: 32 }, checkpoint_on: { n: 2, w: 16, h: 32 },
  goal: { n: 2, w: 32, h: 32 },
  saw: { n: 2, w: 16, h: 16 },
  // platform pieces take a theme: 16x8 each
  plat_l: { n: 1, w: 16, h: 8 }, plat_m: { n: 1, w: 16, h: 8 }, plat_r: { n: 1, w: 16, h: 8 },
  drop_l: { n: 1, w: 16, h: 8 }, drop_m: { n: 1, w: 16, h: 8 }, drop_r: { n: 1, w: 16, h: 8 },
  heart: { n: 2, w: 8, h: 8 }, // full, empty (HUD / particles)
};

export const SFX = ['jump', 'doublejump', 'land', 'coin', 'gem', 'stomp', 'hurt', 'die', 'powerup', 'spring', 'break', 'bump',
  'key', 'door', 'checkpoint', 'goal', 'shoot', 'snowball', 'bosshit', 'tick', 'select', 'click', 'error', 'pause', 'slide',
  'walljump', 'crumble', 'slam', 'splash', 'extra', 'win_jingle', 'lose_jingle', 'start_jingle'];
