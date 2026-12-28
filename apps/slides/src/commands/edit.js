/**
 * Edit commands: undo and redo, the clipboard, select, delete, duplicate, nudge, edit text, cancel (Escape); and the
 * Arrange group: group, stacking order, align, distribute, rotate, flip, crop, snapping and grid.
 *
 * Keys here work on the canvas; none fires while text is typed in a field, and the slide list keeps its own keys
 * (`keyWhen: notInList`), but the palette runs them from anywhere. The clipboard keys are left to the browser
 * (`passthrough`): its copy, cut and paste events reach the system clipboard (canvas/clipboard.svelte.js).
 */
import {app, undo, redo, currentSlide} from "../lib/state/app.svelte.js";
import {canvasMode, canvasActions, guides} from "../canvas/view.svelte.js";
import {drawnSelection, movableSelection, alignSelection, distributeSelection, groupSelection, ungroupSelection, canGroup, canUngroup,
  reorderSelection, rotateSelection, flipSelection, nudgeSelection, deleteSelection, duplicateSelection, selectAll, cycleSelection,
  startTextEditing, canHoldText} from "../canvas/commands.svelte.js";
import {copySelection, cutSelection, pasteFromMenu} from "../canvas/clipboard.svelte.js";
import {stepHistory} from "../lib/text/commands.js";
import {textSession} from "../lib/text/session.svelte.js";
import {showSession} from "../show/player.svelte.js";
import {closeMasterView} from "../design/design-commands.svelte.js";
import {inEditView, onCanvas, hasSelection, editable, notInList, when} from "./predicates.js";

const NUDGE = 1;  // slide units per arrow press: one unit is the finest visible step at full zoom
const NUDGE_FAR = 10;  // with Shift
const QUARTER_TURN = 90;  // degrees per rotate click

/** Query. The one selected element when it is an image that is not locked (it can be cropped), else null. */
const croppable = () => {
  const [el] = drawnSelection();
  return drawnSelection().length === 1 && el.type === "image" && !el.locked ? el : null;
};
/** Query. Whether the selected element is one shape that holds text, or a crop is open (Enter then ends it). */
const canEnter = c => hasSelection(c) && (c.cropping || (c.selected === 1 && canHoldText(drawnSelection()[0])));
/** Query. How many selected elements can move (locked ones cannot); 0 with nothing selected. */
const movable = () => app.selection.length ? movableSelection().length : 0;
const arranging = c => c.canvas && movable() > 0;
const nothingToCancel = c => !c.tool && !c.cropping && !c.inGroup && c.selected === 0;

/** Command. Undo, or while typing text undo and keep the editor on the same element. */
const undoStep = () => textSession.editor && document.activeElement?.closest(".tb-editor") ? stepHistory(undo) : undo();
/** Command. Redo, the same way. */
const redoStep = () => textSession.editor && document.activeElement?.closest(".tb-editor") ? stepHistory(redo) : redo();

const NUDGES = [["Left", "ArrowLeft", -1, 0], ["Right", "ArrowRight", 1, 0], ["Up", "ArrowUp", 0, -1], ["Down", "ArrowDown", 0, 1]];

