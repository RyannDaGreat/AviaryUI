// Tests of the Tardis (src/game/tardis/): the layout fits, every room can be walked to through the generated columns, the console is whole, the door pair is a round trip,
// boxes move between saved worlds, and the registry has what the code names.
// Run: node tests/tardis295.mjs     Exit code 1 when a check fails.
import {blocks, ID, TILES} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import "../src/game/summon/register.js"; // the late items
import {tardisGenerator, openRows, isDoorway, FOOTPRINT} from "../src/game/tardis/gen.js";
import {ROOMS, DOORWAYS, FLOOR, ARRIVAL, DOOR, doorwayCells, roomAt, consoleRing, CONSOLE_KINDS, SPOTS, inConsole} from "../src/game/tardis/plan.js";
import {PANEL_KINDS, TWO_STATE} from "../src/game/tardis/console.js";
import {interiorKey, INTERIOR_ITEMS} from "../src/game/tardis/blocks.js";
import {flipKey, Interior} from "../src/game/tardis/interior.js";
import {horizon, landingBox, roughness} from "../src/game/tardis/landing.js";
import {toLocal} from "../src/game/tardis/site.js";
import {carryCrew, dismissCrew} from "../src/game/tardis/crew.js";
import {createTerrain} from "../src/game/terrain.js";
import {Tardis} from "../src/game/tardis/manager.js";
import {ERA_OLD, CURRENT_ERA} from "../src/game/world/era.js";
import {boxDoor, innerDoor, writeBox, boxesIn, KIND} from "../src/game/tardis/boxes.js";
import {passage} from "../src/game/portals.js";
import {multiblockInfo, partsOf} from "../src/game/multiblock/define.js";
import {PLACES} from "../src/game/tardis/places.js";
import {DEMOS} from "../src/game/tardis/demos.js";
import {TARDIS_PROP_KINDS, signQuads} from "../src/game/tardis/props.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

// --- layout: interiors do not overlap, the walls between rooms are one cell thick at the doorways, every doorway opens two rooms
const cells = r => { const out = []; for (let z = r.rect[1]; z <= r.rect[3]; z++) for (let x = r.rect[0]; x <= r.rect[2]; x++) if (roomAt(x, z)?.id === r.id) out.push([x, z]); return out; };
const owner = new Map();
let overlaps = 0;
for (const r of ROOMS) for (const [x, z] of cells(r)) { const k = `${x},${z}`; if (owner.has(k)) overlaps++; owner.set(k, r.id); }
check("no two rooms share a cell", overlaps === 0, `${overlaps} shared`);
const doorsOk = DOORWAYS.every(d => doorwayCells(d).every(([x, z]) => roomAt(x, z) === null && isDoorway(x, z)));
check("every doorway cell is a wall cell of both rooms (no room interior there)", doorsOk);
const doorSides = DOORWAYS.every(d => { const [x, z] = doorwayCells(d)[1], n = [[0, -1], [1, 0], [0, 1], [-1, 0]][d.side]; return roomAt(x - n[0], z - n[1])?.id === d.a && roomAt(x + n[0], z + n[1])?.id === d.b; });
check("every doorway joins its two named rooms", doorSides);
check("the footprint holds every room with a wall round it", ROOMS.every(r => r.rect[0] > FOOTPRINT[0] && r.rect[1] > FOOTPRINT[1] && r.rect[2] < FOOTPRINT[2] && r.rect[3] < FOOTPRINT[3]));
check("the arrival is in the console room, in front of the doors", roomAt(Math.floor(ARRIVAL.x), Math.floor(ARRIVAL.z))?.id === "console" && ARRIVAL.z > DOOR.z);
check("every named spot is inside a room", Object.entries(SPOTS).every(([k, s]) => roomAt(Math.floor(s.x), Math.floor(s.z)) !== null));

