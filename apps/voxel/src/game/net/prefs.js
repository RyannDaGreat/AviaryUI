/**
 * The player's multiplayer name and colour, kept in localStorage (per browser). A storage failure is reported on the console and
 * the choice still works for this session.
 */
import {cleanName, defaultName, PLAYER_COLORS} from "./codec.js";

const STORAGE_KEY = "penguin-voxel.player";

/**
 * Query. The saved name and colour; a new random name and the first colour when nothing is saved. `saved` tells whether a name was saved before.
 *
 * @returns {{name: string, color: string, saved: boolean}}
 */
export function loadPlayerPrefs() {
  let stored = {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) stored = JSON.parse(raw);
  } catch (err) { console.error("Penguin Voxel: could not read the saved player name:", err); }
  const name = cleanName(stored.name ?? "");
  return {name: name || defaultName(), color: PLAYER_COLORS.includes(stored.color) ? stored.color : PLAYER_COLORS[Math.floor(Math.random() * PLAYER_COLORS.length)], saved: !!name};
}

/** Command. Saves the name and colour. */
export function savePlayerPrefs({name, color}) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({name: cleanName(name), color})); }
  catch (err) { console.error("Penguin Voxel: could not save the player name:", err); }
}
