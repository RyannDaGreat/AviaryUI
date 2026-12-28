// Zone banner and chime rule (bestiary/announce.js, owner msgs 246 and 251): scripted paths through made-up zones, then straight walks, a border
// flicker and a wander inside a demo place on the real terrain generator. Prints the "before" count too (the old rule: every zone change rang).
// Usage: node apps/voxel/tests/announce.mjs   (exit code 1 when a check fails)
import {createTerrain} from "../src/game/terrain.js";
import {zoneAt} from "../src/game/bestiary/zones.js";
import {announceStep, startAnnouncer, canAnnounce, holdKey, DWELL, REPEAT_HOLD, COOLDOWN, ONE_BELL, TWO_BELLS} from "../src/game/bestiary/announce.js";
import {fixedPlaces, BUILD_PLACE_RADIUS} from "../src/game/bestiary/places.js";

/** The game looks the zone up every 0.4 s (bestiary/runtime.js ZONE_EVERY); the walker moves 5 blocks a second (the research walk speed). */
const LOOK_EVERY = 0.4, SPEED = 5, STEP_BLOCKS = SPEED * LOOK_EVERY;
/** The straight walks: how many, how long (10 game minutes at SPEED), and where they start (beyond the 300 block home ground, spread over the map). */
const LINES = 24, LINE_SECONDS = 600, ORIGIN_RING = 4000, ORIGIN_SPREAD = 9000;
/** Most announcements per minute allowed on a straight walk, averaged over the lines (the research measured 0.52 with the same rule). */
const MAX_PER_MINUTE = 0.55;
/** The border flicker: a walker steps back and forth over a region border this often (seconds), for this long. */
const FLICKER_EVERY = 1.2, FLICKER_SECONDS = 300, FLICKER_AMPLITUDE = 3;
/** The demo-place wander: seconds of game time, and the wander's radius in blocks (the Buddy Meadow is about 36 blocks across). */
const WANDER_SECONDS = 60, WANDER_RADIUS = 30;

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

const region = (n, tier, danger = 1) => ({key: `region:${n}`, kind: "region", tier, danger, name: `R${n}`});

/**
 * Command (test helper). Feeds a list of [seconds, zone] looks to the announcer.
 * @returns {{at: number, zone: object, bells: number}[]} the announcements
 */
function drive(looks) {
  let s = startAnnouncer();
  const out = [];
  for (const [t, zone] of looks) {
    const r = announceStep(s, zone, t);
    s = r.state;
    if (r.announce) out.push({at: t, ...r.announce});
  }
  return out;
}

/** Pure function (test helper). Looks every LOOK_EVERY seconds from 0 to `seconds`, the zone given by `zoneOf(t)`. */
const looksFor = (seconds, zoneOf) => Array.from({length: Math.floor(seconds / LOOK_EVERY) + 1}, (_, i) => [i * LOOK_EVERY, zoneOf(i * LOOK_EVERY)]);

// ---------- the rule on made-up zones ----------
const mega = region(1, 0, 2), large = region(2, 1, 3), medium = region(3, 2, 1), small = region(4, 3, 4), micro = region(5, 4, 0);
check("tiers: only mega and large may announce", [mega, large].every(canAnnounce) && ![medium, small, micro].some(canAnnounce));
check("home ground is one zone", holdKey({key: "home:7", kind: "home"}) === holdKey({key: "home:8", kind: "home"}));

let ev = drive(looksFor(5.6, () => mega));
check("a zone is not announced before the dwell", ev.length === 0, `${DWELL} s dwell`);
ev = drive(looksFor(8, () => mega));
check("a mega region is announced after the dwell, with the bells", ev.length === 1 && ev[0].bells === TWO_BELLS && Math.abs(ev[0].at - DWELL) < LOOK_EVERY + 1e-9, JSON.stringify(ev.map(e => [e.at, e.bells])));
ev = drive(looksFor(30, () => large));
check("a large region gets the card with one bell", ev.length === 1 && ev[0].bells === ONE_BELL);
ev = drive(looksFor(120, t => [medium, small, micro][Math.floor(t / 7) % 3]));
check("medium, small and micro regions are always silent", ev.length === 0);

