// Snapshot-based undo/redo. `snap()` returns an immutable-ish copy of editable state, `apply(s)` restores it.
export class History {
  constructor(snap, apply, limit = 120) {
    this.snap = snap; this.apply = apply; this.limit = limit;
    this.reset();
  }
  reset() {
    this.stack = [this.snap()];
    this.idx = 0;
    this.ver = 0;
  }
  // call after each completed edit
  record() {
    const s = this.snap();
    this.stack.length = this.idx + 1;
    this.stack.push(s);
    if (this.stack.length > this.limit) this.stack.shift();
    this.idx = this.stack.length - 1;
    this.ver++;
  }
  get canUndo() { return this.idx > 0; }
  get canRedo() { return this.idx < this.stack.length - 1; }
  undo() { if (!this.canUndo) return false; this.idx--; this.apply(this.stack[this.idx]); this.ver++; return true; }
  redo() { if (!this.canRedo) return false; this.idx++; this.apply(this.stack[this.idx]); this.ver++; return true; }
}
