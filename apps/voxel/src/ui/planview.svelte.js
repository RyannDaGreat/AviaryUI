/**
 * State of the craft plan window (CraftPlan.svelte): which item it shows, and a counter that goes up whenever it crafted something, so the
 * lists behind it (the pack's recipe list, the item list) know the pack changed and look again.
 */

/** key: the item key shown ("" for closed); version: counts the crafts made from the window. */
export const planView = $state({key: "", version: 0});

/** Command. Opens the plan window on an item (key, not id). */
export function openPlan(key) { planView.key = key; }

/** Command. Closes the plan window. */
export function closePlan() { planView.key = ""; }

/** Command. Tells the lists behind the window that the pack changed. */
export function packChanged() { planView.version++; }
