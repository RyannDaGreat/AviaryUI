// Saved ids never move: saves and worker messages store block and item ids raw (registry positions), so a block or item registered in
// the middle of blocks.js / items.js renumbers everything after it and corrupts every existing save. This checks every key in
// tests/fixtures/registry_ids.json still has its id; new keys may only follow the recorded ones (appended last).
// Run: node tests/registry_ids.mjs [--update]     Exit code 1 when an id moved.
//   --update: appends the keys registered after the recorded ones to the fixture (never rewrites a recorded id); run it after adding blocks.
import fs from "fs";
import path from "path";
import {fileURLToPath} from "url";
import {blocks} from "../src/game/blocks.js";
import "../src/game/summon/register.js"; // the spawn eggs are the last items (summon/register.js)
import {items} from "../src/game/items.js";

const FIXTURE = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures", "registry_ids.json");
const now = {blocks: blocks.map(b => b.key), items: items.map(i => i?.key ?? null)};
const saved = JSON.parse(fs.readFileSync(FIXTURE, "utf8"));

/**
 * Pure function. The recorded keys whose id is not the same in the current registry.
 *
 * @param {Array<string|null>} recorded - keys by id as recorded
 * @param {Array<string|null>} current - keys by id now
 * @returns {Array<{key: string|null, was: number, now: number}>} now is -1 for a key that is gone
 *
 * @example moved(["air", "stone"], ["air", "stone", "dirt"]) // [] (dirt was appended)
 * @example moved(["air", "stone"], ["air", "dirt", "stone"]) // [{key: "stone", was: 1, now: 2}]
 */
function moved(recorded, current) {
  return recorded.flatMap((key, id) => current[id] === key ? [] : [{key, was: id, now: current.indexOf(key)}]);
}

let failed = false;
for (const kind of ["blocks", "items"]) {
  const bad = moved(saved[kind], now[kind]), added = now[kind].length - saved[kind].length;
  if (bad.length) {
    failed = true;
    console.log(`FAIL ${kind}: ${bad.length} recorded ids moved; first: ${bad.slice(0, 5).map(m => `${m.key} ${m.was} -> ${m.now}`).join(", ")}`);
    console.log(`     register new ${kind} last in ${kind === "blocks" ? "blocks.js" : "items.js"}, after every existing call`);
  } else console.log(`ok   ${kind}: ${saved[kind].length} recorded ids in place, ${added} appended after them`);
}
if (process.argv.includes("--update")) {
  if (failed) { console.log("not updating the fixture while recorded ids moved"); process.exit(1); }
  fs.writeFileSync(FIXTURE, JSON.stringify(now) + "\n");
  console.log(`fixture now records ${now.blocks.length} blocks and ${now.items.length} items`);
}
process.exit(failed ? 1 : 0);
