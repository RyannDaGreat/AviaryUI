/**
 * The resonance of the Crystal Geode Hall (geode_hall.js), as the player meets it. Right-click a Great Crystal and it rings its note (the six hues are six notes of one pentatonic scale, geode_geom.js PITCH).
 * Right-click the Heart Crystal and the heart sings its song: five of the notes, each with a puff of its colour at the crown. Play the same notes back on the crystals, in order, and the Resonant Seal
 * round the vault on the dais opens, and the hoard chest inside (kept by a Prism Golem) can be reached. A wrong note starts the song again and wakes a pair of glintswarms.
 *
 * The song is a pure function of the hall's hash (geode_geom.js songOf), so every visit hears the same one. Opening the vault is a world edit, so it stays open. The only state is the listening
 * (how far along the player is), which is not saved: a new session asks the heart again.
 * game.js makes one per world (`game.geode`), calls `update` every frame (it does nothing outside the hall), and interact.js `use` calls `use` for the block under the cursor.
 */
import {ID} from "../../blocks.js";
import {hexRgb} from "../../color.js";
import {worldBiomeAt, blobsOfBiome, BIOMES} from "./index.js";
import {warpFor, warpedOrigin} from "./field.js";
import {D as G, makeLens, distance, songOf, vaultAt, vaultCells, daisAbs, PITCH} from "./geode_geom.js";
import {GEODE_HUES} from "./geode_blocks.js";

/** The biome record's id. */
const BIOME_ID = "crystal_geode_hall";
/** Seconds between two notes of the heart's song; seconds after the last note before the player may answer; seconds the heart keeps listening after the last strike (then the player must ask again). */
const NOTE_GAP = 0.8, ANSWER_AFTER = 0.4, LISTEN_SECONDS = 120;
/** Seconds between two hums of the heart (it sounds over the whole hall). */
const HUM_EVERY = 6;
/** The wrong-note guards: seconds before another wrong note may wake the glintswarms (so a clumsy player is not buried), how many wake, how far from the player (blocks) and how high over the feet. */
const SOUR_COOLDOWN = 30, SOUR_SWARMS = 2, SOUR_DISTANCE = 7, SOUR_HEIGHT = 3;
/** Seconds between two "the cage answers to music" lines. */
const SEAL_SAY_EVERY = 6;
/** How often (s) the player's place is read. */
const READ_EVERY = 0.25;
/** Particles of a struck crystal and of one of the heart's notes (count, speed, size, life, lift), and of an opened seal cell. */
const STRIKE_PUFF = [10, 3, 0.35, 0.9, 0.4], NOTE_PUFF = [40, 7, 0.9, 1.4, 0.6], OPEN_PUFF = [8, 3, 0.4, 1, 0.3];
/** The shake of the vault opening (game.shakeView, 0 to 1). */
const OPEN_SHAKE = 0.15;
/** The lines the hall says: the first ring, the first song, a wrong note, a cage that is touched, an opened cage. Plain words. */
const SAY = {
  ring: "The crystal rings. The clear crystal in the middle might answer.",
  song: "The heart sings. Ring the same crystals in the same order.",
  wrong: "Wrong note. The heart starts the song again.",
  seal: "The cage hums. It answers to music.",
  open: "The cage opens.",
};

/** The hue colours of the six crystals (linear rgb 0..1), by hue index. */
export const HUE_RGB = GEODE_HUES.map(([, , c]) => hexRgb(c));

/**
 * Pure function. One answer of the player to the heart's song: the new progress and what it was.
 *
 * @param {number[]} song - hue indexes @param {number} progress - notes already right @param {number} hue - the hue struck
 * @returns {{progress: number, result: "right"|"done"|"wrong"}}
 * @example judge([2, 0, 4], 0, 2) // {progress: 1, result: "right"}
 * @example judge([2, 0, 4], 2, 4) // {progress: 3, result: "done"}
 * @example judge([2, 0, 4], 1, 3) // {progress: 0, result: "wrong"}
 */
