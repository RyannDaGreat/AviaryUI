/**
 * Shooting Arena rules: four modes (range, gun game, team deathmatch, wave survival), the scoreboard and the arena's shape. Plain data and pure functions; arena_run.js plays a match
 * (and sends it to the other players online). A match is a plain object, `newMatch(...)`; every rule takes a match and returns the next one.
 *
 * Players are keyed by an id (online: the transport id every machine knows a player by; alone: any text) and carry the name shown on the scoreboard, so two players with the same name stay apart.
 */

/** Guns of gun game, weakest first: each kill moves you to the next one; a kill with the last wins. */
export const GUN_LADDER = ["pocket_pistol", "machine_pistol", "marshal_revolver", "buzz_smg", "scatter_gun", "carbine", "assault_rifle", "trench_gun", "battle_rifle", "magnum_pistol", "marksman_rifle", "longeye_sniper"];
/** Team deathmatch: kills a team needs to win. */
export const TDM_TARGET = 15;
/** Shooting range: seconds a run lasts, and how many dummies stand at once. */
export const RANGE_SECONDS = 60, RANGE_DUMMIES = 6;
/** Wave survival: a player's lives (deaths the team can take is this times the players), seconds of rest between waves. */
export const WAVE_LIVES = 3, WAVE_REST = 6;
/** Hostile creatures of a wave, from the first wave on: [kind, first wave it appears in]. */
export const WAVE_KINDS = [["runner", 1], ["spitter", 2], ["brute", 3], ["bloater", 4], ["armored", 5]];
/** Wave size: creatures of wave 0, one more each wave, and the extra share per further player (a half: two players face half as many again). */
const WAVE_BASE = 3, WAVE_PER_PLAYER = 0.5;
/** The team names, in the order players are dealt into them. */
export const TEAMS = ["red", "blue"];

/** The modes: name, how it is won, whether it needs other players (`versus`), and the text a player reads when it starts. */
export const MODES = {
  range: {name: "Shooting Range", text: "Hit the dummies. Farther and headshots score more. 60 seconds."},
  gungame: {name: "Gun Game", versus: true, text: "Every kill gives you the next gun. A kill with the last gun wins."},
  tdm: {name: "Team Deathmatch", versus: true, text: "Red against blue. The first team to 15 kills wins."},
  waves: {name: "Wave Survival", text: "Hold out against waves of enemies. Every death costs the team a life."},
};

/**
 * Pure function. The gun of a gun game tier.
 * @example gunFor(0) // "pocket_pistol"
 * @example gunFor(99) // "longeye_sniper"
 */
export const gunFor = tier => GUN_LADDER[Math.min(Math.max(tier, 0), GUN_LADDER.length - 1)];

/**
 * Pure function. A new match: everyone at zero, teams dealt in turn (red, blue, red ...).
 *
 * @param {string} mode - key of MODES
 * @param {Array<{id: string, name: string}>} who - the players
 * @returns {{mode: string, players: Object<string, {name: string, team: string, kills: number, deaths: number, tier: number, score: number}>, wave: number, left: number, rest: number, time: number, over: null|{winner: string, text: string}}}
 *
 * @example newMatch("tdm", [{id: "a", name: "Pip"}, {id: "b", name: "Moss"}]).players.b.team // "blue"
 * @example newMatch("waves", [{id: "a", name: "Pip"}]).wave // 0
 */
export function newMatch(mode, who) {
  if (!MODES[mode]) throw new Error(`arena: no mode "${mode}"`);
  return {mode, players: Object.fromEntries(who.map(({id, name}, i) => [id, blankPlayer(i, name)])), wave: 0, left: 0, rest: WAVE_REST, time: mode === "range" ? RANGE_SECONDS : 0, over: null};
}

/** Pure function. A player's blank row, dealt into team number `i`. @example blankPlayer(3, "Pip").team // "blue" */
export const blankPlayer = (i, name) => ({name, team: TEAMS[i % TEAMS.length], kills: 0, deaths: 0, tier: 0, score: 0});

