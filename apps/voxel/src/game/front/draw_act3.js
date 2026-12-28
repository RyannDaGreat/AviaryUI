/**
 * The set pieces of Act III (draw.js hands them the same column kit and helpers as draw_big.js and draw_act2.js): the Dustroad roadblock, the Ironspan viaduct's deck (with the Blast Kegs
 * of the demolition on it), the carrier of Longshore and its gangway, the coast gun's emplacement, the flak nest, Skyhammer's stronghold, Ironhold's dais and the flag. Each takes
 * (c, p, I, K): the column kit, the piece {x, z, gy, mission}, the block ids (draw.js `ids`) and the helpers {pad, hash01, bagOf}. Like every piece they face west and are at most
 * 2 * pieces.js REACH + 1 wide along x (a long thing is several pieces side by side).
 */
import {centreZ} from "./route.js";
import {SEA_Y} from "./age.js";
import {CHARGES, CANYON, CARRIER, DECK} from "./act3.js";

/** Roadblock: half length along z of the barricade, half width of the gap for the trucks, wall height, the watch box's height (the guard on top stands on it) and its offset from the road's middle (beside the gap, never in it), how far the levelled pad reaches west and east of the barricade. */
const BLOCK = {half: 17, gap: 3, up: 2, watch: 4, watchAt: -6, padWest: 4, padEast: 10};
/** Carrier: the hull's depth under the water line (blocks), the bow's length (where the hull narrows), the island's x range from the deck's west end and its height, the length of the gangway. */
const SHIP = {draft: 16, bow: 16, island: [44, 54], islandUp: 9, lamp: 8, gangway: 18};
/** Coast gun: half side of the platform and its height over the ground. Flak nest: radius of the sandbag ring. Stronghold: radius of the wall, the wall's height, half side of the command bunker. Dais: radius. Flag: pole height. */
const EMPLACEMENT = {half: 4, up: 2}, FLAK = {radius: 3}, FORT = {radius: 12, wall: 3, bunker: 3}, DAIS = {radius: 16, centre: 3}, FLAG = {pole: 16, banner: [8, 4]};

