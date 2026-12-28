// Action registry: menus, shortcuts and commands share this table.
import {
  app, undo, redo, deleteSel, duplicateSel, copySel, cutSel, pasteClip, selectAll, groupSel, ungroupSel, arrange,
  alignSel, distributeSel, doBoolean, convertToPath, textToOutlines, textOnPath, releaseTextPath, makeCompound,
  releaseCompound, makeClip, releaseClip, flipSel, rotateSel, reversePath, joinOrClose, fitAll, fitSelection,
  zoomBy, zoomActual, setTool, clearSel, newArtboardAfter, toast, unlockAll, showAll, setLocked, setVisible, topSelected, nudge,
  addLayer, newDocument, duplicateArtboard,
} from './store.svelte.js';
import { saveDoc, openDoc, importSvgFile } from './io.js';
import { deleteSelectedPoints, setSelectedPointsKind, finishPen, penBackspace, penActive, endTextEdit } from './interact.svelte.js';

const hasSel = () => app.sel.length > 0;
const multi = () => app.sel.length > 1;

export const ACTIONS = {
  'file.new': { label: 'New Document…', keys: 'Alt+N', run: () => { app.dialog = 'new'; } },
  'file.open': { label: 'Open…', keys: 'Ctrl+O', run: () => openDoc() },
  'file.save': { label: 'Save', keys: 'Ctrl+S', run: () => saveDoc(false) },
  'file.saveas': { label: 'Save As…', keys: 'Ctrl+Shift+S', run: () => saveDoc(true) },
  'file.import': { label: 'Import SVG…', keys: 'Ctrl+I', run: () => importSvgFile() },
  'file.export': { label: 'Export…', keys: 'Ctrl+Shift+E', run: () => { app.dialog = 'export'; } },
  'file.start': { label: 'Start Screen', run: () => { app.dialog = 'start'; } },

  'edit.undo': { label: 'Undo', keys: 'Ctrl+Z', run: () => undo(), enabled: () => app.canUndo },
  'edit.redo': { label: 'Redo', keys: 'Ctrl+Shift+Z', alt: 'Ctrl+Y', run: () => redo(), enabled: () => app.canRedo },
  'edit.cut': { label: 'Cut', keys: 'Ctrl+X', run: () => cutSel(), enabled: hasSel },
  'edit.copy': { label: 'Copy', keys: 'Ctrl+C', run: () => copySel(), enabled: hasSel },
  'edit.paste': { label: 'Paste', keys: 'Ctrl+V', run: () => pasteClip(false), enabled: () => app.clipboardN > 0 },
  'edit.pasteinplace': { label: 'Paste in Place', keys: 'Ctrl+Shift+V', run: () => pasteClip(true), enabled: () => app.clipboardN > 0 },
  'edit.duplicate': { label: 'Duplicate', keys: 'Ctrl+D', run: () => duplicateSel(), enabled: hasSel },
  'edit.delete': { label: 'Delete', keys: 'Delete', alt: 'Backspace', run: () => {
    if (app.tool === 'direct' && app.ptSel.length && deleteSelectedPoints()) return;
    deleteSel();
  }, enabled: hasSel },
  'edit.selectall': { label: 'Select All', keys: 'Ctrl+A', run: () => selectAll() },
  'edit.deselect': { label: 'Deselect', keys: 'Escape', run: () => {
    if (app.editText) { endTextEdit(); return; }
    if (penActive()) { finishPen(); return; }
    if (app.dialog && app.dialog !== 'start') { app.dialog = null; return; }
    if (app.enter && !app.sel.length) { app.enter = null; return; }
    clearSel();
  } },

  'obj.group': { label: 'Group', keys: 'Ctrl+G', run: () => groupSel(), enabled: multi },
  'obj.ungroup': { label: 'Ungroup', keys: 'Ctrl+Shift+G', run: () => ungroupSel(), enabled: hasSel },
  'obj.front': { label: 'Bring to Front', keys: 'Ctrl+Shift+]', run: () => arrange('front'), enabled: hasSel },
  'obj.forward': { label: 'Bring Forward', keys: 'Ctrl+]', run: () => arrange('forward'), enabled: hasSel },
  'obj.backward': { label: 'Send Backward', keys: 'Ctrl+[', run: () => arrange('backward'), enabled: hasSel },
  'obj.back': { label: 'Send to Back', keys: 'Ctrl+Shift+[', run: () => arrange('back'), enabled: hasSel },
  'obj.lock': { label: 'Lock Selection', keys: 'Ctrl+2', run: () => setLocked([...app.sel], true), enabled: hasSel },
  'obj.unlockall': { label: 'Unlock All', keys: 'Ctrl+Alt+2', run: () => unlockAll() },
  'obj.hide': { label: 'Hide Selection', keys: 'Ctrl+3', run: () => setVisible([...app.sel], false), enabled: hasSel },
  'obj.showall': { label: 'Show All', keys: 'Ctrl+Alt+3', run: () => showAll() },
  'obj.fliph': { label: 'Flip Horizontal', run: () => flipSel('h'), enabled: hasSel },
  'obj.flipv': { label: 'Flip Vertical', run: () => flipSel('v'), enabled: hasSel },
  'obj.rot90': { label: 'Rotate 90° Clockwise', run: () => rotateSel(90), enabled: hasSel },
  'obj.rot-90': { label: 'Rotate 90° Counter-clockwise', run: () => rotateSel(-90), enabled: hasSel },

  'path.unite': { label: 'Union', keys: 'Ctrl+Alt+U', run: () => doBoolean('unite'), enabled: multi },
  'path.subtract': { label: 'Subtract (back minus front)', keys: 'Ctrl+Alt+S', run: () => doBoolean('subtract'), enabled: multi },
  'path.intersect': { label: 'Intersect', keys: 'Ctrl+Alt+I', run: () => doBoolean('intersect'), enabled: multi },
  'path.exclude': { label: 'Exclude (XOR)', keys: 'Ctrl+Alt+X', run: () => doBoolean('exclude'), enabled: multi },
  'path.topath': { label: 'Convert to Path', keys: 'Ctrl+Shift+P', run: () => convertToPath(), enabled: hasSel },
  'path.compound': { label: 'Make Compound Path', keys: 'Ctrl+8', run: () => makeCompound(), enabled: multi },
  'path.release': { label: 'Release Compound Path', keys: 'Ctrl+Alt+8', run: () => releaseCompound(), enabled: hasSel },
  'path.clip': { label: 'Make Clipping Mask', keys: 'Ctrl+7', run: () => makeClip(), enabled: multi },
  'path.unclip': { label: 'Release Clipping Mask', keys: 'Ctrl+Alt+7', run: () => releaseClip(), enabled: hasSel },
  'path.reverse': { label: 'Reverse Path Direction', run: () => reversePath(), enabled: hasSel },
  'path.close': { label: 'Close Open Paths', run: () => joinOrClose(), enabled: hasSel },
  'path.smooth': { label: 'Make Selected Points Smooth', run: () => setSelectedPointsKind('smooth'), enabled: () => app.ptSel.length > 0 },
  'path.corner': { label: 'Make Selected Points Corner', run: () => setSelectedPointsKind('corner'), enabled: () => app.ptSel.length > 0 },
  'path.delpts': { label: 'Delete Selected Points', run: () => deleteSelectedPoints(), enabled: () => app.ptSel.length > 0 },

  'type.outline': { label: 'Create Outlines', keys: 'Ctrl+Shift+O', run: () => textToOutlines(), enabled: hasSel },
  'type.onpath': { label: 'Put Text on Path', run: () => textOnPath(), enabled: multi },
  'type.release': { label: 'Release Text from Path', run: () => releaseTextPath(), enabled: hasSel },

  'align.left': { label: 'Align Left', run: () => alignSel('left'), enabled: hasSel },
  'align.hcenter': { label: 'Align Horizontal Centers', run: () => alignSel('hcenter'), enabled: hasSel },
  'align.right': { label: 'Align Right', run: () => alignSel('right'), enabled: hasSel },
  'align.top': { label: 'Align Top', run: () => alignSel('top'), enabled: hasSel },
  'align.vcenter': { label: 'Align Vertical Centers', run: () => alignSel('vcenter'), enabled: hasSel },
  'align.bottom': { label: 'Align Bottom', run: () => alignSel('bottom'), enabled: hasSel },
  'dist.h': { label: 'Distribute Horizontal Centers', run: () => distributeSel('h', 'center'), enabled: () => app.sel.length > 2 },
  'dist.v': { label: 'Distribute Vertical Centers', run: () => distributeSel('v', 'center'), enabled: () => app.sel.length > 2 },
  'dist.hs': { label: 'Distribute Horizontal Spacing', run: () => distributeSel('h', 'space'), enabled: () => app.sel.length > 2 },
  'dist.vs': { label: 'Distribute Vertical Spacing', run: () => distributeSel('v', 'space'), enabled: () => app.sel.length > 2 },

  'view.fit': { label: 'Fit All Artboards', keys: 'Ctrl+0', run: () => fitAll() },
  'view.fitsel': { label: 'Zoom to Selection', keys: 'Ctrl+Alt+0', run: () => fitSelection() },
  'view.actual': { label: 'Actual Size (100%)', keys: 'Ctrl+1', run: () => zoomActual() },
  'view.in': { label: 'Zoom In', keys: 'Ctrl+=', alt: 'Ctrl++', run: () => zoomBy(1.25) },
  'view.out': { label: 'Zoom Out', keys: 'Ctrl+-', run: () => zoomBy(0.8) },
  'view.guides': { label: 'Smart Guides', keys: 'Ctrl+U', run: () => { app.opts.smartGuides = !app.opts.smartGuides; }, checked: () => app.opts.smartGuides },
  'view.grid': { label: 'Show Grid', keys: "Ctrl+'", run: () => { app.opts.showGrid = !app.opts.showGrid; }, checked: () => app.opts.showGrid },
  'view.snapgrid': { label: 'Snap to Grid', keys: 'Ctrl+Shift+\'', run: () => { app.opts.snapGrid = !app.opts.snapGrid; }, checked: () => app.opts.snapGrid },
  'view.minimap': { label: 'Minimap', run: () => { app.opts.minimap = !app.opts.minimap; }, checked: () => app.opts.minimap },
  'view.outline': { label: 'Outline Mode', keys: 'Ctrl+Alt+Y', run: () => { app.opts.outline = !app.opts.outline; }, checked: () => app.opts.outline },
  'view.rulers': { label: 'Rulers', keys: 'Ctrl+R', run: () => { app.opts.rulers = !app.opts.rulers; }, checked: () => app.opts.rulers },

  'art.new': { label: 'New Artboard', run: () => newArtboardAfter() },
  'art.dup': { label: 'Duplicate Current Artboard', run: () => { if (app.exportAb) duplicateArtboard(app.exportAb); else duplicateArtboard(app.doc.artboards[0].id); } },
  'layer.new': { label: 'New Layer', run: () => addLayer() },

  'help.shortcuts': { label: 'Keyboard Shortcuts', keys: '?', run: () => { app.dialog = 'shortcuts'; } },
  'help.about': { label: 'About Penguin Vector', run: () => { app.dialog = 'about'; } },
};

