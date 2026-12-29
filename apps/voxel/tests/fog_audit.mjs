// Fog audit: every material of the game that draws something in the world takes the world's fog (shaders/fog.js), or has a written reason not to.
// A static scan of src/ (no browser): it lists
//   - every `new THREE.ShaderMaterial(` / `RawShaderMaterial(` in a file that neither applies the fog (applyFog, fogAmount, withSceneFog) nor is listed below,
//   - every `fog: false` that is not listed below,
//   - every `onBeforeCompile =` in a file that does not call bindFog (its material would get no fog uniforms) and is not listed below.
// Built-in materials (MeshBasic, Lambert, Points, Sprite...) have fog on by default and take it from the shared chunks (installSceneFog).
// Run: node apps/voxel/tests/fog_audit.mjs     Exit code 1 when a material ignores fog without a reason.
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {wrapMain} from "../src/game/shaders/fog.js";

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/game");

/** Files whose ShaderMaterials draw no world surface, or fade by their own rule: file (relative to src/game) -> why. */
const SHADER_REASONS = {
  "shaders/shadow.js": "depth only: the sun's shadow map",
  "shaders/post.js": "full-screen passes over the finished frame",
  "warpnoise/index.js": "full-screen warp view over the finished frame",
  "clouds/probe.js": "reads cloud cover into a small target, draws nothing in the world",
  "clouds/layer.js": "the cloud layer is the sky's: it fades to the sky colour by its own distance rule (and is the source of the cloud white-out)",
  "clouds/volume.js": "the cloud volume is the sky's: it fades by its own distance rule",
  "weather/dome.js": "the sky dome (rainbow, lightning flash): part of the sky",
  "space/view.js": "the space view has no air to fog",
  "light/ribbons.js": "light beams: they fade by their own distance (uFadeLo/uFadeHi) so far beams stay visible",
  "weather/precip.js": "rain, sand and snow fill a box around the eye, nearer than any fog distance",
  "landmarks/weather.js": "rain of a landmark: a box around the eye, nearer than any fog distance",
  "effects/sprites.js": "particle sprites fade their alpha by the same fog distance (uFogNear, uFogFar)",
  "effects/fireflies.js": "fireflies fade their glow by the same fog distance (uFogNear, uFogFar)",
  "shaders/portal.js": "a window into another world: it shows that world's own picture",
  "lod/index.js": "far land: its shader (lod/shader.js) calls applyFog",
  "worlds/lowtide/surface.js": "the tide surface uses the chunk shader, which calls applyFog",
  "render.js": "the chunk shader (applyFog) and the sky",
  "shaders/mob.js": "creatures: the shader calls applyFog",
  "scope.js": "makes no material: `new THREE.ShaderMaterial(` appears only in a doc comment example",
};
/** Built-in materials with `fog: false`: file -> why. */
const FOG_FALSE_REASONS = {
  "light/labels.js": "text labels over the light beams: a label, like the HUD, stays readable",
  "occupations/tags.js": "name tags over gnomes: a label stays readable",
  "leisure/board.js": "a score board sprite: a label stays readable",
  "finds/mapitem.js": "the map held in the hand",
  "finds/skyships.js": "ships in the sky drawn at a squashed distance (squash()): their own distance is not the fog distance",
  "space/traffic.js": "ships mix to their own haze (hazeOf), above the ground fog",
  "space/view.js": "the space view has no air to fog",
  "space/combatview.js": "the space combat view has no air to fog",
  "sundries/runtime.js": "a light beam (additive glow)",
  "portalgun/shot.js": "a short-lived glowing shot",
  "pets/down.js": "the red cross plaque over a pet that lies hurt: a marker, like a name tag, stays readable",
  "testlab/juice.js": "the streaks of a light bridge or launch: additive glow like a light beam, short-lived",
};
/** Files with an `onBeforeCompile =` of their own that do not call bindFog. */
const COMPILE_REASONS = {
  "space/traffic.js": "fog: false; mixes its own haze",
};

/** Query. Every .js file under a folder, as paths relative to it. */
const sources = dir => fs.readdirSync(dir, {withFileTypes: true, recursive: true}).filter(e => e.isFile() && e.name.endsWith(".js")).map(e => path.relative(dir, path.join(e.parentPath, e.name)));

/** Pure function. The number of non-overlapping matches of a pattern in a text. @example count("a.a.a", /a/g) // 3 */
const count = (text, pattern) => (text.match(pattern) ?? []).length;

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const problems = [], stale = [];
const usedReasons = {shader: new Set(), fog: new Set(), compile: new Set()};
for (const file of sources(SRC)) {
  const text = fs.readFileSync(path.join(SRC, file), "utf8"), shaders = count(text, /new THREE\.(Raw)?ShaderMaterial\(/g);
  if (shaders && !/withSceneFog|applyFog|fogAmount/.test(text)) {
    if (SHADER_REASONS[file]) usedReasons.shader.add(file); else problems.push(`${file}: ${shaders} ShaderMaterial(s) ignore fog`);
  }
  if (shaders && SHADER_REASONS[file] && /withSceneFog/.test(text)) stale.push(`${file}: listed in SHADER_REASONS but uses withSceneFog`);
  if (/fog: false/.test(text)) { if (FOG_FALSE_REASONS[file]) usedReasons.fog.add(file); else problems.push(`${file}: a material has fog: false`); }
  if (/onBeforeCompile\s*=/.test(text) && !/bindFog/.test(text)) { if (COMPILE_REASONS[file]) usedReasons.compile.add(file); else problems.push(`${file}: onBeforeCompile without bindFog`); }
}
for (const [list, key] of [[SHADER_REASONS, "shader"], [FOG_FALSE_REASONS, "fog"], [COMPILE_REASONS, "compile"]]) {
  for (const file of Object.keys(list)) if (!usedReasons[key].has(file) && !(key === "shader" && /applyFog|fogAmount/.test(fs.readFileSync(path.join(SRC, file), "utf8")))) stale.push(`${file}: listed in the ${key} reasons but no longer needs it`);
}
for (const p of problems) console.log("  ", p);
check("every world material takes the fog or has a reason", problems.length === 0, `${problems.length} without`);
for (const s of stale) console.log("  ", s);
check("the reasons list has no stale entry", stale.length === 0, `${stale.length} stale`);

/* the shader patch keeps the shader's own text and closes main once */
{
  const patched = wrapMain("void main() { a(); }", "int h;", "b();");
  check("wrapMain puts the head first and the tail on its own line inside the last brace", patched === "int h;\nvoid main() { a(); \nb();}", JSON.stringify(patched));
}

console.log(failed ? `${failed} checks FAILED` : "all fog audit checks passed");
process.exit(failed ? 1 : 0);
