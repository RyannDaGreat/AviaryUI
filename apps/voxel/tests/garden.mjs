// Garden: the blocks (railings, hedges and topiary, lattice, edging, flower beds, birdbath, lamp posts), how they join, the shears cycle, their items and
// recipes, and the front garden layout of village houses (no piece on the front path, nothing outside the yard, a gate in the middle of the street side).
// Run: node tests/garden.mjs     Exit code 1 when a check fails.
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM, items, recipes} from "../src/game/items.js";
import {shapeBoxes} from "../src/game/shapes/runtime.js";
import {connectBoxes} from "../src/game/shapes/connect.js";
import {frontGardenPlan, gardenChoice, STYLES, MAX_YARD_ROWS} from "../src/game/garden/front.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const GARDEN_KEYS = ["iron_fence", "iron_fence_white", "hedge", "hedge_ball", "hedge_cone", "hedge_tiered", "trellis", "trellis_ivy", "edging_brick", "edging_stone",
  "flower_bed_pink", "flower_bed_yellow", "flower_bed_blue", "flower_bed_mixed", "birdbath", "lamp_post", "lamp_post_head", "lamp_post_low"];

// ---------- registry: appended last, each with an item, a recipe and a description ----------
check("every garden block exists", GARDEN_KEYS.every(k => ID[k] !== undefined));
/** First block id the garden uses: the registry held this many blocks at release 2.3.7 (source 82e5314a), so every older id stays put. */
const FIRST_GARDEN_ID = 5964;
check("the garden blocks are appended after every id of release 2.3.7", Math.min(...GARDEN_KEYS.map(k => ID[k])) >= FIRST_GARDEN_ID);
check("every garden block has an item that places it", GARDEN_KEYS.every(k => ITEM[k] !== undefined && items[ITEM[k]].block === ID[k]));
check("every garden block has a description", GARDEN_KEYS.every(k => (blocks[ID[k]].desc ?? "").length > 10));
const crafted = new Set(recipes.map(r => r.out));
check("every garden item has a recipe", GARDEN_KEYS.every(k => crafted.has(k)), GARDEN_KEYS.filter(k => !crafted.has(k)).join());

// ---------- joining ----------
const arms = (key, neighbours) => shapeBoxes(blocks[ID[key]], (dx, dy, dz) => dy === 0 ? (neighbours[`${dx},${dz}`] ?? 0) : 0).collide.length;
const E = "1,0", W = "-1,0";
check("a lone iron fence is a post", arms("iron_fence", {}) === 1);
check("an iron fence joins another", arms("iron_fence", {[E]: ID.iron_fence}) === 2);
check("an iron fence joins a stone wall", arms("iron_fence", {[E]: ID.stone_wall}) === 2);
check("an iron fence joins a hedge", arms("iron_fence", {[E]: ID.hedge}) === 2);
check("an iron fence does not join a wooden fence", arms("iron_fence", {[E]: ID.fence}) === 1);
check("a stone wall joins an iron fence", arms("stone_wall", {[E]: ID.iron_fence}) === 2);
check("a hedge joins a trellis", arms("hedge", {[E]: ID.trellis}) === 2);
check("a lone trellis is a whole panel, not a post", connectBoxes("trellis", [false, false, false, false]).visual[0].join() === "0,0,7,16,16,9");
check("an edging run is one low bar", shapeBoxes(blocks[ID.edging_stone], (dx, dy, dz) => dy === 0 && dz === 0 && Math.abs(dx) === 1 ? ID.edging_stone : 0).collide.length === 1);
check("an edging collides 5/16 high (a step) and is not solid", Math.max(...connectBoxes("edging", [true, false, true, false]).collide.map(b => b[4])) === 5 && !blocks[ID.edging_stone].solid);
check("a railing is taller than a jump (26/16)", Math.max(...connectBoxes("iron", [false, true, false, false]).collide.map(b => b[4])) === 26);
const gate = blocks.find(d => d.fenceGate), gateKey = Object.keys(ID).find(k => /^gate_iron:0\.0\.0:0:/.test(k));
check("an iron fence joins the iron gate whose panel runs along the arm", gate && gateKey && arms("iron_fence", {[E]: ID[gateKey], [W]: ID[gateKey]}) === 3, gateKey);

// ---------- shears: hedge -> ball -> cone -> tiers -> hedge ----------
let key = "hedge", seen = [];
for (let i = 0; i < 4; i++) { seen.push(key); key = blocks[ID[key]].trimTo; }
check("trimming a hedge four times comes back to a hedge", key === "hedge" && new Set(seen).size === 4, seen.join(">"));
check("a topiary shape does not take part in joins", ["hedge_ball", "hedge_cone", "hedge_tiered"].every(k => !blocks[ID[k]].connect));

// ---------- light and water ----------
check("a lamp post head and a garden lamp give light", blocks[ID.lamp_post_head].light >= 13 && blocks[ID.lamp_post_low].light >= 13);
check("railings, hedge, lattice and edging hold water", ["iron_fence", "iron_fence_white", "hedge", "trellis", "trellis_ivy", "edging_brick", "edging_stone"].every(k => blocks[ID[k]].wetId !== undefined));

// ---------- the front garden of a house ----------
const cells = p => `${p.u},${p.v}`;
let layouts = 0, bad = [];
for (const style of Object.keys(STYLES)) for (let hw = 1; hw <= 5; hw++) for (let rows = 1; rows <= MAX_YARD_ROWS; rows++) {
  layouts++;
  const {fenced, pieces} = frontGardenPlan({hw, rows, style});
  const where = `${style} hw${hw} rows${rows}`;
  if (new Set(pieces.map(cells)).size !== pieces.length) bad.push(`${where}: two pieces in one cell`);
  if (pieces.some(p => p.v > -1 || p.v < -rows || Math.abs(p.u) > hw + 1)) bad.push(`${where}: a piece outside the yard`);
  if (pieces.some(p => p.u === 0 && !p.gate)) bad.push(`${where}: a piece on the front path`);
  if (pieces.filter(p => p.gate).length !== (fenced ? 1 : 0)) bad.push(`${where}: gate count`);
  if (fenced && pieces.find(p => p.gate).v !== -rows) bad.push(`${where}: the gate is not on the street side`);
  const solidBeside = pieces.filter(p => Math.abs(p.u) === 1 && p.v > -rows && !/^edging/.test(p.key ?? ""));
  if (solidBeside.length) bad.push(`${where}: a solid piece beside the path: ${solidBeside.map(cells).join(" ")}`);
  for (const p of pieces) if (p.key && ID[p.key] === undefined) bad.push(`${where}: no block ${p.key}`);
  for (const p of pieces) if (p.gate && !Object.keys(ID).some(k => k.startsWith(`${p.gate}:`))) bad.push(`${where}: no gate kind ${p.gate}`);
}
check(`${layouts} garden layouts keep the path and the yard clear`, bad.length === 0, bad.slice(0, 4).join("; "));
const shares = Array.from({length: 1000}, (_, i) => gardenChoice(i * 2654435761 >>> 0)), withGarden = shares.filter(Boolean);
check("about 70% of houses get a garden, in all four styles", withGarden.length > 600 && withGarden.length < 800 && new Set(withGarden.map(c => c.style)).size === 4, `${withGarden.length}/1000`);

process.exit(failed ? 1 : 0);
