// Command registry: one source of truth for menus, toolbar buttons and keyboard shortcuts.
import * as S from './state.svelte.js';
import { app } from './state.svelte.js';
import * as IO from './io.js';
import { EFFECTS, EFFECT_ORDER } from './dsp/effects.js';

const hasTracks = () => app.project.tracks.length > 0;
const hasAudio = () => S.projectEnd() > 0;
const hasRange = () => app.sel.e > app.sel.s;
const idle = () => !app.recording;

export let lastEffect = null;
export function setLastEffect(id, params) { lastEffect = { id, params }; }

export function openEffect(id) {
  if (!hasAudio()) { S.toast('Open a demo, import audio or record something first — effects need audio to work on.', 'warn'); return; }
  S.stopPlayback();
  app.dialog = { type: 'effect', id };
}

function setTool(t) { app.tool = t; S.touch(); }

function labelFromSelection() {
  const id = S.addLabel('');
  app.selLabel = id;
  app.editLabel = id;
}

function deleteAction() {
  if (app.selLabel) { const id = app.selLabel; app.selLabel = null; S.removeLabel(id); return; }
  S.deleteSel(true);
}

function toggleSolo() {
  const ids = app.selTracks;
  const ts = app.project.tracks.filter((t) => ids.includes(t.id));
  ts.forEach((t) => S.setTrackProp(t.id, 'solo', !t.solo, 'Solo'));
}
function toggleMute() {
  const ids = app.selTracks;
  const ts = app.project.tracks.filter((t) => ids.includes(t.id));
  ts.forEach((t) => S.setTrackProp(t.id, 'mute', !t.mute, 'Mute'));
}

function moveCursor(dir, extend, big) {
  const base = app.playing ? app.playPos : extend ? (app.sel.e > app.sel.s ? app.sel.e : app.sel.s) : dir < 0 ? app.sel.s : app.sel.e;
  let step = Math.max(1, Math.round(app.view.spp * (big ? 20 : 4)));
  let target = base + dir * step;
  if (big) {
    // jump to next clip/label boundary
    const pts = [0];
    for (const t of app.project.tracks) for (const c of t.clips) pts.push(c.start, c.start + c.len);
    for (const l of app.project.labels) pts.push(l.start, l.end);
    const sorted = [...new Set(pts)].sort((a, b) => a - b);
    target = dir > 0 ? sorted.find((p) => p > base) ?? S.projectEnd() : [...sorted].reverse().find((p) => p < base) ?? 0;
  }
  target = Math.max(0, target);
  if (extend) {
    const anchor = app.sel.s === app.sel.e ? app.sel.s : (dir > 0 ? app.sel.s : app.sel.e);
    S.setSel(anchor, target);
  } else S.setSel(target, target);
  S.scrollToSample(target);
  S.touch();
}

function seekRel(sec) {
  const p = app.playing ? app.playPos : app.sel.s;
  S.cursorTo(p + sec * app.project.sampleRate);
}

