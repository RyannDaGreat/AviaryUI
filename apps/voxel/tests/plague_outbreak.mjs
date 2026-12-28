// Outbreaks: how rare they are, the quarantine search, and a running outbreak played on fake creatures (warning, patients, quarantine, end, reward). No browser.
// Usage: node apps/voxel/tests/plague_outbreak.mjs   (exit code 1 when a check fails)
import {ID} from "../src/game/blocks.js";
import {outbreakOn, compass, enclosed, ONE_IN, PATIENTS, PATIENT_GEN, MIN_GNOMES, COINS_CURED, COINS_CONTAINED, ENCLOSURE_CELLS} from "../src/game/plague/outbreakrules.js";
import {Outbreak} from "../src/game/plague/outbreak.js";
import {plagueState} from "../src/game/plague/infection.js";
import {createTerrain} from "../src/game/terrain.js";
import {planAt} from "../src/game/structures.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/* ---------- pure rules ---------- */
check("the origin keeps its peace", [0, 1, 2, 3, 4, 5].every(d => !outbreakOn("s", 0, 0, d) && !outbreakOn("s", 200, -200, d)));
{
  let n = 0; const total = 6000;
  for (let d = 0; d < total; d++) if (outbreakOn("s", 900, 900, d)) n++;
  check(`about one village-day in ${ONE_IN} has an outbreak`, Math.abs(n / total - 1 / ONE_IN) < 0.01, `${n} of ${total}`);
}
check("the same village and day always give the same answer", outbreakOn("s", 900, 900, 17) === outbreakOn("s", 900, 900, 17));
check("compass: north is -z, east is +x", compass(0, -50) === "north" && compass(50, 0) === "east" && compass(0, 50) === "south" && compass(-40, -40) === "north west");
{
  const floor = (x, y, z) => y < 0;
  const ring = h => (x, y, z) => floor(x, y, z) ? 1 : (Math.abs(x) === 2 || Math.abs(z) === 2) && y < h ? 2 : 0;
  check("a ring of barricades two high shuts a patient in", JSON.stringify(enclosed(ring(2), [0, 0, 0])) === JSON.stringify({shut: true, barricade: true}));
  check("a ring one high does not (a mob steps up)", !enclosed(ring(1), [0, 0, 0]).shut);
  check("an open field is not shut", !enclosed((x, y, z) => y < 0 ? 1 : 0, [0, 0, 0]).shut);
  check("a ring of stone shuts but has no barricade, so it does not count", (r => r.shut && !r.barricade)(enclosed((x, y, z) => y < 0 || ((Math.abs(x) === 2 || Math.abs(z) === 2) && y < 2) ? 1 : 0, [0, 0, 0])));
  check("a ring with a gap is not shut", !enclosed((x, y, z) => ring(2)(x, y, z) && !(x === 2 && z === 0 && y < 2) ? ring(2)(x, y, z) : (x === 2 && z === 0 ? (y < 0 ? 1 : 0) : ring(2)(x, y, z)), [0, 0, 0]).shut);
  check("a big pen is open: the search is bounded", !enclosed((x, y, z) => y < 0 ? 1 : (Math.abs(x) === 30 || Math.abs(z) === 30) && y < 2 ? 2 : 0, [0, 0, 0]).shut && ENCLOSURE_CELLS < 60 * 60);
  check("a pit with a floor 4 down beside it is open (a fall too deep to count as a wall)", !enclosed((x, y, z) => x > 0 ? (y < -5 ? 1 : 0) : y < 0 ? 1 : 0, [0, 0, 0]).shut);
}

