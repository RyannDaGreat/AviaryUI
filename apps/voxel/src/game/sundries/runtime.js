/**
 * Runtime of the sundries: what the blocks of sundries/blockdefs.js do in the world.
 *
 *   use       Bell (ring), a key of the cathedral organ (deep/biomes/organ.js), Anvil (mend the tool in hand), copper (oil it with grub oil, scrape it with a hatchet), spade on grass or dirt
 *             (a path; sneaking, tilled soil)
 *   update    a scanner walks the cells around the player a slice per frame (O(SCAN_PER_FRAME) cells, never the world): it finds Skybeams and
 *             Tide Hearts and ages the copper it passes; Skybeams that stand on copper under open sky draw a beam and heal the player near
 *             them; near a Tide Heart in water the player's breath stays full; a rung bell keeps marking hostile creatures for a while;
 *             the Field Guide notes first sightings (fieldguide.js), the migrating herds walk (herds.js), the night markets open (nightstalls.js)
 *   start     a world starts: the saved sightings and the day count come back (toJSON is the save data)
 *
 * Also gives the creatures of catalog.js HEADS their head as a drop (bosses always drop theirs).
 */
import * as THREE from "three";
import {blocks, ID} from "../blocks.js";
import {items, TIERS} from "../items.js";
import {KINDS} from "../mobs.js";
import {PLAYER} from "../player.js";
import {BELL, COPPER_AGE, COPPER_STAGES, HEADS, WONDERS} from "./catalog.js";
import {FieldGuide} from "./fieldguide.js";
import {Herds} from "./herds.js";
import {NightStalls} from "./nightstalls.js";
import {playOrgan} from "../deep/biomes/organ.js";
import {playHarp} from "../deep/biomes/glass_harp.js";

/** Cells the scanner reads per frame, and the half-size of the box it walks round the player (x and z, then y). */
const SCAN_PER_FRAME = 6000, SCAN_HALF = 24, SCAN_HALF_Y = 16;
/** Skybeam: cells of clear sky above it it needs (the rest of the column is assumed open past this height), the beam's height and width (blocks) and colour. */
const SKY_CHECK = 48, BEAM_HEIGHT = 256, BEAM_WIDTH = 0.5, BEAM_COLOUR = 0x9fe0ff, BEAM_OPACITY = 0.35;
/** What the anvil says to a hand that holds nothing it can mend. */
const ANVIL_HINT = "Hold a worn tool or weapon and use the anvil to mend it with one ingot, plank or rubble of its material.";
/** The material that mends a tool of each tier on the anvil. */
const MEND_WITH = {wood: "#plank", rubble: "rubble", copper: "copper_ingot", iron: "iron_ingot", slag: "slag_steel", frostgem: "frostgem"};
/** Colour of the sparks that mark a hostile creature after a bell rings, and their count, speed, size, life and gravity. */
const MARK_RGB = [1, 0.85, 0.4], MARK_SPARKS = [10, 1.2, 0.12, 0.9, 1.5];

/** Pure function. Block key of copper at a stage index, oiled or not. @example copperKey(2, true) // "copper_weathered_oiled" */
export const copperKey = (stage, oiled) => `copper_${COPPER_STAGES[stage][0]}${oiled ? "_oiled" : ""}`;

/**
 * Pure function. The block a hatchet scrape turns copper into: oiled copper loses its oil, bare copper goes back one age, fresh copper stays.
 *
 * @param {{copper: number, oiled?: boolean}} def
 * @returns {string|null} block key, or null when there is nothing to scrape
 *
 * @example scrapedKey({copper: 2, oiled: true}) // "copper_weathered"
 * @example scrapedKey({copper: 2}) // "copper_dulled"
 * @example scrapedKey({copper: 0}) // null
 */
export function scrapedKey(def) {
  if (def.oiled) return copperKey(def.copper, false);
  return def.copper > 0 ? copperKey(def.copper - 1, false) : null;
}

/**
 * Pure function. Cell number `i` of the scan box round (cx, cy, cz), walking x fastest, then z, then y.
 *
 * @example scanCell(0, 0, 0, 0, 1, 1) // [-1, -1, -1]
 * @example scanCell(26, 0, 0, 0, 1, 1) // [1, 1, 1]
 */
