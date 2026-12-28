/**
 * The game's version: one source, `version` in package.json. The build date is filled in by Vite (`define`, see vite.config.js)
 * on the day of the build, or the day the dev server started.
 */
import {version} from "../package.json";

/* eslint-disable-next-line no-undef */
const BUILD_DATE = __BUILD_DATE__;

export const VERSION = version;

/**
 * Pure function. The one-line version label shown on the title screen and in Settings.
 *
 * @param {string} version - for example "2.0.0"
 * @param {string} date - build date, for example "2026-12-22"
 * @returns {string}
 *
 * @example versionLabel("2.0.0", "2026-12-22") // "v2.0.0 · 2026-12-22"
 */
export function versionLabel(version, date) {
  return `v${version} · ${date}`;
}

export const VERSION_LABEL = versionLabel(VERSION, BUILD_DATE);
