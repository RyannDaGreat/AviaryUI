// STANDING TEST: every person's bed, table, work stand(s) and evening spot are reachable from their bed on the real blocks with the game's own doors (no town run: about a minute per town).
// Prints the failures grouped by OWNER (house, workshop layout, work site, evening kit, wall or terrain), then one line per failure.
// Run: node tests/frontier_match_reach.mjs [--town N] [--sim v7] [--list]     (no --town: all towns in parallel; --list: one line per failure; --strict: exit 1 when anything fails, off until the owners have fixed theirs)
import {spawn} from "node:child_process";
import {fileURLToPath} from "node:url";
import {makeSim, makeHeadTown} from "../src/game/frontier/match/headtown.js";
import {checkPerson, kindOf, ownerOf} from "../src/game/frontier/match/reach.js";
import {blocks} from "../src/game/blocks.js";

const arg = (name, fallback) => { const i = process.argv.indexOf("--" + name); return i < 0 ? fallback : process.argv[i + 1]; };
const simId = arg("sim", "v7"), only = Number(arg("town", -1)), list = process.argv.includes("--list"), strict = process.argv.includes("--strict");
const here = fileURLToPath(import.meta.url);

if (kindOf("is asleep", false) !== "bed" || kindOf("rests by the tool rack", true) !== "work" || kindOf("is walking", false) !== null || ownerOf("work", "smith", true, true) !== "workshop layout (spot inside a block)") { console.log("FAIL reach.js helpers"); process.exit(1); }

if (only >= 0) {
  const head = makeHeadTown({simId, townId: only, work: true}), nameOf = id => blocks[id]?.key;
  const results = head.entries.map(e => checkPerson(head, e, nameOf)), failures = results.flatMap(r => r.failures.map(f => ({...f, person: r.person, job: r.job})));
  const byOwner = {};
  for (const f of failures) byOwner[f.owner] = (byOwner[f.owner] ?? 0) + 1;
  console.log(`REACH town ${only} ${head.town.name}: ${results.length} people, ${results.reduce((s, r) => s + r.spots, 0)} spots checked, ${failures.length} failures (${new Set(failures.map(f => f.person)).size} people); by owner ${JSON.stringify(byOwner)}`);
  if (list) for (const f of failures) console.log(`  ${f.owner} | ${f.person} (${f.job}) | ${f.kind}: ${f.doing} | spot ${f.spot} | ${f.block ? "inside " + f.block : f.owner.includes("under the spot") ? "nothing to rest on" : "route ends " + f.away + " blocks short"}`);
  process.exitCode = strict && failures.length ? 1 : 0;
} else {
  const ids = makeSim(simId).sim.snapshot().towns.map(t => t.id);
  const texts = await Promise.all(ids.map(id => new Promise(done => {
    const out = [], child = spawn(process.execPath, [here, "--town", String(id), "--sim", simId, ...(list ? ["--list"] : []), ...(strict ? ["--strict"] : [])], {stdio: ["ignore", "pipe", "inherit"]});
    child.stdout.on("data", d => out.push(d)); child.on("exit", code => done({code, text: Buffer.concat(out).toString()}));
  })));
  const total = {};
  for (const {text} of texts) { process.stdout.write(text); const m = /by owner (\{.*\})/.exec(text); if (m) for (const [k, v] of Object.entries(JSON.parse(m[1]))) total[k] = (total[k] ?? 0) + v; }
  console.log("ALL TOWNS failures by owner:", JSON.stringify(total));
  process.exitCode = texts.some(t => t.code) ? 1 : 0; // a town run only exits non-zero with --strict failures or a crash
}
