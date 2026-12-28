// Builds the listening page: agents/reports/music295_audio/index.html (static, no server: open the file). Every song of the game, the new ones first, with a play button, a rating
// from 1 to 5 and a notes box that are kept in the browser (localStorage) and a "Copy my ratings" button, so the owner's taste can steer the next round.
//
//   node apps/voxel/tools/music/listening_page.mjs [--analysis=PATH]
//
// Reads: the sidecars (src/game/music/songs/*/*.json), the compositions (which songs are new and have data), the numbers files that compose_render/master.py wrote
// (agents/reports/music295_audio/<theme>__<name>.json), and --analysis (the JSON of `analyze.py --all --json_out=`) for the older songs. Writes the page with its data inline.
import {existsSync, readFileSync, readdirSync, writeFileSync} from "node:fs";
import {dirname, join, resolve} from "node:path";
import {fileURLToPath} from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../../..");
const SONGS = join(ROOT, "apps/voxel/src/game/music/songs"), COMPOSITIONS = join(ROOT, "apps/voxel/src/game/music/compositions"), OUT = join(ROOT, "agents/reports/music295_audio");
/** Path from the page to the shipped audio folder (the page lives in agents/reports/music295_audio/). */
const SHIPPED = "../../../apps/voxel/public/audio/music/";

