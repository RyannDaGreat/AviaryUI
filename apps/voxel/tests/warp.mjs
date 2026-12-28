// Warp (owner msg 290): every place is listed and searchable, /warp finds places and players, and a player can bring another one.
// Run: node tests/warp.mjs     Exit code 1 when a check fails.
import "../src/game/universe/index.js"; // registers the atlas rows of the Places menu (the game imports it)
import {placeKinds, placeKindsIn, oneRowPerPlace, terrainFor, locate} from "../src/game/places.js";
import {NATURAL} from "../src/game/structures/kinds.js";
import {atlasPlaces} from "../src/game/universe/index.js";
import {rankTargets} from "../src/game/warp/rank.js";
import {Bring, COUNTDOWN_S, ASK_S, decide, parsePolicy} from "../src/game/warp/bring.js";
import {resolveWarp} from "../src/game/warp/commands.js";
import {ONLINE_SEED} from "../src/game/net/net.js";
import {isCoordinates} from "../src/game/net/commands.js";

Object.defineProperty(globalThis, "localStorage", {value: {getItem: () => null, setItem() {}}, configurable: true}); // the bring setting is kept in the browser
let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* ---- the list: the shared world holds every row, and the rows the owner asked for are there ---- */
const rows = new Map(placeKinds().map(k => [k.id, k]));
const online = placeKindsIn(terrainFor(ONLINE_SEED));
const expected = oneRowPerPlace(placeKinds().filter(k => !k.awayOnly)); // the way out of other worlds is not listed at home, a duplicate place is listed once
check("the online world's profile lists every place row", online.length === expected.length, `${online.length} of ${expected.length}`);
check("a lot of places", rows.size > 400, String(rows.size));
const WANTED = ["atlas:vampire_castle", "atlas:tank_arena", "atlas:city", "arcade:city", "market:city", "structure:town", "structure:city", "village:market", "gate_ruin", "place:deep_glowworm_cave", "cinder:gate", "cinder:keep", "skyisland", "landmark:mountain", "structure:ruin", "place:mushroom_hollow", "atlas:gym_forge", "atlas:giants_land", "space:moon", "themepark", "military:army_camp", "front:landing", "front:citadel", "atlas:carrier", "atlas:carrier_west"];
for (const id of WANTED) check(`row ${id}`, rows.has(id));
check("every atlas row has a Places row", atlasPlaces().every(r => rows.has(`atlas:${r.id}`)));

/* every natural structure kind has a row of its own, or is named here with the row that covers it (a new structure kind fails this until it is listed) */
const COVERED_BY = {road: null /* a road is not a destination */, undermere: "ages:undermere", giantland: "giants:land", keep: "place:keep", mine: "place:mine", mineshaft: "place:mineshaft", deepmine: "place:deepmine", lattice: "place:lattice", landmark: "landmark:mountain", landmark_mountain: "landmark:mountain"};
const needs = new Set(placeKinds().map(k => k.needs));
for (const {name} of NATURAL) {
  const covered = needs.has(`structure:${name}`) || (name in COVERED_BY && (COVERED_BY[name] === null || rows.has(COVERED_BY[name])));
  check(`structure kind ${name} can be warped to`, covered);
}

/* a row that is not another world finds a spot in the shared world */
for (const id of ["atlas:vampire_castle", "atlas:city", "gate_ruin", "structure:town", "place:deep_glowworm_cave", "skyisland"]) {
  const spot = locate(id, terrainFor(ONLINE_SEED), {x: 0, z: 0});
  check(`${id} has a spot from the middle`, !!spot && Number.isFinite(spot.x) && Number.isFinite(spot.z), JSON.stringify(spot && {x: Math.round(spot.x), z: Math.round(spot.z)}));
}
check("a home-world atlas row is a teleport in the shared world, not a link", locate("atlas:vampire_castle", terrainFor(ONLINE_SEED), {x: 0, z: 0}).sameWorld === true);
const cinder = locate("cinder:gate", terrainFor(ONLINE_SEED), {x: 0, z: 0});
check("a place in another world links (online it asks to leave online play first)", typeof cinder?.travel === "function" && !cinder.sameWorld);
check("the Moon row is another world", !locate("atlas:moon", terrainFor(ONLINE_SEED), {x: 0, z: 0}).sameWorld);