export const COMMANDS = {
  // ---- file
  'file.new': { label: 'New project', keys: ['Ctrl+Alt+N'], run: () => IO.newProjectAction() },
  'file.open': { label: 'Open project…', keys: ['Ctrl+O'], run: () => IO.openProjectFile() },
  'file.save': { label: 'Save project', keys: ['Ctrl+S'], run: () => IO.saveProject(false), enabled: hasTracks },
  'file.saveas': { label: 'Save project as…', keys: ['Ctrl+Shift+S'], run: () => IO.saveProject(true), enabled: hasTracks },
  'file.import': { label: 'Import audio…', keys: ['Ctrl+Shift+O'], run: () => IO.importDialog() },
  'file.export': { label: 'Export audio…', keys: ['Ctrl+Shift+E'], run: () => { if (!hasAudio()) { S.toast('Nothing to export yet.', 'warn'); return; } app.dialog = { type: 'export' }; }, enabled: hasAudio },
  'file.exportsel': { label: 'Export selection…', keys: [], run: () => { app.dialog = { type: 'export', scope: 'selection' }; }, enabled: hasRange },
  'file.exportlabels': { label: 'Export labels…', keys: [], run: () => IO.exportLabels(), enabled: () => app.project.labels.length > 0 },
  'file.importlabels': { label: 'Import labels…', keys: [], run: () => IO.importLabelsFile() },
  'file.start': { label: 'Start screen', keys: [], run: () => { app.screen = 'start'; } },
  // ---- edit
  'edit.undo': { label: 'Undo', keys: ['Ctrl+Z'], run: S.undo, enabled: () => app.undoCount > 0 && idle() },
  'edit.redo': { label: 'Redo', keys: ['Ctrl+Y', 'Ctrl+Shift+Z'], run: S.redo, enabled: () => app.redoCount > 0 && idle() },
  'edit.history': { label: 'Undo history…', keys: [], run: () => { app.dialog = { type: 'history' }; } },
  'edit.cut': { label: 'Cut', keys: ['Ctrl+X'], run: () => S.cutSel(true), enabled: hasRange },
  'edit.copy': { label: 'Copy', keys: ['Ctrl+C'], run: () => S.copySel(), enabled: hasRange },
  'edit.paste': { label: 'Paste', keys: ['Ctrl+V'], run: () => S.paste(false), enabled: () => app.clipboardLen > 0 },
  'edit.pasteover': { label: 'Paste over (overwrite)', keys: ['Ctrl+Shift+V'], run: () => S.paste(true), enabled: () => app.clipboardLen > 0 },
  'edit.delete': { label: 'Delete', keys: ['Delete', 'Backspace'], run: deleteAction, enabled: () => hasRange() || !!app.selLabel },
  'edit.splitdelete': { label: 'Split delete (leave gap)', keys: ['Ctrl+Alt+K'], run: () => S.deleteSel(false), enabled: hasRange },
  'edit.splitcut': { label: 'Split cut (leave gap)', keys: ['Ctrl+Alt+X'], run: () => { if (S.copySel(true)) S.deleteSel(false, 'Cut'); }, enabled: hasRange },
  'edit.silence': { label: 'Silence selection', keys: ['Ctrl+L'], run: S.silenceSel, enabled: hasRange },
  'edit.trim': { label: 'Trim to selection', keys: ['Alt+T'], run: S.trimSel, enabled: hasRange },
  'edit.split': { label: 'Split at cursor / selection', keys: ['Ctrl+I'], run: S.splitAtSel, enabled: hasTracks },
  'edit.duplicate': { label: 'Duplicate to new track', keys: ['Ctrl+D'], run: S.duplicateSel, enabled: hasRange },
  'edit.join': { label: 'Join clips', keys: ['Ctrl+J'], run: S.joinClips, enabled: hasTracks },
  'edit.selectall': { label: 'Select all', keys: ['Ctrl+A'], run: S.selectAll, enabled: hasAudio },
  'edit.selectnone': { label: 'Select none', keys: ['Ctrl+Shift+A'], run: S.selectNone },
  'edit.selecttostart': { label: 'Select to start', keys: ['Shift+Home'], run: () => { S.setSel(0, app.sel.s); S.touch(); } },
  'edit.selecttoend': { label: 'Select to end', keys: ['Shift+End'], run: () => { S.setSel(app.sel.e, S.projectEnd()); S.touch(); } },
  'edit.selectclip': { label: 'Select clip under cursor', keys: [], run: () => { const r = S.selectedClipRange(app.sel.s); if (r) { S.setSel(r[0], r[1]); S.touch(); } else S.toast('Place the cursor inside a clip first.', 'warn'); } },
  'edit.cursorstart': { label: 'Cursor to start', keys: ['Home'], run: () => S.cursorTo(0) },
  'edit.cursorend': { label: 'Cursor to end', keys: ['End'], run: () => S.cursorTo(S.projectEnd()) },
  'edit.left': { label: 'Move cursor left', keys: ['ArrowLeft'], run: () => moveCursor(-1, false, false), hidden: true },
  'edit.right': { label: 'Move cursor right', keys: ['ArrowRight'], run: () => moveCursor(1, false, false), hidden: true },
  'edit.selleft': { label: 'Extend selection left', keys: ['Shift+ArrowLeft'], run: () => moveCursor(-1, true, false), hidden: true },
  'edit.selright': { label: 'Extend selection right', keys: ['Shift+ArrowRight'], run: () => moveCursor(1, true, false), hidden: true },
  'edit.prevb': { label: 'Previous clip/label boundary', keys: ['Ctrl+ArrowLeft'], run: () => moveCursor(-1, false, true), hidden: true },
  'edit.nextb': { label: 'Next clip/label boundary', keys: ['Ctrl+ArrowRight'], run: () => moveCursor(1, false, true), hidden: true },
  // ---- view
  'view.zoomin': { label: 'Zoom in', keys: ['=', '+', 'Ctrl+='], run: () => S.zoomAt(0.5) },
  'view.zoomout': { label: 'Zoom out', keys: ['-', 'Ctrl+-'], run: () => S.zoomAt(2) },
  'view.zoomfit': { label: 'Zoom to fit project', keys: ['0'], run: S.zoomFit },
  'view.zoomsel': { label: 'Zoom to selection', keys: ['Ctrl+E'], run: S.zoomSelection },
  'view.zoomsample': { label: 'Zoom to sample level', keys: ['1'], run: S.zoomSample },
  'view.follow': { label: 'Follow playhead', keys: [], run: () => { app.follow = !app.follow; }, checked: () => app.follow },
  'view.db': { label: 'Waveform in dB scale', keys: [], run: () => { app.dbWave = !app.dbWave; S.touch(); }, checked: () => app.dbWave },
  'view.snap': { label: 'Snap to clip edges & labels', keys: [], run: () => { app.snap = !app.snap; }, checked: () => app.snap },
  'view.notes': { label: 'Session notes panel', keys: [], run: () => { app.notesOpen = !app.notesOpen; }, checked: () => app.notesOpen, enabled: () => !!app.notes },
  'view.tf.time': { label: 'Time: h:m:s.ms', keys: [], run: () => { app.timeFormat = 'time'; S.touch(); }, checked: () => app.timeFormat === 'time' },
  'view.tf.samples': { label: 'Time: samples', keys: [], run: () => { app.timeFormat = 'samples'; S.touch(); }, checked: () => app.timeFormat === 'samples' },
  'view.tf.seconds': { label: 'Time: seconds', keys: [], run: () => { app.timeFormat = 'seconds'; S.touch(); }, checked: () => app.timeFormat === 'seconds' },
  'view.sp.mel': { label: 'Spectrogram scale: Mel', keys: [], run: () => { app.spectro.scale = 'mel'; S.touch(); }, checked: () => app.spectro.scale === 'mel' },
  'view.sp.log': { label: 'Spectrogram scale: Logarithmic', keys: [], run: () => { app.spectro.scale = 'log'; S.touch(); }, checked: () => app.spectro.scale === 'log' },
  'view.sp.linear': { label: 'Spectrogram scale: Linear', keys: [], run: () => { app.spectro.scale = 'linear'; S.touch(); }, checked: () => app.spectro.scale === 'linear' },
  'view.sp.f20': { label: 'Spectrogram max frequency: 20 kHz', keys: [], run: () => { app.spectro.maxFreq = 20000; S.touch(); }, checked: () => app.spectro.maxFreq === 20000 },
  'view.sp.f10': { label: 'Spectrogram max frequency: 10 kHz', keys: [], run: () => { app.spectro.maxFreq = 10000; S.touch(); }, checked: () => app.spectro.maxFreq === 10000 },
  'view.sp.f5': { label: 'Spectrogram max frequency: 5 kHz', keys: [], run: () => { app.spectro.maxFreq = 5000; S.touch(); }, checked: () => app.spectro.maxFreq === 5000 },
  'view.sp.r60': { label: 'Spectrogram range: 60 dB', keys: [], run: () => { app.spectro.range = 60; S.touch(); }, checked: () => app.spectro.range === 60 },
  'view.sp.r80': { label: 'Spectrogram range: 80 dB', keys: [], run: () => { app.spectro.range = 80; S.touch(); }, checked: () => app.spectro.range === 80 },
  'view.sp.r100': { label: 'Spectrogram range: 100 dB', keys: [], run: () => { app.spectro.range = 100; S.touch(); }, checked: () => app.spectro.range === 100 },
  // ---- transport
  'tr.play': { label: 'Play / Stop', keys: ['Space'], run: () => S.togglePlay(false) },
  'tr.loop': { label: 'Loop play', keys: ['Shift+Space'], run: () => S.togglePlay(true) },
  'tr.pause': { label: 'Pause / Resume', keys: ['P'], run: S.togglePause },
  'tr.record': { label: 'Record (new track)', keys: ['R'], run: () => { if (app.recording) S.stopRecording(); else S.startRecording(false); } },
  'tr.recordappend': { label: 'Record onto selected track (append)', keys: ['Shift+R'], run: () => S.startRecording(true) },
  'tr.monitor': { label: 'Monitor input level', keys: ['M'], run: S.toggleMonitor },
  'tr.looptoggle': { label: 'Loop playback', keys: ['L'], run: S.toggleLoop, checked: () => app.loop },
  'tr.back': { label: 'Skip back 5 s', keys: ['['], run: () => seekRel(-5) },
  'tr.fwd': { label: 'Skip forward 5 s', keys: [']'], run: () => seekRel(5) },
  // ---- tracks
  'trk.add': { label: 'Add empty track', keys: [], run: S.addEmptyTrack },
  'trk.remove': { label: 'Remove selected track(s)', keys: [], run: () => S.removeTracks(app.selTracks), enabled: () => app.selTracks.length > 0 },
  'trk.up': { label: 'Move track up', keys: [], run: () => app.selTracks[0] && S.moveTrack(app.selTracks[0], -1), enabled: () => app.selTracks.length > 0 },
  'trk.down': { label: 'Move track down', keys: [], run: () => app.selTracks[0] && S.moveTrack(app.selTracks[0], 1), enabled: () => app.selTracks.length > 0 },
  'trk.mute': { label: 'Mute / unmute selected', keys: ['Shift+M'], run: toggleMute },
  'trk.solo': { label: 'Solo / unsolo selected', keys: ['Shift+S'], run: toggleSolo },
  'trk.mono': { label: 'Stereo track to mono', keys: [], run: () => S.trackToMono(app.selTracks), enabled: hasTracks },
  'trk.mix': { label: 'Mix and render to new track', keys: [], run: S.mixSelectedToNewTrack, enabled: hasAudio },
  // ---- generate
  'gen.tone': { label: 'Tone…', keys: [], run: () => { app.dialog = { type: 'generate', kind: 'tone' }; } },
  'gen.noise': { label: 'Noise…', keys: [], run: () => { app.dialog = { type: 'generate', kind: 'noise' }; } },
  'gen.silence': { label: 'Silence…', keys: [], run: () => { app.dialog = { type: 'generate', kind: 'silence' }; } },
  // ---- labels
  'lab.add': { label: 'Add label at selection', keys: ['Ctrl+B'], run: labelFromSelection },
  'lab.list': { label: 'Edit labels…', keys: [], run: () => { app.dialog = { type: 'labels' }; } },
  'ana.spectrum': { label: 'Plot spectrum…', keys: ['Ctrl+Shift+P'], run: () => { if (!hasAudio()) { S.toast('Nothing to analyse yet.', 'warn'); return; } app.dialog = { type: 'spectrum' }; }, enabled: hasAudio },
  'lab.split': { label: 'Split clips at labels', keys: [], run: S.splitAtLabels, enabled: () => app.project.labels.length > 0 && hasTracks() },
  'lab.select': { label: 'Select region of selected label', keys: [], run: () => { const l = app.project.labels.find((x) => x.id === app.selLabel); if (l) { S.setSel(l.start, l.end); S.touch(); } else S.toast('Click a label first.', 'warn'); } },
  // ---- tools
  'tool.select': { label: 'Selection tool', keys: ['F1', 'S'], run: () => setTool('select'), checked: () => app.tool === 'select' },
  'tool.envelope': { label: 'Envelope tool', keys: ['F2', 'E'], run: () => setTool('envelope'), checked: () => app.tool === 'envelope' },
  'tool.draw': { label: 'Draw tool', keys: ['F3', 'D'], run: () => setTool('draw'), checked: () => app.tool === 'draw' },
  'tool.zoom': { label: 'Zoom tool', keys: ['F4', 'Z'], run: () => setTool('zoom'), checked: () => app.tool === 'zoom' },
  'tool.shift': { label: 'Time shift tool', keys: ['F5', 'T'], run: () => setTool('shift'), checked: () => app.tool === 'shift' },
  // ---- help
  'help.keys': { label: 'Keyboard shortcuts', keys: ['?', 'Shift+?'], run: () => { app.dialog = { type: 'shortcuts' }; } },
  'help.about': { label: 'About Penguin Audio', keys: [], run: () => { app.dialog = { type: 'about' }; } },
  'help.env': { label: 'Browser & security status', keys: [], run: () => { app.dialog = { type: 'env' }; } },
  'fx.repeat': { label: 'Repeat last effect', keys: ['Ctrl+R'], run: () => { if (lastEffect) S.applyEffect(lastEffect.id, lastEffect.params); else S.toast('No effect has been applied yet.', 'warn'); }, enabled: () => !!lastEffect && hasAudio() },
  'esc': { label: 'Stop / close', keys: ['Escape'], run: () => {
    if (app.ctxMenu) { app.ctxMenu = null; return; }
    if (app.dialog) { S.closeDialog(); return; }
    if (app.recording) { S.stopRecording(); return; }
    if (app.playing) { S.stopPlayback(); return; }
    app.selLabel = null; app.editLabel = null;
  }, hidden: true },
};