// tools
export const TOOLS = [
  { id: 'select', label: 'Selection', key: 'V', icon: 'select' },
  { id: 'direct', label: 'Direct Selection (node edit)', key: 'A', icon: 'direct' },
  { id: 'pen', label: 'Pen', key: 'P', icon: 'pen' },
  { id: 'pencil', label: 'Pencil', key: 'N', icon: 'pencil' },
  { id: 'rect', label: 'Rectangle', key: 'R', icon: 'rect' },
  { id: 'ellipse', label: 'Ellipse', key: 'E', icon: 'ellipse' },
  { id: 'polygon', label: 'Polygon', key: 'Y', icon: 'polygon' },
  { id: 'star', label: 'Star', key: 'S', icon: 'star' },
  { id: 'line', label: 'Line Segment', key: 'L', icon: 'line' },
  { id: 'text', label: 'Text', key: 'T', icon: 'text' },
  { id: 'artboard', label: 'Artboard', key: 'B', icon: 'artboard' },
  { id: 'gradient', label: 'Gradient (drag to set direction)', key: 'G', icon: 'gradient' },
  { id: 'eyedropper', label: 'Eyedropper', key: 'I', icon: 'eyedropper' },
  { id: 'hand', label: 'Hand (hold Space)', key: 'H', icon: 'hand' },
  { id: 'zoom', label: 'Zoom', key: 'Z', icon: 'zoom' },
];

