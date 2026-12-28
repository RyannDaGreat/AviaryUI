/**
 * Save and load: worlds (.pbw) and characters (.pbc). Both are gzip files made with fflate.
 *
 * World file layout (before gzip): 4 magic bytes "PBRW", u32 header length, header JSON (utf-8), then the six cell arrays back to back
 * (tile u16, wall u8, liq u8, liqType u8, shape u8, frame u8; little endian as on every target browser).
 * The header stores the tile and wall KEY lists, so a file still loads after the tile table grows or is reordered (ids are remapped by key).
 * Keys the game no longer has become air; they are returned as `dropped` for the UI to report.
 *
 * Character file: the same gzip around a JSON text with magic field "PBRC".
 */
import {gzip, gunzip} from "fflate";
import {World} from "../world/world.js";
import {TILES, WALLS, T, W} from "../data/tiles.js";
import {ITEM} from "../data/items.js";

export const WORLD_VERSION = 1, CHARACTER_VERSION = 1;
const WORLD_MAGIC = "PBRW", CHARACTER_MAGIC = "PBRC";
const GZIP_LEVEL = 4;  // level 4: the 4200 x 1200 world compresses in about a second; higher levels cost a lot more for a few percent
const HEADER_LENGTH_BYTES = 4;
const CELL_ARRAYS = ["tile", "wall", "liq", "liqType", "shape", "frame"];

const gzipAsync = (bytes) => new Promise((ok, fail) => gzip(bytes, {level: GZIP_LEVEL}, (e, d) => (e ? fail(e) : ok(d))));
const gunzipAsync = (bytes) => new Promise((ok, fail) => gunzip(bytes, (e, d) => (e ? fail(e) : ok(d))));
const encoder = new TextEncoder(), decoder = new TextDecoder();

/** Pure function. Concatenate byte arrays. @example concatBytes([Uint8Array.of(1), Uint8Array.of(2, 3)]) // Uint8Array [1, 2, 3] */
export function concatBytes(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0));
  let at = 0;
  for (const p of parts) { out.set(new Uint8Array(p.buffer, p.byteOffset, p.byteLength), at); at += p.byteLength; }
  return out;
}

/** Pure function. Map saved ids to current ids by key. Unknown keys map to 0 and are listed. @example remapTable(["air","dirt"], {air:0, dirt:1}) // {map: [0,1], dropped: []} */
export function remapTable(savedKeys, current) {
  const dropped = [];
  const map = savedKeys.map((key, i) => {
    if (i === 0) return 0;
    if (key in current) return current[key];
    dropped.push(key);
    return 0;
  });
  return {map, dropped};
}

/** Pure function. Rewrite an id array through a map, in place. @example const a = Uint8Array.of(1, 2); applyMap(a, [0, 2, 1]); // a is [2, 1] */
export function applyMap(array, map) {
  for (let i = 0; i < array.length; i++) array[i] = map[array[i]];
}

/** Pure function. Is a remap the identity (so the pass can be skipped)? @example isIdentity([0, 1, 2]) // true */
export const isIdentity = map => map.every((v, i) => v === i);

// ---- characters
/** Query. The saveable state of a player as plain JSON data. */
export function playerToJSON(p) {
  return {
    name: p.name, x: p.x, y: p.y, hp: p.hp, mana: p.mana, hearts: p.hearts, stars: p.stars, coins: p.coins, deaths: p.deaths, selected: p.selected,
    inv: p.inv.toJSON(), armor: p.armor, accessories: p.accessories, buffs: [...p.buffs.entries()], discovered: [...p.discovered], spawnTile: p.spawnTile,
  };
}

/** Command. Apply saved player data to a live player. Items that no longer exist are removed; their keys are returned. */
export function applyPlayerJSON(p, data) {
  const dropped = p.inv.load(data.inv);
  const known = key => (key && ITEM[key] ? key : null);
  for (const key of [...data.armor, ...data.accessories]) if (key && !ITEM[key]) dropped.push(key);
  Object.assign(p, {
    name: data.name, x: data.x, y: data.y, hp: data.hp, mana: data.mana, hearts: data.hearts, stars: data.stars, coins: data.coins, deaths: data.deaths,
    selected: data.selected, armor: data.armor.map(known), accessories: data.accessories.map(known), buffs: new Map(data.buffs),
    discovered: new Set(data.discovered.filter(k => ITEM[k])), spawnTile: data.spawnTile, statsDirty: true,
  });
  return dropped;
}

