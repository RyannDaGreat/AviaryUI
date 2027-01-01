// A pack that lies on the ground in an emergent day is drawn even when the clock's pack plan (packDay) has gone null since the day began
// (browser run 2026-12-30: "avatars has stopped: Cannot read properties of null (reading 'kind')" at noon of the third day, in showPacks). Run: node tests/frontier_showpacks.mjs
import {makeHeadTown} from "../src/game/frontier/match/headtown.js";
import {runDays} from "../src/game/frontier/match/embody.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? " (" + detail + ")" : ""}`); if (!ok) failed++; };

const SIM = "v8", TOWN = 4, DAYS = 1;
globalThis.__frontierDayRule = "clock"; // the pack plan belongs to the clock rule (the body rule carries food by need, not a clock-planned midday pack)
const head = makeHeadTown({simId: SIM, townId: TOWN, work: true, doorsOpen: true}), {av} = head;
av.emergent.enable(true, "all");
const drawn = [];
const realActs = av.acts, stubActs = Object.assign(Object.create(realActs), {lightAt: () => 15, meals: {packs: {draw: (id, pack) => drawn.push([id, pack.kind])}}}); // only showPacks sees the stub
let found = null, threw = null;
runDays(head, DAYS, {onTick: h => {
  if (found) return;
  for (const e of h.av.entries.values()) {
    const lie = h.av.emergent.packOnGround(e);
    if (!lie) continue;
    found = e.person.name;
    const [x, z] = lie.slot.pack;
    const body = h.av.g.player.body, was = {x: body.x, z: body.z};
    body.x = x; body.z = z; // the player stands by the pack (put back below)
    h.av.packDay = () => null; // the sim day turned: the clock's pack plan has no dish any more
    h.av.acts = stubActs;
    try { h.av.showPacks(0.5); } catch (error) { threw = error; } finally { h.av.acts = realActs; Object.assign(body, was); }
    return;
  }
}});
check("an emergent day of a packer has its pack on the ground at some time", !!found);
check("showPacks draws the day's own pack when packDay has gone null (no throw)", found && threw === null && drawn.length >= 1, threw ? String(threw) : `${drawn.length} drawn`);
// The light rule (the default): the day plans no pack (emergent.js begin: pk null), so the clock's pack plan must not draw one either: showPacks used to read pkOf(e) = null for a pack the clock said lies on the ground
// (browser run, `__frontierEmergent = "all"`: "Cannot read properties of null (reading 'kind')" after about ten game minutes).
globalThis.__frontierDayRule = "light";
const bodyHead = makeHeadTown({simId: SIM, townId: TOWN, work: true, doorsOpen: true});
bodyHead.av.emergent.enable(true, "all");
const SAMPLE_EVERY = 100, bodyDrawn = [];
let tick = 0, covered = 0, threw2 = null, lies = 0;
const bodyActs = Object.assign(Object.create(bodyHead.av.acts), {lightAt: () => 15, meals: {packs: {draw: (id, pack) => bodyDrawn.push([id, pack.kind])}}});
runDays(bodyHead, DAYS, {onTick: h => {
  if (++tick % SAMPLE_EVERY) return;
  const body = h.av.g.player.body, was = {x: body.x, z: body.z}, realMeals = h.av.acts;
  for (const e of h.av.entries.values()) {
    if (!h.av.emergent.covers(e)) continue;
    covered++;
    if (h.av.packOnGround(e, h.rt.timeOfDay())) lies++;
  }
  h.av.acts = bodyActs; // the player stands among the people: showPacks must draw only what exists
  for (const e of h.av.entries.values()) if (e.mob) { body.x = e.mob.body.x; body.z = e.mob.body.z; try { h.av.showPacks(h.rt.timeOfDay()); } catch (error) { threw2 = error; } }
  h.av.acts = realMeals; Object.assign(body, was);
}});
check("body rule: covered people sampled", covered > 0, `${covered} samples`);
check("body rule: the clock's pack plan puts no pack on the ground for a body-rule day", lies === 0, `${lies} lies`);
check("body rule: showPacks does not throw", threw2 === null, threw2 ? String(threw2) : `${bodyDrawn.length} drawn`);
if (failed) { console.log(failed + " showpacks checks failed"); process.exit(1); }
console.log("all showpacks checks pass");
