// Shared commands used by menus, toolbar buttons and keyboard shortcuts.
import {
  app, getScene, undo, redo, saveFile, openFile, newDocument, setView, setClip, setTheme, toggleAllAnimation, fitBounds, toast,
  addRow, setEqual, resetClip,
} from './store.svelte.js';
import { DEFAULT_CAM } from './store.svelte.js';

export function openDialog(name) { app.ui.dialog = name; app.ui.menu = ''; }
export function closeDialog() { app.ui.dialog = ''; }

export function resetView() {
  const s = getScene();
  if (s) s.goTo(DEFAULT_CAM);
}
export function viewPreset(name) { const s = getScene(); if (s) s.viewPreset(name); }

export function toggleTrace() {
  app.ui.trace = !app.ui.trace;
  if (!app.ui.trace) { app.ui.hover = null; app.ui.traceLocked = false; const s = getScene(); s && s.setTrace(null); }
  else toast('Trace on — hover a surface or curve. Click to lock, ←/→ to step along curves, Enter to pin.', 'info', 4500);
}
export function toggleView(key) { setView({ [key]: !app.doc.view[key] }); }
export function toggleClip() {
  if (!app.doc.clip.on) {
    const b = app.doc.bounds;
    // start with a useful cut: remove the front half along y
    const mid = (b.y[0] + b.y[1]) / 2;
    setClip({ on: true, min: [b.x[0], b.y[0], b.z[0]], max: [b.x[1], mid, b.z[1]] });
    app.ui.tab = 'scene';
  } else setClip({ on: false });
}
export function toggleTheme() { setTheme(app.doc.theme === 'dark' ? 'light' : 'dark'); }
export function toggleSidebar() { app.ui.sidebarOpen = !app.ui.sidebarOpen; }
export function focusExpressions() {
  app.ui.tab = 'exprs';
  app.ui.sidebarOpen = true;
  app.ui.focusId = app.ui.selected || (app.doc.rows[0] && app.doc.rows[0].id);
}
export function newRowAtEnd() {
  app.ui.tab = 'exprs';
  app.ui.sidebarOpen = true;
  addRow('', {}, app.doc.rows.length ? app.doc.rows[app.doc.rows.length - 1].id : null);
}

export const SHORTCUTS = [
  ['Ctrl+Z', 'Undo'], ['Ctrl+Shift+Z / Ctrl+Y', 'Redo'], ['Ctrl+S', 'Save to a file'], ['Ctrl+Shift+S', 'Save as…'], ['Ctrl+O', 'Open a file'],
  ['Ctrl+Enter', 'New expression row'], ['Enter (in a row)', 'New row below'], ['Backspace (empty row)', 'Delete the row'], ['↑ / ↓ (in a row)', 'Move between rows'],
  ['/', 'Focus the expression list'], ['Esc', 'Close dialog / leave the field / unlock trace'],
  ['T', 'Toggle trace mode'], ['Enter (tracing)', 'Pin the traced point'], ['← / → (tracing a curve)', 'Step along the curve'],
  ['R', 'Reset the camera'], ['1 2 3 4', 'Iso / top / front / side view'], ['Arrow keys', 'Orbit the camera'], ['+ / −', 'Zoom'],
  ['G', 'Toggle grid'], ['A', 'Toggle axes'], ['B', 'Toggle bounding box'], ['L', 'Toggle axis labels'], ['C', 'Toggle clipping box'], ['O', 'Toggle auto-rotate'],
  ['F', 'Fit the bounds to the graphs'], ['Space', 'Play / pause all sliders'], ['P', 'Export PNG…'], ['M', 'Export STL mesh…'], ['D', 'Open the Demos menu'],
  ['[', 'Show / hide the side panel'], ['?  or  F1', 'This list'],
];

function isTyping(t) {
  if (!t || !t.tagName) return false;
  const tag = t.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable) return true;
  if (tag === 'INPUT') return !['range', 'checkbox', 'radio', 'button', 'color'].includes(t.type);
  return false;
}

export function handleKey(e) {
  const k = e.key;
  const mod = e.ctrlKey || e.metaKey;
  const lower = k.length === 1 ? k.toLowerCase() : k;
  if (mod && !e.altKey) {
    if (lower === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (lower === 'y') { e.preventDefault(); redo(); return; }
    if (lower === 's') { e.preventDefault(); saveFile(e.shiftKey); return; }
    if (lower === 'o') { e.preventDefault(); openFile(); return; }
    if (k === 'Enter') { e.preventDefault(); newRowAtEnd(); return; }
    return;
  }
  if (k === 'Escape') {
    if (app.ui.dialog) { closeDialog(); return; }
    if (app.ui.menu) { app.ui.menu = ''; return; }
    if (app.ui.traceLocked) { app.ui.traceLocked = false; return; }
    if (isTyping(e.target)) { e.target.blur(); }
    return;
  }
  if (app.ui.dialog) return;
  if (isTyping(e.target)) return;
  const tag = e.target && e.target.tagName;
  if ((k === ' ' || k === 'Enter') && (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY')) return;
  // sliders, checkboxes and similar controls own the arrow keys and Space while they are focused
  if (tag === 'INPUT' && (k === ' ' || k.startsWith('Arrow') || k === 'Enter')) return;
  if (e.altKey) return;
  const s = getScene();
  switch (lower) {
    case 't': toggleTrace(); break;
    case 'g': toggleView('grid'); break;
    case 'a': toggleView('axes'); break;
    case 'b': toggleView('box'); break;
    case 'l': toggleView('labels'); break;
    case 'o': toggleView('autoRotate'); break;
    case 'c': toggleClip(); break;
    case 'f': fitBounds(); break;
    case 'r': resetView(); break;
    case 'p': openDialog('png'); break;
    case 'm': openDialog('stl'); break;
    case 'd': app.ui.menu = 'demos'; break;
    case '[': toggleSidebar(); break;
    case '/': e.preventDefault(); focusExpressions(); break;
    case '?': openDialog('keys'); break;
    case 'F1': e.preventDefault(); openDialog('keys'); break;
    case ' ': e.preventDefault(); toggleAllAnimation(); break;
    case '1': viewPreset('iso'); break;
    case '2': viewPreset('top'); break;
    case '3': viewPreset('front'); break;
    case '4': viewPreset('right'); break;
    case '+': case '=': s && s.zoomBy(0.85); break;
    case '-': case '_': s && s.zoomBy(1.18); break;
    case 'ArrowLeft': if (app.ui.trace && app.ui.hover && app.ui.hover.kind === 'curve') { e.preventDefault(); app.ui.stepRequest = { dir: -1, big: e.shiftKey, n: (app.ui.stepRequest ? app.ui.stepRequest.n : 0) + 1 }; } else if (s) { e.preventDefault(); s.rotateBy(-0.08, 0); } break;
    case 'ArrowRight': if (app.ui.trace && app.ui.hover && app.ui.hover.kind === 'curve') { e.preventDefault(); app.ui.stepRequest = { dir: 1, big: e.shiftKey, n: (app.ui.stepRequest ? app.ui.stepRequest.n : 0) + 1 }; } else if (s) { e.preventDefault(); s.rotateBy(0.08, 0); } break;
    case 'ArrowUp': if (s) { e.preventDefault(); s.rotateBy(0, 0.07); } break;
    case 'ArrowDown': if (s) { e.preventDefault(); s.rotateBy(0, -0.07); } break;
    case 'Enter': if (app.ui.trace && app.ui.hover) { e.preventDefault(); app.ui.pinRequest = (app.ui.pinRequest || 0) + 1; } break;
    default: break;
  }
}

export { setEqual, resetClip };
