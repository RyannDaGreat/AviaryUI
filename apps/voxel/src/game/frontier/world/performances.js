/**
 * The shows of the Frontier's performers: a performer the sim has (a resident in `town.performers`, flagged `performer` in the people records) plays a song of the performers' repertoire
 * (performers/repertoire.js) that comes from the performer's spot, loud close by and quieter with distance (performers/audio.js, mix.js). The performer holds and plays the instrument of the song
 * (sing, lute or accordion) only while that song is playing: no song, no playing. Nothing else in this world plays. The songs are the game's own files (music/songs_registry.js).
 *
 * Two kinds of show. A PROGRAMMED show is one of an occasion's evening (gathering.js): the program says when the song starts and how far into it the clock is (`place.song`, life.js inOccasion);
 * the song file is started at that offset when it is ready, runs at the clock's speed (a record played faster or slower) and stops when the program leaves the song. An ORDINARY show is the
 * performer's evening at the venue on a day with no occasion: they play whatever suits the hour, one song after another.
 *
 * Glossary: show = one song of one performer (song row, its sidecar, where it is heard from, its audio); started = the song is playing (its file is loaded and was started), until then the
 * performer stands without playing; silent show = the player has the music off or the audio has not started: the performer still plays for the length of the song, nothing is heard.
 */
import {FILE_SONGS} from "../../music/songs_registry.js";
import {songFor} from "../../performers/repertoire.js";
import {PerformanceAudio} from "../../performers/audio.js";
import {duckLevel} from "../../performers/mix.js";

/** The performers' site kind the venue is (performers/repertoire.js SITE_KINDS): a hall or tavern, where songs for the evening suit. */
const VENUE_SITE = "tavern";
/** The doing (schedule.js whereIn) of a performer at the venue. */
export const PLAYS_DOING = "plays at the hall";
/** Blocks above the performer's feet the song is heard from (about the instrument). */
const MOUTH_HEIGHT = 1;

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
   * @param {object} rt - the FrontierRuntime (g = the game: audio, settings, music; speed = the clock's speed)
   * @param {{songs?: object[], openFile?: Function}} [options] - for tests: the parsed sidecars, and how a song file is opened
   */
  constructor(rt, {songs = FILE_SONGS, openFile} = {}) { this.rt = rt; this.g = rt.g; this.songs = songs; this.openFile = openFile; this.history = new Map(); }

  /** Query. Whether the player has the music on (master and music volume over 0). */
  musicOn() { const s = this.g.settings; return s.master > 0 && s.music > 0; }

  /**
   * Command. One frame: starts the show of every performer who plays now, follows the listener with each song, ends or stops songs, and ducks the ambient music by the loudest song heard.
   * A performer whose place carries `song` ({row, seconds}) plays that song of their occasion's program; one whose doing is PLAYS_DOING without it plays an ordinary evening show. Sets `entry.show`.
   *
   * @param {Array<{e: object, w: object}>} shown - Avatars entries ({person, mob, show}) with the place each has this frame @param {number} tod - time of day 0..1 @param {number} dt - game seconds
   */
  update(shown, tod, dt) {
    const playingNow = shown.flatMap(({e}) => (e.show ? [e.show.song.id] : []));
    const gains = [];
    for (const {e, w} of shown) {
      const program = w.song, ordinary = !program && !!e.person.performer && !!e.mob && w.doing === PLAYS_DOING;
      if (!program && !ordinary) { this.stop(e); continue; }
      if (program && e.show && e.show.song.id !== program.row.id) this.stop(e); // another song: the program moved on
      if (!e.show) { this.begin(e, tod, playingNow, program); if (e.show) playingNow.push(e.show.song.id); } // the next performer is given another song when the repertoire has one
      if (e.show) this.advance(e, dt, program);
      if (e.show?.audio) gains.push(e.show.audio.heard);
    }
    this.g.music?.engine.setPerformerDuck(duckLevel(gains));
  }

  /**
   * Command. Opens the song of a performer: the program's song (its row) or, for an ordinary show, one for this hour (never the one just sung, not one another performer plays when the repertoire has
   * another). Sets `e.show` (null when no song suits the hour).
   */
  begin(e, tod, playingNow, program) {
    const id = e.person.id, song = program?.row ?? songFor(id, VENUE_SITE, tod, this.history.get(id) ?? [], playingNow);
    if (!song) return;
    const sidecar = this.songs.find(s => s.key === song.id);
    if (!sidecar) throw new Error(`frontier performances: the song "${song.id}" has no sidecar (music/songs/${song.id}.json)`);
    const b = e.mob.body, stage = {x: b.x, y: b.y + MOUTH_HEIGHT, z: b.z}, silent = !this.musicOn() || !this.g.audio.internals;
    e.show = {song, sidecar, stage, silent, programmed: !!program, audio: silent ? null : new PerformanceAudio(this.g.audio, sidecar, stage, this.openFile), started: silent, left: silent ? song.seconds - (program?.seconds ?? 0) : 0};
  }

  /**
   * Command. One frame of a show: starts the song once its file is ready (a programmed one at the offset the program is at now), follows the listener and the clock's speed, and ends an ordinary one
   * when it played out (a programmed one ends when the program leaves the song).
   */
  advance(e, dt, program) {
    const show = e.show, audio = show.audio;
    if (audio) {
      if (audio.error) { this.stop(e); throw audio.error; }
      audio.setPace(this.rt.speed);
      if (!show.started && audio.ready()) { audio.start(program?.seconds ?? 0); show.started = true; }
      audio.follow();
      if (show.started && audio.finished() && !show.programmed) this.end(e);
    } else if (!show.programmed && (show.left -= dt) <= 0) this.end(e);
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
