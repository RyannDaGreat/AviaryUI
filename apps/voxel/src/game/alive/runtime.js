/**
 * The living world at run time (agents/plans/alive.md): one object the game creates per world (`game.alive`) that owns the world's
 * memory and connects it to the creatures and villages (alive/villages.js, alive/graves.js), runs the daily routines (alive/routines.js),
 * keeps the fog of the place (alive/placefog.js), rings the bells heard from far (alive/farsounds.js), hushes the birds after a loud
 * sound and lets herd mates answer each other (alive/voice.js), keeps the herds that left range (alive/herds.js), and gives the village gnomes
 * their trades (occupations/runtime.js), and, in worlds of era 6 or later, gives the gnomes a day: beds, meals, a cook, a camping kit (alive/life.js).
 */
import {Memory} from "./memory.js";
import {runRoutines, ROUTINE_PERIOD} from "./routines.js";
import {SURFACE} from "../weather/heightmap.js";
import {PlaceFog} from "./placefog.js";
import {tendVillages} from "./villages.js";
import {Graves} from "./graves.js";
import {FarSounds} from "./farsounds.js";
import {birdShare, Answers} from "./voice.js";
import {Herds} from "./herds.js";
import {rulesKeyOf} from "../farm/numbers.js";
import {worldIdOf} from "../universe/profiles.js";
import {Jobs} from "../occupations/runtime.js";
import {Life} from "./life.js";
import {ERA_LIFE} from "../world/era.js";

export class Alive {
  /**
   * Command. Starts the living world of a world that is starting: loads its memory and tells the creature manager what it remembers.
   * @param {object} game - the running game (`mobs`, `finds`, `timeOfDay`, `world`, `sim`, `player`, `renderer.scene`)
   * @param {object|null|undefined} saved - the save's `memory` field
   */
  constructor(game, saved) {
    this.g = game;
    this.memory = new Memory(saved);
    for (const d of this.memory.deedsOf("killed")) if (!d.healed) game.mobs.deadSpawnKeys.add(d.place); // a village gnome that was killed stays dead after a reload, until a newcomer moves in
    game.mobs.hooks.died = m => this.died(m);
    this.herds = new Herds(() => rulesKeyOf(worldIdOf(game.world)) === "real"); // the Frontier's husbandry rules: wild deer are stock, not a roll (hunt5)
    game.mobs.hooks.stocked = (kind, x, z, n) => this.herds.stocked(kind, x, z, n, this.memory.regions, this.worldDay());
    const groves = game.world.terrain?.frontierGround?.groves; // a Frontier world: a deer herd waits folded at each grove home, where the villagers' woods are (hunt11; the real rules only)
    if (groves) this.herds.seedGroves(groves, this.memory.regions, this.worldDay(), () => game.mobs.nextGroup++);
    this.answers = new Answers();
    game.mobs.hooks.called = m => this.answers.heard(m, game.mobs); // herd mates answer a call (alive/voice.js)
    game.mobs.hooks.leaving = m => this.herds.leaving(m, this.worldDay()); // a herd out of range folds into a token (alive/herds.js)
    game.mobs.hooks.folded = (kind, x, z, radius) => this.herds.foldedNear(kind, x, z, radius); // the cap counts a herd's folded members (farm/deer.js)
    game.mobs.hooks.allowAnimals = (kind, x, z) => this.herds.allow(kind, x, z, this.memory.regions, this.worldDay());
    this.routineIn = 0;
    this.placeFog = new PlaceFog();
    this.graves = new Graves(game.renderer.scene);
    this.farSounds = new FarSounds();
    this.play = (name, o) => game.audio.play(name, o); // made once: the far sounds play through it
    this.heardT = -Infinity; this.loudAt = -Infinity; this.birdShare = 1; // the last loud sound the woods round the player heard, and the share of bird calls (sound/index.js)
    this.columnAt = (x, z) => game.weather.heightmap.columnAt(x, z); // surfaces for the water search (weather/heightmap.js)
    this.jobs = new Jobs(game, this.columnAt, SURFACE.WATER);
    game.mobs.hooks.job = (m, dt) => this.jobs.step(m, dt); // a gnome at its trade walks and works by its job (occupations/runtime.js)
    game.mobs.hooks.jobPose = (m, P, set) => this.jobs.pose(m, P, set);
    this.life = game.world.era >= ERA_LIFE && game.settings?.gnomeLife !== false ? new Life(game, this.jobs, (x, y, z) => this.jobs.lightAt(x, y, z)) : null; // old worlds keep their gnomes as they were; `settings.gnomeLife = false` switches it off
    if (this.life) {
      game.mobs.hooks.life = (m, dt, dist) => this.life.step(m, dt, dist);
      game.mobs.hooks.lifePose = (m, g, P, set) => this.life.pose(m, g, P, set);
    }
  }