/**
 * Pure function. The match with a new player joined (or the same match when they are in already).
 * @example Object.keys(addPlayer(newMatch("tdm", [{id: "a", name: "Pip"}]), "b", "Moss").players) // ["a", "b"]
 */
export const addPlayer = (m, id, name) => id in m.players ? m : {...m, players: {...m.players, [id]: blankPlayer(Object.keys(m.players).length, name)}};

/** Pure function. The match without a player (a team match goes on with whoever is left). @example Object.keys(dropPlayer(newMatch("tdm", [{id: "a", name: "Pip"}, {id: "b", name: "Moss"}]), "a").players) // ["b"] */
export const dropPlayer = (m, id) => ({...m, players: Object.fromEntries(Object.entries(m.players).filter(([n]) => n !== id))});

/** Pure function. Kills of a team. @example teamKills(applyKill(newMatch("tdm", [{id: "a", name: "Pip"}, {id: "b", name: "Moss"}]), "a", "b"), "red") // 1 */
export const teamKills = (m, team) => Object.values(m.players).filter(p => p.team === team).reduce((s, p) => s + p.kills, 0);

const withPlayer = (m, name, change) => ({...m, players: {...m.players, [name]: {...m.players[name], ...change(m.players[name])}}});
const finish = (m, winner, text) => m.over ? m : {...m, over: {winner, text}};

/**
 * Pure function. A player was put down by another (`killer` null or the victim's own name: a fall, a creature, a slip). Gun game: the killer moves up a gun and wins past the
 * last; a player who put themselves down loses a tier. Team deathmatch: a kill counts for the killer's team; a kill on a team mate is ignored (they cannot hurt each other).
 * Wave survival: a death costs a life, and the match ends when the team has none left.
 *
 * @example applyKill(newMatch("gungame", [{id: "a", name: "Pip"}, {id: "b", name: "Moss"}]), "a", "b").players.a.tier // 1
 * @example applyKill(newMatch("gungame", [{id: "a", name: "Pip"}, {id: "b", name: "Moss"}]), "a", "a").players.a.tier // 0
 * @example let m = newMatch("gungame", [{id: "a", name: "Pip"}, {id: "b", name: "Moss"}]); for (let i = 0; i < 12; i++) m = applyKill(m, "a", "b"); m.over.winner // "Pip"
 * @example let t = newMatch("tdm", [{id: "a", name: "Pip"}, {id: "b", name: "Moss"}]); for (let i = 0; i < 15; i++) t = applyKill(t, "a", "b"); t.over.winner // "red"
 * @example applyKill(newMatch("tdm", [{id: "a", name: "Pip"}, {id: "b", name: "Moss"}, {id: "c", name: "Rue"}]), "a", "c").players.a.kills // 0 (Pip and Rue are both red)
 */
export function applyKill(m, killer, victim) {
  if (m.over || !m.players[victim]) return m;
  let next = withPlayer(m, victim, p => ({deaths: p.deaths + 1, tier: m.mode === "gungame" && (killer === victim || !killer) ? Math.max(0, p.tier - 1) : p.tier}));
  if (m.mode === "waves") {
    const lives = WAVE_LIVES * Object.keys(m.players).length, deaths = Object.values(next.players).reduce((s, p) => s + p.deaths, 0);
    return deaths >= lives ? finish(next, "creatures", `The team fell on wave ${m.wave}`) : next;
  }
  if (!killer || killer === victim || !m.players[killer] || m.mode === "range") return next;
  if (m.mode === "tdm" && m.players[killer].team === m.players[victim].team) return next;
  next = withPlayer(next, killer, p => ({kills: p.kills + 1, score: p.score + 1, tier: p.tier + (m.mode === "gungame" ? 1 : 0)}));
  if (m.mode === "gungame" && next.players[killer].tier >= GUN_LADDER.length) return finish(next, next.players[killer].name, `${next.players[killer].name} won with every gun`);
  if (m.mode === "tdm" && teamKills(next, m.players[killer].team) >= TDM_TARGET) return finish(next, m.players[killer].team, `Team ${m.players[killer].team} won`);
  return next;
}

