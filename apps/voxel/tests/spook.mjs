// The spook director's pure rules (liminal/spook.js): gaze maths, zones, spacing, ramp, ratchet; and the creature table (liminal/entities.js).
// Usage: node apps/voxel/tests/spook.mjs    (exit code 1 when a check fails)
import {fovTans, gazeOf, zoneOf, bearingOf, spotAlong, stageOf, scareBlock, newPacing, noteScare, attackAllowed, gapFor, ratchet, pickWeighted, compassHeadings, ZONE, PEEK_NX, STAGES, MAX_LIVE, MIN_GAP, WINDOW, WINDOW_MAX, RULES, KIND, LEVELS, Spooks} from "../src/game/liminal/spook.js";
import {KINDS} from "../src/game/mobs.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const sq = fovTans(90, 1), wide = fovTans(75, 16 / 9);

/* ---------- gaze maths ---------- */
check("fovTans 90 degrees square", near(sq.tanV, 1) && near(sq.tanH, 1));
check("fovTans wide screen", near(wide.tanH, Math.tan(75 * Math.PI / 360) * 16 / 9));
check("gazeOf straight ahead", (g => g.ahead && near(g.nx, 0) && near(g.ny, 0) && near(g.dist, 10))(gazeOf([0, 0, 0], 0, 0, [0, 0, -10], sq)));
check("gazeOf right of centre is positive nx", near(gazeOf([0, 0, 0], 0, 0, [5, 0, -10], sq).nx, 0.5));
check("gazeOf left of centre is negative nx", near(gazeOf([0, 0, 0], 0, 0, [-5, 0, -10], sq).nx, -0.5));
check("gazeOf above is positive ny", gazeOf([0, 0, 0], 0, 0, [0, 5, -10], sq).ny > 0);
check("gazeOf behind is not ahead", !gazeOf([0, 0, 0], 0, 0, [0, 0, 10], sq).ahead);
check("gazeOf follows yaw: turned left 90 degrees, -x is ahead", gazeOf([0, 0, 0], Math.PI / 2, 0, [-10, 0, 0], sq).ahead && near(gazeOf([0, 0, 0], Math.PI / 2, 0, [-10, 0, 0], sq).nx, 0));
check("gazeOf follows pitch: looking up, a point above is centred", near(gazeOf([0, 0, 0], 0, Math.PI / 4, [0, 10, -10], sq).ny, 0));
check("zoneOf stare / view / edge / out", [zoneOf({nx: 0.1, ny: 0, ahead: true}), zoneOf({nx: 0.45, ny: 0, ahead: true}), zoneOf({nx: -0.8, ny: 0.2, ahead: true}), zoneOf({nx: 1.4, ny: 0, ahead: true}), zoneOf({nx: 0, ny: 0, ahead: false})].join() === "stare,view,edge,out,out");
check("zoneOf above and below the screen is out", zoneOf({nx: 0, ny: 1.2, ahead: true}) === ZONE.out);

/* ---------- placement round trip: a point put at the peek band reads as the edge zone, 40 to 50 degrees off centre ---------- */
for (const nx of [PEEK_NX[0], (PEEK_NX[0] + PEEK_NX[1]) / 2, PEEK_NX[1], -PEEK_NX[0], -PEEK_NX[1]]) {
  const [x, z] = spotAlong([3, 4], bearingOf(0.7, nx, wide.tanH), 10), g = gazeOf([3, 1.6, 4], 0.7, 0, [x, 1.6, z], wide);
  const degrees = Math.abs(Math.atan(nx * wide.tanH)) * 180 / Math.PI;
  check(`peek nx ${nx.toFixed(2)} reads back as ${nx.toFixed(2)} in the edge zone (${degrees.toFixed(0)} degrees off centre)`, near(g.nx, nx) && zoneOf(g) === ZONE.edge && degrees > 35 && degrees < 55);
}
check("spotAlong yaw 0 goes toward -z", (([x, z]) => near(x, 0) && near(z, -10))(spotAlong([0, 0], 0, 10)));
check("spotAlong right of a view toward -z is +x", (([x, z]) => near(x, 10) && near(z, 0))(spotAlong([0, 0], -Math.PI / 2, 10)));