  /** Command. One frame: the place fog follows the player; the daily routines run once a ROUTINE_PERIOD (alive/routines.js). */
  update(dt) {
    const g = this.g, eye = g.player?.eye;
    this.hearLoud(g.mobs, g.player.body);
    this.herds.update(dt, g.mobs, g.player.body, this.memory.regions, this.worldDay()); // herds come back where they were
    this.answers.update(g.mobs);
    this.life?.update(dt); // the zzz, the steam and the flames of the gnomes' day (alive/life.js)
    this.jobs.update(dt); // trades: workplaces, goods on show, name tags (once a second plus the tags)
    if (g.audio && !g.ages?.id) this.farSounds.update(dt, g.timeOfDay, g.finds?.people, g.player.body, this.play); // town and caravan bells (an Age has its own world)
    if (eye) this.placeFog.update(dt, g.world.terrain, eye[0], eye[2], g.settings.placeFog !== false && !g.ages?.id && eye[1] >= 0); // not in an Age or underground
    this.routineIn -= dt;
    if (this.routineIn > 0) return;
    this.routineIn = ROUTINE_PERIOD;
    runRoutines(this.g.mobs, this.g.timeOfDay, this.columnAt, SURFACE.WATER);
    tendVillages(g, this.memory, this.worldDay());
    this.life?.tick(); // beds and meals (alive/life.js)
    this.graves.update(this.memory, g.world, g.player.body);
  }

  /** Command. Notes the newest loud sound (alive/reactions.js hearing bus) that reached the player's spot, and the birds' share now. */
  hearLoud(mobs, p) {
    for (const e of mobs.hearing.events) {
      if (e.t <= this.heardT) continue;
      this.heardT = e.t;
      const dx = e.x - p.x, dy = e.y - p.y, dz = e.z - p.z;
      if (dx * dx + dy * dy + dz * dz <= e.radius * e.radius) this.loudAt = e.t;
    }
    this.birdShare = birdShare(mobs.time - this.loudAt);
  }

  /** Query. World days since the world began: the calendar day (finds/index.js `day`, saved) plus the time of day. */
  worldDay() { return (this.g.finds?.day ?? 0) + this.g.timeOfDay; }

  /** Command. A creature died: a herding animal counts in its region's hunt; a village gnome's death is remembered at its spawn point, with its name, for its grave (alive/villages.js). */
  died(m) {
    this.g.shops.folk.onDeath(m); // the nest jobs of the cave folk count it; a killed person of a camp costs standing there (deep/folk/runtime.js)
    this.g.shops.civic.onDeath(m); // bounties of the notice board count it; a killed villager costs standing (shops/civic.js)
    this.herds.died(m, this.memory.regions, this.worldDay()); // a hunted region spawns fewer for a few days (alive/herds.js)
    if (!m.spawnKey) return;
    const b = m.body;
    this.memory.record("killed", m.spawnKey, this.worldDay(), {at: [Math.round(b.x), Math.round(b.y), Math.round(b.z)], what: m.kind, name: m.gnomeName ?? null, healed: false, grave: false});
  }

  /** Command. Takes this world's drawings out of the scene (a new world is starting). */
  dispose() { this.graves.dispose(); this.jobs.dispose(); this.life?.dispose(); }

  /** Query. The save field. */
  toJSON() { return this.memory.toJSON(); }
}
