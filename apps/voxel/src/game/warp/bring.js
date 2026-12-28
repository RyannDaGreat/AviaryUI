/**
 * Bring: one player pulls another to where they stand (`/bring <player>`, the Bring button of the Warp dialog). There is no server, so the request goes
 * to the other player's game as a "bring" message and that game decides by its own rule. The rule (a player's own setting, kept in this browser):
 *
 *   auto (default)  the player is moved after COUNTDOWN_S seconds, with a line in the chat; /stay cancels. Friends can pull each other without anyone clicking.
 *   ask             the player sees the request and answers with /accept or /stay; it runs out after ASK_S seconds.
 *   off             every request is declined.
 *
 * A request never needs anyone's permission to be SENT, and the default never blocks the sender; the receiver can always say stay.
 */
import {CommandError} from "../commands.js";

/** What a player can set: who may bring them. */
export const BRING_POLICIES = ["auto", "ask", "off"];
/** Seconds between a request and the move under the "auto" rule (time to type /stay). */
export const COUNTDOWN_S = 3;
/** Seconds a request waits for an answer under the "ask" rule. */
export const ASK_S = 30;
/** Blocks beside the sender where the brought player lands. */
const BESIDE = 1.5;
const STORAGE_KEY = "penguin-voxel.bring";

/**
 * Pure function. A policy name from saved or typed text.
 *
 * @param {string} text
 * @returns {"auto"|"ask"|"off"}
 * @throws {CommandError} for any other word
 *
 * @example parsePolicy("Ask") // "ask"
 * @example parsePolicy("auto") // "auto"
 */
export function parsePolicy(text) {
  const policy = text.toLowerCase();
  if (!BRING_POLICIES.includes(policy)) throw new CommandError(`"${text}" is not a setting. Use ${BRING_POLICIES.join(", ")}.`);
  return policy;
}

/**
 * Pure function. What happens to a request under a policy.
 *
 * @param {"auto"|"ask"|"off"} policy
 * @returns {{action: "wait"|"ask"|"decline", seconds: number}} wait: move after `seconds`; ask: wait for an answer up to `seconds`; decline: say no now
 *
 * @example decide("auto") // {action: "wait", seconds: 3}
 * @example decide("ask") // {action: "ask", seconds: 30}
 * @example decide("off") // {action: "decline", seconds: 0}
 */
export function decide(policy) {
  if (policy === "auto") return {action: "wait", seconds: COUNTDOWN_S};
  if (policy === "ask") return {action: "ask", seconds: ASK_S};
  return {action: "decline", seconds: 0};
}

/**
 * Pure function. Whether a request payload is one this game can act on: a finite position.
 *
 * @example validPosition({x: 10, y: 60.5, z: -3}) // true
 * @example validPosition({x: 10, y: "up", z: -3}) // false
 */
export const validPosition = p => !!p && [p.x, p.y, p.z].every(Number.isFinite);

export class Bring {
  /** @param {import("../net/net.js").Net} net */
  constructor(net) {
    this.net = net;
    this.pending = null; // {from: peer, x, y, z, left, asking}
    this.policy = this.load();
  }

  /** Query. The saved policy ("auto" when none is saved). Reports a storage failure on the console. */
  load() {
    try { return parsePolicy(localStorage.getItem(STORAGE_KEY) ?? "auto"); }
    catch (err) { console.error("Penguin Voxel: could not read the bring setting:", err); return "auto"; }
  }

  /** Command. Sets and saves who may bring this player. Returns what to tell the player. */
  setPolicy(text) {
    this.policy = parsePolicy(text);
    try { localStorage.setItem(STORAGE_KEY, this.policy); } catch (err) { console.error("Penguin Voxel: could not save the bring setting:", err); }
    return {auto: "Friends can bring you: you move 3 seconds after they ask (/stay cancels).", ask: "Friends must ask: you answer /accept or /stay.", off: "Nobody can bring you."}[this.policy];
  }

  /**
   * Command. Asks another player to come to where this player stands. Sends one message.
   *
   * @param {{id: string, name: string}} player - from `net.players()`
   * @returns {string} what to tell this player
   * @throws {CommandError} when not online
   */
  request(player) {
    const net = this.net, b = net.g.player.body;
    if (!net.active) throw new CommandError("You are not online. Choose Play online on the title screen.");
    net.send("bring", {x: b.x, y: b.y, z: b.z}, player.id);
    return `Asked ${player.name} to come to you. ${player.name} can say stay.`;
  }

  /** Command. A request arrived from a peer. Applies this player's rule. */
  onRequest(peer, payload) {
    if (!validPosition(payload)) throw new Error(`a bring request from ${peer.display} had no position`);
    const rule = decide(this.policy);
    if (rule.action === "decline") { this.reply(peer, false, `${this.net.me.display} does not allow being brought.`); return; }
    this.pending = {from: peer, x: payload.x, y: payload.y, z: payload.z, left: rule.seconds, asking: rule.action === "ask"};
    const text = rule.action === "ask" ? `${peer.display} wants to bring you to them. Type /accept to go or /stay to stay.` : `${peer.display} is bringing you to them in ${rule.seconds} seconds. Type /stay to stay here.`;
    this.net.say(text); this.net.g.say(text);
  }

  /** Command. A peer answered a request this player sent. */
  onReply(peer, {ok, why}) { this.net.say(ok ? `${peer.display} is on the way.` : `${peer.display}: ${why || "stays where they are."}`); }

  /** Command. Tells a peer how their request went. */
  reply(peer, ok, why) { this.net.send("bring_reply", {ok, why}, peer.id); }

  /** Command. /accept: go now. Throws when nothing is waiting. */
  accept() {
    const p = this.pending;
    if (!p) throw new CommandError("Nobody is bringing you.");
    this.finish(true);
    return `Going to ${p.from.display}.`;
  }

  /** Command. /stay: cancel the request. Throws when nothing is waiting. */
  stay() {
    const p = this.pending;
    if (!p) throw new CommandError("Nobody is bringing you.");
    this.finish(false, "stays where they are.");
    return `Staying here. ${p.from.display} was told.`;
  }

  /** Command. Ends the pending request: moves the player to the sender (at the sender's newest position) when `go`, and tells the sender. */
  finish(go, why) {
    const p = this.pending;
    this.pending = null;
    if (go) {
      const at = p.from.pose ?? p; // the sender may have walked on since asking
      this.net.moveTo(at.x + BESIDE, at.y, at.z);
    }
    this.reply(p.from, go, why);
  }

  /** Command. One frame: counts the request down; the "auto" rule moves the player at zero, the "ask" rule lets the request lapse. */
  update(dt) {
    const p = this.pending;
    if (!p) return;
    if (!this.net.online?.peers.has(p.from.id)) { this.pending = null; return; } // the sender left
    p.left -= dt;
    if (p.left > 0) return;
    if (p.asking) { this.finish(false, "did not answer."); this.net.say("The request to bring you ran out."); } else this.finish(true);
  }
}
