// Checks the tooltip texts. Usage: node apps/voxel/tests/describe.mjs   (no browser needed)
// Fails when a description is longer than MAX_DESC_WORDS or uses a banned word. Lists items that have no description (they show only their name).
import {items, recipes} from "../src/game/items.js";
import {itemDesc, tipFor, usedInLine, madeAtLine} from "../src/game/describe.js";
import {MAX_DESC_WORDS, CREATURE_NOTES} from "../src/game/descriptions.js";
import {KINDS} from "../src/game/mobs.js";
import fs from "node:fs";

const BANNED = fs.readFileSync(new URL("../../../agents/ai_words.txt", import.meta.url), "utf8").split("\n").filter(l => l.trim() && !l.startsWith("#") && !l.includes(".*"));
const banned = new RegExp(`\\b(${BANNED.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\w*").join("|")})`, "i");

let failed = 0;
const missing = [];
const seen = new Map();
for (const it of items.slice(1)) {
  const text = itemDesc(it.id);
  if (!text) { missing.push(it.key); continue; }
  const words = text.split(/\s+/).length;
  if (words > MAX_DESC_WORDS) { failed++; console.log("FAIL too long", it.key, words, text); }
  if (banned.test(text)) { failed++; console.log("FAIL banned word", it.key, text); }
  if (text.length < 8) { failed++; console.log("FAIL too short", it.key, text); }
  if (text.toLowerCase() === it.name.toLowerCase()) { failed++; console.log("FAIL repeats the name", it.key); }
  if (!seen.has(text)) seen.set(text, []);
  seen.get(text).push(it.key);
}
const shared = [...seen].filter(([, keys]) => keys.length > 4);
console.log(`items ${items.length - 1}, recipes ${recipes.length}, described ${items.length - 1 - missing.length}, without description ${missing.length}`);
if (missing.length) console.log("no description:", missing.join(" "));
for (const [text, keys] of shared) console.log(`shared by ${keys.length}:`, text, `(${keys.slice(0, 4).join(", ")}...)`);

// Field Guide lines (descriptions.js CREATURE_NOTES, or a kind's own `note`): the same rules; kinds with neither are listed
const unnoted = [];
for (const [kind, def] of Object.entries(KINDS)) {
  const text = CREATURE_NOTES[kind] ?? def.note;
  if (!text) { unnoted.push(kind); continue; }
  if (text.split(/\s+/).length > MAX_DESC_WORDS) { failed++; console.log("FAIL creature note too long", kind, text); }
  if (banned.test(text)) { failed++; console.log("FAIL banned word in creature note", kind, text); }
}
for (const kind of Object.keys(CREATURE_NOTES)) if (!KINDS[kind]) { failed++; console.log("FAIL creature note for a kind that does not exist:", kind); }
console.log(`creatures ${Object.keys(KINDS).length}, with a Field Guide line ${Object.keys(KINDS).length - unnoted.length}`);
if (unnoted.length) console.log("no Field Guide line:", unnoted.join(" "));

const eq = (a, b, label) => { if (a !== b) { failed++; console.log("FAIL", label, JSON.stringify(a), "!=", JSON.stringify(b)); } };
eq(usedInLine(["A", "B", "C", "D", "E"]), "Used in: A, B, C, +2 more", "usedInLine");
eq(usedInLine([]), "", "usedInLine empty");
eq(madeAtLine(["hand"], s => s), "Made by hand", "madeAtLine hand");
eq(madeAtLine(["bench"], s => s), "Made at: bench", "madeAtLine bench");
const torch = tipFor(items.findIndex(it => it?.key === "torch"));
eq(torch.name, "Torch", "tip name");
eq(torch.madeAt, "Made by hand", "torch made at");
eq(torch.durability, "", "torch has no durability line");
eq(tipFor(items.findIndex(it => it?.key === "buzz_smg")).durability, "Durability: 600", "Buzz Gun durability line");
console.log(failed ? `${failed} failed` : "describe: ok");
process.exit(failed ? 1 : 0);
