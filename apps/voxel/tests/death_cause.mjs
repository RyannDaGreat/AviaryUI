// The death card names the cause: a fall, drowning and burning say so (a creature or projectile hit names itself, tests/radiation.mjs covers radiation).
// Run: node tests/death_cause.mjs     Exit code 1 on a failure.
import {Player} from "../src/game/player.js";
import {causeName} from "../src/game/mobs.js";

let failed = 0;
const eq = (a, b, label) => { if (a !== b) { failed++; console.log("FAIL", label, JSON.stringify(a), "!=", JSON.stringify(b)); } else console.log("ok  ", label); };

for (const [cause, text] of [["drown", "drowning"], ["fall", "a fall"], ["burn", "burning"]]) {
  const p = new Player(), events = [];
  p.mode = "survival"; p.health = 1;
  p.hurt(2, (type, data) => events.push([type, data]), cause);
  const death = events.find(([type]) => type === "die");
  eq(causeName(death?.[1]?.cause), text, `${cause}: the die event carries the cause and the card says "${text}"`);
}
eq(causeName(undefined), null, "no cause: the card says only that you died");
console.log(failed ? `${failed} failed` : "death cause: ok");
process.exit(failed ? 1 : 0);
