// The sound listing: every sound effect and every recorded SADOS voice clip of the game, with where the game plays it.
//
//   node tools/sound_listing.mjs            a plain text table
//   node tools/sound_listing.mjs --json     the same as JSON ({sounds, clips, summary})
//   node tools/sound_listing.mjs --group=ui show one group only (text mode)
//
// The vite plugin in vite.config.js calls `buildListing()` at build and dev start (virtual module `virtual:sound-listing`) for the page
// sounds.html, so the page is never stale. The trigger contexts come from a static scan of src/ (.js and .svelte), not from running the game:
//   - a call with the name as a literal first argument: g.sound("dig_stone", ...), this.sound(, hooks.sound(, audio.play( ...   (kind "call")
//   - a call with a template literal: g.sound(`dig_${material}`, ...); it is matched to every registered name of that shape   (kind "template")
//   - the name quoted anywhere else outside a registration line: a data table, an array, another function's argument      (kind "data")
// A line that registers the name (sfx("name", ...), group("name", ...)) is not a trigger. A scan cannot see names built at run time in
// other ways, so a name with no hit may still be played ("no call site found").
import {readFileSync, readdirSync} from "node:fs";
import {join, relative, dirname} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";

const APP_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC_DIR = join(APP_ROOT, "src");
const SOURCE_FILE = /\.(js|svelte)$/;

/** Callee names that register a sound; a line that registers the name does not count as a trigger. */
const REGISTRARS = ["sfx", "group", "register", "alias"];
/** Files that list names without playing them: the recorded atlas table (generated) and the level corrections. */
const NON_TRIGGER_FILES = [/game\/sfx\/samples\//, /game\/sfx\/trims\.js$/];
/**
 * A template needs at least this many fixed characters or its pattern matches nearly every name (`${a}_${b}` is "_" and matches all).
 * Hard reason: a hit on every sound says nothing.
 */
const MIN_TEMPLATE_LITERAL = 3;
/** Markers in a sound's `run` source that tell it plays recorded parts (layers) mixed with a synthesized fallback. */
const LAYER_MARKERS = /layerReady|playLayer|playHybrid|playShot|playEating/;
/** Shown for a name with no hit. */
export const NO_CALL_SITE = "no call site found (data driven, or unused)";
/** Group of a name that no `SFX_GROUPS` list holds and no prefix places: it is registered by a system file directly (audio.js, ages, farm...). */
export const UNGROUPED = "misc";
/** Name prefix -> group, for the sounds registered by a system file outside `SFX_GROUPS` (bestiary, underground, low tide...). */
const PREFIX_GROUPS = {
  bst: "bestiary", ug: "underground", ta: "tank arena", lt: "low tide", foe: "enemy", mob: "mob", buddy: "buddy", moon: "moon", bird: "bird",
  giant: "giant", cheesebot: "cheese robot", farm: "farm", craft: "craft", eat: "eat and drink", hurt: "player body", land: "player body", splash: "water", rain: "weather",
  ars: "arsenal", mil: "military", water: "water", drip: "water", mirror: "mirror", radiation: "space", snowball: "throwables", harp: "music box",
};

/**
 * Pure function. The group of a sound: its `SFX_GROUPS` list, else the group of its name prefix, else "misc".
 *
 * @param {string} name
 * @param {Map<string, string>} listed - name -> `SFX_GROUPS` group
 * @returns {string}
 *
 * @example groupOf("dig_stone", new Map([["dig_stone", "material"]])) // "material"
 * @example groupOf("bst_bandit_shout", new Map()) // "bestiary"
 * @example groupOf("jump", new Map()) // "misc"
 */
export function groupOf(name, listed) {
  return listed.get(name) ?? PREFIX_GROUPS[name.split("_")[0]] ?? UNGROUPED;
}
/** The order hits are shown in: a literal call says most, a data mention least. */
const KIND_RANK = {call: 0, template: 1, data: 2};

/**
 * Pure function. Removes a trailing `//` comment from one source line (a `//` inside a string stays).
 *
 * @param {string} line
 * @returns {string}
 *
 * @example stripComment('g.sound("a", 1); // the "b" sound') // 'g.sound("a", 1); '
 * @example stripComment('const u = "http://x"; f()') // 'const u = "http://x"; f()'
 */
export function stripComment(line) {
  let quote = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) { if (ch === "\\") i++; else if (ch === quote) quote = null; }
    else if (ch === '"' || ch === "'" || ch === "`") quote = ch;
    else if (ch === "/" && line[i + 1] === "/") return line.slice(0, i);
  }
  return line;
}

