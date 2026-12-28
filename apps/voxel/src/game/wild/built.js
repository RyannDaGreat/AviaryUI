/**
 * Wild places that somebody built, or crashed: a wayside shrine, a trapper's camp, a timber lookout, a beached wreck, a crashed ship, ruined walls round an
 * old well, an ice fishing hut. Each stands on a levelled yard (common.js yardPlan) and is drawn in a frame, so it turns with its seed.
 */
import {ID, BIOME, unit, turnsOf, localFrame, stampTube, stampEllipsoid, groundOf, boxAround, mix, isSoft, footing, poolPart, blockPart} from "../structures/finds/wonders/shared.js";
import {ladderOnPost} from "../structures/kit.js";
import {yardPlan, stackOnGround, critterParts, woodOf, masonryOf, biomeAt} from "./common.js";
import {fireEntities} from "./camp.js";

const {DUNES, MESA, SAVANNA, OASIS, WOODS, WEALD, GLADE, DELL, BLOOM, BOG, FROST, TAIGA, NEEDLE, PEAKS, FLATS} = BIOME;

/* ---------------- wayside shrine ---------------- */

const SHRINE = {reach: 9, yard: 6, half: 2, pillarHeight: 3, flowers: [[-3, 1], [3, -1], [-3, -2], [3, 2]], flowerBlocks: [ID.flower_marigold, ID.flower_lavender, ID.flower_daisy]};

/** Query. Plans the wayside shrine: a small paved floor under a slate roof on four pillars, an urn on an altar and a lantern, with flowers left outside. */
function planWayside(gen, spec) {
  const S = SHRINE, [wall, worn, floor] = masonryOf(biomeAt(gen, spec));
  return yardPlan(spec, S.yard, turnsOf(spec), (f, L) => {
    f.fill(-S.half, L, -S.half, S.half, L, S.half, wall);
    for (const [u, v] of [[-S.half + 1, -S.half + 1], [S.half - 1, -S.half + 1], [-S.half + 1, S.half - 1], [S.half - 1, S.half - 1]]) f.fill(u, L + 1, v, u, L + S.pillarHeight, v, ID.pillar);
    f.fill(-S.half, L + S.pillarHeight + 1, -S.half, S.half, L + S.pillarHeight + 1, S.half, ID.slate_tile);
    f.set(0, L + 1, -1, floor); f.set(0, L + 2, -1, ID.old_urn);
    f.set(0, L + 1, 1, ID.lantern);
    f.set(-1, L + 1, -1, worn); f.set(1, L + 1, -1, worn);
    S.flowers.forEach(([u, v], i) => f.set(u, L + 1, v, S.flowerBlocks[(i + spec.seed) % S.flowerBlocks.length]));
  }, critterParts(spec, biomeAt(gen, spec), S.reach, () => spec.L + 1, 1));
}

/* ---------------- trapper's camp ---------------- */

const CAMP = {reach: 14, yard: 10, fire: [5, 0], seats: [[4, 2], [6, -2], [7, 1]], tellerShare: 0.5, tent: [[-2, 1], [-1, 2], [0, 3], [1, 2], [2, 1]], tentHalf: 2, canvas: ["fluff_orange", "fluff_teal", "fluff_green", "fluff_blue", "fluff_red"], chestShare: 0.5};

