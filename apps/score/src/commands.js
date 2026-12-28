/**
 * Every command of the app, registered once. The keyboard, the menus, the command palette, the side palettes and the shortcut
 * bar all read this one list, so a key, its menu row and its hint never disagree.
 */
import {createRegistry} from './aviary/javascript/commands.js';
import {store} from './store.svelte.js';
import * as act from './actions.js';
import * as player from './player.js';
import * as files from './files.js';
import {dialogs} from './ui.js';
import {view} from './view.js';
import {CLEFS} from './model/score.js';
import {loadDemo, DEMOS} from './demos.js';
import {midiStart} from './midi-input.js';
import {FONTS, PAPER} from './render/engraver.js';
import {durLabel} from './model/duration.js';

export const commands = createRegistry();

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
/** Digit key -> [note value, icon]. 64th, 32nd and 16th share the one-flag-less icon the icon set has for short notes. */
const DIGITS = {1: ['64th', 'mdi:music-note-sixteenth'], 2: ['32nd', 'mdi:music-note-sixteenth'], 3: ['16th', 'mdi:music-note-sixteenth'], 4: ['eighth', 'mdi:music-note-eighth'],
  5: ['quarter', 'mdi:music-note-quarter'], 6: ['half', 'mdi:music-note-half'], 7: ['whole', 'mdi:music-note-whole']};
