// Faces of box models (furniture) that another box covers are not drawn (shapes/mesh.js buriedFace, mesher.js MESH_OPTIONS.cullBuried). Checks: the pure rule, and on real meshes of stools, a crib, a bed, a table row
// that nothing is drawn that was not drawn before, every face that went had another face drawn back to back against it (so it was inside the furniture), and the triangles are fewer.
import {buriedFace} from "../src/game/shapes/mesh.js";
import {GROUND, set, meshOf, trisOf, samplesOf} from "./meshsamples.mjs";

let failed = 0;
const check = (name, ok, detail = "") => { if (!ok) { failed++; console.log("FAIL", name, detail); } else console.log("ok  ", name, detail); };

const stool = [[4, 0, 4, 6, 9, 6], [3, 9, 3, 13, 11, 13]];
check("a leg's top under the seat is buried", buriedFace(stool, 0, 1, true));
check("the seat's underside wider than the leg is not buried", !buriedFace(stool, 1, 1, false));
check("a leg's side is not buried", !buriedFace(stool, 0, 0, true));
check("two boxes of the same size touching bury both faces", buriedFace([[0, 0, 0, 8, 8, 8], [8, 0, 0, 16, 8, 8]], 0, 0, true) && buriedFace([[0, 0, 0, 8, 8, 8], [8, 0, 0, 16, 8, 8]], 1, 0, false));

/** Every sample that cullBuried removed has an opposite-facing sample at the same place in the uncut mesh; nothing new appears. */
function culled(name, place, fewer = true) {
  const off = samplesOf(meshOf(place, {cullBuried: false})), onMesh = meshOf(place, {cullBuried: true}), on = samplesOf(onMesh), offMesh = meshOf(place, {cullBuried: false});
  let added = 0, removed = 0, lonely = 0, changed = 0;
  // faces of one model that share a plane stand a hair apart (zfight/lift16.js): compare the face plane to a 16th
  const canon = (k, facing) => { const [flat, , pos] = k.split("|"), p = pos.split(",").map(Number); p[flat] = Math.round(p[flat] / 1000 * 16); return [flat, p.map((v, i) => (i === Number(flat) ? v : Math.round(v / 10))).join(","), facing].join("|"); };
  const offFaces = new Set([...off.keys()].map(k => canon(k, k.split("|")[3])));
  for (const [k, v] of on) { if (!off.has(k)) added++; else if (off.get(k) !== v) changed++; }
  for (const k of off.keys()) {
    if (on.has(k)) continue;
    removed++;
    if (!offFaces.has(canon(k, String(-Number(k.split("|")[3]))))) { lonely++; if (lonely < 4) console.log("alone", k); }
  }
  check(`${name}: nothing new or changed`, added === 0 && changed === 0, `added ${added}, changed ${changed}`);
  check(`${name}: every removed face was back to back with another`, lonely === 0, `${removed} samples removed, ${lonely} alone`);
  check(`${name}: ${fewer ? "fewer" : "not more"} triangles`, fewer ? trisOf(onMesh) < trisOf(offMesh) : trisOf(onMesh) <= trisOf(offMesh), `${trisOf(offMesh)} -> ${trisOf(onMesh)}`);
}
culled("stools", r => { for (let a = 0; a < 4; a++) set(r, 2 + a * 2, GROUND + 1, 4, "stool_oak"); });
culled("crib", r => set(r, 3, GROUND + 1, 3, "crib"));
culled("fireplace and table", r => { set(r, 3, GROUND + 1, 3, "fireplace"); set(r, 6, GROUND + 1, 3, "table_dining_oak"); set(r, 7, GROUND + 1, 3, "table_dining_oak"); });
culled("a row of crates and barrels", r => { for (let a = 0; a < 5; a++) { set(r, 2 + a, GROUND + 1, 5, a % 2 ? "crate" : "barrel"); set(r, 2 + a, GROUND + 2, 5, "crate"); } }, false);

if (failed) { console.log(failed, "checks failed"); process.exit(1); }
console.log("all box cull checks passed");
