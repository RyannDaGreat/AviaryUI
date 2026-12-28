/**
 * A Recorder collects the pixel writes of one gesture (a stroke, a shape drag, a move) so they become one undo step,
 * and can roll them back for live shape previews.
 */
export class Recorder {
  /** @param {import("./doc.svelte.js").Doc} doc */
  constructor(doc) {
    this.doc = doc;
    this.touched = new Map();  // buffer key -> {buf, before: Map<index, old value>}
  }

  /** Command. Write one value into a buffer, remembering the value from before the gesture. */
  write(key, index, value) {
    const buf = this.doc.ensureBuffer(key);
    if (buf[index] === value) return;
    let entry = this.touched.get(key);
    if (!entry) this.touched.set(key, entry = {buf, before: new Map()});
    if (!entry.before.has(index)) entry.before.set(index, buf[index]);
    buf[index] = value;
  }

  /** Command. Put one written index back to its value from before the gesture. */
  revert(key, index) {
    const entry = this.touched.get(key);
    if (entry?.before.has(index)) entry.buf[index] = entry.before.get(index);
  }

  /** Command. Roll back every write of the gesture so far. */
  revertAll() {
    for (const {buf, before} of this.touched.values()) for (const [index, value] of before) buf[index] = value;
    this.touched.clear();
  }

  /** Command. Record the gesture as one undo step (nothing when no value really changed). Returns true when recorded. */
  commit(label) {
    const changes = [];
    for (const [key, {buf, before}] of this.touched) {
      const indices = [...before.keys()].filter(i => buf[i] !== before.get(i)).sort((a, b) => a - b);
      if (!indices.length) continue;
      changes.push({key, indices: Int32Array.from(indices), before: buf.constructor.from(indices, i => before.get(i)), after: buf.constructor.from(indices, i => buf[i])});
    }
    this.touched.clear();
    if (!changes.length) return false;
    this.doc.record({type: "pixels", label, changes});
    return true;
  }
}
