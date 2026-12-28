/**
 * Penguin Voxel songs, runtime side: a stored project (written by scripts/import_voxel_songs.mjs, notes without ids) becomes a project
 * the app can open. Node-safe (the tests use it).
 */
import {uid} from "../../model/project.js";

/**
 * Pure function (apart from ids). A stored project with an id on every note.
 *
 * @param {object} stored - parsed `songs/<id>.json`
 * @returns {object} a new project object; `stored` is not changed
 * @example inflateProject({patterns: [{notes: {c1: [{tick: 0, pitch: 60, dur: 24, vel: 0.5}]}}]}).patterns[0].notes.c1[0].id.length > 0 // true
 */
export function inflateProject(stored) {
  return {...stored, patterns: stored.patterns.map(pattern => ({...pattern, notes: Object.fromEntries(Object.entries(pattern.notes)
    .map(([channelId, list]) => [channelId, list.map(note => ({id: uid(), ...note}))]))}))};
}
