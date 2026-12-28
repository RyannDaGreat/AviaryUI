/**
 * The shared sky of a hosted world: every guest sees the same time of day, the same day count and the same weather as the host.
 *
 * The host sends one small message, `env` {tod, days, w, at} (invite.js `buildEnv`): to a guest as soon as they have said hi, then every
 * ENV_PERIOD_S seconds, and at once when the time jumps (the host slept, `/time`) or the weather is forced or a front is added.
 * `w` is what the weather module reports (`Weather.netState`: its clock `t`, the forced kind, the fronts, the calm, and whether it runs).
 * A guest keeps running its own clocks between messages; each message pulls them back (small differences ease, large ones jump).
 *
 * The weather map is a pure function of the world seed, the place and the weather clock (weather/model.js), so one number, the clock, is all
 * a guest needs to see the same sky: no weather per place is sent.
 */
import {buildEnv, checkEnv, followDay, dayJumped} from "./invite.js";

/** Seconds between two `env` messages when nothing changed: the clocks of host and guest run at the same speed, so this only has to catch slow drift. */
const ENV_PERIOD_S = 2;
/** Seconds of day time by which the guest's clock may differ before it jumps instead of easing (a smaller difference is not visible, a jump of a second is). */
const SNAP_S = 1;
/** Share of a small time difference closed by each message. */
const EASE = 0.5;
/** Seconds of day time beyond the time that really passed that count as a jump of the host's clock (frames are not exact). */
const JUMP_SLACK_S = 2;

export class SharedSky {
  /** @param {import("./online.js").Online} online */
  constructor(online) {
    this.online = online; this.g = online.g; this.net = online.net;
    this.acc = 0; this.lastTod = this.g.timeOfDay; this.lastKey = this.weatherKey();
  }

  /** Query. The weather state that is sent (null when the game has no weather module). */
  weatherState() { return this.g.weather?.netState() ?? null; }

  /** Query. A text that changes when the weather is forced, a front is added, or the weather starts or stops running: the changes that must reach the guests at once (the clock `t` is not in it). */
  weatherKey() { const w = this.weatherState(); return w ? JSON.stringify([w.forced, w.calm, w.fronts, w.storms, w.run]) : ""; }

  /** Query. The message the host sends now. */
  env() { const g = this.g; return buildEnv({tod: g.timeOfDay, days: g.sundries?.days ?? 0, weather: this.weatherState(), at: Date.now()}); }

  /** Command. A player said hi: a guest gets the sky at once. */
  peerReady(p) { if (this.net.hosting) this.net.send("env", this.env(), p.id); }

  /** Command. One frame. The host sends the sky now and then, and at once when it changed; a guest has nothing to do here (messages set its sky). */
  update(dt) {
    if (!this.net.hosting) return;
    this.acc += dt;
    const g = this.g, jumped = dayJumped(this.lastTod, g.timeOfDay, dt, this.net.dayLength, JUMP_SLACK_S), key = this.weatherKey();
    this.lastTod = g.timeOfDay;
    if (!jumped && key === this.lastKey && this.acc < ENV_PERIOD_S) return;
    this.acc = 0; this.lastKey = key;
    this.online.broadcast("env", this.env());
  }

  /**
   * Command. An `env` message arrived. Only the host may send one; a guest sets its clocks from it. Throws for a message that is damaged or comes from
   * someone who is not the host.
   *
   * @param {{host?: boolean}} p - the sender
   * @param {object} env
   */
  receive(p, env) {
    if (!this.net.guest) return; // the host's own sky is the truth
    if (!p.host) throw new Error(`"env" came from ${p.display}, who is not the host`);
    checkEnv(env);
    const g = this.g;
    g.timeOfDay = followDay(g.timeOfDay, env.tod, this.net.dayLength, SNAP_S, EASE);
    if (g.sundries) { g.sundries.days = env.days; g.sundries.lastTod = g.timeOfDay; } // the day count is the host's; a wrapped clock must not count a day again
    if (env.w) g.weather.applyNet(env.w);
  }
}