/* ---------- ramp and spacing ---------- */
check("stageOf needs both time and sightings", stageOf(0, 0) === 0 && stageOf(120, 1) === 0 && stageOf(120, 5) === 1 && stageOf(30, 20) === 0 && stageOf(900, 20) === 3);
check("stages only rise with time and sightings", (() => { let s = 0; for (let t = 0; t < 1200; t += 10) { const n = stageOf(t, Math.floor(t / 40)); if (n < s) return false; s = n; } return s === 3; })());
check("scareBlock: early, ok, gap, repeat, busy, crowded", [
  scareBlock(newPacing(0), 5, "faceless", 0, 0), scareBlock(newPacing(0), 50, "faceless", 0, 0), scareBlock({...newPacing(0), last: 20}, 50, "faceless", 0, 0),
  scareBlock({...newPacing(0), kinds: {faceless: 10}}, 60, "faceless", 0, 0), scareBlock(newPacing(0), 90, "grin", 1, 0),
  scareBlock({...newPacing(0), recent: [100, 110, 120, 130, 140, 150]}, 200, "grin", 0, 3),
].join() === "early,,gap,repeat,busy,crowded");
check("a long simulation never breaks the spacing", (() => { // a director asking every 4 s for 3 hours: scares keep at least the stage's gap, and never more than WINDOW_MAX in WINDOW seconds
  let st = newPacing(0), last = -Infinity, ok = true; const times = [];
  for (let now = 0; now < 3 * 3600; now += 4) {
    const stage = stageOf(now, Math.floor(now / 30)), kind = ["faceless", "grin", "hound"][Math.floor(now / 4) % 3];
    if (scareBlock(st, now, kind, 0, stage)) continue;
    if (now - last < MIN_GAP[stage]) ok = false;
    st = noteScare(st, now, kind); last = now; times.push(now);
  }
  return ok && times.length > 10 && times.every(t => times.filter(u => u <= t && t - u < WINDOW).length <= WINDOW_MAX);
})());
check("one live creature at a time early, two late", MAX_LIVE[0] === 1 && MAX_LIVE[3] === 2);
check("no attack early, late, soon after another", !attackAllowed(2, 20, 1000, -Infinity) && !attackAllowed(3, 5, 1000, -Infinity) && attackAllowed(3, 14, 1000, -Infinity) && !attackAllowed(3, 14, 1000, 900));
check("gapFor scales with the stage and the pace", near(gapFor(0, 1, 0), 40) && near(gapFor(3, 2, 1), 36));
check("ratchet closes in each time, to the least", ratchet(undefined, [10, 34]) === 34 && near(ratchet(34, [10, 34]), 27.2) && ratchet(11, [10, 34]) === 10);
check("ratchet reaches its least after a few sightings", (() => { let d; for (let i = 0; i < 10; i++) d = ratchet(d, [10, 34]); return d === 10; })());
check("compassHeadings: the headings 40 to 115 degrees off the view", compassHeadings(0, [40, 115]).map(h => Math.round(h * 180 / Math.PI)).join() === "90,270" && compassHeadings(Math.PI / 4, [40, 115]).map(h => Math.round(h * 180 / Math.PI)).join() === "0,90");
check("pickWeighted", pickWeighted({a: 1, b: 3}, 0.1) === "a" && pickWeighted({a: 1, b: 3}, 0.9) === "b" && pickWeighted({a: 0, b: 3}, 0) === "b");
check("stage table is increasing", STAGES.every((s, i) => i === 0 || (s.seconds > STAGES[i - 1].seconds && s.sightings > STAGES[i - 1].sightings)));

/* ---------- the tables agree with the creatures ---------- */
for (const [short, rule] of Object.entries(RULES)) {
  const def = KINDS[KIND[short]];
  check(`${short}: a creature kind with a note and a matching height`, !!def && def.note.length > 20 && Math.abs(def.size[1] - rule.h) < 0.35, def ? `size ${def.size}` : "missing");
}
check("every level names known creatures", Object.values(LEVELS).every(l => Object.keys(l.kinds).every(k => RULES[k])));
check("an unknown level throws", (() => { try { new Spooks({}, "attic"); return false; } catch (e) { return /unknown level/.test(e.message); } })());

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
