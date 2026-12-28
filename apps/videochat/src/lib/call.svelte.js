/*
  The call session: who is in the call, their streams and state, chat, reactions, recording, and the local controls.
  One module-level session at a time. The transport (real Trystero or the synthetic demo) is chosen at join and talks to
  this store through the handlers below; everything the views show is in `call`.
*/
import * as realTransport from './transport-real.js';
import * as demoTransport from './transport-demo.js';
import {blurSupported, capabilities, openScreen, openTrack} from './media.js';
import {openMeter, nextSpeaking} from './speech.js';
import {canvasStream, drawPenguin, drawScreen} from './art.js';
import {startRecording} from './recorder.js';
import {saveFile, loadTextFile} from './files.js';
import {parseTranscript, transcriptToJson, transcriptToText} from './transcript.js';
import {fileStem, formatTime, stamp} from './text.js';
import {summarize, formatBytes} from './stats.js';
import {ui, report, markResume, addRecent} from './ui.svelte.js';

/** The reactions on offer. Peers may only send these: an icon name from a peer would otherwise make the page fetch it from the Iconify API. */
export const REACTIONS = [
  {icon: 'mdi:thumb-up', label: 'Thumbs up'},
  {icon: 'mdi:heart', label: 'Heart'},
  {icon: 'mdi:hand-clap', label: 'Clap'},
  {icon: 'mdi:party-popper', label: 'Party'},
  {icon: 'mdi:emoticon-happy', label: 'Laugh'},
  {icon: 'mdi:fire', label: 'Fire'},
];
const REACTION_SHOW_MS = 2800;  // a reaction floats this long (matches the CSS animation)
const METER_MS = 100;
const SAMPLE_MS = 1000;
const SELF = 'self';
const DEMO_SELF_HUE = 215;
const DEMO_SCREEN_TITLE = 'My screen';

export const call = $state({
  phase: 'idle',  // 'idle' | 'live'
  room: '',
  demo: null,  // null | 'solo' | 'room' | 'tabs'
  participants: [],
  messages: [],
  unread: 0,
  reactions: [],  // {key, id, icon}
  focus: null,  // null: automatic (a screen share); 'none': the plain grid; else a tile id
  relays: 0,
  bytes: 0,
  sharing: false,
  recording: false,
  recordSeconds: 0,
  loadedFrom: '',
  hasCamera: false,
  hasMic: false,
  cameraId: '',  // device ids of the open camera and microphone, for the devices dialog
  micId: '',
});

// Runtime objects that are not reactive state.
let transport = null, audioCtx = null, local = null;
let recorder = null, recordTimer = null, stageElement = null;
const meters = new Map(), speechState = new Map(), playing = new Set(), announced = new Set(), bytesSeen = {};
let timers = [];
let heldRealCall = false;  // a real (network) call has run in this page

/**
 * Query. Whether this page has already held a real call. The WebRTC library keeps state after a call ends, and joining
 * again in the same page often stalls: new connections never start gathering candidates (about 1 rejoin in 5 on a busy
 * machine, measured in agents/reports/callfix.md). A page that never held a call does not have this problem.
 *
 * @returns {boolean}
 */
export const pageHeldRealCall = () => heldRealCall;

/** Query. A participant by id (the local one is 'self'). */
export const find = id => call.participants.find(person => person.id === id);

/** Query. The local participant, once the call is live. */
export const me = () => find(SELF);

/** Command. Starts the call's audio context if the browser held it back until a user action. Not awaited: the browser settles it later. */
export function resumeAudio() {
  if (audioCtx?.state === 'suspended') audioCtx.resume().catch(report);
}

/** Command. Gives the store the element holding the tiles, which recording paints from. */
export function setStage(element) { stageElement = element; }

/** Command. Tiles tell the store when their picture plays, so a stalled remote stream can be re-requested. */
export function tilePlaying(tileId) { playing.add(tileId); }

/**
 * Pure function. A new participant record.
 *
 * @param {string} id
 * @param {string} name
 * @returns {object}
 *
 * @example newParticipant('abc', 'Pip').hand // false
 */
export function newParticipant(id, name) {
  return {id, name, mic: true, cam: true, hand: false, blur: false, speaking: false, kind: null, stream: null, screen: null, camAvailable: true};
}

