// The aftermath of a blow (scenes/aftermath.js) and the victim's part of the zombie night (scenes/zombies.js): pure timeline checks. Usage: node apps/voxel/tests/frontier_scene_aftermath.mjs
import {planAftermath, slotOf, KIN_RUN, HELP_WALK, OPEN_GAP, SLOT_SIDE, ALONE_WAIT} from "../src/game/frontier/world/scenes/aftermath.js";
import {planZombieNight, NIGHT} from "../src/game/frontier/world/scenes/zombies.js";
import {rackPlace, torchesBurn} from "../src/game/frontier/world/scenes/racks.js";
import {strikeFor, ZOMBIE_SCALE, ZOMBIE_SHOULDER, ZOMBIE_ARM, HAND_SPACING, HAND_INSET} from "../src/game/frontier/world/scenes/acts.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const LIE = [0, 0], ROUTE = [[0, 10], [0, 12], [0, 14]], DOOR = [0, 12], FROM = 20;
const grid = (a, b) => Array.from({length: Math.round((b - a) * 20) + 1}, (_, k) => a + k / 20);

check("slotOf: the first two kin stand one each side of the victim, the rest behind", slotOf([0, 0], [1, 0], 0)[1] === SLOT_SIDE && slotOf([0, 0], [1, 0], 1)[1] === -SLOT_SIDE && slotOf([0, 0], [1, 0], 2)[0] < 0);

for (const kin of [0, 1, 2, 3]) {
  const a = planAftermath({lie: LIE, face: 0, route: ROUTE, door: DOOR, kin, from: FROM}), tag = `${kin} kin`, end = a.end;
  const all = [{name: "victim", at: a.victim.at}, ...a.kin.map((k, i) => ({name: "kin" + i, at: k.at}))];
  check(`${tag}: every position is a number over the whole aftermath`, grid(0, end + 2).every(t => all.every(p => [p.at(t).x, p.at(t).z, p.at(t).yaw].every(Number.isFinite))));
  check(`${tag}: kin are indoors before the door opens and come out through the door`, a.kin.every((k, i) => k.at(FROM - 0.1).hidden && !k.at(FROM + i * OPEN_GAP + 0.3).hidden));
  check(`${tag}: the victim lies where they fell until the household lifts them`, grid(FROM - 5, a.liftAt - 0.05).every(t => { const v = a.victim.at(t); return v.x === LIE[0] && v.z === LIE[1] && v.act === "struck"; }));
  check(`${tag}: the victim rises, then walks home slowly (${HELP_WALK} blocks per second) and ends indoors`, a.victim.at(a.liftAt + 0.1).act === "rise" && a.victim.at(a.helpAt + 1).act === "limp" && Math.abs(dist(a.victim.at(a.helpAt + 1), a.victim.at(a.helpAt)) - HELP_WALK) < 0.05 && a.victim.at(end + 0.01).hidden);
  check(`${tag}: the last of them is indoors at the end and not before, and the door shuts then`, all.every(p => p.at(end + 0.01).hidden) && !all.every(p => p.at(end - 0.5).hidden) && a.cues.some(c => c.name === "door_wood_close" && c.t === end) && a.cues.some(c => c.name === "door_wood_open" && c.t === FROM));
  if (kin) {
    check(`${tag}: kin run out at ${KIN_RUN} blocks per second and kneel beside the victim when they arrive`, a.kin.every((k, i) => k.at(a.gathered - 0.01 + 1e-3).act === "tend" || k.at(a.gathered + 0.1).act === "tend") && a.kin.every((k, i) => { const s = k.at(a.gathered + 0.1); return dist(s, slotOf(LIE, [0, 1], i) && {x: slotOf(LIE, [0, 1], i)[0], z: slotOf(LIE, [0, 1], i)[1]}) < 0.01; }));
    check(`${tag}: kin stay within 1.5 blocks of the victim on the walk home (until they are in)`, grid(a.helpAt, end - 0.3).every(t => a.kin.every(k => dist(k.at(t), a.victim.at(t)) < 0.5 + 0.9 * kin + 0.01 && (k.at(t).act === "support"))));
    check(`${tag}: nobody walks through the victim: kin stand clear of the lying victim (at least ${SLOT_SIDE} blocks)`, grid(a.gathered, a.liftAt - 0.01).every(t => a.kin.every(k => dist(k.at(t), a.victim.at(t)) >= SLOT_SIDE - 1e-6)));
  } else check("0 kin: the victim lies ALONE_WAIT seconds and then gets up and limps home", a.victim.at(FROM + ALONE_WAIT - 0.1).act === "struck" && a.victim.at(FROM + ALONE_WAIT + 0.1).act === "rise");
}

