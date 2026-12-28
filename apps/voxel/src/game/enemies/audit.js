/**
 * The spawn audit: where every hostile creature kind can come from, and how often. It reads the real spawn tables (surface night rows, cave pools, deep biome rows, nests,
 * camp crews, bestiary habitats) and turns them into one record per kind, `{channel, where, share}`:
 *  - `channel`: "night" (surface, by biome), "day" (surface fauna rows), "cave" (cave pools of enemies/index.js), "fallback" (the old rows of mobs.js), "deep" (a deep biome's own rows),
 *    "nest", "crew" (a camp's people), "lair" (a hoard keeper), "habitat" (bestiary herds and packs);
 *  - `where`: the biome or cave kind; `share`: the chance (0..1) that one pick of that row is this kind.
 * A kind with no record is placed by hand (a structure's spawn point, a dungeon, another world): ELSEWHERE names where, and the test checks the file really mentions it.
 * The field guide shows the result as "Found in ... (Common|Uncommon|Rare)" (`foundLines`); tests/enemies295_audit.mjs measures it on real terrain and holds the floor
 * "every non-boss hostile kind can be met somewhere".
 */
import {BIOME} from "../biomes.js";

/** Cut points of the rarity words, as the least share of one spawn pick in a place: 30% and more is Common, 10% and more Uncommon, the rest Rare. (Names for the guide only: nothing spawns by them.) */
export const RARITY_BANDS = [[0.3, "Common"], [0.1, "Uncommon"], [0, "Rare"]];

/**
 * Pure function. The rarity word of a share of one pick.
 * @example rarityWord(0.45) // "Common"
 * @example rarityWord(0.12) // "Uncommon"
 * @example rarityWord(0.02) // "Rare"
 */
export const rarityWord = share => RARITY_BANDS.find(([least]) => share >= least)[1];

/**
 * Pure function. The surface night pool of a biome, as mobs.js `randomSpawn` builds it: the glowmoth (more of it on dunes and in hollows) and the biome's own night row.
 * @param {{night: [string, number][]}} biome @param {boolean} dim - whether the biome is one of those with many moths (dunes, hollow)
 * @example nightPool({night: [["zombie", 6]]}, false) // [["glowmoth", 1], ["zombie", 6]]
 */
export const nightPool = (biome, dim) => [["glowmoth", dim ? 4 : 1], ...biome.night];

/** Query. Whether a surface biome is one of those with many glowmoths (dunes and the toadcap hollow), the rule of `nightPool` in mobs.js. @param {object} biome @param {object[]} biomes */
export const isMothy = (biome, biomes) => biome === biomes[BIOME.DUNES] || biome === biomes[BIOME.HOLLOW];

/**
 * Pure function. The shares of one weighted row: [[kind, share]] with the shares adding to 1 (a kind in the row twice adds up).
 * @example shares([["a", 1], ["b", 3]]) // [["a", 0.25], ["b", 0.75]]
 */
export function shares(rows) {
  const total = rows.reduce((s, [, w]) => s + w, 0), out = new Map();
  for (const [k, w] of rows) out.set(k, (out.get(k) ?? 0) + w / total);
  return [...out];
}

/**
 * Query. Every record of where each kind can spawn, from the live tables.
 *
 * @param {object} t - the tables: `biomes` (biomes.js BIOMES), `cavePools` ({cave kind: rows}), `fallback` ({deep, shallow} rows of mobs.js), `deepBiomes` (deep/biomes BIOMES with `spawns` and `boss`),
 *   `nests` (enemies/caves.js NEST.kinds), `nestShare` (share of a nest cave's spawns that are its kind), `crews` ({marker: rows}), `habitats` ({kind: def}) of the bestiary, `plague` (ZOMBIE_MIX)
 * @returns {Map<string, {channel: string, where: string, share: number}[]>}
 */
