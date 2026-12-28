/**
 * Layout of a spec list for the inspector: spec groups become sections, and runs of cell-sized parameters (numbers,
 * integers, enums, switches: a knob, a menu or a toggle in one grid cell) form grids, with the long-valued kinds
 * (sample, track) as full-width rows in between. Pure; the components only draw what this returns.
 */

/**
 * Pure function. Whether a spec fits a grid cell: a numeric range (knob), an enum (menu) or a bool (toggle).
 *
 * Examples:
 *     >>> isCell({kind: "number"})  // true
 *     >>> isCell({kind: "enum"})    // true
 *     >>> isCell({kind: "sample"})  // false
 */
export const isCell = spec => ["number", "int", "enum", "bool"].includes(spec.kind);

/**
 * Pure function. Whether a spec is turned by a knob (a numeric range).
 *
 * Examples:
 *     >>> isKnob({kind: "int"})   // true
 *     >>> isKnob({kind: "enum"})  // false
 */
export const isKnob = spec => spec.kind === "number" || spec.kind === "int";

/**
 * Pure function. Group specs into sections in order of first appearance, and each section into chunks: consecutive
 * cell-sized specs form one `{kind: "cells", specs}` chunk, every other spec is a `{kind: "row", spec}` chunk.
 *
 * Args:
 *     specs (object[]): specs as in specs.js
 *
 * Returns:
 *     [{group: string, chunks: ({kind: "cells", specs: object[]} | {kind: "row", spec: object})[]}]
 *
 * Examples:
 *     >>> sections([{key: "s", group: "G", kind: "sample"}, {key: "a", group: "G", kind: "number"}, {key: "b", group: "G", kind: "bool"}, {key: "d", group: "H", kind: "int"}])
 *     >>> // [{group: "G", chunks: [{kind: "row", spec: s}, {kind: "cells", specs: [a, b]}]}, {group: "H", chunks: [{kind: "cells", specs: [d]}]}]
 */
export function sections(specs) {
  const result = [];
  for (const spec of specs) {
    let section = result.find(each => each.group === spec.group);
    if (!section) { section = {group: spec.group, chunks: []}; result.push(section); }
    const last = section.chunks.at(-1);
    if (!isCell(spec)) section.chunks.push({kind: "row", spec});
    else if (last?.kind === "cells") last.specs.push(spec);
    else section.chunks.push({kind: "cells", specs: [spec]});
  }
  return result;
}