// --- the generated columns: walk from the arrival to every room
const gen = tardisGenerator(1), columns = new Map();
const column = (cx, cz) => { const k = `${cx},${cz}`; if (!columns.has(k)) columns.set(k, gen.column(cx, cz)); return columns.get(k); };
const at = (x, y, z) => column(Math.floor(x / 16), Math.floor(z / 16)).blocks[((y * 16) + (((z % 16) + 16) % 16)) * 16 + (((x % 16) + 16) % 16)];
const solid = (x, y, z) => { const id = at(x, y, z); return id > 0 && blocks[id].solid; };
const free = (x, z) => !solid(x, FLOOR + 1, z) && !solid(x, FLOOR + 2, z), key = (x, z) => `${x},${z}`;
const seen = new Set([key(Math.floor(ARRIVAL.x), Math.floor(ARRIVAL.z))]), queue = [[Math.floor(ARRIVAL.x), Math.floor(ARRIVAL.z)]];
while (queue.length) {
  const [x, z] = queue.shift();
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, nz = z + dz; if (!seen.has(key(nx, nz)) && free(nx, nz) && solid(nx, FLOOR, nz)) { seen.add(key(nx, nz)); queue.push([nx, nz]); } }
}
for (const r of ROOMS) {
  const open = cells(r).filter(([x, z]) => free(x, z)), reached = open.filter(([x, z]) => seen.has(key(x, z)));
  check(`room ${r.id} is reachable on foot`, reached.length > 0 && reached.length >= 0.7 * cells(r).length, `${reached.length} of ${cells(r).length} cells`);
}
for (const [k, s] of Object.entries(SPOTS)) check(`spot ${k} is standing room that can be walked to`, seen.has(key(Math.floor(s.x), Math.floor(s.z))));
check("the doors are a solid blue door in the wall", [0, 1].every(dy => at(DOOR.x, FLOOR + 1 + dy, DOOR.z) === ID.police_blue));
check("nothing generated outside the footprint", at(FOOTPRINT[0] - 3, FLOOR, 0) === 0 && at(0, FLOOR, FOOTPRINT[3] + 3) === 0);
check("the floor is solid under every open cell of the console room", cells(ROOMS[0]).every(([x, z]) => solid(x, FLOOR, z)));

// --- the console: a ring of panels, each a kind with four facings, the three that switch have two forms and both exist
const ring = consoleRing();
check("every ring cell has a panel kind", ring.length === CONSOLE_KINDS.length, `${ring.length} cells, ${CONSOLE_KINDS.length} kinds`);
check("the ring surrounds the hexagon", ring.every(c => inConsole(c.x, c.z)));
check("the panels in the world are the kind and facing the plan says", ring.every((c, i) => at(c.x, FLOOR + 1, c.z) === ID[interiorKey(CONSOLE_KINDS[i], c.f)]));
check("every panel kind appears on the console", PANEL_KINDS.filter(k => !["plainB"].includes(k)).every(k => CONSOLE_KINDS.includes(k)));
check("the Dematerialisation lever is the nearest panel to the doors", CONSOLE_KINDS[0] === "demat" && ring[0].z === -3 && ring[0].x === 0);
check("the rotor stands in the middle of the console", at(0, FLOOR + 1, 0) === ID.tardis_rotor_foot && at(0, FLOOR + 3, 0) === ID.tardis_rotor_tube);
check("panels that switch have both forms in all facings and flip into each other",
  TWO_STATE.every(k => [0, 1, 2, 3].every(f => ID[interiorKey(k, f)] !== undefined && ID[interiorKey(k, f, true)] !== undefined && flipKey(interiorKey(k, f)) === interiorKey(k, f, true) && flipKey(interiorKey(k, f, true)) === interiorKey(k, f))));
check("every console block answers a right click", PANEL_KINDS.every(k => blocks[ID[interiorKey(k, 2)]].ageUse === `tardis:${k}`) && blocks[ID.tardis_screen_3].ageUse === "tardis:screen");

// --- the registry: the outside box is one item and one multiblock; the interior pieces have items; no tile was added
check("the box is a multiblock of three cells with its item", ID.tardis !== undefined && ITEM.tardis !== undefined && partsOf(KIND, 0, 0, 0, 0).length === 3);
check("every interior piece has an item", INTERIOR_ITEMS.every(k => ITEM[k] !== undefined), INTERIOR_ITEMS.filter(k => ITEM[k] === undefined).join(" "));
check("the box's front faces the player who places it (frontToPlayer)", multiblockInfo(partsOf(KIND, 0, 0, 0, 2)[0][3]).facing === 2);

