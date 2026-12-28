/*
  Table rules as data. A table's `rules` object:
    vars      {name: start value}      per game (score-like counters)
    ballVars  {name: start value}      reset at the start of every ball
    modes     [{id, title, seconds}]   timed (or endless, seconds 0) phases such as missions
    rules     [{on, mode?, if?, do: ["verb arg, arg", ...]}]

  A rule fires when its event matches `on` (glob: `bumper:*`), its mode (if given) is running and its `if` expression is true.
  Then each action runs, in order. This file holds the verbs, the text form (for the text editor), and the checks.

  Text form (one rule per block, actions indented):
      on bumper:* in fever if bumps >= 10
        score 500
        add bumps, 1
*/
import {compileExprCached, ExprError} from "./expr.js";

/**
 * Argument kinds. `expr` is an expression (names are variables); every other kind is a plain word taken as written.
 * The editor uses the kind to offer the right picker.
 */
export const VERBS = {
  score: {label: "Score points", args: [{name: "points", kind: "expr"}], help: "Adds points times the playfield multiplier"},
  bonus: {label: "Add to end-of-ball bonus", args: [{name: "points", kind: "expr"}]},
  set: {label: "Set variable", args: [{name: "variable", kind: "var"}, {name: "value", kind: "expr"}]},
  add: {label: "Add to variable", args: [{name: "variable", kind: "var"}, {name: "amount", kind: "expr"}]},
  light: {label: "Light", args: [{name: "light", kind: "light"}, {name: "state", kind: "state"}], help: "Light ids may end in * to match many"},
  mode: {label: "Start mode", args: [{name: "mode", kind: "mode"}]},
  endMode: {label: "End mode", args: [{name: "mode", kind: "mode"}]},
  message: {label: "Show message", args: [{name: "text", kind: "expr"}, {name: "second line", kind: "expr", optional: true}]},
  sound: {label: "Play sound", args: [{name: "sound", kind: "sound"}]},
  mood: {label: "Music mood", args: [{name: "mood", kind: "mood"}]},
  stinger: {label: "Play jingle", args: [{name: "jingle", kind: "stinger"}]},
  resetDrops: {label: "Reset drop targets", args: [{name: "group", kind: "group"}]},
  kick: {label: "Eject saucer", args: [{name: "saucer", kind: "saucer"}]},
  hold: {label: "Hold saucer", args: [{name: "saucer", kind: "saucer"}, {name: "seconds", kind: "expr"}]},
  lock: {label: "Lock ball in saucer", args: [{name: "saucer", kind: "saucer"}], help: "Keeps the ball and serves a new one"},
  releaseLocks: {label: "Release locked balls", args: []},
  magnet: {label: "Magnet", args: [{name: "magnet", kind: "magnet"}, {name: "state", kind: "onoff"}]},
  timer: {label: "Start timer", args: [{name: "timer", kind: "timer"}, {name: "seconds", kind: "expr"}], help: "Fires the event timer:NAME when it ends"},
  cancel: {label: "Cancel timer", args: [{name: "timer", kind: "timer"}]},
  extraBall: {label: "Award extra ball", args: []},
  ballSave: {label: "Ball save", args: [{name: "seconds", kind: "expr"}]},
  multiball: {label: "Start multiball", args: [{name: "balls", kind: "expr"}]},
  jackpot: {label: "Award jackpot", args: [{name: "points", kind: "expr"}]},
  combo: {label: "Count a combo", args: []},
  mult: {label: "Set multiplier", args: [{name: "value", kind: "expr"}]},
};

export const LIGHT_STATES = ["on", "off", "blink", "fast", "pulse"];
export const MOODS = ["normal", "mode", "multiball", "danger"];
export const STINGERS = ["modeStart", "modeWin", "jackpot", "extraBall", "gameOver", "highScore", "multiball"];
/** Names an expression may use without declaring them. */
export const BUILTIN_NAMES = ["score", "ball", "balls", "inplay", "mult", "combo", "bonus", "multiball", "locked", "extra", "saved", "time", "mode", "skill"];
export const BUILTIN_FUNCTIONS = {lit: 1, active: 1, drops: 1, rand: 1, min: 2, max: 2, floor: 1, abs: 1, ceil: 1};
/** Events that need no part. */
export const META_EVENTS = ["game:start", "game:over", "ball:start", "ball:launch", "ball:drain", "ball:end", "ball:saved", "multiball:start", "multiball:end", "tick"];

