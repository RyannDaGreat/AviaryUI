// Node checks (no browser) for game/shaders/lavaflow.js: the flow-map phases and offsets, the flow of each lava face, and the GLSL building without holes.
// Usage (from apps/voxel):  node tests/lavaflow.mjs
import {flowPhases, phaseOffset, liquidFlow, LAVA_FLOW_GLSL, LAVA_PERIOD, LAVA_CRAWL, LAVA_FALL_SPEED} from "../src/game/shaders/lavaflow.js";
import {CHUNK_FRAG} from "../src/game/shaders/chunk.js";
const near = (a, b, label) => { if (Math.abs(a - b) > 1e-9) throw new Error(`${label}: ${a} != ${b}`); console.log("ok", label, a); };
const vec = (a, b, label) => { near(a[0], b[0], label + " s"); near(a[1], b[1], label + " t"); };

// phases: copy B is half a period behind A, the blend hides each reset (the copy that resets has weight 0)
for (const t of [0, 0.3, 1.25, 2.5, 3.7, 4.99, 5, 12.34]) {
  const {a, b, blendB} = flowPhases(t);
  near((b - a + 1) % 1, 0.5, `half a period apart at ${t}`);
  if (a < 1e-9 || a > 1 - 1e-9) near(blendB, 1, `B only when A resets at ${t}`); // A resets: weight of A is 0, so B is 1
  if (b < 1e-9 || b > 1 - 1e-9) near(blendB, 0, `A only when B resets at ${t}`);
}
near(flowPhases(0).blendB, 1, "t 0"); near(flowPhases(1.25).blendB, 0.5, "t 1.25"); near(flowPhases(2.5).blendB, 0, "t 2.5");

// the shear of a flow that differs between two pixels is bounded: the two pixels' offsets never differ by more than one period of crawl
let worst = 0;
for (let t = 0; t < 600; t += 0.37) {
  const {a, b} = flowPhases(t);
  for (const phase of [a, b]) {
    const [s0] = phaseOffset([1, 0], phase), [s1] = phaseOffset([-1, 0], phase); // opposite flows, the worst case
    worst = Math.max(worst, Math.abs(s0 - s1));
  }
}
near(worst <= LAVA_CRAWL * LAVA_PERIOD + 1e-9 ? 1 : 0, 1, `shear bounded by one period of crawl (${worst.toFixed(3)} tile)`);
vec(phaseOffset([1, 0], 0), [LAVA_CRAWL * LAVA_PERIOD / 2, 0], "reset phase leads");
vec(phaseOffset([0, 1], 1), [0, -LAVA_CRAWL * LAVA_PERIOD / 2], "end phase trails");
vec(phaseOffset([1, 1], 0.5), [0, 0], "middle phase is at rest");

// faces: a top follows its flow, a side runs down at the fall speed (t is -y, so down is +t), a bottom rests
vec(liquidFlow(1, [0.5, -0.25]), [0.5, -0.25], "top");
vec(liquidFlow(0.8, [0.5, -0.25]), [0, LAVA_FALL_SPEED], "x side");
vec(liquidFlow(0.9, [0, 0]), [0, LAVA_FALL_SPEED], "z side");
vec(liquidFlow(0.5, [0.5, -0.25]), [0, 0], "bottom");

// the GLSL carries the same constants
for (const word of [`LAVA_PERIOD = ${LAVA_PERIOD.toFixed(1)}`, `LAVA_CRAWL_SPEED = ${LAVA_CRAWL.toFixed(2)}`, `LAVA_FALL_SPEED = ${LAVA_FALL_SPEED.toFixed(1)}`]) if (!LAVA_FLOW_GLSL.includes(word)) throw new Error("glsl missing " + word);
if (!CHUNK_FRAG.includes("lavaPhaseOffset") || CHUNK_FRAG.includes("${")) throw new Error("chunk fragment shader does not splice the lava flow");
console.log("lavaflow: all ok");
