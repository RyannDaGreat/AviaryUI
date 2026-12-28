/**
 * Border commands as pure computations: which border each cell of a range gets for "bottom", "outer", "all"... .
 */

/** Border presets of the Borders menu: id -> label and icon. */
export const BORDER_KINDS = [
  {value: "bottom", label: "Bottom", icon: "mdi:border-bottom"},
  {value: "top", label: "Top", icon: "mdi:border-top"},
  {value: "left", label: "Left", icon: "mdi:border-left"},
  {value: "right", label: "Right", icon: "mdi:border-right"},
  {value: "outer", label: "Outside", icon: "mdi:border-outside"},
  {value: "all", label: "All", icon: "mdi:border-all"},
  {value: "inner", label: "Inside", icon: "mdi:border-inside"},
  {value: "thick-outer", label: "Thick outside", icon: "mdi:border-outside"},
  {value: "double-bottom", label: "Double bottom", icon: "mdi:border-bottom-variant"},
  {value: "none", label: "None", icon: "mdi:border-none"},
];

const SIDES = ["Top", "Right", "Bottom", "Left"];

/**
 * Pure function. The border sides a cell of range g gets for a preset, as an object like {borderTop: true}.
 *
 * @param {string} kind - a BORDER_KINDS value
 * @param {{r1: number, c1: number, r2: number, c2: number}} g
 * @param {number} r
 * @param {number} c
 * @returns {Object<string, boolean>}
 *
 * @example sidesFor("outer", {r1: 0, c1: 0, r2: 1, c2: 1}, 0, 0) // {borderTop: true, borderLeft: true}
 * @example sidesFor("all", {r1: 0, c1: 0, r2: 0, c2: 0}, 0, 0) // all four sides
 */
export function sidesFor(kind, g, r, c) {
  const top = r === g.r1, bottom = r === g.r2, left = c === g.c1, right = c === g.c2;
  const out = {};
  const outer = () => { if (top) out.borderTop = true; if (right) out.borderRight = true; if (bottom) out.borderBottom = true; if (left) out.borderLeft = true; };
  switch (kind) {
    case "bottom": case "double-bottom": if (bottom) out.borderBottom = true; break;
    case "top": if (top) out.borderTop = true; break;
    case "left": if (left) out.borderLeft = true; break;
    case "right": if (right) out.borderRight = true; break;
    case "outer": case "thick-outer": outer(); break;
    case "all": Object.assign(out, {borderTop: true, borderRight: true, borderBottom: true, borderLeft: true}); break;
    case "inner":
      if (!top) out.borderTop = true; if (!bottom) out.borderBottom = true; if (!left) out.borderLeft = true; if (!right) out.borderRight = true;
      break;
    default: throw new Error(`Unknown border preset "${kind}"`);
  }
  return out;
}

/**
 * Pure function. The style patch for one cell of a range for a border preset: the chosen sides get `border`, "none"
 * clears every side. A cell's neighbour on the shared line is patched too by the caller (see neighbourPatches).
 *
 * @param {string} kind
 * @param {{r1, c1, r2, c2}} g
 * @param {number} r
 * @param {number} c
 * @param {{style: string, color?: string}} border - used for every preset except thick-outer (thick) and double-bottom (double)
 * @returns {Object}
 *
 * @example borderPatch("bottom", {r1: 0, c1: 0, r2: 0, c2: 2}, 0, 1, {style: "thin"}) // {borderBottom: {style: "thin"}}
 * @example borderPatch("none", {r1: 0, c1: 0, r2: 0, c2: 0}, 0, 0, {style: "thin"}) // {borderTop: null, borderRight: null, borderBottom: null, borderLeft: null}
 */
export function borderPatch(kind, g, r, c, border) {
  if (kind === "none") return Object.fromEntries(SIDES.map(side => ["border" + side, null]));
  const use = kind === "thick-outer" ? {...border, style: "thick"} : kind === "double-bottom" ? {...border, style: "double"} : border;
  return Object.fromEntries(Object.keys(sidesFor(kind, g, r, c)).map(key => [key, use]));
}

/**
 * Pure function. Patches for the cells just outside a range that share a line with it, so clearing or drawing an edge
 * is the same line on both cells (the cell above's bottom is the cell below's top). Only sides the preset draws or clears.
 *
 * @param {string} kind
 * @param {{r1, c1, r2, c2}} g
 * @param {object} border
 * @returns {Array<{r: number, c: number, patch: Object}>}
 *
 * @example neighbourPatches("bottom", {r1: 0, c1: 0, r2: 0, c2: 1}, {style: "thin"}) // [{r: 1, c: 0, patch: {borderTop: {style: "thin"}}}, {r: 1, c: 1, patch: {...}}]
 */
export function neighbourPatches(kind, g, border) {
  const out = [];
  const sides = {top: [], right: [], bottom: [], left: []};
  for (let c = g.c1; c <= g.c2; c++) { sides.top.push([g.r1, c]); sides.bottom.push([g.r2, c]); }
  for (let r = g.r1; r <= g.r2; r++) { sides.left.push([r, g.c1]); sides.right.push([r, g.c2]); }
  const outside = {top: [-1, 0, "borderBottom"], bottom: [1, 0, "borderTop"], left: [0, -1, "borderRight"], right: [0, 1, "borderLeft"]};
  const own = {top: "borderTop", bottom: "borderBottom", left: "borderLeft", right: "borderRight"};
  for (const [side, cells] of Object.entries(sides)) {
    const [dr, dc, facing] = outside[side];
    for (const [r, c] of cells) {
      const patch = borderPatch(kind, g, r, c, border);
      if (own[side] in patch) {
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nc >= 0) out.push({r: nr, c: nc, patch: {[facing]: patch[own[side]]}});
      }
    }
  }
  return out;
}
