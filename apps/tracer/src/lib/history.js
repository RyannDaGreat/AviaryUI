/**
 * Undo/redo by document snapshots (JSON strings). Documents are small (meshes live in the asset store), so a full
 * snapshot per step is simple and exact. No step limit: a few kilobytes per step.
 */
export class History {
  constructor() {
    this.past = [];
    this.future = [];
    this.current = null;
  }

  /** Command. Starts over from a document (new scene, opened file, demo): nothing to undo. */
  reset(doc) {
    this.past = [];
    this.future = [];
    this.current = JSON.stringify(doc);
  }

  /**
   * Command. Records the document as a new step if it differs from the last one.
   *
   * Returns:
   *   boolean: whether a step was recorded
   */
  commit(doc) {
    const json = JSON.stringify(doc);
    if (json === this.current) return false;
    this.past.push(this.current);
    this.future = [];
    this.current = json;
    return true;
  }

  /** Command. Steps back. Returns the document to show, or null when there is nothing to undo. */
  undo() {
    if (!this.past.length) return null;
    this.future.push(this.current);
    this.current = this.past.pop();
    return JSON.parse(this.current);
  }

  /** Command. Steps forward. Returns the document to show, or null when there is nothing to redo. */
  redo() {
    if (!this.future.length) return null;
    this.past.push(this.current);
    this.current = this.future.pop();
    return JSON.parse(this.current);
  }

  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }
}
