// What there is to find in the Backrooms (liminal/survey/): every level has a reel box, a safe room and a stray note (the Yellow Rooms also the Way Out door), each standing on a
// floor a player can walk to from the arrival; the five reel notes form one story in order; the reel boxes always hold the reel; the door opens only with all five reels and
// gives its reward; the notebook keeps the count and the day. Run: node tests/backrooms_finds.mjs     Exit code 1 on any failure.
import "../src/game/summon/register.js"; // the late items (Amber Water, the reels) exist only after this
import {createAgeTerrain} from "../src/game/ages/terrainAge.js";
import {blocks, ID} from "../src/game/blocks.js";
import {ITEM, items} from "../src/game/items.js";
import {CS, colIndex} from "../src/game/constants.js";
import {ERA_BACKROOMS, ERA_STORMS} from "../src/game/world/era.js";
import {LIMINAL_AGES} from "../src/game/liminal/catalog.js";
import {explore} from "../src/game/liminal/novelty.js";
import {siteBlocks, MIN_FROM_ARRIVAL, SITE_GAP} from "../src/game/liminal/survey/sites.js";
import {REEL_NOTES, ARC_ORDER, REELS_NEEDED, scrapNote, WAY_OUT_ENTRY} from "../src/game/liminal/survey/story.js";
import {lootFor, TABLES} from "../src/game/loot.js";
import {SURVEY_TABLES} from "../src/game/liminal/survey/loot.js";
import {useSurveyDoor, REWARD} from "../src/game/liminal/survey/door.js";
import {Inventory} from "../src/game/inventory.js";
import {Notebook} from "../src/game/liminal/guide/notebook.js";
import {LEVEL_IDS} from "../src/game/liminal/guide/levels.js";
import {allows} from "../src/game/universe/profiles.js";
import {iconPixels} from "../src/game/icons.js";

let failed = 0;
const check = (ok, what) => { console.log(ok ? "ok  " : "FAIL", what); if (!ok) failed++; };
const BASE = "penguin";

/* ---- the story ---- */
check(REELS_NEEDED === LEVEL_IDS.length && Object.keys(REEL_NOTES).sort().join() === [...LEVEL_IDS].sort().join(), `one reel note for each of the ${LEVEL_IDS.length} levels`);
check(ARC_ORDER.length === REELS_NEEDED && new Set(ARC_ORDER).size === REELS_NEEDED && ARC_ORDER.every(id => REEL_NOTES[id]), "the arc visits every level once");
const WORDS = ["one", "two", "three", "four", "five"];
check(ARC_ORDER.every((id, i) => REEL_NOTES[id].text.toLowerCase().includes(`reel ${WORDS[i]}`) || (i === ARC_ORDER.length - 1 && REEL_NOTES[id].text.includes("last reel"))), "each note names its reel, in order: reel one to reel five");
check(ARC_ORDER.every((id, i) => /day \d+/i.test(REEL_NOTES[id].title) && (i === 0 || +REEL_NOTES[id].title.match(/\d+/)[0] > +REEL_NOTES[ARC_ORDER[i - 1]].title.match(/\d+/)[0])), "the days of the notes rise: they read as one log");
check(/white door/.test(REEL_NOTES.yellowrooms.text) && /white door/.test(REEL_NOTES.hotel.text), "the first and the last note both name the white door");
check(LEVEL_IDS.every(id => scrapNote(id).text.length > 30), "every level has a stray scrap that says a way out");

/* ---- items, loot ---- */
{ // tests/icons.mjs sees only the items of items.js: a late item with no icon painter stops the game loading ("no food picture"), so draw ours here
  const ICON_CELL = 32, ALPHA = 3, STRIDE = 4, mine = ["wanderers_notebook", "amber_water", "reel_fragment", "survey_medal"];
  const drawn = mine.map(k => { try { return iconPixels(items[ITEM[k]], ICON_CELL).some((v, i) => i % STRIDE === ALPHA && v > 0); } catch (e) { console.log("  ", k, e.message); return false; } });
  check(drawn.every(Boolean), "the notebook, Amber Water, the reel and the medal each draw an icon");
}
check(["amber_water", "reel_fragment", "survey_medal"].every(k => items[ITEM[k]]), "Amber Water, the Survey Reel and the Surveyor's Medal are items");
check(items[ITEM.amber_water].kind === "food" && items[ITEM.amber_water].hunger > 0, "Amber Water can be drunk and feeds");
for (const t of Object.keys(SURVEY_TABLES)) check(!!TABLES[t], `loot table ${t} exists`);
{
  let all = true;
  for (let i = 0; i < 60; i++) all &&= lootFor("x", i * 5, 40, i * 3, "backrooms_reel").some(s => s && items[s.id].key === "reel_fragment");
  check(all, "a reel box always holds the reel (60 boxes)");
  let any = false;
  for (let i = 0; i < 60; i++) any ||= lootFor("x", i * 5, 40, i * 3, "backrooms_outpost").some(s => s && items[s.id].key === "amber_water");
  check(any, "a safe room's chest holds Amber Water at times");
  check(LEVEL_IDS.every(id => allows(id === "yellowrooms" ? "yellowrooms" : id, "loot:backrooms_reel") && allows(id, "loot:backrooms_outpost")), "every Backrooms level's profile holds the survey's loot");
}