/** Command. The participant with this id, created (and announced in the chat) if new. */
function ensure(id) {
  let person = find(id);
  if (!person) {
    person = newParticipant(id, `Guest ${id.slice(0, 4)}`);
    call.participants.push(person);
    person = find(id);
  }
  return person;
}

/** Query. My state as sent to peers. */
function myState() {
  const self = me();
  return {name: self.name, mic: self.mic, cam: self.cam, hand: self.hand, blur: self.blur};
}

/** Command. Sends my state to every peer (or one). */
function broadcastState(target) { transport.sendState(myState(), target); }

/** Command. While recording, puts a stream's audio into the recording's mix (the demo's voices are test tones: never recorded). */
function recordAudioOf(stream) {
  if (recorder && stream && call.demo !== 'solo') recorder.addAudio(stream);
}

/** Command. A new screen share is worth seeing large: an earlier "show everyone" choice no longer hides it. */
function showNewScreen() {
  if (call.focus === 'none') call.focus = null;
}

/** Command. Adds a message line to the chat. System lines (joined, left) are not saved in transcripts. */
function addMessage(message) {
  call.messages.push(message);
  if (!message.self && !message.system && (!ui.panelOpen || ui.panelTab !== 'chat')) call.unread++;
}

/** Command. Adds a floating reaction over a participant's tile; it removes itself after it has played. */
function addReaction(id, icon) {
  const key = `${id}-${performance.now()}`;
  call.reactions.push({key, id, icon});
  timers.push(setTimeout(() => { call.reactions = call.reactions.filter(reaction => reaction.key !== key); }, REACTION_SHOW_MS));
}

/** Command. Opens a speaker meter on a participant's audio. */
function attachMeter(id, stream) {
  meters.get(id)?.close();
  const meter = audioCtx && openMeter(audioCtx, stream);
  if (meter) meters.set(id, meter); else meters.delete(id);
}

/** Command. Reads every meter and updates who is speaking. */
function measure() {
  const now = performance.now();
  for (const [id, meter] of meters) {
    const person = find(id);
    if (!person) continue;
    const before = speechState.get(id) ?? {speaking: false, quietSince: null};
    const next = nextSpeaking(meter.read(), now, before);
    speechState.set(id, next);
    if (next.speaking !== person.speaking) person.speaking = next.speaking;
  }
}

/** Command. Reads connection kinds and byte counts from the transport. */
async function sample() {
  const {relays, kinds, bytes} = await transport.sample();
  call.relays = relays;
  for (const [id, kind] of Object.entries(kinds)) { const person = find(id); if (person) person.kind = kind; }
  for (const [id, total] of Object.entries(bytes)) {
    call.bytes += Math.max(0, total - (bytesSeen[id] ?? 0));  // per-peer last readings, so the total survives peers leaving
    bytesSeen[id] = total;
  }
}

/** The transport's handlers: what happens when something arrives from a peer. Incoming data is untrusted, so it is type-checked. */
const handlers = {
  peerJoin(id) {
    ensure(id);
    broadcastState(id);  // the joined line waits for their own state, which has their name
  },
  peerLeave(id) {
    const person = find(id);
    if (!person) return;
    addMessage({id: `left-${id}-${performance.now()}`, system: true, text: `${person.name} left`, t: Date.now()});
    meters.get(id)?.close(); meters.delete(id); speechState.delete(id); announced.delete(id);
    call.participants = call.participants.filter(other => other.id !== id);
    if (call.focus?.startsWith(id)) call.focus = null;
  },
  stream(id, stream, kind) {
    const person = ensure(id);
    if (kind === 'screen') { person.screen = stream; showNewScreen(); return; }
    person.stream = stream;
    attachMeter(id, stream);
    recordAudioOf(stream);
  },
  streamStalled(id, kind) {
    const person = find(id), stream = kind === 'screen' ? person?.screen : person?.stream;
    return Boolean(stream) && stream.getVideoTracks().length > 0 && !playing.has(kind === 'screen' ? `${id}-screen` : id);
  },
  screenOff(id) { const person = find(id); if (person) person.screen = null; playing.delete(`${id}-screen`); },
  state(id, data) {
    const person = ensure(id);
    if (typeof data?.name === 'string' && data.name.trim()) person.name = data.name;
    if (!announced.has(id)) {
      announced.add(id);
      addMessage({id: `join-${id}-${performance.now()}`, system: true, text: `${person.name} joined`, t: Date.now()});
    }
    for (const key of ['mic', 'cam', 'hand', 'blur']) if (typeof data?.[key] === 'boolean') person[key] = data[key];
  },
  chat(id, data) {
    const person = ensure(id);
    if (typeof data?.text !== 'string') return;
    addMessage({id: typeof data.id === 'string' ? data.id : `${id}-${performance.now()}`, from: id, name: person.name, text: data.text, t: Number.isFinite(data.t) ? data.t : Date.now()});
  },
  reaction(id, data) {
    if (REACTIONS.some(reaction => reaction.icon === data?.icon)) addReaction(id, data.icon);
  },
  joinError(text) { report(text); },
};

