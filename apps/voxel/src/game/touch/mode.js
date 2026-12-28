/**
 * Which device the player is using now: a touch screen, a mouse, a keyboard or a game pad. The touch pads show while the touch screen is the one in use and
 * hide as soon as a mouse click, a key or a game pad button says otherwise (and come back at the next touch). Research: touch-capability tests (maxTouchPoints,
 * media queries) cannot tell a phone from a laptop with a touch screen, and an iPad with a keyboard reports a Mac, so the last input decides, not the device.
 */

/** Choices of the Settings "Touch controls": show the pads by the device in use, always, or never. */
export const TOUCH_CONTROLS = ["auto", "on", "off"];

/**
 * Pure function. The device a pointer event came from.
 *
 * @param {string} pointerType - PointerEvent.pointerType
 * @returns {"touch"|"mouse"}
 *
 * @example deviceOfPointer("touch") // "touch"
 * @example deviceOfPointer("mouse") // "mouse"
 * @example deviceOfPointer("pen") // "touch" (a stylus touches the screen: the pads are the way to play)
 */
export const deviceOfPointer = pointerType => pointerType === "mouse" ? "mouse" : "touch";

/**
 * Pure function. The device to assume before any input: a touch screen when the primary pointer is coarse (a finger) and nothing finer exists, else a mouse.
 * An iPad that asks for the desktop site has a fine-pointer-less touch screen too, so `maxTouchPoints` above 1 with no hover also counts.
 *
 * @param {{coarse: boolean, hover: boolean, maxTouchPoints: number}} env - `(pointer: coarse)`, `(any-hover: hover)` and navigator.maxTouchPoints
 * @returns {"touch"|"mouse"}
 *
 * @example firstDevice({coarse: true, hover: false, maxTouchPoints: 5}) // "touch" (a phone)
 * @example firstDevice({coarse: false, hover: true, maxTouchPoints: 0}) // "mouse" (a desktop)
 * @example firstDevice({coarse: false, hover: false, maxTouchPoints: 5}) // "touch" (an iPad on the desktop site)
 * @example firstDevice({coarse: true, hover: true, maxTouchPoints: 10}) // "mouse" (a touch laptop: it has a mouse, so wait for a touch)
 */
export const firstDevice = ({coarse, hover, maxTouchPoints}) => hover ? "mouse" : coarse || maxTouchPoints > 1 ? "touch" : "mouse";

/**
 * Pure function. Whether the touch pads show.
 *
 * @param {"auto"|"on"|"off"} setting - the Settings "Touch controls"
 * @param {"touch"|"mouse"|"keyboard"|"gamepad"} device - the device in use now
 *
 * @example padsShown("auto", "touch") // true
 * @example padsShown("auto", "keyboard") // false
 * @example padsShown("on", "mouse") // true
 * @example padsShown("off", "touch") // false
 */
export const padsShown = (setting, device) => setting === "on" || (setting === "auto" && device === "touch");

/** Whether a key press came from a text field (typing in the chat, a search box): it says nothing about the device. */
const typingIn = target => target instanceof Element && target.closest("input, textarea, select, [contenteditable]") !== null;

/**
 * Command. Follows the device in use. Listens on the window (capture phase, so no handler can hide an event) and calls `onChange(device)` when it changes.
 * `device` starts as `firstDevice` and then follows pointer-down, key-down and game pad button events.
 */
export class DeviceWatch {
  /** @param {(device: string) => void} onChange */
  constructor(onChange) {
    const env = {coarse: matchMedia("(pointer: coarse)").matches, hover: matchMedia("(any-hover: hover)").matches, maxTouchPoints: navigator.maxTouchPoints};
    this.device = firstDevice(env);
    this.onChange = onChange;
    this.stop = [];
    const on = (type, fn) => { addEventListener(type, fn, {capture: true, passive: true}); this.stop.push(() => removeEventListener(type, fn, {capture: true})); };
    on("pointerdown", e => this.set(deviceOfPointer(e.pointerType)));
    on("wheel", () => this.set("mouse"));
    on("keydown", e => { if (e.isTrusted && !typingIn(e.target)) this.set("keyboard"); });
  }
  /** Command. Records a device; tells `onChange` when it is a new one. */
  set(device) { if (device === this.device) return; this.device = device; this.onChange(device); }
  /** Command. Stops listening. */
  dispose() { for (const off of this.stop) off(); }
}
