/**
 * Gnome performers at run time (owner R247): a gnome walks to a stage, a crowd gathers, the gnome sings or plays a song file that is positioned at the stage, finishes it, bows and leaves.
 *
 * What is where (pure parts first; this file is the only one that touches the game):
 *   repertoire.js  the songs and which one a performer sings     state.js   the life of one performance (the state machine)
 *   sites.js       where and when (the schedule, from the seed)  mix.js     gain, pan and the ambient duck
 *   crowd.js       the audience rings                            audio.js   the song, positioned at the stage
 *   occupations/poses.js, gear.js   the sing / play / bow poses and the instruments
 *
 * A performer is an ordinary gnome of the world, LENT to this system for the length of a performance: it gets a job record `{performer: "singer", prior, perf, ...}` in place of its own
 * (the creature manager asks `Jobs.step`, which hands the gnome to `stepMob` here, exactly as hall staff are handed to leisure/staff.js), and gets its own job back when it is released. Gnomes
 * that stand about within CROWD_RADIUS are lent the same way as "listener" and walk to a spot of the ring. When no gnome is about, one is spawned (a "guest") and removed again once nobody can see it.
 * Nothing here is saved: the schedule is derived from the seed, the day and the clock (sites.js), so saves are unaffected.
 */
import {ensureGear} from "../occupations/gear.js";
import {tagOf} from "../occupations/table.js";
import {freeCells} from "../alive/lifefind.js";
import {gnomeName} from "../alive/villages.js";
import {FILE_SONGS} from "../music/songs_registry.js";
import {reportLoadFailure} from "../health.js";
import {SONGS, songById, songFor} from "./repertoire.js";
import {PHASE, newState, step, walkSeconds, PACE, BOW_SECONDS, LEAVE_DISTANCE} from "./state.js";
import {findSites, slotsOf, dueSlot, PICK_RADIUS} from "./sites.js";
import {AUDIBLE_RADIUS, duckLevel} from "./mix.js";
import {CROWD_RADIUS, ringSpot} from "./crowd.js";
import {PerformanceAudio} from "./audio.js";

/** Seconds between two looks at the schedules, the crowd and the sites (a performance itself is advanced every frame; the schedule moves in slots of minutes). */
const TICK_PERIOD = 0.5;
/** Seconds between two lists of the sites (reading the points of interest, halls and fires; they change when the player finds a place or a gnome lights a fire). */
const SITES_PERIOD = 5;
/** A performer has reached the stage this close (blocks): a little more than the Rec Hall staff's arrival (0.4) because the stage cell is walked to in a straight line. */
const AT_STAGE = 0.8;
/** The stage cell is looked for this far (blocks) from the site's spot; a guest is spawned between SPAWN_MIN and SPAWN_REACH blocks from the stage (far enough to be seen arriving). */
const STAGE_REACH = 4, SPAWN_MIN = 6, SPAWN_REACH = 12;
/** A listener has reached its spot this close (blocks). */
const AT_SPOT = 0.5;
/** A guest that has sung and left is removed when the player is farther than this (blocks): the same range at which gnomes are no longer posed (occupations/runtime.js ANIM_RANGE). */
const UNSEEN_RANGE = 40;
/** A leaving performer walks to this far (blocks) behind the stage, past LEAVE_DISTANCE so it is counted as away on the way. */
const LEAVE_TARGET = LEAVE_DISTANCE + 4;
/** What a performer says when talked to (read in turn). */
const LINES = ["Shh. This is the good part.", "I only know the one verse. I sing it twice and nobody minds.", "Stand anywhere. The song is for the whole square."];

/** Pure function. The yaw that looks from (ax, az) toward (bx, bz) (yaw 0 faces -z). @example faceToward(0, 0, 0, -5) // 0 */
const faceToward = (ax, az, bx, bz) => Math.atan2(-(bx - ax), -(bz - az));

