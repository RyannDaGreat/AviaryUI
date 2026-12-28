/**
 * The modal stack: the ONE place that knows what Escape does. Every surface that can be open over the game (a dialog, a dropdown, the
 * chat line, the palette, the pause card, a creature card, a banner, a key being rebound...) adds a layer while it is open. One Escape
 * press closes exactly one layer, the one added last, and does nothing else: no second close, no pause card, no pointer fight.
 * With no layer open the press goes on to the app (the game's own Escape).
 *
 * Pointer lock is handled here too, so no surface has to know about it: `escapeClosingNow` (an Escape press that closed a layer is still
 * going on: do not take the pointer again, the browser takes it back), and `lockLost` (what a lost pointer lock means). A new surface
 * that uses `Modal` or `escapeLayer` gets all of it for free. One that opens without a layer is caught by `startEscapeGuard`.
 *
 * One window listener in the capture phase, added when this module loads, so it runs before every other key handler: an element
 * inside a layer (a text field, a dropdown inside a dialog, a native dialog's own cancel) cannot take the press first.
 *
 * Layer kinds (the third argument of `escapeLayer`):
 *   "menu"    - holds the pointer while open (game.uiOpen): dialogs, dropdowns, the chat line, the palette, a key being rebound.
 *   "card"    - an overlay over a game that still holds the pointer: a creature card, the Tank Arena result, an error banner.
 *               The browser's own Escape (it gives the pointer back and the page gets no key) closes the top one of these.
 *   "pause"   - the pause card.
 *   "blocker" - a screen nothing can dismiss (loading, death): Escape does nothing. It never counts as a menu for the lock policy.
 */

export const MENU = "menu", CARD = "card", PAUSE = "pause", BLOCKER = "blocker";
/** What a lost pointer lock means: back in the game (waiting for a click), or the pause card. */
export const BACK = "back";
/** How often the guard looks for a surface that opened without a layer. */
const GUARD_MS = 250;
/** Looks in a row that must agree before the guard reports (a surface that is still mounting has no layer yet). */
const GUARD_STRIKES = 2;

const layers = [];
/** True from the keydown of an Escape press that closed a layer until two frames after its keyup (see escapeClosingNow). */
let closingPress = false;
let reportFault = text => console.error(`[modal stack] ${text}`);

/**
 * Command. Adds a layer on top of the stack. Returns the function that removes it; call it when the thing closes in any way.
 *
 * @param {(() => void) | null} close - closes the thing; called on Escape while this layer is on top. null for a "blocker".
 * @param {string} [name] - what it is, for the diagnostics (`escapeStack`) and the guard's report
 * @param {"menu" | "card" | "pause" | "blocker"} [kind]
 * @returns {() => void}
 *
 * @example
 *   $effect(() => { if (open) return escapeLayer(() => { open = false; }, "my panel"); });  // a Svelte 5 effect removes it on close
 */
export function escapeLayer(close, name = "unnamed", kind = MENU) {
  const layer = {close, name, kind};
  layers.push(layer);
  return () => { const at = layers.indexOf(layer); if (at >= 0) layers.splice(at, 1); };
}

/** Query. How many layers are open. @example escapeDepth() // 0 in gameplay, 2 with a dropdown open inside Settings */
export const escapeDepth = () => layers.length;

/** Query. The open layers, bottom first, as "kind: name". @example escapeStack() // ["menu: dialog: Settings", "menu: dropdown"] */
export const escapeStack = () => layers.map(l => `${l.kind}: ${l.name}`);

/**
 * Query. Whether the Escape press going on now closed a layer: from its keydown until two frames after its keyup. Why: a browser also
 * uses that same press to give back a locked pointer, and its "pointer unlocked" event can come before or after the layer closes; an
 * app asks this to treat that unlock as part of closing the layer, not as a separate Escape, and not to take the pointer again during it
 * (a lock taken in that press is dropped again by the browser).
 *
 * @returns {boolean}
 * @example escapeClosingNow() // false in gameplay; true right after Escape closed a dialog
 */
