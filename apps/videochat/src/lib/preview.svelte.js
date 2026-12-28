/*
  The pre-join preview: your camera and microphone before you enter the room, with device pickers, a level meter and the
  blur choice. Joining takes the open tracks over (takeTracks), so the camera does not blink off and on.
*/
import {blurSupported, capabilities, listDevices, openTrack} from './media.js';
import {openMeter} from './speech.js';

const LEVEL_MS = 80;
const LEVEL_GAIN = 4;  // the meter bar shows normal speech (RMS about 0.1 to 0.25) across most of its width

export const preview = $state({
  status: 'idle',  // 'idle' | 'starting' | 'ready'
  cameraError: '',
  micError: '',
  cameras: [],
  microphones: [],
  cameraId: '',
  micId: '',
  camOn: true,
  micOn: true,
  blur: false,
  blurError: '',
  level: 0,
  stream: null,  // the picture shown in the preview
});

let video = null, audio = null, blurHandle = null, context = null, meter = null, levelTimer = null;

/** Query. Whether a track of this kind is open. */
export const hasTrack = kind => Boolean(kind === 'video' ? video : audio);

/** Command. Rebuilds the preview picture from the current video track (the blurred one if blur is on). */
function showPicture() {
  const shown = blurHandle?.track ?? video;
  preview.stream = shown ? new MediaStream([shown]) : null;
}

/** Command. Reads the device lists (names appear once permission was given) and remembers which device each track uses. */
async function refreshDevices() {
  const {cameras, microphones} = await listDevices();
  preview.cameras = cameras;
  preview.microphones = microphones;
  preview.cameraId = video?.getSettings().deviceId ?? preview.cameraId;
  preview.micId = audio?.getSettings().deviceId ?? preview.micId;
}

/** Command. Opens the level meter on the microphone track. */
function openLevel() {
  meter?.close();
  meter = audio ? openMeter(context, new MediaStream([audio])) : null;
}

/**
 * Command. Opens the camera and microphone for the preview. A failure of one does not stop the other: each error is
 * kept for the screen to show. Safe to call again (it replaces what was open).
 *
 * @param {{wantVideo: boolean, wantAudio: boolean}} options
 * @returns {Promise<void>}
 */
export async function startPreview({wantVideo, wantAudio}) {
  stopPreview();
  preview.status = 'starting';
  preview.cameraError = preview.micError = '';
  context = new AudioContext();
  if (!capabilities().camera) { preview.status = 'ready'; return; }  // the screen explains why
  if (wantVideo) {
    try { video = await openTrack('video', preview.cameraId || null); } catch (error) { preview.cameraError = error.message; }
  }
  if (wantAudio) {
    try { audio = await openTrack('audio', preview.micId || null); } catch (error) { preview.micError = error.message; }
  }
  if (video) video.enabled = preview.camOn;
  if (audio) audio.enabled = preview.micOn;
  showPicture();
  openLevel();
  levelTimer = setInterval(() => { preview.level = meter && preview.micOn ? Math.min(1, meter.read() * LEVEL_GAIN) : 0; }, LEVEL_MS);
  await refreshDevices();
  preview.status = 'ready';
}

/** Command. Switches the preview to another camera. */
export async function pickCamera(deviceId) {
  preview.cameraId = deviceId;
  blurHandle?.stop(); blurHandle = null;
  video?.stop();
  try { video = await openTrack('video', deviceId); preview.cameraError = ''; } catch (error) { video = null; preview.cameraError = error.message; }
  if (video) video.enabled = preview.camOn;
  if (video && preview.blur) await applyBlur(true);
  showPicture();
}

/** Command. Switches the preview to another microphone. */
export async function pickMic(deviceId) {
  preview.micId = deviceId;
  audio?.stop();
  try { audio = await openTrack('audio', deviceId); preview.micError = ''; } catch (error) { audio = null; preview.micError = error.message; }
  if (audio) audio.enabled = preview.micOn;
  openLevel();
}

/** Command. Turns the preview camera picture on or off. */
export function togglePreviewCamera() {
  preview.camOn = !preview.camOn;
  if (video) video.enabled = preview.camOn;
  if (blurHandle) blurHandle.track.enabled = preview.camOn;
}

/** Command. Mutes or unmutes the preview microphone. */
export function togglePreviewMic() {
  preview.micOn = !preview.micOn;
  if (audio) audio.enabled = preview.micOn;
}

/** Command. Starts or stops the blur on the preview picture. Loads the blur code on first use. */
async function applyBlur(on) {
  preview.blurError = '';
  if (on) {
    const {startBlur} = await import('./blur.js');
    if (!blurSupported()) { preview.blurError = 'This browser cannot blur the background.'; preview.blur = false; return; }
    blurHandle = await startBlur(video);
    blurHandle.track.enabled = preview.camOn;
  } else {
    blurHandle?.stop();
    blurHandle = null;
  }
}

/** Command. Sets background blur for the preview (and for the call, which reads preview.blur at join). */
export async function setPreviewBlur(on) {
  if (!video) { preview.blurError = 'There is no camera to blur.'; return; }
  preview.blur = on;
  await applyBlur(on);
  showPicture();
}

/**
 * Command. Hands the open tracks to the call and stops everything else the preview opened. The caller owns the tracks.
 * The blur is stopped here: the call starts its own.
 *
 * @returns {{video: MediaStreamTrack | null, audio: MediaStreamTrack | null}}
 */
export function takeTracks() {
  const tracks = {video, audio};
  video = audio = null;
  stopPreview();
  return tracks;
}

/** Command. Stops the preview: its meter, its blur, and any track not handed over. */
export function stopPreview() {
  clearInterval(levelTimer); levelTimer = null;
  meter?.close(); meter = null;
  blurHandle?.stop(); blurHandle = null;
  video?.stop(); audio?.stop();
  video = audio = null;
  context?.close(); context = null;
  preview.stream = null;
  preview.level = 0;
  preview.status = 'idle';
}