export function scanCell(i, cx, cy, cz, half, halfY) {
  const side = 2 * half + 1, x = i % side, z = Math.floor(i / side) % side, y = Math.floor(i / (side * side));
  return [cx - half + x, cy - halfY + y, cz - half + z];
}

/** Command. Adds each head in HEADS to its creature's drops (once per page: the creature definitions are shared). */
function addHeadDrops() {
  for (const h of HEADS) {
    const def = KINDS[h.kind];
    if (!def) throw new Error(`sundries: head ${h.id} names creature ${h.kind}, which does not exist`);
    if (!(def.drops ?? []).some(d => d[0] === `head_${h.id}`)) def.drops = [...(def.drops ?? []), [`head_${h.id}`, 1, 1, h.chance]];
  }
}

export class Sundries {
  /** @param {object} g - the game */
  constructor(g) {
    this.g = g;
    this.scanIndex = 0; this.scanAge = 0; this.scanCentre = null;
    this.found = {sky: [], tide: []}; this.next = {sky: [], tide: [], copper: []};
    this.beams = new Map(); // "x,y,z" -> mesh of an active Skybeam
    this.healTimer = 0; this.markTime = 0; this.markTimer = 0; this.markAt = null;
    this.guide = new FieldGuide(g); this.herds = new Herds(g); this.stalls = new NightStalls(g);
    this.days = 0; this.lastTod = 0;
    addHeadDrops();
  }

  /**
   * Command. A world starts (game.js `start`, after the world and the player exist): restores the sightings and the day count, plans the
   * herds, forgets the stalls, beams and scan of the world before.
   * @param {{days: number, guide: object}|null} saved - toJSON of this world's last save, or null
   */
  start(saved) {
    this.dispose();
    this.scanIndex = 0; this.scanAge = 0; this.scanCentre = null; this.found = {sky: [], tide: []}; this.next = {sky: [], tide: [], copper: []};
    this.days = saved?.days ?? 0; this.lastTod = this.g.timeOfDay;
    this.guide.start(saved?.guide ?? null); this.herds.start(); this.stalls.start();
  }

  /** Query. Save data: the day count (the herds walk by it) and the Field Guide's sightings. */
  toJSON() { return {days: this.days, guide: this.guide.toJSON()}; }

  /** Command. Takes the night stall records out of a generated column's spawn list and returns the rest (game.js `onSpawns`). */
  takeStalls(list) { return this.stalls.take(list); }

  /**
   * Command. A use on a block. Returns true when a sundry handled it.
   * @param {{x: number, y: number, z: number, id: number}} t - the block aimed at
   * @param {object|null} held - item definition in hand
   * @param {boolean} sneaking - a spade tills soil instead of treading a path
   */
  use(t, held, sneaking) {
    const def = blocks[t.id];
    if (def.bell) return this.ring(t);
    if (def.organKey !== undefined) return playOrgan(this.g, t, def.organKey);
    if (def.harpNote !== undefined) return playHarp(this.g, t, def.harpNote);
    if (def.anvil && held && (held.kind === "tool" || held.kind === "weapon")) return this.mend(held, t);
    if (def.anvil && !held) { this.g.chat.post(ANVIL_HINT); return true; } // an empty hand says what the anvil is for (a block, food or other item in hand keeps its own use)
    if (def.copper !== undefined && held?.key === "grub_oil" && !def.oiled) return this.swap(t, copperKey(def.copper, true), "copper_oil", true);
    if (def.copper !== undefined && held?.kind === "tool" && held.tool === "axe" && scrapedKey(def)) return this.swap(t, scrapedKey(def), "copper_scrape", false);
    if (held?.kind === "tool" && held.tool === "spade" && (t.id === ID.grass || t.id === ID.dirt) && this.g.world.getBlock(t.x, t.y + 1, t.z) === 0) return this.swap(t, sneaking ? "tilled" : "path", sneaking ? "place_dirt" : "place_gravel", false);
    if (held?.kind === "tool" && held.tool === "spade" && t.id === ID.sand && this.g.world.getBlock(t.x, t.y + 1, t.z) === 0) return this.swap(t, "path_sand", "place_gravel", false); // sand is trodden the way grass is (the villagers' lanes on sand are made of it)
    return false;
  }