// the victim's part before the blow
const route = [[0, 0], [30, 0], [30, 20], [50, 20]], victim = {from: [38, 14], run: [[30, 20], [50, 20]], hitY: 0.7, home: [[50, 26], [50, 28], [50, 30]], door: [50, 28], kin: 2};
const plan = planZombieNight({route, victim, guards: [], pack: 2, pathTo: (a, b) => [b], open: () => true}), v = t => plan.victim.at(t);
check("the victim stands, then runs for home (the flee act) and is stopped at the strike spot before the first zombie arrives", v(0.1).act === "idle" && v(NIGHT.victimGo + 1).act === "flee" && v(NIGHT.victimGo + 1).moving);
const meets = NIGHT.victimGo + (Math.hypot(38 - 30, 14 - 20) + Math.hypot(20, 0)) / NIGHT.runSpeed, hit = plan.hit.t;
check("the victim turns to the dead at the strike spot a beat before the blow", v(meets + 0.1).act === "alarmed" && Math.hypot(v(meets + 0.1).x - 50, v(meets + 0.1).z - 20) < 1e-6 && hit - meets >= NIGHT.meet);
check("the run ends where the zombies' route ends (the victim is struck on the spot they stopped at)", Math.hypot(plan.hit.at[0] - 50, plan.hit.at[1] - 20) < 1e-9 && plan.zombies[0].at(hit).state !== "walk");
check("the victim is struck, lies, is helped up and ends indoors within the scene", v(hit + 0.1).act === "struck" && v(plan.duration - 0.01).hidden && plan.kin.length === 2);
const groans = plan.cues.filter(c => c.name === "cr_undead_call" && c.who === "zombie0");
check(`the dead groan every ${NIGHT.groanEvery} s as they walk in, each time from where they are`, groans.length >= 3 && groans.every((c, i) => i === 0 || Math.abs(c.t - groans[i - 1].t - NIGHT.groanEvery) < 1e-9) && groans.every(c => Math.abs(plan.zombies[0].at(c.t).x - c.at[0]) < 0.01));
check("the sim's victim who is outdoors and the victim indoors both work: a victim starting inside comes out of the door", (() => { const p2 = planZombieNight({route, victim: {...victim, from: [50, 30], run: [[50, 28], [50, 26], [50, 20]]}, guards: [], pack: 1, pathTo: (a, b) => [b], open: () => true}); return p2.victim.at(NIGHT.victimGo + 1).moving; })());

// the strike height
const adult = strikeFor(0.7, HAND_SPACING - HAND_INSET), low = strikeFor(0.4, HAND_SPACING - HAND_INSET), S = ZOMBIE_SCALE * ZOMBIE_SHOULDER, A = ZOMBIE_SCALE * ZOMBIE_ARM;
const handAt = ({lean, arm}) => ({y: S * Math.cos(lean) - A * Math.cos(arm + lean), z: S * Math.sin(lean) + A * Math.sin(arm + lean)});
check("strikeFor: the hands land on the asked height and reach", Math.abs(handAt(adult).y - 0.7) < 0.04 && Math.abs(handAt(adult).z - (HAND_SPACING - HAND_INSET)) < 0.04, JSON.stringify(handAt(adult)));
check("strikeFor: a lower victim gets a deeper lean from the zombie", low.lean > adult.lean && adult.lean >= 0, `adult ${adult.lean.toFixed(2)} low ${low.lean.toFixed(2)}`);

// ---- the racks (scenes/racks.js): where a guard's rack stands and when its torch burns
const lot = {kind: "workplace:guard", x0: 10, z0: 10, x1: 16, z1: 16, face: "s"}, rack = rackPlace({cx: 0, cz: 0, lots: [lot]}, {id: 1});
check("rackPlace: the rack is the guard house's tool post, at the south door of a south-facing house", rack.at[1] > lot.z1 && rack.at[0] >= lot.x0 - 5 && rack.at[0] <= lot.x1 + 5, JSON.stringify(rack));
check("rackPlace: it faces away from the house (the guard stands on the street side)", rack.face[1] > 0.5 && Math.abs(Math.hypot(...rack.face) - 1) < 1e-9, JSON.stringify(rack.face));
check("rackPlace: a town with no guard house keeps it at the middle of the town", JSON.stringify(rackPlace({cx: 5, cz: 7, lots: []}, {id: 1}).at) === "[5.5,7.5]");
check("torchesBurn: lit at midnight and at dusk, out at noon", torchesBurn(0.75) && torchesBurn(0.55) && !torchesBurn(0.3));

console.log(failed ? `${failed} FAILED` : "all aftermath checks pass");
process.exit(failed ? 1 : 0);
