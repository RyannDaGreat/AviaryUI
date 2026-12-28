/**
 * Copy, cut and paste of canvas elements. An internal clipboard always holds the last copy; the browser's copy/cut/paste
 * events also put it on the system clipboard (as JSON under CLIP_MIME plus plain text), so elements paste between tabs
 * and decks, images pasted from other apps become image elements and plain text becomes a text box.
 */
import {app, toast} from "../lib/state/app.svelte.js";
import {textBox, plainText} from "../lib/model/deck.js";
import {insertImageFiles, addAsset} from "../io/assets.js";
import {cloneWithNewIds, insertElements, selectedTopLevel, deleteSelection, canvasEditing} from "./commands.svelte.js";
import {isTyping} from "../aviary/javascript/commands.js";

const CLIP_MIME = "application/x-penguin-slides";
const PASTE_OFFSET = 24;  // slide units each repeated paste onto the source slide shifts by, so copies fan out instead of stacking

/** The internal clipboard: {elements, assets, slideId, pastes} or null. */
let clip = null;

/**
 * Query. The clipboard payload for the selection: top-level selected elements (as drawn) and the images they use.
 *
 * @returns {{elements: object[], assets: object, slideId: string}|null}
 */
function selectionPayload() {
  const elements = selectedTopLevel().map(el => $state.snapshot(el));
  if (!elements.length) return null;
  const assets = {};
  const collect = el => {
    for (const id of [el.assetId, el.fill?.assetId]) if (id && app.deck.assets[id]) assets[id] = app.deck.assets[id];
    if (el.type === "group") el.children.forEach(collect);
  };
  elements.forEach(collect);
  return {elements, assets, slideId: app.deck.slides[app.slideIndex]?.id};
}

/**
 * Pure function. The plain text of elements (their text bodies, one paragraph per line), for other apps.
 *
 * @param {object[]} elements
 * @returns {string}
 *
 * @example payloadText([{type: "shape", text: {paragraphs: [{runs: [{text: "Hi"}]}]}}]) // "Hi"
 */
export function payloadText(elements) {
  return elements.flatMap(el => el.type === "group" ? [payloadText(el.children)] : el.text ? [plainText(el.text)] : []).filter(Boolean).join("\n");
}

/** Command. Copy the selection to the internal clipboard. @returns {boolean} whether anything was copied */
export function copySelection() {
  const payload = selectionPayload();
  if (!payload) return false;
  clip = {...payload, pastes: 0};
  return true;
}

/** Command. Cut: copy the selection, then delete it. */
export function cutSelection() {
  if (copySelection()) deleteSelection();
}

/**
 * Command. Paste a payload: images it uses that this deck lacks are added, elements get fresh ids, and repeated pastes
 * onto the slide they came from fan out.
 *
 * @param {{elements: object[], assets: object, slideId: string, pastes?: number}} payload
 */
function pastePayload(payload) {
  const renamed = new Map();
  for (const [id, asset] of Object.entries(payload.assets ?? {})) if (!app.deck.assets[id]) renamed.set(id, addAsset(asset));
  const relink = el => ({...el, ...(renamed.has(el.assetId) ? {assetId: renamed.get(el.assetId)} : {}),
    ...(renamed.has(el.fill?.assetId) ? {fill: {...el.fill, assetId: renamed.get(el.fill.assetId)}} : {}),
    ...(el.type === "group" ? {children: el.children.map(relink)} : {})});
  const sameSlide = payload.slideId === app.deck.slides[app.slideIndex]?.id;
  payload.pastes = (payload.pastes ?? 0) + 1;
  const offset = sameSlide ? payload.pastes * PASTE_OFFSET : 0;
  insertElements(cloneWithNewIds(payload.elements.map(relink), offset, offset), "Paste");
}

/** Command. Paste the internal clipboard (the context menu's Paste). @returns {boolean} whether there was anything */
export function pasteInternal() {
  if (!clip) return false;
  pastePayload(clip);
  return true;
}

/**
 * Command. Paste plain text as a new text box in the middle of the slide, selected.
 *
 * @param {string} text
 */
export function pasteText(text) {
  const TEXTBOX_W = 640;  // slide units: half the slide, a comfortable line length for pasted prose
  const box = textBox(text.replace(/\r\n?/g, "\n"), {w: TEXTBOX_W, x: (app.deck.size.w - TEXTBOX_W) / 2, y: app.deck.size.h / 3});
  insertElements([box], "Paste text");
}

/**
 * Command. The context menu's Paste: the internal clipboard, else the system clipboard when the browser lets the page
 * read it (secure contexts only), else a hint to use Ctrl+V (which always works through the paste event).
 */
export async function pasteFromMenu() {
  if (pasteInternal()) return;
  if (!navigator.clipboard?.read) { toast("Press Ctrl+V to paste from other apps"); return; }
  const items = await navigator.clipboard.read();
  for (const item of items) {
    const imageType = item.types.find(type => type.startsWith("image/"));
    if (imageType) { await insertImageFiles([await item.getType(imageType)]); return; }
    if (item.types.includes("text/plain")) { pasteText(await (await item.getType("text/plain")).text()); return; }
  }
  toast("Nothing to paste");
}

/** Query. Whether a clipboard event belongs to the canvas (not a text field, not text being edited, no page text selected). */
function canvasOwns(event) {
  return canvasEditing() && !app.editingTextId && !isTyping(event.target) && !document.querySelector("dialog[open]")
    && (getSelection()?.isCollapsed ?? true);
}

/**
 * Command. Install the window copy/cut/paste listeners (call once; returns the uninstaller). Copy and cut write the
 * selection to the system clipboard too; paste takes, in order: copied elements, image files, plain text.
 *
 * @returns {() => void}
 */
export function installClipboard() {
  const onCopy = event => {
    if (!canvasOwns(event) || !copySelection()) return;
    event.preventDefault();
    event.clipboardData.setData(CLIP_MIME, JSON.stringify(clip));
    event.clipboardData.setData("text/plain", payloadText(clip.elements));
  };
  const onCut = event => {
    if (!canvasOwns(event)) return;
    onCopy(event);
    if (event.defaultPrevented) deleteSelection();
  };
  const onPaste = event => {
    if (!canvasOwns(event)) return;
    const data = event.clipboardData;
    const json = data.getData(CLIP_MIME);
    const images = [...data.files].filter(file => file.type.startsWith("image/"));
    const text = data.getData("text/plain");
    if (!json && !images.length && !text && !clip) return;
    event.preventDefault();
    if (json) {
      const payload = JSON.parse(json);
      if (clip && JSON.stringify(clip.elements) === JSON.stringify(payload.elements)) pastePayload(clip);  // same copy: keep fanning out
      else pastePayload(payload);
    } else if (images.length) insertImageFiles(images);
    else if (text) pasteText(text);
    else pasteInternal();
  };
  addEventListener("copy", onCopy);
  addEventListener("cut", onCut);
  addEventListener("paste", onPaste);
  return () => { removeEventListener("copy", onCopy); removeEventListener("cut", onCut); removeEventListener("paste", onPaste); };
}

/** Query. Whether the internal clipboard holds elements (enables Paste in menus). @returns {boolean} */
export function hasClip() {
  return Boolean(clip);
}