export class Performers {
  /**
   * @param {object} g - the game (`mobs`, `world`, `player`, `timeOfDay`, `finds`, `audio`, `music`, `settings`, `alive`)
   * @param {object} [options] - for tests
   * @param {object[]} [options.songs] - the parsed sidecars (default: the song files the game ships)
   * @param {(g: object) => object[]} [options.sites] - lists the sites (default: sites.js findSites)
   * @param {(file: object) => object} [options.openFile] - opens a song file (default: a streamed `<audio>` element)
   * @param {(err: Error, what: string) => void} [options.report] - reports a song that failed to load (default: health.js)
   */
  constructor(g, {songs = FILE_SONGS, sites = findSites, openFile, report = reportLoadFailure} = {}) {
    this.g = g; this.songs = songs; this.siteFn = sites; this.openFile = openFile; this.report = report;
    if (!g.alive?.jobs) throw new Error("performers: the game has no occupations runtime (alive.jobs): create Performers after Alive");
    g.alive.jobs.performers = this; // Jobs.step and Jobs.cardFor hand a lent gnome to us
    this.active = new Map(); // performance key -> performance
    this.done = new Set(); // the slots already begun (not saved: a reload may play a slot again, which only matters within START_GRACE of its start)
    this.history = new WeakMap(); // gnome -> song ids it sang, oldest first
    this.sites = []; this.sitesIn = 0; this.sinceTick = TICK_PERIOD; this.ending = false; this.forced = 0;
    this.warned = new Set();
    this.stats = {started: 0, sang: 0, gaveUp: 0, silent: 0, noStage: 0, noPerformer: 0, noSong: 0, missing: 0};
  }

  /* ------------------------------------------------------------------ per frame */

  /** Command. One frame: every TICK_PERIOD the schedules and the crowd, every frame each performance and the ambient music's duck. */
  update(dt) {
    this.sinceTick += dt;
    if (this.sinceTick >= TICK_PERIOD) { this.sinceTick = 0; this.tick(dt); }
    const gains = [];
    for (const perf of [...this.active.values()]) { this.advance(perf, dt); if (perf.audio) gains.push(perf.audio.heard); }
    this.g.music?.engine.setPerformerDuck(duckLevel(gains));
  }

  /** Command. The slow work: the sites, the slots that are due, the crowd of each performance and the guests to remove. */
  tick() {
    const g = this.g, p = g.player.body, tod = g.timeOfDay, day = g.finds.day, now = g.mobs.time;
    if (now >= this.sitesIn) { this.sites = this.siteFn(g); this.sitesIn = now + SITES_PERIOD; }
    for (const site of this.sites) {
      if (Math.hypot(site.x - p.x, site.z - p.z) > AUDIBLE_RADIUS || this.busy(site.id)) continue;
      const slot = dueSlot(slotsOf(g.world.seed, site, day), tod), key = slot && `${site.id}:${day}:${slot.index}`;
      if (!slot || this.done.has(key)) continue;
      this.done.add(key);
      this.begin(site, slot, key);
    }
    for (const perf of this.active.values()) {
      if ([PHASE.ARRIVE, PHASE.GATHER, PHASE.SING, PHASE.FINISH].includes(perf.state.phase)) this.recruit(perf); // the crowd gathers as the performer arrives
      const m = perf.mob;
      if (perf.guest && perf.state.phase === PHASE.REST && m && !m.removed && Math.hypot(m.body.x - p.x, m.body.z - p.z) > UNSEEN_RANGE) g.mobs.remove(m);
    }
  }

  /** Query. Whether a site has a performance on now (one in its cooldown does not count: the stage is free). @param {string} siteId */
  busy(siteId) { return [...this.active.values()].some(perf => perf.site.id === siteId && perf.state.phase !== PHASE.REST); }

  /** Query. Whether the player's settings let a song be heard: the master and the music volumes are above 0. */
  musicOn() { const s = this.g.settings; return s.master > 0 && s.music > 0; }

  /* ------------------------------------------------------------------ beginning a performance */

  /**
   * Command. Starts a performance of a slot at a site: finds the stage cell and the performer (a gnome about, else a spawned guest) and begins the state machine. Does nothing (and says
   * why in `stats`, once in the console per cause) when the song has no sidecar, the site has no free stage cell or no performer can be found. Returns the performance or null.
   *
   * @param {{id: string, kind: string, x: number, z: number, y?: number, face?: number}} site
   * @param {{index: number, who: number, song: object}} slot @param {string} key - the slot's key in `active`
   * @returns {object|null}
   */
  begin(site, slot, key) {
    const g = this.g, stage = this.stageOf(site);
    if (!stage) return this.skip("noStage", site.id, `performers: no free stage cell within ${STAGE_REACH} blocks of ${site.id} (the ground there is not loaded or built over), so its performance is skipped`);
    let m = this.pickMob(stage, slot.who);
    const song = this.resolveSong(site, slot, m);
    if (!song) return this.skip("noSong", site.id, `performers: no song suits ${site.kind} at this hour that is not the one just sung or being sung, so the performance at ${site.id} is skipped`);
    const sidecar = this.songs.find(s => s.key === song.id);
    if (!sidecar) return this.skip("missing", song.id, `performers: the song "${song.id}" has no sidecar yet (music/songs/${song.id}.json), so the performance at ${site.id} is skipped`);
    const guest = !m;
    if (guest) m = this.spawnGuest(site, stage, slot.who);
    if (!m) return this.skip("noPerformer", site.id, `performers: no gnome about and no free cell to spawn one at ${site.id}, so its performance is skipped`);
    const perf = {key, site, slot, song, sidecar, stage, mob: m, guest, listeners: [], audio: null, state: newState(), phaseAt: g.mobs.time, nextSpot: 0, full: false};
    this.stats.started++;
    this.active.set(key, perf);
    this.lend(m, "singer", perf);
    this.apply(perf, step(perf.state, {plan: {stage, song, distance: Math.hypot(m.body.x - stage.x, m.body.z - stage.z), speed: m.def.speed}}, 0));
    return perf;
  }

