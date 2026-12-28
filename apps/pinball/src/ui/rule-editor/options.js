/*
  What the rule editor's pickers offer, built from a table: events, variables, lights, modes, saucers, magnets, drop groups.
  Items are {value, label} (the shape the kit's dropdowns take). Every function here is pure.
*/
import {allEvents, BUILTIN_NAMES, VERBS} from "../../game/rules.js";
import {readAction} from "./actions.js";

/**
 * Pure function. The part of an event name before its first colon ("" for an event without one).
 * @example eventKind("bumper:b1") // "bumper"
 * @example eventKind("tick") // ""
 */
export function eventKind(event) {
  const colon = event.indexOf(":");
  return colon < 0 ? "" : event.slice(0, colon);
}

/**
 * Pure function. Names of timers that rules start (the `timer NAME, seconds` action); each fires the event timer:NAME.
 * @example startedTimers({rules: [{on: "x", do: ["timer lane, 5", "score 1"]}]}) // ["lane"]
 */
export function startedTimers(rules) {
  const names = rules.rules.flatMap(rule => rule.do.map(readAction).filter(action => action?.verb === "timer" && action.args[0]).map(action => action.args[0]));
  return [...new Set(names)];
}

/**
 * Pure function. Event choices: every event the table can produce, each kind followed by its wildcard first (bumper:* before bumper:b1).
 * @param {object} table  normalised table
 * @returns {{value: string, label: string}[]}
 * @example eventItems({parts: [{type: "bumper", id: "b1"}], rules: {modes: [], rules: []}}).map(i => i.value).includes("bumper:*") // true
 * @example eventItems({parts: [], rules: {modes: [], rules: []}})[0].value // "game:*"
 */
export function eventItems(table) {
  const events = [...allEvents(table), ...startedTimers(table.rules).map(name => `timer:${name}`)];
  const kinds = new Map();
  for (const event of events) {
    const kind = eventKind(event) || event;
    kinds.set(kind, [...(kinds.get(kind) ?? []), event]);
  }
  const values = [...kinds].flatMap(([kind, list]) => (kind === list[0] ? list : [`${kind}:*`, ...list]));
  return values.map(value => ({value, label: value}));
}

/**
 * Pure function. Light choices: each id, with a `prefix*` pattern ahead of ids that share a prefix before their trailing digits.
 * @example lightItems([{id: "lamp1"}, {id: "lamp2"}, {id: "star"}]).map(i => i.value) // ["lamp*", "lamp1", "lamp2", "star"]
 */
export function lightItems(lights) {
  const prefixOf = id => id.replace(/\d+$/, "");
  const groups = new Map();
  for (const {id} of lights) groups.set(prefixOf(id) || id, [...(groups.get(prefixOf(id) || id) ?? []), id]);
  const values = [...groups].flatMap(([prefix, ids]) => (ids.length > 1 ? [`${prefix}*`, ...ids] : ids));
  return values.map(value => ({value, label: value}));
}

/**
 * Pure function. Everything the pickers need from a table.
 * @param {object} table  normalised table
 * @returns {{events: object[], vars: object[], lights: object[], modes: object[], saucers: object[], magnets: object[], groups: object[]}}
 * @example buildOptions({parts: [{type: "saucer", id: "s1"}], rules: {vars: {a: 1}, ballVars: {b: 2}, modes: [{id: "m"}], rules: []}}).vars.map(i => i.value) // ["a", "b"]
 */
export function buildOptions(table) {
  const ids = type => table.parts.filter(part => part.type === type).map(part => ({value: part.id, label: part.id}));
  const item = value => ({value, label: value});
  const rules = table.rules;
  return {
    events: eventItems(table),
    vars: [...Object.keys(rules.vars ?? {}), ...Object.keys(rules.ballVars ?? {})].map(item),
    lights: lightItems(table.parts.filter(part => part.type === "light")),
    modes: (rules.modes ?? []).map(mode => item(mode.id)),
    saucers: ids("saucer"),
    magnets: ids("magnet"),
    groups: [...new Set(table.parts.filter(part => part.type === "drop").map(part => part.group))].map(item),
  };
}

/**
 * Pure function. Adds a "use what I typed" row to a search result, so any pattern can be typed.
 * A typed pattern with * goes first (the user means it); other text goes last, so Enter still picks the best match.
 * Nothing is added for empty text or text that is already a row.
 * @param {string} query
 * @param {{value: string, label: string}[]} found  rows the search found
 * @returns {{value: string, label: string}[]}
 * @example withTypedPattern("bumper:b*", [{value: "bumper:b1", label: "bumper:b1"}])[0].value // "bumper:b*"
 * @example withTypedPattern("zzz", []).map(i => i.label) // ['Use "zzz"']
 * @example withTypedPattern("bumper:b1", [{value: "bumper:b1", label: "bumper:b1"}]).length // 1
 */
export function withTypedPattern(query, found) {
  const typed = query.trim();
  if (!typed || found.some(row => row.value === typed)) return found;
  const row = {value: typed, label: `Use "${typed}"`};
  return typed.includes("*") ? [row, ...found] : [...found, row];
}

/** Names an expression already knows (score, ball, true...): the Setup tab refuses them as new variable names. */
export const RESERVED_NAMES = [...BUILTIN_NAMES, "true", "false"];

/** The action verbs as dropdown rows, in the order of VERBS. */
export const VERB_ITEMS = Object.entries(VERBS).map(([value, spec]) => ({value, label: spec.label}));
