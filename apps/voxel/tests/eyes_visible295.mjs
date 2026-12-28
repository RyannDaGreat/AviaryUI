// Eyes show: an eye box that lies entirely inside its head box is merged into the head and never seen (the wolf had no eyes, owner playtest msg 267). For every bestiary kind
// the check measures each box eye against its host box (the model before `bake`). The kinds in KNOWN_HIDDEN are other animals with the same defect, listed so the next
// agent fixes them (each needs a look at the face, not only a number); a kind not listed must show its eyes.
// Run: node apps/voxel/tests/eyes_visible295.mjs   (exit code 1 on failure)
import assert from "node:assert/strict";
import {BESTIARY} from "../src/game/bestiary/index.js";

/** Kinds whose eyes are still inside the head (not fixed by creatures295): the owner named only the wolf. */
const KNOWN_HIDDEN = new Set(["elephant", "dune_worm", "fire_minnow", "orebeetle", "ledge_goat", "ember_elk", "column_adder"]);
const EPS = 1e-6;

/**
 * Pure function. How far each face of a box eye stands out of its host box: [x, y, z] of (distance of the far side of the eye from the host's middle) minus (the host's half size).
 * Any positive value means the eye shows on that side.
 * @param {object} eye - part {pivot, offset, size} @param {object} host - part {offset, size}
 * @returns {number[]}
 * @example outsideBy({pivot: [0.1, 0, -0.15], offset: [0, 0, 0], size: [0.04, 0.04, 0.04]}, {offset: [0, 0, 0], size: [0.3, 0.3, 0.3]})[2].toFixed(3) // "0.020" (half the depth stands out of the face)
 * @example outsideBy({pivot: [0.1, 0, -0.1], offset: [0, 0, 0], size: [0.04, 0.04, 0.04]}, {offset: [0, 0, 0], size: [0.3, 0.3, 0.3]}).every(v => v < 0) // true (all inside: not seen)
 */
const outsideBy = (eye, host) => [0, 1, 2].map(k => Math.abs(eye.pivot[k] + eye.offset[k] - host.offset[k]) + eye.size[k] / 2 - host.size[k] / 2);

const hidden = [];
for (const [kind, entry] of Object.entries(BESTIARY)) {
  const parts = entry.raw(entry.variant?.() ?? {}), by = Object.fromEntries(parts.map(p => [p.name, p]));
  for (const p of parts) if (/^eye[LR]$/.test(p.name) && !p.decal && by[p.parent] && !outsideBy(p, by[p.parent]).some(v => v > EPS)) hidden.push(kind);
}
const bad = [...new Set(hidden)].filter(k => !KNOWN_HIDDEN.has(k));
assert.deepEqual(bad, [], `eyes inside the head (not seen): ${bad}`);
for (const k of ["wolf", "fox", "boar"]) assert.ok(!hidden.includes(k), `${k} eyes show`);
console.log(`ok eyes show on every bestiary kind except the ${[...new Set(hidden)].length} listed in KNOWN_HIDDEN (${[...new Set(hidden)].join(", ")})`);
