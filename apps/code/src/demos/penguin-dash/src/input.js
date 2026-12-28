// Keyboard, mouse and touch controls, turned into game actions.
import {unlockAudio, toggleMute} from "./audio.js";

const SLIDE_ZONE = 0.35;   // on touch screens, holding the left 35% of the screen slides; the rest jumps

const JUMP_KEYS = new Set(["Space", "ArrowUp", "KeyW"]);
const SLIDE_KEYS = new Set(["ArrowDown", "KeyS"]);
const PAUSE_KEYS = new Set(["KeyP", "Escape"]);

export class Input {
  /**
   * Command. Listens on the canvas and window and calls the game's action methods.
   *
   * @param {HTMLCanvasElement} canvas - Receives pointer events
   * @param {import("./game.js").Game} game - Gets pressJump / releaseJump / setSlide / togglePause
   */
  constructor(canvas, game) {
    this.slidePointer = null;
    window.addEventListener("keydown", (e) => {
      unlockAudio();
      if (JUMP_KEYS.has(e.code) || e.code === "Enter") {
        e.preventDefault();
        if (!e.repeat) game.pressJump();
      } else if (SLIDE_KEYS.has(e.code)) {
        e.preventDefault();
        game.setSlide(true);
      } else if (PAUSE_KEYS.has(e.code) && !e.repeat) {
        game.togglePause();
      } else if (e.code === "KeyM" && !e.repeat) {
        game.toast(toggleMute() ? "Sound off" : "Sound on");
      }
    });
    window.addEventListener("keyup", (e) => {
      if (JUMP_KEYS.has(e.code) || e.code === "Enter") game.releaseJump();
      if (SLIDE_KEYS.has(e.code)) game.setSlide(false);
    });
    canvas.addEventListener("pointerdown", (e) => {
      unlockAudio();
      canvas.focus();
      canvas.setPointerCapture(e.pointerId);
      const rect = canvas.getBoundingClientRect();
      const inSlideZone = e.pointerType !== "mouse" && (e.clientX - rect.left) / rect.width < SLIDE_ZONE;
      if (inSlideZone && game.state === "playing") {
        this.slidePointer = e.pointerId;
        game.setSlide(true);
      } else {
        game.pressJump();
      }
    });
    const release = (e) => {
      if (e.pointerId === this.slidePointer) {
        this.slidePointer = null;
        game.setSlide(false);
      } else {
        game.releaseJump();
      }
    };
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", release);
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  }
}