/**
 * Command. Makes the synthetic camera and screen of the demo: a penguin that is me.
 * @returns {{camera: {stream: MediaStream, stop: Function}, look: object}}
 */
function makeDemoSelf() {
  const look = {hue: DEMO_SELF_HUE, speaking: false, blur: false};
  const camera = canvasStream((ctx, width, height, seconds) => drawPenguin(ctx, width, height, {...look, seconds}));
  return {camera, look};
}

/**
 * Command. Joins a call. The caller (the pre-join view) hands over the open capture tracks; the store owns them from here
 * and stops them on leave.
 *
 * @param {{room: string, name: string, demo: string | null, tracks: {video: MediaStreamTrack | null, audio: MediaStreamTrack | null}, blur: boolean}} options
 * @returns {Promise<void>}
 */
export async function joinCall({room, name, demo, tracks, blur}) {
  audioCtx = new AudioContext();
  resumeAudio();  // from the Join click the browser allows sound at once; from a link it waits for the first click or key (see App)
  const synthetic = demo === 'solo';
  local = {video: tracks.video, audio: tracks.audio, rawVideo: tracks.video, blurHandle: null, demoSelf: null, screen: null, screenArt: null};
  if (synthetic) {
    local.demoSelf = makeDemoSelf();
    local.video = local.rawVideo = local.demoSelf.camera.stream.getVideoTracks()[0];
    local.audio = audioCtx.createMediaStreamDestination().stream.getAudioTracks()[0];  // silent: the mute switch has a track to switch
  }
  call.hasCamera = Boolean(local.video);
  call.hasMic = Boolean(local.audio);
  Object.assign(call, {phase: 'live', room, demo, participants: [], messages: [], unread: 0, reactions: [], focus: null, sharing: false, recording: false, bytes: 0, loadedFrom: ''});
  for (const id of Object.keys(bytesSeen)) delete bytesSeen[id];

  if (!synthetic) heldRealCall = true;  // even a failed connect may leave library state behind
  try {
    transport = (synthetic ? demoTransport : realTransport).connect({room, relayUrls: ui.relayUrls, audio: audioCtx, handlers});
  } catch (error) {
    leaveCall();  // release the devices the pre-join screen handed over, then let the error show
    throw error;
  }
  const self = newParticipant(SELF, name || (synthetic ? 'You' : `Penguin ${transport.selfId.slice(0, 4)}`));
  self.cam = Boolean(local.video?.enabled);
  self.mic = Boolean(local.audio?.enabled);
  self.camAvailable = call.hasCamera;
  call.participants.push(self);
  refreshOutgoing();
  if (blur) await setBlur(true);
  addRecent(room);
  timers.push(setInterval(measure, METER_MS));
  timers.push(setInterval(() => sample().catch(report), SAMPLE_MS));
}

/** Command. Rebuilds the outgoing stream from the current tracks; gives it to the transport and to my own tile. */
function refreshOutgoing() {
  const tracks = [local.video, local.audio].filter(Boolean);
  local.out = new MediaStream(tracks);
  const self = me();
  self.stream = tracks.length ? local.out : null;
  transport.setCamera(tracks.length ? local.out : null);
  if (local.audio) attachMeter(SELF, local.out);
  recordAudioOf(local.out);
  call.cameraId = local.rawVideo?.getSettings().deviceId ?? '';
  call.micId = local.audio?.getSettings().deviceId ?? '';
}

