/**
 * The page's one audio system, shared by the title screen and the game engine. Browsers start audio only after a user gesture, so
 * `armAudio()` waits for the first press and then starts the context.
 */
import {createAudio} from "../game/audio/audio.js";
import {settings} from "./settings.svelte.js";

export const audio = createAudio();

const GESTURES = ["pointerdown", "keydown", "touchstart"];
const MAX_TITLE_DT = 0.1;  // seconds: a stalled tab must not hand the music scheduler a huge step
let armed = false, titleLoop = 0, titleLast = 0;

/** Command. Start the audio context on the first user gesture (arms once, removes its own listeners). */
export function armAudio() {
  if (armed) return;
  armed = true;
  const fire = () => { for (const name of GESTURES) window.removeEventListener(name, fire, true); audio.resume(); };
  for (const name of GESTURES) window.addEventListener(name, fire, true);
}

/** Command. One title screen frame: apply the volume settings and advance the music. */
function titleFrame(now) {
  titleLoop = requestAnimationFrame(titleFrame);
  const dt = Math.min((now - titleLast) / 1000, MAX_TITLE_DT);
  titleLast = now;
  audio.applySettings(settings.audio);
  audio.update(null, Math.max(0, dt));
}

/** Command. Play the title music (there is no game, so this loop drives the audio system). */
export function startTitleMusic() {
  if (titleLoop) return;
  armAudio();
  audio.playTitle();
  titleLast = performance.now();
  titleLoop = requestAnimationFrame(titleFrame);
}

/** Command. Stop the title music and its loop (the game engine drives the audio system from here). */
export function stopTitleMusic() {
  cancelAnimationFrame(titleLoop);
  titleLoop = 0;
  audio.stopTitle();
}