export const EDIT = [
  {id: "undo", label: "Undo", icon: "mdi:undo", keys: ["Mod", "Z"], repeat: true, when: inEditView, enabled: c => c.canUndo || c.editingText, hint: when(c => c.canUndo, "Undo"), run: undoStep},
  {id: "redo", label: "Redo", icon: "mdi:redo", keys: ["Mod", "Y"], aliases: [["Mod", "Shift", "Z"]], repeat: true, when: inEditView, enabled: c => c.canRedo || c.editingText, hint: when(c => c.canRedo, "Redo"), run: redoStep},
  // The same keys while the text editor has the focus: typing:true lets them through a text field, keyWhen keeps them out of the Format pane's fields (their own undo).
  {id: "undo-typing", label: "Undo typing", keys: ["Mod", "Z"], repeat: true, typing: true, keyWhen: c => c.focus === "editor", when: c => inEditView(c) && c.editor, palette: false, hint: false, run: undoStep},
  {id: "redo-typing", label: "Redo typing", keys: ["Mod", "Y"], aliases: [["Mod", "Shift", "Z"]], repeat: true, typing: true, keyWhen: c => c.focus === "editor", when: c => inEditView(c) && c.editor, palette: false, hint: false, run: redoStep},
  {id: "cut", label: "Cut", icon: "mdi:content-cut", keys: ["Mod", "X"], passthrough: true, when: c => c.canvas, enabled: editable, keyWhen: notInList, hint: false, run: cutSelection},
  {id: "copy", label: "Copy", icon: "mdi:content-copy", keys: ["Mod", "C"], passthrough: true, when: c => c.canvas, enabled: hasSelection, keyWhen: notInList, hint: when(hasSelection, "Copy"), run: copySelection},
  {id: "paste", label: "Paste", icon: "mdi:content-paste", keys: ["Mod", "V"], passthrough: true, when: c => c.canvas, enabled: onCanvas, keyWhen: notInList, hint: when(c => onCanvas(c) && c.selected === 0, "Paste"), run: pasteFromMenu},
  {id: "select-all", label: "Select all", icon: "mdi:select-all", keys: ["Mod", "A"], when: c => c.canvas, enabled: onCanvas, keyWhen: notInList, hint: false, run: selectAll},
  {id: "select-next", label: "Select next element", icon: "mdi:arrow-right-bold-box-outline", keys: ["Tab"], when: c => c.canvas, enabled: onCanvas, keyWhen: c => c.focus === "canvas", hint: when(c => onCanvas(c) && c.selected === 0, "Select next"), run: () => cycleSelection(1)},
  {id: "select-previous", label: "Select previous element", icon: "mdi:arrow-left-bold-box-outline", keys: ["Shift", "Tab"], when: c => c.canvas, enabled: onCanvas, keyWhen: c => c.focus === "canvas", hint: false, run: () => cycleSelection(-1)},
  {id: "edit-text", label: "Edit text", icon: "mdi:text-box-edit-outline", keys: ["Enter"], aliases: [["F2"]], when: c => c.canvas, enabled: canEnter, keyWhen: notInList,
    hint: c => canEnter(c) && (c.cropping ? "Done cropping" : "Edit text"), run: () => canvasMode.crop ? canvasMode.crop = null : startTextEditing(app.selection[0])},
  {id: "duplicate", label: "Duplicate", icon: "mdi:content-duplicate", keys: ["Mod", "D"], when: c => c.canvas, enabled: editable, keyWhen: notInList, hint: when(editable, "Duplicate"), run: duplicateSelection},
  {id: "delete", label: "Delete", icon: "mdi:delete-outline", keys: ["Delete"], aliases: [["Backspace"]], when: c => c.canvas, enabled: editable, keyWhen: notInList, hint: when(editable, "Delete"), run: deleteSelection},
  ...NUDGES.flatMap(([name, key, dx, dy]) => [
    {id: `nudge-${name.toLowerCase()}`, label: `Nudge ${name.toLowerCase()}`, icon: `mdi:arrow-${name.toLowerCase()}`, keys: [key], repeat: true, when: c => c.canvas, enabled: editable, keyWhen: notInList, hint: false,
      run: () => nudgeSelection(dx * NUDGE, dy * NUDGE)},
    {id: `nudge-${name.toLowerCase()}-far`, label: `Nudge ${name.toLowerCase()} ×10`, icon: `mdi:arrow-${name.toLowerCase()}-bold`, keys: ["Shift", key], repeat: true, when: c => c.canvas, enabled: editable, keyWhen: notInList, hint: false,
      run: () => nudgeSelection(dx * NUDGE_FAR, dy * NUDGE_FAR)},
  ]),
  {id: "nudge", label: "Nudge", keys: ["Arrows"], native: true, when: editable, hint: "Nudge"},  // the bar names the four arrows once
  {id: "cancel", label: "Cancel or deselect", icon: "mdi:close", keys: ["Escape"], when: c => c.canvas, keyWhen: notInList,
    enabled: c => !c.editingText && !nothingToCancel(c), hint: c => !c.editingText && (c.tool ? "Cancel tool" : c.cropping ? "Done" : c.inGroup ? "Leave group" : c.selected > 0 && "Deselect"),
    run: () => {
      if (app.tool) app.tool = null;
      else if (canvasMode.crop) canvasMode.crop = null;
      else if (canvasMode.group) { app.selection = [canvasMode.group]; canvasMode.group = null; }
      else app.selection = [];
    }},
  {id: "stop-editing", label: "Stop editing text", icon: "mdi:check", keys: ["Escape"], typing: true, when: c => c.editor, hint: "Done", run: () => textSession.editor.exit()},
  {id: "close-master", label: "Close slide master", icon: "mdi:close-box-outline", keys: ["Escape"], when: c => c.view === "master",
    enabled: c => !c.editingText && nothingToCancel(c), hint: when(c => !c.editingText && nothingToCancel(c), "Close master"), run: closeMasterView},
  {id: "fit-slide", label: "Fit slide in window", icon: "mdi:fit-to-screen-outline", keys: ["Mod", "0"], when: c => c.canvas, hint: false, run: () => canvasActions.fit()},
  {id: "gesture-select", label: "Select", keys: ["Click"], native: true, when: c => onCanvas(c) && c.selected === 0 && !c.tool, hint: "Select"},
  {id: "gesture-draw", label: "Draw the shape", keys: ["Drag"], native: true, when: c => onCanvas(c) && Boolean(c.tool), hint: "Draw"},
  {id: "gesture-move", label: "Move the selection", keys: ["Drag"], native: true, when: c => hasSelection(c) && !c.tool && !c.cropping, hint: "Move"},
  {id: "gesture-zoom", label: "Zoom about the pointer", keys: ["Ctrl", "Wheel"], native: true, when: c => c.canvas && c.selected === 0, hint: "Zoom"},
];

