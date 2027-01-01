// The household lantern as a real item (src/game/frontier/world/homelight.js): over a whole evening the lantern goes crate -> pack -> a real lantern block at the lamp cell -> pack -> crate with the
// player's own verbs (take, placeBlock, breakBlock, pickUp, put), on a small world on Maps; nothing is ever lost or doubled; a house with no lantern has none to light (no block); a body out of reach is refused
// and the lantern stays where it was. No browser. Run: node tests/evening_light.mjs
import {ID} from "../src/game/blocks.js";
import {Evening} from "../src/game/frontier/world/evening.js";
import {Sim} from "../src/game/sim.js";
import {Inventory} from "../src/game/inventory.js";
import {DropList, PICKUP_DELAY} from "../src/game/droplist.js";
import {Actor} from "../src/game/actor/actor.js";
import {endow, crateLanterns, hasLantern, wantAt, tend, cellOf, LANTERN_BLOCK, LANTERN_ITEM} from "../src/game/frontier/world/homelight.js";

let failed = 0;
const check = (cond, name) => { console.log(cond ? "ok  " : "FAIL", name); if (!cond) failed++; };
/** Seconds the keeper stays at the lamp after the hand closes on the lantern (rigacts.js: lift and retreat of a take, about 2 s). */
const STAY_AT_LAMP = 2, GROUND = 1, FRAME_SECONDS = 0.1, TIMES = {takeAt: 3, setAt: 7, takeLampAt: 80, hangAt: 84}, EVENING = 100;

/** A world on a Map: dirt at y <= 0, air above, until set; the real Sim runs on it. */
function village(tool, lamp, feet) {
  const cells = new Map(), world = {cells, minY: -64, getBlock: (x, y, z) => cells.get(`${x},${y},${z}`) ?? (y <= 0 ? ID.dirt : 0), setBlock: (x, y, z, id) => { const o = world.getBlock(x, y, z); cells.set(`${x},${y},${z}`, id); return o; }, getLight: () => ({sky: 15, block: 0})};
  const sim = new Sim(world, {onBreak() {}, sound() {}, quench() {}}), drops = new DropList(), containers = new Map(), body = {x: feet[0], y: feet[1], z: feet[2], w: 0.6, h: 1.25};
  cells.set(cellOf(tool).join(","), ID.crate);
  const realm = {world, sim, drops, containers, bodies: () => [body], rng: () => Math.random()};
  return {world, drops, containers, body, actor: new Actor({realm, body, inventory: new Inventory(), yaw: 0}), realm};
}

const tool = {x: 6.5, y: GROUND, z: 0.5}, lamp = {x: 2.5, y: GROUND, z: 0.5};
const lampHas = w => w.world.getBlock(...cellOf(lamp)) === LANTERN_BLOCK;

// a whole evening, the body near the crate then near the lamp then near the crate again (as the plan walks it)
{
  const w = village(tool, lamp, [5.5, GROUND, 0.5]);
  endow(w.containers, tool, new Set());
  check(crateLanterns(w.containers, tool) === 1, "a house's crate holds its first lantern");
  check(hasLantern(w.realm, tool, lamp, w.actor), "the house has a lantern");
  let lost = 0, seen = {crate: 0, hand: 0, lamp: 0}, lampFrom = null, lampTo = null, refusals = 0;
  for (let u = 0; u <= EVENING; u += FRAME_SECONDS) {
    w.body.x = u < TIMES.setAt || u >= TIMES.takeLampAt + STAY_AT_LAMP ? 5.5 : 3.5; // near the crate to take it and put it back, near the lamp to set it down and take it up (the plan keeps the keeper there until the take step is over)
    for (const d of w.drops.list) d.age += FRAME_SECONDS;
    const want = wantAt(TIMES, u), r = tend(w.actor, tool, lamp, want);
    if (!r.ok) refusals++;
    if (lampHas(w) && lampFrom === null) lampFrom = u;
    if (!lampHas(w) && lampFrom !== null && lampTo === null) lampTo = u;
    seen[want]++;
    const total = crateLanterns(w.containers, tool) + w.actor.count(LANTERN_ITEM) + (lampHas(w) ? 1 : 0) + w.drops.list.reduce((n, d) => n + d.stack.n, 0);
    if (total !== 1) lost++;
  }
  check(lost === 0, "never more or fewer than the one lantern, all evening (crate + pack + block + drops = 1)");
  check(lampFrom !== null && Math.abs(lampFrom - TIMES.setAt) < 0.5, `the lantern block stands from the hand's letting go (${lampFrom?.toFixed(1)} s, planned ${TIMES.setAt})`);
  check(lampTo !== null && Math.abs(lampTo - TIMES.takeLampAt) < 0.5, `and is taken up when the hand closes on it (${lampTo?.toFixed(1)} s, planned ${TIMES.takeLampAt})`);
  check(crateLanterns(w.containers, tool) === 1 && w.actor.count(LANTERN_ITEM) === 0 && !lampHas(w), "at the end the lantern is back in the crate, the lamp cell is empty");
  console.log("refusals while the verbs waited (a fresh drop is not gathered for a moment):", refusals);
}

