/**
 * A guest before the world exists. Opening a link joins the room of the host's world; the host says hi (with `host: 1`), the guest asks
 * `want`, and the host answers `welcome` (invite.js `buildWelcome`): the name, seed, places and mode of the world. Only then can the
 * guest's game start that world. Until then this object takes the place of `Online` as the handler of the room.
 *
 * It keeps every `hi` it hears, so that when the world has started the real `Online` can be told about the players that are already there
 * (`replay`): a player does not say hi twice.
 */
import {PROTOCOL} from "./codec.js";
import {checkWelcome} from "./invite.js";

export class Joiner {
  /**
   * @param {{send: Function, set: Function, appVersion: string}} net
   */
  constructor(net) {
    this.net = net; this.hostId = null; this.hellos = new Map(); this.finished = false;
    this.done = new Promise((resolve, reject) => { this.resolve = resolve; this.reject = reject; });
  }

  /** Command. Someone's connection opened: nothing yet, the host speaks first (its hi says who it is). */
  peerJoin() {}

  /** Command. Someone's connection closed. If it was the host the wait goes on for it to come back. */
  peerLeave(id) {
    this.hellos.delete(id);
    if (id === this.hostId) { this.hostId = null; this.net.set({phase: "joining"}); }
  }

  /** Command. A message while the world is not started: hi (kept), and from the host welcome. Anything else is reported. */
  message(id, type, payload) {
    if (this.finished) return;
    if (type === "hi") {
      this.hellos.set(id, payload);
      if (payload?.host) { this.hostId = id; this.net.send("want", {v: PROTOCOL, version: this.net.appVersion}, id); }
      return;
    }
    if (type === "welcome" && id === this.hostId) {
      try { this.finish({welcome: checkWelcome(payload, this.net.appVersion), hostId: id}); } catch (err) { this.fail(err); }
      return;
    }
    console.warn(`online: "${type}" from ${id} before the world started was ignored`);
  }

  /** Command. The host sent a world that can be joined. */
  finish(result) { this.finished = true; this.resolve(result); }

  /** Command. The world cannot be joined: `done` fails with the reason. */
  fail(err) { this.finished = true; this.reject(err); }

  /** Command. Gives the heard hi messages to the real handler, which now exists: `online.message(id, "hi", payload)` for each. */
  replay(online) { for (const [id, payload] of this.hellos) online.message(id, "hi", payload); }
}