export function channelsOf(t) {
  const out = new Map(), add = (kind, channel, where, share) => { if (!out.has(kind)) out.set(kind, []); out.get(kind).push({channel, where, share}); };
  const mix = new Map(shares(t.plague));
  for (const b of t.biomes.filter(Boolean)) {
    for (const [k, s] of shares(nightPool(b, isMothy(b, t.biomes)))) {
      if (k === "zombie") for (const [variant, v] of mix) add(variant, "night", b.name, s * v); // a wild zombie is now and then a runner, brute, spitter, bloater or armored one (plague/rules.js)
      else add(k, "night", b.name, s);
    }
    if (b.fauna?.length) for (const [k, s] of shares(b.fauna.filter(([f]) => f !== "gnome"))) add(k, "day", b.name, s);
  }
  for (const [cave, rows] of Object.entries(t.cavePools)) for (const [k, s] of shares(rows)) add(k, "cave", `${cave} caves`, s);
  for (const [depth, rows] of Object.entries(t.fallback)) for (const [k, s] of shares(rows)) add(k, "fallback", `${depth} caves (old rows)`, s);
  for (const b of t.deepBiomes) {
    const floor = (b.spawns ?? []).filter(r => !r[2]?.water && !r[2]?.lava), water = (b.spawns ?? []).filter(r => r[2]?.water), lava = (b.spawns ?? []).filter(r => r[2]?.lava);
    for (const rows of [floor, water, lava]) if (rows.length) for (const [k, s] of shares(rows.map(r => [r[0], r[1]]))) add(k, "deep", b.name, s);
    if (b.boss) add(b.boss, "lair", b.name, 1);
  }
  for (const [k, s] of shares(t.nests)) add(k, "nest", "nest caves", s * t.nestShare);
  for (const [marker, rows] of Object.entries(t.crews)) for (const [k, s] of shares(rows)) add(k, "crew", marker, s);
  for (const [k, def] of Object.entries(t.habitats)) for (const [biome, ground, w] of def.habitat ?? []) add(k, "habitat", `${t.biomes[biome]?.name ?? biome} (${ground})`, w);
  return out;
}

/**
 * Pure function. The field guide line of a kind: where it is found and how common it is there, from its records (best place first, at most `most` places).
 * Kinds with no record say where they are placed by hand (`placed`: ELSEWHERE row) or nothing.
 *
 * @param {{channel: string, where: string, share: number}[]|undefined} records
 * @param {{where: string}|undefined} placed
 * @param {number} [most] - places named
 * @returns {string[]}
 * @example foundLines([{channel: "night", where: "Brindle Woods", share: 0.2}, {channel: "night", where: "Clover Flats", share: 0.05}]) // ["Found at night in: Brindle Woods, Clover Flats (Uncommon)"]
 * @example foundLines(undefined, {where: "the Silk Warren"}) // ["Found only in: the Silk Warren"]
 */
export function foundLines(records, placed, most = 4) {
  if (!records?.length) return placed ? [`Found only in: ${placed.where}`] : [];
  const WHEN = {night: "Found at night in", day: "Found by day in", cave: "Found in", fallback: "Found in", deep: "Found deep in", nest: "Found in", crew: "Found at", lair: "Guards", habitat: "Found in"};
  const best = [...records].sort((a, b) => b.share - a.share), top = best[0];
  const group = best.filter(r => r.channel === top.channel).slice(0, most);
  return [`${WHEN[top.channel]}: ${group.map(r => r.where).join(", ")} (${rarityWord(top.share)})`];
}

/**
 * Pure function. The expected share of each kind among the hostile spawn picks of an area, from the area's biome counts: the sum over biomes of (share of the area) x (share of one pick).
 * Only kinds `wanted` say are counted; other kinds' picks (glowmoths) are in the total but not reported.
 *
 * @param {Map<string, number>} biomeCounts - samples per surface biome name
 * @param {Map<string, {channel: string, where: string, share: number}[]>} channels - `channelsOf`
 * @param {string} channel - "night", "day", ...
 * @param {(where: string, kind: string) => boolean} [allowed] - whether a pick of the kind at the place can spawn at all (the danger zone gate); a pick that cannot is a failed try
 * @returns {Map<string, number>} kind -> expected share of one pick over the area
 * @example expectedShares(new Map([["A", 3], ["B", 1]]), new Map([["x", [{channel: "night", where: "A", share: 0.4}, {channel: "night", where: "B", share: 0.8}]]]), "night").get("x") // 0.5
 */
