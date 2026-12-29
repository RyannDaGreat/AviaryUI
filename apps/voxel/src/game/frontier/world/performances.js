/**
 * The evening shows of the Frontier's performers: a performer the sim has (a resident in `town.performers`, flagged `performer` in the people records) stands at the venue in the evening,
 * and plays a song of the performers' repertoire (performers/repertoire.js) that comes from the performer's spot, loud close by and quieter with distance (performers/audio.js, mix.js).
 * The performer holds and plays the instrument of the song (sing, lute or accordion) only while that song is playing: no song, no playing. Nothing else in this world plays or dances.
 * The songs are the game's own files (music/songs_registry.js); the composition files and the song picker are not touched.
 *
 * Glossary: show = one song of one performer (song row, its sidecar, where it is heard from, its audio); started = the song is playing (its file is loaded and was started), until then the
 * performer stands without playing; silent show = the player has the music off or the audio has not started: the performer still plays for the length of the song, nothing is heard.
 */
import {FILE_SONGS} from "../../music/songs_registry.js";
import {songFor} from "../../performers/repertoire.js";
import {PerformanceAudio} from "../../performers/audio.js";
import {duckLevel, gainAt} from "../../performers/mix.js";

/** The performers' site kind the venue is (performers/repertoire.js SITE_KINDS): a hall or tavern, where songs for the evening suit. */
const VENUE_SITE = "tavern";
/** The doing (schedule.js whereIn) of a performer at the venue. */
export const PLAYS_DOING = "plays at the hall";
/** Blocks above the performer's feet the song is heard from (about the instrument). */
const MOUTH_HEIGHT = 1;
/** The quietest song gain (mix.js gainAt, 1 = beside the performer) at which a listener dances: about 9 blocks from the performer (invented, not approved by owner). */
export const DANCE_MIN_GAIN = 0.1;

/**
 * Pure function. The act (activities.js CYCLE key) a performer shows now: the instrument of the song while it plays, none before or after.
 *
 * @param {{song: {act: string}, started: boolean}|null} show
 * @returns {string|null}
 * @example showActOf({song: {act: "play_lute"}, started: true}) // "play_lute"
 * @example showActOf({song: {act: "sing"}, started: false}) // null (the song has not begun)
 * @example showActOf(null) // null
 */
export const showActOf = show => (show?.started ? show.song.act : null);

export class Performances {
  /**
   * @param {object} rt - the FrontierRuntime (g = the game: audio, settings, music)
   * @param {{songs?: object[], openFile?: Function}} [options] - for tests: the parsed sidecars, and how a song file is opened
   */
  constructor(rt, {songs = FILE_SONGS, openFile} = {}) { this.g = rt.g; this.songs = songs; this.openFile = openFile; this.history = new Map(); this.stages = []; }

  /** Query. Whether the player has the music on (master and music volume over 0). */
  musicOn() { const s = this.g.settings; return s.master > 0 && s.music > 0; }

  /**
   * Command. One frame: starts the show of every performer who stands at the venue, follows the listener with each song, ends songs that played out, stops the shows of performers who left,
   * and ducks the ambient music by the loudest song heard. Sets `entry.show`.
   *
   * @param {object[]} entries - Avatars entries ({person, mob, show}) @param {number} tod - time of day 0..1 @param {number} dt - game seconds
   */
  update(entries, tod, dt) {
    const playingNow = entries.flatMap(e => (e.show ? [e.show.song.id] : []));
    const gains = [];
    this.stages = [];
    for (const e of entries) {
      const at = !!e.person.performer && !!e.mob && e.mob.doing === PLAYS_DOING;
      if (!at) { this.stop(e); continue; }
      if (!e.show) { this.begin(e, tod, playingNow); if (e.show) playingNow.push(e.show.song.id); } // the next performer is given another song when the repertoire has one
      if (e.show) this.advance(e, dt);
      if (e.show?.audio) gains.push(e.show.audio.heard);
      if (e.show?.audio && e.show.started) this.stages.push(e.show.stage); // a song that is playing now
    }
    this.g.music?.engine.setPerformerDuck(duckLevel(gains));
  }

  /**
   * Query. Whether a song that is playing now is loud enough to dance to at a spot: a started show with audio (never a silent show: nothing is heard), within earshot of its stage.
   *
   * @param {number} x @param {number} y @param {number} z - the listener's spot @returns {boolean}
   */
  heardAt(x, y, z) { return this.stages.some(s => gainAt(Math.hypot(x - s.x, y - s.y, z - s.z)) >= DANCE_MIN_GAIN); }

  /** Command. Picks the song of a performer for this hour (never the one just sung, not one another performer plays when the repertoire has another) and opens it. Sets `e.show` (null when no song suits the hour). */
  begin(e, tod, playingNow) {
    const id = e.person.id, song = songFor(id, VENUE_SITE, tod, this.history.get(id) ?? [], playingNow);
    if (!song) return;
    const sidecar = this.songs.find(s => s.key === song.id);
    if (!sidecar) throw new Error(`frontier performances: the song "${song.id}" has no sidecar (music/songs/${song.id}.json)`);
    const b = e.mob.body, stage = {x: b.x, y: b.y + MOUTH_HEIGHT, z: b.z}, silent = !this.musicOn() || !this.g.audio.internals;
    e.show = {song, sidecar, stage, silent, audio: silent ? null : new PerformanceAudio(this.g.audio, sidecar, stage, this.openFile), started: silent, left: silent ? song.seconds : 0};
  }

  /** Command. One frame of a show: starts the song once its file is ready, follows the listener, and ends it when it played out. */
  advance(e, dt) {
    const show = e.show, audio = show.audio;
    if (audio) {
      if (audio.error) { this.stop(e); throw audio.error; }
      if (!show.started && audio.ready()) { audio.start(); show.started = true; }
      audio.follow();
      if (show.started && audio.finished()) this.end(e);
    } else if ((show.left -= dt) <= 0) this.end(e);
  }

  /** Command. A song played out: it is remembered (the performer sings another next) and its audio freed. */
  end(e) {
    this.history.set(e.person.id, [...(this.history.get(e.person.id) ?? []), e.show.song.id]);
    this.stop(e);
  }

  /** Command. Stops a performer's show now (a performer who left, was dropped, or whose song ended): frees the audio. Nothing to do without a show. */
  stop(e) {
    if (!e.show) return;
    e.show.audio?.dispose();
    e.show = null;
  }
}
