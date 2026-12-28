/**
 * The items of the Backrooms guide, registered last in items.js (so no saved item id moves). Item ids are append-only: new ones go at the end of this list.
 */

/**
 * Command. Registers the guide items.
 *
 * @param {Function} item - the registry's `item(key, name, kind, options)`
 */
export function registerGuideItems(item) {
  item("wanderers_notebook", "Wanderer's Notebook", "gadget", {stack: 1, icon: {kind: "wanderers_notebook", c1: "#6a5c3a", c2: "#e2dcc0"},
    desc: "Logs the Backrooms levels you reach and the ways between them. Right click to read it."});
}
