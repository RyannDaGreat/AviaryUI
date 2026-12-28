// The NPC speech of the game, one entry per kind of NPC, read from the real tables (shared by tests/talkshort.mjs and the inventory of agents/reports/talkshort295.md).
//   source = {name, lists: string[][] (the lists the game cycles through, for the repeat check), lines: [{text, story?}], trees?: [id, dialogue tree][], villager?: true}
// Some tables are not exported by their module (silo, starship, road figures, colony): their quoted sentences are read from the source text between two markers.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const GAME = new URL("../src/game/", import.meta.url);
const read = path => readFileSync(new URL(path, GAME), "utf8");
/** The quoted sentences of a slice of source text (for tables a module does not export). */
const quoted = src => [...src.matchAll(/"((?:[^"\\]|\\.)+)"/g)].map(m => m[1]).filter(s => /\s/.test(s) && /[.!?]$/.test(s));
const between = (src, from, to) => { const a = src.indexOf(from), b = src.indexOf(to, a); assert.ok(a >= 0 && b > a, `source markers not found: ${from}`); return src.slice(a, b); };

const L = await import("../src/game/talk/lines.js"), O = await import("../src/game/occupations/table.js"), S = await import("../src/game/leisure/staff.js"), F = await import("../src/game/deep/folk/roles.js");
const DIALOGUES = (await import("../src/game/stories/talk.js")).DIALOGUES, C = await import("../src/game/tardis/crewtalk.js");
const T = await import("../src/game/testlab/lines.js"), CO = await import("../src/game/testlab/coop_lines.js"), B = await import("../src/game/beacon/lore.js"), CF = await import("../src/game/vignettes/campfire_tales.js");

/** One source = {name, lines: [{text, story?}], lists: string[][] (the lists the game cycles through, for the repeat check), trees?: [name, tree][]}. */
const make = (name, lists, opts = {}) => ({name, lists, lines: lists.flat().map(text => ({text, story: opts.story?.has(text) ?? false})), trees: opts.trees});
const treesOf = keys => keys.map(k => [k, DIALOGUES[k]]);
const treeLists = trees => trees.flatMap(([, t]) => Object.values(t.nodes).map(n => n.say));
export const sources = [];

sources.push({name: "Villager talk (gnomes)", lists: [], lines: [...Object.values(L.TEMPLATES).flatMap(rows => rows.map(r => r.text)), ...L.LANDMARKS.flatMap(l => l.says)].map(text => ({text})), villager: true});
sources.push(make("Gnome job lines (card quote)", [...Object.values(O.OCCUPATIONS).map(o => o.lines).filter(Boolean), O.RESIDENT.lines, ...Object.values(O.FIGURES).map(f => f.lines)]));
sources.push(make("Rec Hall staff and guests", Object.values(S.ROLES).map(r => r.lines)));
sources.push(make("Cave folk (camps, guards, night, festival)", [...Object.values(F.CAMPS).map(c => c.lines), F.GUARD_LINES, F.NIGHT_LINES, F.REGULAR_LINES, F.FESTIVAL_LINES]));
const silo = read("vast/silo/people.js"), ship = read("vast/ship/crew.js"), finds = read("finds/index.js"), colony = read("mineshaft/colony.js");
sources.push(make("Silo city residents", [quoted(between(silo, "const ANY_LINES", "JOBS.lowgreens"))]));
sources.push(make("Starship crew", [quoted(between(ship, "const LINES", "const ROSTER")).concat(quoted(between(ship, "const ROSTER", "];")))]));
sources.push(make("Road figures and colony workers", [quoted(between(finds, "const LAMPLIGHTER_DAY", "/** Pure function. A short text line")), quoted(between(colony, "const LINES = {", "};"))]));
const people = treesOf(["wren", "harl", "odile", "tomas", "ilse", "marit", "joss", "dorrit", "lucan"]), wizards = treesOf(["ossian", "ysolde", "pip", "sabra"]), crew = treesOf(["crew_doctor", "crew_teacher"]);
const sayLines = trees => new Set(trees.flatMap(([, t]) => Object.values(t.nodes).flatMap(n => n.say)));
sources.push(make("Story people (note trails)", treeLists(people), {trees: people, story: sayLines(people)}));
sources.push(make("Story wizards", treeLists(wizards), {trees: wizards, story: sayLines(wizards)}));
sources.push(make("Doctor and Schoolteacher (talk trees)", treeLists(crew), {trees: crew}));
sources.push(make("Tardis ambient and K9", [...Object.values(C.AMBIENT), ...Object.values(C.K9_LINES)]));
const chamberLists = Object.values({...T.CHAMBER_LINES, ...CO.COOP_LINES}).flatMap(c => ["enter", "win", "fail", "wander", "idle"].map(k => c[k]).filter(Boolean));
sources.push(make("SADOS (facility steward)", [...chamberLists, ...Object.values(T.GENERAL_LINES)]));
const myths = new Set(B.STORIES.flatMap(s => [...s.lines, ...s.glad]));
sources.push(make("Lightkeepers (garden myths)", [...B.STORIES.flatMap(s => [s.lines, s.glad]), ...[B.SOURCE_LINES, B.REWARD_LINES, B.REWARD_DONE_LINES].flatMap(o => Object.values(o).map(x => [x])), [B.COLOUR_LINE], [B.SPLIT_LINE]], {story: myths}));
sources.push(make("Campfire tales", CF.TALES.map(t => t.lines), {story: new Set(CF.TALES.flatMap(t => t.lines))}));