  /**
   * Query. The song a slot is sung as. The schedule's own song (sites.js) stands unless another performance is singing it now or this gnome sang it last, when the repertoire's pick for the
   * slot's performer seed is taken again with those excluded (repertoire.js songFor): different performers sing different songs and no gnome sings one twice in a row. A slot marked `fixed`
   * (the debug command) is never changed. Null when nothing else suits.
   *
   * @param {{kind: string}} site @param {{who: number, song: object, fixed?: boolean}} slot @param {object|null} m - the performer, if one is about
   * @returns {object|null} a SONGS row
   */
  resolveSong(site, slot, m) {
    const playing = [...this.active.values()].filter(perf => perf.state.phase !== PHASE.REST).map(perf => perf.song.id), history = (m && this.history.get(m)) ?? [];
    if (slot.fixed || (!playing.includes(slot.song.id) && history.at(-1) !== slot.song.id)) return slot.song;
    return songFor(slot.who, site.kind, this.g.timeOfDay, history, playing);
  }

  /** Command. Counts why a performance did not start and says it once in the console (reported, never silent). Returns null. */
  skip(what, id, message) {
    this.stats[what]++;
    if (!this.warned.has(`${what}:${id}`)) { this.warned.add(`${what}:${id}`); console.warn(message); }
    return null;
  }

  /**
   * Query. The stage of a site: the nearest free standing cell, facing the player when the player is within the audible radius (the audience forms on that side), else the site's own facing.
   * A cell is free when it and the one above are air and the one below is solid and not a liquid (alive/lifefind.js freeCells).
   *
   * @param {{x: number, z: number, y?: number, face?: number}} site
   * @returns {{x: number, y: number, z: number, face: number}|null}
   */
  stageOf(site) {
    const g = this.g, get = (x, y, z) => g.world.getBlock(x, y, z), p = g.player.body;
    const feet = site.y !== undefined ? [site.y, site.y + 1] : [g.world.topY(Math.floor(site.x), Math.floor(site.z)) + 1];
    for (const y of feet) {
      const cell = freeCells(get, site.x, y, site.z, STAGE_REACH)[0];
      if (cell) return {x: cell.x, y: cell.y, z: cell.z, face: Math.hypot(p.x - cell.x, p.z - cell.z) <= AUDIBLE_RADIUS ? faceToward(cell.x, cell.z, p.x, p.z) : site.face ?? 0};
    }
    return null;
  }

  /**
   * Query. Whether a gnome may be lent: an ordinary villager of the world, with no trade at a workplace (a resident of a house may), not afraid, not lent already, and not on its way
   * to a bed or a meal.
   * @param {object} m
   */
  lendable(m) {
    const life = this.g.alive?.life;
    if (m.kind !== "gnome" || m.removed || m.performer || m.job?.performer || (m.job && m.job.occ !== "resident") || m.wary || m.fleeTimer > 0 || m.held || m.ridden) return false;
    if (life && !life.takesPart(m)) return false;
    return !m.life || m.life.state === "free";
  }

  /** Query. The gnome that sings a slot: of the gnomes within PICK_RADIUS of the stage that may be lent and are not in their cooldown, the `who`-th by id (so the same gnomes sing the same slot). Null when none. */
  pickMob(stage, who) {
    const resting = new Set([...this.active.values()].map(perf => perf.mob));
    const about = this.g.mobs.list.filter(m => this.lendable(m) && !resting.has(m) && Math.hypot(m.body.x - stage.x, m.body.z - stage.z) <= PICK_RADIUS).sort((a, b) => a.id - b.id);
    return about.length ? about[who % about.length] : null;
  }