/** Query. Plans the trapper's camp: a canvas A-frame tent, a fire with log seats, a drying rack, a crate and barrel, and sometimes a chest. A dog sleeps by the fire. */
function planTrapperCamp(gen, spec) {
  const C = CAMP, canvas = ID[C.canvas[spec.seed % C.canvas.length]], biome = biomeAt(gen, spec), post = woodOf(biome), rot = turnsOf(spec);
  const made = yardPlan(spec, C.yard, rot, (f, L) => {
    for (let v = -C.tentHalf; v <= C.tentHalf; v++) for (const [u, h] of C.tent) f.set(u, L + h, v, canvas);
    f.fill(-1, L + 1, 0, 1, L + 1, 0, ID.hay_bale, id => id === 0);
    f.set(C.fire[0], L, C.fire[1], ID.gravel); f.set(C.fire[0], L + 1, C.fire[1], ID.campfire);
    for (const [u, v] of C.seats) f.set(u, L + 1, v, post);
    for (const u of [-6, -3]) f.fill(u, L + 1, 4, u, L + 3, 4, ID.fence);
    f.fill(-6, L + 3, 4, -3, L + 3, 4, ID.rope_rail);
    f.set(-4, L + 1, 4, ID.fluff_white); f.set(-5, L + 1, 4, ID.fluff_white);
    f.set(-5, L + 1, -3, ID.crate); f.set(-4, L + 1, -3, ID.barrel);
    if (unit(spec, 70, 0) < C.chestShare) f.set(-3, L + 1, -3, ID.vault_chest);
    f.set(0, L + 4, 0, ID.fence); // the ridge pole's end
  }, [{rect: [spec.x, spec.z, spec.x, spec.z], draw: b => b.spawn("dog", spec.x + 3, spec.L + 1, spec.z + 2)}]);
  return {...made, entities: fireEntities(spec, rot, C.fire, C.seats, C.tellerShare)};
}

/* ---------------- timber lookout ---------------- */

const LOOKOUT = {reach: 10, yard: 6, legs: 2, deck: 8, ladderV: 3};

/** Query. Plans the timber lookout: four log legs braced across, a plank deck with a rail, a ladder up one side and a shingle roof with a lantern. */
function planLookout(gen, spec) {
  const T = LOOKOUT, log = woodOf(biomeAt(gen, spec));
  return yardPlan(spec, T.yard, turnsOf(spec), (f, L) => {
    const top = L + T.deck, legs = [[-T.legs, -T.legs], [T.legs, -T.legs], [-T.legs, T.legs], [T.legs, T.legs]];
    for (const [u, v] of legs) f.fill(u, L, v, u, top + 3, v, log);
    f.fill(-T.legs, L + 4, -T.legs, T.legs, L + 4, -T.legs, ID.oak_planks); f.fill(-T.legs, L + 4, T.legs, T.legs, L + 4, T.legs, ID.oak_planks);
    f.fill(-T.legs, top, -T.legs, T.legs, top, T.legs, ID.oak_planks);
    for (let i = -T.legs; i <= T.legs; i++) for (const [u, v] of [[i, -T.legs], [i, T.legs], [-T.legs, i], [T.legs, i]]) if (!(u === 0 && v === T.legs)) f.set(u, top + 1, v, ID.fence);
    ladderOnPost(f, 0, T.ladderV, L + 1, top, 2, log);
    f.fill(-T.legs - 1, top + 4, -T.legs - 1, T.legs + 1, top + 4, T.legs + 1, ID.shingle_red);
    f.set(0, top + 3, 0, ID.hang_lantern); // hangs from the roof
  });
}

/* ---------------- beached wreck ---------------- */

const WRECK = {reach: 16, yard: 12, half: 9, beam: 3.3, sides: 2, mastAt: -2, mastHeight: 8, mastBroken: 5};

/** Pure function. Half width of the hull at length position v (0 at the middle): a long rounded boat. @example hullWidth(0, WRECK) // 3 */
export const hullWidth = (v, W = WRECK) => Math.round(W.beam * Math.sqrt(Math.max(0, 1 - (v / (W.half + 0.5)) ** 2)));

/** Query. Plans the beached wreck: a wooden hull stranded on its side-planks with a broken mast, a torn sail, barrels and a chest in the hold. */
function planWreck(gen, spec) {
  const W = WRECK;
  return yardPlan(spec, W.yard, turnsOf(spec), (f, L) => {
    for (let v = -W.half; v <= W.half; v++) {
      const w = hullWidth(v, W), rise = Math.abs(v) > W.half - 3 ? 1 : 0;
      for (let u = -w; u <= w; u++) f.set(u, L + 1, v, ID.oak_planks);
      for (const u of [-w, w]) f.fill(u, L + 2, v, u, L + 1 + W.sides + rise, v, unit(spec, 71, u, 0, v) < 0.2 ? ID.bog_planks : ID.oak_planks);
      if (unit(spec, 72, v) < 0.25 && w > 0) f.set(w, L + 2 + W.sides + rise, v, ID.oak_planks); // a rib standing proud
    }
    f.fill(0, L + 2, W.mastAt, 0, L + 1 + W.mastBroken, W.mastAt, ID.oak_log);
    f.set(0, L + 2 + W.mastBroken, W.mastAt, ID.fence);
    for (let u = -2; u <= 2; u++) for (let y = 0; y < 3; y++) if (unit(spec, 73, u, y, 0) < 0.7) f.set(u, L + 2 + W.mastBroken - 1 - y, W.mastAt + 1, ID.fluff_white);
    f.set(-2, L + 2, 3, ID.barrel); f.set(2, L + 2, 4, ID.barrel); f.set(-1, L + 2, 5, ID.crate);
    f.set(1, L + 2, -5, ID.vault_chest);
    f.set(0, L + 2, W.half - 1, ID.rubble); f.set(1, L + 1, W.half + 1, ID.rubble); f.set(-2, L + 1, -W.half - 1, ID.rubble);
  });
}

