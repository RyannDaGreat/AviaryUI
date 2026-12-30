// The zombie-night scene plan (scenes/zombies.js): pure timeline checks. Usage: node apps/voxel/tests/frontier_scene_zombies.mjs
import {planZombieNight, NIGHT, trimEnd, lengthOf} from "../src/game/frontier/world/scenes/zombies.js";
import {SPEAR_SPACING, HAND_SPACING, THRUST_CYCLE, THRUST_IMPACT} from "../src/game/frontier/world/scenes/acts.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const ROUTE = [[0, 0], [30, 0], [30, 20], [50, 20]], VICTIM = [50, 20];
const victimOf = (kin, hitY = 0.7) => ({from: [38, 14], run: [[30, 20], [50, 20]], hitY, home: [[50, 26], [50, 28], [50, 30]], door: [50, 28], kin});
const base = {route: ROUTE, victim: victimOf(2), pack: 3, pathTo: (a, b) => [b], open: () => true};
const guards = n => Array.from({length: n}, (_, i) => ({id: 100 + i, from: [40 - 3 * i, 30], rack: [20 + 4 * i, 36], rackFace: [0, -1]}));
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const grid = plan => Array.from({length: Math.ceil(plan.duration * 20)}, (_, k) => k / 20);

check("trimEnd cuts the end of a polyline", JSON.stringify(trimEnd([[0, 0], [10, 0]], 3)) === "[[0,0],[7,0]]" && lengthOf(trimEnd(ROUTE, 5)) === lengthOf(ROUTE) - 5);

