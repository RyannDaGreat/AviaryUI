// The run error mark: the line of the latest cart error gets an error background, a marked line number and the message
// at its end, until the next run. The mark follows edits (it is mapped through every change).
import {StateEffect, StateField, RangeSet} from "@codemirror/state";
import {Decoration, EditorView, WidgetType, GutterMarker, gutterLineClass} from "@codemirror/view";

/** Effect: mark a line ({line, message}) or clear the mark (null). */
export const setErrorMark = StateEffect.define();

/**
 * Pure function. The latest error with a line in a console log, unless a run or load came after it.
 *
 * @param {{kind: string, text: string, line: number|null}[]} log - runner.log, oldest first
 * @returns {{line: number, message: string, id: number}|null}
 *
 * @example latestError([{kind: "info", text: 'run "x"'}, {id: 2, kind: "error", text: "cart:3: boom\ntraceback", line: 3}]) // {line: 3, message: "boom", id: 2}
 * @example latestError([{kind: "error", text: "cart:3: boom", line: 3}, {kind: "info", text: 'run "x"'}]) // null
 */
export function latestError(log) {
  for (let index = log.length - 1; index >= 0; index--) {
    const entry = log[index];
    if (entry.kind === "error" && entry.line) return {line: entry.line, message: entry.text.split("\n")[0].replace(/^[^:\n]*:\d+:\s*/, ""), id: entry.id};
    if (entry.kind === "info" && /^(run|loaded) /.test(entry.text)) return null;
  }
  return null;
}

/** The message at the end of the marked line. */
class ErrorNote extends WidgetType {
  constructor(message) { super(); this.message = message; }
  eq(other) { return other.message === this.message; }
  /** Query (builds DOM). */
  toDOM() { return Object.assign(document.createElement("span"), {className: "cm-floe-error-note", textContent: this.message}); }
}

const gutterMark = new class extends GutterMarker { elementClass = "cm-floe-error-gutter"; }();

/** The marked line: {pos (start of the line, mapped through edits), message, id (the console entry)}, or null. */
const errorField = StateField.define({
  create: () => null,
  update(value, transaction) {
    for (const effect of transaction.effects) {
      if (!effect.is(setErrorMark)) continue;
      if (!effect.value || effect.value.line > transaction.state.doc.lines) return null;  // the line no longer exists
      return {pos: transaction.state.doc.line(effect.value.line).from, message: effect.value.message, id: effect.value.id};
    }
    return value && transaction.docChanged ? {...value, pos: transaction.changes.mapPos(value.pos)} : value;
  },
  provide: field => [
    EditorView.decorations.compute([field], state => {
      const value = state.field(field);
      if (!value) return Decoration.none;
      const line = state.doc.lineAt(value.pos);
      return Decoration.set([Decoration.line({class: "cm-floe-error-line"}).range(line.from), Decoration.widget({widget: new ErrorNote(value.message), side: 1}).range(line.to)]);
    }),
    gutterLineClass.compute([field], state => {
      const value = state.field(field);
      return value ? RangeSet.of([gutterMark.range(state.doc.lineAt(value.pos).from)]) : RangeSet.empty;
    }),
  ],
});

/** Query (reads the editor state). The console entry id of the marked error, or null. */
export function markedErrorId(state) {
  const value = state.field(errorField, false);
  return value ? value.id : null;
}

export const errorMark = errorField;  // the extension to add to the editor