/* ---------------- crashed ship ---------------- */

const SHIP = {reach: 26, noseV: -12, tailV: 5, noseY: -2, tailY: 5, noseR: 3.4, tailR: 4.4, wall: 1.1, lampShare: 0.04, berm: {v: -16, r: 4, h: 2}, scorch: 12, breach: {v: -2, u: 3, y: 1, r: 2.2}, chest: [5, 7]};

/** Query. Plans the crashed ship: a copper hull driven nose first into the ground, a breach in its flank, a berm thrown up ahead of it and a scorched ring round it. */
function planCrashedShip(gen, spec) {
  const S = SHIP, L = spec.L, frame = localFrame(spec, turnsOf(spec)), rect = boxAround(spec.x, spec.z, S.reach);
  const lamp = (x, y, z) => unit(spec, 74, x, y, z) < S.lampShare ? ID.moonlamp : ID.copper_hull;
  const draw = b => {
    const nose = frame.pt(0, L + S.noseY, S.noseV), tail = frame.pt(0, L + S.tailY, S.tailV);
    stampTube(b, nose, tail, S.noseR, S.tailR, lamp);
    stampTube(b, nose, tail, S.noseR - S.wall, S.tailR - S.wall, ID.air);
    const [bu, by, bv] = [S.breach.u, L + S.breach.y + 2, S.breach.v];
    const [bx, , bz] = frame.pt(bu, by, bv);
    stampEllipsoid(b, bx, by, bz, S.breach.r, S.breach.r, S.breach.r, ID.air, id => id === ID.copper_hull || id === ID.moonlamp);
    const [px, , pz] = frame.pt(0, 0, S.berm.v);
    stampEllipsoid(b, px, L, pz, S.berm.r, S.berm.h, S.berm.r, (x, y, z) => unit(spec, 75, x, y, z) < 0.4 ? ID.rubble : ID.dirt, id => id === 0 || isSoft(id));
    for (let k = 0; k < 6; k++) { // plates torn off the hull, lying about
      const [x, , z] = frame.pt(Math.round((unit(spec, 76, k) - 0.5) * 16), 0, Math.round(S.noseV + unit(spec, 77, k) * 26)), g = b.groundAt(x, z);
      if (b.inside(x, z)) b.set(x, g + 1, z, k % 2 ? ID.iron_grating : ID.copper_hull);
    }
  };
  const scorch = {rect, draw: b => {
    const [cx, , cz] = frame.pt(0, 0, 0);
    for (let z = Math.max(b.z0, cz - S.scorch); z <= Math.min(b.z1, cz + S.scorch); z++) for (let x = Math.max(b.x0, cx - S.scorch); x <= Math.min(b.x1, cx + S.scorch); x++) {
      const d = Math.hypot(x - cx, z - cz);
      if (d > S.scorch || unit(spec, 78, x, 0, z) < d / S.scorch) continue;
      const g = b.groundAt(x, z);
      b.fill(x, g + 1, z, x, g + 2, z, 0, id => id !== 0 && isSoft(id));
      b.set(x, g, z, unit(spec, 79, x, 0, z) < 0.5 ? ID.basalt : ID.slagrock);
    }
  }};
  const [cx, , cz] = frame.pt(S.chest[0], 0, S.chest[1]), chest = blockPart(cx, groundOf(gen, cx, cz) + 1, cz, ID.vault_chest);
  return {rect, parts: [scorch, {rect, draw}, chest, ...critterParts(spec, biomeAt(gen, spec), S.reach, (x, z) => groundOf(gen, x, z) + 1, 1)]};
}