/**
 * Pure function. A player put down a hostile creature of a wave, or hit a dummy of the range (`points` is what the range gives).
 * @example applyCreature(newMatch("waves", [{id: "a", name: "Pip"}]), "a", 0).players.a.kills // 1
 * @example applyCreature(newMatch("range", [{id: "a", name: "Pip"}]), "a", 14).players.a.score // 14
 */
export const applyCreature = (m, name, points) => m.over || !m.players[name] ? m : withPlayer({...m, left: Math.max(0, m.left - (m.mode === "waves" ? 1 : 0))}, name, p => ({kills: p.kills + (m.mode === "waves" ? 1 : 0), score: p.score + (m.mode === "range" ? points : 1)}));

/** Range points of a hit before distance and head count: a body hit; every four blocks of distance add one; the head doubles the sum. */
const RANGE_BASE = 3, RANGE_PER_BLOCKS = 4;

/**
 * Pure function. Range points for one hit: more from farther away, double for the head.
 * @example rangePoints(10, false) // 6
 * @example rangePoints(40, true) // 26
 */
export const rangePoints = (distance, head) => (RANGE_BASE + Math.round(distance / RANGE_PER_BLOCKS)) * (head ? 2 : 1);

/**
 * Pure function. How many creatures a wave has.
 * @example waveSize(1, 1) // 4
 * @example waveSize(5, 2) // 12
 */
export const waveSize = (wave, players) => Math.floor((WAVE_BASE + wave) * (1 + (players - 1) * WAVE_PER_PLAYER));

/**
 * Pure function. The creature kinds one wave is made of, in order (cycling through the kinds that have appeared by then).
 * @example waveCrew(1, 3) // ["runner", "runner", "runner"]
 * @example waveCrew(3, 6) // ["runner", "spitter", "brute", "runner", "spitter", "brute"]
 */
export function waveCrew(wave, count) {
  const kinds = WAVE_KINDS.filter(([, first]) => first <= wave).map(([k]) => k);
  return Array.from({length: count}, (_, i) => kinds[i % kinds.length]);
}

/**
 * Pure function. Starts the next wave of a wave survival match.
 * @example nextWave(newMatch("waves", [{id: "a", name: "Pip"}])).wave // 1
 */
export const nextWave = m => m.over ? m : {...m, wave: m.wave + 1, left: waveSize(m.wave + 1, Object.keys(m.players).length), rest: WAVE_REST};

/**
 * Pure function. The scoreboard: one row per player, best first. `value` is what the mode ranks by (kills, or points on the range).
 *
 * @returns {Array<{id: string, name: string, team: string, kills: number, deaths: number, value: number}>}
 * @example scoreRows(applyKill(newMatch("tdm", [{id: "a", name: "Pip"}, {id: "b", name: "Moss"}]), "a", "b"))[0] // {id: "a", name: "Pip", team: "red", kills: 1, deaths: 0, value: 1}
 */
export const scoreRows = m => Object.entries(m.players).map(([id, p]) => ({id, name: p.name, team: p.team, kills: p.kills, deaths: p.deaths, value: m.mode === "range" ? p.score : m.mode === "gungame" ? p.tier : p.kills}))
  .sort((a, b) => b.value - a.value || a.deaths - b.deaths);

/**
 * Pure function. The one line above the scoreboard: what the match asks and how far it is.
 * @example headline(newMatch("tdm", [{id: "a", name: "Pip"}, {id: "b", name: "Moss"}])) // "Team Deathmatch: red 0, blue 0 (15 to win)"
 * @example headline(nextWave(newMatch("waves", [{id: "a", name: "Pip"}]))) // "Wave Survival: wave 1, 4 left, 3 lives"
 */
export function headline(m) {
  const name = MODES[m.mode].name;
  if (m.over) return `${name}: ${m.over.text}`;
  if (m.mode === "tdm") return `${name}: ${TEAMS.map(t => `${t} ${teamKills(m, t)}`).join(", ")} (${TDM_TARGET} to win)`;
  if (m.mode === "gungame") return `${name}: first to finish the ${GUN_LADDER.length} guns`;
  if (m.mode === "range") return `${name}: ${Math.ceil(m.time)} seconds left`;
  const deaths = Object.values(m.players).reduce((s, p) => s + p.deaths, 0), lives = WAVE_LIVES * Object.keys(m.players).length - deaths;
  return `${name}: wave ${m.wave}, ${m.left} left, ${lives} lives`;
}