export function judge(song, progress, hue) {
  if (song[progress] !== hue) return {progress: 0, result: "wrong"};
  return progress + 1 === song.length ? {progress: song.length, result: "done"} : {progress: progress + 1, result: "right"};
}

/**
 * Pure function. The world cells of the vault's Resonant Seal for a lens.
 *
 * @param {object} lens - geode_geom.js makeLens
 * @returns {number[][]} [x, y, z] cells
 * @example sealCells({x: 0.5, z: 0.5, cx: 0, cz: 0, mid: -250, A: {vault: 0}}).length // 26
 */
export function sealCells(lens) {
  const v = vaultAt(lens), y0 = daisAbs(lens);
  return vaultCells().filter(c => c[3] === "resonant_seal").map(([dx, dy, dz]) => [v.cx + dx, y0 + dy, v.cz + dz]);
}

/**
 * Pure function. When (s after the strike) note `k` of a song sounds.
 *
 * @example noteTime(0) // 0
 * @example noteTime(2) // 1.6
 */
export const noteTime = k => k * NOTE_GAP;

/**
 * Query (reads the blob hashes and the warp noise). The lens of the hall nearest to a world cell whose dome holds it, or null.
 *
 * @param {number} seed @param {number} x @param {number} z
 * @returns {object|null} geode_geom.js makeLens
 */
export function hallAt(seed, x, z) {
  const code = BIOMES.findIndex(b => b.id === BIOME_ID) + 1, warp = warpFor(seed);
  if (!code) return null;
  const lenses = blobsOfBiome(seed, code, x, z, 1).map(b => { const [cx, cz] = warpedOrigin(warp, b.x, b.z); return makeLens({x: cx, z: cz, r: b.r, y: b.y, h: b.h}); });
  return lenses.filter(l => distance(l, Math.floor(x), Math.floor(z)) < l.r).sort((a, b) => distance(a, Math.floor(x), Math.floor(z)) - distance(b, Math.floor(x), Math.floor(z)))[0] ?? null;
}

/** Command (keeps state). The resonance of a world: the hall the player is in, the song they are answering and how far they are. */
export class GeodeRing {
  /** @param {object} game - the Game (world, player, particles, sound, say, sim, mobs, playTime, shakeView) */
  constructor(game) { this.g = game; this.clear(); }

  /** Command. Forgets everything (a world stops or a new one starts). */
  clear() {
    this.lens = null; this.readT = 0; this.song = null; this.progress = 0; this.listenUntil = 0; this.singingUntil = 0; this.queue = [];
    this.humT = 0; this.sourReady = 0; this.sealSaid = 0; this.rang = false; this.sung = false;
  }

  /** Command. Reads which hall the player stands in, four times a second. */
  read(dt) {
    this.readT -= dt;
    if (this.readT > 0) return;
    this.readT = READ_EVERY;
    const g = this.g, b = g.player.body, hit = worldBiomeAt(g.world.terrain, b.x, b.y, b.z);
    const lens = hit?.biome.id === BIOME_ID ? hallAt(g.world.terrain.seed, b.x, b.z) : null;
    if (lens?.h !== this.lens?.h) { this.song = null; this.progress = 0; this.queue.length = 0; }
    this.lens = lens;
  }

  /** Command. One frame: the heart's hum, the notes of its song as they come due, the listening that runs out. Nothing outside the hall. */
  update(dt) {
    this.read(dt);
    const g = this.g, lens = this.lens;
    if (!lens) return;
    const time = g.playTime;
    if ((this.humT -= dt) <= 0) { this.humT = HUM_EVERY; const c = this.crown(lens); g.sound("ug_heart_hum", c[0], c[1], c[2]); }
    while (this.queue.length && this.queue[0].at <= time) this.puff(lens, this.queue.shift().hue);
    if (this.song && time > this.listenUntil) { this.song = null; this.progress = 0; }
  }

  /** Query. The middle of the crown of the tree (world x, y, z). */
  crown(lens) { return [lens.x, daisAbs(lens) + G.crownHeight, lens.z]; }

