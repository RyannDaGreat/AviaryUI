// The Plague Clinic: its shop kind, its prices, and the research quest line (samples handed to the doctor). No browser.
// Usage: node apps/voxel/tests/plague_clinic.mjs   (exit code 1 when a check fails)
import {KIND} from "../src/game/shops/kinds.js";
import {offersOfKind} from "../src/game/shops/offers.js";
import {valueOf} from "../src/game/shops/value.js";
import {kindsFor} from "../src/game/shops/placement.js";
import {allows} from "../src/game/universe/profiles.js";
import {SAMPLE_KINDS, sampleKey} from "../src/game/plague/gear.js";
import {handIn, researchLine, clinicUse, NEED, SERUMS, KIND_COINS} from "../src/game/plague/clinic.js";
import {plagueUse} from "../src/game/plague/infection.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

const clinic = KIND.clinic;
check("the clinic is a shop kind of towns, home world only", clinic && clinic.tier === 2 && allows("home", "shop:clinic") && !allows("moon", "shop:clinic"));
const offers = offersOfKind(clinic);
check("it sells the cure and the four hazmat pieces", ["antidote", "hazmat_mask", "hazmat_suit", "hazmat_legs", "hazmat_boots"].every(k => offers.sells.some(o => o.get[0] === k)));
check("it buys every sample, each with a price", SAMPLE_KINDS.every(k => offers.buys.some(o => o.give[0] === sampleKey(k)) && valueOf(sampleKey(k)) > 0));
let towns = 0, withClinic = 0;
for (let i = 0; i < 400; i++) { towns++; if (kindsFor(2, Math.random).some(k => k.key === "clinic")) withClinic++; }
check("a town has a clinic often enough to find, not always", withClinic / towns > 0.3 && withClinic / towns < 0.95, `${withClinic} of ${towns} towns`);
check("a city has one", kindsFor(4, Math.random).some(k => k.key === "clinic"));

/* ---------- the research rules ---------- */
check("a sample counts for its kind", handIn(new Map(), "runner").next.get("runner") === 1);
check("the second sample finishes a kind, a third is refused and kept", handIn(new Map([["runner", NEED - 1]]), "runner").kindDone && !handIn(new Map([["runner", NEED]]), "runner").taken);
const nearlyDone = new Map(SAMPLE_KINDS.map(k => [k, NEED])).set("brute", NEED - 1);
check("the last sample of the last kind finishes the research", handIn(nearlyDone, "brute").allDone && !handIn(new Map(), "brute").allDone);
check("the doctor's line counts the kinds done and what is left", /1 of 6 kinds done/.test(researchLine(new Map([["zombie", NEED]]), k => k)) && /runner 2/.test(researchLine(new Map([["zombie", NEED]]), k => k)));

/* ---------- the doctor, through the real hook ---------- */
function ward() {
  let progress = new Map();
  const log = {said: [], drops: [], used: 0};
  const mobs = {hooks: {say: t => log.said.push(t), drop: (k, n) => log.drops.push([k, n]), consumeHeld: () => { log.used++; }, research: {get: () => progress, set: p => { progress = p; }}}};
  return {mobs, log, get progress() { return progress; }};
}
{
  const w = ward(), doctor = {shop: "clinic", body: {x: 0, y: 0, z: 0}}, other = {shop: "bakery", body: {x: 0, y: 0, z: 0}};
  check("a sample handed to the doctor is taken and counted", plagueUse(w.mobs, doctor, "sample_zombie") && w.log.used === 1 && w.progress.get("zombie") === 1);
  check("another gnome does not want it", !plagueUse(w.mobs, other, "sample_zombie") && w.log.used === 1);
  check("something that is not a sample is not taken", !clinicUse(w.mobs, doctor, "stick") && !clinicUse(w.mobs, doctor, "sample_unicorn"));
  plagueUse(w.mobs, doctor, "sample_zombie");
  check("a finished kind pays coins", w.log.drops.some(([k, n]) => k === "gnome_coin" && n === KIND_COINS));
  const before = w.log.used;
  check("a sample of a finished kind is refused and kept", plagueUse(w.mobs, doctor, "sample_zombie") && w.log.used === before);
  for (const k of SAMPLE_KINDS.filter(k => k !== "zombie")) for (let i = 0; i < NEED; i++) plagueUse(w.mobs, doctor, sampleKey(k));
  check("six kinds done: the doctor gives the serums and the research starts again", w.log.drops.some(([k, n]) => k === "plague_serum" && n === SERUMS) && w.progress.size === 0, w.log.said.at(-1));
}

console.log(failed ? `${failed} failed` : "plague clinic: ok");
process.exit(failed ? 1 : 0);