/** Command. Leaves the call and releases every device. */
export function leaveCall() {
  if (recorder) recorder.stop().catch(report);
  recorder = null; clearInterval(recordTimer);
  timers.forEach(timer => { clearTimeout(timer); clearInterval(timer); });
  timers = [];
  transport?.leave();
  meters.forEach(meter => meter.close()); meters.clear(); speechState.clear(); playing.clear(); announced.clear();
  local?.blurHandle?.stop();
  for (const track of [local?.rawVideo, local?.audio, ...(local?.screen?.getTracks() ?? [])]) track?.stop();
  local?.demoSelf?.camera.stop();
  local?.screenArt?.stop();
  audioCtx?.close();
  transport = null; audioCtx = null; local = null;
  Object.assign(call, {phase: 'idle', participants: [], messages: [], reactions: [], sharing: false, recording: false, demo: null, focus: null});
}

/** Command. Search again: the page reloads and joins the room again, so the relays are asked from scratch. */
export function searchAgain() {
  markResume({room: call.room, name: me().name, demo: call.demo, mic: me().mic, cam: me().cam, blur: me().blur});
  location.reload();
}

/** Command. Mutes or unmutes my microphone. */
export function toggleMic() {
  const self = me();
  if (!local.audio) { report('There is no microphone to mute. Join with a microphone to talk.'); return; }
  local.audio.enabled = !local.audio.enabled;
  self.mic = local.audio.enabled;
  broadcastState();
}

/** Command. Turns my camera picture on or off (the connection stays up, so it is instant). */
export function toggleCamera() {
  const self = me();
  if (!local.video) { report(canCapture() ? 'There is no camera to turn on.' : 'There is no camera. This page needs https or localhost for the camera.'); return; }
  const on = !self.cam;
  for (const track of [local.video, local.rawVideo]) track.enabled = on;
  self.cam = on;
  broadcastState();
}

/** Command. Raises or lowers my hand. */
export function toggleHand() {
  const self = me();
  self.hand = !self.hand;
  broadcastState();
}

/** Command. Sends a reaction: it floats on my tile and on everyone's view of me. */
export function react(icon) {
  addReaction(SELF, icon);
  transport.sendReaction(icon);
}

/** Command. Sends a chat message. Blank text is ignored. */
export function sendChat(text) {
  const body = text.trim();
  if (!body) return;
  const message = {id: `${transport.selfId}-${Date.now()}-${call.messages.length}`, name: me().name, text: body, t: Date.now()};
  transport.sendChat(message);
  addMessage({...message, from: SELF, self: true});
}

/** Command. Sets my display name and tells everyone. */
export function rename(name) {
  me().name = name.trim() || me().name;
  broadcastState();
}

/**
 * Command. Turns background blur on or off. On a real camera it swaps the sent video track for the blurred one; in the
 * demo it blurs the drawn background. The blur code (and its model) loads the first time it is switched on.
 *
 * @param {boolean} on
 * @returns {Promise<void>}
 */
export async function setBlur(on) {
  const self = me();
  if (local.demoSelf) { local.demoSelf.look.blur = on; self.blur = on; broadcastState(); return; }
  if (!local.rawVideo) { report('There is no camera to blur.'); return; }
  if (on === self.blur) return;
  const before = local.video;
  if (on) {
    const {startBlur} = await import('./blur.js');
    if (!blurSupported()) { report('This browser cannot blur the background.'); return; }
    local.blurHandle = await startBlur(local.rawVideo);
    local.video = local.blurHandle.track;
  } else {
    local.blurHandle.stop();
    local.blurHandle = null;
    local.video = local.rawVideo;
  }
  local.video.enabled = self.cam;
  transport.replaceTrack(before, local.video);
  self.blur = on;
  refreshOutgoing();
  broadcastState();
}

/** Command. Switches my camera or microphone to another device. */
export async function changeDevice(kind, deviceId) {
  const self = me();
  const track = await openTrack(kind, deviceId);
  if (kind === 'video') {
    const before = local.video;
    local.blurHandle?.stop(); local.blurHandle = null;
    local.rawVideo?.stop();
    local.rawVideo = track;
    local.video = track;
    track.enabled = self.cam;
    transport.replaceTrack(before, track);
    self.blur = false;
  } else {
    const before = local.audio;
    local.audio?.stop();
    local.audio = track;
    track.enabled = self.mic;
    transport.replaceTrack(before, track);
  }
  refreshOutgoing();
  broadcastState();
}