/* ---------- a running outbreak on fake creatures in a real village ---------- */
const terrain = createTerrain("penguin");
let plan = null, day = 0;
search: for (let iz = -40; iz < 40; iz++) for (let ix = -40; ix < 40; ix++) {
  const p = planAt(terrain, "village", ix, iz);
  if (!p || p.fallen) continue;
  for (let d = 0; d < 200; d++) if (outbreakOn(terrain.seed, p.centre[0], p.centre[1], d)) { plan = p; day = d; break search; }
}
check("the real planner has a village with an outbreak on some day", plan !== null, plan ? `${plan.centre} day ${day}` : "");
if (plan) {
  const [cx, cz] = plan.centre, [x0, z0, x1, z1] = plan.rect;
  const said = [], drops = [], blocksAt = new Map();
  const mkGnome = (i, extra = {}) => ({kind: "gnome", def: {}, removed: false, soldier: false, shop: null, body: {x: cx + (i % 4) * 2, y: 10, z: cz + Math.floor(i / 4) * 2}, plague: null, curing: null, was: null, immuneUntil: 0, ...extra});
  const mobs = {list: Array.from({length: 9}, (_, i) => mkGnome(i)), time: 0, cures: 0};
  plagueState(mobs);
  const g = {
    world: {terrain, getBlock: (x, y, z) => blocksAt.get(`${x},${y},${z}`) ?? (y < 10 ? ID.stone : 0)},
    space: {inSpace: false}, sundries: {days: day}, mobs, player: {body: {x: cx - 30, y: 10, z: cz}, mode: "survival", dead: false},
    say: t => said.push(t), drop: (key, n) => drops.push([key, n]),
  };
  const ob = new Outbreak(g);
  ob.enabled = () => true;
  ob.update(10);
  check("the player near the village is warned, with the direction", said.length === 1 && /to the east/.test(said[0]) && /Quarantine Barricades/.test(said[0]), said[0]);
  const sick = mobs.list.filter(m => m.plague);
  check(`${PATIENTS} gnomes are sick, of generation ${PATIENT_GEN}, with a long timer`, sick.length === PATIENTS && sick.every(m => m.plague.gen === PATIENT_GEN && m.plague.total >= 200 && m.outbreak), sick.length);
  ob.update(10); ob.update(10);
  check("no second outbreak starts while one runs, and the same one never starts twice", said.length === 1 && mobs.list.filter(m => m.plague).length === PATIENTS);
  ob.update(1);
  check("it runs while patients are sick and in the open", ob.running !== null && said.length === 1);
  /* cure two, barricade the third */
  const [a, b, c] = sick;
  a.plague = null; b.plague = null; mobs.cures = 2;
  for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) if (Math.max(Math.abs(x), Math.abs(z)) === 2) for (const y of [10, 11]) blocksAt.set(`${Math.floor(c.body.x) + x},${y},${Math.floor(c.body.z) + z}`, ID.pl_barricade);
  ob.update(1);
  check("when the sick are cured or held in by a barricade the outbreak ends", ob.running === null && /thanks/.test(said.at(-1)), said.at(-1));
  check("the reward is coins for each cured and each contained", drops.length === 1 && drops[0][0] === "gnome_coin" && drops[0][1] === 2 * COINS_CURED + COINS_CONTAINED, JSON.stringify(drops));
  /* a far player forgets it */
  const g2 = {...g, mobs: {...mobs, list: Array.from({length: 9}, (_, i) => mkGnome(i)), plagued: new Set(), cures: 0}, sundries: {days: day}, say: t => said.push(t)};
  const ob2 = new Outbreak(g2); ob2.enabled = () => true;
  ob2.update(10);
  check("a second world's outbreak starts on its own gnomes", ob2.running !== null);
  g2.player.body.x = cx + 1000; ob2.update(2);
  check("walking far away forgets the outbreak", ob2.running === null);
  /* a village without enough gnomes has none yet */
  const g3 = {...g, mobs: {...mobs, list: Array.from({length: MIN_GNOMES - 1}, (_, i) => mkGnome(i)), plagued: new Set()}, sundries: {days: day}};
  const ob3 = new Outbreak(g3); ob3.enabled = () => true; ob3.update(10);
  check("a village with too few gnomes about starts nothing (yet)", ob3.running === null && mobs.list.length === 9);
  /* no outbreak on a quiet day */
  const quiet = (() => { for (let d = 0; ; d++) if (!outbreakOn(terrain.seed, cx, cz, d)) return d; })();
  const g4 = {...g, mobs: {...mobs, list: Array.from({length: 9}, (_, i) => mkGnome(i)), plagued: new Set()}, sundries: {days: quiet}};
  const ob4 = new Outbreak(g4); ob4.enabled = () => true; ob4.update(10);
  check("a quiet day has no outbreak", ob4.running === null);
}

console.log(failed ? `${failed} failed` : "plague outbreak: ok");
process.exit(failed ? 1 : 0);
