// Creatures and the player never overlap (contact.js), whatever the kind, in the air, on the ground and in water; attackers strike from the front.
// Every registered kind is put into an open arena (tests/fixtures/contact_arena.mjs; water for swimmers) with a player who stands, walks into it and turns
// round, and the clearance between the two bodies is traced every step: it must never fall below zero (the two body radii). Hostile kinds run 30 s, the
// others 8 s; the hits they land are counted, and the kinds with the front rule (small flyers, cavefin) must land them from in front of the player.
// Usage: node apps/voxel/tests/contact.mjs [kind ...] [--trace]    (exit code 1 when a check fails; --trace prints one line per kind)
import {KINDS} from "../src/game/mobs.js";
import {ID} from "../src/game/blocks.js";
import {penetration, contactDistance, keepApart} from "../src/game/contact.js";
import {touching, arrived} from "../src/game/enemies/kit.js";
import {scenario, PLAYER} from "./fixtures/contact_arena.mjs";
import {atlasStats} from "../src/game/skins/index.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const args = process.argv.slice(2), trace = args.includes("--trace"), only = args.filter(a => !a.startsWith("--"));

/* ---------- pure rules ---------- */
const at = (x, y, z, w = 0.9, h = 0.6) => ({x, y, z, w, h});
const player = {...at(0, 0, 0, PLAYER.w, PLAYER.h), yaw: 0};
check("contactDistance is the mean width", Math.abs(contactDistance({w: 0.9}, {w: 0.6}) - 0.75) < 1e-9);
check("penetration: in front, overlapping", Math.abs(penetration(at(0, 0, -0.5), player).depth - 0.25) < 1e-9);
check("penetration: apart is null", penetration(at(0, 0, -2), player) === null);
check("penetration: over the head is null", penetration(at(0, 2, -0.2), player) === null);
check("penetration: same spot goes out in front", penetration(at(0, 0, 0), {...player, yaw: Math.PI / 2}).nx === -1);
check("touching: a short reach still lands on a body it touches", touching({dist: 0.8, m: {body: at(0, 0, 0)}, ctx: {player: {...PLAYER, y: 0, dead: false}}}, 0.5));
check("arrived: at contact, not before", arrived({dist: 0.8, m: {body: at(0, 0, 0)}, ctx: {player: {...PLAYER}}}) && !arrived({dist: 1.5, m: {body: at(0, 0, 0)}, ctx: {player: {...PLAYER}}}));
{ // a wall right behind the creature: the player gives way, and the speed into the player is gone
  const world = {getBlock: (x, y, z) => (y < 0 || z <= -2 ? ID.stone : 0)};
  const m = {id: 1, state: "idle", body: {x: 0, y: 0, z: -0.5, w: 0.9, h: 0.6, vx: 0, vy: 0, vz: 2, noclip: false}};
  const p = {...player};
  let pushed = 0;
  keepApart(world, m, p, (dx, dz) => { p.z += dz; pushed += Math.hypot(dx, dz); });
  const gap = Math.hypot(m.body.x - p.x, m.body.z - p.z) - contactDistance(m.body, p);
  check("keepApart: against a wall the player is pushed back, not the creature through", pushed > 0.1 && gap > -1e-6, `pushed ${pushed.toFixed(3)}, gap ${gap.toFixed(4)}`);
  check("keepApart: the speed into the player is gone", Math.abs(m.body.vz) < 1e-9, `${m.body.vz}`);
}

/* ---------- every kind in the arena ---------- */
/** The kinds with the front rule (kit.js `pester`, the cavefin): a hit from one of these lands only while the player has it in view, under this angle (radians, kit.js `offView`). */
const FRONT_KINDS = new Set(["glintswarm", "pagefly", "wardrone", "nightkite", "cavefin"]), FRONT_LIMIT = 1.4;
/** Rounding error allowed in a clearance (blocks): the bodies never overlap by more than this. */
const OVERLAP_EPSILON = 1e-6;
/** Kinds run three at a time (a flock takes turns and crowds the player), the others alone. */
const FLYERS = ["glintswarm", "pagefly", "nightkite", "wardrone", "gloombat"];
const SPOTS = [i => [0.5 + i * 0.3, 5.5], i => [-0.4, -4.5 - i * 0.3], i => [0.2, 0.2]]; // behind, in front, and on the player's own spot
/** Rows in the skin atlas before it is full (skins/atlas.js MAX_HEIGHT: the texture size WebGL 2 promises everywhere). */
const MAX_ATLAS_ROWS = 2048;
const HOSTILE_SECONDS = 30, OTHER_SECONDS = 8;
const kinds = (only.length ? only : Object.keys(KINDS)).filter(k => KINDS[k]);
let worst = {kind: "", clearance: Infinity}, totalHits = 0;
const bad = [], behind = [], crashed = [];
for (const kind of kinds) {
  const def = KINDS[kind], hostile = !!def.hostile;
  let clearance = Infinity, minCentre = Infinity, hits = [];
  try {
    for (const walker of [false, true]) for (const from of SPOTS) {
      const r = scenario(kind, {seconds: hostile ? HOSTILE_SECONDS : OTHER_SECONDS, walker, from, water: !!def.water, count: def.swarm || FLYERS.includes(kind) ? 3 : 1});
      clearance = Math.min(clearance, r.clearance); minCentre = Math.min(minCentre, r.minCentre); hits = hits.concat(r.hits);
    }
  } catch (e) { crashed.push(`${kind}: ${e.message}`); console.log(`FAIL ${kind} crashed in its own step: ${e.stack.split("\n").slice(0, 3).join(" | ")}`); continue; } // reported and counted below, so one broken kind does not hide the others
  totalHits += hits.length;
  if (clearance < -OVERLAP_EPSILON) bad.push(`${kind} ${clearance.toFixed(3)}`);
  if (clearance < worst.clearance) worst = {kind, clearance};
  const back = hits.filter(h => h.from > FRONT_LIMIT).length;
  if (FRONT_KINDS.has(kind) && back) behind.push(`${kind} ${back} of ${hits.length}`);
  if (hostile && !FRONT_KINDS.has(kind) && back) console.log(`note ${kind}: ${back} of ${hits.length} hits landed from outside the view (no front rule for this kind)`);
  if (trace) console.log(`${kind.padEnd(16)} ${hostile ? "hostile" : "       "} min clearance ${clearance.toFixed(3)}  min centre distance ${minCentre.toFixed(2)}  hits ${hits.length}`);
}
check(`${kinds.length} kinds never overlap the player (clearance >= 0 in every step)`, bad.length === 0, bad.length ? bad.join(", ") : `smallest clearance ${worst.clearance.toFixed(4)} (${worst.kind}); ${totalHits} hits landed in all`);
check("no kind crashes while it runs", crashed.length === 0, crashed.join("; "));
check("hits of kinds with the front rule land from in front", behind.length === 0, behind.join(", "));
if (!only.length) {
  const missing = FLYERS.filter(k => !KINDS[k]);
  check("the explicit flyers exist", missing.length === 0, missing.join(","));
}
const atlas = atlasStats();
check("the skin atlas keeps room after every kind has spawned with its random looks", atlas.used < MAX_ATLAS_ROWS, `${atlas.used} of ${MAX_ATLAS_ROWS} rows used`);
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
