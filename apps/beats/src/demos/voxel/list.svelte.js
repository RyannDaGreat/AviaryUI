/**
 * The Penguin Voxel song list as app state. The list (index.json, about 100 kB) and the loaders of the song files are a separate chunk
 * (`index.js`) that loads in the background, so the app opens without them; views read `voxel.demos` (empty until loaded).
 */

/** Section title in the demo area. */
export const VOXEL_TITLE = "Penguin Voxel songs";
/** Words for each kind of song, used in the list and in the search. */
export const KIND_LABELS = {song: "Song", composition: "Song", arranged: "Arranged piece", scored: "Piano score", muzak: "Mall tune", stinger: "Stinger"};

/** The list: `demos` is [{...meta, genre, build: async () => project}] (see index.js) and stays empty until `loadVoxelDemos` finishes. */
export const voxel = $state({demos: []});

let loading = null;

/**
 * Command. Load the song list once (later calls return the same promise) and put it in `voxel.demos`. A failure rejects; callers show it.
 *
 * @returns {Promise<object[]>} the list
 */
export function loadVoxelDemos() {
  loading ??= import("./index.js").then(module => { voxel.demos = module.VOXEL_DEMOS; return module.VOXEL_DEMOS; });
  return loading;
}

/**
 * Pure function. The status line shown when a Voxel song opens.
 *
 * @example openedText({name: "Hearthlight", where: "Plays on the title screen.", frozen: false}) // "Hearthlight, from Penguin Voxel. Plays on the title screen."
 */
export function openedText({name, where, frozen}) {
  return `${name}, from Penguin Voxel. ${where}${frozen ? " Frozen from the game's generator." : ""}`;
}
