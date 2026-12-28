// The giants' seats (src/game/giantseats/): both giant chairs (the rest seat of the wild places and the old ones' seat of the wonders) have a cushion to sit on, a note
// that points along the trail, a chest with the right loot table and a view, in a world of ERA_SEATS or later, and are exactly as they were in an older world.
// Run: node tests/giant_seats.mjs      (exit code 1 on a failure)
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {planAt} from "../src/game/structures.js";
import {ID} from "../src/game/blocks.js";
import {ERA_SEATS} from "../src/game/world/era.js";
import {turnsOf} from "../src/game/structures/finds/wonders/shared.js";
import {rotateOffset} from "../src/game/structures/kit.js";
import {lootFor} from "../src/game/loot.js";
import {ITEM} from "../src/game/items.js";
import {strides, pointerLine, noteText, viewLine, SEAT_LINES, STRIDE} from "../src/game/giantseats/lore.js";
import {chairAt, stopOf, noteAt, seatTableAt, hallNear, SEAT_REACH} from "../src/game/giantseats/trail.js";
import {viewFrom, VIEW_RADIUS} from "../src/game/giantseats/view.js";
import {storyEntry} from "../src/game/landmarks/story.js";
import {WILD_LINES} from "../src/game/wild/text.js";

let failures = 0;
const check = (ok, what, info = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${what}${info ? `  ${info}` : ""}`); };
const WORDS_MAX = 40;

// ---- lore text (pure)
check(strides(400) === 50 && strides(1000) === 125, "strides round to five", `${strides(400)} ${strides(1000)}`);
check(pointerLine({type: "hall", dist: 2000, way: "west"}) === "Home is 250 strides west. The fire is lit. Mind the doormat.", "the hall pointer line");
check(pointerLine({type: "seat", dist: 400, way: "north-east"}) === "The next seat is 50 strides north-east.", "the seat pointer line");
for (const kind of ["rest", "old"]) for (const stop of [{type: "seat", dist: 400, way: "east"}, {type: "hall", dist: 1600, way: "south"}, {type: "none"}]) for (let pick = 0; pick < 6; pick++) {
  const {title, text} = noteText(kind, stop, pick);
  check(title && text.split(/\s+/).length <= WORDS_MAX && !/undefined|NaN/.test(text), `note ${kind}/${stop.type}/${pick} reads well`, `${text.split(/\s+/).length} words`);
}
check(new Set([0, 1, 2, 3, 4].map(p => noteText("rest", {type: "none"}, p).text)).size === 5, "five different openings for a rest seat");
check(viewLine("rest", 0).includes("Nothing new") && viewLine("old", 1).includes("1 place marked") && viewLine("old", 4).includes("4 places"), "view lines count places");
check(SEAT_LINES.rest.length >= 2 && SEAT_LINES.old.length >= 2 && WILD_LINES.giants_chair === SEAT_LINES.rest, "right-click lines are the lore lines");

// ---- real chairs (found by scanning the plans of these seeds with agents/.scratchpad/giantchair295/scratchpad.mjs)
const CHAIRS = [
  {seed: "tide", kind: "rest", at: [663, -467], planKind: "wild", cell: 144},
  {seed: "tide", kind: "old", at: [77, -577], planKind: "wonder", cell: 128},
  {seed: "mondrian", kind: "rest", at: [850, -1328], planKind: "wild", cell: 144},
  {seed: "penguin", kind: "old", at: [-46, -318], planKind: "wonder", cell: 128},
];
const SEAT_ROWS = {
  rest: {seatTop: 3, things: {cushion: [0, -1, ID.beanbag_red], note: [1, -1, ID.story_note], chest: [-1, -1, ID.vault_chest]}, frame: (spec, rot) => (u, v) => [spec.x + rotateOffset(u, v, rot)[0], spec.z + rotateOffset(u, v, rot)[1]]},
  old: {seatTop: 12, things: {cushion: [0, -1, ID.beanbag_red], note: [-2, 2, ID.story_note], chest: [0, 3, ID.vault_chest]}, frame: (spec, rot) => (u, v) => [spec.x + rotateOffset(u, v, rot)[0], spec.z + rotateOffset(u, v, rot)[1]]},
};

for (const c of CHAIRS) {
  const gen = createTerrain(c.seed, ERA_SEATS), old = createTerrain(c.seed, ERA_SEATS - 1), world = new GenWorld(gen, []), before = new GenWorld(old, []);
  const plan = planAt(gen, c.planKind, Math.floor(c.at[0] / c.cell), Math.floor(c.at[1] / c.cell)), name = `${c.seed} ${c.kind} seat`;
  check(plan?.type === "giants_chair" && plan.centre[0] === c.at[0] && plan.centre[1] === c.at[1], `${name}: the plan is where the scan found it`);
  if (!plan) continue;
  const spec = plan.spec, rot = turnsOf(spec), row = SEAT_ROWS[c.kind], world2 = row.frame(spec, rot), y = spec.L + row.seatTop + 1 + (c.kind === "old" ? 1 : 0);
  for (const [thing, [u, v, id]] of Object.entries(row.things)) {
    const [x, z] = world2(u, v);
    check(world.getBlock(x, y, z) === id, `${name}: ${thing} stands on the seat in a new world`, `${world.getBlock(x, y, z)} at ${x},${y},${z}`);
    if (thing !== "chest" || c.kind === "rest") check(before.getBlock(x, y, z) !== id, `${name}: no ${thing} in a world of the previous era`);
    else check(before.getBlock(x, y, z) === id, `${name}: the old seat's chest is still on the cushion in an older world`);
  }

  // the sitter looks along the seat's front: open air ahead and masonry behind, over the cushion
  const [cx, cz] = world2(row.things.cushion[0], row.things.cushion[1]), seat = chairAt(gen, cx, cz);
  check(seat?.kind === c.kind && seat.x === c.at[0] && seat.z === c.at[1], `${name}: chairAt finds the chair from its cushion`);
  if (seat) {
    const dx = -Math.sin(seat.yaw), dz = -Math.cos(seat.yaw), at = d => world.getBlock(Math.round(cx + dx * d), y, Math.round(cz + dz * d));
    const ahead = Array.from({length: 6}, (_, i) => at(i + 1)), behind = Array.from({length: 9}, (_, i) => at(-(i + 1)));
    check(ahead.every(id => id === 0 || id === ID.story_note || id === ID.vault_chest), `${name}: the way the sitter looks is open`, ahead.join(","));
    check(behind.some(id => id !== 0 && id !== ID.story_note && id !== ID.vault_chest), `${name}: a back stands behind the sitter`, behind.join(","));
  }
  check(world.getBlock(cx, y + 1, cz) === 0 && world.getBlock(cx, y + 2, cz) === 0, `${name}: head room over the cushion`);

  // the chest of the seat holds the seat's table, only in a world with the seats
  const [kx, kz] = world2(row.things.chest[0], row.things.chest[1]), table = c.kind === "rest" ? "giant_rest" : "giant_throne";
  check(seatTableAt(gen, kx, kz) === table, `${name}: its chest uses ${table}`);
  check(seatTableAt(old, kx, kz) === null, `${name}: an older world keeps the plain vault table`);
  check(seatTableAt(gen, kx + 60, kz + 60) === null, `${name}: a chest far from the seat uses no seat table`);

  // the note reads and points on
  const [nx, nz] = world2(row.things.note[0], row.things.note[1]), entry = storyEntry(gen, nx, y, nz), stop = stopOf(gen, {x: c.at[0], z: c.at[1]});
  check(entry?.title && entry.text === noteAt(gen, nx, nz).text && /strides|never counted/.test(entry.text), `${name}: the note is a story note and says where to go`, entry?.text);
  check(["seat", "hall", "none"].includes(stop.type), `${name}: the next stop is a seat, the hall or nothing`, `${stop.type} ${Math.round(stop.dist)} ${stop.way}`);

  // the view marks the next stop and finds, inside the seat's radius
  const view = viewFrom(gen, seat);
  check(view.length >= 1 && view.every(m => Number.isFinite(m.x) && Number.isFinite(m.z) && m.glyph && m.name), `${name}: the view marks ${view.length} places`);
  const stopMarks = view.filter(m => m.name === "Giant's seat" || m.name === "Giants' hall").length;
  check(stopMarks === (stop.type === "none" ? 0 : 1), `${name}: the trail's next stop is marked once`);
  check(view.filter(m => m.glyph !== "town" && m.name !== "Giant's seat").every(m => Math.hypot(m.x - c.at[0], m.z - c.at[1]) <= VIEW_RADIUS[c.kind] + 1), `${name}: every find marked is inside the view radius`);
}