for (const id of EFFECT_ORDER) {
  const direct = EFFECTS[id].params.length === 0;
  COMMANDS['fx.' + id] = {
    label: EFFECTS[id].name + (direct ? '' : '…'), keys: [],
    run: () => {
      if (!direct) return openEffect(id);
      if (!hasAudio()) { S.toast('Open a demo, import audio or record something first.', 'warn'); return; }
      setLastEffect(id, {});
      return S.applyEffect(id, {}, 'auto');
    },
    enabled: hasAudio,
  };
}

// ---------------------------------------------------------------- menus
export function menus(demos) {
  const fx = (ids) => ids.map((i) => 'fx.' + i);
  return [
    { label: 'File', items: ['file.new', 'file.open', 'file.save', 'file.saveas', '-', 'file.import', 'file.export', 'file.exportsel', '-', 'file.importlabels', 'file.exportlabels', '-', 'file.start'] },
    { label: 'Edit', items: ['edit.undo', 'edit.redo', 'edit.history', '-', 'edit.cut', 'edit.copy', 'edit.paste', 'edit.pasteover', 'edit.delete', '-', 'edit.split', 'edit.join', 'edit.trim', 'edit.silence', 'edit.splitdelete', 'edit.splitcut', 'edit.duplicate', '-', 'edit.selectall', 'edit.selectnone', 'edit.selectclip', 'edit.selecttostart', 'edit.selecttoend'] },
    { label: 'View', items: ['view.zoomin', 'view.zoomout', 'view.zoomfit', 'view.zoomsel', 'view.zoomsample', '-', 'view.follow', 'view.db', 'view.snap', 'view.notes', '-',
      { label: 'Time format', items: ['view.tf.time', 'view.tf.samples', 'view.tf.seconds'] },
      { label: 'Spectrogram', items: ['view.sp.mel', 'view.sp.log', 'view.sp.linear', '-', 'view.sp.f20', 'view.sp.f10', 'view.sp.f5', '-', 'view.sp.r60', 'view.sp.r80', 'view.sp.r100'] }] },
    { label: 'Transport', items: ['tr.play', 'tr.loop', 'tr.pause', 'tr.looptoggle', '-', 'tr.record', 'tr.recordappend', 'tr.monitor', '-', 'edit.cursorstart', 'edit.cursorend', 'tr.back', 'tr.fwd'] },
    { label: 'Tracks', items: ['trk.add', 'trk.remove', '-', 'trk.up', 'trk.down', '-', 'trk.mute', 'trk.solo', '-', 'trk.mono', 'trk.mix'] },
    { label: 'Generate', items: ['gen.tone', 'gen.noise', 'gen.silence'] },
    { label: 'Effect', items: ['fx.repeat', '-', ...fx(['amplify', 'normalize', 'fadein', 'fadeout']), '-', ...fx(['eq', 'filter', 'compressor', 'limiter', 'noisegate', 'noisereduction']), '-', ...fx(['reverb', 'echo']), '-', ...fx(['pitchshift', 'tempo', 'changespeed']), '-', ...fx(['reverse', 'invert', 'dcremove'])] },
    { label: 'Analyze', items: ['ana.spectrum'] },
    { label: 'Labels', items: ['lab.add', 'lab.list', 'lab.select', 'lab.split', '-', 'file.importlabels', 'file.exportlabels'] },
    { label: 'Tools', items: ['tool.select', 'tool.envelope', 'tool.draw', 'tool.zoom', 'tool.shift'] },
    { label: 'Demos', items: demos.map((d) => ({ label: d.title, demo: d.id, hint: d.tagline })) },
    { label: 'Help', items: ['help.keys', 'help.env', 'help.about'] },
  ];
}

