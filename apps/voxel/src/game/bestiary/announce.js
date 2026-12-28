/**
 * When the zone card (a small top-left toast, ui/ZoneBanner.svelte) and its bells fire (owner msgs 246 and 251: the banner and the two bells rang every few seconds, even inside the tiny
 * Buddy arena; research in agents/reports/biome-scale-research.md section 5.2). The rule is one pure function, `announceStep`, so the walk
 * test (tests/announce.mjs) can drive it with scripted paths. The runtime (runtime.js `watchZone`) only feeds it the zone under the player.
 *
 * Only a zone that is a province may announce: a mega or large region, a site (camp, cove, crag), a place (gym, arena, demo area), or a settlement
 * (village, hamlet, town, city; settlements.js).
 * Medium, small and micro regions change the palette and the creatures but stay silent. An announcement needs the player to have stood in
 * the zone for DWELL seconds, the zone not to have been announced within REPEAT_HOLD seconds, and COOLDOWN seconds since the last one.
 * Inside a settlement, and for SETTLEMENT_GRACE seconds after leaving it, no region announces (owner msg 274: a village that lies over several
 * regions rang for each): the settlement announces its own name once and the regions under it stay silent. A settlement's name is held and
 * dwell-checked like any other zone's.
 * Terrain and region sizes are not touched: this is the banner rule only.
 */

/** Seconds the player must stay inside a zone before it is announced: a dithered border or a hole in the land is crossed in less (kills flicker). */
export const DWELL = 6;
/** Seconds a zone that was announced stays quiet, so coming back out of a small blob, or turning back, does not announce the big region again. */
export const REPEAT_HOLD = 600;
/** Seconds between two announcements (one that falls inside it is dropped, not queued). */
export const COOLDOWN = 90;
/** Seconds after the player was last inside a settlement during which no region (or the home ground) announces, so the walk out of the gate stays quiet. */
export const SETTLEMENT_GRACE = 20;
/** The smallest region tier (regions.js: 0 mega, 1 large, 2 medium, 3 small, 4 micro) that may announce. */
export const LAST_ANNOUNCED_TIER = 1;
/** The mega tier number: a new mega region always rings two bells. */
const MEGA_TIER = 0;
/** Bells in the chime: one for an ordinary announcement, two for a mega region or a changed rating (owner msg 270: softer, not a fanfare every time). */
export const ONE_BELL = 1, TWO_BELLS = 2;

/**
 * Pure function. The name a zone is held and counted under: all the ground near the spawn is one zone, "home" (it is split into many regions).
 *
 * @param {{key: string, kind: string}} zone - see zones.js zoneAt
 * @returns {string}
 * @example holdKey({key: "home:81234", kind: "home"}) // "home"
 * @example holdKey({key: "region:555", kind: "region"}) // "region:555"
 */
export const holdKey = zone => zone.kind === "home" ? "home" : zone.key;

/**
 * Pure function. Whether a zone is big enough to announce: a site, a place, a settlement, or a region of the mega or large tier.
 *
 * @param {{kind: string, tier: number|null}} zone
 * @returns {boolean}
 * @example canAnnounce({kind: "region", tier: 0}) // true
 * @example canAnnounce({kind: "region", tier: 1}) // true
 * @example canAnnounce({kind: "region", tier: 3}) // false
 * @example canAnnounce({kind: "site", tier: null}) // true
 * @example canAnnounce({kind: "settlement", tier: null}) // true
 */
export const canAnnounce = zone => zone.kind === "site" || zone.kind === "place" || zone.kind === "settlement" || zone.tier <= LAST_ANNOUNCED_TIER;

/**
 * Pure function. Whether a zone is land (a region or the home ground), the kind a settlement silences.
 *
 * @param {{kind: string}} zone
 * @returns {boolean}
 * @example isLand({kind: "region"}) // true
 * @example isLand({kind: "settlement"}) // false
 */
const isLand = zone => zone.kind === "region" || zone.kind === "home";

/**
 * Pure function. A fresh announcer: nobody has been announced yet.
 *
 * @returns {{cand: string|null, since: number, settled: boolean, last: number, lastDanger: number|null, held: Object<string, number>, quietUntil: number}}
 * cand = the zone being waited on, since = when the player entered it, settled = its dwell has already been judged,
 * last = time of the last announcement, lastDanger = its rating, held = zone name -> time its hold ends, quietUntil = the end of the settlement grace.
 * @example startAnnouncer().last // -Infinity
 */
export const startAnnouncer = () => ({cand: null, since: 0, settled: false, last: -Infinity, lastDanger: null, held: {}, quietUntil: -Infinity});

/**
 * Pure function. One look at the zone under the player. Returns the next state and, when the zone is announced now, what to show.
 *
 * @param {object} state - from `startAnnouncer` or a previous step (not changed)
 * @param {{key: string, kind: string, tier: number|null, danger: number}|null} zone - the zone under the player (null: nothing rated, or underground)
 * @param {number} now - seconds of game time, rising
 * @returns {{state: object, announce: null|{zone: object, bells: number, down: boolean}}}
 * bells = how many bells ring: TWO_BELLS for a mega region or a rating that changed, ONE_BELL for every other announcement (a large region, a site, a place).
 * down = the rating fell, so the bells fall.
 *
 * @example // standing in a large region: nothing for 6 s, then one banner with one bell
 * const L = {key: "region:1", kind: "region", tier: 1, danger: 2};
 * let s = startAnnouncer(), r;
 * for (let t = 0; t <= 6; t++) { r = announceStep(s, L, t); s = r.state; }
 * r.announce.bells // 1
 * @example // a small blob is never announced
 * announceStep(startAnnouncer(), {key: "region:2", kind: "region", tier: 3, danger: 1}, 100).announce // null
 */
export function announceStep(state, zone, now) {
  const key = zone && canAnnounce(zone) ? holdKey(zone) : null;
  let s = key === state.cand ? state : {...state, cand: key, since: now, settled: false};
  if (zone?.kind === "settlement") s = {...s, quietUntil: now + SETTLEMENT_GRACE};
  const quiet = zone && isLand(zone) && now < s.quietUntil; // not judged yet: the dwell is over when the grace ends, so it may still announce then
  if (key === null || s.settled || quiet || now - s.since < DWELL) return {state: s, announce: null};
  s = {...s, settled: true};
  if ((s.held[key] ?? -Infinity) > now || now - s.last < COOLDOWN) return {state: s, announce: null};
  const live = Object.fromEntries(Object.entries(s.held).filter(([, until]) => until > now));
  const bells = zone.tier === MEGA_TIER || (s.lastDanger !== null && zone.danger !== s.lastDanger) ? TWO_BELLS : ONE_BELL;
  const down = s.lastDanger !== null && zone.danger < s.lastDanger;
  return {state: {...s, last: now, lastDanger: zone.danger, held: {...live, [key]: now + REPEAT_HOLD}}, announce: {zone, bells, down}};
}
