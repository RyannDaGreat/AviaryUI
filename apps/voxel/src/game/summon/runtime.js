/**
 * Summoning (owner msg 295: "In Minecraft there are eggs for every kind of mob ... I wanted to spawn an army of tanks"). `game.summon` makes any creature, vehicle, aircraft, ship or boat
 * (entries.js) at the spot under the crosshair: one, or a formation of any number. The same code serves the `/summon` chat command (commands.js), the spawn eggs (items.js: right click the
 * ground with one) and the Spawn Army demo.
 *
 * The group is planned at once (where each member stands, which spots have no room) and made over the next frames by a queue with a time budget (queue.js, settings.js SPAWN_BUDGET_MS),
 * so a hundred tanks do not freeze the game while their hulls are built.
 */
import {ENTRY_BY_ID, ENTRIES} from "./entries.js";
import {formationOffsets, rotate, FORMATIONS} from "./formations.js";
import {SpawnQueue} from "./queue.js";
import {spawnOne, standY, waterY, groundPoint, sizeOf, waterOnly, needsWater} from "./spawn.js";
import {installTeams, TEAMS} from "./teams.js";
import {SPAWN_BUDGET_MS, AIM_REACH, FORMATION_SLACK, EGG_DEFAULTS} from "./settings.js";
import {BUILDS} from "../light/workshop.js";
import {CommandError} from "../commands.js";
import {ID} from "../blocks.js";

/** Whole blocks of the army demo: which kind, how many, the formation, the team, and where its field starts (blocks ahead of the player). */
const ARMY_DEMO = {kind: "tank", count: 100, formation: "grid", team: "friendly", ahead: 40};
/** The army demo lays a flat grass pad under the formation so every tank stands level: it reaches this many blocks past the formation, and clears this many blocks of air over the grass (a tank is 3 high plus its turret). */
const ARMY_PAD_MARGIN = 6, PAD_CLEARANCE = 6;

/**
 * Pure function. The whole-block cell centre of a point: tanks and boats are placed on block centres.
 * @example cellCentre(3.2) // 3.5
 * @example cellCentre(-0.2) // -0.5
 */
const cellCentre = v => Math.floor(v) + 0.5;

export class Summoner {
  /** @param {object} game - the Game; its mobs, military, fleet, boats and assemblies exist, and the Buddies runtime has installed its creature hooks */
  constructor(game) {
    this.g = game;
    this.queue = new SpawnQueue();
    this.teams = installTeams(game);
    /** The settings the eggs use (the Spawn tab edits them): count, formation, team. */
    this.settings = {...EGG_DEFAULTS};
    /** Batches in progress: {label, total, made, skipped}; a batch says how it went when its last job has run. */
    this.batches = [];
    /** Milliseconds the queue used in the last frame that ran jobs, and in total: read by the performance report. */
    this.lastMs = 0;
    this.totalMs = 0;
  }

  /**
   * Query. The spot under the crosshair, as {x, y, z, water}, or null when nothing is in reach.
   * @returns {{x: number, y: number, z: number, water: boolean}|null}
   */
  aimPoint() {
    const p = this.g.player;
    return groundPoint(this.g.world, p.eye, p.dir, AIM_REACH);
  }

  /**
   * Query. Where each member of a group stands: spots with a loaded standing cell (or water, for ships and boats), and how many members had none.
   *
   * @param {object} entry
   * @param {{count: number, formation: string, team: string, point: {x: number, y: number, z: number, water: boolean}, yaw: number}} o - `yaw`: the heading the group faces
   * @returns {{spots: {x: number, y: number, z: number}[], skipped: number}}
   */
  plan(entry, {count, formation, team, point, yaw}) {
    const world = this.g.world, size = sizeOf(entry), gap = size + FORMATION_SLACK;
    const offsets = rotate(formationOffsets(formation, count, gap), yaw), half = size / 2;
    const wet = waterOnly(entry) || (needsWater(entry) && point.water);
    const spots = [];
    for (const [dx, dz] of offsets) {
      const x = cellCentre(point.x + dx), z = cellCentre(point.z + dz);
      let y;
      if (wet) y = waterY(world, x, z, point.y);
      else {
        // the highest ground under the footprint's middle and four corners: the hull rests on the highest and never starts inside the ground
        const around = [[0, 0], [half, half], [-half, half], [half, -half], [-half, -half]].map(([a, b]) => standY(world, x + a, z + b, point.y));
        y = around[0] === null ? null : Math.max(...around.filter(v => v !== null));
      }
      if (y !== null) spots.push({x, y, z});
    }
    return {spots, skipped: count - spots.length};
  }

