/*
  The starting point of a new table in the editor: the frame, the plunger, two flippers with slingshots and guides, and
  nothing else, so a new table already plays.
*/
import {frame, bottom} from "./common.js";
import {TABLE_FORMAT} from "../table.js";

const ID_RADIX = 36;  // ids use letters and digits so they stay short

/**
 * Query. A fresh empty table with a new id (the id keys its high scores, so every new table gets its own).
 * @returns {object}
 * @example newTable().parts.some(p => p.type === "plunger") // true
 */
export function newTable() {
  return {
    format: TABLE_FORMAT,
    id: `custom-${Date.now().toString(ID_RADIX)}`,
    name: "New table",
    tagline: "My own table",
    author: "",
    theme: {pattern: "plain", bg: ["#22304f", "#0c1228"], accent: "#7aa2f7", accent2: "#ef476f", wall: "#d5dcec", dmd: "#ffb000"},
    music: {preset: "beginner"},
    parts: [...frame(), ...bottom()],
    rules: {vars: {}, ballVars: {}, modes: [], rules: []},
  };
}
