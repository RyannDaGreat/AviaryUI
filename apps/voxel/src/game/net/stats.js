/**
 * Network readout (Settings, "Network stats and ping"): what this player sends and receives, per second and per message type, averaged over the
 * last WINDOW_S seconds. `Net.send` counts what goes out (once per player it goes to), `Online.message` what comes in. Counting is on only while
 * the setting is on, because it measures each message by its JSON length (about what the transport sends).
 */

/** Seconds the rates are averaged over. */
export const WINDOW_S = 5;

/**
 * Pure function. Bytes and messages per second by message type, for the events inside the window ending at `now`.
 *
 * @param {{t: number, dir: string, type: string, bytes: number}[]} events - t in seconds, dir "up" or "down"
 * @param {number} now - seconds
 * @param {string} dir - "up" or "down"
 * @returns {{bytes: number, byType: {type: string, bytes: number, count: number}[]}} per second, the busiest type first
 *
 * @example summarize([{t: 9, dir: "up", type: "sim", bytes: 4000}, {t: 10, dir: "up", type: "pose", bytes: 100}, {t: 10, dir: "down", type: "sim", bytes: 7}], 10, "up")
 * // {bytes: 820, byType: [{type: "sim", bytes: 800, count: 0.2}, {type: "pose", bytes: 20, count: 0.2}]}
 */
export function summarize(events, now, dir) {
  const byType = new Map();
  for (const e of events) {
    if (e.dir !== dir || e.t <= now - WINDOW_S) continue;
    const row = byType.get(e.type) ?? {type: e.type, bytes: 0, count: 0};
    row.bytes += e.bytes / WINDOW_S; row.count += 1 / WINDOW_S;
    byType.set(e.type, row);
  }
  const rows = [...byType.values()].sort((a, b) => b.bytes - a.bytes);
  return {bytes: rows.reduce((sum, r) => sum + r.bytes, 0), byType: rows};
}

/**
 * Pure function. A rate as short text.
 * @param {number} bytes - bytes per second
 * @example formatRate(850) // "850 B/s"
 * @example formatRate(12345) // "12.3 KB/s"
 */
export const formatRate = bytes => bytes < 1000 ? `${Math.round(bytes)} B/s` : `${(bytes / 1000).toFixed(1)} KB/s`;

/** Pure function. The size of a message as the transport sends it: type plus payload as JSON. @example messageBytes("pose", {x: 1}) // 15 */
export const messageBytes = (type, payload) => type.length + JSON.stringify(payload ?? null).length;

export class NetStats {
  constructor() { this.events = []; }

  /** Command. Counts one message (`bytes` already multiplied by the players it went to). */
  add(dir, type, bytes, now) {
    this.events.push({t: now, dir, type, bytes});
    const keep = this.events.findIndex(e => e.t > now - WINDOW_S);
    this.events.splice(0, keep < 0 ? this.events.length : keep);
  }

  /** Query. `{up, down}` as `summarize` gives them. */
  rates(now) { return {up: summarize(this.events, now, "up"), down: summarize(this.events, now, "down")}; }

  /** Command. Forgets everything (the setting went off). */
  clear() { this.events.length = 0; }
}
