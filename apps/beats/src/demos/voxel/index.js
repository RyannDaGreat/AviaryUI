/**
 * The second demo section: the music of Penguin Voxel as editable Beats projects. `index.json` and `songs/<id>.json` are written by
 * `node apps/beats/scripts/import_voxel_songs.mjs` (run it again to refresh; never edit them by hand). This module is loaded in the
 * background by `list.svelte.js`; each project loads from its own file when opened (Vite splits them), so 109 songs cost nothing until one is picked.
 *
 * VOXEL_DEMOS = [{...meta, genre, build: async () => project}], meta as in index.json:
 *   id, name, kind ("song" | "arranged" | "scored" | "muzak" | "stinger"), theme, themeName, pool, where, mood, description, source,
 *   frozen (true: made by running the game's generator or arranger with its fixed seed, not a note list the composer wrote), credit,
 *   bpm, timeSig, bars, seconds, notes, channels, sung.
 */
import INDEX from "./index.json";
import {inflateProject} from "./inflate.js";

const FILES = import.meta.glob("./songs/*.json", {import: "default"});

export const VOXEL_DEMOS = INDEX.map(meta => ({...meta, genre: meta.themeName, build: async () => {
  const load = FILES[`./songs/${meta.id}.json`];
  if (!load) throw new Error(`Penguin Voxel song "${meta.id}" has no file in src/demos/voxel/songs/ (run apps/beats/scripts/import_voxel_songs.mjs)`);
  return inflateProject(await load());
}}));
