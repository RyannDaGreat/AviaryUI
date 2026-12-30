// The bandit raid on a caravan (scenes/raid.js): pure timeline checks. Usage: node apps/voxel/tests/frontier_scene_raid.mjs
import {projectOnPath, crossingTime, heldDistance, trackAt, planRaid, campSpot, lootSpot, clubSpot} from "../src/game/frontier/world/scenes/raid.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e, dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const grid = (a, b, n = 400) => Array.from({length: n + 1}, (_, k) => a + (b - a) * k / n);

check("projectOnPath: the nearest point of a straight road", JSON.stringify(projectOnPath([[0, 0], [10, 0]], [4, 3])) === JSON.stringify({s: 4, x: 4, z: 0}));
check("projectOnPath: past a bend the distance counts the first leg", near(projectOnPath([[0, 0], [10, 0], [10, 10]], [12, 7]).s, 17));
check("crossingTime: the moment a steady walker is 250 blocks along", near(crossingTime(t => 100 * t, 5, 250), 2.5, 1e-9));
check("crossingTime: a walker that stops for the night is found at the first moment, not the last", crossingTime(t => Math.min(100, 200 * t), 5, 100) < 0.51);

const H = {s: 100, tc: 2, hold: 0.1, speed: 1000};
const along = t => Math.min(500, 100 + 400 * Math.max(0, t - 2)); // the sim's walk: 400 blocks a day from the ambush point on
let jump = 0, back = 0, prev = null;
for (const t of grid(1.5, 4, 5000)) { const d = heldDistance(H, along(t), t).s; if (prev !== null) { jump = Math.max(jump, Math.abs(d - prev)); back = Math.min(back, d - prev); } prev = d; }
check("heldDistance: the party never jumps (the largest step between two close moments is small) and never walks back", jump < 1 && back >= 0, `largest step ${jump.toFixed(3)}`);
check("heldDistance: held at the ambush point for the hold and still while held", heldDistance(H, 130, 2.05).held && heldDistance(H, 130, 2.05).s === 100);
check("heldDistance: after the hold it walks on and never gets ahead of the sim's walk", grid(2.1, 4).every(t => heldDistance(H, along(t), t).s <= along(t) + 1e-9));
check("heldDistance: it catches the sim's walk in the end (arrives when the sim says)", heldDistance(H, 500, 4).s === 500 && !heldDistance(H, 500, 4).catching);

check("trackAt: before the first segment they are at the start; during a walk on the line; after it at the end", (() => {
  const tr = [{t0: 1, t1: 3, from: [0, 0], to: [4, 0], carry: false}];
  return trackAt(tr, [0, 0], 0).x === 0 && near(trackAt(tr, [0, 0], 2).x, 2) && trackAt(tr, [0, 0], 9).x === 4 && !trackAt(tr, [0, 0], 9).moving;
})());

const leader = {x: 100, z: 200, dx: 1, dz: 0}, camp = [104, 212];
for (const [bandits, crates] of [[2, 3], [3, 1], [4, 0], [2, 6]]) {
  const p = planRaid({leader, camp, bandits, crates}), all = grid(0, p.duration), name = `${bandits} bandits, ${crates} crates`;
  check(`${name}: every bandit stands in the formation across the road, ahead of the leader, when the party arrives`, p.bandits.every((b, i) => dist(b.at(p.lead), {x: p.formation[i][0], z: p.formation[i][1]}) < 0.05 && b.at(p.lead).x > leader.x + 2), "lead " + p.lead.toFixed(1));
  check(`${name}: they start at their own spots in the camp`, p.bandits.every((b, i) => { const s = campSpot(camp, i), a = b.at(0); return i > 0 || dist(a, {x: s[0], z: s[1]}) < 0.05; }));
  check(`${name}: nobody is hidden in the middle of the scene (all of them are placed once they have stepped out)`, p.bandits.every(b => b.at(p.lead).here));
  const speeds = p.bandits.map(b => { let top = 0, prev = b.at(0); for (const t of all.slice(1)) { const q = b.at(t); top = Math.max(top, dist(q, prev) / (p.duration / 400)); prev = q; } return top; });
  check(`${name}: nobody teleports (the fastest step is a run, 2.6 blocks a second)`, speeds.every(v => v < 2.7), speeds.map(v => v.toFixed(2)).join(","));
  check(`${name}: the party is held from its arrival until just after the last crate is off the cart`, near(p.hold, Math.max(3, ...p.crates.map(c => c.liftAt - p.lead)) + 1.5, 1e-9) || crates === 0, "hold " + p.hold.toFixed(1));
  check(`${name}: each crate is carried by one bandit from the cart to its place at the camp, and the bandit carries it between the two moments`, p.crates.every(c => { const b = p.bandits[c.by], mid = b.at((c.liftAt + c.dropAt) / 2), a = b.at(c.liftAt - 0.5), d = b.at(c.dropAt); return mid.carry && !a.carry && d.x === c.to[0] && d.z === c.to[1]; }));
  check(`${name}: the loot lies in different places at the camp`, new Set(p.crates.map(c => c.to.join())).size === crates);
  check(`${name}: they stand by their club in the camp at the end of the scene and it is put back (nobody is armed)`, p.bandits.every((b, i) => { const s = clubSpot(camp, i), a = b.at(p.duration); return dist(a, {x: s[0], z: s[1]}) < 0.05 && !a.carry && !a.armed; }));
  check(`${name}: a sound at the lift and at the set-down of every crate, and a shout from every bandit`, p.cues.filter(c => c.name === "crate_thump").length === 2 * crates && p.cues.filter(c => c.name === "bst_bandit_shout").length === bandits);
}
{
  const p = planRaid({leader, camp, bandits: 2, crates: 2});
  check("clubs: each club leans in the camp, is taken by hand before the bandit walks out and put back after", p.clubs.every((c, i) => { const b = p.bandits[i]; return !b.at(c.takenAt - 0.5).armed && b.at(c.takenAt + 0.1).armed && !b.at(c.putAt + 0.1).armed && b.at(p.lead).armed; }));
  check("clubs: the bandit stands at the club when they take it", p.clubs.every((c, i) => { const a = p.bandits[i].at(c.takenAt); return dist(a, {x: c.at[0], z: c.at[1]}) < 0.05; }));
  check("threat: the bandits threaten across the road from their arrival to the release", p.bandits.every(b => b.at(p.lead + 0.5).threat && !b.at(p.lead + p.hold + 0.5).threat && !b.at(0).threat));
}
check("lootSpot: the third crate stands beside the first two, the fourth starts a row", lootSpot([0, 0], 3)[1] > lootSpot([0, 0], 2)[1]);
check("planRaid: with nothing taken the hold is only the demand and the release", near(planRaid({leader, camp, bandits: 2, crates: 0}).hold, 4.5));

console.log(failed ? `${failed} FAILED` : "all raid checks pass");
process.exit(failed ? 1 : 0);
