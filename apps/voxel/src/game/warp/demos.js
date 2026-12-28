/**
 * Demos in the Warp search: a demo is a target too, so typing what a demo is about finds it even when it has no Places row (the owner went through the Demos menu to find things, and a
 * feature that is only in the Demos menu or only in Places was lost to a search of the other: msgs 298, 299).
 */
import {normalize} from "./text.js";

/** The group a demo's row is listed under in the Warp dialog. */
export const DEMO_GROUP = "Demos";

/**
 * Pure function. The Warp targets of the demos: `{id: "demo:<id>", label: <name>, group: "Demos", section, blurb, demo}`, except a demo that a Places row already bears the name of
 * (the row does the same visit). `section` is the Demos menu section (demos.js DEMO_GROUPS), which tags.js reads.
 *
 * @param {[string, {id: string, name: string, blurb?: string}[]][]} groups - demos.js DEMO_GROUPS
 * @param {{label: string}[]} rows - the Places rows listed in this world
 * @returns {{id: string, label: string, group: string, section: string, blurb: string, demo: object}[]}
 *
 * @example demoTargets([["Space", [{id: "moon", name: "The Moon"}, {id: "launch", name: "Spaceship Launch", blurb: "A launch."}]]], [{label: "the moon"}]).map(t => t.id) // ["demo:launch"]
 * @example demoTargets([["Space", [{id: "launch", name: "Spaceship Launch", blurb: "A launch."}]]], [])[0].section // "Space"
 */
export function demoTargets(groups, rows) {
  const named = new Set(rows.map(r => normalize(r.label)));
  return groups.flatMap(([section, demos]) => demos.filter(d => !named.has(normalize(d.name))).map(demo => ({id: `demo:${demo.id}`, label: demo.name, group: DEMO_GROUP, section, blurb: demo.blurb ?? "", demo})));
}