export const ACT3_DRAW = {
  /** A roadblock: a sandbag barricade across the road with a gap in the middle for the trucks, two wrecked cars, a watch box on legs behind it and iron beams in front. */
  roadblock(c, p, I, K) {
    const {x, z, gy} = p, bag = K.bagOf(I, p);
    K.pad(c, I, p, x - BLOCK.padWest, z - BLOCK.half, x + BLOCK.padEast, z + BLOCK.half); // one height from the guards to the armoured car
    for (let dz = -BLOCK.half; dz <= BLOCK.half; dz++) if (Math.abs(dz) > BLOCK.gap) c.box(x, gy + 1, z + dz, x, gy + BLOCK.up, z + dz, dz % 5 === 0 ? I.supply : bag);
    for (const dz of [-9, 9]) { c.box(x + 1, gy + 1, z + dz - 1, x + 3, gy + 2, z + dz + 1, I.hull); c.box(x + 1, gy + 3, z + dz, x + 2, gy + 3, z + dz, I.hull); }
    for (const dz of [-6, 6]) { c.box(x - 3, gy + 1, z + dz, x - 3, gy + 1, z + dz, I.plate); c.box(x - 3, gy + 1, z + dz - 1, x - 3, gy + 1, z + dz + 1, I.plate); }
    for (const [sx, sz] of [[-3, -1], [-1, -1], [-3, 1], [-1, 1]]) c.box(x + sx, gy + 1, z + BLOCK.watchAt + sz, x + sx, gy + BLOCK.watch - 1, z + BLOCK.watchAt + sz, I.plate);
    c.box(x - 3, gy + BLOCK.watch, z + BLOCK.watchAt - 1, x - 1, gy + BLOCK.watch, z + BLOCK.watchAt + 1, I.planks);
    c.set(x + 3, gy + 1, z - 5, I.ammo); c.set(x + 3, gy + 1, z + 5, I.foot);
  },
  /**
   * A 24 block piece of the viaduct: a plate deck on the road's line with rail edges, a truss of posts and a top beam on both sides, brick pylons to the canyon floor, and the Blast Kegs of
   * the demolition on the deck at CHARGES.xs. p.gy is the deck's height.
   */
  viaduct(c, p, I) {
    const {x, gy} = p, {half} = DECK;
    for (let dx = -12; dx < 12; dx++) {
      const xx = x + dx, zc = Math.round(centreZ(xx));
      c.box(xx, gy - 1, zc - half, xx, gy, zc + half, I.plate);
      c.box(xx, gy, zc - 2, xx, gy, zc + 2, I.grating); // the track's bed
      for (const side of [-1, 1]) {
        c.set(xx, gy + DECK.truss, zc + side * half, I.plate); // the top beam
        if (((xx % DECK.post) + DECK.post) % DECK.post === 0) c.box(xx, gy + 1, zc + side * half, xx, gy + DECK.truss - 1, zc + side * half, I.plate);
        else c.set(xx, gy + 1, zc + side * half, I.grating);
      }
      if (((xx - CANYON.x0) % DECK.pylon + DECK.pylon) % DECK.pylon === 0) for (const side of [-1, 1]) c.box(xx - DECK.pylonHalf, gy - DECK.down, zc + side * (half - 1) - DECK.pylonHalf, xx + DECK.pylonHalf, gy - 2, zc + side * (half - 1) + DECK.pylonHalf, I.brick);
      if (CHARGES.xs.includes(xx)) c.set(xx, gy + 1, zc + CHARGES.dz, I.keg);
    }
  },
  /** The gangway: a plate ramp from the shore to the carrier's deck, a rail on both sides. p.gy is the carrier's deck height; it is drawn 18 blocks west of the first deck segment. */
  gangway(c, p, I) {
    const {x, gy} = p;
    for (let dx = -SHIP.gangway / 2; dx < SHIP.gangway / 2; dx++) {
      const xx = x + dx, zc = Math.round(centreZ(xx));
      c.box(xx, gy - 5, zc - 3, xx, gy, zc + 3, I.plate);
      for (const side of [-3, 3]) c.set(xx, gy + 1, zc + side, I.grating);
    }
  },
  /**
   * A 24 block piece of the carrier: a solid hull under the water line, plate sides above it (the bow narrows), a flat plate deck with a painted centre line, lamps along both edges and
   * the island (a tower with a glass bridge and an aerial) on the north side. p.gy is the flight deck's height.
   */
  carrier(c, p, I) {
    const {x, gy} = p, {half} = CARRIER;
    for (let dx = -12; dx < 12; dx++) {
      const xx = x + dx, zc = Math.round(centreZ(xx)), w = Math.max(3, Math.round(half - Math.max(0, xx - (CARRIER.x1 - SHIP.bow)) * 0.8));
      c.box(xx, SEA_Y - SHIP.draft, zc - w, xx, SEA_Y, zc + w, I.hull); // under the water line: solid
      c.box(xx, SEA_Y + 1, zc - w, xx, gy - 1, zc + w, 0);
      for (const side of [-w, w]) c.box(xx, SEA_Y + 1, zc + side, xx, gy - 1, zc + side, I.plate);
      c.box(xx, gy, zc - w, xx, gy, zc + w, I.slate);
      if ((xx & 3) === 0) c.set(xx, gy, zc, I.plaster);
      if (((xx - CARRIER.x0) % SHIP.lamp) === 0) for (const side of [-w, w]) c.set(xx, gy + 1, zc + side, I.lantern);
      const into = xx - CARRIER.x0;
      if (into >= SHIP.island[0] && into <= SHIP.island[1]) {
        c.box(xx, gy + 1, zc + w - 3, xx, gy + SHIP.islandUp, zc + w, I.plate);
        c.box(xx, gy + SHIP.islandUp - 3, zc + w - 3, xx, gy + SHIP.islandUp - 2, zc + w - 3, I.glass);
        c.box(xx, gy + SHIP.islandUp + 1, zc + w - 3, xx, gy + SHIP.islandUp + 1, zc + w, I.slate);
      }
      if (into === SHIP.island[0] + 4) c.box(xx, gy + SHIP.islandUp + 2, zc + w - 1, xx, gy + SHIP.islandUp + 6, zc + w - 1, I.plate);
    }
  },
  /** A coast gun's emplacement: a raised brick platform with a sandbag rim and steps up its east side. The gun (a creature) stands on top, with a crew at its feet. */
  coastgun(c, p, I, K) {
    const {x, z, gy} = p, h = EMPLACEMENT.half, bag = K.bagOf(I, p);
    K.pad(c, I, p, x - h - 3, z - h - 1, x + h + 3, z + h + 1);
    c.box(x - h, gy + 1, z - h, x + h, gy + EMPLACEMENT.up, z + h, I.brick);
    for (let k = -h; k <= h; k++) for (const [ax, az] of [[x + k, z - h], [x + k, z + h], [x - h, z + k], [x + h, z + k]]) c.set(ax, gy + EMPLACEMENT.up + 1, az, bag);
    c.box(x + h + 1, gy + 1, z - 1, x + h + 1, gy + 1, z + 1, I.brick); c.set(x + h, gy + EMPLACEMENT.up + 1, z, 0); // the steps up
    c.set(x - h - 1, gy + 1, z - 2, I.ammo); c.set(x - h - 1, gy + 1, z + 2, I.ammo);
  },
  /** A flak nest: a ring of two-high sandbags open to the east, a plate pedestal in the middle and ammunition crates against the ring. */
  flaknest(c, p, I, K) {
    const {x, z, gy} = p, r = FLAK.radius, bag = K.bagOf(I, p);
    K.pad(c, I, p, x - r - 2, z - r - 2, x + r + 2, z + r + 2);
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const d = Math.hypot(dx, dz);
      if (d > r - 0.6 && d < r + 0.6 && !(dx > 1 && Math.abs(dz) < 2)) c.box(x + dx, gy + 1, z + dz, x + dx, gy + 2, z + dz, bag);
    }
    c.box(x - 1, gy + 1, z - 1, x + 1, gy + 1, z + 1, I.plate);
    c.set(x - r + 1, gy + 1, z - 1, I.ammo); c.set(x - r + 1, gy + 1, z + 1, I.supply);
  },
  /**
   * A stronghold: a round brick wall with crenels and a gap on the west side, a plate floor, a slate command bunker in the middle with a roof the crew stands on, a radar mast with a
   * lamp, and plate rings where the two flak guns stand ([-9, 0] and [9, 9] from the anchor). The squadron's bombs break all of it.
   */
  stronghold(c, p, I, K) {
    const {x, z, gy} = p, R = FORT.radius, b = FORT.bunker;
    K.pad(c, I, p, x - R - 2, z - R - 2, x + R + 2, z + R + 2);
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const d = Math.hypot(dx, dz);
      if (d > R + 0.5) continue;
      if (d > R - 1.5) { if (!(dx < -R + 3 && Math.abs(dz) <= 2)) c.box(x + dx, gy + 1, z + dz, x + dx, gy + FORT.wall + ((dx + dz) & 1), z + dz, I.brick); }
      else c.set(x + dx, gy, z + dz, I.plate);
    }
    c.box(x - b, gy + 1, z - b, x + b, gy + FORT.wall + 1, z + b, I.slate); c.box(x - b + 1, gy + 1, z - b + 1, x + b - 1, gy + FORT.wall, z + b - 1, 0);
    c.box(x - b, gy + 1, z - 1, x - b, gy + 2, z + 1, 0); // the door, west
    c.box(x, gy + FORT.wall + 2, z, x, gy + FORT.wall + 9, z, I.plate); c.set(x, gy + FORT.wall + 10, z, I.lantern); // the radar mast
    for (const [fx, fz] of [[-9, 0], [9, 9]]) c.box(x + fx - 2, gy, z + fz - 2, x + fx + 2, gy, z + fz + 2, I.grating);
    c.set(x + b - 1, gy + 1, z, I.armoury);
  },
  /** The dais of the Colossus: a round plate floor in the courtyard with a ring of grating, eight lamps on posts and a brick bull's eye in the middle. */
  dais(c, p, I) {
    const {x, z, gy} = p, R = DAIS.radius;
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const d = Math.hypot(dx, dz);
      if (d > R + 0.5) continue;
      c.box(x + dx, gy - 3, z + dz, x + dx, gy - 1, z + dz, I.stone);
      c.set(x + dx, gy, z + dz, d <= DAIS.centre ? I.brick : d > R - 2 ? I.grating : I.plate);
    }
    for (let i = 0; i < 8; i++) { const t = i / 8 * Math.PI * 2, ax = x + Math.round(Math.cos(t) * (R - 1)), az = z + Math.round(Math.sin(t) * (R - 1)); c.box(ax, gy + 1, az, ax, gy + 3, az, I.plate); c.set(ax, gy + 4, az, I.lantern); }
    c.box(x - R, gy + 1, z, x - R, gy + 5, z, 0);
  },
  /** The flag at the end of the front: a tall plate pole with a lamp on top and a banner of red brick. */
  flag(c, p, I) {
    const {x, z, gy} = p, [w, h] = FLAG.banner;
    c.box(x - 1, gy + 1, z - 1, x + 1, gy + 1, z + 1, I.plate);
    c.box(x, gy + 2, z, x, gy + FLAG.pole, z, I.plate); c.set(x, gy + FLAG.pole + 1, z, I.lantern);
    c.box(x, gy + FLAG.pole - h, z + 1, x, gy + FLAG.pole - 1, z + w, I.redBrick);
  },
};