// a border flicker between two big regions: neither is held long enough
ev = drive(looksFor(FLICKER_SECONDS, t => Math.floor(t / FLICKER_EVERY) % 2 ? mega : large));
check("border flicker (1.2 s each side) announces nothing", ev.length === 0);
// the walker settles in the mega region, announced, then flickers over its border with a blob: no repeat
ev = drive(looksFor(FLICKER_SECONDS, t => t < 20 ? mega : Math.floor(t / FLICKER_EVERY) % 2 ? small : mega));
check("flicker at the border of an announced region: 0 re-announcements", ev.length === 1);
// a small-blob walk-through: mega 20 s, a small blob 4 s, the mega again 60 s, a medium blob 40 s, mega again
ev = drive(looksFor(180, t => t < 20 ? mega : t < 24 ? small : t < 84 ? mega : t < 124 ? medium : mega));
check("walking through a small and a medium blob does not announce the big region again", ev.length === 1);
// two different large regions 100 s apart: second one inside the cooldown is dropped, not queued
ev = drive(looksFor(200, t => t < 30 ? mega : t < 60 ? large : medium));
check("a second province inside the cooldown is dropped, not queued", ev.length === 1);
ev = drive(looksFor(300, t => t < 30 ? mega : t < 100 ? medium : large));
check("a second province after the cooldown is announced", ev.length === 2 && ev[1].at - ev[0].at >= COOLDOWN);
// the same region again after the hold
ev = drive(looksFor(2 * REPEAT_HOLD, t => t < 30 || (t > REPEAT_HOLD + 60 && t < REPEAT_HOLD + 200) ? mega : medium));
check("a region comes back after the repeat hold", ev.length === 2 && ev[1].at - ev[0].at >= REPEAT_HOLD);
// the rating falling rings the falling bells; a site rings one bell
const rough = region(6, 0, 4), calm = region(7, 1, 1);
ev = drive(looksFor(200, t => t < 30 ? rough : t < 100 ? medium : calm));
check("a fall in the rating chimes downward, even for a large region", ev.length === 2 && ev[1].down && ev[1].bells === TWO_BELLS && !ev[0].down);
ev = drive(looksFor(30, () => ({key: "site:camp:1,2", kind: "site", tier: null, danger: 4, name: "Camp"})));
check("a site is announced once, with one bell", ev.length === 1 && ev[0].bells === ONE_BELL);

// ---------- the real terrain ----------
const gen = createTerrain("penguin");
const places = fixedPlaces();

/**
 * Query (test helper). Walks a path of [x, z] looks, one per LOOK_EVERY seconds, through zoneAt, feeding the announcer.
 * @returns {{events: object[], changes: number}} announcements, and the zone changes the old rule rang on
 */
function walkPath(points, placeList) {
  let s = startAnnouncer(), prev = null, changes = 0;
  const events = [];
  points.forEach(([x, z], i) => {
    const t = i * LOOK_EVERY, zone = zoneAt(gen, [], x, z, placeList, true);
    if ((zone?.key ?? null) !== (prev?.key ?? null) && zone) changes++;
    prev = zone;
    const r = announceStep(s, zone, t);
    s = r.state;
    if (r.announce) events.push({at: t, key: holdKey(r.announce.zone), name: r.announce.zone.name, bells: r.announce.bells, tier: r.announce.zone.tier});
  });
  return {events, changes};
}

const line = (x0, z0, angle, seconds) => Array.from({length: Math.floor(seconds / LOOK_EVERY)}, (_, i) => [x0 + Math.cos(angle) * STEP_BLOCKS * i, z0 + Math.sin(angle) * STEP_BLOCKS * i]);

/** Pure function. Problems in a list of announcements: a key twice inside the repeat hold, two inside the cooldown, a silent tier announced. */
function problemsOf(events) {
  const bad = [];
  events.forEach((e, i) => {
    if (i && e.at - events[i - 1].at < COOLDOWN) bad.push(`cooldown broken at ${e.at}`);
    if (events.slice(0, i).some(p => p.key === e.key && e.at - p.at < REPEAT_HOLD)) bad.push(`${e.key} repeated at ${e.at}`);
    if (e.tier !== null && e.tier > 1) bad.push(`tier ${e.tier} announced at ${e.at}`);
  });
  return bad;
}

