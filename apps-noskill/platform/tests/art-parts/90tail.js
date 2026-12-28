// ---------------------------------------------------------------- sprite dispatch
const SPRITE_PAINT = {
  ...HERO_FRAMES,
  crab_walk: (f) => crabDraw(f, false), crab_squash: () => crabDraw(0, true),
  urchin_walk: (f) => urchinDraw(f), bat_fly: (f) => batDraw(f),
  hopper_idle: () => hopperDraw(false), hopper_jump: () => hopperDraw(true),
  cannon: () => cannonDraw(), cannonball: () => ballDraw('cannonball'), snowball: () => ballDraw('snowball'),
  drone: (f) => droneDraw(f),
  slammer_idle: () => slammerDraw(false), slammer_angry: () => slammerDraw(true),
  walrus_walk: (f) => walrusDraw({ dy: f ? -1 : 0, flip: f ? 2 : -1 }),
  walrus_hurt: () => walrusDraw({ eye: 'squeeze', dy: 1, hx: -1, hy: 1, crownDy: 3, flip: -2 }),
  walrus_charge: (f) => walrusDraw({ angry: true, hx: 2, hy: 2, dy: f ? 0 : 1, flip: f ? 3 : -3, steam: true, lines: true, crownDy: 1 }),
  coin: coinDraw, gem: gemDraw, fish: fishDraw, feather: featherDraw, orb: orbDraw, star: starDraw, hourglass: hourglassDraw,
  key_gold: (f) => keyDraw('gold', f), key_ruby: (f) => keyDraw('ruby', f), key_azure: (f) => keyDraw('azure', f),
  door_gold: () => doorDraw('gold'), door_ruby: () => doorDraw('ruby'), door_azure: () => doorDraw('azure'),
  sign: () => signDraw(), spring: springDraw,
  checkpoint_off: () => checkpointDraw(false, 0), checkpoint_on: (f) => checkpointDraw(true, f),
  goal: goalDraw, saw: sawDraw,
  heart: (f) => heartDraw(f === 0),
};
const _sprites = new Map();
export function getSprite(name, frame = 0, themeId = 'ice') {
  const def = SPRITES[name];
  const n = def ? def.n : 1;
  const f = (((frame | 0) % n) + n) % n;
  const themed = /^(plat|drop)_[lmr]$/.test(name);
  const th = PAL[themeId] ? themeId : 'ice';
  const key = name + '|' + f + (themed ? '|' + th : '');
  let c = _sprites.get(key);
  if (c) return c;
  if (def) {
    if (themed) c = platDraw(name.slice(0, 4), name[5], th);
    else if (SPRITE_PAINT[name]) c = SPRITE_PAINT[name](f);
  }
  if (!c) { // placeholder
    const [cc, g] = newCanvas(def ? def.w : 16, def ? def.h : 16); c = cc;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) px(g, x, y, ((x >> 2) + (y >> 2)) & 1 ? '#ff00ff' : '#400040');
  }
  _sprites.set(key, c);
  return c;
}

// entity type -> representative sprite name(s)
export const ENTITY_SPRITE = {
  start: 'hero_idle', goal: 'goal', checkpoint: 'checkpoint_off', sign: 'sign',
  crab: 'crab_walk', urchin: 'urchin_walk', bat: 'bat_fly', hopper: 'hopper_idle', cannon: 'cannon', drone: 'drone',
  slammer: 'slammer_idle', walrus: 'walrus_walk',
  coin: 'coin', gem: 'gem', fish: 'fish', feather: 'feather', orb: 'orb', star: 'star', hourglass: 'hourglass',
  key: 'key_gold', door: 'door_gold', spring: 'spring', platform: 'plat_m', dropplat: 'drop_m', saw: 'saw',
};

// palette icon: kind 'tile' (id = tile id) or 'ent' (id = entity type). Returns an integer-scaled canvas (size x size).
const _icons = new Map();
export function iconCanvas(kind, id, themeId = 'ice', size = 32) {
  const th = PAL[themeId] ? themeId : 'ice';
  const key = kind + '|' + id + '|' + th + '|' + size;
  let out = _icons.get(key);
  if (out) return out;
  let parts = []; // [canvas, x, y]
  let w = 16, h = 16;
  try {
    if (kind === 'tile') {
      parts = [[getTile(th, Number(id), 15, 0), 0, 0]];
    } else {
      const type = String(id);
      if (type === 'platform' || type === 'dropplat') {
        const p = type === 'platform' ? 'plat' : 'drop';
        if (size >= 48) { parts = [[getSprite(p + '_l', 0, th), 0, 0], [getSprite(p + '_m', 0, th), 16, 0], [getSprite(p + '_r', 0, th), 32, 0]]; w = 48; }
        else { parts = [[getSprite(p + '_l', 0, th), 0, 0], [getSprite(p + '_r', 0, th), 16, 0]]; w = 32; }
        h = 8;
      } else {
        const sn = ENTITY_SPRITE[type];
        const s = sn && getSprite(sn, 0, th);
        if (s) { parts = [[s, 0, 0]]; w = s.width; h = s.height; }
        else {
          const [cc, g] = newCanvas(16, 16);
          for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(g, x, y, ((x >> 2) + (y >> 2)) & 1 ? '#ff00ff' : '#400040');
          parts = [[cc, 0, 0]];
        }
      }
    }
  } catch (e) { parts = []; }
  const [nat, ng] = newCanvas(w, h);
  for (const [cv, x, y] of parts) ng.drawImage(cv, x, y);
  const [o, og] = newCanvas(size, size);
  const sc = Math.max(1, Math.floor(size / Math.max(w, h)));
  let dw = w * sc, dh = h * sc;
  if (w > size || h > size) { const k = size / Math.max(w, h); dw = Math.max(1, Math.round(w * k)); dh = Math.max(1, Math.round(h * k)); }
  og.imageSmoothingEnabled = false;
  og.drawImage(nat, Math.floor((size - dw) / 2), Math.floor((size - dh) / 2), dw, dh);
  _icons.set(key, o);
  return o;
}
