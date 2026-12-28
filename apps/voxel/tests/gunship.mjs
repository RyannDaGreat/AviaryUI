// Helicopters (fleet/rotors.js, fleet/combat.js, fleet/ai.js): the rotor speed, and a door gun that aims from its own muzzle so a gunship hits what it looks at.
// Run: node tests/gunship.mjs     Exit code 1 on a failure.
import {rotorRevs} from "../src/game/fleet/rotors.js";
import {anglesTo, noseDir, fireGuns, rayPointDistance} from "../src/game/fleet/combat.js";

let failed = 0;
const eq = (a, b, label) => { if (JSON.stringify(a) !== JSON.stringify(b)) { failed++; console.log("FAIL", label, JSON.stringify(a), "!=", JSON.stringify(b)); } else console.log("ok  ", label); };

eq([rotorRevs(0, false), rotorRevs(1, false), rotorRevs(0.5, true)], [2.5, 7, 1], "rotor speed: idle, full, winding down");
eq(anglesTo([0, 0, 0], [0, 0, -10]), {yaw: 0, pitch: 0}, "angles: straight ahead");
eq(Math.round(anglesTo([0, 0, 0], [-10, 10, 0]).pitch * 100), 79, "angles: 45 degrees up");

// A gunship whose hull origin is 6 blocks to the side of its muzzle, 60 blocks from a standing player: aimed from the origin the volley passes 6 blocks wide, aimed from the muzzle it centres on him.
const player = [60, 0, 0], muzzle = [0, 0, 6], origin = [0, 0, 0];
const missFrom = from => { const a = anglesTo(origin, player); return rayPointDistance(from, noseDir(a.yaw, a.pitch), 100, player); };
const aimFrom = from => { const a = anglesTo(from, player); return rayPointDistance(from, noseDir(a.yaw, a.pitch), 100, player); };
eq(missFrom(muzzle) > 1.1, true, `from the origin the muzzle's shot misses by ${missFrom(muzzle).toFixed(1)} blocks`);
eq(aimFrom(muzzle) < 0.01, true, "from the muzzle it goes through him");

// fireGuns uses the muzzle aim for a brain-flown gun and the nose for a flown one.
const shots = [];
const fake = aimAt => {
  const c = {type: "helicopter", gunClock: 0, muzzle: false, yaw: 0, pitch: 0, gunYaw: 0, gunPitch: 0, aimAt, brain: aimAt ? {} : null, team: "enemy"};
  const asm = {controller: c, toWorld: cell => [cell[0], cell[1], cell[2]]};
  const g = {rayShot: (from, dir) => { shots.push({from, dir}); return null; }, mobs: {rayHit: () => null}, player: {body: {x: 60, y: 0, z: 0, h: 0}}, assemblies: {}, hurtPlayer: () => {}, particles: {burst() {}}, military: {fx: {tracer() {}}}};
  return {g, asm};
};
{ const {g, asm} = fake([60, 0, 0]); fireGuns(g, asm, 0.01); const s = shots.pop(); eq(s.dir[0] < -0.0 || s.dir[0] > 0.9, true, "a brain-flown gun fires toward its target (+x), not along the nose (-z)"); }
{ const {g, asm} = fake(null); fireGuns(g, asm, 0.01); const s = shots.pop(); eq(s.dir[2] < -0.99, true, "a flown gun fires along its aim"); }

console.log(failed ? `${failed} failed` : "gunship: ok");
process.exit(failed ? 1 : 0);
