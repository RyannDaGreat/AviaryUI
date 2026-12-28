/**
 * The chat: a log of messages, the history of what the player typed, and the command registry (see commands.js).
 * A line that starts with a slash is a command; anything else is a player message.
 *
 * For other systems (multiplayer, later features):
 *  - `chat.commands.register({...})` adds a command.
 *  - `chat.receive({from, text})` shows a message from another player.
 *  - `chat.onSend = ({from, text}) => ...` is called for every message the local player types (not for commands), so a network layer can send it.
 *  - `chat.post(text, {kind})` writes a system line ("info", "error", "echo").
 */
import {CommandRegistry, CommandError} from "./commands.js";

/**
 * @typedef {object} ChatLine
 * @property {number} id - increases by one for every line
 * @property {"info"|"error"|"echo"|"player"} kind - info: command output, error: a problem, echo: the command the player typed, player: a message from a player
 * @property {string} [from] - the player's name for kind "player"
 * @property {string} text
 * @property {number} at - `now()` when the line was added
 */

export class Chat {
  /**
   * @param {() => number} [now] - clock in milliseconds (the panel fades lines by their age)
   */
  constructor(now = () => performance.now()) {
    this.now = now;
    this.commands = new CommandRegistry();
    /** @type {ChatLine[]} */
    this.lines = [];
    /** @type {string[]} lines the player entered, oldest first */
    this.history = [];
    this.playerName = "You";
    /** @type {((message: {from: string, text: string}) => void) | null} */
    this.onSend = null;
    this.listeners = new Set();
    this.nextId = 1;
  }

  /** Command. Calls fn(lines) whenever a line is added. Returns the function that stops listening. */
  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  /** Command. Adds a line to the log. The log has no limit (a line costs about 150 bytes: a million lines is about 150 MB); the panel draws only what it must (Chat.svelte). */
  post(text, {kind = "info", from} = {}) {
    this.lines.push({id: this.nextId++, kind, from, text, at: this.now()});
    for (const fn of this.listeners) fn(this.lines);
  }

  /** Command. Shows a message from another player. */
  receive({from, text}) { this.post(text, {kind: "player", from}); }

  /**
   * Command. Handles one line the player entered: a command runs, anything else is said to the other players.
   * A rejected command is written to the log as an error; any other error is written too and then thrown again, since it is a bug.
   *
   * @param {string} line
   * @param {*} context - passed to commands (the game)
   * @returns {boolean} whether the line worked (false after an error)
   */
  submit(line, context) {
    const text = line.trim();
    if (!text) return true;
    if (this.history[this.history.length - 1] !== text) this.history.push(text);
    if (!text.startsWith("/")) {
      this.post(text, {kind: "player", from: this.playerName});
      this.onSend?.({from: this.playerName, text});
      return true;
    }
    this.post(text, {kind: "echo"});
    try {
      for (const out of this.commands.run(text, context)) this.post(out);
      return true;
    } catch (err) {
      this.post(err.message, {kind: "error"});
      if (!(err instanceof CommandError)) throw err;
      return false;
    }
  }
}
