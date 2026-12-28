/**
 * A small general command registry for chat lines such as `/give stone 5`. Nothing here knows about the game: a feature registers
 * commands with `registry.register({...})`, and the chat (or anything else) calls `registry.run(line, context)`. The context is
 * whatever the caller passes (the game, for the built-in commands).
 *
 * A command: {name, aliases?, usage?, help, run(context, args) -> string | string[] | void, complete?(context, argIndex, prefix, args) -> string[]}.
 * `run` reports a problem by throwing a CommandError; its message is shown to the player as it is.
 */

/** An error whose message is meant for the player (a wrong argument, a missing item). Other errors are bugs and are not hidden. */
export class CommandError extends Error {}

/**
 * Pure function. Splits a chat line into a command name and arguments. Words are split on spaces; double quotes keep spaces together.
 * Returns null when the line is not a command (it does not start with a slash).
 *
 * @param {string} line
 * @returns {{name: string, args: string[], trailingSpace: boolean} | null} name is lower case without the slash
 *
 * @example parseLine("/give stone 5") // {name: "give", args: ["stone", "5"], trailingSpace: false}
 * @example parseLine('/say "hello there" you') // {name: "say", args: ["hello there", "you"], trailingSpace: false}
 * @example parseLine("/time ") // {name: "time", args: [], trailingSpace: true}
 * @example parseLine("hello") // null
 */
export function parseLine(line) {
  if (!line.startsWith("/")) return null;
  const words = [...line.slice(1).matchAll(/"([^"]*)"|(\S+)/g)].map(m => m[1] ?? m[2]);
  if (!words.length) return {name: "", args: [], trailingSpace: /\s$/.test(line) && line.length > 1};
  return {name: words[0].toLowerCase(), args: words.slice(1), trailingSpace: /\s$/.test(line)};
}

/**
 * Pure function. The longest text every word starts with (case-insensitive, the first word's spelling is kept).
 *
 * @param {string[]} words
 * @returns {string}
 *
 * @example commonPrefix(["creative", "crash", "creeper"]) // "cr"
 * @example commonPrefix(["time"]) // "time"
 * @example commonPrefix([]) // ""
 */
export function commonPrefix(words) {
  if (!words.length) return "";
  let prefix = words[0];
  for (const w of words) while (!w.toLowerCase().startsWith(prefix.toLowerCase())) prefix = prefix.slice(0, -1);
  return prefix;
}

/**
 * Pure function. The words that start with a prefix, ignoring case, in their given order.
 *
 * @param {string[]} words
 * @param {string} prefix
 * @returns {string[]}
 *
 * @example startingWith(["creative", "survival", "crash"], "cr") // ["creative", "crash"]
 */
export const startingWith = (words, prefix) => words.filter(w => w.toLowerCase().startsWith(prefix.toLowerCase()));

export class CommandRegistry {
  constructor() {
    /** @type {Map<string, object>} every name and alias to its command */
    this.byName = new Map();
    /** @type {object[]} commands in registration order */
    this.list = [];
  }

  /**
   * Command. Adds a command (and its aliases).
   * @param {{name: string, aliases?: string[], usage?: string, help: string, run: Function, complete?: Function}} command
   * @throws {Error} when the name or an alias is taken
   */
  register(command) {
    const names = [command.name, ...(command.aliases ?? [])];
    for (const n of names) if (this.byName.has(n)) throw new Error(`command /${n} is already registered`);
    for (const n of names) this.byName.set(n, command);
    this.list.push(command);
  }

  /** Query. The command for a name or alias, or undefined. */
  get(name) { return this.byName.get(name); }

  /** Query. Primary command names, sorted. */
  names() { return this.list.map(c => c.name).sort(); }

  /**
   * Command (runs the command, which may change the game). Runs one chat line that starts with a slash.
   *
   * @param {string} line - for example "/give stone 5"
   * @param {*} context - passed to the command
   * @returns {string[]} lines the command printed
   * @throws {CommandError} for an unknown command or a command that rejects its arguments
   */
  run(line, context) {
    const parsed = parseLine(line);
    if (!parsed) throw new Error(`not a command: ${line}`);
    if (!parsed.name) throw new CommandError("Type a command after the slash. /help lists them.");
    const command = this.get(parsed.name);
    if (!command) {
      const close = startingWith(this.names(), parsed.name[0]);
      throw new CommandError(`Unknown command /${parsed.name}.${close.length ? ` Did you mean ${close.slice(0, 4).map(n => `/${n}`).join(", ")}?` : ""} /help lists the commands.`);
    }
    const out = command.run(context, parsed.args);
    return out === undefined ? [] : Array.isArray(out) ? out : [out];
  }

  /**
   * Query. What Tab completes at the end of a chat line.
   *
   * @param {string} line - the text typed so far
   * @param {*} context - passed to a command's `complete`
   * @returns {{start: number, options: string[]}} `options` replace the text from index `start` to the end of the line; empty when nothing matches
   *
   * @example // registry with /give and /gamemode
   * // complete("/g") // {start: 1, options: ["gamemode", "give"]}
   * // complete("/give st") // {start: 6, options: ["stone", "stick", ...]}
   */
  complete(line, context) {
    const parsed = parseLine(line);
    if (!parsed) return {start: 0, options: []};
    if (!parsed.name || (parsed.args.length === 0 && !parsed.trailingSpace)) {
      const names = [...this.byName.keys()].sort();
      return {start: 1, options: startingWith(names, parsed.name)};
    }
    const command = this.get(parsed.name);
    if (!command?.complete) return {start: line.length, options: []};
    const index = parsed.trailingSpace ? parsed.args.length : parsed.args.length - 1;
    const prefix = parsed.trailingSpace ? "" : parsed.args[parsed.args.length - 1];
    return {start: line.length - prefix.length, options: startingWith(command.complete(context, index, prefix, parsed.args), prefix)};
  }
}