  /** Command. Spawns a gnome for a performance at a cell between SPAWN_MIN and SPAWN_REACH blocks from the stage (so the player sees it arrive). Null when there is no such cell. */
  spawnGuest(site, stage, who) {
    const g = this.g, cells = freeCells((x, y, z) => g.world.getBlock(x, y, z), stage.x, stage.y, stage.z, SPAWN_REACH).filter(c => Math.hypot(c.x - stage.x, c.z - stage.z) >= SPAWN_MIN);
    if (!cells.length) return null;
    const c = cells[who % cells.length], m = g.mobs.spawn("gnome", c.x, c.y, c.z, {home: [c.x, c.z]});
    m.gnomeName = gnomeName(`performer:${site.id}`, who);
    return m;
  }

  /* ------------------------------------------------------------------ lending a gnome */

  /**
   * Command. Lends a gnome to a performance: its job record is replaced by the performer's (the old one is kept in `prior`) and, for the singer, the instrument is hung on its model.
   *
   * @param {object} m @param {"singer"|"listener"} role @param {object} perf @param {number[]|null} [spot] - a listener's [x, z]
   */
  lend(m, role, perf, spot = null) {
    const g = this.g, prior = m.job, now = g.mobs.time, singer = role === "singer", title = singer ? (perf.song.tool ? "musician" : "singer") : prior?.title ?? "villager"; // a listener keeps its own title and occupation (the talk and the census read them)
    m.gnomeName ??= gnomeName(m.spawnKey ?? `home:${Math.round(m.home[0])},${Math.round(m.home[1])}`, 0);
    const gear = singer ? ensureGear(m.model, perf.song.tool ? [perf.song.tool] : [], []) : prior?.gear ?? [];
    m.job = {performer: role, perf, prior, occ: singer ? title : prior?.occ ?? "resident", rescanAt: prior?.rescanAt, title, tag: singer ? tagOf(m.gnomeName, title) : prior?.tag ?? m.gnomeName, step: {dur: 0}, queue: [], t0: now, carry: null, n: 0, act: null, made: 0, stuck: 0, gear, talks: 0, shown: undefined, lightAt: 0,
      spot, maxT: spot ? walkSeconds(Math.hypot(spot[0] - m.body.x, spot[1] - m.body.z), m.def.speed) : 0};
    if (singer) m.performer = true;
  }

  /** Command. Gives a lent gnome its own job back, hides the instrument and lets its day go on. A removed gnome is left alone. */
  unlend(m) {
    if (!m || m.removed || !m.job?.performer) return;
    const job = m.job;
    for (const n of job.gear) if (m.model.parts[`g_${n}`]) m.model.parts[`g_${n}`].visible = false;
    if (job.prior) { job.prior.shown = undefined; job.prior.posed = true; } // its trade's pose starts from clean again (occupations/runtime.js pose)
    m.job = job.prior;
    m.performer = false;
  }

  /** Command. Calls the idle gnomes within CROWD_RADIUS of the stage to listen: each gets the next free spot of the ring. There is no number of listeners; the ring grows out to CROWD_RADIUS. */
  recruit(perf) {
    if (perf.full) return;
    const {stage} = perf;
    for (const m of this.g.mobs.list) {
      if (m === perf.mob || !this.lendable(m) || Math.hypot(m.body.x - stage.x, m.body.z - stage.z) > CROWD_RADIUS) continue;
      const spot = this.nextSpot(perf);
      if (!spot) { perf.full = true; return; }
      this.lend(m, "listener", perf, spot);
      perf.listeners.push(m);
    }
  }

  /** Query. The next standing spot of the ring (alive/lifefind.js cell rules) that lies within CROWD_RADIUS, or null when the ring has grown past it. Advances `perf.nextSpot`. */
  nextSpot(perf) {
    const {stage} = perf, get = (x, y, z) => this.g.world.getBlock(x, y, z);
    for (;;) {
      const [dx, dz] = ringSpot(perf.nextSpot++, stage.face);
      if (Math.hypot(dx, dz) > CROWD_RADIUS) return null;
      const x = stage.x + dx, z = stage.z + dz, cx = Math.floor(x), cz = Math.floor(z), y = Math.floor(stage.y);
      if (get(cx, y, cz) === 0 && get(cx, y + 1, cz) === 0 && get(cx, y - 1, cz) > 0) return [x, z];
    }
  }