/* ---- search ---- */
const list = [...rows.values()];
check("search 'cinder' finds the Cinderlands rows first", rankTargets(list, "cinder").slice(0, 6).every(k => k.id.startsWith("cinder:") || /cinder/i.test(k.label + k.group)));
check("search 'glowworm' finds the cave", rankTargets(list, "glowworm")[0].id === "place:deep_glowworm_cave");
check("search 'vampire castle' finds the castle", rankTargets(list, "vampire castle")[0].id === "atlas:vampire_castle", rankTargets(list, "vampire castle")[0].id);
check("search 'gate ruin' finds the ring gate", rankTargets(list, "ring gate").some(k => k.id === "gate_ruin"));
check("search with no match is empty", rankTargets(list, "zzzxqq").length === 0);
check("resolveWarp: a player's name is one target", resolveWarp([{id: "player:Moss", label: "Moss"}, ...list], "moss").target?.id === "player:Moss");
check("resolveWarp: an exact id wins over longer matches", resolveWarp(list, "gate_ruin").target?.id === "gate_ruin");

/* ---- bring ---- */
/** A fake net with one peer: records what was sent, said and where the player was moved. */
function fakeNet() {
  const sent = [], said = [], moves = [], peer = {id: "p1", display: "Moss", pose: {x: 100, y: 60, z: 40}};
  const net = {active: true, sent, said, moves, peer, me: {display: "Pip"}, online: {peers: new Map([["p1", peer]])},
    g: {player: {body: {x: 5, y: 70, z: 9}}, say: t => said.push(t)}, send: (type, payload, to) => sent.push({type, payload, to}), say: t => said.push(t), moveTo: (x, y, z) => moves.push([x, y, z])};
  return net;
}
{
  const net = fakeNet(), bring = new Bring(net);
  check("default rule is auto", bring.policy === "auto" || bring.policy === undefined);
  bring.policy = "auto";
  bring.onRequest(net.peer, {x: 10, y: 61, z: 12});
  check("auto: waits the countdown, then moves the player beside the sender's newest position", (bring.update(COUNTDOWN_S - 0.5), net.moves.length === 0) && (bring.update(1), net.moves.length === 1 && net.moves[0][0] > 100 && net.moves[0][2] === 40), JSON.stringify(net.moves));
  check("auto: the sender is told yes", net.sent.at(-1).type === "bring_reply" && net.sent.at(-1).payload.ok === true && net.sent.at(-1).to === "p1");
  bring.onRequest(net.peer, {x: 10, y: 61, z: 12}); bring.stay(); bring.update(10);
  check("auto: /stay cancels and tells the sender", net.moves.length === 1 && net.sent.at(-1).payload.ok === false);
  bring.policy = "ask"; bring.onRequest(net.peer, {x: 10, y: 61, z: 12}); bring.update(COUNTDOWN_S + 1);
  check("ask: waits for an answer past the auto countdown", net.moves.length === 1);
  bring.accept();
  check("ask: /accept moves the player", net.moves.length === 2);
  bring.onRequest(net.peer, {x: 10, y: 61, z: 12}); bring.update(ASK_S + 1);
  check("ask: the request lapses and the sender is told", net.moves.length === 2 && net.sent.at(-1).payload.ok === false && bring.pending === null);
  bring.policy = "off"; const before = net.sent.length; bring.onRequest(net.peer, {x: 10, y: 61, z: 12});
  check("off: declined at once, nothing pending", bring.pending === null && net.sent.length === before + 1 && net.sent.at(-1).payload.ok === false);
  let threw = false; try { bring.onRequest(net.peer, {x: "a"}); } catch { threw = true; }
  check("a request without a position is an error, not a move", threw);
  const out = bring.request({id: "p1", name: "Moss"});
  check("request sends one bring message with this player's position", net.sent.at(-1).type === "bring" && net.sent.at(-1).payload.x === 5 && net.sent.at(-1).to === "p1" && out.includes("Moss"));
  bring.policy = "auto"; bring.onRequest(net.peer, {x: 1, y: 2, z: 3}); net.online.peers.delete("p1"); bring.update(0.1);
  check("a request from a player who left is dropped", bring.pending === null);
}
check("/tp tells coordinates from a name with spaces", isCoordinates(["10", "~", "-4.5"]) && isCoordinates(["~", "~20", "~"]) && !isCoordinates(["Penguin", "57", "2"]) && !isCoordinates(["Moss"]));
check("parsePolicy and decide", parsePolicy("Off") === "off" && decide("ask").action === "ask" && decide("off").action === "decline");

console.log(failed ? `${failed} check(s) failed` : "all checks pass");
process.exit(failed ? 1 : 0);
