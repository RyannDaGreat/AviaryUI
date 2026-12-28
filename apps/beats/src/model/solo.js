/**
 * Solo helpers shared by every view that has a mute button: the playlist track headers, the channel rack, the mixer
 * strips and the inspector. There are three lists a solo can sit in: project.channels, project.mixer (the master cannot
 * be soloed: it is the output) and project.tracks (playlist rows). Whether something is heard is decided by
 * `audibility()` (channels and mixer tracks, audio/mixer.js) and `playlistAudibility()` (playlist rows, here), with one
 * rule for all three: heard = not muted, and (nothing in its list is soloed, or it is soloed).
 */
import {MASTER} from "./project.js";

/**
 * Pure function. The soloable lists of a project: channels, mixer tracks without the master, playlist tracks.
 *
 * @param {object} project
 * @returns {object[][]}
 * @example soloLists({channels: [{}], mixer: [{id: "master"}, {id: "m1"}], tracks: [{}, {}]}).map(list => list.length)  // [1, 1, 2]
 */
export function soloLists(project) {
  return [project.channels, project.mixer.filter(track => track.id !== MASTER), project.tracks];
}

/**
 * Pure function. How many things are soloed in the whole project.
 *
 * @param {object} project
 * @returns {number}
 * @example soloCount({channels: [{solo: true}], mixer: [{id: "master", solo: true}], tracks: [{solo: true}, {}]})  // 2 (the master does not count)
 */
export function soloCount(project) {
  return soloLists(project).reduce((sum, list) => sum + list.filter(item => item.solo).length, 0);
}

/**
 * Pure function. Which playlist rows play their clips: not muted, and no row soloed or this one is. Automation clips
 * ignore solo (they move knobs, they are not sound): only mute stops them.
 *
 * @param {{mute?: boolean, solo?: boolean}[]} tracks
 * @returns {boolean[]} same order as tracks
 * @example playlistAudibility([{mute: false, solo: true}, {mute: false}, {mute: true, solo: true}])  // [true, false, false]
 */
export function playlistAudibility(tracks) {
  const any = tracks.some(track => track.solo);
  return tracks.map(track => !track.mute && (!any || Boolean(track.solo)));
}

/**
 * Command. Unsolo everything in the project (channels, mixer tracks, playlist tracks). Mutates the project.
 *
 * @param {object} project
 * @returns {void}
 */
export function clearSolos(project) {
  for (const list of soloLists(project)) for (const item of list) item.solo = false;
}

/**
 * Command. Click on a Solo button. Plain: toggle this one. Exclusive (Alt-click or Ctrl-click): solo only this one and
 * clear every other solo in the project; if it is already the only solo, clear it instead. Mutates the project.
 *
 * @param {object} project
 * @param {object} item - a channel, mixer track or playlist track of the project
 * @param {boolean} exclusive
 * @returns {void}
 */
export function clickSolo(project, item, exclusive) {
  if (!exclusive) { item.solo = !item.solo; return; }
  const onlyThis = Boolean(item.solo) && soloCount(project) === 1;
  clearSolos(project);
  item.solo = !onlyThis;
}

/** Pure function. Whether a click event asks for exclusive solo (Alt, Ctrl or Cmd held). @example isExclusiveClick({altKey: true})  // true */
export const isExclusiveClick = event => Boolean(event.altKey || event.ctrlKey || event.metaKey);
