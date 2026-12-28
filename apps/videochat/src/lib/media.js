/*
  Camera, microphone and screen: what this page may use, device lists, capture, and plain error messages.
  The camera and the microphone need a secure context (https or localhost). Over plain http the page has no
  navigator.mediaDevices at all, so every function here that needs it says so instead of failing silently.
*/

const IDEAL_WIDTH = 1280;
const IDEAL_HEIGHT = 720;
const IDEAL_FRAME_RATE = 30;

export const INSECURE_MESSAGE = 'This page is on plain http. Calls with other people need https or localhost, and so do the camera and the microphone. The Solo preview works here.';
export const NO_CAMERA_MESSAGE = 'The camera and microphone need https or localhost.';

/**
 * Query. What this page can do. `calls` is whether the peer-to-peer connection can start: Trystero needs the browser's
 * crypto (crypto.subtle), which exists only in a secure context. Without it a real call fails, so the page says so first.
 * @returns {{secure: boolean, calls: boolean, camera: boolean, screen: boolean}}
 */
export function capabilities() {
  const devices = navigator.mediaDevices;
  return {secure: window.isSecureContext, calls: Boolean(globalThis.crypto?.subtle), camera: Boolean(devices?.getUserMedia), screen: Boolean(devices?.getDisplayMedia)};
}

/**
 * Pure function. A plain-words message for a getUserMedia or getDisplayMedia error.
 *
 * @param {{name?: string, message?: string}} error
 * @param {string} what - "camera", "microphone" or "screen"
 * @returns {string}
 *
 * @example describeMediaError({name: 'NotAllowedError'}, 'camera') // "The camera is blocked. Allow it in the address bar, then try again."
 * @example describeMediaError({name: 'NotFoundError'}, 'microphone') // "No microphone was found."
 */
export function describeMediaError(error, what) {
  switch (error?.name) {
    case 'NotAllowedError': return `The ${what} is blocked. Allow it in the address bar, then try again.`;
    case 'NotFoundError': return `No ${what} was found.`;
    case 'NotReadableError': return `The ${what} is in use by another program.`;
    case 'OverconstrainedError': return `The chosen ${what} is not available. Pick another one.`;
    default: return `The ${what} failed: ${error?.message ?? error}`;
  }
}

/**
 * Pure function. getUserMedia constraints for one device kind.
 *
 * @param {string | null} deviceId - a chosen device, or null for the default
 * @param {'video' | 'audio'} kind
 * @returns {object}
 *
 * @example mediaConstraints(null, 'audio') // {echoCancellation: true, noiseSuppression: true}
 * @example mediaConstraints('abc', 'audio').deviceId // {exact: 'abc'}
 */
export function mediaConstraints(deviceId, kind) {
  const base = kind === 'video'
    ? {width: {ideal: IDEAL_WIDTH}, height: {ideal: IDEAL_HEIGHT}, frameRate: {ideal: IDEAL_FRAME_RATE}}
    : {echoCancellation: true, noiseSuppression: true};
  return deviceId ? {...base, deviceId: {exact: deviceId}} : base;
}

/**
 * Command. Opens one capture track (camera or microphone). Throws with a plain message when it cannot.
 *
 * @param {'video' | 'audio'} kind
 * @param {string | null} deviceId - chosen device, or null
 * @returns {Promise<MediaStreamTrack>}
 */
export async function openTrack(kind, deviceId) {
  const what = kind === 'video' ? 'camera' : 'microphone';
  if (!capabilities().camera) throw new Error(NO_CAMERA_MESSAGE);
  try {
    const stream = await navigator.mediaDevices.getUserMedia({[kind]: mediaConstraints(deviceId, kind)});
    return stream.getTracks()[0];
  } catch (error) {
    throw new Error(describeMediaError(error, what), {cause: error});
  }
}

/**
 * Command. Opens the screen picker and returns the stream. Throws with a plain message; a cancelled picker throws
 * an Error named "AbortError" so the caller can treat it as a choice, not a failure.
 *
 * @returns {Promise<MediaStream>}
 */
export async function openScreen() {
  if (!capabilities().screen) throw new Error('Screen sharing needs https or localhost, and a browser that supports it.');
  try {
    return await navigator.mediaDevices.getDisplayMedia({video: true});
  } catch (error) {
    if (error.name === 'NotAllowedError') throw Object.assign(new Error('Screen share cancelled.'), {name: 'AbortError'});
    throw new Error(describeMediaError(error, 'screen'), {cause: error});
  }
}

/**
 * Query. Lists capture devices. Names are empty until the page has had permission once.
 *
 * @returns {Promise<{cameras: {value: string, label: string}[], microphones: {value: string, label: string}[]}>}
 */
export async function listDevices() {
  if (!navigator.mediaDevices?.enumerateDevices) return {cameras: [], microphones: []};
  const devices = await navigator.mediaDevices.enumerateDevices();
  return {cameras: deviceItems(devices, 'videoinput', 'Camera'), microphones: deviceItems(devices, 'audioinput', 'Microphone')};
}

/**
 * Pure function. Dropdown items for one kind of device; unnamed devices get a numbered name.
 *
 * @param {{kind: string, deviceId: string, label: string}[]} devices
 * @param {string} kind - "videoinput" or "audioinput"
 * @param {string} fallback - name stem for an unnamed device
 * @returns {{value: string, label: string}[]}
 *
 * @example deviceItems([{kind: 'audioinput', deviceId: 'a', label: 'USB mic'}, {kind: 'videoinput', deviceId: 'b', label: ''}], 'audioinput', 'Microphone') // [{value: 'a', label: 'USB mic'}]
 * @example deviceItems([{kind: 'videoinput', deviceId: 'b', label: ''}], 'videoinput', 'Camera') // [{value: 'b', label: 'Camera 1'}]
 */
export function deviceItems(devices, kind, fallback) {
  return devices.filter(device => device.kind === kind && device.deviceId)
    .map((device, index) => ({value: device.deviceId, label: device.label || `${fallback} ${index + 1}`}));
}

/**
 * Query. True if the browser can run background blur: canvas.captureStream and WebAssembly exist.
 *
 * @returns {boolean}
 *
 * @example blurSupported() // true in current Chrome, Firefox and Safari
 */
export function blurSupported() {
  return typeof HTMLCanvasElement !== 'undefined'
    && typeof HTMLCanvasElement.prototype.captureStream === 'function'
    && typeof WebAssembly === 'object';
}
