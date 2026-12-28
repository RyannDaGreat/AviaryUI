import {
  S, undo, redo, splitAtPlayhead, deleteSelected, rippleDeleteSelected, duplicateSelected, copySelected, pasteClips, addMarker,
  setInPoint, setOutPoint, endTime, select, newProject,
} from './store.svelte.js';
import { player } from './engine.js';
import { saveProject, openProject, importDialog } from './fileio.js';
import { clipEnd } from './project.js';
import { clamp } from './util.js';

export const SHORTCUTS = [
  ['Playback', [
    ['Space / K', 'Play / pause'], ['L', 'Play'], ['← / →', 'Step one frame'], ['Shift + ← / →', 'Jump one second'], ['J', 'Step back 5 frames'],
    ['Home / End', 'Go to start / end'], ['↑ / ↓', 'Previous / next edit point'], ['Ctrl + L', 'Toggle loop'],
  ]],
  ['Editing', [
    ['S', 'Split at playhead'], ['Delete', 'Delete selection'], ['Shift + Delete', 'Ripple delete'], ['Ctrl + D', 'Duplicate'],
    ['Ctrl + C / V', 'Copy / paste'], ['Ctrl + A', 'Select all clips'], ['Ctrl + Z', 'Undo'], ['Ctrl + Shift + Z / Ctrl + Y', 'Redo'],
    ['V', 'Select tool'], ['C / B', 'Razor tool'], ['N', 'Toggle snapping'], ['M', 'Add marker'], ['I / O', 'Set in / out point'],
  ]],
  ['View & project', [
    ['+ / −', 'Zoom timeline in / out'], ['Shift + Z', 'Fit timeline'], ['Ctrl + S', 'Save project'], ['Ctrl + Shift + S', 'Save as…'],
    ['Ctrl + O', 'Open project'], ['Ctrl + I', 'Import media'], ['Ctrl + E', 'Export video'], ['?', 'This help'], ['Esc', 'Close dialogs / menus'],
  ]],
];

function editPoints() {
  const pts = new Set([0, endTime()]);
  for (const c of S.project.clips) { pts.add(c.start); pts.add(clipEnd(c)); }
  return [...pts].sort((a, b) => a - b);
}

const k0 = (e) => e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End';

export function handleKey(e) {
  const tag = (e.target && e.target.tagName) || '';
  const typing = tag === 'INPUT' && !['range', 'checkbox', 'color', 'button'].includes(e.target.type) || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable);
  if (e.key === 'Escape') {
    if (S.menu) { S.menu = null; return; }
    if (S.ctxMenu) { S.ctxMenu = null; return; }
    if (S.dialog && S.dialog !== 'export-busy') { S.dialog = null; return; }
    return;
  }
  if (typing) {
    // project-level shortcuts still work while a text field has focus
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !S.dialog && !S.startScreen) {
      const kk = e.key.toLowerCase();
      if (kk === 's') { e.preventDefault(); saveProject(e.shiftKey); }
      else if (kk === 'o') { e.preventDefault(); openProject(); }
      else if (kk === 'e') { e.preventDefault(); S.dialog = 'export'; }
    }
    return;
  }
  if (e.target && e.target.closest && e.target.closest('[data-own-keys]')) return;
  if (tag === 'INPUT' && e.target.type === 'range' && (k0(e) || false)) return;
  if (S.startScreen) return;
  if (S.dialog) return;
  const k = e.key;
  const mod = e.ctrlKey || e.metaKey;
  const fps = S.project.fps;
  const stop = () => { e.preventDefault(); e.stopPropagation(); };

  if (mod) {
    switch (k.toLowerCase()) {
      case 'z': stop(); e.shiftKey ? redo() : undo(); return;
      case 'y': stop(); redo(); return;
      case 's': stop(); saveProject(e.shiftKey); return;
      case 'o': stop(); openProject(); return;
      case 'e': stop(); S.dialog = 'export'; return;
      case 'i': stop(); importDialog(); return;
      case 'c': if (S.selection.length) { stop(); copySelected(); } return;
      case 'v': stop(); pasteClips(); return;
      case 'd': stop(); duplicateSelected(); return;
      case 'a': stop(); select(S.project.clips.map((c) => c.id)); return;
      case 'l': stop(); S.loop = !S.loop; return;
      default: return;
    }
  }
  if (e.altKey) return;
  switch (k) {
    case ' ': stop(); if (document.activeElement && document.activeElement.tagName === 'BUTTON') document.activeElement.blur(); player.toggle(); return;
    case 'k': case 'K': player.pause(); return;
    case 'l': case 'L': if (!S.playing) player.play(); return;
    case 'j': case 'J': player.step(-5); return;
    case 'ArrowLeft': stop(); if (e.shiftKey) player.seek(S.time - 1); else player.step(-1); return;
    case 'ArrowRight': stop(); if (e.shiftKey) player.seek(S.time + 1); else player.step(1); return;
    case 'ArrowUp': {
      stop();
      const pts = editPoints().filter((p) => p < S.time - 0.5 / fps);
      player.seek(pts.length ? pts[pts.length - 1] : 0);
      return;
    }
    case 'ArrowDown': {
      stop();
      const pts = editPoints().filter((p) => p > S.time + 0.5 / fps);
      player.seek(pts.length ? pts[0] : endTime());
      return;
    }
    case 'Home': stop(); player.seek(S.project.inPoint ?? 0); return;
    case 'End': stop(); player.seek(S.project.outPoint ?? endTime()); return;
    case 's': case 'S': stop(); splitAtPlayhead(); return;
    case 'Delete': case 'Backspace': stop(); e.shiftKey ? rippleDeleteSelected() : deleteSelected(); return;
    case 'v': case 'V': S.tool = 'select'; return;
    case 'c': case 'C': case 'b': case 'B': S.tool = 'razor'; return;
    case 'n': case 'N': S.snap = !S.snap; return;
    case 'm': case 'M': addMarker(); return;
    case 'i': case 'I': setInPoint(); return;
    case 'o': case 'O': setOutPoint(); return;
    case '=': case '+': S.zoom = clamp(S.zoom * 1.3, 6, 900); return;
    case '-': case '_': S.zoom = clamp(S.zoom / 1.3, 6, 900); return;
    case 'Z': S.zoom = S.zoom; document.dispatchEvent(new CustomEvent('pm-fit')); return;
    case '?': S.dialog = 'shortcuts'; return;
    default: return;
  }
}