/**
 * Pure function. Splits an action's arguments on top-level commas (commas inside quotes or brackets stay).
 * @param {string} text
 * @returns {string[]}
 * @example splitArgs('"HELLO, WORLD", score + 1') // ['"HELLO, WORLD"', "score + 1"]
 * @example splitArgs("") // []
 */
export function splitArgs(text) {
  const out = [];
  let depth = 0, quote = null, start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) { if (c === "\\") i++; else if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'") quote = c;
    else if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === "," && depth === 0) { out.push(text.slice(start, i).trim()); start = i + 1; }
  }
  const last = text.slice(start).trim();
  if (last || out.length) out.push(last);
  return out;
}

/**
 * Pure function. Splits one action line into its verb and argument strings.
 * @example parseAction("add bumps, 1") // {verb: "add", args: ["bumps", "1"]}
 * @example parseAction("releaseLocks") // {verb: "releaseLocks", args: []}
 */
export function parseAction(line) {
  const match = /^\s*([A-Za-z]+)\s*(.*)$/.exec(line);
  if (!match) throw new Error(`Cannot read the action "${line}"`);
  return {verb: match[1], args: splitArgs(match[2])};
}

/**
 * Pure function. Whether an event name matches a rule's pattern (`*` matches any run of characters).
 * @example matchesEvent("bumper:*", "bumper:b1") // true
 * @example matchesEvent("ball:drain", "ball:start") // false
 */
export function matchesEvent(pattern, event) {
  if (!pattern.includes("*")) return pattern === event;
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp(`^${escaped}$`).test(event);
}

/**
 * Pure function. Rules as text for the text editor.
 * @example rulesToText([{on: "bumper:*", do: ["score 100"]}]) // "on bumper:*\n  score 100\n"
 */
export function rulesToText(rules) {
  return rules.map(rule => `on ${rule.on}${rule.mode ? ` in ${rule.mode}` : ""}${rule.if ? ` if ${rule.if}` : ""}\n${rule.do.map(action => `  ${action}`).join("\n")}\n`).join("\n");
}

/**
 * Pure function. Text back to rules. Blank lines and lines starting with # are skipped. Errors name their line.
 * @param {string} text
 * @returns {{rules: object[], errors: {line: number, message: string}[]}}
 * @example parseRulesText("on bumper:*\n  score 100").rules // [{on: "bumper:*", do: ["score 100"]}]
 * @example parseRulesText("score 100").errors[0].line // 1
 */
export function parseRulesText(text) {
  const rules = [], errors = [];
  let current = null;
  text.split("\n").forEach((raw, index) => {
    const line = raw.trim(), number = index + 1;
    if (!line || line.startsWith("#")) return;
    if (/^\S/.test(raw)) {
      const head = /^on\s+(\S+)(?:\s+in\s+([A-Za-z_]\w*))?(?:\s+if\s+(.+))?$/.exec(line);
      if (!head) { errors.push({line: number, message: `A rule starts with: on EVENT [in MODE] [if CONDITION]  (got "${line}")`}); current = null; return; }
      current = {on: head[1], ...(head[2] ? {mode: head[2]} : {}), ...(head[3] ? {if: head[3]} : {}), do: []};
      rules.push(current);
    } else if (current) current.do.push(line);
    else errors.push({line: number, message: "An action needs a rule above it (a line starting with: on)"});
  });
  return {rules, errors};
}

/**
 * Pure function. Every event name a table can produce, for the editor's event picker.
 * @param {object} table  normalised table
 * @returns {string[]}
 * @example allEvents({parts: [{type: "bumper", id: "b1"}], rules: {modes: []}}).includes("bumper:b1") // true
 */
export function allEvents(table) {
  const perType = {bumper: ["bumper"], sling: ["sling"], target: ["target"], drop: ["drop"], spinner: ["spinner"], rollover: ["rollover"], saucer: ["saucer"], ramp: ["ramp", "rampEnter"], gate: [], magnet: []};
  const events = [...META_EVENTS];
  for (const part of table.parts) for (const kind of perType[part.type] ?? []) events.push(`${kind}:${part.id}`);
  for (const group of new Set(table.parts.filter(p => p.type === "drop").map(p => p.group))) events.push(`dropbank:${group}`);
  for (const mode of table.rules.modes ?? []) events.push(`mode:${mode.id}:start`, `mode:${mode.id}:end`);
  return events;
}