// ---------------------------------------------------------------- keyboard
const keyMap = new Map();
for (const [id, c] of Object.entries(COMMANDS)) for (const k of c.keys || []) keyMap.set(k, id);

export function keyString(e) {
  let k = e.key;
  if (k === ' ') k = 'Space';
  else if (k.length === 1) k = k.toUpperCase();
  const parts = [];
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey && !(k.length === 1 && !/[A-Z0-9]/.test(k) && k !== '?') ) parts.push('Shift');
  parts.push(k);
  return parts.join('+');
}

export function displayKey(keys) {
  if (!keys || !keys.length) return '';
  const k = keys[0];
  return k.replace('ArrowLeft', '←').replace('ArrowRight', '→').replace('Backspace', '⌫');
}

export function runCommand(id) {
  const c = COMMANDS[id];
  if (!c) return;
  if (c.enabled && !c.enabled()) return;
  try {
    const r = c.run();
    if (r && r.catch) r.catch((e) => S.toast('Command failed: ' + (e && e.message ? e.message : e), 'error'));
  } catch (e) {
    S.toast('Command failed: ' + (e && e.message ? e.message : e), 'error');
  }
}

export function onKeydown(e) {
  const t = e.target;
  const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  if (typing && !(e.key === 'Escape')) {
    if (t.tagName === 'INPUT' && (t.type === 'range' || t.type === 'checkbox') && e.key !== ' ' && !e.ctrlKey) return;
    if (t.tagName === 'INPUT' && t.type !== 'range' && t.type !== 'checkbox') return;
    if (t.tagName === 'TEXTAREA' || t.tagName === 'SELECT') return;
  }
  if (app.dialog && e.key !== 'Escape') return;
  if (app.screen === 'start' && !['Escape'].includes(e.key) && !e.ctrlKey) return;
  const id = keyMap.get(keyString(e));
  if (!id) return;
  const c = COMMANDS[id];
  if (c.enabled && !c.enabled()) { e.preventDefault(); return; }
  e.preventDefault();
  runCommand(id);
}