let banners = 0, bells = 0, before = 0, minutes = 0, worst = 0;
const allProblems = [];
for (let i = 0; i < LINES; i++) {
  const a = i * 2.399963, r = ORIGIN_RING + (i * 1237) % ORIGIN_SPREAD; // golden angle: the lines head every which way
  const {events, changes} = walkPath(line(Math.cos(a) * r, Math.sin(a) * r, a + 1, LINE_SECONDS), places);
  banners += events.length; bells += events.filter(e => e.bells === TWO_BELLS).length; before += changes; minutes += LINE_SECONDS / 60;
  worst = Math.max(worst, events.length / (LINE_SECONDS / 60));
  allProblems.push(...problemsOf(events));
}
console.log(`straight walks: ${LINES} lines x ${LINE_SECONDS / 60} min at ${SPEED} blocks/s`);
console.log(`  before (every zone change rang): ${(before / minutes).toFixed(2)} banners and chimes per minute`);
console.log(`  after: ${(banners / minutes).toFixed(2)} banners per minute, ${(bells / minutes).toFixed(2)} two-bell chimes per minute (worst line ${worst.toFixed(2)})`);
check("straight 10 minute walks: mean banners per minute", banners / minutes <= MAX_PER_MINUTE, `${(banners / minutes).toFixed(2)} <= ${MAX_PER_MINUTE}`);
check("straight walks: no repeat inside the hold, none inside the cooldown, no small tier", allProblems.length === 0, allProblems.slice(0, 3).join("; "));

// border flicker on the real map: find a line where the announcing zone changes, then step back and forth over that border
let flickerDone = false;
for (let i = 0; i < LINES * 4 && !flickerDone; i++) {
  const a = i * 2.399963, x0 = Math.cos(a) * ORIGIN_RING * 2, z0 = Math.sin(a) * ORIGIN_RING * 2, dx = Math.cos(a + 1), dz = Math.sin(a + 1);
  let prev = null;
  for (let b = 0; b < 4000 && !flickerDone; b += 2) {
    const zone = zoneAt(gen, [], x0 + dx * b, z0 + dz * b, places), k = zone && canAnnounce(zone) ? holdKey(zone) : null;
    if (prev && k && k !== prev) {
      const flick = Array.from({length: Math.floor(FLICKER_SECONDS / LOOK_EVERY)}, (_, n) => {
        const side = Math.floor(n * LOOK_EVERY / FLICKER_EVERY) % 2 ? FLICKER_AMPLITUDE : -FLICKER_AMPLITUDE;
        return [x0 + dx * (b + side), z0 + dz * (b + side)];
      });
      const {events, changes} = walkPath(flick, places);
      console.log(`border flicker at ${Math.round(x0 + dx * b)},${Math.round(z0 + dz * b)}: before ${changes} rings, after ${events.length}`);
      check("real border flicker: no zone announced twice, nothing announced for a 1.2 s stay", problemsOf(events).length === 0 && events.length === 0, `${events.length} events`);
      flickerDone = true;
    }
    prev = k ?? prev;
  }
}
check("a real big-region border was found for the flicker test", flickerDone);

// a wander inside a demo place (the Buddy Meadow at the spawn): the place is one zone, announced once
const wander = Array.from({length: Math.floor(WANDER_SECONDS / LOOK_EVERY)}, (_, i) => {
  const t = i * LOOK_EVERY, a = t * 0.9;
  return [WANDER_RADIUS * Math.cos(a) * Math.cos(t * 0.31), WANDER_RADIUS * Math.sin(a) * Math.cos(t * 0.17)];
});
const meadow = [{id: "buddy_meadow", name: "Buddy Meadow", x: 0, z: 0, radius: BUILD_PLACE_RADIUS}];
const bare = walkPath(wander, []), inPlace = walkPath(wander, meadow);
console.log(`wander in the meadow, ${WANDER_SECONDS} s: before ${bare.changes} rings (zone changes); after, with the place: ${inPlace.events.length} banner(s) ${JSON.stringify(inPlace.events.map(e => e.name))}`);
check("a wander inside a demo place announces the place once and no region", inPlace.events.length <= 1 && inPlace.events.every(e => e.name === "Buddy Meadow"));
check("without the place, the meadow's ground rings less than before", bare.events.length <= bare.changes);
const gym = places.find(p => p.id === "gym_frost"), gymWalk = walkPath(wander.map(([x, z]) => [gym.x + x, gym.z + z]), places);
check("the Frost Rink Gym is one place", gymWalk.events.length <= 1 && gymWalk.events.every(e => e.name === "Frost Rink Gym"), JSON.stringify(gymWalk.events.map(e => e.name)));

console.log(failed ? `${failed} check(s) FAILED` : "all checks pass");
process.exit(failed ? 1 : 0);
