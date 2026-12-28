/** Saved settings (browser local storage). Storage can be blocked; then settings last for the session and the console says so. */
import {PHYSICS} from "./constants.js";

const KEY = "penguin-dominoes-settings";
export const DEFAULT_SETTINGS = {mode: "dark", family: "nocturne", quality: "medium", shadows: true, scale: 1, volume: 0.6, gravity: PHYSICS.gravity, friction: PHYSICS.friction};

/** Query. The saved settings merged over the defaults. */
export function loadSettings() {
  try {
    return {...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(KEY) ?? "{}")};
  } catch (error) {
    console.warn("Settings could not be read; using defaults.", error);
    return {...DEFAULT_SETTINGS};
  }
}

/** Command. Writes the settings; a blocked store is reported, not hidden. */
export function saveSettings(settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch (error) {
    console.warn("Settings could not be saved.", error);
  }
}