function canon(spec) {
  const parts = spec.split('+');
  // handle keys like Ctrl++ (last part empty)
  let key = parts.pop();
  if (key === '' && parts.length) key = '+';
  const mods = new Set(parts);
  return (mods.has('Ctrl') ? 'C' : '') + (mods.has('Alt') ? 'A' : '') + (mods.has('Shift') ? 'S' : '') + ':' + key.toLowerCase();
}
const KEYMAP = new Map();
for (const [id, a] of Object.entries(ACTIONS)) {
  if (a.keys) KEYMAP.set(canon(a.keys), id);
  if (a.alt) KEYMAP.set(canon(a.alt), id);
}
const TOOLKEYS = new Map(TOOLS.map((t) => [t.key.toLowerCase(), t.id]));

export function eventCanon(e) {
  const mod = e.ctrlKey || e.metaKey;
  let k = e.key;
  if (e.altKey && e.code) {
    if (/^Key[A-Z]$/.test(e.code)) k = e.code.slice(3).toLowerCase();
    else if (/^Digit[0-9]$/.test(e.code)) k = e.code.slice(5);
  }
  if (k === ' ') k = 'space';
  const lk = k.length === 1 ? k.toLowerCase() : k.toLowerCase();
  let shift = e.shiftKey;
  // symbol keys: shift is implicit in the produced character
  if (k.length === 1 && !/[a-z0-9]/i.test(k)) {
    if (!mod && !e.altKey) return ':' + k;
    const map = { '}': ']', '{': '[', '+': '=', '"': "'", '?': '/', '_': '-' };
    if (map[k]) return (mod ? 'C' : '') + (e.altKey ? 'A' : '') + 'S:' + map[k];
    return (mod ? 'C' : '') + (e.altKey ? 'A' : '') + (shift && mod ? 'S' : '') + ':' + lk;
  }
  return (mod ? 'C' : '') + (e.altKey ? 'A' : '') + (shift ? 'S' : '') + ':' + lk;
}

