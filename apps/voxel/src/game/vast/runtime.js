/**
 * The big structures at run time (`game.vast`, loaded on demand by game.js): each structure's runtime (wells and lamps of Undermere, the
 * silo's residents, the starship's crew and beam) plus the shared resident manager.
 *
 * A part runtime has start(spec), stop(), update(dt), use(target, held) -> handled, and optionally wanted() -> residents near the player.
 */
import {Residents, routineAt} from "./residents.js";
import {UndermereRuntime} from "./undermere/runtime.js";
import {SiloRuntime} from "./silo/runtime.js";
import {ShipRuntime} from "./ship/runtime.js";
import {LiminalOverworld} from "../liminal/overworld.js";
import {DungeonRuntime} from "../dungeons/runtime.js";
import {GiantsRuntime} from "../giants/runtime.js";
import {FrontPart} from "../front/part.js";
import {HellRuntime} from "./hell/runtime.js";

export class Vast {
  /** Command. The runtime of a game. */
  constructor(game) {
    this.g = game;
    this.residents = new Residents(game);
    this.parts = [new UndermereRuntime(this), new SiloRuntime(this), new ShipRuntime(this), this.dungeons = new DungeonRuntime(this), new LiminalOverworld(this), new GiantsRuntime(this), this.front = new FrontPart(this), new HellRuntime(this)]; // dungeon traps (dungeons/runtime.js); seams and the field stair mall (liminal/overworld.js)
  }

  /** Command. A world starts (`spec` is the world spec). */
  start(spec) { this.residents.clear(); for (const p of this.parts) p.start(spec); }

  /** Command. The world stops. */
  stop() { for (const p of this.parts) p.stop(); this.residents.clear(); }

  /** Command. One frame: each part, then the residents the parts want near the player (nearest first). */
  update(dt) {
    const g = this.g;
    if (!g.world || g.ages?.id) return;
    for (const p of this.parts) p.update(dt);
    const me = g.player.body, wanted = this.parts.flatMap(p => p.wanted?.() ?? []);
    const spotNow = r => r.path ? r.path(g.timeOfDay) : r.spots[routineAt(r.routine, g.timeOfDay)[0]] ?? r.spots.home; // where its routine has it now (residents.js)
    const far = r => { const s = spotNow(r); return Math.hypot(s[0] - me.x, (s[1] - me.y) * 2, s[2] - me.z); };
    this.residents.update(dt, wanted.map(r => [far(r), r]).sort((a, b) => a[0] - b[0]).map(([, r]) => r));
  }

  /** Command. Right click on a block with `held` (or nothing); true when a part handled it. */
  use(t, held) { return !!t && !this.g.ages?.id && this.parts.some(p => p.use(t, held)); }

  /** Command. Right click on a creature: a resident says a line. True when it was a resident. */
  talk(m) { return this.residents.talk(m); }
}
