/**
 * Pure helpers of the sound listing page (sounds.html): filtering, grouping, the marked-names text, pitch maths. No DOM, no audio.
 * The rows come from tools/sound_listing.mjs (the `virtual:sound-listing` module): sounds `{name, group, source, hits}` and clips `{id, text, context, hits}`.
 */

/** localStorage key of the page's dark or light choice. */
export const THEME_KEY = "penguin-voxel-sounds-theme";
/** Section name of the SADOS clips in the group chips. */
export const VOICE_GROUP = "SADOS voice";
/** The hits a row shows before its contexts are opened. */
export const VISIBLE_HITS = 3;

/**
 * Pure function. The text a row is searched in: name, group, source and the file, function and source line of its hits.
 *
 * @param {{name?: string, id?: string, group?: string, source?: string, text?: string, context?: string, hits: {file: string, fn: string, text: string}[]}} row
 * @returns {string} lower case
 *
 * @example searchText({name: "dig_stone", group: "material", source: "recorded", hits: [{file: "src/game/interact.js", fn: "breakAt", text: "g.sound(x)"}]}) // "dig_stone material recorded src/game/interact.js breakat g.sound(x)"
 */
export function searchText(row) {
  return [row.name ?? row.id, row.group, row.source, row.text, row.context, ...row.hits.flatMap(h => [h.file, h.fn, h.text])].filter(Boolean).join(" ").toLowerCase();
}

/**
 * Pure function. The rows that contain every word of the query (any order), and belong to the group when one is chosen.
 *
 * @param {object[]} rows
 * @param {{query: string, group: string|null}} filter
 * @returns {object[]}
 *
 * @example filterRows([{name: "dig_stone", group: "material", hits: []}, {name: "ui_click", group: "ui", hits: []}], {query: "dig", group: null}).map(r => r.name) // ["dig_stone"]
 * @example filterRows([{name: "dig_stone", group: "material", hits: []}, {name: "ui_click", group: "ui", hits: []}], {query: "", group: "ui"}).map(r => r.name) // ["ui_click"]
 * @example filterRows([{name: "dig_stone", group: "material", source: "recorded", hits: []}], {query: "recorded stone", group: null}).length // 1
 */
export function filterRows(rows, {query, group}) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter(row => (group === null || row.group === group) && words.every(w => searchText(row).includes(w)));
}

/**
 * Pure function. Rows grouped by their group, in the order the groups first appear.
 *
 * @param {{group: string}[]} rows
 * @returns {{group: string, rows: object[]}[]}
 *
 * @example groupRows([{group: "ui", name: "a"}, {group: "door", name: "b"}, {group: "ui", name: "c"}]).map(g => [g.group, g.rows.length]) // [["ui", 2], ["door", 1]]
 */
export function groupRows(rows) {
  const groups = new Map();
  for (const row of rows) groups.set(row.group, [...(groups.get(row.group) ?? []), row]);
  return [...groups].map(([group, list]) => ({group, rows: list}));
}

/**
 * Pure function. Group names with their row counts, for the filter chips.
 *
 * @param {{group: string}[]} rows
 * @returns {{group: string, count: number}[]}
 *
 * @example groupCounts([{group: "ui"}, {group: "door"}, {group: "ui"}]) // [{group: "ui", count: 2}, {group: "door", count: 1}]
 */
export function groupCounts(rows) {
  return groupRows(rows).map(({group, rows: list}) => ({group, count: list.length}));
}

/**
 * Pure function. The text "Copy marked" puts on the clipboard: one line per marked sound or clip, so it can be pasted as feedback.
 *
 * @param {{sounds: object[], clips: object[]}} listing
 * @param {Set<string>} marks - sound names and clip ids
 * @returns {string} empty when nothing is marked
 *
 * @example markedText({sounds: [{name: "dig_stone", group: "material", source: "recorded"}], clips: [{id: "g.arrive.0", text: "Oh. A visitor."}]}, new Set(["dig_stone", "g.arrive.0"])) // 'dig_stone (material, recorded)\ng.arrive.0 (SADOS voice): "Oh. A visitor."'
 */
export function markedText({sounds, clips}, marks) {
  const soundLines = sounds.filter(s => marks.has(s.name)).map(s => `${s.name} (${s.group}, ${s.source})`);
  const clipLines = clips.filter(c => marks.has(c.id)).map(c => `${c.id} (${VOICE_GROUP}): "${c.text}"`);
  return [...soundLines, ...clipLines].join("\n");
}

/**
 * Pure function. Marks that no longer name a sound or clip of the listing (the game dropped or renamed it since they were saved).
 *
 * @param {{sounds: {name: string}[], clips: {id: string}[]}} listing
 * @param {Iterable<string>} marks
 * @returns {string[]}
 *
 * @example staleMarks({sounds: [{name: "a"}], clips: [{id: "g.x.0"}]}, ["a", "b", "g.x.0"]) // ["b"]
 */
export function staleMarks({sounds, clips}, marks) {
  const known = new Set([...sounds.map(s => s.name), ...clips.map(c => c.id)]);
  return [...marks].filter(m => !known.has(m));
}

/**
 * Pure function. The playback rate of a pitch change in semitones.
 *
 * @param {number} semitones
 * @returns {number}
 *
 * @example semitoneRatio(12) // 2
 * @example semitoneRatio(0) // 1
 * @example semitoneRatio(-12) // 0.5
 */
export function semitoneRatio(semitones) {
  return 2 ** (semitones / 12);
}

/**
 * Pure function. A hit as the short text of its place: `file:line in function()`.
 *
 * @param {{file: string, line: number, fn: string}} hit
 * @returns {string}
 *
 * @example hitPlace({file: "src/game/interact.js", line: 254, fn: "breakAt"}) // "src/game/interact.js:254 in breakAt()"
 * @example hitPlace({file: "src/game/audio.js", line: 9, fn: "(module level)"}) // "src/game/audio.js:9 (module level)"
 */
export function hitPlace({file, line, fn}) {
  return fn.startsWith("(") ? `${file}:${line} ${fn}` : `${file}:${line} in ${fn}()`;
}

/**
 * Pure function. What a row's contexts say in one line: how many direct calls, how many pattern matches, how many data mentions.
 *
 * @param {{kind: string}[]} hits
 * @returns {string}
 *
 * @example hitSummary([{kind: "call"}, {kind: "call"}, {kind: "data"}]) // "2 calls, 1 data mention"
 * @example hitSummary([]) // "no call site found (data driven, or unused)"
 * @example hitSummary([{kind: "template"}]) // "1 pattern match"
 */
export function hitSummary(hits) {
  if (!hits.length) return "no call site found (data driven, or unused)";
  const count = kind => hits.filter(h => h.kind === kind).length;
  const part = (n, one, many) => n ? [`${n} ${n === 1 ? one : many}`] : [];
  return [...part(count("call"), "call", "calls"), ...part(count("template"), "pattern match", "pattern matches"), ...part(count("data"), "data mention", "data mentions")].join(", ");
}
