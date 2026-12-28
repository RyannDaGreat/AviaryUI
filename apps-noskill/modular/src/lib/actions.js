import {
  S, UI, undo, redo, newPatch, saveToFile, openFromFile, copySelection, paste, duplicateSelection, removeModules, removeCable,
  arrange, commit, fitView, zoomAt, toggleAudio, startAudio, toggleRecord, loadPatch, loadAutosave, toast, selectOnly, allNotesOff, addModule,
} from './store.svelte.js';
import { audio } from './audio.js';
import { DEMOS } from './demos.js';

async function guard(fn) {
  try { return await fn(); } catch (e) { console.error(e); toast('Something went wrong: ' + (e && e.message ? e.message : e), 'error', 7000); }
}

export const actions = {
  newPatch: () => guard(async () => { await startAudio(); newPatch(); UI.start = false; }),
  open: () => guard(async () => { await startAudio(); if (await openFromFile()) UI.start = false; }),
  save: () => guard(() => saveToFile(false)),
  saveAs: () => guard(() => saveToFile(true)),
  undo, redo,
  copy: () => { if (copySelection()) toast('Copied', 'info', 900); },
  paste: () => paste(),
  duplicate: duplicateSelection,
  selectAll: () => selectOnly(S.modules.map((m) => m.id)),
  deleteSelection: () => {
    if (S.selCable) { removeCable(S.selCable); return; }
    if (S.selection.length) removeModules([...S.selection]);
  },
  tidy: () => { arrange(); commit(); fitView(); },
  fit: () => fitView(),
  zoomIn: () => zoomAt(1.25),
  zoomOut: () => zoomAt(1 / 1.25),
  zoomReset: () => { S.view.z = 1; },
  toggleAudio: () => guard(() => toggleAudio()),
  record: () => guard(() => toggleRecord()),
  panic: () => { audio.send({ t: 'panic' }); allNotesOff(); toast('Audio memory cleared (filters, delays, reverbs)', 'info', 1800); },
  help: () => { UI.help = !UI.help; },
  palette: (at) => { UI.paletteAt = at || null; UI.palette = true; },
  loadDemo: (id) => guard(async () => {
    const d = DEMOS.find((x) => x.id === id);
    if (!d) return;
    await startAudio();
    loadPatch(d.build(), { name: d.name, autoArrange: true, demo: d.id });
    UI.start = false;
    toast(`${d.name}: ${d.tip}`, 'info', 9000);
  }),
  resume: () => guard(async () => { await startAudio(); loadAutosave(); UI.start = false; }),
  addModule: (type) => {
    const at = UI.paletteAt || { x: (UI.vw / 2 - S.view.x) / S.view.z - 90, y: (UI.vh / 2 - S.view.y) / S.view.z - 100 };
    const m = addModule(type, at.x, at.y);
    selectOnly([m.id]);
    UI.paletteAt = null;
  },
};
