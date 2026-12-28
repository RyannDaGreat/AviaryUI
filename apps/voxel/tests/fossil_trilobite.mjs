// Checks of the Giant Trilobite (bestiary/underground/trilobite.js), the Fossil Gallery's own monster:
//  - the kind is registered, hostile, with drops and sounds that exist, and is a spawn of the Fossil Gallery;
//  - the share of a blow it takes in each state (curled little, dizzy double);
//  - in the contact arena: a trilobite that sees a standing player curls (tell), rolls into them (one hit, tagged), then lies dizzy, then crawls again;
//    one that is out of sight only crawls.
// Run: node tests/fossil_trilobite.mjs     Exit code 1 when a check fails.
import {KINDS} from "../src/game/mobs.js";
import {ITEM} from "../src/game/items.js";
import {SFX, loadSfxLibrary} from "../src/game/audio.js";
import {FOSSIL_GALLERY} from "../src/game/deep/biomes/nooks.js";
import {TRILO, blowShare} from "../src/game/bestiary/underground/trilobite.js";
import {scenario} from "./fixtures/contact_arena.mjs";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const kind = KINDS.giant_trilobite;
check("registered, hostile, a name and a note", kind?.name === "Giant Trilobite" && kind.hostile && kind.note);
check("every drop is an item that exists", kind.drops.every(([key]) => ITEM[key] !== undefined), kind.drops.map(d => d[0]).filter(key => ITEM[key] === undefined).join());
await loadSfxLibrary();
const SOUNDS = [...Object.values(kind.snd), "ug_trilo_curl", "ug_trilo_roll", "foe_lunge"];
check("every sound it uses exists in the sound table", SOUNDS.every(s => SFX[s]), SOUNDS.filter(s => !SFX[s]).join());
check("the Fossil Gallery spawns it", FOSSIL_GALLERY.spawns.some(([k]) => k === "giant_trilobite"));
check("blow share: curled takes little, dizzy takes double, crawling takes all", blowShare("tell") === TRILO.curled && blowShare("roll") === TRILO.curled && blowShare("dizzy") === TRILO.soft && blowShare("walk") === 1 && TRILO.curled < 1 && TRILO.soft > 1);

const states = [], run = scenario("giant_trilobite", {seconds: 9, from: () => [0, -TRILO.sight + 3], onStep: (t, foes) => { const s = foes[0].state; if (states[states.length - 1] !== s) states.push(s); }});
const hits = run.hits.filter(h => h.tag === "giant_trilobite");
check("it curls, rolls and lies dizzy, in that order", ["tell", "roll", "dizzy"].every((s, i) => states.indexOf(s) >= 0 && (i === 0 || states.indexOf(s) > states.indexOf(["tell", "roll", "dizzy"][i - 1]))), states.join(">"));
check("the roll hits a player who stands still, once per roll", hits.length >= 1 && hits.length <= states.filter(s => s === "roll").length, `${hits.length} hits, states ${states.join(">")}`);
check("after the dizzy spell it crawls again", states.indexOf("dizzy") >= 0 && states.slice(states.indexOf("dizzy") + 1).some(s => s === "calm" || s === "walk" || s === "idle"), states.join(">"));
const far = [], idle = scenario("giant_trilobite", {seconds: 5, from: () => [0, -TRILO.sight - 8], onStep: (t, foes) => { const s = foes[0].state; if (far[far.length - 1] !== s) far.push(s); }});
check("out of sight it only crawls", !far.includes("tell") && !far.includes("roll") && idle.hits.length === 0, far.join(">"));

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all trilobite checks passed");
