/*
  App-level UI state: which view is showing, the room name, the theme, the side panel, and what is remembered between
  visits. The room name lives in the URL hash (#room), so a link to a room works from a subfolder on GitHub Pages.
  URL parameters (for tests and links): ?view=lobby|prejoin|call  ?family=<name>  ?theme=light|dark  ?demo=solo|room|tabs
  ?name=<your name>  ?join=1 (skip the pre-join screen)  ?relays=wss://a,wss://b (use these Nostr relays)  ?panel=chat|people|guide
*/

export const FAMILIES = ['nocturne', 'whiteboard', 'graphite', 'tide', 'sandstone', 'loam'];
const STORAGE_KEY = 'penguin-call';
const RESUME_KEY = 'penguin-call-resume';
const RESUME_MAX_AGE_MS = 60_000;  // a reload counts as "search again" only if it happens soon after the click
export const DEMO_ROOM = 'penguin-demo';
const NOTICE_MS = 12_000;  // a status message stays this long, long enough to read a sentence twice

/**
 * Pure function. A room name from a URL hash: decoded, trimmed, without the leading #.
 *
 * @param {string} hash - location.hash
 * @returns {string}
 *
 * @example roomFromHash('#my%20room') // "my room"
 * @example roomFromHash('') // ""
 */
export function roomFromHash(hash) {
  let name;
  try { name = decodeURIComponent(hash.replace(/^#/, '')); } catch { name = hash.replace(/^#/, ''); }  // a hand-typed bad escape stays as typed
  return name.trim();
}

/**
 * Pure function. The hash for a room name.
 *
 * @param {string} room
 * @returns {string}
 *
 * @example hashForRoom('my room') // "#my%20room"
 * @example hashForRoom('') // ""
 */
export function hashForRoom(room) {
  return room ? '#' + encodeURIComponent(room) : '';
}

/**
 * Pure function. A random room name: two plain words and a number, easy to read aloud.
 *
 * @param {() => number} random - returns [0, 1)
 * @returns {string}
 *
 * @example randomRoomName(() => 0) // "ice-floe-10"
 */
export function randomRoomName(random = Math.random) {
  const first = ['ice', 'snow', 'tide', 'frost', 'salt', 'wind', 'kelp', 'rock'];
  const second = ['floe', 'nest', 'slide', 'cove', 'drift', 'burrow', 'wave', 'ridge'];
  const pick = list => list[Math.floor(random() * list.length)];
  return `${pick(first)}-${pick(second)}-${10 + Math.floor(random() * 90)}`;
}

const params = new URLSearchParams(location.search);
const startupWarnings = [];  // storage problems found while the state below is built (report() needs that state)

/** Query. Reads a remembered value. A browser that blocks storage gives the fallback and says so once. */
function remembered(key, fallback) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw)[key] ?? fallback) : fallback;
  } catch (error) {
    startupWarnings.push(`This browser blocks saved settings (${error.message}); they will not be remembered.`);
    return fallback;
  }
}

/** Command. Remembers one value in localStorage. */
function remember(key, value) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    localStorage.setItem(STORAGE_KEY, JSON.stringify({...(raw ? JSON.parse(raw) : {}), [key]: value}));
  } catch (error) {
    report(`This browser blocks saved settings (${error.message}); they will not be remembered.`);
  }
}

export const ui = $state({
  view: 'lobby',  // 'lobby' | 'prejoin' | 'call'
  entry: null,  // the guided entry that led to the call: null | 'room' | 'tabs'
  room: roomFromHash(location.hash),
  family: FAMILIES.includes(params.get('family')) ? params.get('family') : remembered('family', 'nocturne'),
  mode: ['light', 'dark'].includes(params.get('theme')) ? params.get('theme') : remembered('mode', matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'),
  name: params.get('name') ?? remembered('name', ''),
  recent: remembered('recent', []),
  panelOpen: params.has('panel'),
  panelTab: ['chat', 'people', 'guide'].includes(params.get('panel')) ? params.get('panel') : 'chat',
  paletteOpen: false,
  devicesOpen: false,
  notice: '',
  relayUrls: params.get('relays') ? params.get('relays').split(',') : undefined,
});

if (startupWarnings.length) queueMicrotask(() => report(startupWarnings[0]));

let noticeTimer = null;

/** Command. Shows a message in the status bar (errors and warnings) for a while. Never silent: it also goes to the console. */
export function report(message) {
  console.error(message);
  ui.notice = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { if (ui.notice === message) ui.notice = ''; }, NOTICE_MS);
}

/** Command. Applies the theme family and mode to the page and remembers them. */
export function applyTheme() {
  document.documentElement.dataset.family = ui.family;
  document.documentElement.dataset.theme = ui.mode;
}

/** Command. Remembers the name the user chose. */
export function setName(name) {
  ui.name = name;
  remember('name', name);
}

/** Command. Remembers the theme. */
export function rememberTheme() {
  remember('family', ui.family);
  remember('mode', ui.mode);
}

/** Command. Puts a room first in the recent list. */
export function addRecent(room) {
  ui.recent = [room, ...ui.recent.filter(other => other !== room)];
  remember('recent', $state.snapshot(ui.recent));
}

/** Command. Forgets one recent room. */
export function removeRecent(room) {
  ui.recent = ui.recent.filter(other => other !== room);
  remember('recent', $state.snapshot(ui.recent));
}

/**
 * Command. Points the URL at a room without reloading and without adding history entries.
 * @param {string} room - empty for none
 */
export function setRoom(room) {
  ui.room = room;
  history.replaceState(null, '', location.pathname + location.search + hashForRoom(room));
}

/** Command. Notes that the next page load is a "search again" reload and should rejoin the call at once. */
export function markResume(settings) {
  sessionStorage.setItem(RESUME_KEY, JSON.stringify({...settings, at: Date.now()}));
}

/**
 * Command. Reads and clears the "search again" note. Returns null when there is none or it is old.
 * @returns {object | null}
 */
export function takeResume() {
  const raw = sessionStorage.getItem(RESUME_KEY);
  sessionStorage.removeItem(RESUME_KEY);
  if (!raw) return null;
  const note = JSON.parse(raw);
  return Date.now() - note.at <= RESUME_MAX_AGE_MS ? note : null;
}

export const urlParams = params;