/** Pure function. The page's HTML for a list of songs. */
function pageHtml(songs, checklist) {
  const data = JSON.stringify(songs).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Penguin Voxel music: listening page</title>
<style>
:root { --bg: #fafaf7; --ink: #1d1d1b; --line: #d8d6cc; --card: #fff; --accent: #2b6cb0; --muted: #6b6a62; --gap: 12px; --radius: 6px; --font: 15px/1.45 system-ui, sans-serif; }
@media (prefers-color-scheme: dark) { :root { --bg: #151514; --ink: #ecebe4; --line: #34332f; --card: #1e1e1c; --accent: #7fb2ee; --muted: #a09f94; } }
body { margin: 0; background: var(--bg); color: var(--ink); font: var(--font); }
main { max-width: 980px; margin: 0 auto; padding: var(--gap) 16px 48px; }
h1 { font-size: 22px; } h2 { font-size: 17px; margin-top: 28px; border-bottom: 1px solid var(--line); padding-bottom: 4px; }
.note { color: var(--muted); } .bar { position: sticky; top: 0; background: var(--bg); padding: 8px 0; border-bottom: 1px solid var(--line); display: flex; gap: var(--gap); align-items: center; flex-wrap: wrap; z-index: 2; }
button { font: inherit; padding: 4px 10px; border: 1px solid var(--line); background: var(--card); color: var(--ink); border-radius: var(--radius); cursor: pointer; } button.on { background: var(--accent); color: #fff; border-color: var(--accent); }
.song { background: var(--card); border: 1px solid var(--line); border-radius: var(--radius); padding: 10px 12px; margin: 10px 0; }
.song h3 { margin: 0 0 2px; font-size: 16px; } .meta { color: var(--muted); font-size: 13px; } audio { width: 100%; margin: 6px 0; } textarea { width: 100%; box-sizing: border-box; min-height: 40px; font: inherit; background: var(--bg); color: var(--ink); border: 1px solid var(--line); border-radius: var(--radius); }
.stars { display: inline-flex; gap: 4px; } .nums { font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; }
details { margin: var(--gap) 0; } code { background: var(--line); padding: 0 4px; border-radius: 3px; }
</style></head><body><main>
<h1>Penguin Voxel music: listening page</h1>
<p class="note">Nobody who wrote these songs could hear them. The numbers under each song are measurements, not opinions. Rate what you hear: 1 (no) to 5 (yes), add a note (what is wrong, what is right), and press <b>Copy my ratings</b>; paste the result to the next agent. Ratings stay in this browser.</p>
<details open><summary><b>Listening checklist</b></summary><ul>${checklist.map(c => `<li>${c}</li>`).join("")}</ul></details>
<div class="bar"><button id="copy">Copy my ratings</button><button id="clear">Clear all</button><span id="status" class="note"></span></div>
<div id="list"></div>
</main><script>
const SONGS = ${data}, KEY = "music295-ratings-v1";
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };
let ratings = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(ratings)); } catch (e) { document.getElementById("status").textContent = "could not save in this browser: " + e.message; } };
const el = (tag, attrs = {}, ...kids) => { const e = Object.assign(document.createElement(tag), attrs); e.append(...kids); return e; };
const groups = [["New songs (music295)", s => s.isNew], ["Songs the game already had", s => !s.isNew]];
const list = document.getElementById("list");
for (const [title, test] of groups) {
  const members = SONGS.filter(test);
  if (!members.length) continue;
  list.append(el("h2", {}, title + " (" + members.length + ")"));
  for (const s of members) {
    const r = ratings[s.id] ?? {stars: 0, note: ""};
    const stars = el("span", {className: "stars"});
    const buttons = [1, 2, 3, 4, 5].map(n => el("button", {textContent: String(n), onclick: () => { r.stars = r.stars === n ? 0 : n; ratings[s.id] = r; save(); paint(); }}));
    const paint = () => buttons.forEach((b, i) => b.classList.toggle("on", r.stars === i + 1));
    stars.append(...buttons); paint();
    const note = el("textarea", {placeholder: "notes: what is wrong, what is right", value: r.note, oninput: () => { r.note = note.value; ratings[s.id] = r; save(); }});
    const n = s.numbers;
    const nums = n ? ["length " + n.seconds + " s", n.lufs + " LUFS", "true peak " + n.true_peak_db + " dB", n.spectral_tilt_db_per_octave !== undefined ? "tilt " + n.spectral_tilt_db_per_octave + " dB/oct" : "", n.notes_per_minute !== undefined ? n.notes_per_minute + " notes/min" : "",
      n.silence_share !== undefined ? "lead silence " + Math.round(n.silence_share * 100) + " %" : "", n.reverb_tail_s !== undefined ? "tail " + n.reverb_tail_s + " s" : "", n.stereo_correlation !== undefined ? "stereo corr " + n.stereo_correlation : "",
      n.loudness_range_lu !== undefined ? "range " + n.loudness_range_lu + " LU" : ""].filter(Boolean).join(" | ") : "";
    list.append(el("div", {className: "song"}, el("h3", {}, s.title), el("div", {className: "meta"}, "plays in: " + s.theme + " (" + s.pool + ")" + (s.moods.length ? ", moods: " + s.moods.join(", ") : "") + (s.sung ? ", sung" : "")),
      el("audio", {controls: true, preload: "none", src: s.src}), el("div", {className: "nums"}, nums), stars, note));
  }
}
document.getElementById("copy").onclick = async () => {
  const out = SONGS.filter(s => ratings[s.id]?.stars || ratings[s.id]?.note).map(s => ({id: s.id, title: s.title, stars: ratings[s.id].stars, note: ratings[s.id].note}));
  const text = JSON.stringify(out, null, 1);
  try { await navigator.clipboard.writeText(text); document.getElementById("status").textContent = "copied " + out.length + " ratings"; }
  catch (e) { document.getElementById("status").textContent = "the browser refused the clipboard (" + e.message + "); the text is below"; list.before(el("pre", {textContent: text})); }
};
document.getElementById("clear").onclick = () => { if (confirm("Delete all ratings and notes?")) { ratings = {}; save(); location.reload(); } };
</script></body></html>
`;
}

const CHECKLIST = [
  "Does the piano sound like a piano in a room (felt, decay, a tail after the last note), or like a keyboard?",
  "Does the reverb tail feel natural and long, or muddy / metallic?",
  "Are the silences between phrases pleasant, or do they feel like a hole?",
  "Does the tune stay in your head after the song, and does it come back changed?",
  "Is anything out of tune, off the beat in a bad way, or too loud / too quiet next to the other songs?",
  "Sung songs: can you understand the words? Does the voice sound like a singer or like a machine? Does it sit in the mix?",
  "Would the song get tiring after ten plays? Say which song you would switch off.",
  "Compare with the older songs further down: is the new one better, worse, or just different?",
];

function main() {
  const analysisArg = process.argv.find(a => a.startsWith("--analysis="))?.slice(11);
  const analysis = analysisArg && existsSync(analysisArg) ? JSON.parse(readFileSync(analysisArg, "utf8")) : {};
  const songs = [];
  for (const folder of readdirSync(SONGS, {withFileTypes: true}).filter(d => d.isDirectory())) {
    for (const file of readdirSync(join(SONGS, folder.name)).filter(f => f.endsWith(".json"))) {
      const name = file.slice(0, -5), id = `${folder.name}/${name}`, sidecar = JSON.parse(readFileSync(join(SONGS, folder.name, file), "utf8"));
      const composition = join(COMPOSITIONS, `${id}.js`), isNew = existsSync(composition);
      const numbersFile = join(OUT, `${folder.name}__${name}.json`);
      const numbers = existsSync(numbersFile) ? JSON.parse(readFileSync(numbersFile, "utf8")) : Object.entries(analysis).find(([p]) => p.endsWith(`${id}.opus`))?.[1] ?? null;
      const sung = isNew && /instrument: "voice"|"voice"/.test(readFileSync(composition, "utf8"));
      songs.push({id, title: sidecar.title, theme: sidecar.theme, pool: sidecar.pool, moods: sidecar.moods ?? [], isNew, sung, numbers, src: `${SHIPPED}${sidecar.file ?? `${id}.opus`}`});
    }
  }
  songs.sort((a, b) => Number(b.isNew) - Number(a.isNew) || a.theme.localeCompare(b.theme) || a.title.localeCompare(b.title));
  writeFileSync(join(OUT, "index.html"), pageHtml(songs, CHECKLIST));
  console.log(`listening page: ${songs.length} songs (${songs.filter(s => s.isNew).length} new) -> ${join(OUT, "index.html")}`);
}

main();
