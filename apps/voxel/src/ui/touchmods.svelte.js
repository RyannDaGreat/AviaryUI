/**
 * Touch stand-ins for the keyboard modifiers of the item windows. Shift-click moves a whole stack and shift-craft makes all; a finger has no Shift, so a
 * "Quick move" switch in the window holds it down. `shifted(e)` is true for a real shift-click or while the switch is on.
 */
export const mods = $state({quick: false});

/**
 * Query. Whether a click counts as shift-clicked.
 * @param {{shiftKey?: boolean}} e
 * @example shifted({shiftKey: true}) // true
 * @example shifted({}) // false, unless the Quick move switch is on
 */
export const shifted = e => !!e?.shiftKey || mods.quick;
