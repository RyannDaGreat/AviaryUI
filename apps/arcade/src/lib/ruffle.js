// Ruffle, the Flash emulator (npm @ruffle-rs/ruffle 0.8.0), served from this site: scripts/ruffle.mjs copies it to public/ruffle/.
import {gameUrl} from "./urls.js";

export const RUFFLE_VERSION = "0.8.0";  // keep equal to the pinned @ruffle-rs/ruffle in package.json
let loading = null;

/**
 * Command. Loads ruffle.js once (a script tag, so Ruffle finds its .wasm files next to itself). Resolves with Ruffle's `newest()` API.
 *
 * @returns {Promise<{createPlayer: () => HTMLElement}>}
 */
export function loadRuffle() {
  loading ??= new Promise((resolve, reject) => {
    window.RufflePlayer = window.RufflePlayer ?? {};
    window.RufflePlayer.config = {publicPath: gameUrl("ruffle/")};
    const script = Object.assign(document.createElement("script"), {src: gameUrl("ruffle/ruffle.js")});
    script.addEventListener("load", () => resolve(window.RufflePlayer.newest()));
    script.addEventListener("error", () => { loading = null; reject(new Error("Ruffle could not be loaded from ruffle/ruffle.js")); });
    document.head.append(script);
  });
  return loading;
}

/**
 * Pure function. Ruffle URL rewrite rules that send a game's absolute asset URLs (http://host/path) to its bundled copy,
 * games/<slug>/htdocs/<host>/<path>. `base` is the absolute URL of the site folder.
 *
 * @param {{id: string, hosts?: string[]}} game
 * @param {string} base - e.g. "https://x.github.io/suite/arcade/"
 * @returns {Array<[RegExp, string]>}
 *
 * @example rewriteRules({id: "g", hosts: ["a.com"]}, "https://h/arcade/")[0][1] // "https://h/arcade/games/g/htdocs/a.com/$1"
 */
export function rewriteRules(game, base) {
  const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return (game.hosts ?? []).map(host => [new RegExp(`^(?:https?:)?//${escape(host)}/(.*)$`, "i"), `${base}games/${game.id}/htdocs/${host}/$1`]);
}

/** Pure function. Ruffle's load options for a catalogue game. @param {object} game @returns {object} */
export function loadOptions(game) {
  return {
    url: gameUrl(`games/${game.id}/${game.swf}`),
    parameters: game.params ?? "",
    urlRewriteRules: rewriteRules(game, gameUrl("./")),  // "./": the site folder without the page URL's ?theme= query (gameUrl("") kept it and broke every rewritten URL)
    ...PLAYER_OPTIONS,
  };
}

/**
 * Ruffle options every game uses. letterbox "on" shows the bars when the window is not the stage's shape; unmuteOverlay is hidden because the
 * app has its own mute button and the first click in the game starts the sound; the splash screen is Ruffle's own logo, which the app replaces with its loading state.
 */
export const PLAYER_OPTIONS = {
  autoplay: "on", unmuteOverlay: "hidden", splashScreen: false, scale: "showAll", forceScale: true, letterbox: "on", allowScriptAccess: true,
  contextMenu: "rightClickOnly", logLevel: "error", showSwfDownload: false,
};

/** Ruffle's own "hardware acceleration" modal (covers the game and breaks the look) and its big play button (shown when the game is paused). */
const HARDWARE_MODAL_ID = "hardware-acceleration-modal";
const PLAY_BUTTON_ID = "play-button";  // hidden: it would restart a game the app's Pause button still shows as paused. The app's own button is the one control.

/**
 * Command. Adds a style to the player's shadow root that hides the hardware-acceleration modal and the play button,
 * and calls `onWarn` once when Ruffle shows it (it removes the modal's "hidden" class).
 * @param {HTMLElement} element - A ruffle-player element (its shadow root is open).
 * @param {() => void} onWarn - Called when Ruffle would have shown the warning.
 */
export function quietHardwareWarning(element, onWarn) {
  const style = document.createElement("style");
  style.textContent = `#${HARDWARE_MODAL_ID}, #${PLAY_BUTTON_ID} { display: none !important; }`;
  element.shadowRoot.append(style);
  const modal = element.shadowRoot.getElementById(HARDWARE_MODAL_ID);
  const watcher = new MutationObserver(() => {
    if (modal.classList.contains("hidden")) return;
    watcher.disconnect();
    onWarn();
  });
  watcher.observe(modal, {attributes: true, attributeFilter: ["class"]});
}

const PANIC_ID = "panic";  // the element Ruffle puts in its shadow root when a game cannot load or Ruffle crashes ("Something went wrong")

/**
 * Command. Calls `onPanic` once when Ruffle shows its own error panel (missing file, crash). Ruffle reports these on screen only: its load promise does not reject.
 * @param {HTMLElement} element - A ruffle-player element (its shadow root is open).
 * @param {() => void} onPanic - Called once, when the panel appears.
 */
export function watchPanic(element, onPanic) {
  const watcher = new MutationObserver(() => {
    if (!element.shadowRoot.getElementById(PANIC_ID)) return;
    watcher.disconnect();
    onPanic();
  });
  watcher.observe(element.shadowRoot, {childList: true, subtree: true});
}
