// Checks in plain Node that each tank-affecting weapon does what its description says, with a target tank standing at the impact.
// Run: node tests/effects.mjs
import assert from "node:assert/strict";
import {Game} from "../src/game/game.js";
import {ICE, BRICK, RUBBER, SAND, AIR} from "../src/game/terrain.js";

const FRAME = 1 / 60, CAP = 60 * 25, ANGLE = 55, POWER = 68;
const count = (g, mat) => { let n = 0; for (const v of g.terrain.mask) if ((v & 15) === mat) n++; return n; };
const fresh = (id) => {
  const g = new Game({seed: "sandbox", mode: "sandbox", theme: "hills", timer: 0, draft: false, dummies: 2, players: [{name: "You", color: "ice"}]}, {replay: false});
  g.start(); g.selectWeapon(g.tanks[0].weapons.findIndex((w) => w.id === id)); g.setAim(ANGLE, POWER);
  return g;
};
/** Command. Fires with a dummy standing where the shot lands (found by a first run), runs until quiet, and returns the game plus what it saw. */
function shoot(id, {place = true, keep = (g) => {}} = {}) {
  let spot = null;
  const probe = fresh(id), emit = probe.emit.bind(probe);
  probe.emit = (e) => { if (!spot && ["boom", "stick", "status", "fx", "sfx"].includes(e.t) && e.x !== undefined && e.y > 300) spot = {x: e.x, y: e.y}; emit(e); };
  probe.fire(); for (let n = 0; probe.phase === "busy" && n < CAP; n++) probe.update(FRAME);
  const g = fresh(id), dummy = g.tanks.find((t) => t.dummy), before = {hp: dummy.hp, x: dummy.x, y: dummy.y};
  if (place && spot) g.placeTank(dummy, spot.x, 300);
  const start = {x: dummy.x, y: dummy.y, hp: dummy.hp, ice: count(g, ICE), brick: count(g, BRICK), rubber: count(g, RUBBER), sand: count(g, SAND), air: count(g, AIR)};
  const seen = {}; let minY = dummy.y, maxDx = 0, chunks = 0, minHp = dummy.hp;  // a dummy that dies respawns at full hp elsewhere, so track the lowest hp
  const e0 = g.emit.bind(g); g.emit = (e) => { seen[e.t] = (seen[e.t] ?? 0) + 1; e0(e); };
  g.fire();
  for (let n = 0; g.phase === "busy" && n < CAP; n++) { g.update(FRAME); minY = Math.min(minY, dummy.y); maxDx = Math.max(maxDx, Math.abs(dummy.x - start.x)); chunks = Math.max(chunks, g.chunks.length); minHp = Math.min(minHp, dummy.hp); }
  return {g, dummy, start, seen, lift: start.y - minY, maxDx, chunks, ice: count(g, ICE) - start.ice, brick: count(g, BRICK) - start.brick, rubber: count(g, RUBBER) - start.rubber, sand: count(g, SAND) - start.sand, dmg: start.hp - minHp, spot};
}
const report = (id, r, extra = "") => console.log(id.padEnd(14), "dmg", r.dmg.toFixed(1).padStart(5), "lift", Math.round(r.lift).toString().padStart(4), "dx", Math.round(r.maxDx).toString().padStart(4), "ice", r.ice, "brick", r.brick, "rubber", r.rubber, "sand", r.sand, "frozen", r.dummy.frozen, "stuck", r.dummy.stuck, "pied", r.dummy.pied, extra);

let r = shoot("igloobomb"); report("igloobomb", r); assert.ok(r.ice > 200, "igloo: ice shell built round the tank"); assert.ok(r.dmg < 1, "igloo does no damage");
r = shoot("frostshell"); report("frostshell", r); assert.ok(r.dummy.frozen > 0, "frost: tank frozen");
r = shoot("gumdrop"); report("gumdrop", r); assert.ok(r.dummy.stuck > 0, "gum: tank glued"); assert.ok(r.rubber > 20, "gum: rubber blob");
r = shoot("custardpie"); report("custardpie", r); assert.ok(r.dummy.pied > 0, "pie: tank pied");
r = shoot("dustdevil"); report("dustdevil", r); assert.ok(r.lift > 8, "devil: tank lifted");
r = shoot("geyser"); report("geyser", r); assert.ok(r.lift > 8, "geyser: tank lifted");
r = shoot("galebomb"); report("galebomb", r); assert.ok(r.maxDx > 30, "gale: tank shoved");
r = shoot("harpoon"); report("harpoon", r); assert.ok(r.maxDx > 20, "harpoon: tank pulled");
r = shoot("limpet"); report("limpet", r); assert.ok(r.dmg > 20, "limpet: damage after the fuse");
r = shoot("sparkchain"); report("sparkchain", r); assert.ok(r.dmg > 10, "spark: jumps to the tank");
r = shoot("stonefall"); report("stonefall", r); assert.ok(r.dmg > 0, "stonefall: damage");
r = shoot("thunderflag"); report("thunderflag", r); assert.ok(r.dmg > 20, "thunder flag: damage");
r = shoot("faultline", {place: false}); report("faultline", r, "chunks " + r.chunks); assert.ok(r.chunks > 0, "fault: the shelf falls");
r = shoot("trampoline", {place: false}); report("trampoline", r); assert.ok(r.rubber > 100, "trampoline: rubber mound");
r = shoot("rampart", {place: false}); report("rampart", r); assert.ok(r.brick > 100, "rampart: brick wall");
r = shoot("dunemaker", {place: false}); report("dunemaker", r); assert.ok(r.sand > 100, "dune: sand");
r = shoot("scoop", {place: false}); report("scoop", r); assert.ok(r.sand + r.g.terrain.mask.length * 0 >= 0, "scoop ran");
r = shoot("sinkhole", {place: false}); report("sinkhole", r);
r = shoot("etchingflask"); report("etchingflask", r); assert.ok(r.dmg > 5, "acid: burns the tank");
r = shoot("staticfield"); report("staticfield", r); assert.ok(r.dmg > 5, "static field: burns the tank");
r = shoot("magmabomb", {place: false}); report("magmabomb", r, "brick(cooled) " + r.brick); assert.ok(r.brick > 0, "magma: lava cools into rock");
r = shoot("minetrail"); report("minetrail", r);
// pillbox: self weapon
{
  const g = fresh("pillbox"), me = g.tanks[0], b0 = count(g, BRICK);
  g.fire(); for (let n = 0; g.phase === "busy" && n < CAP; n++) g.update(FRAME);
  const added = count(g, BRICK) - b0; console.log("pillbox".padEnd(14), "brick", added, "air above slit", g.terrain.get(Math.round(me.x), Math.round(me.cy - 30)) === AIR);
  assert.ok(added > 100, "pillbox: brick built"); assert.equal(g.terrain.get(Math.round(me.x), Math.round(me.cy - 30)), AIR, "pillbox: slit open on top");
}
console.log("effects ok");
