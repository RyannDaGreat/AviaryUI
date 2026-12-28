/**
 * Keyboard of the grid while nothing is being edited: moving, selecting, clearing, formatting shortcuts and starting an edit.
 */
import {ctrlJump, currentRegion} from "./nav.js";
import {runCommand} from "../commands/registry.js";
import * as fmt from "../commands/format.js";
import {removeChart} from "../commands/charts.js";
import {MAX_ROWS, MAX_COLS} from "../lib/addr.js";

/** Query. Whether a key event types a character (not a shortcut): it starts an edit with that character. */
const typesCharacter = e => e.key.length === 1 && !e.metaKey && (!e.ctrlKey || e.getModifierState("AltGraph")) && (!e.altKey || e.getModifierState("AltGraph"));

const ARROWS = {ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1]};

/**
 * Command. Handle one key press for the grid. Returns true when it was a grid key (the event's default is prevented, unless
 * it types a character: that goes into the editor which the call opens).
 *
 * @param {object} app - the Controller
 * @param {KeyboardEvent} e
 * @returns {boolean}
 */
export function idleKey(app, e) {
  const key = e.key, ctrl = e.ctrlKey || e.metaKey, shift = e.shiftKey;
  const done = () => { e.preventDefault(); return true; };
  const run = id => { runCommand(app, id); return done(); };

  if (key in ARROWS) {
    const [dr, dc] = ARROWS[key];
    if (app.selectedChart && !shift && !ctrl) app.selectedChart = null;
    if (ctrl) {
      const from = shift ? app.selection.focus : app.selection.active;
      const to = ctrlJump(app.wb, app.sheet, from, dr, dc);
      if (shift) app.extendTo(to.r, to.c); else app.selectCell(to.r, to.c);
    } else app.move(dr, dc, {extend: shift});
    return done();
  }
  if (ctrl) {
    const lower = key.toLowerCase();
    switch (lower) {
      case "z": return run(shift ? "redo" : "undo");
      case "y": return run("redo");
      case "b": fmt.toggle(app, "bold", "Bold"); return done();
      case "i": fmt.toggle(app, "italic", "Italic"); return done();
      case "u": fmt.toggle(app, "underline", "Underline"); return done();
      case "5": fmt.toggle(app, "strike", "Strikethrough"); return done();
      case "f": return run("find");
      case "h": return run("replace");
      case "d": return run("fillDown");
      case "r": return run("fillRight");
      case "1": return run("numberFormat");
      case "`": return run("formulas");
      case "=": case "+": return run("zoomIn");
      case "-": return run("zoomOut");
      case "0": return run("zoomReset");
      case ";": return run(shift ? "insertTime" : "insertDate");
      case "l": if (shift) return run("filter"); break;
      case "a": {
        const g = app.range, one = g.r1 === g.r2 && g.c1 === g.c2;
        const region = one ? currentRegion(app.wb, app.sheet, app.selection.active) : null;
        if (region && (region.r1 !== region.r2 || region.c1 !== region.c2)) app.selectRanges([region], app.selection.active); else app.selectAll();
        return done();
      }
      case " ": app.selectColumns(app.selection.active.c, app.selection.active.c, true); return done();
      case "home": app.selectCell(0, 0); return done();
      case "end": {
        const ext = app.wb.contentExtent(app.sheet);
        app.selectCell(Math.max(0, ext.rows - 1), Math.max(0, ext.cols - 1));
        return done();
      }
      case "v": if (shift) { app.pasteValuesNext = true; } return false;  // the paste event follows; it reads the flag
      case "c": case "x": return false;  // the copy and cut events do the work
      default: return false;
    }
  }
  switch (key) {
    case "Enter": app.move(shift ? -1 : 1, 0, {within: true}); return done();
    case "Tab": app.move(0, shift ? -1 : 1, {within: true}); return done();
    case "Delete": case "Backspace":
      if (app.selectedChart) removeChart(app, app.selectedChart); else fmt.clearContents(app);
      return done();
    case "F2": app.startEdit("edit"); return done();
    case "F1": return run("help");
    case "F3": if (shift) return run("function"); return false;
    case "Escape":
      if (app.clip) app.clip = null;
      app.selectedChart = null;
      if (app.findOpen) app.findOpen = false;
      return done();
    case "Home": { const r = app.selection.focus.r; if (shift) app.extendTo(r, 0); else app.selectCell(app.selection.active.r, 0); return done(); }
    case "PageDown": case "PageUp": {
      const dir = key === "PageDown" ? 1 : -1, wide = e.altKey;
      const step = wide ? app.grid.pageCols() : app.grid.pageRows();
      const base = shift ? app.selection.focus : app.selection.active;
      const to = {r: Math.min(MAX_ROWS - 1, Math.max(0, base.r + (wide ? 0 : dir * step))), c: Math.min(MAX_COLS - 1, Math.max(0, base.c + (wide ? dir * step : 0)))};
      if (shift) app.extendTo(to.r, to.c); else app.selectCell(to.r, to.c);
      return done();
    }
    case " ": if (shift) { app.selectRows(app.selection.active.r, app.selection.active.r, true); return done(); } break;
    default: break;
  }
  if (typesCharacter(e)) { app.startEdit("enter", ""); return false; }  // the character lands in the editor by itself
  return false;
}

/** Command. Called by the grid on composition start (an IME beginning to type) so the editor opens before the text arrives. */
export function compositionStart(app) { if (!app.edit) app.startEdit("enter", ""); }