export function expectedShares(biomeCounts, channels, channel, allowed = () => true) {
  const total = [...biomeCounts.values()].reduce((s, n) => s + n, 0), out = new Map();
  for (const [kind, records] of channels) {
    const p = records.filter(r => r.channel === channel && allowed(r.where, kind)).reduce((s, r) => s + (biomeCounts.get(r.where) ?? 0) / total * r.share, 0);
    if (p > 0) out.set(kind, p);
  }
  return out;
}

/**
 * Kinds that no random spawn row reaches: each is placed by hand. `where` is the words of the guide line; `file` (relative to src/game/) must exist and, unless `dynamic`, name the kind
 * (the test checks); `dynamic` kinds are built from a table of rows in that file, so the kind name itself does not appear. A key ending in "*" covers every kind with that prefix.
 */
export const ELSEWHERE = {
  chestmimic: {where: "the keeps (chests that bite)", file: "biomes2/keep.js"},
  jailer: {where: "the keeps (cell guards)", file: "biomes2/keep.js"},
  gate_knight: {where: "dungeons", file: "dungeons/encounters.js"},
  cask_brute: {where: "dungeons", file: "dungeons/encounters.js"},
  hex_caster: {where: "dungeons", file: "dungeons/encounters.js"},
  "lt_*": {where: "Low Tide", file: "worlds/lowtide/features.js", dynamic: true},
  bandit_gunman: {where: "bandit camps", file: "bestiary/sites.js"},
  bandit_rifleman: {where: "bandit camps", file: "bestiary/sites.js"},
  pirate_captain: {where: "pirate coves", file: "bestiary/sites.js"},
  ashwing: {where: "crags (dragon sites)", file: "bestiary/sites.js"},
  moon_guard: {where: "fresh meteor craters (guards of the hot rock)", file: "meteors/guards.js"},
  rock_miner: {where: "fresh meteor craters (guards of the hot rock)", file: "meteors/guards.js"},
  crater_warden: {where: "fresh meteor craters (a rare big guard)", file: "meteors/guards.js"},
  glowworm_queen: {where: "the Glowworm Cave", file: "deep/biomes/glowworm_cave.js"},
  thread_spider: {where: "the Silk Warren", file: "deep/biomes/silk_warren.js"},
  rib_warden: {where: "the Rib Halls", file: "deep/biomes/rib_halls.js"},
  cinder_colossus: {where: "deep nooks", file: "deep/biomes/nooks.js"},
  temple_guardian: {where: "the buried temple halls", file: "deep/biomes/hall_watch.js"},
  clockwork_warden: {where: "the clockwork locks", file: "clockwork/lock.js"},
  moray: {where: "the Drowned Galleries", file: "deep/biomes/drowned_props.js"},
  cave_angler: {where: "the Drowned Galleries", file: "deep/biomes/drowned_props.js"},
  maze_keeper: {where: "the Spore Maze", file: "deep/biomes/spore_maze.js"},
  "spk_*": {where: "the Yellow Rooms", file: "liminal/spook.js", dynamic: true},
  dustleaper: {where: "the Moon", file: "space/creatures.js"},
  dustwisp: {where: "the Moon", file: "space/creatures.js"},
  gritback: {where: "the Moon", file: "space/creatures.js"},
  plasmaspitter: {where: "the Moon and the cube worlds", file: "space/aliens.js"},
  voidjelly: {where: "the Moon and the cube worlds", file: "space/aliens.js"},
  "cn_*": {where: "the Cinderlands", file: "worlds/cinder/spawns.js", dynamic: true},
  vampire_thrall: {where: "the vampire castle", file: "vampire/site.js"},
  vampire: {where: "the vampire castle", file: "vampire/site.js"},
  "rot_*": {where: "the plague (a sick animal turns)", file: "plague/rules.js", dynamic: true},
  "fr_*": {where: "the Front", file: "front/pieces.js", dynamic: true},
};

/** Pure function. The ELSEWHERE row of a kind (exact name, else a prefix row), or undefined. @example elsewhereOf("fr_tank") // {where: "the Front", ...} */
export function elsewhereOf(kind) {
  return ELSEWHERE[kind] ?? Object.entries(ELSEWHERE).find(([key, row]) => key.endsWith("*") && kind.startsWith(key.slice(0, -1)))?.[1];
}
