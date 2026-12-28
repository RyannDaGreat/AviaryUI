/*
  Moving between the three views (lobby, pre-join, call) and starting the demos. The views call these; nothing else
  changes ui.view.
*/
import {ask} from '../aviary/javascript/ask.svelte.js';
import {call, joinCall, leaveCall, pageHeldRealCall, toggleRecording} from './call.svelte.js';
import {capabilities} from './media.js';
import {preview, startPreview, stopPreview, takeTracks} from './preview.svelte.js';
import {DEMO_ROOM, markResume, randomRoomName, setRoom, ui} from './ui.svelte.js';

const SOLO_ROOM = 'Solo preview';

/** Command. Shows the lobby and clears the room from the URL. Stops the preview if it was open. */
export function openLobby() {
  stopPreview();
  ui.view = 'lobby';
  ui.entry = null;
  setRoom('');
}

/**
 * Command. Shows the pre-join screen for a room: starts the camera and microphone preview.
 *
 * @param {string} room - room name (trimmed; empty is ignored)
 * @param {'room' | 'tabs' | null} [entry] - which guided entry led here
 */
export function openPrejoin(room, entry = null) {
  const name = room.trim();
  if (!name) return;
  setRoom(name);
  ui.entry = entry;
  ui.view = 'prejoin';
  startPreview({wantVideo: true, wantAudio: true});
}

/**
 * Command. Joining a real call a second time in the same page: reloads the page and joins there at once (the same
 * resume note "search again" uses), because a page that already held a call often stalls on its next one (see
 * pageHeldRealCall). Does nothing in a page that never held a call.
 *
 * @param {{room: string, demo: string | null, mic: boolean, cam: boolean, blur: boolean}} choices - what the join would use
 * @returns {boolean} true when the page is reloading; the caller stops
 */
function reloadForFreshJoin({room, demo, mic, cam, blur}) {
  if (!pageHeldRealCall()) return false;
  markResume({room, name: ui.name, demo, mic, cam, blur});
  location.reload();
  return true;
}

/**
 * Command. Joins the room named in `ui.room` with what the pre-join screen holds, and shows the call.
 * @returns {Promise<void>}
 */
export async function joinFromPrejoin() {
  const blur = preview.blur;
  if (reloadForFreshJoin({room: ui.room, demo: ui.entry, mic: preview.micOn, cam: preview.camOn, blur})) return;
  const tracks = takeTracks();
  await joinCall({room: ui.room, name: ui.name, demo: ui.entry, tracks, blur});
  showCall();
}

/** Command. Shows the call view and opens the side panel on the right tab for a guided entry. */
function showCall() {
  ui.view = 'call';
  if (call.demo === 'tabs') { ui.panelOpen = true; ui.panelTab = 'guide'; }
}

/**
 * Command. Joins a room at once, without the pre-join screen: opens the devices that exist, joins with them.
 * Used by ?join=1 links, the second tab of the walkthrough, and "search again".
 *
 * @param {string} room
 * @param {{mic?: boolean, cam?: boolean, blur?: boolean, demo?: string | null}} [choices]
 * @returns {Promise<void>}
 */
export async function joinNow(room, {mic = true, cam = true, blur = false, demo = null} = {}) {
  if (demo !== 'solo' && !capabilities().calls) { openPrejoin(room, demo); return; }  // the pre-join screen says why this page cannot call
  if (demo !== 'solo' && reloadForFreshJoin({room, demo, mic, cam, blur})) return;
  if (demo !== 'solo') setRoom(room);  // the solo preview has no room link
  ui.entry = demo === 'solo' ? null : demo;
  preview.micOn = mic;
  preview.camOn = cam;
  if (demo !== 'solo') await startPreview({wantVideo: true, wantAudio: true});
  const tracks = demo === 'solo' ? {video: null, audio: null} : takeTracks();
  await joinCall({room, name: ui.name, demo, tracks, blur});
  showCall();
}

/** Command. The solo preview: a synthetic call with a few penguins, no camera, no network. */
export async function startSolo() {
  stopPreview();
  await joinNow(SOLO_ROOM, {demo: 'solo'});
}

/** Command. The demo room: the real call in a shared room anyone can join. */
export function startDemoRoom() {
  openPrejoin(DEMO_ROOM, 'room');
}

/** Command. The two tabs walkthrough: a fresh room, and a guide that ticks off what you try. */
export function startTwoTabs() {
  openPrejoin(randomRoomName(), 'tabs');
}

/** Command. Leaves the call (after asking, if a recording is running) and returns to the lobby. */
export async function leave() {
  if (call.recording) {
    const answer = await ask('Leave the call?', 'A recording is running. Leaving ends it and saves it first.', [{value: 'cancel', label: 'Stay'}, {value: 'leave', label: 'Save and leave'}]);
    if (answer !== 'leave') return;
    await toggleRecording();
  }
  leaveCall();
  openLobby();
}

/**
 * Command. Starts a demo by id, leaving the current call first (if the user lets it end).
 * @param {'solo' | 'room' | 'tabs'} kind
 * @returns {Promise<void>}
 */
export async function startDemo(kind) {
  if (call.phase === 'live') await leave();
  if (call.phase === 'live') return;  // the user chose to stay
  const starts = {solo: startSolo, room: startDemoRoom, tabs: startTwoTabs};
  if (!starts[kind]) throw new Error(`Unknown demo: ${kind}`);
  await starts[kind]();
}