  /* ------------------------------------------------------------------ advancing a performance */

  /** Command. One frame of a performance: the audio follows the listener, the state machine steps on what the world says, the commands run, the pose follows the phase. */
  advance(perf, dt) {
    const g = this.g, m = perf.mob, present = !!m && !m.removed, b = m?.body, st = perf.stage, dist = present ? Math.hypot(b.x - st.x, b.z - st.z) : Infinity;
    if (perf.audio) {
      if (perf.audio.error) { const err = perf.audio.error; this.free(perf); perf.audio.dispose(); perf.audio = null; this.report(err, `the performance song ${perf.sidecar.key}`); throw err; }
      perf.audio.follow();
    }
    this.releaseListeners(perf);
    const before = perf.state.phase;
    const seated = perf.listeners.filter(l => Math.hypot(l.job.spot[0] - l.body.x, l.job.spot[1] - l.body.z) < AT_SPOT + 0.2).length;
    const input = {present, atStage: dist < AT_STAGE, audience: seated, arriving: perf.listeners.length - seated, songReady: !perf.audio || perf.audio.ready(), silent: !perf.audio, songEnded: !!perf.audio?.finished(), away: dist >= LEAVE_DISTANCE, worldEnding: this.ending};
    this.apply(perf, step(perf.state, input, dt));
    if (perf.state.phase !== before) perf.phaseAt = g.mobs.time;
    this.syncPose(perf);
    if (perf.state.phase === PHASE.IDLE) this.active.delete(perf.key);
  }

  /** Command. Runs the commands of a step and keeps its new state. */
  apply(perf, {state, commands}) {
    perf.state = state;
    for (const {cmd} of commands) this[`do_${cmd}`](perf);
  }

  /** Command. The state machine asks for the song to be opened: the file starts loading, unless the music is muted (volume 0, or the audio has not started), when the performance goes on silent. */
  do_open(perf) {
    if (!this.musicOn() || !this.g.audio.internals) { this.stats.silent++; return; }
    perf.audio = new PerformanceAudio(this.g.audio, perf.sidecar, perf.stage, this.openFile);
  }

  /** Command. The song begins. */
  do_startSong(perf) { perf.audio?.start(); }

  /** Command. The song played to its end: the audio is freed (a silent performance has none). */
  do_songDone(perf) {
    perf.audio?.dispose(); perf.audio = null;
    if (perf.mob) this.history.set(perf.mob, [...(this.history.get(perf.mob) ?? []), perf.song.id]);
    this.stats.sang++;
  }

  /** Command. The performance gave up BEFORE the song started: the unstarted audio and the performer are freed. */
  do_giveUp(perf) { perf.audio?.dispose(); perf.audio = null; this.free(perf); this.stats.gaveUp++; }

  /** Command. The performer is let go (it has left the stage) and so are the listeners. */
  do_release(perf) { this.free(perf); }

  /** Command. The world is ending: the one thing that stops a song. */
  do_stopSong(perf) { perf.audio?.dispose(); perf.audio = null; this.free(perf); }

  /** Command. Gives the performer and every listener their own jobs back. */
  free(perf) {
    this.unlend(perf.mob);
    for (const l of perf.listeners.splice(0)) this.unlend(l);
  }

  /** Command. Lets go of listeners that have been taken by something else (they are removed, afraid, off to bed or a meal, or lost their record) and of all of them once the performer leaves. */
  releaseListeners(perf) {
    const over = ![PHASE.ARRIVE, PHASE.GATHER, PHASE.SING, PHASE.FINISH].includes(perf.state.phase);
    perf.listeners = perf.listeners.filter(l => {
      const keep = !over && !l.removed && l.job?.perf === perf && l.fleeTimer <= 0 && (!l.life || l.life.state === "free") && l.job.spot;
      if (!keep) this.unlend(l);
      return keep;
    });
  }

  /** Command. Puts the performer's pose on its job record by the phase: the song's act while singing, the bow after it, standing otherwise (occupations/runtime.js `pose` reads `act`, `t0`, `step.dur`). */
  syncPose(perf) {
    const m = perf.mob, job = m?.job;
    if (!job || job.perf !== perf) return;
    const phase = perf.state.phase, bowing = phase === PHASE.FINISH && perf.state.t < BOW_SECONDS;
    job.act = phase === PHASE.SING ? perf.song.act : bowing ? "bow" : null;
    job.t0 = perf.phaseAt;
    job.step.dur = phase === PHASE.SING ? (perf.audio?.duration || perf.song.seconds) : BOW_SECONDS;
  }