export function handleKey(e) {
  const t = e.target;
  const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  if (typing) {
    if (e.key === 'Escape' && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT')) { t.blur(); if (app.editText) endTextEdit(); }
    return false;
  }
  if (app.dialog === 'start' && e.key !== 'Escape') return false;
  const c = eventCanon(e);
  // special handling
  if (e.key === 'Enter' && penActive()) { finishPen(); e.preventDefault(); return true; }
  if (e.key === 'Backspace' && penActive() && penBackspace()) { e.preventDefault(); return true; }
  if (e.key.startsWith('Arrow') && !e.ctrlKey && !e.metaKey) {
    if (app.sel.length && !app.editText) {
      const step = (e.shiftKey ? 10 : 1);
      const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      nudge(d[0], d[1]);
      e.preventDefault();
      return true;
    }
  }
  const id = KEYMAP.get(c);
  if (id) {
    const a = ACTIONS[id];
    if (!a.enabled || a.enabled()) a.run();
    e.preventDefault();
    return true;
  }
  if (!e.ctrlKey && !e.metaKey && !e.altKey) {
    const tool = TOOLKEYS.get(e.key.toLowerCase());
    if (tool && !(e.shiftKey && e.key.length > 1)) {
      if (penActive()) finishPen();
      setTool(tool);
      e.preventDefault();
      return true;
    }
    if (e.key === 'Enter' && app.tool === 'direct') { app.tool = 'select'; return true; }
  }
  return false;
}
export { toast, topSelected };