  /** Command. Turns the aimed block into `key`, plays `sound`, and takes one of the held item when `consume`. */
  swap(t, key, sound, consume) {
    const g = this.g;
    g.sim.set(t.x, t.y, t.z, ID[key]);
    g.sound(sound, t.x + 0.5, t.y + 0.5, t.z + 0.5);
    if (consume && g.player.mode === "survival") g.inventory.takeOne(g.inventory.selected);
    return true;
  }

  /** Command. Rings a bell: hostile creatures near it reel, and every hostile in earshot is marked for a while. */
  ring(t) {
    const g = this.g, at = [t.x + 0.5, t.y + 0.5, t.z + 0.5];
    g.sound("bell_toll", ...at);
    for (const m of g.mobs.list) if (m.def.hostile && Math.hypot(m.body.x - at[0], m.body.y - at[1], m.body.z - at[2]) < BELL.stunRadius) m.stunned = Math.max(m.stunned ?? 0, BELL.stunSeconds);
    this.markAt = at; this.markTime = BELL.markSeconds; this.markTimer = 0;
    return true;
  }

  /** Command. Mends the tool in hand to full with one of its material from the pack (a creative player needs none). Says why when it cannot. */
  mend(held, t) {
    const g = this.g, inv = g.inventory, stack = inv.held, tier = TIERS.find(x => held.key.startsWith(`${x.key}_`));
    if (!stack || !tier) { g.chat.post(ANVIL_HINT); return true; }
    if ((stack.dur ?? held.dur) >= held.dur) { g.chat.post(`${held.name} needs no mending.`); return true; }
    const spec = MEND_WITH[tier.key];
    if (g.player.mode === "survival" && inv.remove(spec, 1) < 1) { g.chat.post(`Mending ${held.name} takes one ${spec.startsWith("#") ? "plank" : items.find(i => i?.key === spec).name}.`); return true; }
    stack.dur = held.dur;
    g.sound("anvil_mend", t.x + 0.5, t.y + 1, t.z + 0.5);
    return true;
  }