/* ---------------- ruined walls round a well ---------------- */

const RUINS = {reach: 26, yard: 22, rooms: [[-12, -10, 3, 3], [11, -9, 4, 3], [-10, 9, 3, 4], [12, 10, 3, 3]], wallMax: 3, pillars: 7, pillarRing: [9, 20], well: 2, openShare: 0.12};

/** Query. Plans the ruins field: four roofless rooms with broken walls round a stone well, with pillar stumps standing about, a chest in one room. */
function planRuinField(gen, spec) {
  const R = RUINS, biome = biomeAt(gen, spec), [wall, worn] = masonryOf(biome), rot = turnsOf(spec);
  const frame = localFrame(spec, rot), rect = boxAround(spec.x, spec.z, R.reach);
  const draw = b => {
    const at = (u, v) => frame.pt(u, 0, v), put = (u, v, h, id) => { const [x, , z] = at(u, v); if (b.inside(x, z)) { const g = b.groundAt(x, z); clearSoftAbove(b, x, z, g); b.fill(x, g + 1, z, x, g + h, z, id); } };
    R.rooms.forEach(([cu, cv, hu, hv], i) => {
      for (let v = cv - hv; v <= cv + hv; v++) for (let u = cu - hu; u <= cu + hu; u++) {
        if (Math.abs(u - cu) !== hu && Math.abs(v - cv) !== hv) continue;
        const [x, , z] = at(u, v), r = unit(spec, 80, x, 0, z);
        if (r < R.openShare) continue;
        put(u, v, Math.floor(r * (R.wallMax + 1)), r < 0.5 ? worn : wall);
      }
      if (i === 1) put(cu, cv, 1, ID.vault_chest);
    });
    for (let i = 0; i < R.pillars; i++) {
      const a = unit(spec, 81, i) * Math.PI * 2, d = mix(R.pillarRing[0], R.pillarRing[1], unit(spec, 82, i));
      put(Math.round(Math.cos(a) * d), Math.round(Math.sin(a) * d), 1 + (i % 4), ID.pillar);
    }
    for (let v = -R.well; v <= R.well; v++) for (let u = -R.well; u <= R.well; u++) {
      const [x, , z] = at(u, v);
      if (!b.inside(x, z)) continue;
      const g = b.groundAt(x, z);
      if (Math.abs(u) < R.well && Math.abs(v) < R.well) { b.fill(x, g - 2, z, x, g, z, ID.water_8); b.fill(x, g + 1, z, x, g + 3, z, 0, isSoft); } else put(u, v, 1, wall);
    }
  };
  return {rect, parts: [{rect, draw}, ...critterParts(spec, biome, R.reach, (x, z) => groundOf(gen, x, z) + 1, 2)]};
}

/** Command. Clears plants and leaves above a ground cell so a wall can stand there (trees keep their trunks out of it). */
const clearSoftAbove = (b, x, z, g) => b.fill(x, g + 1, z, x, g + 5, z, 0, id => id !== 0 && isSoft(id));

/* ---------------- ice fishing hole ---------------- */

const ICE = {reach: 16, pool: 6, hole: [[1, 1], [-2, 0]], hutAt: [-11, 0], hutHalf: 2};