// --- the door pair: walking in through the box's door comes out of the inside door, facing into the room; and back
for (const f of [0, 1, 2, 3]) {
  const box = {x: 100, y: 64, z: 50, f}, out = boxDoor(box), inn = innerDoor(0);
  const eyeUp = 1.62, step = 0.05, eyeIn = [out.c[0] + out.n[0] * step, out.c[1], out.c[2] + out.n[2] * step], eyeAfter = [out.c[0] - out.n[0] * step, out.c[1], out.c[2] - out.n[2] * step];
  const dir = [-out.n[0], 0, -out.n[2]], p = passage(out, inn, eyeAfter, eyeUp, [dir[0] * 3, 0, dir[2] * 3], dir);
  const intoRoom = (p.feet[0] - inn.c[0]) * inn.n[0] + (p.feet[2] - inn.c[2]) * inn.n[2];
  check(`facing ${f}: walking in comes out in front of the inside door, in the console room`, intoRoom > 0 && roomAt(...[0, 2].map(i => Math.floor(toLocal(0, p.feet)[i])))?.id === "console", `feet ${p.feet.map(v => v.toFixed(2)).join(" ")}`);
  const back = passage(inn, out, [p.at[0] - inn.n[0] * 0.1, p.at[1], p.at[2] - inn.n[2] * 0.1], eyeUp, [0, 0, 0], [-inn.n[0], 0, -inn.n[2]]);
  const outside = (back.feet[0] - out.c[0]) * out.n[0] + (back.feet[2] - out.c[2]) * out.n[2];
  check(`facing ${f}: walking out comes out in front of the box's door`, outside > 0, `${outside.toFixed(2)} out`);
  check(`facing ${f}: the door frames are a door's size and marked`, out.door && inn.door && out.w === 0.8 && out.h === 1.9 && out.tardis.f === f);
}

// --- boxes move between worlds' saved edits
// (boxesIn also says which kind each box is: the small one of older worlds has kind "tardis", the large one "tardis_large")
const edits = new Map(), a = {x: -17, y: 70, z: 33, f: 1, kind: "tardis"}, b = {x: 400, y: 80, z: -120, f: 3, kind: "tardis_large"};
writeBox(edits, a, true);
check("a box written into saved edits is found there, with its facing", JSON.stringify(boxesIn(edits)) === JSON.stringify([a]));
writeBox(edits, a, false); writeBox(edits, b, true);
check("taking it out and putting one elsewhere leaves exactly the new one", JSON.stringify(boxesIn(edits)) === JSON.stringify([b]));
{ const gone = new Map(); writeBox(gone, a, true); writeBox(gone, a, false); check("taking a box out leaves no edits behind (ten flights add nothing)", gone.size === 0); }