  /**
   * Command. Plans and queues a group. Returns a line to show the player; a line is shown again when the group is finished.
   *
   * @param {object} entry
   * @param {{count?: number, formation?: string, team?: string, point?: object}} [o] - defaults: one, "line", "enemy", the crosshair spot
   * @returns {string}
   * @throws {CommandError} for a bad count, formation or team, no spot in reach, or no room for any member
   */
  summon(entry, {count = 1, formation = "line", team = "enemy", point = this.aimPoint()} = {}) {
    if (!Number.isInteger(count) || count < 1) throw new CommandError(`The count must be a whole number of 1 or more, not ${count}.`);
    if (!FORMATIONS.includes(formation)) throw new CommandError(`No formation "${formation}". The formations are ${FORMATIONS.join(", ")}.`);
    if (!TEAMS.includes(team)) throw new CommandError(`No team "${team}". The teams are ${TEAMS.join(", ")}.`);
    if (!point) throw new CommandError("Look at the ground (or the water) where it should appear.");
    if (waterOnly(entry) && !point.water) throw new CommandError(`${entry.name} needs open water. Look at the sea or a lake.`);
    const yaw = this.g.player.yaw + (team === "enemy" ? Math.PI : 0); // an enemy group faces you; yours face away
    const {spots, skipped} = this.plan(entry, {count, formation, team, point, yaw});
    if (!spots.length) throw new CommandError(`There is no room for ${entry.name} there (no loaded ground to stand on).`);
    const batch = {label: `${count > 1 ? `${spots.length} ` : ""}${entry.name} (${team})`, total: spots.length, made: 0, skipped};
    this.batches.push(batch);
    if (team === "friendly") this.teams.noteFriendly();
    this.queue.push(spots.map(at => () => {
      spawnOne(this.g, entry, at, yaw, team);
      batch.made++;
      if (batch.made === batch.total) this.finish(batch);
    }));
    return `Summoning ${batch.label}${count > 1 ? `, ${formation}` : ""}${skipped ? ` (${skipped} spot${skipped > 1 ? "s" : ""} had no room)` : ""} ...`;
  }

  /** Command. A batch is done: says so. */
  finish(batch) {
    this.batches.splice(this.batches.indexOf(batch), 1);
    this.g.say(`${batch.label}: ${batch.made} made${batch.skipped ? `, ${batch.skipped} had no room` : ""}`);
  }

  /** Command. One frame: runs queued jobs within the time budget, and keeps the team search current. @param {number} dt */
  update(dt) {
    this.teams.update(dt);
    if (!this.queue.length) return;
    const start = performance.now();
    this.queue.step(SPAWN_BUDGET_MS);
    this.lastMs = performance.now() - start;
    this.totalMs += this.lastMs;
  }

  /**
   * Command. Right click with a spawn egg: summons what the egg is, with the Spawn tab's settings. Outside creative mode one egg is used up per click.
   *
   * @param {object|null} held - the item definition in hand
   * @returns {boolean} whether the click was used
   */
  use(held) {
    if (!held?.spawnEgg) return false;
    const g = this.g, entry = ENTRY_BY_ID.get(held.spawnEgg), {count, formation, team} = this.settings;
    try { g.say(this.summon(entry, {count, formation, team})); } catch (e) { if (!(e instanceof CommandError)) throw e; g.say(e.message); return true; }
    if (g.player.mode !== "creative") g.inventory.takeOne(g.inventory.selected);
    g.sound("ui_click", undefined, undefined, undefined, {volume: 0.4});
    return true;
  }

  /** Command. Drops queued jobs (leaving a world). */
  clear() { this.queue = new SpawnQueue(); this.batches = []; }
}

/**
 * Command. The Spawn Army demo build (`spec.build: "spawn_army"`, light/workshop.js BUILDS): a flat grass field ahead of the player, then a hundred friendly tanks in a grid on it. The pad
 * is laid first so the whole formation stands level; the tanks arrive over the next frames.
 *
 * @param {import("../light/index.js").Light} light
 */
export function buildArmy(light) {
  const g = light.g, b = g.player.body, entry = ENTRY_BY_ID.get(ARMY_DEMO.kind);
  const span = Math.ceil(Math.ceil(Math.sqrt(ARMY_DEMO.count)) * (sizeOf(entry) + FORMATION_SLACK) / 2 + ARMY_PAD_MARGIN);
  const cx = Math.floor(b.x), cz = Math.floor(b.z) - ARMY_DEMO.ahead, y = Math.floor(b.y) - 1;
  const w = g.world;
  for (let dz = -span; dz <= span; dz++) for (let dx = -span; dx <= span; dx++) {
    const x = cx + dx, z = cz + dz;
    if (w.getBlock(x, y, z) !== ID.grass) w.setBlock(x, y, z, ID.grass);
    for (let up = 1; up <= PAD_CLEARANCE; up++) if (w.getBlock(x, y + up, z) !== 0) w.setBlock(x, y + up, z, 0); // only what is in the way is touched
    if (w.getBlock(x, y - 1, z) === 0) w.setBlock(x, y - 1, z, ID.dirt); // a hole under the pad would leave the grass floating
  }
  g.player.yaw = 0; g.player.pitch = 0;
  g.summon.summon(entry, {count: ARMY_DEMO.count, formation: ARMY_DEMO.formation, team: ARMY_DEMO.team, point: {x: cx + 0.5, y: y + 1, z: cz + 0.5, water: false}});
}
BUILDS.spawn_army = buildArmy;

/** Every entry, for callers that only want the list (the Spawn tab, the test). */
export {ENTRIES};
