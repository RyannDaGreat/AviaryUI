/**
 * The song files the game ships: every `songs/<theme>/<name>.json` sidecar, found by Vite at build time, so a composer adds a song by
 * adding files and never edits a shared list. Under node it is empty (see below); node tests read the same folder with fs (tests/music_files.mjs).
 */
import {parseSidecar, creditLine} from "./songs.js";
import {THEMES, THEME_IDS} from "./themes.js";

// Vite replaces import.meta.glob and defines import.meta.env; plain node (tests that import music/index.js) has neither, and gets no songs.
const SIDECARS = import.meta.env ? import.meta.glob("./songs/*/*.json", {eager: true, import: "default"}) : {};

/** The parsed sidecars, in path order. */
export const FILE_SONGS = Object.entries(SIDECARS).sort(([a], [b]) => a.localeCompare(b)).map(([path, raw]) => parseSidecar(raw, path, THEME_IDS));

/** The credit lines of the song files, for Settings, About. */
export const FILE_CREDITS = FILE_SONGS.map(song => creditLine(song, THEMES[song.theme].name));