// ---- the trail: from each chair follow the notes; every step is nearer the hall, the walk ends at the hall (or has nowhere to go) and does not loop
for (const c of CHAIRS) {
  const gen = createTerrain(c.seed, ERA_SEATS), hall = hallNear(gen, c.at[0], c.at[1]);
  let at = {x: c.at[0], z: c.at[1]}, steps = 0, last = hall ? Math.hypot(hall.x - at.x, hall.z - at.z) : Infinity, ended = "";
  for (; steps < 40; steps++) {
    const stop = stopOf(gen, at);
    if (stop.type !== "seat") { ended = stop.type; break; }
    check(stop.dist <= SEAT_REACH + 1, `${c.seed} trail from ${at.x},${at.z}: the next seat is within reach`, `${Math.round(stop.dist)}`);
    const d = hall ? Math.hypot(hall.x - stop.x, hall.z - stop.z) : Infinity;
    check(!hall || d < last, `${c.seed} trail: each seat is nearer the hall`, `${Math.round(last)} -> ${Math.round(d)}`);
    last = d; at = {x: stop.x, z: stop.z};
  }
  check(ended === (hall ? "hall" : "none"), `${c.seed} trail from ${c.at}: ends at ${hall ? "the hall" : "nothing (no hall in range)"} after ${steps} seats`, ended);
  if (hall) check(Math.abs(stopOf(gen, at).dist - Math.hypot(hall.x - at.x, hall.z - at.z)) < 1, `${c.seed} trail: the last note's distance is the real distance to the hall`);
}

// ---- loot: both tables roll real items and hold what they should
for (const [table, must] of [["giant_rest", ["gnome_coin", "trail_loaf"]], ["giant_throne", ["gnome_coin", "magic_bean"]]]) {
  const seen = new Set();
  for (let i = 0; i < 400; i++) for (const slot of lootFor("tide", i * 7, 60, i * 3, table)) if (slot) seen.add(slot.id);
  check(must.every(k => seen.has(ITEM[k])), `${table}: the chests can hold ${must.join(" and ")}`, `${seen.size} kinds in 400 rolls`);
  check(lootFor("tide", 5, 60, 5, table).filter(Boolean).length >= 3, `${table}: at least three stacks`);
}

console.log(failures ? `${failures} FAILED` : "all ok");
process.exit(failures ? 1 : 0);