/** Command. Starts or stops sharing my screen as an extra tile for everyone. */
export async function toggleScreen() {
  if (call.sharing) { stopScreen(); return; }
  let stream;
  if (call.demo === 'solo') {
    local.screenArt = canvasStream((ctx, width, height, seconds) => drawScreen(ctx, width, height, {title: DEMO_SCREEN_TITLE, seconds}));
    stream = local.screenArt.stream;
  } else {
    try { stream = await openScreen(); } catch (error) {
      if (error.name !== 'AbortError') report(error.message);  // a cancelled picker is a choice, not a failure
      return;
    }
  }
  local.screen = stream;
  transport.startScreen(stream);
  me().screen = stream;
  showNewScreen();
  call.sharing = true;
  stream.getVideoTracks()[0].onended = () => { if (call.sharing) stopScreen(); };  // the browser's own "Stop sharing" bar
}

/** Command. Ends my screen share. */
function stopScreen() {
  transport.stopScreen();
  local.screen?.getTracks().forEach(track => track.stop());
  local.screenArt?.stop(); local.screenArt = null;
  local.screen = null;
  me().screen = null;
  playing.delete(`${SELF}-screen`);
  call.sharing = false;
}

/** Command. Pins a tile large, or with the same tile again goes back to the plain grid. */
export function focusTile(tileId) {
  call.focus = call.focus === tileId ? 'none' : tileId;
}

/** Query. CSS colours the recording uses for the page behind and the cards of tiles without a picture. */
function recordColours() {
  const style = getComputedStyle(document.documentElement);
  return {background: style.getPropertyValue('--canvas').trim(), card: style.getPropertyValue('--raised').trim(), ink: style.getPropertyValue('--text').trim()};
}

/** Command. Starts or stops recording the call to a WebM file on this computer. */
export async function toggleRecording() {
  if (!recorder) {
    if (!stageElement) throw new Error('The stage is not on screen, so there is nothing to record.');
    recorder = startRecording({
      stage: stageElement, colours: recordColours,
      audioStreams: () => call.demo === 'solo' ? [] : call.participants.map(person => person.stream).filter(Boolean),  // the demo's voices are test tones: not recorded
    });
    call.recording = true; call.recordSeconds = 0;
    recordTimer = setInterval(() => { call.recordSeconds++; }, 1000);
    return;
  }
  const active = recorder;
  recorder = null; call.recording = false; clearInterval(recordTimer);
  const file = await active.stop();
  if (!file.size) { report('The recording was too short to keep, so nothing was saved.'); return; }  // stopped before the first chunk: an empty file would not open
  await saveFile(`penguin-call-${fileStem(call.room)}-${stamp(new Date())}.webm`, 'video/webm', () => file);  // a cancelled picker drops the file
}

/** Query. The transcript messages (without system lines), oldest first. */
function transcriptMessages() {
  return call.messages.filter(message => !message.system).sort((a, b) => a.t - b.t);
}

/** Command. Saves the chat to a file, as JSON (can be loaded again) or plain text. */
export async function saveTranscript(format) {
  const messages = transcriptMessages();
  if (!messages.length) { report('There are no chat messages to save yet.'); return; }
  const stem = `penguin-call-chat-${fileStem(call.room)}-${stamp(new Date())}`;
  if (format === 'json') await saveFile(`${stem}.json`, 'application/json', () => new Blob([transcriptToJson(call.room, messages, Date.now())], {type: 'application/json'}));
  else await saveFile(`${stem}.txt`, 'text/plain', () => new Blob([transcriptToText(call.room, messages, formatTime)], {type: 'text/plain'}));
}

/** Command. Loads a saved transcript and shows it above the live chat. Reports a file that is not a transcript. */
export async function loadTranscript() {
  const file = await loadTextFile('Chat transcript', 'application/json', '.json');
  if (!file) return;
  let parsed;
  try { parsed = parseTranscript(file.text); } catch (error) { report(`${file.name}: ${error.message}`); return; }
  const kept = call.messages.filter(message => !message.loaded);
  const loaded = parsed.messages.map(message => ({...message, id: `loaded-${message.id}`, loaded: true}));
  call.messages = [...loaded, ...kept];
  call.loadedFrom = file.name;
}

/** Query. Counts for the status bar: connection kinds ("1 direct") and bytes moved. */
export function connectionSummary() {
  const kinds = call.participants.filter(person => person.id !== SELF).map(person => person.kind ?? 'connecting');
  return {kinds: summarize(kinds), bytes: formatBytes(call.bytes)};
}

/** Query. Whether this page can use a camera or microphone at all. */
export const canCapture = () => capabilities().camera;