const GROUPING = [
  {id: "group", label: "Group", icon: "mdi:group", keys: ["Mod", "G"], when: c => c.canvas, enabled: c => editable(c) && c.selected > 1 && canGroup(), keyWhen: notInList, hint: when(c => editable(c) && c.selected > 1 && canGroup(), "Group"), run: groupSelection},
  {id: "ungroup", label: "Ungroup", icon: "mdi:ungroup", keys: ["Mod", "Shift", "G"], when: c => c.canvas, enabled: c => editable(c) && canUngroup(), keyWhen: notInList, hint: when(c => editable(c) && canUngroup(), "Ungroup"), run: ungroupSelection},
  {id: "bring-forward", label: "Bring forward", icon: "mdi:arrange-bring-forward", keys: ["Mod", "]"], when: c => c.canvas, enabled: editable, keyWhen: notInList, hint: false, run: () => reorderSelection("forward")},
  {id: "send-backward", label: "Send backward", icon: "mdi:arrange-send-backward", keys: ["Mod", "["], when: c => c.canvas, enabled: editable, keyWhen: notInList, hint: false, run: () => reorderSelection("backward")},
  {id: "bring-to-front", label: "Bring to front", icon: "mdi:arrange-bring-to-front", keys: ["Mod", "Shift", "}"], aliases: [["Mod", "Shift", "]"]], when: c => c.canvas, enabled: editable, keyWhen: notInList, hint: false, run: () => reorderSelection("front")},
  {id: "send-to-back", label: "Send to back", icon: "mdi:arrange-send-to-back", keys: ["Mod", "Shift", "{"], aliases: [["Mod", "Shift", "["]], when: c => c.canvas, enabled: editable, keyWhen: notInList, hint: false, run: () => reorderSelection("back")},
  ...[["left", "Align left", "mdi:align-horizontal-left"], ["center", "Align centre", "mdi:align-horizontal-center"], ["right", "Align right", "mdi:align-horizontal-right"],
    ["top", "Align top", "mdi:align-vertical-top"], ["middle", "Align middle", "mdi:align-vertical-center"], ["bottom", "Align bottom", "mdi:align-vertical-bottom"]]
    .map(([mode, label, icon]) => ({id: `align-${mode}`, label, icon, when: c => c.canvas, enabled: arranging, run: () => alignSelection(mode)})),
  {id: "distribute-horizontally", label: "Distribute horizontally", icon: "mdi:distribute-horizontal-center", when: c => c.canvas, enabled: c => arranging(c) && (movable() === 1 || movable() >= 3), run: () => distributeSelection("x")},
  {id: "distribute-vertically", label: "Distribute vertically", icon: "mdi:distribute-vertical-center", when: c => c.canvas, enabled: c => arranging(c) && (movable() === 1 || movable() >= 3), run: () => distributeSelection("y")},
  {id: "rotate-left", label: "Rotate left 90°", icon: "mdi:rotate-left-variant", when: c => c.canvas, enabled: arranging, run: () => rotateSelection(-QUARTER_TURN)},
  {id: "rotate-right", label: "Rotate right 90°", icon: "mdi:rotate-right-variant", when: c => c.canvas, enabled: arranging, run: () => rotateSelection(QUARTER_TURN)},
  {id: "flip-horizontal", label: "Flip horizontal", icon: "mdi:flip-horizontal", when: c => c.canvas, enabled: arranging, run: () => flipSelection("h")},
  {id: "flip-vertical", label: "Flip vertical", icon: "mdi:flip-vertical", when: c => c.canvas, enabled: arranging, run: () => flipSelection("v")},
  {id: "crop", label: "Crop", icon: "mdi:crop", when: c => c.canvas, enabled: c => Boolean(croppable()) || c.cropping, state: c => c.cropping ? "On" : undefined,
    run: () => { canvasMode.crop = canvasMode.crop ? null : croppable().id; }},
  {id: "snap-guides", label: "Snap to guides", icon: "mdi:magnet", state: () => guides.snap, run: () => { guides.snap = !guides.snap; }},
  {id: "grid", label: "Grid", icon: "mdi:grid", state: () => guides.grid, run: () => { guides.grid = !guides.grid; }},
];

export {GROUPING as ARRANGE};