const KEY_NAMES = [[0, 'C'], [1, 'G'], [2, 'D'], [3, 'A'], [4, 'E'], [5, 'B'], [6, 'F#'], [7, 'C#'], [-1, 'F'], [-2, 'Bb'], [-3, 'Eb'], [-4, 'Ab'], [-5, 'Db'], [-6, 'Gb'], [-7, 'Cb']];
const TIME_SIGNATURES = [[2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [2, 2], [3, 2], [3, 8], [6, 8], [9, 8], [12, 8]];
const DYNAMICS = ['ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff', 'sfz', 'fp'];
const ARTICULATIONS = [['staccato', 'Staccato'], ['accent', 'Accent'], ['tenuto', 'Tenuto'], ['marcato', 'Marcato'], ['staccatissimo', 'Staccatissimo']];
const ORNAMENTS = [['trill', 'Trill'], ['mordent', 'Mordent'], ['inverted-mordent', 'Inverted mordent'], ['turn', 'Turn'], ['tremolo', 'Tremolo']];
const TEMPOS = [['Largo', 52], ['Adagio', 72], ['Andante', 92], ['Moderato', 112], ['Allegro', 132], ['Vivace', 160], ['Presto', 188]];
const TUPLETS = [[2, 'Duplet'], [3, 'Triplet'], [4, 'Quadruplet'], [5, 'Quintuplet'], [6, 'Sextuplet'], [7, 'Septuplet'], [9, 'Nonuplet']];
const OCTAVE = 12;
const ZOOM_STEP = 1.2;
const inInput = () => store.mode === 'input';
const hasSelection = () => store.selection.ids.length > 0;

/** Command. Register one family of commands from a table. */
const group = (name, rows) => commands.register(...rows.map(row => ({group: name, hint: false, ...row})));

// ------------------------------------------------------------------ file
group('File', [
  {id: 'new', label: 'New score', icon: 'mdi:file-plus-outline', keys: ['Mod', 'Alt', 'N'], run: () => dialogs.newScore()},
  {id: 'open', label: 'Open file', icon: 'mdi:folder-open-outline', keys: ['Mod', 'O'], run: () => files.openFile()},
  {id: 'save', label: 'Save project', icon: 'mdi:content-save-outline', keys: ['Mod', 'S'], run: () => files.saveProject(false)},
  {id: 'save-as', label: 'Save project as', keys: ['Mod', 'Shift', 'S'], run: () => files.saveProject(true)},
  {id: 'export-pdf', label: 'Export PDF', icon: 'mdi:file-pdf-box', keys: ['Mod', 'P'], run: () => files.exportPdf()},
  {id: 'export-png', label: 'Export PNG', icon: 'mdi:file-image-outline', run: () => files.exportPng()},
  {id: 'export-svg', label: 'Export SVG', icon: 'mdi:svg', run: () => files.exportSvg()},
  {id: 'export-musicxml', label: 'Export MusicXML', icon: 'mdi:file-code-outline', run: () => files.exportMusicXML(false)},
  {id: 'export-mxl', label: 'Export compressed MusicXML', run: () => files.exportMusicXML(true)},
  {id: 'export-midi', label: 'Export MIDI', icon: 'mdi:piano', run: () => files.exportMidi()},
  {id: 'export-wav', label: 'Export audio (WAV)', icon: 'mdi:waveform', run: () => files.exportWav()},
  {id: 'export-parts', label: 'Export all parts (ZIP of PDFs)', icon: 'mdi:folder-zip-outline', enabled: () => store.score.parts.length > 1, run: () => files.exportPartsZip()},
  {id: 'help', label: 'Keyboard help', icon: 'mdi:help-circle-outline', keys: ['F1'], run: () => dialogs.help()},
]);

// ------------------------------------------------------------------ edit
group('Edit', [
  {id: 'undo', label: 'Undo', icon: 'mdi:undo', keys: ['Mod', 'Z'], enabled: () => store.undoStack.length > 0, run: () => store.undo()},
  {id: 'redo', label: 'Redo', icon: 'mdi:redo', keys: ['Mod', 'Shift', 'Z'], aliases: [['Mod', 'Y']], enabled: () => store.redoStack.length > 0, run: () => store.redo()},
  {id: 'cut', label: 'Cut', icon: 'mdi:content-cut', keys: ['Mod', 'X'], enabled: hasSelection, run: () => act.cut()},
  {id: 'copy', label: 'Copy', icon: 'mdi:content-copy', keys: ['Mod', 'C'], enabled: hasSelection, run: () => act.copy()},
  {id: 'paste', label: 'Paste', icon: 'mdi:content-paste', keys: ['Mod', 'V'], run: () => act.paste()},
  {id: 'select-all', label: 'Select all', keys: ['Mod', 'A'], run: () => act.selectAll()},
  {id: 'delete', label: 'Delete', icon: 'mdi:delete-outline', keys: ['Delete'], enabled: hasSelection, run: () => act.deleteSelection()},
  {id: 'transpose-up', label: 'Transpose up a semitone', icon: 'mdi:arrow-up', keys: ['ArrowUp'], when: () => !inInput(), enabled: hasSelection, run: () => act.movePitch({semitones: 1})},
  {id: 'transpose-down', label: 'Transpose down a semitone', icon: 'mdi:arrow-down', keys: ['ArrowDown'], when: () => !inInput(), enabled: hasSelection, run: () => act.movePitch({semitones: -1})},
  {id: 'octave-up', label: 'Up an octave', keys: ['Mod', 'ArrowUp'], enabled: () => hasSelection() || inInput(), run: () => act.movePitch({semitones: OCTAVE})},
  {id: 'octave-down', label: 'Down an octave', keys: ['Mod', 'ArrowDown'], enabled: () => hasSelection() || inInput(), run: () => act.movePitch({semitones: -OCTAVE})},
  {id: 'step-up', label: 'Up a letter step', keys: ['Alt', 'Shift', 'ArrowUp'], enabled: () => hasSelection() || inInput(), run: () => act.movePitch({steps: 1})},
  {id: 'step-down', label: 'Down a letter step', keys: ['Alt', 'Shift', 'ArrowDown'], enabled: () => hasSelection() || inInput(), run: () => act.movePitch({steps: -1})},
  {id: 'transpose-interval', label: 'Transpose by semitones', icon: 'mdi:swap-vertical', run: async () => {
    const text = await dialogs.prompt({title: 'Transpose', label: 'Semitones', value: '2', hint: 'Whole score unless notes are selected. Negative goes down.'});
    const value = Number(text);
    if (text === null) return;
    if (!Number.isInteger(value)) { store.say('Transpose: type a whole number of semitones', true); return; }
    act.transpose(value, true);
  }},
  {id: 'insert-measure', label: 'Insert bar before', keys: ['Alt', 'B'], run: () => act.insertMeasures(1)},
  {id: 'append-measure', label: 'Add bar at end', icon: 'mdi:plus-box-outline', keys: ['Mod', 'B'], run: () => act.appendMeasures(1)},
  {id: 'delete-measure', label: 'Delete selected bars', run: () => act.deleteMeasures()},
]);

// ------------------------------------------------------------ note entry
group('Notes', [
  {id: 'note-input', label: 'Note input', icon: 'mdi:pencil-outline', keys: ['N'], hint: () => (inInput() ? 'Stop note input' : 'Note input'), state: () => inInput(), run: () => act.toggleNoteInput()},
  {id: 'escape', label: 'Stop note input / deselect', keys: ['Escape'], palette: false, enabled: () => inInput() || hasSelection(), run: () => act.escape()},
  {id: 'rest', label: 'Rest', icon: 'mdi:music-rest-quarter', keys: ['R'], hint: 'Rest', enabled: () => inInput() || hasSelection(), run: () => act.enterRest()},
  {id: 'dot', label: 'Dotted note', icon: 'mdi:circle-small', keys: ['.'], state: () => store.duration.dots > 0, run: () => act.toggleDot()},
  {id: 'sharp', label: 'Sharp', icon: 'mdi:music-accidental-sharp', keys: ['+'], state: () => store.accidental === 1, run: () => act.setAccidental(1)},
  {id: 'flat', label: 'Flat', icon: 'mdi:music-accidental-flat', keys: ['-'], state: () => store.accidental === -1, run: () => act.setAccidental(-1)},
  {id: 'natural', label: 'Natural', icon: 'mdi:music-accidental-natural', keys: ['='], state: () => store.accidental === 2, run: () => act.setAccidental(2)},
  {id: 'next', label: 'Next note', keys: ['ArrowRight'], palette: false, run: () => act.stepSelection(1, false)},
  {id: 'previous', label: 'Previous note', keys: ['ArrowLeft'], palette: false, run: () => act.stepSelection(-1, false)},
  {id: 'next-extend', label: 'Extend selection right', keys: ['Shift', 'ArrowRight'], palette: false, when: () => !inInput(), run: () => act.stepSelection(1, true)},
  {id: 'previous-extend', label: 'Extend selection left', keys: ['Shift', 'ArrowLeft'], palette: false, when: () => !inInput(), run: () => act.stepSelection(-1, true)},
  {id: 'next-bar', label: 'Next bar', keys: ['Mod', 'ArrowRight'], run: () => act.stepMeasure(1)},
  {id: 'previous-bar', label: 'Previous bar', keys: ['Mod', 'ArrowLeft'], run: () => act.stepMeasure(-1)},
  {id: 'backspace', label: 'Delete previous note', keys: ['Backspace'], palette: false, enabled: () => inInput() || hasSelection(), run: () => act.backspace()},
  {id: 'staff-up', label: 'Caret to staff above', keys: ['Mod', 'Alt', 'ArrowUp'], when: inInput, run: () => act.moveStaff(-1)},
  {id: 'staff-down', label: 'Caret to staff below', keys: ['Mod', 'Alt', 'ArrowDown'], when: inInput, run: () => act.moveStaff(1)},
]);
// Up and down arrows: in note input they change the last note, outside it they move the selected notes (transpose-up/down above).
group('Notes', [
  {id: 'input-up', label: 'Raise last note a semitone', keys: ['ArrowUp'], when: inInput, palette: false, run: () => act.movePitch({semitones: 1})},
  {id: 'input-down', label: 'Lower last note a semitone', keys: ['ArrowDown'], when: inInput, palette: false, run: () => act.movePitch({semitones: -1})},
]);
LETTERS.forEach(letter => group('Notes', [
  {id: `note-${letter}`, label: `Note ${letter}`, keys: [letter], palette: false, hint: letter === 'A' ? 'Note names A-G' : false, enabled: () => inInput() || hasSelection(), run: () => act.enterLetter(letter, false)},
  {id: `chord-${letter}`, label: `Add ${letter} to chord`, keys: ['Shift', letter], palette: false, when: inInput, run: () => act.enterLetter(letter, true)},
]));
Object.entries(DIGITS).forEach(([digit, [type, icon]]) => group('Notes', [
  {id: `duration-${digit}`, label: durLabel({type}), icon, keys: [digit], hint: digit === '5' ? 'Length 1-7' : false,
    state: () => store.duration.type === type, run: () => act.setDurationKey(digit)},
]));
[1, 2, 3, 4].forEach(voice => group('Notes', [{id: `voice-${voice}`, label: `Voice ${voice}`, keys: ['Mod', 'Alt', String(voice)], state: () => store.caret.voice === voice - 1, run: () => act.chooseVoice(voice - 1)}]));

// --------------------------------------------------------------- markings
group('Add', [
  {id: 'tie', label: 'Tie', keys: ['T'], hint: 'Tie', enabled: hasSelection, run: () => act.tie()},
  {id: 'slur', label: 'Slur', keys: ['S'], hint: 'Slur', enabled: () => store.selection.ids.length > 1, run: () => act.slur()},
  {id: 'crescendo', label: 'Crescendo hairpin', keys: ['<'], enabled: () => store.selection.ids.length > 1, run: () => act.hairpin('crescendo')},
  {id: 'diminuendo', label: 'Diminuendo hairpin', keys: ['>'], enabled: () => store.selection.ids.length > 1, run: () => act.hairpin('diminuendo')},
  {id: 'fermata', label: 'Fermata', enabled: hasSelection, run: () => act.fermata()},
  {id: 'arpeggio', label: 'Arpeggio', enabled: hasSelection, run: () => act.arpeggio()},
  {id: 'grace', label: 'Grace note', enabled: hasSelection, run: () => act.grace()},
  {id: 'chord-symbol', label: 'Chord symbol', icon: 'mdi:guitar-pick', keys: ['K'], hint: 'Chord symbol', enabled: hasSelection, run: async () => {
    const text = await dialogs.prompt({title: 'Chord symbol', label: 'Chord', value: act.currentEventText('chord'), hint: 'For example Am7, F#m/C#, Bb. Empty removes it.'});
    if (text !== null) act.setEventText('chord', text.trim());
  }},
  {id: 'lyrics', label: 'Lyrics', icon: 'mdi:format-text', keys: ['L'], hint: 'Lyrics', enabled: hasSelection, run: async () => {
    const text = await dialogs.prompt({title: 'Lyrics', label: 'Words', value: '', hint: 'Words go on the notes from the selected one. Use - to split a word: Hel-lo world.'});
    if (text !== null && text.trim()) act.setLyricsRun(text);
  }},
  {id: 'lyrics-verse-2', label: 'Lyrics, verse 2', enabled: hasSelection, run: async () => {
    const text = await dialogs.prompt({title: 'Lyrics, verse 2', label: 'Words', value: '', hint: 'Same as verse 1: words go on the notes from the selected one.'});
    if (text !== null && text.trim()) act.setLyricsRun(text, 2);
  }},
  {id: 'expression', label: 'Expression text', icon: 'mdi:format-italic', enabled: hasSelection, run: async () => {
    const text = await dialogs.prompt({title: 'Expression text', label: 'Text', value: act.currentEventText('text'), hint: 'For example dolce or rit. Empty removes it.'});
    if (text !== null) act.setEventText('text', text.trim());
  }},
  {id: 'fingering', label: 'Fingering', enabled: hasSelection, run: async () => {
    const text = await dialogs.prompt({title: 'Fingering', label: 'Finger', value: '', hint: 'A number such as 3, or 1-2 for a change. Empty removes it.'});
    if (text !== null) act.setFingering(text.trim());
  }},
  {id: 'tempo-custom', label: 'Tempo mark', icon: 'mdi:metronome', run: async () => {
    const text = await dialogs.prompt({title: 'Tempo', label: 'Beats per minute', value: '100', hint: 'Quarter notes per minute. Put it on the selected bar.'});
    const bpm = Number(text);
    if (text === null) return;
    if (!(bpm > 0)) { store.say('Tempo: type a number above zero', true); return; }
    act.setTempo({bpm, unit: 'quarter', dotted: false});
  }},
  {id: 'rehearsal', label: 'Rehearsal mark', run: async () => {
    const text = await dialogs.prompt({title: 'Rehearsal mark', label: 'Mark', value: 'A', hint: 'A letter or number above the bar. Empty removes it.'});
    if (text !== null) act.rehearsal(text.trim());
  }},
  {id: 'repeat-start', label: 'Repeat start', icon: 'mdi:repeat', run: () => act.repeat('start')},
  {id: 'repeat-end', label: 'Repeat end', run: () => act.repeat('end')},
  {id: 'ending-1', label: 'First ending', run: () => act.volta([1])},
  {id: 'ending-2', label: 'Second ending', run: () => act.volta([2])},
  {id: 'barline-double', label: 'Double barline', run: () => act.barline('double')},
  {id: 'barline-final', label: 'Final barline', run: () => act.barline('final')},
  {id: 'barline-normal', label: 'Normal barline', run: () => act.barline(null)},
]);
DYNAMICS.forEach(name => group('Add', [{id: `dynamic-${name}`, label: `Dynamic ${name}`, enabled: hasSelection, run: () => act.dynamic(name)}]));
ARTICULATIONS.forEach(([name, label]) => group('Add', [{id: `artic-${name}`, label, enabled: hasSelection, run: () => act.articulation(name)}]));
ORNAMENTS.forEach(([name, label]) => group('Add', [{id: `orn-${name}`, label, enabled: hasSelection, run: () => act.ornament(name)}]));
TUPLETS.forEach(([count, label]) => group('Add', [{id: `tuplet-${count}`, label, keys: count <= 9 ? ['Alt', String(count)] : undefined, enabled: hasSelection, run: () => act.tuplet(count)}]));
TEMPOS.forEach(([name, bpm]) => group('Add', [{id: `tempo-${name.toLowerCase()}`, label: `${name} (${bpm})`, run: () => act.setTempo({bpm, unit: 'quarter', dotted: false, text: name})}]));
KEY_NAMES.forEach(([fifths, name]) => group('Format', [{id: `key-${fifths}`, label: `Key: ${name} major`, run: () => act.setKey(fifths, false)}]));
TIME_SIGNATURES.forEach(([num, den]) => group('Format', [{id: `time-${num}-${den}`, label: `Time signature ${num}/${den}`, run: () => act.setTime(num, den)}]));
Object.entries(CLEFS).forEach(([name, clef]) => group('Format', [{id: `clef-${name}`, label: `Clef: ${name.replace('-', ' ')}`, run: () => act.setClef(clef)}]));

// ------------------------------------------------------------------ view
group('View', [
  {id: 'view-page', label: 'Page view', icon: 'mdi:file-document-outline', state: () => store.view === 'page', run: () => { store.view = 'page'; }},
  {id: 'view-continuous', label: 'Continuous view', icon: 'mdi:view-sequential-outline', state: () => store.view === 'continuous', run: () => { store.view = 'continuous'; }},
  {id: 'zoom-in', label: 'Zoom in', icon: 'mdi:magnify-plus-outline', keys: ['Mod', '='], aliases: [['Mod', '+']], run: () => view.zoomBy(ZOOM_STEP)},
  {id: 'zoom-out', label: 'Zoom out', icon: 'mdi:magnify-minus-outline', keys: ['Mod', '-'], run: () => view.zoomBy(1 / ZOOM_STEP)},
  {id: 'zoom-fit', label: 'Fit width', icon: 'mdi:fit-to-page-outline', keys: ['Mod', '0'], run: () => view.fit()},
  {id: 'night-paper', label: 'Dark paper', state: () => store.nightPaper, run: () => { store.nightPaper = !store.nightPaper; }},
  {id: 'focus-page', label: 'Focus on the page', icon: 'mdi:fullscreen', keys: ['Mod', 'Shift', 'F'], state: () => store.focus, run: () => { store.focus = !store.focus; }},
  {id: 'side-panel', label: 'Side panel', icon: 'mdi:dock-right', keys: ['F9'], state: () => store.sideOpen, run: () => { store.sideOpen = !store.sideOpen; }},
  {id: 'panel-palette', label: 'Palettes', keys: ['F8'], run: () => { store.sidePanel = 'palette'; store.sideOpen = true; }},
  {id: 'panel-mixer', label: 'Mixer', icon: 'mdi:tune-vertical', keys: ['F10'], run: () => { store.sidePanel = 'mixer'; store.sideOpen = true; }},
  {id: 'panel-parts', label: 'Parts', run: () => { store.sidePanel = 'parts'; store.sideOpen = true; }},
  {id: 'panel-score', label: 'Score settings', run: () => { store.sidePanel = 'score'; store.sideOpen = true; }},
  {id: 'theme', label: 'Toggle light / dark', icon: 'mdi:theme-light-dark', keys: ['Mod', 'Shift', 'L'], state: () => (store.theme === 'dark' ? 'Dark' : 'Light'), run: () => { store.theme = store.theme === 'dark' ? 'light' : 'dark'; }},
  {id: 'full-score', label: 'Show full score', state: () => store.partView === null, run: () => { store.partView = null; }},
]);
Object.keys(PAPER).forEach(key => group('View', [{id: `paper-${key}`, label: `Paper: ${PAPER[key].label}`, state: () => store.paper === key, run: () => { store.paper = key; }}]));
FONTS.forEach(font => group('View', [{id: `font-${font}`, label: `Music font: ${font}`, state: () => store.font === font, run: () => { store.font = font; }}]));

// ------------------------------------------------------------------ play
group('Play', [
  {id: 'play', label: 'Play / pause', icon: 'mdi:play-pause', keys: ['Space'], hint: () => (store.playing ? 'Pause' : 'Play'), state: () => store.playing, run: () => player.toggle()},
  {id: 'stop', label: 'Stop', icon: 'mdi:stop', keys: ['Mod', '.'], run: () => player.stop()},
  {id: 'rewind', label: 'Back to start', icon: 'mdi:skip-previous', keys: ['Home'], run: () => { store.position = 0; player.refresh(); }},
  {id: 'play-from-selection', label: 'Play from selection', enabled: hasSelection, run: () => { const first = store.selectedEvents[0]; player.seek(first.measure, first.start); if (!store.playing) player.play(); }},
  {id: 'loop', label: 'Loop', icon: 'mdi:repeat', keys: ['Mod', 'Alt', 'L'], state: () => store.loop, run: () => { store.loop = !store.loop; player.refresh(); }},
  {id: 'metronome', label: 'Metronome', icon: 'mdi:metronome', keys: ['M'], state: () => store.metronome, run: () => { store.metronome = !store.metronome; }},
  {id: 'count-in', label: 'Count-in bar', state: () => store.countIn, run: () => { store.countIn = !store.countIn; }},
  {id: 'midi-input', label: 'MIDI keyboard input', icon: 'mdi:piano', run: () => midiStart()},
]);

// ----------------------------------------------------------------- demos
DEMOS.forEach(demo => group('Demos', [{id: `demo-${demo.id}`, label: `${demo.title}`, run: () => loadDemo(demo.id)}]));

// A few key hints that stay on the bar for the current context (never run: the keys belong to the commands above).
commands.register(
  {id: 'hint-click', label: 'Select', keys: ['Click'], native: true, when: () => !inInput()},
  {id: 'hint-click-input', label: 'Place note', keys: ['Click'], native: true, when: inInput},
);
