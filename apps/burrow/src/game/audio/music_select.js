/**
 * Music selection: which track should play for a game state. `pickTrack` is pure (and unit tested with fake states); `readState` reads a Game.
 * Priority: dead (silence, the death sting plays) > boss (its own track, intensity = phase) > world event on the surface > the area under the player.
 * Surface areas have a day and a night track; underground areas have one track named like the biome.
 */
import {biomeAt} from "../world/biomes.js";
import {TILE} from "../consts.js";

const SURFACE_BIOMES = ["meadow", "shore", "dunes", "frost", "bog", "sky"];  // areas that have a day and a night track; world events only change the music here
const MAX_INTENSITY = 3;  // boss tracks have three phases

/**
 * Pure function. Track name of an area.
 * @example areaTrack("meadow", false) // "meadow_day"
 * @example areaTrack("frost", true) // "frost_night"
 * @example areaTrack("cinderdeep", true) // "cinderdeep"
 */
export const areaTrack = (biome, night) => (SURFACE_BIOMES.includes(biome) ? `${biome}_${night ? "night" : "day"}` : biome);

/**
 * Pure function. The track and intensity for a state, or `{track: null}` for silence.
 * @param {{title?: boolean, dead?: boolean, boss?: {music: string, phase: number}|null, event?: string|null, biome?: string, night?: boolean}} state
 * @returns {{track: string|null, intensity: number, urgent: boolean}} `urgent` skips the settle delay (boss start, death)
 * @example pickTrack({biome: "meadow", night: false}) // {track: "meadow_day", intensity: 1, urgent: false}
 * @example pickTrack({biome: "caverns", boss: {music: "boss_vigil", phase: 2}}) // {track: "boss_vigil", intensity: 2, urgent: true}
 * @example pickTrack({biome: "meadow", night: true, event: "gloam_moon"}).track // "event_gloam_moon"
 * @example pickTrack({biome: "caverns", event: "gloam_moon"}).track // "caverns"
 */
export function pickTrack(state) {
  if (state.title) return {track: "title", intensity: 1, urgent: false};
  if (state.dead) return {track: null, intensity: 1, urgent: true};
  if (state.boss) return {track: state.boss.music, intensity: Math.max(1, Math.min(MAX_INTENSITY, state.boss.phase ?? 1)), urgent: true};
  if (state.event && SURFACE_BIOMES.includes(state.biome)) return {track: `event_${state.event}`, intensity: 1, urgent: false};
  return {track: areaTrack(state.biome, state.night), intensity: 1, urgent: false};
}

/**
 * Query. Read the music-relevant state from a running game: the biome under the player, night, the boss bar and the major event.
 * @param {import("../core/game.js").Game} game
 */
export function readState(game) {
  const p = game.player;
  const tx = Math.floor((p.x + p.w / 2) / TILE), ty = Math.floor((p.y + p.h / 2) / TILE);
  const boss = game.bosses.hud();
  return {
    dead: p.dead, biome: biomeAt(game.world, tx, ty), night: game.isNight(),
    boss: boss ? {music: boss.music, phase: boss.phase} : null,
    event: game.events.hud() ? game.events.active.key : null,
  };
}
