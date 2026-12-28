/**
 * The trash slot of the pack and creative windows: deleting a stack, and keeping the last deleted stack so one click or Ctrl+Z gives it back.
 * Only one stack is kept (the last one): the next delete replaces it. Stacks are {id, n, dur?}; lists are the arrays or objects the inventory holds (pack slots, crate, armour).
 * Every function takes plain data, so the pack, the creative tab and the tests share the same code.
 */

export class Trash {
  constructor() {
    /** @type {{id:number,n:number,dur?:number}|null} The last deleted stack, or null. */
    this.last = null;
  }

  /**
   * Command. Deletes a stack: it becomes the stack that can be restored, and the one it replaces is gone for good.
   * @param {{id:number,n:number,dur?:number}} stack
   * @example t.discard({id: 3, n: 12}); t.last // {id: 3, n: 12}
   */
  discard(stack) { this.last = {...stack}; }

  /**
   * Command. Gives the last deleted stack back to an inventory (`add`). What does not fit stays in the trash. Returns how many items came back.
   * @param {{add: Function}} inv - an Inventory
   * @returns {number}
   * @example t.discard({id: 3, n: 12}); t.restoreInto(inv) // 12
   */
  restoreInto(inv) {
    const s = this.last;
    if (!s) return 0;
    const left = inv.add(s.id, s.n, s.dur);
    this.last = left > 0 ? {...s, n: left} : null;
    return s.n - left;
  }
}

/**
 * Command. Deletes the stack in `list[key]` into the trash. Returns whether there was one.
 * @param {Trash} trash
 * @param {Array|Object} list - pack slots (key: index) or the armour object (key: "head")
 * @param {number|string} key
 * @example trashFrom(t, inv.slots, 4) // true, and inv.slots[4] is null
 */
export function trashFrom(trash, list, key) {
  const s = list[key];
  if (!s) return false;
  trash.discard(s);
  list[key] = null;
  return true;
}
