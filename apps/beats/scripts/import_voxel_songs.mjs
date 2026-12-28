/**
 * Turns the music of Penguin Voxel into editable Penguin Beats projects: the second demo section of the Beats app ("Penguin Voxel songs").
 *
 *   node apps/beats/scripts/import_voxel_songs.mjs            write apps/beats/src/demos/voxel/ (songs/<id>.json and index.json)
 *   node apps/beats/scripts/import_voxel_songs.mjs --check    write nothing; exit 1 when the files differ from what the game gives now
 *
 * REFRESH: run it again whenever the game's music changes (a song file added to apps/voxel/src/game/music/songs/, a theme arrangement,
 * a piece). It is deterministic: with no change in the game, the output is byte for byte the same. It reads the game's own modules, so a
 * song added by a composer in the usual way (sidecar json + Beats source) is picked up with no edit here. A song it cannot convert is
 * named with the reason and the exit code is 1 (the others are still written; the failing song's old file is left alone).
 * What it reads and how each kind converts: scripts/voxel_import/sources.mjs. Tests: node apps/beats/scripts/test_voxel_songs.mjs.
 *
 * Not converted, by design (listed at the end of every run): the sound-effect jingles in the game's synthesis code (they are sound design, not
 * notes), and the old generative mood engine in game/audio.js (`setMusic`, no caller left in the game).
 */
import {existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync} from "node:fs";
import {dirname, join, resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {allSources} from "./voxel_import/sources.mjs";
import {stableProject} from "./voxel_import/build.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const OUT = join(ROOT, "apps/beats/src/demos/voxel");
const NOT_CONVERTED = [
  "sound-effect jingles (achievement, discover, notify, the bot's jingle, lab fanfare): synthesis code, not note data",
  "the old generative mood engine in apps/voxel/src/game/audio.js (setMusic; nothing calls it any more)",
];
/** Index fields: everything an entry has except the project. */
const META_FIELDS = ["id", "name", "kind", "theme", "themeName", "pool", "where", "mood", "description", "source", "frozen", "credit", "bpm", "timeSig", "bars", "seconds", "notes", "channels", "sung"];

/**
 * Pure function. What the importer writes for the entries: file path (relative to OUT) -> text.
 *
 * @param {object[]} entries - from `allSources`
 * @returns {Map<string, string>}
 */
export function outputFiles(entries) {
  const files = new Map();
  const index = entries.map(entry => Object.fromEntries(META_FIELDS.map(field => [field, field === "timeSig" ? entry.project.timeSig : entry[field]])));
  for (const entry of entries) files.set(`songs/${entry.id}.json`, `${stableProject(entry.project)}\n`);
  files.set("index.json", `${JSON.stringify(index, null, 1)}\n`);
  return files;
}

/** Command. Runs the import: writes (or with --check compares) the files, prints the report, sets the exit code. */
async function main() {
  const check = process.argv.includes("--check");
  const unknown = process.argv.slice(2).filter(arg => arg !== "--check");
  if (unknown.length) throw new Error(`import_voxel_songs: unknown argument ${unknown.join(" ")} (only --check)`);
  const {entries, failures} = await allSources(ROOT);
  const files = outputFiles(entries), kept = new Set(failures.map(failure => `songs/${failure.id}.json`));
  const stale = existsSync(join(OUT, "songs")) ? readdirSync(join(OUT, "songs")).map(name => `songs/${name}`).filter(path => !files.has(path) && !kept.has(path)) : [];
  const changed = [...files].filter(([path, text]) => !existsSync(join(OUT, path)) || readFileSync(join(OUT, path), "utf8") !== text).map(([path]) => path);
  const kinds = Object.groupBy(entries, entry => entry.kind);
  console.log(`Penguin Voxel songs: ${entries.length} converted (${Object.entries(kinds).map(([kind, list]) => `${list.length} ${kind}`).join(", ")}), ${failures.length} failed`);
  console.log(`${changed.length} files ${check ? "differ" : "written"}, ${stale.length} stale ${check ? "present" : "removed"}`);
  if (check) {
    for (const path of [...changed, ...stale]) console.log(`  out of date: ${path}`);
  } else {
    mkdirSync(join(OUT, "songs"), {recursive: true});
    for (const path of changed) writeFileSync(join(OUT, path), files.get(path));
    for (const path of stale) rmSync(join(OUT, path));
  }
  if (failures.length) {
    console.error("UNCONVERTED (fix the song or the importer):");
    for (const failure of failures) console.error(`  ${failure.id}: ${failure.why}`);
  }
  console.log("Not converted, by design:");
  for (const line of NOT_CONVERTED) console.log(`  ${line}`);
  process.exitCode = failures.length || (check && (changed.length || stale.length)) ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
