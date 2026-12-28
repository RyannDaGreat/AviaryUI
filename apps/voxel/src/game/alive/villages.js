/**
 * Villages remember (living-world plan E2, agents/plans/alive.md). Village gnomes have names (they say them with their hello, mobs.js). One you kill stays dead (alive/memory.js
 * "killed" deeds keep its spawn point empty); a day later a stone post stands where it fell, with its hat on top (alive/graves.js); its
 * village is wary of you for a few days (its gnomes step back instead of greeting); after HEAL_DAYS a newcomer with a new name moves in.
 * Owner default (coordinator): losses heal over a few game days, graves stay. Everything here runs once a second from Alive.update.
 */
import {hash3, seedToInt} from "../noise.js";
import {ID} from "../blocks.js";

/** World days after a death before the grave stands, before a newcomer moves in, and over which the village's fear fades to nothing. */
export const GRAVE_DAYS = 1, HEAL_DAYS = 3, FEAR_DAYS = 3;
/** A death makes gnomes whose home lies this close to it wary (blocks; about one village). */
export const VILLAGE_RADIUS = 48;
/** Given names and family names of village gnomes. */
const GIVEN = ["Pip", "Tam", "Bree", "Odo", "Wren", "Fennel", "Moss", "Tilly", "Bram", "Hob", "Nettle", "Juniper", "Cob", "Posy", "Sorrel", "Fig", "Rue", "Bodkin", "Clover", "Dill", "Mabel", "Otto", "Sprig", "Hazel"];
const FAMILY = ["Thimblewick", "Burrows", "Mosscap", "Pebblefoot", "Tumbletop", "Briarwood", "Underhill", "Fernsby", "Puddleby", "Cobbleknock", "Hazelnook", "Mugwort", "Acornby", "Rootwhistle"];
/** Kinds whose deaths a village mourns: a grave, fear, a newcomer. Other creatures at spawn points (a dungeon boss, a guard beast) stay dead
 * and leave no grave, as before villages remembered. */
const MOURNED = new Set(["gnome"]);
/** Salt of the name hash (unused elsewhere). */
const NAME_SALT = 5151;

/**
 * Pure function. The name of the gnome of a spawn point: `generation` counts the gnomes that died there, so a newcomer gets a new name.
 * @param {string} spawnKey - mobs.js spawn point key @param {number} generation
 * @returns {string}
 * @example gnomeName("gnome:10,64,-3", 0) === gnomeName("gnome:10,64,-3", 0) // true (the same gnome after a reload)
 * @example gnomeName("gnome:10,64,-3", 0) !== gnomeName("gnome:10,64,-3", 1) // true (the newcomer)
 */
export function gnomeName(spawnKey, generation) {
  const h = hash3(seedToInt(spawnKey), generation, NAME_SALT, 0);
  return `${GIVEN[h % GIVEN.length]} ${FAMILY[(h >>> 8) % FAMILY.length]}`;
}

/**
 * Pure function. How wary of the player a village at `home` is, 0..1: each death within VILLAGE_RADIUS adds a fear that fades over FEAR_DAYS.
 * @param {Array<{at: number[], day: number}>} deaths - "killed" deeds (`at` is [x, y, z]) @param {number[]} home - [x, z] @param {number} day - world days now
 * @returns {number}
 * @example fearAt([{at: [0, 64, 0], day: 2}], [10, 0], 3.5) // 0.5 (half faded)
 * @example fearAt([{at: [0, 64, 0], day: 2}], [100, 0], 2) // 0 (another village)
 */
export function fearAt(deaths, home, day) {
  let fear = 0;
  for (const d of deaths) if (Math.hypot(d.at[0] - home[0], d.at[2] - home[1]) <= VILLAGE_RADIUS) fear += Math.max(0, 1 - (day - d.day) / FEAR_DAYS);
  return Math.min(1, fear);
}

/**
 * Command. Once a second: newcomers move in where a death has healed, graves rise where a death is a day old, and live village gnomes get
 * their names and their wariness.
 * @param {object} g - the game (`mobs`, `world`, `sim`)
 * @param {import("./memory.js").Memory} memory
 * @param {number} day - world days now
 */
export function tendVillages(g, memory, day) {
  const deaths = memory.deedsOf("killed").filter(d => MOURNED.has(d.what));
  for (const d of deaths) {
    if (!d.grave && d.at && day - d.day >= GRAVE_DAYS && raiseGrave(g, memory, d)) d.grave = true;
    if (!d.healed && day - d.day >= HEAL_DAYS) { d.healed = true; g.mobs.deadSpawnKeys.delete(d.place); }
  }
  for (const m of g.mobs.list) {
    if (!m.spawnKey || m.kind !== "gnome" || m.removed) continue;
    if (!m.gnomeName) m.gnomeName = gnomeName(m.spawnKey, memory.deed("killed", m.spawnKey)?.n ?? 0);
    m.wary = fearAt(deaths, m.home ?? [m.body.x, m.body.z], day) > 0;
  }
}

/**
 * Command. Sets a stone post on the ground where a gnome died and records a "grave" deed for its hat (alive/graves.js). Only when that
 * column is loaded; returns whether the grave stands now.
 * @returns {boolean}
 */
function raiseGrave(g, memory, d) {
  const x = Math.floor(d.at[0]), z = Math.floor(d.at[2]), top = g.world.topY(x, z);
  if (top < 0) return false; // not loaded: try again once the player comes near
  g.sim.set(x, top + 1, z, ID.stone_wall);
  memory.record("grave", `${x},${top + 1},${z}`, d.day, {name: d.name ?? null});
  return true;
}