export const escapeClosingNow = () => closingPress;

/**
 * Command. The pointer lock was lost: says what that means. Closes the top "card" first when only cards and blockers are open (the
 * browser's Escape gave the pointer back and the page got no key, so the card is what that Escape closes).
 *
 * @returns {"back" | "pause"} BACK: Escape closed something, or a menu is open (back in the game, click to resume). "pause": nothing was open.
 * @example lockLost() // "pause" in plain gameplay; BACK while a dialog is open, or just after Escape closed one
 */
export function lockLost() {
  if (closingPress) return BACK;
  if (layers.some(l => l.kind === MENU || l.kind === PAUSE)) return BACK;
  const card = layers.findLast(l => l.kind === CARD);
  if (card) { layers.splice(layers.indexOf(card), 1); card.close(); return BACK; }
  return "pause";
}

/** Command. Escape closes the top layer and stops the press there; with no layer it goes on. A key held down acts once: its repeats do nothing. */
function onKeydown(event) {
  if (event.key !== "Escape") return;
  if (event.repeat) { event.preventDefault(); event.stopImmediatePropagation(); return; }
  if (!layers.length) return;
  event.preventDefault(); event.stopImmediatePropagation();
  const top = layers.at(-1);
  if (top.kind === BLOCKER) return;
  layers.pop();
  closingPress = true;
  top.close();
}

/** Command. The press ends two frames after its keyup (an unlock event the browser queued for it still counts as part of it). */
function onKeyup(event) {
  if (event.key !== "Escape" || !closingPress) return;
  requestAnimationFrame(() => requestAnimationFrame(() => { closingPress = false; }));
}

/** Command. Sets what the guard does with a report (default: console.error). The app turns it into its error banner. @param {(text: string) => void} fn */
export function onEscapeFault(fn) { reportFault = fn; }

let guardTimer = 0;

/**
 * Command. The guard: reports a surface that opened over the game without joining the stack. Every GUARD_MS it looks at two things: the
 * game says a menu holds the pointer (`isUiOpen`) but no "menu" or "blocker" layer is open; or more native dialogs are open than menu layers (each
 * dialog adds one). Such a surface would take Escape wrong (the pause card, or a second close). Two looks in a row, so a surface that is still
 * mounting is not reported; one report per episode; not while an Escape press that closed something is going on. Call once; a second call replaces the first.
 *
 * @param {() => boolean} isUiOpen - whether a menu holds the pointer (game.uiOpen)
 * @returns {() => void} stops the guard
 * @example startEscapeGuard(() => game.uiOpen)
 */
export function startEscapeGuard(isUiOpen) {
  clearInterval(guardTimer);
  let strikes = 0, reported = false;
  guardTimer = setInterval(() => {
    if (closingPress) { strikes = 0; return; }  // a dialog closed by Escape has lost its layer a moment before its close event runs (a busy page can take long over it)
    const holdsPointer = isUiOpen() && !layers.some(l => l.kind === MENU || l.kind === BLOCKER);
    const bareDialog = document.querySelectorAll("dialog[open]").length > layers.filter(l => l.kind === MENU).length;  // every dialog adds one menu layer
    strikes = holdsPointer || bareDialog ? strikes + 1 : 0;
    if (!strikes) reported = false;
    if (strikes < GUARD_STRIKES || reported) return;
    reported = true;
    reportFault(holdsPointer
      ? "A surface took the pointer (uiOpen) but did not add a layer to the Escape stack: Escape would pause the game or close the wrong thing. Use Modal, or escapeLayer()."
      : "A dialog is open without a layer on the Escape stack: Escape would not close it right. Use Modal, or escapeLayer().");
  }, GUARD_MS);
  return () => clearInterval(guardTimer);
}

addEventListener("keydown", onKeydown, {capture: true});
addEventListener("keyup", onKeyup, {capture: true});
addEventListener("blur", () => { closingPress = false; });  // a keyup lost to another window
