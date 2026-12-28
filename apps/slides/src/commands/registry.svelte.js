/**
 * The one command registry of Penguin Slides. Every action the app offers is registered once (the lists are in this
 * folder, gathered by index.svelte.js); that one list feeds the keyboard, the command palette, the shortcut bar, the
 * shortcut text in menus and titles, and the shortcuts dialog. No other module keeps a key table.
 *
 * Commands read the app through `context` (view, selection, text editing, tool, show running, focus). Their
 * predicates (`when`, `enabled`, `hint`, `keyWhen`) read it, so the palette and the bar follow the app as it changes.
 */
import {createRegistry, ACTIVATES, isTyping, keyLabel} from "../aviary/javascript/commands.js";
import {app, canUndoRedo} from "../lib/state/app.svelte.js";
import {chrome} from "../lib/state/chrome.svelte.js";
import {canvasMode, guides} from "../canvas/view.svelte.js";
import {canvasEditing} from "../canvas/commands.svelte.js";
import {hasTextTarget} from "../lib/text/commands.js";
import {textSession} from "../lib/text/session.svelte.js";
import {showSession} from "../show/player.svelte.js";
import {panes} from "../design/view-prefs.svelte.js";

/** Query. Whether a plain Space or Enter belongs to the focused control (a button the key activates). While a show runs the show owns both. */
const keepsKey = event => !showSession.player && Boolean(event.target?.closest?.(ACTIVATES));

export const commands = createRegistry({activates: {Space: keepsKey, Enter: keepsKey}});

/**
 * Where the keyboard focus is, kept by focus events so predicates and the bar can read it reactively:
 * "canvas" (the page, or the slide canvas), "rail" (the slide list or master list), "editor" (the text being edited),
 * "field" (any other text field), "other" (a button or menu). `slideList` is true in the slide rail and the sorter.
 */
export const focus = $state({region: "canvas", slideList: false});

/**
 * Pure function. The focus region of an element: see `focus`.
 *
 * @param {Element|null} element - the focused element, or null for the page
 * @returns {{region: string, slideList: boolean}}
 * @example regionOf(null) // {region: "canvas", slideList: false}
 */
function regionOf(element) {
  if (!element || element === document.body) return {region: "canvas", slideList: false};
  const slideList = Boolean(element.closest(".slide-list"));
  if (element.closest(".tb-editor")) return {region: "editor", slideList};
  if (isTyping(element)) return {region: "field", slideList};
  if (element.closest(".rail")) return {region: "rail", slideList};
  if (element.closest(".canvas")) return {region: "canvas", slideList};
  return {region: "other", slideList};
}

/** What the commands read: the live app state, through getters (so a $derived that reads a predicate reruns on change). */
export const context = {
  get view() { return app.view; },
  get reading() { return app.reading; },
  get ribbon() { return app.ribbon; },
  get pane() { return app.pane; },
  get slides() { return app.deck.slides.length; },
  get slideIndex() { return app.slideIndex; },
  get hasSlide() { return Boolean(app.deck.slides[app.slideIndex]); },
  get selected() { return app.selection.length; },
  get editingText() { return Boolean(app.editingTextId); },
  get tool() { return app.tool; },
  get cropping() { return Boolean(canvasMode.crop); },
  get inGroup() { return Boolean(canvasMode.group); },
  get canvas() { return canvasEditing(); },
  get text() { return hasTextTarget(); },
  get editor() { return textSession.editor !== null; },
  get showing() { return showSession.player !== null; },
  get focus() { return focus.region; },
  get slideList() { return focus.slideList; },
  get canUndo() { return canUndoRedo().undo; },
  get canRedo() { return canUndoRedo().redo; },
  get dirty() { return app.dirty; },
  get mode() { return chrome.mode; },
  get family() { return chrome.family; },
  get themeId() { return app.deck.theme.id; },
  get snap() { return guides.snap; },
  get grid() { return guides.grid; },
  get rulers() { return guides.rulers; },
  get notes() { return panes.notes; },
  get side() { return panes.side; },
};

/**
 * Pure function. A command spec whose action ignores the context the registry passes in (so `run: undo` cannot receive
 * a context as an argument).
 *
 * @param {{run?: Function}} spec
 * @returns {object} The spec, with `run` called without arguments (a native spec stays as it is).
 * @example define({id: "x", label: "X", run: n => n}).run("ignored") // undefined
 */
export const define = spec => spec.run ? {...spec, run: () => spec.run()} : spec;

/**
 * Pure function. A shortcut as text for a menu or a tooltip: "Ctrl+Shift+Z" (or "⌘⇧Z" on a Mac).
 *
 * @param {string[]|undefined} keys
 * @returns {string|undefined}
 * @example shortcutOf(["Mod", "Shift", "Z"]) // "Ctrl+Shift+Z"
 * @example shortcutOf(["Delete"]) // "Del"
 * @example shortcutOf(undefined) // undefined
 */
export function shortcutOf(keys) {
  if (!keys) return undefined;
  return keys.map(key => keyLabel(key)).join(keyLabel("Mod") === "⌘" ? "" : "+");
}

/** Query. The shortcut text of the command with this id, e.g. shortcutText("save") === "Ctrl+S". */
export const shortcutText = id => shortcutOf(commands.get(id).keys);

/**
 * Query. A control's tooltip: its words, then its shortcut in brackets, both from the registry.
 *
 * @param {string} id - command id
 * @param {string} [words] - tooltip words (default: the command's label)
 * @returns {string}
 * @example titleOf("bold") // "Bold (Ctrl+B)"
 * @example titleOf("bold", "Make bold") // "Make bold (Ctrl+B)"
 */
export function titleOf(id, words = commands.get(id).label) {
  const keys = shortcutText(id);
  return keys ? `${words} (${keys})` : words;
}

/** Command. Run a command by id, as a button's click does (the canvas context menu uses this). @param {string} id */
export function runCommand(id) {
  commands.run(id, context);
}

/**
 * Command. Listen to the keyboard and to focus changes (call once from main.js, before the app mounts). One window
 * keydown listener dispatches to the registry; an open dialog owns the keyboard.
 */
export function installCommands() {
  const track = element => Object.assign(focus, regionOf(element));
  addEventListener("focusin", event => track(event.target));
  // A focused node that Svelte removes fires focusout in the middle of the teardown, where state may not change: do it just after.
  addEventListener("focusout", event => { if (!event.relatedTarget) queueMicrotask(() => track(document.activeElement)); });  // the page (body) when nothing else took the focus
  addEventListener("keydown", event => {
    if (document.querySelector("dialog[open]")) return;
    commands.keydown(event, context);
  });
}

/**
 * Command. Register commands that a component owns (they need its local state). Call from onMount and return the result,
 * so they go away with the component.
 *
 * @param {string} group - the palette group name, e.g. "Presenter"
 * @param {object[]} specs - command specs, as in the lists of this folder
 * @returns {() => void} removes them again
 */
export function registerGroup(group, specs) {
  return commands.register(...specs.map(spec => define({group, ...spec})));
}
