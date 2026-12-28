// No sky under a roof: every Backrooms level row says hasSky false, so the cloud layer, the sun, the moon and the stars are not drawn there; the
// open Ages keep theirs. Also checks that the three places that decide the cloud argument of a frame read the flag.
// Run: node tests/backrooms_sky.mjs     Exit code 1 on any failure.
import {readFileSync} from "node:fs";
import {AGES} from "../src/game/ages/catalog.js";
import {LIMINAL_AGES} from "../src/game/liminal/catalog.js";
import {cloudsShown, bodiesShare} from "../src/game/ages/skyflags.js";

let failed = 0;
const check = (ok, what) => { console.log(ok ? "ok  " : "FAIL", what); if (!ok) failed++; };

const liminal = LIMINAL_AGES, open = AGES.filter(a => !a.liminal && a.look);
check(liminal.length >= 5, `${liminal.length} Backrooms Ages: ${liminal.map(a => a.id).join(", ")}`);
for (const a of liminal) {
  check(cloudsShown(a.look) === false, `${a.id}: no cloud layer`);
  check(bodiesShare(a.look) === 0, `${a.id}: no sun, moon or stars`);
}
for (const a of open) check(cloudsShown(a.look) && bodiesShare(a.look) === 1, `${a.id}: open sky unchanged`);

const read = p => readFileSync(new URL(`../src/game/${p}`, import.meta.url), "utf8");
check(read("game.js").includes("worldSky.clouds === false ? false : this.settings.clouds"), "game.js: the frame's cloud argument follows the Age's sky");
check(read("space/index.js").includes("age.clouds !== false"), "space/index.js: the space renderer's cloud argument follows the Age's sky");
check(read("ages/manager.js").includes("cloudsShown(look) ? undefined : false"), "ages/manager.js: skyArgs gives clouds false for a skyless Age");
check(read("render.js").includes("m.uBodies.value = s.bodies ?? 1"), "render.js: the sky shader's body switch is set from the sky state");
check(read("shaders/sky.js").includes("if (uBodies < 0.5) return col;"), "shaders/sky.js: sun and moon return the plain sky when bodies are off");

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