/**
 * Pure function. True for a line that is only a comment (a `//` line, or inside a `/** ... *\/` block).
 *
 * @param {string} line
 * @returns {boolean}
 *
 * @example isCommentLine("  // the dig sound") // true
 * @example isCommentLine("   * @param {string} name") // true
 * @example isCommentLine('  g.sound("dig_stone");') // false
 */
export function isCommentLine(line) {
  return /^\s*(\/\/|\/\*|\*)/.test(line);
}

/**
 * Pure function. The quoted strings of a line ("..." '...' `...`) with where each starts.
 *
 * @param {string} line
 * @returns {{text: string, quote: string, index: number}[]}
 *
 * @example quotedStrings('g.sound("dig_stone", 1, `x_${y}`)') // [{text: "dig_stone", quote: '"', index: 8}, {text: "x_${y}", quote: "`", index: 24}]
 */
export function quotedStrings(line) {
  return [...line.matchAll(/(["'`])((?:\\.|(?!\1).)*?)\1/g)].map(m => ({text: m[2], quote: m[1], index: m.index}));
}

/**
 * Pure function. True when the line registers the name: `sfx("name", ...)`, `group("name", ...)` (not `x.sfx(`).
 *
 * @param {string} line
 * @param {string} name
 * @returns {boolean}
 *
 * @example isRegistration('  sfx("dig_stone", v => tone(v), 0.1);', "dig_stone") // true
 * @example isRegistration('  g.sound("dig_stone", x, y, z);', "dig_stone") // false
 */
export function isRegistration(line, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^\\w.])(${REGISTRARS.join("|")})\\s*\\(\\s*["'\`]${escaped}["'\`]`).test(line);
}

/**
 * Pure function. True when the quote at `index` is the first argument of a registrar call (`sfx(\`step_${m}\`, ...`).
 *
 * @param {string} line
 * @param {number} index - position of the opening quote
 * @returns {boolean}
 *
 * @example registersAt("  sfx(`step_${m}`, run);", 6) // true
 * @example registersAt("  g.sound(`step_${m}`);", 10) // false
 */
export function registersAt(line, index) {
  return new RegExp(`(^|[^\\w.])(${REGISTRARS.join("|")})\\s*\\(\\s*$`).test(line.slice(0, index));
}

/**
 * Pure function. The pattern a template literal stands for: each `${...}` matches any run of name characters. Null when the fixed text
 * is too short to say anything.
 *
 * @param {string} template - the text between the backticks, e.g. "dig_${m}"
 * @returns {RegExp|null}
 *
 * @example templatePattern("dig_${m}").test("dig_stone") // true
 * @example templatePattern("dig_${m}").test("break_stone") // false
 * @example templatePattern("${kind}_hurt").test("mob_cat_hurt") // true
 * @example templatePattern("${a}_${b}") // null
 */
export function templatePattern(template) {
  const parts = template.split(/\$\{[^}]*\}/);
  if (parts.join("").length < MIN_TEMPLATE_LITERAL) return null;
  const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^${parts.map(escape).join("[A-Za-z0-9_]+")}$`);
}

const DECLARATION = [
  /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(/,                 // function name(
  /^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/, // const name = (a) =>
  /^\s*(?:static\s+)?(?:async\s+)?(?:get\s+|set\s+)?([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{/,                  // name(a) {  (a method)
  /^\s*([A-Za-z_$][\w$]*)\s*:\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/,                          // name: (a) =>
  /^\s*([A-Za-z_$][\w$]*)\s*:\s*(?:async\s+)?function\b/,                                                     // name: function
];
const NOT_A_NAME = new Set(["if", "for", "while", "switch", "catch", "else", "return", "function", "with", "do", "try"]);
/** Module level: the hit is not inside any function. */
export const MODULE_LEVEL = "(module level)";

/**
 * Pure function. The function or method that holds a line: scans upward for a declaration indented less than the line (and, failing
 * that, less than each block above it).
 *
 * @param {string[]} lines - the file, split in lines
 * @param {number} index - 0-based index of the line
 * @returns {string} the name, or "(module level)"
 *
 * @example enclosingFunction(["class A {", "  dig(x) {", "    if (x) {", '      g.sound("a");', "    }", "  }", "}"], 3) // "dig"
 * @example enclosingFunction(["function dig(x) {", '  g.sound("a");', "}"], 1) // "dig"
 * @example enclosingFunction(['g.sound("a");'], 0) // "(module level)"
 */
export function enclosingFunction(lines, index) {
  let indent = lines[index].match(/^\s*/)[0].length;
  for (let i = index - 1; i >= 0 && indent > 0; i--) {
    const line = lines[i];
    if (!line.trim()) continue;
    const at = line.match(/^\s*/)[0].length;
    if (at >= indent) continue;
    for (const pattern of DECLARATION) {
      const name = line.match(pattern)?.[1];
      if (name && !NOT_A_NAME.has(name)) return name;
    }
    indent = at;
  }
  return MODULE_LEVEL;
}

/**
 * Pure function. The character ranges of the first argument of every sound call on a line (`g.sound(<here>, x, y)`), balanced over
 * brackets and strings; an argument that does not end on the line runs to its end.
 *
 * @param {string} line
 * @returns {{callee: string, start: number, end: number}[]}
 *
 * @example soundCallArguments('g.sound(a ? "x" : "y", 1)') // [{callee: "sound", start: 8, end: 21}]
 * @example soundCallArguments('say(a, "x")') // []
 */
export function soundCallArguments(line) {
  const ranges = [];
  for (const m of line.matchAll(/(?<![\w$])(sound|play|playSound)\s*\(/g)) {
    const start = m.index + m[0].length;
    let depth = 0, quote = null, end = line.length;
    for (let i = start; i < line.length; i++) {
      const ch = line[i];
      if (quote) { if (ch === "\\") i++; else if (ch === quote) quote = null; continue; }
      if (ch === '"' || ch === "'" || ch === "`") quote = ch;
      else if ("([{".includes(ch)) depth++;
      else if (")]}".includes(ch)) { if (depth === 0) { end = i; break; } depth--; }
      else if (ch === "," && depth === 0) { end = i; break; }
    }
    ranges.push({callee: m[1], start, end});
  }
  return ranges;
}

/**
 * Pure function. The pattern of a string concatenation `"step_" + material + "_soft"`: literals stay, anything else matches a run of name
 * characters. Null when the text is not a concatenation with a literal, or its fixed text is too short.
 *
 * @param {string} expression - the argument text
 * @returns {RegExp|null}
 *
 * @example concatenationPattern('"step_" + material').test("step_sand") // true
 * @example concatenationPattern('name') // null
 */
export function concatenationPattern(expression) {
  const terms = [];
  let depth = 0, quote = null, from = 0;
  for (let i = 0; i < expression.length; i++) {
    const ch = expression[i];
    if (quote) { if (ch === "\\") i++; else if (ch === quote) quote = null; continue; }
    if (ch === '"' || ch === "'" || ch === "`") quote = ch;
    else if ("([{".includes(ch)) depth++;
    else if (")]}".includes(ch)) depth--;
    else if (ch === "+" && depth === 0) { terms.push(expression.slice(from, i).trim()); from = i + 1; }
  }
  terms.push(expression.slice(from).trim());
  if (terms.length < 2) return null;
  const literal = /^(["'])([^"'`]*)\1$/;
  if (!terms.some(t => literal.test(t))) return null;
  return templatePattern(terms.map(t => literal.exec(t)?.[2] ?? "${}").join(""));
}

/** A template literal outside a sound call counts when its file speaks of sound: `name: \`step_${material}\`` in sound/footsteps.js. */
const SOUND_CONTEXT = /sound|snd|audio/i;
/** Files of the effect library (they register names with templates, they do not play them). */
const LIBRARY_FILE = /game\/sfx\//;

/**
 * Pure function. Every trigger hit of the registered names in one file. A name quoted inside the first argument of a sound call is a
 * "call"; a template or concatenation there (or a template on a line or in a file about sound) is a "template" for every name it fits;
 * a name quoted anywhere else is "data". One line gives a name at most one hit.
 *
 * @param {string} file - path shown in the hit
 * @param {string} text - the file's source
 * @param {Set<string>} names - the registered sound names
 * @returns {{name: string, file: string, line: number, fn: string, text: string, kind: "call"|"template"|"data", via: string}[]} `via` is the callee ("sound"), the template ("dig_${m}") or the quoted text
 *
 * @example scanFile("a.js", 'function dig() {\n  g.sound("dig_stone", 1);\n}', new Set(["dig_stone"])) // [{name: "dig_stone", file: "a.js", line: 2, fn: "dig", text: 'g.sound("dig_stone", 1);', kind: "call", via: "sound"}]
 * @example scanFile("a.js", 'sfx("dig_stone", v => 1);', new Set(["dig_stone"])) // []
 * @example scanFile("a.js", 'g.sound(`dig_${m}`, 1);', new Set(["dig_stone", "hit_stone"])).map(h => h.name) // ["dig_stone"]
 */
export function scanFile(file, text, names) {
  if (NON_TRIGGER_FILES.some(p => p.test(file))) return [];
  const lines = text.split("\n"), hits = [], soundFile = SOUND_CONTEXT.test(file) && !LIBRARY_FILE.test(file);
  lines.forEach((raw, i) => {
    if (isCommentLine(raw)) return;
    const line = stripComment(raw), calls = soundCallArguments(line), seen = new Set();
    const hit = (name, kind, via) => {
      if (seen.has(name)) return;
      seen.add(name);
      hits.push({name, file, line: i + 1, fn: enclosingFunction(lines, i), text: raw.trim(), kind, via});
    };
    const hitPattern = (pattern, kind, via) => { if (pattern) for (const name of names) if (pattern.test(name) && !isRegistration(line, name)) hit(name, kind, via); };
    for (const {start, end} of calls) hitPattern(concatenationPattern(line.slice(start, end)), "template", line.slice(start, end).trim());
    for (const {text: s, quote, index} of quotedStrings(line)) {
      const inCall = calls.find(c => index >= c.start && index < c.end);
      if (quote === "`" && s.includes("${")) { if (!registersAt(line, index) && (inCall || soundFile)) hitPattern(templatePattern(s), "template", s); }
      else if (names.has(s) && !isRegistration(line, s)) hit(s, inCall ? "call" : "data", inCall ? inCall.callee : s);
    }
  });
  return hits;
}

/**
 * Pure function. Orders hits for display: calls first, then templates, then data mentions; within a kind by file and line.
 *
 * @param {{kind: string, file: string, line: number}[]} hits
 * @returns {object[]} a sorted copy
 *
 * @example sortHits([{kind: "data", file: "a.js", line: 1}, {kind: "call", file: "b.js", line: 9}]).map(h => h.kind) // ["call", "data"]
 */
export function sortHits(hits) {
  return [...hits].sort((a, b) => KIND_RANK[a.kind] - KIND_RANK[b.kind] || a.file.localeCompare(b.file) || a.line - b.line);
}

/**
 * Query. Every .js and .svelte file under a folder, recursively.
 *
 * @param {string} dir
 * @returns {string[]}
 */
function sourceFiles(dir) {
  return readdirSync(dir, {withFileTypes: true}).flatMap(e => e.isDirectory() ? sourceFiles(join(dir, e.name)) : SOURCE_FILE.test(e.name) ? [join(dir, e.name)] : []);
}

/**
 * Query (reads src/). The hits of every name, from a scan of all source files.
 *
 * @param {Iterable<string>} names - registered sound names
 * @param {string} [srcDir]
 * @returns {Map<string, object[]>} name -> sorted hits (file relative to the app folder)
 */
export function scanSources(names, srcDir = SRC_DIR) {
  const set = new Set(names), found = new Map([...set].map(n => [n, []]));
  for (const path of sourceFiles(srcDir)) {
    const file = relative(dirname(srcDir), path);
    for (const hit of scanFile(file, readFileSync(path, "utf8"), set)) found.get(hit.name).push(hit);
  }
  for (const [name, hits] of found) found.set(name, sortHits(hits));
  return found;
}

/**
 * Pure function. Says how a sound is made: a recorded take (an atlas has it), layered recordings (the run function plays recorded
 * layers, with the synthesized version as the fallback), or synthesized.
 *
 * @param {string} name
 * @param {Set<string>} recorded - names with a take in a sample atlas
 * @param {Function} run - the sound's `run`
 * @returns {"recorded"|"layered"|"synthesized"}
 *
 * @example sourceOf("dig_stone", new Set(["dig_stone"]), () => 1) // "recorded"
 * @example sourceOf("bell", new Set(), () => 1) // "synthesized"
 */
export function sourceOf(name, recorded, run) {
  if (recorded.has(name)) return "recorded";
  return LAYER_MARKERS.test(run.toString()) ? "layered" : "synthesized";
}

/**
 * Pure function. A readable context line for a SADOS clip id, from the chamber number and kind (or the general key).
 *
 * @param {string} id - "c3.enter.0" or "g.arrive.0"
 * @param {object} chambers - chamber number -> {name, enter, ...}
 * @returns {string}
 *
 * @example clipContext("c3.enter.0", {3: {name: "Gate Practice"}}) // 'Chamber 3, "Gate Practice": said when the visitor walks in'
 * @example clipContext("g.arrive.1", {}) // 'General line "arrive": said at the entrance of the annex'
 */
export function clipContext(id, chambers) {
  const [head, kind] = id.split(".");
  if (head === "g") return `General line "${kind}": ${GENERAL_WHEN[kind] ?? "said by the steward"}`;
  const number = Number(head.slice(1));
  return `Chamber ${number}, "${chambers[number]?.name ?? "?"}": ${CHAMBER_WHEN[kind] ?? "said by the steward"}`;
}
const CHAMBER_WHEN = {
  enter: "said when the visitor walks in",
  win: "said when the chamber is solved",
  fail: "said when the visitor falls or fails",
  wander: "said when the visitor strays off the path behind an unsolved chamber",
  idle: "said when the visitor stays in an unsolved chamber for a long time",
};
const GENERAL_WHEN = {
  arrive: "said at the entrance of the annex", hall: "said in the hall with the portal gun", taken: "said when the portal gun is taken",
  lift: "said when a lift starts", rest: "said in a rest room", field: "said at the reset field", office: "said in the staff corridor",
  refuse: "said when a portal is shot at a dark panel", dropped: "said when a cube is dropped", finale: "said in the last room",
  descent: "said on the way down the Deep Lift", ascent: "said on the way up the Deep Lift", old: "said at the Old Annex", dig: "said when the visitor digs through a wall",
  door: "said at the side door in the field", trap: "said after falling in through the drop", leave: "said when the visitor leaves",
};

/**
 * Pure function. The listing from its parts: one row per sound and one per clip.
 *
 * @param {{names: string[], groups: Object<string, string[]>, recorded: Set<string>, runs: Object<string, Function>, hits: Map<string, object[]>, clips: {id: string, text: string, speech: string}[], chambers: object, clipHits: Map<string, object[]>, seconds: Object<string, number>}} parts
 * @returns {{sounds: object[], clips: object[], summary: object}}
 *
 * @example buildRows({names: ["a"], groups: {ui: ["a"]}, recorded: new Set(), runs: {a: () => 1}, hits: new Map([["a", []]]), clips: [], chambers: {}, clipHits: new Map(), seconds: {}}).sounds[0].group // "ui"
 */
export function buildRows({names, groups, recorded, runs, hits, clips, chambers, clipHits, seconds}) {
  const listed = new Map(Object.entries(groups).flatMap(([g, list]) => list.map(n => [n, g])).reverse()); // a name in two lists keeps the first
  const sounds = names.map(name => ({name, group: groupOf(name, listed), source: sourceOf(name, recorded, runs[name]), hits: hits.get(name) ?? []}));
  const clipRows = clips.map(c => ({...c, context: clipContext(c.id, chambers), hits: clipHits.get(c.id) ?? [], seconds: seconds[c.id] ?? null}));
  const withHit = sounds.filter(s => s.hits.length).length, withCall = sounds.filter(s => s.hits.some(h => h.kind !== "data")).length;
  return {sounds, clips: clipRows, summary: {sounds: sounds.length, clips: clipRows.length, withCallSite: withHit, withoutCallSite: sounds.length - withHit, withCallOrTemplate: withCall}};
}

/**
 * Query (reads src/, public/ and loads the game's audio library). Everything the listing and the page need.
 *
 * @returns {Promise<{sounds: object[], clips: object[], summary: object}>}
 */
export async function buildListing() {
  const {SFX, loadSfxLibrary} = await import(pathToFileURL(join(SRC_DIR, "game/audio.js")).href);
  const {SFX_GROUPS} = await loadSfxLibrary();
  const {SAMPLE_ATLASES} = await import(pathToFileURL(join(SRC_DIR, "game/sfx/samples/index.js")).href);
  const {lineTable, clipFile, CLIP_DIR} = await import(pathToFileURL(join(SRC_DIR, "game/testlab/voice_lines.js")).href);
  const {CHAMBER_LINES} = await import(pathToFileURL(join(SRC_DIR, "game/testlab/lines.js")).href);
  const names = Object.keys(SFX);
  const recorded = new Set(SAMPLE_ATLASES.flatMap(a => Object.keys(a.takes)));
  const runs = Object.fromEntries(names.map(n => [n, SFX[n].run]));
  const manifest = JSON.parse(readFileSync(join(APP_ROOT, "public", CLIP_DIR, "manifest.json"), "utf8")).lines;
  const clips = lineTable().map(c => ({...c, url: CLIP_DIR + clipFile(c.id)}));
  const rows = buildRows({
    names, groups: SFX_GROUPS, recorded, runs, hits: scanSources(names), clips, chambers: CHAMBER_LINES,
    clipHits: clipHitsOf(clips.map(c => c.id)), seconds: Object.fromEntries(Object.entries(manifest).map(([id, m]) => [id, m.seconds])),
  });
  return rows;
}

/**
 * Query (reads src/testlab). Where each SADOS line is spoken: the code lines that read the chamber's list of that kind
 * (`CHAMBER_LINES[n].enter`, `say(\`c${n}:enter\``) or the general list (`GENERAL_LINES.arrive`).
 *
 * @param {string[]} ids - clip ids
 * @returns {Map<string, object[]>} id -> hits
 */
function clipHitsOf(ids) {
  const dir = join(SRC_DIR, "game/testlab"), found = new Map(ids.map(id => [id, []]));
  const patterns = id => { const [head, kind] = id.split("."); return head === "g" ? [new RegExp(`GENERAL_LINES\\.${kind}\\b`)] : [new RegExp(`CHAMBER_LINES\\[[^\\]]*\\]\\.${kind}\\b`)]; };
  for (const path of sourceFiles(dir)) {
    const file = relative(dirname(SRC_DIR), path), text = readFileSync(path, "utf8"), lines = text.split("\n");
    if (/\/(lines|coop_lines|voice_lines)\.js$/.test(file)) continue;
    lines.forEach((raw, i) => {
      if (isCommentLine(raw)) return;
      for (const id of ids) if (patterns(id).some(p => p.test(raw))) found.get(id).push({file, line: i + 1, fn: enclosingFunction(lines, i), text: raw.trim(), kind: "call", via: "say"});
    });
  }
  return found;
}

/**
 * Pure function. One hit as text: `file:line  function  source line`.
 *
 * @param {{file: string, line: number, fn: string, text: string}} hit
 * @returns {string}
 *
 * @example hitText({file: "src/a.js", line: 3, fn: "dig", text: 'g.sound("x");'}) // 'src/a.js:3  dig()  g.sound("x");'
 */
export function hitText({file, line, fn, text}) {
  return `${file}:${line}  ${fn === MODULE_LEVEL ? fn : fn + "()"}  ${text}`;
}

/**
 * Pure function. The plain text table of a listing.
 *
 * @param {{sounds: object[], clips: object[], summary: object}} listing
 * @param {string} [onlyGroup] - show one group only
 * @returns {string}
 */
export function formatTable({sounds, clips, summary}, onlyGroup) {
  const out = [], rows = onlyGroup ? sounds.filter(s => s.group === onlyGroup) : sounds;
  out.push(`SOUND EFFECTS (${rows.length})`, "name | group | source | trigger context");
  for (const s of rows) {
    out.push(`${s.name} | ${s.group} | ${s.source}`);
    if (!s.hits.length) out.push(`    ${NO_CALL_SITE}`);
    for (const h of s.hits) out.push(`    [${h.kind}] ${hitText(h)}`);
  }
  if (!onlyGroup) {
    out.push("", `SADOS VOICE CLIPS (${clips.length})`, "id | seconds | context | text");
    for (const c of clips) {
      out.push(`${c.id} | ${c.seconds ?? "?"} s | ${c.context}`, `    "${c.text}"`);
      if (!c.hits.length) out.push(`    ${NO_CALL_SITE}`);
      for (const h of c.hits) out.push(`    [${h.kind}] ${hitText(h)}`);
    }
  }
  out.push("", `${summary.sounds} sounds (${summary.withCallSite} with a call site, ${summary.withoutCallSite} without; ${summary.withCallOrTemplate} with a direct call or template), ${summary.clips} voice clips`);
  return out.join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const listing = await buildListing();
  const group = process.argv.find(a => a.startsWith("--group="))?.slice("--group=".length);
  console.log(process.argv.includes("--json") ? JSON.stringify(listing, null, 1) : formatTable(listing, group));
}