// --- places, demos, lettering
check("a Warp row for the box and one per room", PLACES.length === 8 && PLACES.every(p => p.id.startsWith("tardis:")));
check("the demos: the box on the grass (with its box in the edits) and the console room", DEMOS.length === 2 && boxesIn(DEMOS[0].spec.edits).length === 1 && DEMOS[1].spec.seed === DEMOS[0].spec.seed && DEMOS[1].spec.tardis.boxes.length === 1);
// Reason: the notice is gone (its small text was soft; the sign now has pixel-font words on four boards), so four quads, and signQuads takes the look of a kind.
check("the lettering is four quads (four boards) of one mesh", signQuads({w: 16, d: 16, sign: {u: [2, 14], y: [34, 40], plane: 0}}).indices.length === 24 && Object.keys(TARDIS_PROP_KINDS).join() === "tardis_box,tardis_rotor,tardis_door,tardis_scanner");
// --- the landing uses the world's own terrain (its era): the interior's flight asks the live world's terrain (interior.js land), so there is one per world
{
  const seed = "tardisfix295", mine = createTerrain(seed, CURRENT_ERA);
  let differs = 0, same = 0;
  for (let x = -600; x <= 600; x += 40) for (let z = -600; z <= 600; z += 40) { if (mine.surfaceY(x, z) !== createTerrain(seed, ERA_OLD).surfaceY(x, z)) differs++; else same++; }
  check("the current era's ground differs from the old one in places (so the era matters for the landing height)", differs > 0, `${differs} of ${differs + same} samples`);
  check("landingBox stands the box on the era's ground", [[10, 10], [-250, 130], [400, -380]].every(([x, z]) => landingBox(mine, x, z).y === mine.surfaceY(x, z) + 1));
}
// --- the door faces the lowest ground, and a landing prefers smooth ground
{
  const rising = {surfaceY: x => 70 + x}, hollow = {surfaceY: (x, z) => 70 + (x === 0 && z === 0 ? 0 : 5)};
  check("on a slope rising to the east the door faces west (downhill)", landingBox(rising, 0, 0).f === 3, `f ${landingBox(rising, 0, 0).f}`);
  check("roughness is the biggest step to a neighbour", roughness({surfaceY: (x, z) => x === 1 ? 73 : 70}, 0, 0) === 3 && roughness(hollow, 0, 0) === 5 && roughness({surfaceY: () => 40}, 3, 3) === 0);
}
// --- the scanner shows the real ground: heights above the box's feet along the door's line
{
  const ground = {surfaceY: (x, z) => 70 + Math.floor(x / 2) + (z > 5 ? -90 : 0)}, box = {x: 0, y: 71, z: 0, f: 1};
  const h = horizon(ground, box, 4, 8);
  check("the horizon is one height per sample, relative to the box's feet, flagging the sea", h.length === 4 && h[0].h === 1 && h[3].h === 4 && h.every(p => !p.sea));
  check("the horizon marks sea where the ground is under the sea level", horizon({surfaceY: () => 10}, box, 3, 6).every(p => p.sea));
}
// --- the boxes of a world are found in any world (the Tardis class has no Age of its own to stay out of any more)
{
  const edits = new Map(); writeBox(edits, {x: 8, y: 50, z: 8, f: 1}, true);
  const world = {edits, on() {}}, found = seed => new Tardis({seed, world, portals: {}}).boxes.size;
  check("the home world: the box is found", found("penguin") === 1);
  check("an Age: the box is found too", found("age:kettle:penguin") === 1);
}
// --- the crew who follow the player come through a link; those who stay do not
{
  const raw = {friends: [{kind: "k9", name: "K9"}, {kind: "wolf", name: "Rex"}]}, spec = {friends: [{kind: "dog", name: "Fido"}]}, out = carryCrew(spec, raw);
  check("carryCrew moves K9 into the new world and leaves other pets where they are", out.friends.map(f => f.kind).join() === "dog,k9" && raw.friends.map(f => f.kind).join() === "wolf");
  check("carryCrew does not double a crew member the new world already had", carryCrew({friends: [{kind: "k9"}]}, {friends: [{kind: "k9"}]}).friends.length === 1);
  const removed = [], g = {mobs: {list: [{kind: "doctor"}, {kind: "k9", friend: true}, {kind: "k9", friend: false}, {kind: "wolf"}], remove: m => removed.push(m)}};
  check("dismissCrew (the inside's dispose) removes the people and a K9 that is not following, not a K9 that follows", dismissCrew(g) === 2 && removed.length === 2);
  const stopped = []; const run = Object.create(Interior.prototype); run.g = {mobs: g.mobs};
  g.mobs.remove = m => stopped.push(m); run.dispose();
  check("an interior's dispose clears the crew who stay", stopped.length === 2);
  const asked = {mobs: {list: [{kind: "doctor", friend: true}, {kind: "schoolteacher", friend: false}], remove() {}}};
  check("dismissCrew leaves a crew member who was asked to come along", dismissCrew(asked) === 1);
}
console.log(failed ? `tardis: ${failed} check(s) FAILED` : "tardis: all pass");
process.exit(failed ? 1 : 0);