  /* ------------------------------------------------------------------ what a lent gnome does (called by Jobs.step) */

  /**
   * Command. One step of a lent gnome, called by the creature manager through Jobs.step. Returns {yaw, speed} to walk, {face} to stand and face, or null to let the gnome wander (the listener
   * could not reach its spot in time, or the performance is over).
   *
   * @param {object} m - a gnome whose job is a performer record @param {number} dt
   * @returns {{yaw?: number, speed?: number, face?: number}|null}
   */
  stepMob(m, dt) {
    const job = m.job, perf = job.perf, b = m.body;
    if (job.performer === "listener") return this.stepListener(m, job, perf);
    const phase = perf.state.phase, st = perf.stage, walk = (x, z) => ({yaw: Math.atan2(-(x - b.x), -(z - b.z)), speed: Math.min(m.def.speed * PACE, Math.hypot(x - b.x, z - b.z) * 3 + 0.2)});
    if (phase === PHASE.ARRIVE) return Math.hypot(st.x - b.x, st.z - b.z) < AT_STAGE ? {face: st.face} : walk(st.x, st.z);
    if (phase === PHASE.LEAVE) return walk(st.x + Math.sin(st.face) * LEAVE_TARGET, st.z + Math.cos(st.face) * LEAVE_TARGET); // away from the audience (it stands in front)
    return {face: st.face};
  }

  /** Command. A listener walks to its spot and faces the stage; one that cannot get there in time lets go and wanders. @param {object} m @param {object} job @param {object} perf */
  stepListener(m, job, perf) {
    const b = m.body, [x, z] = job.spot, st = perf.stage, d = Math.hypot(x - b.x, z - b.z);
    if (d < AT_SPOT) return {face: faceToward(b.x, b.z, st.x, st.z)};
    if (this.g.mobs.time - job.t0 > job.maxT) { this.unlend(m); perf.listeners = perf.listeners.filter(l => l !== m); return null; }
    return {yaw: Math.atan2(-(x - b.x), -(z - b.z)), speed: Math.min(m.def.speed * PACE, d * 3 + 0.2)};
  }

  /** Query. The inspect card of a lent gnome: who, what it does now, and what it says. @param {object} m @returns {{title: string, lines: string[]}} */
  cardFor(m) {
    const job = m.job, perf = job.perf, title = perf.sidecar.title;
    const now = job.performer === "singer" ? (perf.state.phase === PHASE.SING ? `${perf.song.act === "sing" ? "singing" : "playing"} "${title}"` : perf.state.phase === PHASE.ARRIVE ? "walking to the stage" : "getting ready to sing") : `listening to "${title}"`;
    return {title: job.tag, lines: [`${m.gnomeName}, ${job.title}`, `Now: ${now}.`, `"${LINES[job.talks++ % LINES.length]}"`]};
  }

  /* ------------------------------------------------------------------ debug and the end of a world */

  /**
   * Command. Debug: starts a performance a few blocks in front of the player at once, whatever the hour (the chat command `/perform`). `songId` picks the song (an unknown id is an error);
   * with none the songs that have a sidecar are taken in turn.
   *
   * @param {string} [songId]
   * @returns {object} the performance
   */
  force(songId) {
    const g = this.g, p = g.player.body, have = SONGS.filter(s => this.songs.some(k => k.key === s.id));
    if (!have.length) throw new Error("performers: no song of the repertoire has a sidecar yet, so there is nothing to perform");
    const song = songId ? songById(songId) : have[this.forced++ % have.length], ahead = 6, yaw = g.player.yaw ?? 0;
    const site = {id: `debug:${this.forced}:${song.id}`, kind: "plaza", x: p.x - Math.sin(yaw) * ahead, z: p.z - Math.cos(yaw) * ahead, y: Math.floor(p.y), face: yaw + Math.PI};
    const perf = this.begin(site, {index: 0, who: this.forced, song, fixed: true}, site.id);
    if (!perf) throw new Error(`performers: could not start a performance of ${song.id} in front of you (see the console for why)`);
    return perf;
  }

  /** Command. The world is being left: the performances end (the only thing that stops a song), the lent gnomes get their jobs back and the audio is freed. */
  dispose() {
    this.ending = true;
    for (const perf of [...this.active.values()]) this.advance(perf, 0);
    this.active.clear();
  }
}

