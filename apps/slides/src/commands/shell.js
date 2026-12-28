/**
 * The shell's commands: views, zoom and panes (View), files (File), the shortcuts dialog (Help), the built-in demos, the
 * editor's colour family and light or dark mode, and the ribbon tabs. File shortcuts work while typing; they are the
 * browser's own keys (save, open, print), which the app takes over in the editing views.
 */
import {app} from "../lib/state/app.svelte.js";
import {chrome, FAMILIES} from "../lib/state/chrome.svelte.js";
import {guides, zoomStep} from "../canvas/view.svelte.js";
import {panes} from "../design/view-prefs.svelte.js";
import {DEMOS} from "../lib/demos/index.js";
import {openDemo, setView} from "../components/actions.js";
import {showShortcuts} from "../components/dialogs.svelte.js";
import {FILE_ACTIONS} from "../io/file-menu.js";
import {RIBBON_TABS} from "../components/ribbon-tabs.js";
import {inEditView, when} from "./predicates.js";

const notInShow = c => c.view !== "show" && c.view !== "presenter";
const dirtyHint = when(c => c.dirty && notInShow(c), "Save");
const label = text => text[0].toUpperCase() + text.slice(1);

export const VIEW = [
  {id: "view-normal", label: "Normal view", icon: "mdi:view-compact-outline", when: inEditView, state: c => c.view === "normal" ? "Active" : undefined, run: () => setView("normal")},
  {id: "view-sorter", label: "Slide sorter", icon: "mdi:view-grid-outline", when: inEditView, state: c => c.view === "sorter" ? "Active" : undefined, run: () => setView("sorter")},
  {id: "view-master", label: "Slide master", icon: "mdi:view-quilt-outline", when: inEditView, state: c => c.view === "master" ? "Active" : undefined, run: () => setView("master")},
  {id: "zoom-in", label: "Zoom in", icon: "mdi:magnify-plus-outline", when: c => c.canvas, run: () => zoomStep(1)},
  {id: "zoom-out", label: "Zoom out", icon: "mdi:magnify-minus-outline", when: c => c.canvas, run: () => zoomStep(-1)},
  {id: "rulers", label: "Rulers", icon: "mdi:ruler", when: inEditView, state: c => c.rulers, run: () => { guides.rulers = !guides.rulers; }},
  {id: "notes-pane", label: "Notes pane", icon: "mdi:note-text-outline", when: inEditView, state: c => c.notes, run: () => { panes.notes = !panes.notes; }},
  {id: "side-pane", label: "Side pane", icon: "mdi:dock-right", when: inEditView, state: c => c.side, run: () => { panes.side = !panes.side; }},
  {id: "format-pane", label: "Format pane", icon: "mdi:format-paint", when: inEditView, run: () => { app.pane = "format"; panes.side = true; }},
];

export const FILE = [
  {id: "file-new", label: "New deck", icon: "mdi:file-outline", keys: ["Mod", "Alt", "N"], when: notInShow, hint: false, run: FILE_ACTIONS.new},
  {id: "file-open", label: "Open…", icon: "mdi:folder-open-outline", keys: ["Mod", "O"], typing: true, when: notInShow, hint: false, run: FILE_ACTIONS.open},
  {id: "file-save", label: "Save", icon: "mdi:content-save-outline", keys: ["Mod", "S"], typing: true, when: notInShow, hint: dirtyHint, run: FILE_ACTIONS.save},
  {id: "file-save-as", label: "Save as…", icon: "mdi:content-save-edit-outline", keys: ["Mod", "Shift", "S"], typing: true, when: notInShow, hint: false, run: FILE_ACTIONS.saveAs},
  {id: "file-images", label: "Insert images…", icon: "mdi:image-multiple-outline", when: notInShow, run: FILE_ACTIONS.images},
  {id: "file-pptx", label: "Export presentation (.pptx)", icon: "mdi:file-powerpoint-outline", when: notInShow, run: FILE_ACTIONS.pptx},
  {id: "file-pdf", label: "Export PDF / print", icon: "mdi:file-pdf-box", keys: ["Mod", "P"], typing: true, when: notInShow, hint: false, run: FILE_ACTIONS.pdf},
];

export const HELP = [
  {id: "shortcuts", label: "Keyboard shortcuts", icon: "mdi:keyboard-outline", keys: ["?"], when: notInShow, hint: "Help", run: showShortcuts},
];

export const DEMO = DEMOS.map(demo => ({id: `demo-${demo.id}`, label: demo.name, icon: "mdi:star-four-points-outline", when: notInShow, run: () => openDemo(demo.id)}));

export const COLOURS = [
  {id: "colours-mode", label: "Switch light or dark", icon: "mdi:theme-light-dark", state: c => c.mode === "dark" ? "Dark" : "Light", run: () => { chrome.mode = chrome.mode === "dark" ? "light" : "dark"; }},
  ...FAMILIES.map(family => ({id: `colours-${family}`, label: `${label(family)} colours`, icon: "mdi:palette-swatch-outline", state: c => c.family === family ? "Active" : undefined, run: () => { chrome.family = family; }})),
];

export const RIBBON = RIBBON_TABS.map(tab => ({id: `ribbon-${tab.id}`, label: `${tab.label} tab`, icon: "mdi:tab", when: inEditView, state: c => c.ribbon === tab.id ? "Active" : undefined, run: () => { app.ribbon = tab.id; }}));
