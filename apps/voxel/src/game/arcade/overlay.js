/**
 * The logic of the cabinet overlay, without a page: which state it is in, whether the game next to this page really is a sibling app, when the game
 * has gone somewhere else, and how an Escape press inside the game's frame reaches the game's own Escape stack (aviary/javascript/escape.js).
 * ui/Cabinet.svelte holds the frame and the buttons and calls these.
 */

/** The states of the overlay. */
export const CLOSED = "closed", CHECKING = "checking", PLAYING = "playing", MISSING = "missing";

/** What the overlay says when the games are not next to the page (a dev server, or the game opened alone). */
export const MISSING_TEXT = "The games open when the suite is hosted. This copy of the game runs by itself, so the cabinet has nothing to play.";

/** The transitions: state -> event -> next state. Anything else is a bug in the caller, and `nextState` throws. */
const TRANSITIONS = {
  [CLOSED]: {open: CHECKING, close: CLOSED, left: CLOSED, found: CLOSED, missing: CLOSED},  // a check that ends after the overlay closed changes nothing
  [CHECKING]: {found: PLAYING, missing: MISSING, close: CLOSED},
  [PLAYING]: {close: CLOSED, left: CLOSED},
  [MISSING]: {close: CLOSED},
};

/**
 * Pure function. The state after an event.
 *
 * @param {string} state - CLOSED, CHECKING, PLAYING or MISSING
 * @param {string} event - open, found, missing, left (the game went to another page) or close
 * @returns {string}
 *
 * @example nextState(CLOSED, "open") // "checking"
 * @example nextState(CHECKING, "found") // "playing"
 * @example nextState(PLAYING, "left") // "closed"
 * @example nextState(CLOSED, "found") // "closed" (the player closed it before the answer came)
 * @example nextState(PLAYING, "open") // throws: nothing opens twice
 */
export function nextState(state, event) {
  const next = TRANSITIONS[state]?.[event];
  if (next === undefined) throw new Error(`cabinet overlay: "${event}" is not possible while ${state}`);
  return next;
}

/**
 * Pure function. The text of an HTML page's title, or "" when it has none.
 *
 * @example pageTitle('<html><head><title>Penguin Pinball</title></head>') // "Penguin Pinball"
 * @example pageTitle("<p>no head</p>") // ""
 */
export const pageTitle = html => /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1].trim() ?? "";

/**
 * Pure function. Whether a fetched page is a sibling app and not a missing page. A dev server answers every unknown path with the game's own page, so a
 * 200 alone proves nothing: the sibling has a title of its own.
 *
 * @param {{ok: boolean, html: string}} answer - the status and body of the request
 * @param {string} ownTitle - the title of this page
 * @returns {boolean}
 *
 * @example isSibling({ok: true, html: "<title>Penguin Pinball</title>"}, "Penguin Voxel") // true
 * @example isSibling({ok: true, html: "<title>Penguin Voxel</title>"}, "Penguin Voxel") // false (the dev server's fallback page)
 * @example isSibling({ok: false, html: "Not found"}, "Penguin Voxel") // false
 */
export const isSibling = ({ok, html}, ownTitle) => ok && pageTitle(html) !== "" && pageTitle(html) !== ownTitle;

/**
 * Pure function. Whether the frame now shows another page than the one it was opened on (a game's Penguin Suite button goes to the hub, a path change
 * counts, the hash and query of the game's own use do not).
 *
 * @param {string} startHref - the address the frame was opened on
 * @param {string} nowHref - the address it shows now
 * @returns {boolean}
 *
 * @example leftGame("http://h/pinball/", "http://h/pinball/?table=2#play") // false
 * @example leftGame("http://h/pinball/", "http://h/") // true (the hub)
 */
export const leftGame = (startHref, nowHref) => new URL(startHref).pathname !== new URL(nowHref).pathname;

/**
 * Command. Sends the Escape keys pressed inside a frame to the page that holds it, so the page's Escape stack closes the overlay as it closes any other
 * layer. Why: a key pressed while the frame has focus goes to the frame's document only, and the stack listens on the page. The frame never sees the
 * Escape (capture phase, stopped), so a game that pauses on Escape does not do both. Same-origin frames only (the suite is one site).
 *
 * @param {{addEventListener: Function, removeEventListener: Function}} frameWindow - the frame's window
 * @param {{dispatchEvent: Function}} pageWindow - the page's window
 * @param {(type: string, init: object) => object} makeEvent - makes a key event (`new KeyboardEvent`)
 * @returns {() => void} stops forwarding
 */
export function forwardEscape(frameWindow, pageWindow, makeEvent) {
  const forward = event => {
    if (event.key !== "Escape") return;
    event.preventDefault(); event.stopImmediatePropagation();
    pageWindow.dispatchEvent(makeEvent(event.type, {key: event.key, code: event.code, repeat: event.repeat, bubbles: true, cancelable: true}));
  };
  for (const type of ["keydown", "keyup"]) frameWindow.addEventListener(type, forward, {capture: true});
  return () => { for (const type of ["keydown", "keyup"]) frameWindow.removeEventListener(type, forward, {capture: true}); };
}
