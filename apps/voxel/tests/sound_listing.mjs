// The sound listing (tools/sound_listing.mjs, src/sounds/): without a browser.
//  1. Doctests: every `@example expression // expected` of the listing tool and of the page's helper modules runs and matches.
//  2. Coverage: every registered sound appears in the listing exactly once; every group of SFX_GROUPS has rows; clip rows equal the line table.
//  3. The scanner: a template call matches `dig_stone`, a literal call is found, a registration line is not a trigger, and no hit in the
//     real listing is a registration.
// Prints the share of sounds with a call site (not a pass or fail check).
// Run: node tests/sound_listing.mjs     Exit code 1 when a check fails.
import {readFileSync} from "node:fs";
import {deepStrictEqual} from "node:assert";
import {fileURLToPath, pathToFileURL} from "node:url";
import {dirname, join} from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FILES = ["tools/sound_listing.mjs", "src/sounds/view.js", "src/sounds/marks.js"];
const listingTool = await import(pathToFileURL(join(ROOT, FILES[0])).href);
const {scanFile, isRegistration, buildListing, templatePattern, NO_CALL_SITE} = listingTool;
const {SFX, loadSfxLibrary} = await import(pathToFileURL(join(ROOT, "src/game/audio.js")).href);
const {SFX_GROUPS} = await loadSfxLibrary();
const {lineTable} = await import(pathToFileURL(join(ROOT, "src/game/testlab/voice_lines.js")).href);

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

/** Query. The `@example expression // expected` pairs of a source file (the last ` // ` splits them). */
const examplesOf = text => [...text.matchAll(/@example\s+(.+)\s+\/\/\s+(.+)$/gm)].map(m => ({expression: m[1], expected: m[2]}));

// marks.js examples run a failing storage on purpose: loadMarks and saveMarks report it with console.error, counted here instead of printed
const realError = console.error;
let expectedErrors = 0;
console.error = () => { expectedErrors++; };
for (const file of FILES) {
  const text = readFileSync(join(ROOT, file), "utf8"), scope = await import(pathToFileURL(join(ROOT, file)).href);
  const names = Object.keys(scope), values = Object.values(scope);
  let wrong = 0;
  const examples = examplesOf(text);
  for (const {expression, expected} of examples) {
    try {
      const run = source => new Function(...names, `return (${source});`)(...values);
      deepStrictEqual(run(expression), run(expected));
    } catch (err) {
      wrong++;
      console.log(`     ${file}: ${expression}  expected ${expected}  (${err.message.split("\n")[0]})`);
    }
  }
  check(`doctests of ${file}: ${examples.length} examples`, wrong === 0 && examples.length > 0, wrong ? `${wrong} wrong` : "");
}

console.error = realError;
console.log(`info the doctests of marks.js reported ${expectedErrors} storage errors on purpose`);
const listing = await buildListing();
const registered = Object.keys(SFX), rows = new Map();
for (const s of listing.sounds) rows.set(s.name, (rows.get(s.name) ?? 0) + 1);
check(`every registered name appears once (${registered.length} registered, ${listing.sounds.length} rows)`, registered.length === listing.sounds.length && registered.every(n => rows.get(n) === 1));

const groupOfName = new Map(listing.sounds.map(s => [s.name, s.group]));
const emptyGroups = Object.entries(SFX_GROUPS).filter(([group, names]) => !names.some(n => groupOfName.get(n) === group)).map(([group]) => group);
check(`every group of SFX_GROUPS has rows (${Object.keys(SFX_GROUPS).length} groups)`, emptyGroups.length === 0, emptyGroups.join(" "));
check("every row has a group and a source", listing.sounds.every(s => s.group && ["recorded", "layered", "synthesized"].includes(s.source)));

const dig = scanFile("a.js", "function dig(m) {\n  g.sound(`dig_${m}`, 1, 2, 3);\n}", new Set(["dig_stone", "dig_dirt", "break_stone"]));
check("a template call `dig_${m}` matches dig_stone and dig_dirt, not break_stone", dig.map(h => h.name).sort().join() === "dig_dirt,dig_stone" && dig.every(h => h.kind === "template" && h.fn === "dig" && h.line === 2));
check("a template with almost no fixed text matches nothing", templatePattern("${a}_${b}") === null);
const literal = scanFile("a.js", 'class A {\n  use() {\n    this.g.sound("bell_ring", x, y, z);\n  }\n}', new Set(["bell_ring"]));
check("a literal call is found with its file, line, function and source line", literal.length === 1 && literal[0].kind === "call" && literal[0].line === 3 && literal[0].fn === "use" && literal[0].text === 'this.g.sound("bell_ring", x, y, z);');
check("a registration line is not a trigger", scanFile("a.js", 'sfx("bell_ring", v => tone(v, {f: 440}), 0.2);\ngroup("bell_ring", run);', new Set(["bell_ring"])).length === 0 && isRegistration('  sfx("bell_ring", v => 1);', "bell_ring"));
check("a name in a comment is not a trigger", scanFile("a.js", '// g.sound("bell_ring")\n/**\n * "bell_ring" plays here\n */\nlet x; // "bell_ring"', new Set(["bell_ring"])).length === 0);
check("a name quoted in a data table is a data hit", scanFile("a.js", 'const T = {open: "bell_ring"};', new Set(["bell_ring"]))[0]?.kind === "data");

const stone = listing.sounds.find(s => s.name === "dig_stone");
check("the real dig_stone has a template hit from a dig_${...} call", stone.hits.some(h => h.kind === "template" && /dig_\$\{/.test(h.text)), `${stone.hits.length} hits`);
const registrationHits = listing.sounds.flatMap(s => s.hits.filter(h => isRegistration(h.text, s.name)).map(h => `${s.name} ${h.file}:${h.line}`));
check("no hit of the real listing is a registration line", registrationHits.length === 0, registrationHits.slice(0, 5).join(" | "));
const missing = listing.sounds.filter(s => !s.hits.length);
check(`a name without a hit says so (${NO_CALL_SITE})`, missing.length > 0 && missing.every(s => s.hits.length === 0));

const table = lineTable();
check(`clip rows equal the line table (${table.length})`, listing.clips.length === table.length && table.every((c, i) => listing.clips[i].id === c.id && listing.clips[i].url.endsWith(`${c.id}.ogg`)));
check("every clip has a context and a length", listing.clips.every(c => c.context && c.seconds > 0));

const {summary} = listing;
console.log(`info ${summary.withCallSite} of ${summary.sounds} sounds (${(100 * summary.withCallSite / summary.sounds).toFixed(1)}%) have at least one call site; ${summary.withCallOrTemplate} of them a direct call or a name pattern; ${summary.withoutCallSite} have none; ${summary.clips} voice clips`);
console.log(failed ? `${failed} check(s) FAILED` : "all sound listing checks passed");
process.exit(failed ? 1 : 0);