/* ---- sites, per level ---- */
const doorSeen = [];
for (const age of LIMINAL_AGES) {
  const t = createAgeTerrain(`age:${age.id}:${BASE}`, ERA_BACKROOMS), cols = new Map();
  const blockAt = (x, y, z) => { const cx = Math.floor(x / CS), cz = Math.floor(z / CS), k = cx + "," + cz; if (!cols.has(k)) cols.set(k, t.generateColumn(cx, cz).blocks); const c = cols.get(k); return y < 0 || y >= c.length / (CS * CS) ? 0 : c[colIndex(((x % CS) + CS) % CS, y, ((z % CS) + CS) % CS)]; };
  const sites = t.liminal.sites(), kinds = sites.map(s => s.kind);
  check(["reel", "outpost", "scrap"].every(k => kinds.includes(k)) && sites.filter(s => s.kind !== "door").length >= 3, `${age.id}: a reel box, a safe room and a scrap (${kinds.join(", ")})`);
  check(age.id === "yellowrooms" ? kinds.includes("door") : !kinds.includes("door"), `${age.id}: the Way Out door ${age.id === "yellowrooms" ? "is" : "is not"} here`);
  const [sx, sy, sz] = age.spawn, reachable = new Set(explore(blockAt, {x: Math.floor(sx), y: Math.floor(sy), z: Math.floor(sz)}).map(c => c.x + "," + c.y + "," + c.z));
  const placed = sites.every(s => siteBlocks(s).every(([x, y, z, key]) => blockAt(x, y, z) === ID[key]));
  check(placed, `${age.id}: every block of every site is in the generated level`);
  const grounded = sites.every(s => { const f = blocks[blockAt(s.x, s.y - 1, s.z)]; return f && f.solid && blockAt(s.x, s.y + 1, s.z) !== 0 === (s.kind === "door"); });
  check(grounded, `${age.id}: each site stands on solid floor (and only the door is two blocks tall)`);
  const walkable = sites.every(s => [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1], [2, 0], [-2, 0], [0, 2], [0, -2]].some(([dx, dz]) => ["", "+", "-"].some(d => reachable.has(`${s.x + dx},${s.y + (d === "+" ? 1 : d === "-" ? -1 : 0)},${s.z + dz}`))));
  check(walkable, `${age.id}: a player can walk up to every site from the arrival`);
  check(sites.every(s => Math.hypot(s.x - sx, s.z - sz) >= MIN_FROM_ARRIVAL) && sites.every((s, i) => sites.every((o, j) => i === j || Math.hypot(s.x - o.x, s.z - o.z) >= SITE_GAP)), `${age.id}: sites are away from the arrival and from each other`);
  const reel = sites.find(s => s.kind === "reel"), note = siteBlocks(reel).find(b => b[3] === "story_note");
  check(t.liminal.finds.noteAt(note[0], note[1], note[2])?.title === REEL_NOTES[age.id].title, `${age.id}: the note at the reel box is the level's reel note`);
  const chest = sites.filter(s => s.kind === "reel" || s.kind === "outpost");
  check(chest.every(s => t.liminal.finds.tableAt(s.x, s.z) === (s.kind === "reel" ? "backrooms_reel" : "backrooms_outpost")) && t.liminal.finds.tableAt(sx, sz) === null, `${age.id}: the chests name their tables by position, and nothing else does`);
  if (kinds.includes("door")) doorSeen.push(t);
}
{
  const old = createAgeTerrain(`age:yellowrooms:${BASE}`, ERA_STORMS);
  check(!old.liminal.finds, "a world from before ERA_BACKROOMS has none of it");
}

/* ---- the door ---- */
{
  const t = doorSeen[0], door = t.liminal.finds.doorAt(), edits = [], said = [], drops = [];
  const nb = new Notebook(), inventory = new Inventory(), g = {inventory, world: {terrain: t}, sim: {set: (x, y, z, id) => edits.push([x, y, z, id])}, drops: {spawn: (s, p) => drops.push(s)}, ages: {notebook: nb}, sundries: {days: 4}, say: m => said.push(m), sound: () => {}};
  check(useSurveyDoor(g, {x: door.x, y: door.y, z: door.z}) === true && edits.length === 0 && /0 of 5/.test(said.at(-1)), "with no reel the door stays shut and says how many are held");
  inventory.add(ITEM.reel_fragment, 4);
  useSurveyDoor(g, {x: door.x, y: door.y, z: door.z});
  check(edits.length === 0 && /4 of 5/.test(said.at(-1)) && inventory.count("reel_fragment") === 4, "with four reels it stays shut and takes nothing");
  inventory.add(ITEM.reel_fragment, 1);
  useSurveyDoor(g, {x: door.x, y: door.y, z: door.z});
  check(edits.length === 2 && edits.every(e => e[3] === ID.lim_way_out && e[0] === door.x && e[2] === door.z), "with five reels the door becomes the white light, two blocks tall");
  check(inventory.count("reel_fragment") === 0 && REWARD.every(([k, n]) => inventory.count(k) === n), "the reels are taken and the reward given: a medal and Amber Water");
  check(nb.wayOut === 4 && nb.toJSON().wayOut === 4 && new Notebook(JSON.parse(JSON.stringify(nb.toJSON()))).wayOut === 4 && WAY_OUT_ENTRY.text.length > 60, "the notebook has the day and a Field Guide entry for it, and keeps both through a save");
  nb.holdReels(3); nb.holdReels(2);
  check(nb.reels === 3 && new Notebook(nb.toJSON()).reels === 3, "the notebook keeps the most reels held, through a save");
  check(blocks[ID.lim_way_out].liminal === "out", "the white light is the block that leaves the level");
}

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
