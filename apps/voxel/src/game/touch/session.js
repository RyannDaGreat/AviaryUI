/**
 * Phone and tablet behaviour of the page around the game: no page zoom or scroll, sound that starts on the first tap, a screen that stays awake while you play,
 * and the game that lets go of the pads when the page is hidden. Each function adds listeners and returns the function that removes them.
 */

/**
 * Command. Stops the browser's own touch gestures from taking over the game: pinch zoom (iOS Safari ignores `user-scalable=no` and sends `gesturestart`),
 * double-tap zoom and the rubber-band scroll. CSS (voxel.css: touch-action, overscroll-behavior) does the rest.
 * @returns {() => void} remover
 */
export function blockPageGestures() {
  const stop = e => e.preventDefault();
  const pinch = e => { if (e.touches.length > 1) e.preventDefault(); }; // two fingers anywhere on the page are a pinch, never a game input
  addEventListener("gesturestart", stop, {passive: false});
  addEventListener("gesturechange", stop, {passive: false});
  addEventListener("touchmove", pinch, {passive: false});
  return () => { removeEventListener("gesturestart", stop); removeEventListener("gesturechange", stop); removeEventListener("touchmove", pinch); };
}

/**
 * Command. Starts the sound on a touch: iOS Safari wants the audio context resumed inside a touchend or click handler, and a silent-switch phone plays
 * nothing unless the page asks for the "playback" audio session. Calls `startContext` on every tap until the sound runs (a gesture that came too early is retried).
 * @param {{audio: {startContext: () => void, running?: boolean}}} game
 * @returns {() => void} remover
 */
export function unlockAudioOnTouch(game) {
  if (navigator.audioSession) navigator.audioSession.type = "playback"; // iOS 17+: sound plays with the silent switch on
  const unlock = () => game.audio.startContext();
  for (const type of ["touchend", "click"]) addEventListener(type, unlock, {capture: true, passive: true});
  return () => { for (const type of ["touchend", "click"]) removeEventListener(type, unlock, {capture: true}); };
}

/**
 * Command. Keeps the screen awake while `wanted()` is true (a phone dims and locks the screen while a game is played with thumbs). Where the browser has no Wake
 * Lock API nothing happens; a refusal (battery saver) is written to the console. A lock is dropped by the browser when the page is hidden, so it is asked for again.
 * @param {() => boolean} wanted
 * @returns {{update: () => void, stop: () => void}} `update` after `wanted` may have changed
 */
export function keepAwake(wanted) {
  let lock = null;
  const update = async () => {
    if (!("wakeLock" in navigator)) return;
    if (wanted() && !lock && !document.hidden) {
      try { lock = await navigator.wakeLock.request("screen"); lock.addEventListener("release", () => { lock = null; }); }
      catch (err) { console.warn("Penguin Voxel: the screen could not be kept awake:", err); }
    } else if (!wanted() && lock) { const held = lock; lock = null; await held.release(); }
  };
  document.addEventListener("visibilitychange", update);
  return {update, stop: () => { document.removeEventListener("visibilitychange", update); lock?.release(); }};
}

/**
 * Command. When the page is hidden (a call, the home gesture, another tab) the game lets go of the pointer, so a finger that never lifts cannot keep a button held.
 * @param {{input: {release: () => void}}} game
 * @returns {() => void} remover
 */
export function releaseWhenHidden(game) {
  const hide = () => { if (document.hidden) game.input.release(); };
  document.addEventListener("visibilitychange", hide);
  return () => document.removeEventListener("visibilitychange", hide);
}

/**
 * Query. Whether the page can go fullscreen. iPhone Safari has no element fullscreen (iPad does); there the way is Share, Add to Home Screen.
 * @returns {boolean}
 */
export const canFullscreen = () => !!(document.documentElement.requestFullscreen ?? document.documentElement.webkitRequestFullscreen);

/**
 * Command. Asks to keep the screen landscape (works in fullscreen on Android Chrome; iOS has no orientation lock). Refusals are reported to the caller.
 * @returns {Promise<void>}
 */
export async function lockLandscape() {
  if (!screen.orientation?.lock) return;
  await screen.orientation.lock("landscape");
}