/**
 * The arenas, each a Places row (weapons/arena_places.js): the middle of the floor, high over the world so no terrain is in the way (the world is 2^19 blocks tall), the half side
 * of the floor, the wall height (blocks) and whether the floor has cover. `pit` is the big one, `duel` a small bare square for two.
 * Both stand inside the central online region (net/codec.js REGION_BLOCKS: x and z from -1024 to 1024): players of one region share a room, and a player
 * who walks out of it leaves the room, so an arena outside it would cut the players off from each other.
 */
export const SITES = {
  pit: {x: 256, y: 700, z: 256, half: 24, wall: 8, cover: true, name: "Shooting Arena"},
  duel: {x: 256, y: 700, z: 400, half: 12, wall: 6, cover: false, name: "Duel Pit"},
};
export const ARENA = SITES.pit;

/**
 * Pure function. The blocks of the arena as boxes [x0, y0, z0, x1, y1, z1, block key] in world coordinates, in the order they are placed: floor, walls, cover, team pads.
 * Cover is a ring of low sandbag walls and four pillars; the pads mark where each team starts (u = -half + 3 for red, + half - 3 for blue).
 *
 * @example arenaBoxes()[0] // [232, 700, 232, 280, 700, 280, "concrete"]
 * @example arenaBoxes().every(b => b.length === 7) // true
 */
export function arenaBoxes(at = ARENA) {
  const {x, y, z, half, wall, cover} = at, box = (u0, v0, h0, u1, v1, h1, key) => [x + u0, y + h0, z + v0, x + u1, y + h1, z + v1, key];
  const pillars = !cover ? [] : [[-8, -8], [8, -8], [-8, 8], [8, 8]].map(([u, v]) => box(u - 1, v - 1, 1, u, v, 4, "stone_brick"));
  const bags = !cover ? [] : [box(-16, -3, 1, -15, 3, 2, "sandbag_olive"), box(15, -3, 1, 16, 3, 2, "sandbag_olive"), box(-3, -15, 1, 3, -14, 2, "sandbag_olive"), box(-3, 14, 1, 3, 15, 2, "sandbag_olive")];
  return [
    box(-half, -half, 0, half, half, 0, "concrete"),
    box(-half, -half, 1, half, -half, wall, "concrete_dark"), box(-half, half, 1, half, half, wall, "concrete_dark"),
    box(-half, -half, 1, -half, half, wall, "concrete_dark"), box(half, -half, 1, half, half, wall, "concrete_dark"),
    ...pillars, ...bags,
    box(-half + 2, -2, 0, -half + 4, 2, 0, "glass_red"), box(half - 4, -2, 0, half - 2, 2, 0, "glass_blue"),
  ];
}

/**
 * Pure function. Where a team starts in the arena (feet position, world coordinates): red west, blue east, everyone else in the middle on the range side.
 * @example startSpot("red") // [235, 701, 256]
 * @example startSpot("blue", 1) // [277, 701, 258]
 */
export function startSpot(team, n = 0, at = ARENA) {
  const side = team === "red" ? -1 : team === "blue" ? 1 : 0;
  return [at.x + side * (at.half - 3), at.y + 1, at.z + n * 2];
}

/** The guns a player holds in a mode, in hotbar order: gun game one gun by tier, the others a small kit. */
const KITS = {tdm: ["assault_rifle", "marshal_revolver", "scatter_gun"], range: ["pocket_pistol", "assault_rifle", "marksman_rifle", "scatter_gun"], waves: ["assault_rifle", "scatter_gun", "marksman_rifle", "marshal_revolver"]};

/**
 * Pure function. The gun keys a player holds, in hotbar order.
 * @example loadoutFor("gungame", 2) // ["marshal_revolver"]
 * @example loadoutFor("tdm", 0)[0] // "assault_rifle"
 */
export const loadoutFor = (mode, tier) => mode === "gungame" ? [gunFor(tier)] : KITS[mode];