  /** Command. One frame: a slice of the scan, Skybeams (beams, healing), Tide Hearts (breath), the bell's marks, the day count, guide, herds and stalls. */
  update(dt) {
    const g = this.g, p = g.player.body;
    this.scanStep(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z), dt);
    const near = (list, r) => list.some(([x, y, z]) => Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y, z + 0.5 - p.z) < r);
    this.healTimer += dt;
    if (this.healTimer >= WONDERS.healEvery) {
      this.healTimer = 0;
      if (g.player.mode === "survival" && !g.player.dead && near(this.found.sky, WONDERS.skyRadius)) g.player.health = Math.min(PLAYER.maxHealth, g.player.health + WONDERS.heal);
    }
    if (g.player.underwater && near(this.found.tide, WONDERS.tideRadius)) g.player.breath = PLAYER.maxBreath;
    if (this.markTime > 0) this.markStep(dt);
    if (g.timeOfDay < this.lastTod) this.days++; // the clock wrapped past dawn
    this.lastTod = g.timeOfDay;
    this.guide.update(dt, this.days); this.herds.update(dt, this.days); this.stalls.update(dt, this.days);
  }

  /** Command. Reads the next SCAN_PER_FRAME cells of the box round the player; at the end of a sweep, swaps in what it found. */
  scanStep(px, py, pz, dt) {
    const world = this.g.world, side = 2 * SCAN_HALF + 1, total = side * side * (2 * SCAN_HALF_Y + 1);
    if (!this.scanCentre) this.scanCentre = [px, py, pz];
    this.scanAge += dt;
    const [cx, cy, cz] = this.scanCentre, end = Math.min(total, this.scanIndex + SCAN_PER_FRAME);
    for (let i = this.scanIndex; i < end; i++) { // scanCell inlined: no array per cell
      const x = cx - SCAN_HALF + i % side, z = cz - SCAN_HALF + Math.floor(i / side) % side, y = cy - SCAN_HALF_Y + Math.floor(i / (side * side)), id = world.getBlock(x, y, z);
      if (id <= 0) continue;
      const d = blocks[id];
      if (d.skybeam) this.next.sky.push([x, y, z]);
      else if (d.tide) this.next.tide.push([x, y, z]);
      else if (d.copper !== undefined && !d.oiled && d.copper < COPPER_STAGES.length - 1) this.next.copper.push([x, y, z, d.copper]);
    }
    this.scanIndex = end;
    if (end < total) return;
    const chance = this.scanAge / COPPER_AGE.stageSeconds;
    for (const [x, y, z, stage] of this.next.copper) if (Math.random() < chance) this.g.sim.set(x, y, z, ID[copperKey(stage + 1, false)]);
    this.found = {sky: this.next.sky.filter(c => this.skybeamWorks(c)), tide: this.next.tide.filter(c => this.tideWorks(c))};
    this.next = {sky: [], tide: [], copper: []};
    this.scanIndex = 0; this.scanAge = 0; this.scanCentre = [px, py, pz];
    this.syncBeams();
  }

  /** Query. Whether a Skybeam stands on a 3 x 3 floor of copper (any age, oiled or not) and sees the sky (SKY_CHECK clear cells above). */
  skybeamWorks([x, y, z]) {
    const w = this.g.world;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const id = w.getBlock(x + dx, y - 1, z + dz); if (id <= 0 || blocks[id].copper === undefined) return false; }
    for (let k = 1; k <= SKY_CHECK; k++) { const id = w.getBlock(x, y + k, z); if (id > 0 && blocks[id].opaque) return false; }
    return true;
  }

  /** Query. Whether a Tide Heart has water on all six sides. */
  tideWorks([x, y, z]) {
    const w = this.g.world;
    return [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].every(([dx, dy, dz]) => { const id = w.getBlock(x + dx, y + dy, z + dz); return id > 0 && blocks[id].liquid === "water"; });
  }

  /** Command. Adds a beam for each working Skybeam that has none and removes beams of Skybeams that stopped (or went out of range). */
  syncBeams() {
    const scene = this.g.renderer.scene, keep = new Set(this.found.sky.map(c => c.join(",")));
    for (const [k, mesh] of this.beams) if (!keep.has(k)) { scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); this.beams.delete(k); }
    for (const c of this.found.sky) {
      const k = c.join(",");
      if (this.beams.has(k)) continue;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(BEAM_WIDTH, BEAM_HEIGHT, BEAM_WIDTH),
        new THREE.MeshBasicMaterial({color: BEAM_COLOUR, transparent: true, opacity: BEAM_OPACITY, depthWrite: false, blending: THREE.AdditiveBlending, fog: false}));
      mesh.position.set(c[0] + 0.5, c[1] + 1 + BEAM_HEIGHT / 2, c[2] + 0.5);
      scene.add(mesh);
      this.beams.set(k, mesh);
      this.g.sound("skybeam_wake", c[0] + 0.5, c[1] + 1, c[2] + 0.5);
    }
  }

  /** Command. Every BELL.markEvery seconds while a bell's marks last: sparks over each hostile creature within BELL.markRadius of the bell. */
  markStep(dt) {
    this.markTime -= dt; this.markTimer -= dt;
    if (this.markTimer > 0) return;
    this.markTimer = BELL.markEvery;
    const [bx, by, bz] = this.markAt;
    for (const m of this.g.mobs.list) {
      const b = m.body;
      if (m.def.hostile && Math.hypot(b.x - bx, b.y - by, b.z - bz) < BELL.markRadius) this.g.particles.burst([b.x, b.y + b.h + 0.3, b.z], MARK_RGB, ...MARK_SPARKS);
    }
  }

  /** Command. Removes the beams from the scene. */
  dispose() {
    for (const mesh of this.beams.values()) { this.g.renderer.scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); }
    this.beams.clear();
  }
}