  /** Command. A puff of a hue's colour at the crown: one of the heart's notes lighting up. */
  puff(lens, hue) { this.g.particles.burst(this.crown(lens), HUE_RGB[hue], ...NOTE_PUFF); }

  /**
   * Command. A right click on a block. A Great Crystal rings its note, the Heart Crystal sings, the Resonant Seal says what opens it. True when the click was used.
   *
   * @param {object} def - the block's definition (blocks.js) @param {number} x @param {number} y @param {number} z - its cell
   */
  strike(def, x, y, z) {
    if (def.note === undefined && !def.heart && !def.seal) return false;
    const g = this.g, time = g.playTime;
    if (def.seal) {
      if (time >= this.sealSaid) { this.sealSaid = time + SEAL_SAY_EVERY; g.say(SAY.seal); }
      return true;
    }
    if (def.heart) { this.sing(x, y, z); return true; }
    this.ring(def.note, x, y, z);
    return true;
  }

  /** Command. A Great Crystal of a hue is struck: it rings; if the heart is listening, the note is judged. */
  ring(hue, x, y, z) {
    const g = this.g, time = g.playTime;
    g.sound("ug_crystal_note", x + 0.5, y + 0.5, z + 0.5, {pitch: PITCH[hue]});
    g.particles.burst([x + 0.5, y + 0.5, z + 0.5], HUE_RGB[hue], ...STRIKE_PUFF);
    if (!this.rang && !this.song) { this.rang = true; g.say(SAY.ring); }
    if (!this.song || !this.lens || time < this.singingUntil) return;
    this.listenUntil = time + LISTEN_SECONDS;
    const {progress, result} = judge(this.song, this.progress, hue);
    this.progress = progress;
    if (result === "wrong") this.wrong();
    else if (result === "done") this.open();
  }

  /** Command. The heart is struck: it sings its song, one note at a time (heard everywhere in the hall, so the player need not stand by it), and then listens. */
  sing(x, y, z) {
    const g = this.g, lens = this.lens, time = g.playTime;
    if (!lens || time < this.singingUntil) return;
    this.song = songOf(lens.h); this.progress = 0;
    this.song.forEach((hue, k) => {
      g.sound("ug_crystal_note", undefined, undefined, undefined, {pitch: PITCH[hue], delay: noteTime(k)});
      this.queue.push({at: time + noteTime(k), hue});
    });
    this.singingUntil = time + noteTime(this.song.length - 1) + ANSWER_AFTER;
    this.listenUntil = this.singingUntil + LISTEN_SECONDS;
    if (!this.sung) { this.sung = true; g.say(SAY.song); }
  }

  /** Command. A wrong note: the discord, the song starts over, and (at most once in SOUR_COOLDOWN seconds) glintswarms wake near the player. */
  wrong() {
    const g = this.g, time = g.playTime, p = g.player.body;
    g.sound("ug_crystal_sour");
    g.say(SAY.wrong);
    if (!g.mobs || time < this.sourReady) return;
    this.sourReady = time + SOUR_COOLDOWN;
    for (let k = 0; k < SOUR_SWARMS; k++) {
      const a = Math.random() * 2 * Math.PI, x = p.x + Math.cos(a) * SOUR_DISTANCE, z = p.z + Math.sin(a) * SOUR_DISTANCE;
      g.mobs.spawn("glintswarm", x, p.y + SOUR_HEIGHT, z, {home: [x, z]});
    }
  }

  /** Command. The song is played back right: the chord, and every Resonant Seal cell of the vault goes (a world edit, so it stays open). */
  open() {
    const g = this.g, lens = this.lens, w = g.world;
    this.song = null; this.progress = 0;
    g.sound("ug_heart_chord");
    g.shakeView(OPEN_SHAKE);
    g.say(SAY.open);
    for (const [x, y, z] of sealCells(lens)) {
      if (w.getBlock(x, y, z) !== ID.resonant_seal) continue;
      g.sim.set(x, y, z, 0);
      g.particles.burst([x + 0.5, y + 0.5, z + 0.5], HUE_RGB[(x + y + z) % HUE_RGB.length], ...OPEN_PUFF);
    }
  }
}