/**
 * Pure function. Checks a table's rules and returns readable problems (empty list: all fine). Never throws.
 * @param {object} table  normalised table
 * @returns {{where: string, message: string, level: "error"|"warning"}[]}
 * @example checkRules({parts: [], rules: {vars: {}, ballVars: {}, modes: [], rules: [{on: "bumper:x", do: ["score 1"]}]}})[0].level // "warning"
 */
export function checkRules(table) {
  const problems = [];
  const rules = table.rules;
  const known = new Set([...BUILTIN_NAMES, ...Object.keys(rules.vars ?? {}), ...Object.keys(rules.ballVars ?? {})]);
  const events = allEvents(table);
  const timers = new Set();
  const note = (where, message, level = "error") => problems.push({where, message, level});
  const checkExpr = (where, text) => {
    try {
      const compiled = compileExprCached(text);
      for (const name of compiled.names) if (!known.has(name)) note(where, `"${name}" is not a variable (declare it in Variables)`);
      for (const fn of compiled.calls) if (!(fn in BUILTIN_FUNCTIONS)) note(where, `"${fn}" is not a function`);
    } catch (error) {
      if (!(error instanceof ExprError)) throw error;
      note(where, error.message);
    }
  };
  rules.rules.forEach((rule, index) => {
    const where = `Rule ${index + 1} (on ${rule.on})`;
    if (!events.some(event => matchesEvent(rule.on, event)) && !/^timer:/.test(rule.on)) note(where, `No part or event matches "${rule.on}"`, "warning");
    if (rule.mode && !(rules.modes ?? []).some(mode => mode.id === rule.mode)) note(where, `Mode "${rule.mode}" does not exist`);
    if (rule.if) checkExpr(where, rule.if);
    for (const line of rule.do) {
      let action;
      try { action = parseAction(line); } catch (error) { note(where, error.message); continue; }
      const spec = VERBS[action.verb];
      if (!spec) { note(where, `Unknown action "${action.verb}"`); continue; }
      const required = spec.args.filter(arg => !arg.optional).length;
      if (action.args.length < required || action.args.length > spec.args.length) note(where, `"${action.verb}" takes ${required === spec.args.length ? required : `${required} to ${spec.args.length}`} value(s), not ${action.args.length}`);
      spec.args.forEach((arg, i) => {
        const text = action.args[i];
        if (text === undefined) return;
        if (arg.kind === "expr") checkExpr(where, text);
        else if (arg.kind === "var" && !known.has(text)) note(where, `"${text}" is not a variable`);
        else if (arg.kind === "mode" && !(rules.modes ?? []).some(mode => mode.id === text)) note(where, `Mode "${text}" does not exist`);
        else if (arg.kind === "timer" && action.verb === "timer") timers.add(text);
        else if (arg.kind === "saucer" && !table.parts.some(p => p.type === "saucer" && p.id === text)) note(where, `No saucer "${text}"`);
        else if (arg.kind === "magnet" && !table.parts.some(p => p.type === "magnet" && p.id === text)) note(where, `No magnet "${text}"`);
        else if (arg.kind === "light" && !table.parts.some(p => p.type === "light" && matchesEvent(text, p.id))) note(where, `No light "${text}"`, "warning");
        else if (arg.kind === "state" && !LIGHT_STATES.includes(text)) note(where, `Light state must be one of ${LIGHT_STATES.join(", ")}`);
        else if (arg.kind === "onoff" && !["on", "off"].includes(text)) note(where, "Magnet state must be on or off");
        else if (arg.kind === "mood" && !MOODS.includes(text)) note(where, `Mood must be one of ${MOODS.join(", ")}`);
        else if (arg.kind === "stinger" && !STINGERS.includes(text)) note(where, `Jingle must be one of ${STINGERS.join(", ")}`);
      });
    }
  });
  for (const rule of rules.rules) if (/^timer:(\w+)$/.test(rule.on) && !timers.has(rule.on.slice(6))) note(`Rule (on ${rule.on})`, `No action starts the timer "${rule.on.slice(6)}"`, "warning");
  return problems;
}