/** Command. Make a character file. @returns {Promise<Uint8Array>} */
export function saveCharacter(player) {
  return gzipAsync(encoder.encode(JSON.stringify({magic: CHARACTER_MAGIC, version: CHARACTER_VERSION, player: playerToJSON(player)})));
}

/** Command. Read a character file. @returns {Promise<{player: object}>} throws on a file that is not a character */
export async function loadCharacter(bytes) {
  const data = JSON.parse(decoder.decode(await gunzipAsync(bytes)));
  if (data.magic !== CHARACTER_MAGIC) throw new Error("This file is not a Penguin Burrow character.");
  if (data.version > CHARACTER_VERSION) throw new Error(`Character file version ${data.version} is newer than this game (${CHARACTER_VERSION}).`);
  return data;
}

// ---- worlds
/** Query. The header object for a world and its game state. */
function worldHeader(game) {
  const w = game.world;
  return {
    version: WORLD_VERSION, exploredSize: game.explored.byteLength, width: w.width, height: w.height, seed: w.seed, tileKeys: TILES.map(t => t.key), wallKeys: WALLS.map(x => x.key), meta: w.meta,
    chests: [...w.chests.entries()], signs: [...w.signs.entries()], time: game.time, flags: game.flags, creative: game.creative, stats: game.stats,
    npcs: game.npcManager.toJSON(), player: playerToJSON(game.player),
  };
}

/** Command. Make a world file from a running game. @returns {Promise<Uint8Array>} */
export function saveWorld(game) {
  const header = encoder.encode(JSON.stringify(worldHeader(game)));
  const length = new Uint8Array(HEADER_LENGTH_BYTES);
  new DataView(length.buffer).setUint32(0, header.byteLength, true);
  return gzipAsync(concatBytes([encoder.encode(WORLD_MAGIC), length, header, ...CELL_ARRAYS.map(k => game.world[k]), game.explored]));
}

/**
 * Command. Read a world file.
 *
 * @param {Uint8Array} bytes
 * @returns {Promise<{world: World, state: object, dropped: string[]}>} state: {time, flags, creative, stats, npcs, player}; dropped: tile, wall and item keys the game no longer has
 */
export async function loadWorld(bytes) {
  const raw = await gunzipAsync(bytes);
  if (decoder.decode(raw.subarray(0, WORLD_MAGIC.length)) !== WORLD_MAGIC) throw new Error("This file is not a Penguin Burrow world.");
  const headerAt = WORLD_MAGIC.length + HEADER_LENGTH_BYTES;
  const headerLength = new DataView(raw.buffer, raw.byteOffset + WORLD_MAGIC.length, HEADER_LENGTH_BYTES).getUint32(0, true);
  const h = JSON.parse(decoder.decode(raw.subarray(headerAt, headerAt + headerLength)));
  if (h.version > WORLD_VERSION) throw new Error(`World file version ${h.version} is newer than this game (${WORLD_VERSION}).`);
  const world = new World(h.width, h.height, h.seed);
  let at = headerAt + headerLength;
  for (const k of CELL_ARRAYS) {
    const target = world[k], size = target.byteLength;
    new Uint8Array(target.buffer).set(raw.subarray(at, at + size));  // copy, so the Uint16 array stays aligned
    at += size;
  }
  const explored = raw.slice(at, at + h.exploredSize);
  const tiles = remapTable(h.tileKeys, T), walls = remapTable(h.wallKeys, W);
  if (!isIdentity(tiles.map)) applyMap(world.tile, tiles.map);
  if (!isIdentity(walls.map)) applyMap(world.wall, walls.map);
  world.meta = h.meta;
  world.chests = new Map(h.chests);
  world.signs = new Map(h.signs);
  world.finishGeneration();
  const dropped = [...tiles.dropped, ...walls.dropped];
  return {world, state: {explored, time: h.time, flags: h.flags, creative: h.creative, stats: h.stats, npcs: h.npcs, player: h.player}, dropped};
}

/** Command. Put saved game state into a fresh Game built on the loaded world. Returns the item keys that no longer exist. */
export function restoreGame(game, state) {
  game.explored.set(state.explored);
  game.time = state.time; game.flags = state.flags; game.creative = state.creative; game.stats = state.stats;
  game.npcManager.load(state.npcs);
  return applyPlayerJSON(game.player, state.player);
}

export {WORLD_MAGIC, CHARACTER_MAGIC};
