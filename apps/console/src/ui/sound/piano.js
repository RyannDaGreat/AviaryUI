// The computer keyboard as a piano, in the classic tracker layout. Keys are matched by KeyboardEvent.code (the key's
// place), so the layout works on every keyboard language: the bottom letter row is one octave (white keys Z X C V B N M,
// black keys on the row above), the top letter row is the next octave (white keys Q W E R T Y U, black keys on the digits).

/** Semitone above the base octave's C for each key place. */
export const PIANO_KEYS = {
  KeyZ: 0, KeyS: 1, KeyX: 2, KeyD: 3, KeyC: 4, KeyV: 5, KeyG: 6, KeyB: 7, KeyH: 8, KeyN: 9, KeyJ: 10, KeyM: 11,
  Comma: 12, KeyL: 13, Period: 14, Semicolon: 15, Slash: 16,
  KeyQ: 12, Digit2: 13, KeyW: 14, Digit3: 15, KeyE: 16, KeyR: 17, Digit5: 18, KeyT: 19, Digit6: 20, KeyY: 21, Digit7: 22, KeyU: 23,
  KeyI: 24, Digit9: 25, KeyO: 26, Digit0: 27, KeyP: 28,
};

/**
 * Pure function. Semitone above the base octave's C that a key plays, or null for a key that is no piano key.
 *
 * @param {string} code - KeyboardEvent.code
 * @returns {number|null}
 *
 * @example pianoSemitone("KeyZ") // 0
 * @example pianoSemitone("Digit2") // 13
 * @example pianoSemitone("KeyA") // null
 */
export function pianoSemitone(code) {
  return code in PIANO_KEYS ? PIANO_KEYS[code] : null;
}