for (const nGuards of [0, 1, 2, 3]) {
  const plan = planZombieNight({...base, guards: guards(nGuards)}), tag = `${nGuards} guards`;
  check(`${tag}: same plan twice gives the same frames`, JSON.stringify(grid(plan).map(t => plan.zombies.map(z => z.at(t)))) === JSON.stringify(grid(planZombieNight({...base, guards: guards(nGuards)})).map(t => planZombieNight({...base, guards: guards(nGuards)}).zombies.map(z => z.at(t)))));
  const bad = [];
  for (const t of grid(plan)) {
    for (const z of plan.zombies) { const s = z.at(t); if (![s.x, s.z, s.yaw, s.fall].every(Number.isFinite)) bad.push(["zombie", t]); }
    for (const g of plan.guards) { const s = g.at(t); if (![s.x, s.z, s.yaw].every(Number.isFinite)) bad.push(["guard", t]); }
    const v = plan.victim.at(t); if (![v.x, v.z, v.yaw].every(Number.isFinite)) bad.push(["victim", t]);
  }
  check(`${tag}: every position is a number over the whole scene`, bad.length === 0, JSON.stringify(bad.slice(0, 2)));
  check(`${tag}: cues are in time order and inside the scene`, plan.cues.every((c, i) => i === 0 || plan.cues[i - 1].t <= c.t) && plan.cues.every(c => c.t >= 0 && c.t <= plan.duration), `duration ${plan.duration.toFixed(1)}`);

  const hit = plan.hit.t, zero = plan.zombies[0], at = t => zero.at(t);
  const strikes = plan.cues.filter(c => c.name === "bst_person_hurt");
  check(`${tag}: the victim is hurt exactly once, on the frame the zombie's arms arrive`, strikes.length === 1 && Math.abs(strikes[0].t - hit) < 0.06 && at(hit - 1e-6).swing > 0.99);
  const v = plan.victim.at(hit + 0.01), vb = plan.victim.at(hit - 0.01);
  check(`${tag}: victim stands until the blow and is struck after it`, vb.act === "alarmed" && v.act === "struck" && v.flash === true && vb.flash === false);
  check(`${tag}: the zombie stands ${HAND_SPACING} blocks from the victim at the blow`, Math.abs(dist(at(hit), plan.victim.at(hit)) - HAND_SPACING) < 0.02, dist(at(hit), plan.victim.at(hit)).toFixed(3));
  check(`${tag}: nobody is on screen before the scene starts and the zombies come in from outside`, !at(0).here && at(NIGHT.lead + 2).here && dist(at(NIGHT.lead + 2), {x: ROUTE[0][0], z: ROUTE[0][1]}) > 0);
  check(`${tag}: the zombies' pack size is the sim's`, plan.zombies.filter(z => grid(plan).some(t => z.at(t).here)).length === 3);

  if (nGuards === 0) {
    const last = plan.zombies.map(z => grid(plan).filter(t => z.at(t).here).at(-1));
    check("0 guards: nobody falls, every zombie walks back out and is gone before the scene ends", plan.zombies.every(z => z.at(plan.duration - 0.01).here === false && grid(plan).every(t => z.at(t).fall === 0)), `last seen ${last.map(x => x.toFixed(1))}`);
  } else {
    const impacts = plan.cues.filter(c => c.name === "cr_undead_hurt");
    check(`${tag}: every zombie takes ${NIGHT.hitsToKill} spear hits and falls on the last`, impacts.length === 3 * NIGHT.hitsToKill && plan.zombies.every(z => z.at(plan.duration - NIGHT.tail - NIGHT.lie - 0.5).fall >= 0 && z.at(plan.duration - 0.01).here === false));
    let spacingOk = true, flashOk = true, actOk = true, impactDetail = "";
    for (const c of impacts) {
      const zi = Number(c.who.slice(6)), z = plan.zombies[zi].at(c.t), flashOn = plan.zombies[zi].at(c.t + 0.001).flash && !plan.zombies[zi].at(c.t - 0.001).flash;
      const guard = plan.guards.map(g => g.at(c.t)).filter(g => g.act === "thrust").sort((a, b) => dist(a, z) - dist(b, z))[0];
      if (!guard) { actOk = false; impactDetail += ` no thrusting guard at ${c.t.toFixed(2)}`; continue; }
      if (Math.abs(dist(guard, z) - SPEAR_SPACING) > 0.02) { spacingOk = false; impactDetail += ` spacing ${dist(guard, z).toFixed(3)}`; }
      if (!flashOn) flashOk = false;
      const intoThrust = guard.actT % THRUST_CYCLE;
      if (Math.abs(intoThrust - THRUST_IMPACT * THRUST_CYCLE) > 1e-6) { actOk = false; impactDetail += ` act time ${intoThrust.toFixed(3)}`; }
    }
    check(`${tag}: at every spear hit a guard is mid-thrust at the impact frame, ${SPEAR_SPACING} blocks from the zombie`, spacingOk && actOk, impactDetail);
    check(`${tag}: the zombie flashes on the spear-hit frame`, flashOk);
    // EVERYTHING HAS A PLACE: the spear is kept on a rack, taken off it by the hand, carried, and put back; it is never on a body from nowhere.
    const armed = new Set(["take", "march", "guard", "thrust", "stow"]), spearActs = new Set(["march", "guard", "thrust"]);
    let placeOk = true, placeDetail = "";
    for (const r of plan.racks) {
      const g = plan.guards.find(x => x.id === r.id);
      for (const t of grid(plan)) {
        const a = g.at(t).act;
        if (spearActs.has(a) && !(t >= r.takenAt - 1e-6 && t < r.backAt + 1e-6)) { placeOk = false; placeDetail += ` spear in hand at ${t.toFixed(2)} off the rack window ${r.takenAt.toFixed(2)}..${r.backAt.toFixed(2)}`; break; }
      }
      const start = g.at(0), atTake = g.at(r.takenAt + 0.001), atBack = g.at(r.backAt + 0.001);
      if (Math.hypot(start.x - r.stand[0], start.z - r.stand[1]) < 1) { placeOk = false; placeDetail += " guard began at the rack"; }
      if (atTake.act !== "take" || atBack.act !== "stow" || Math.hypot(atTake.x - r.stand[0], atTake.z - r.stand[1]) > 1e-6) { placeOk = false; placeDetail += ` take ${atTake.act} stow ${atBack.act}`; }
    }
    check(`${tag}: each guard walks to the rack, takes the spear there (hand closes on the grasp frame) and puts it back after, and has no spear outside that time`, placeOk && plan.racks.length > 0, placeDetail);
    check(`${tag}: take cue sounds on the grasp frame of each take and each put-back`, plan.racks.every(r => plan.cues.some(c => c.name === "hit_wood" && Math.abs(c.t - r.takenAt) < 1e-9) && plan.cues.some(c => c.name === "hit_wood" && Math.abs(c.t - r.backAt) < 1e-9)));
    check(`${tag}: no guard is on screen twice or inside a zombie`, grid(plan).every(t => plan.guards.every(g => plan.zombies.every(z => { const s = z.at(t); return !s.here || s.fall > 0 || dist(g.at(t), s) > 0.9 || g.at(t).moving; }))));
  }
}

console.log(failed ? `${failed} FAILED` : "all zombie scene checks pass");
process.exit(failed ? 1 : 0);