// a house whose crate is empty has no light
{
  const w = village(tool, lamp, [5.5, GROUND, 0.5]);
  w.containers.set("6,1,0", Array(27).fill(null));
  check(!hasLantern(w.realm, tool, lamp, w.actor), "an empty crate and nothing else: no lantern in the house");
  const r = tend(w.actor, tool, lamp, "lamp");
  check(!r.ok && !lampHas(w), `lighting is refused with a reason (${r.why}) and no block is put`);
}

// Evening.sync on a house with an empty crate: the no-lantern path (it threw in the browser: noLight looked the timeline up again)
{
  const w = village(tool, lamp, [5.5, GROUND, 0.5]);
  w.containers.set("6,1,0", Array(27).fill(null));
  const rt = {actors: {actorOf: () => w.actor, realm: w.realm}, state: {snap: {day: 3}}, events: []}, ev = new Evening({rt}), e = {mob: {}, person: {id: 7, name: "Jory"}, town: {id: 2}};
  ev.endowed.add("6,1,0"); // the crate was endowed and then emptied
  ev.timelineOf = () => { throw new Error("sync must use the timeline it was given"); };
  const where = {lamp: {tl: {tool, kit: {lantern: {lamp}}, times: TIMES}, u: 20}};
  ev.sync(e, where); ev.sync(e, where);
  check(rt.events.length === 1 && rt.events[0].kind === "need" && rt.events[0].good === LANTERN_ITEM, "an empty crate: one need event for the house, told once");
  check(ev.dark.get("6,1,0") === 3 && !lampHas(w), "the house is dark for the day and no lantern block stands");
}

// fast time: the keeper takes the lantern up and is gone the next frame, so the drop must be gathered in the same step (found in a production build at x10: the lantern lay on the ground and the house went dark)
{
  const w = village(tool, lamp, [5.5, GROUND, 0.5]);
  endow(w.containers, tool, new Set());
  const count = () => crateLanterns(w.containers, tool) + w.actor.count(LANTERN_ITEM) + (lampHas(w) ? 1 : 0) + w.drops.list.reduce((n, d) => n + d.stack.n, 0);
  w.body.x = 3.5; w.body.z = 0.5; // by the lamp, at 1 block
  tend(w.actor, tool, lamp, "hand"); w.body.x = 3.5; tend(w.actor, tool, lamp, "lamp");
  check(lampHas(w) && count() === 1, "set at the lamp: one lantern in the house");
  let r = tend(w.actor, tool, lamp, "hand"), waited = 0, kept = count() === 1;
  while (!r.ok && waited < PICKUP_DELAY + 1) { w.drops.age(FRAME_SECONDS); waited += FRAME_SECONDS; r = tend(w.actor, tool, lamp, "hand"); kept &&= count() === 1; } // the game ages a drop on game time (effects.js ageDt), as the keeper's plan runs on it: the drop is old enough PICKUP_DELAY of game time after it fell, at any speed
  check(r.ok && w.actor.count(LANTERN_ITEM) === 1 && count() === 1 && waited <= PICKUP_DELAY + FRAME_SECONDS + 1e-9 && kept, `taken up as soon as the drop is old enough, ${waited.toFixed(1)} game seconds after it fell (${r.why ?? "ok"}): in the pack, none left on the ground, count 1 throughout`);
  w.body.x = 40.5; // gone out of reach the next frame
  check(hasLantern(w.realm, tool, lamp, w.actor) && count() === 1, "the house still has its one lantern after the keeper walked off");
}

// a body dropped while its keeper holds the lantern: it goes back to the crate even when the timeline can no longer be made
{
  const w = village(tool, lamp, [5.5, GROUND, 0.5]);
  endow(w.containers, tool, new Set());
  tend(w.actor, tool, lamp, "hand");
  const rt = {actors: {actors: new Map([[w.body, w.actor]]), realm: w.realm}, state: {snap: {day: 3}}, events: []}, ev = new Evening({rt});
  ev.timelineOf = () => null;
  ev.release({mob: w.body, person: {name: "Jory"}, lanternCrate: tool});
  check(crateLanterns(w.containers, tool) === 1 && w.actor.count(LANTERN_ITEM) === 0, "a keeper dropped with the lantern in hand puts it back in the crate with no timeline");
}

// the world makes an empty record for every crate it paints: that crate is still endowed once, and stays empty when emptied after
{
  const w = village(tool, lamp, [5.5, GROUND, 0.5]), done = new Set();
  w.containers.set("6,1,0", Array(27).fill(null));
  endow(w.containers, tool, done);
  check(crateLanterns(w.containers, tool) === 1, "a crate with an empty record is endowed with its lantern");
  w.containers.set("6,1,0", Array(27).fill(null)); endow(w.containers, tool, done);
  check(crateLanterns(w.containers, tool) === 0, "emptied after the endowment, it is not endowed again");
}

// a body out of reach: refused, the lantern stays in the crate
{
  const w = village(tool, lamp, [40.5, GROUND, 40.5]);
  endow(w.containers, tool, new Set());
  const r = tend(w.actor, tool, lamp, "hand");
  check(!r.ok && crateLanterns(w.containers, tool) === 1, `a body far away cannot take it (${r.why}); it stays in the crate`);
}
if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
console.log("all ok");
