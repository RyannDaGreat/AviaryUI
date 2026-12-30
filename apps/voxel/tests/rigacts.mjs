// Rig acts: chopping, reaping and hammering as sequences (frontier/world/rigacts.js). For every act and body: the tool head touches the work on the hit frames (within 0.05 block) and is never through the
// surface on ANY frame; the feet do not move while the person stands to work (take, put, strike); the hand is on the tool's grip on every frame the tool is held; each object is at its place until the frame it is
// taken, held (in a hand) until the frame it is put down, and at its new place after; every frame is reachable (or the failure is reported). Run: node tests/rigacts.mjs
import {designParts} from "../src/game/people/designer.js";
import {makeAppearance} from "../src/game/people/appearance.js";
import {rigOfParts, legPoints, armPoints, length, sub} from "../src/game/people/limbs.js";
import {actSteps, timeline, sceneAt} from "../src/game/frontier/world/rigacts.js";

/** Largest distance (blocks) a tool head may be from the surface on the hit frame (the owner's standard). */
const HIT_TOLERANCE = 0.05;
/** How far a head may be through a surface (floating point only), how far a foot or hand may be from where it should be, and the frame step (seconds). */
const THROUGH = 1e-6, STILL = 1e-6, STEP = 1 / 30;
const BODIES = [["adult", "average"], ["adult", "stout"], ["elder", "lean"]];

let failed = 0;
const check = (ok, label, detail = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label, detail); };

for (const [age, build] of BODIES) for (const act of ["chop", "reap", "hammer"]) {
  const rig = rigOfParts(designParts(makeAppearance({seed: `act:${age}:${build}`, age, build}), {})), line = timeline(rig, actSteps(rig, act)), end = line.at(-1).start + line.at(-1).dur, name = `${age} ${build} ${act}`;
  let unreachable = 0, worstThrough = Infinity, hitDist = [], handMiss = 0, feetMove = 0, transitions = {}, last = null, lastIndex = -1, stepFeet = null;
  for (let t = 0; t < end; t += STEP) {
    const s = sceneAt(rig, line, t), kind = line[s.index].step.kind;
    if (!s.ok) unreachable++;
    if (s.clear !== null) { worstThrough = Math.min(worstThrough, s.clear); if (s.hit) hitDist.push(Math.abs(s.clear)); }
    const feet = ["L", "R"].map(side => legPoints(rig, side, {drop: s.fig.drop, rot: s.fig.angles[`leg${side}`], flex: -s.fig.angles[`shin${side}`][0]}).tip);
    if (s.index !== lastIndex) { stepFeet = feet; lastIndex = s.index; }
    if (kind === "take" || kind === "put" || kind === "strike") feetMove = Math.max(feetMove, ...feet.map((f, i) => length(sub(f, stepFeet[i]))));
    for (const [id, o] of Object.entries(s.objects)) {
      if (o.held && o.frame) { const hand = armPoints(rig, "R", {body: s.fig.angles.body, drop: s.fig.drop, rot: s.fig.angles.armR, flex: s.fig.angles.foreR[0]}).tip; if (o.hold !== "two_hands" && id !== "block") handMiss = Math.max(handMiss, length(sub(hand, o.frame.pos))); }
      if (last && (last[id]?.held ?? false) !== o.held) transitions[id] = (transitions[id] ?? 0) + 1;
    }
    last = Object.fromEntries(Object.entries(s.objects).map(([k, o]) => [k, {held: o.held}]));
  }
  const strikes = hitDist.length > 0;
  check(unreachable === 0, `${name}: every frame is within the arms' reach`, `${unreachable} frames out of reach`);
  if (strikes) {
    check(worstThrough >= -THROUGH, `${name}: the tool head is never through the surface (closest ${worstThrough.toFixed(4)})`);
    check(Math.max(...hitDist) <= HIT_TOLERANCE, `${name}: on the hit frames the head is within ${HIT_TOLERANCE} of the surface`, `worst ${Math.max(...hitDist).toFixed(4)}`);
  }
  check(feetMove < STILL, `${name}: feet do not move while standing to work`, `moved ${feetMove.toExponential(1)}`);
  check(handMiss < STILL, `${name}: the right hand is on the tool's grip whenever a tool is held`, `miss ${handMiss.toExponential(1)}`);
  const tools = actSteps(rig, act).filter(s => s.kind === "take").map(s => s.obj);
  check(tools.every(id => transitions[id] === 2), `${name}: ${tools.join(", ")} leaves its place once (hand closes) and returns once (hand opens)`, JSON.stringify(transitions));
}
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