/** Query. Plans the ice fishing hole: a frozen pond with two open holes and a plank hut on the shore, a lantern at its door, penguins by the water. */
function planIceHole(gen, spec) {
  const I = ICE, L = spec.L, rot = turnsOf(spec), frame = localFrame(spec, rot), rect = boxAround(spec.x, spec.z, I.reach), pool = poolPart(spec.x, spec.z, L, I.pool, 2, 3);
  const holes = I.hole.map(([u, v]) => { const [x, , z] = frame.pt(u, 0, v); return `${x},${z}`; });
  const ice = {rect, draw: b => {
    for (let z = Math.max(b.z0, spec.z - I.pool); z <= Math.min(b.z1, spec.z + I.pool); z++) for (let x = Math.max(b.x0, spec.x - I.pool); x <= Math.min(b.x1, spec.x + I.pool); x++) {
      if (Math.hypot(x - spec.x, z - spec.z) <= I.pool && !holes.includes(`${x},${z}`)) b.set(x, L, z, unit(spec, 83, x, 0, z) < 0.15 ? ID.packedsnow : ID.ice);
    }
  }};
  const hut = {rect, draw: b => {
    const [hx, , hz] = frame.pt(I.hutAt[0], 0, I.hutAt[1]), h = I.hutHalf, g = groundOf(gen, hx, hz);
    for (let dz = -h; dz <= h; dz++) for (let dx = -h; dx <= h; dx++) {
      const edge = Math.abs(dx) === h || Math.abs(dz) === h, door = dx === h && dz === 0;
      footing(b, hx + dx, g, hz + dz, ID.dirt);
      b.fill(hx + dx, g, hz + dz, hx + dx, g, hz + dz, ID.oak_planks);
      if (edge && !door) b.fill(hx + dx, g + 1, hz + dz, hx + dx, g + 2, hz + dz, ID.pine_planks);
      else b.fill(hx + dx, g + 1, hz + dz, hx + dx, g + 2, hz + dz, 0);
      b.set(hx + dx, g + 3, hz + dz, ID.thatch);
    }
    b.set(hx, g + 1, hz, ID.crate); b.set(hx + h + 1, g + 1, hz + 1, ID.fence); b.set(hx + h + 1, g + 2, hz + 1, ID.lantern);
  }};
  return {rect, parts: [pool, ice, hut, ...critterParts(spec, biomeAt(gen, spec), I.pool + 2, () => L + 2, 2)]};
}

/** The built types, in the shape of the finds registries (structures/finds/kinds.js). */
export const BUILT_WILD = [
  {key: "wayside_shrine", name: "Wayside Shrine", weight: 5, reach: SHRINE.reach, range: 7, pure: true, plan: planWayside,
    blurb: "A small paved shrine under a slate roof on four pillars, with an urn, a lantern and flowers left by walkers."},
  {key: "trapper_camp", name: "Trapper's Camp", weight: 4, reach: CAMP.reach, range: 7, biomes: [FLATS, WOODS, TAIGA, NEEDLE, SAVANNA, FROST, WEALD, GLADE], plan: planTrapperCamp,
    blurb: "A canvas tent, a fire with log seats, a drying rack, a crate and a barrel. A dog sleeps by the fire."},
  {key: "timber_lookout", name: "Timber Lookout", weight: 3, reach: LOOKOUT.reach, range: 7, pure: true, biomes: [PEAKS, NEEDLE, MESA, SAVANNA, FLATS, DUNES, TAIGA, FROST, WOODS], plan: planLookout,
    blurb: "A tall log frame with a plank deck, a rail and a roof, and a ladder up one side. The view is the reason it is here."},
  {key: "beached_wreck", name: "Beached Wreck", weight: 2.5, reach: WRECK.reach, range: 6, biomes: [DUNES, MESA, SAVANNA, OASIS, BOG, FROST, FLATS], plan: planWreck,
    blurb: "A wooden hull stranded far from any water, with a broken mast, a torn sail, barrels and a chest in the hold."},
  {key: "crashed_ship", name: "Crashed Ship", weight: 1.5, reach: SHIP.reach, range: 8, biomes: [FLATS, DUNES, FROST, MESA, SAVANNA, PEAKS, NEEDLE, TAIGA], plan: planCrashedShip,
    blurb: "A copper hull driven nose first into the ground, torn open on one flank, with a berm thrown up ahead of it and the ground scorched round it. A salvage chest sits in the hold."},
  {key: "ruin_field", name: "Old Foundations", weight: 3, reach: RUINS.reach, range: 8, biomes: [FLATS, WOODS, WEALD, SAVANNA, DUNES, MESA, TAIGA, FROST, GLADE, DELL, BLOOM], plan: planRuinField,
    blurb: "Four roofless rooms with broken walls round a stone well, pillar stumps standing about, a chest in one room."},
  {key: "ice_fishing", name: "Ice Fishing Hole", weight: 3, reach: ICE.reach, range: 5, pure: true, biomes: [FROST, TAIGA], plan: planIceHole,
    blurb: "A frozen pond with two open holes and a plank hut on the shore. Penguins stand by the water."},
];
