/*
  Actions of a rule, as the visual editor reads and writes them. An action is one string, `verb arg1, arg2`, the format
  parseAction reads. Every function here is pure; the editor components only call them and pass the result on.
*/
import {VERBS, LIGHT_STATES, MOODS, STINGERS, parseAction} from "../../game/rules.js";
import {SOUND_NAMES} from "../../game/sounds.js";

/** Argument kinds that are free text (every other kind is chosen from a list). */
export const FIELD_KINDS = ["expr", "timer"];

const DEFAULT_EXPR = "1";
const DEFAULT_TEXT = '"TEXT"';
const DEFAULT_TIMER = "timer1";

/**
 * Pure function. Reads an action string into its verb, its spec and its arguments.
 * Returns null when the line cannot be read at all (it then stays a plain text line in the editor; checkRules reports it).
 * `structured` is true when the verb is known and no argument is extra, so each argument has its own editor.
 * @param {string} line
 * @returns {{verb: string, args: string[], spec: object|undefined, structured: boolean}|null}
 * @example readAction("add bumps, 1") // {verb: "add", args: ["bumps", "1"], spec: {...}, structured: true}
 * @example readAction("score 1, 2").structured // false (score takes one value)
 * @example readAction("???") // null
 */
export function readAction(line) {
  let parsed;
  try { parsed = parseAction(line); } catch (error) { return null; }  // expected: a hand-typed line may not be an action; the editor shows it as text
  const spec = VERBS[parsed.verb];
  return {...parsed, spec, structured: Boolean(spec) && parsed.args.length <= spec.args.length};
}

/**
 * Pure function. Writes an action string. Trailing empty arguments are left out; an empty one in the middle stays empty.
 * @param {string} verb
 * @param {string[]} args
 * @returns {string}
 * @example serializeAction("add", ["bumps", "1"]) // "add bumps, 1"
 * @example serializeAction("message", ['"HI"', ""]) // 'message "HI"'
 * @example serializeAction("releaseLocks", []) // "releaseLocks"
 * @example serializeAction("set", ["", "5"]) // "set , 5"
 */
export function serializeAction(verb, args) {
  const kept = [...args];
  while (kept.length && kept.at(-1).trim() === "") kept.pop();
  return kept.length ? `${verb} ${kept.map(arg => arg.trim()).join(", ")}` : verb;
}

/**
 * Pure function. The action with one argument replaced.
 * @param {string} line
 * @param {number} index  argument position
 * @param {string} text
 * @returns {string}
 * @example withArg("add bumps, 1", 1, "5") // "add bumps, 5"
 * @example withArg("light a1", 1, "blink") // "light a1, blink"
 */
export function withArg(line, index, text) {
  const action = readAction(line);
  if (!action) throw new Error(`Cannot change an argument of the unreadable action "${line}"`);
  const args = Array.from({length: Math.max(index + 1, action.args.length)}, (_, i) => action.args[i] ?? "");
  args[index] = text;
  return serializeAction(action.verb, args);
}

/**
 * Pure function. A starting value for an argument, chosen from what the table has.
 * @param {{name: string, kind: string, optional?: boolean}} arg
 * @param {object} options  buildOptions(table)
 * @returns {string}
 * @example defaultArg({name: "state", kind: "state"}, {}) // "on"
 * @example defaultArg({name: "mode", kind: "mode"}, {modes: [{value: "frenzy"}]}) // "frenzy"
 * @example defaultArg({name: "second line", kind: "expr", optional: true}, {}) // ""
 */
export function defaultArg(arg, options) {
  if (arg.optional) return "";
  const first = list => list?.[0]?.value ?? "";
  switch (arg.kind) {
    case "expr": return arg.name === "text" ? DEFAULT_TEXT : DEFAULT_EXPR;
    case "var": return first(options.vars);
    case "light": return first(options.lights?.filter(item => !item.value.endsWith("*")));
    case "state": return LIGHT_STATES[0];
    case "onoff": return "on";
    case "mood": return MOODS[0];
    case "stinger": return STINGERS[0];
    case "mode": return first(options.modes);
    case "saucer": return first(options.saucers);
    case "magnet": return first(options.magnets);
    case "group": return first(options.groups);
    case "timer": return DEFAULT_TIMER;
    case "sound": return SOUND_NAMES[0];
    default: throw new Error(`Unknown argument kind "${arg.kind}"`);
  }
}

/**
 * Pure function. A new action line for a verb, with a starting value for every required argument.
 * @param {string} verb
 * @param {object} options  buildOptions(table)
 * @returns {string}
 * @example newAction("extraBall", {}) // "extraBall"
 * @example newAction("score", {}) // "score 1"
 * @example newAction("light", {lights: [{value: "lamp1"}]}) // "light lamp1, on"
 */
export function newAction(verb, options) {
  const spec = VERBS[verb];
  if (!spec) throw new Error(`Unknown verb "${verb}"`);
  return serializeAction(verb, spec.args.map(arg => defaultArg(arg, options)));
}

/**
 * Pure function. Changes an action's verb. An argument stays when the new verb has the same kind of argument in the same
 * place (set -> add keeps the variable and the number); the others get fresh starting values.
 * @param {string} line
 * @param {string} verb
 * @param {object} options  buildOptions(table)
 * @returns {string}
 * @example withVerb("set bumps, 5", "add", {}) // "add bumps, 5"
 * @example withVerb("score 100", "extraBall", {}) // "extraBall"
 * @example withVerb("score 100", "set", {vars: [{value: "n"}]}) // "set n, 1"
 */
export function withVerb(line, verb, options) {
  const spec = VERBS[verb];
  if (!spec) throw new Error(`Unknown verb "${verb}"`);
  const old = readAction(line);
  const args = spec.args.map((arg, i) => {
    const same = old?.spec?.args[i]?.kind === arg.kind && old.args[i] !== undefined;
    return same ? old.args[i] : defaultArg(arg, options);
  });
  return serializeAction(verb, args);
}

/**
 * Pure function. Argument texts for an action's editors: one per argument of its verb, empty where the line has none.
 * @param {{args: string[], spec: object}} action  readAction(...) of a structured action
 * @returns {string[]}
 * @example editorArgs(readAction("message \"HI\"")) // ['"HI"', ""]
 */
export function editorArgs(action) {
  return action.spec.args.map((_, i) => action.args[i] ?? "");
}

/**
 * Pure function. A verb's help text when it is short enough for a tooltip, else undefined.
 * @param {string|undefined} help
 * @param {number} maxWords
 * @returns {string|undefined}
 * @example shortHelp("Keeps the ball and serves a new one", 8) // "Keeps the ball and serves a new one"
 * @example shortHelp("One two three four five six seven eight nine", 8) // undefined
 * @example shortHelp(undefined, 8) // undefined
 */
export function shortHelp(help, maxWords) {
  return help && help.split(/\s+/).length <= maxWords ? help : undefined;
}
