/**
 * The larder at play time: seeds and roots go into tilled soil, Fertilizer brings a seedling or crop on a stage, the Watering Can wets a patch of
 * soil (crops on wet soil grow twice as fast), a placed Cake is eaten slice by slice, and the Gilded Apple heals.
 * Crops themselves grow in sim.js (blocks with `ripens`); nothing here runs per frame, so there is no `update`.
 */
import {blocks, ID} from "../../blocks.js";
import {foodKind} from "../../sfx/bodykinds.js";
import {PLAYER} from "../../player.js";
import {saturationOf, saturationOfFood} from "../../saturation.js";
import {SOIL_KEYS, WATER_RADIUS, SLICE_HUNGER, canPlantOn, roomForSeed, isGrowing, wateredPatch, afterBite, healed, ripenDelay} from "./rules.js";

/** A hunger bar this full refuses more food (interact.js `eat` says "Not hungry" from here). */
const HUNGER_FULL = 19.5;
/** Particles: water droplets from the can (rgb, count, speed, size, life, gravity), and the green puff of fertilizer. */
const DROPS = {rgb: [0.45, 0.7, 0.95], count: 12, speed: 1.4, size: 0.05, life: 0.5, gravity: 6};
const PUFF = {rgb: [0.45, 0.8, 0.35], count: 10, speed: 1.1, size: 0.07, life: 0.7, gravity: -1};

export class Larder {
  /** @param {object} game - needs player, world, sim, inventory, hand, particles, sound(), say() */
  constructor(game) { this.g = game; }

  /**
   * Command. Right click with the aimed block and the item in hand. Returns true when the larder handled it.
   *
   * @param {{x: number, y: number, z: number, id: number}|null} t - the block aimed at
   * @param {object|null} held - item definition in hand
   */
  use(t, held) {
    const g = this.g;
    if (t && blocks[t.id].slices && !(g.player.sneaking && held?.kind === "block")) return this.bite(t);
    if (!held) return false;
    if (held.crop) return this.plant(t, held);
    switch (held.key) {
      case "fertilizer": return this.fertilize(t);
      case "watering_can": return this.water(t);
      case "gilded_apple": return this.eatGilded(held);
      default: return false;
    }
  }

  /** Command. Takes one item of the held stack (survival only). */
  spend() {
    const g = this.g;
    if (g.player.mode === "survival") g.inventory.takeOne(g.inventory.selected);
  }

  /** Command. One bite of the cake aimed at: two hunger points, and the cake shrinks by a slice (the last bite takes the block). Refuses a full bar. */
  bite(t) {
    const g = this.g, p = g.player;
    if (p.hunger >= HUNGER_FULL && p.mode === "survival") { g.say("Not hungry"); return true; }
    p.feed(SLICE_HUNGER, saturationOf(SLICE_HUNGER));
    const next = afterBite(blocks[t.id].slices);
    g.sim.set(t.x, t.y, t.z, next ? ID[next] : 0);
    g.sound(`eat_${foodKind("cake")}`); g.hand.eatNow();
    return true;
  }

  /** Command. Seeds or a root in hand on crop soil with room above: plants the sprout of `held.crop`. Anything else is not handled (a carrot is then eaten). */
  plant(t, held) {
    if (!t) return false;
    const g = this.g, above = g.world.getBlock(t.x, t.y + 1, t.z);
    if (above < 0 || !canPlantOn(blocks[t.id].key, roomForSeed(above === 0 ? null : blocks[above]))) return false;
    g.hand.swingNow();
    g.sim.set(t.x, t.y + 1, t.z, ID[held.crop]);
    g.sound("seed_sow", t.x + 0.5, t.y + 1, t.z + 0.5);
    this.spend();
    return true;
  }

  /** Command. Fertilizer on a seedling, sapling or crop (or on the soil under one): grows it one stage. Not handled on anything else, so the click goes on to the block. */
  fertilize(t) {
    if (!t) return false;
    const g = this.g;
    let y = t.y;
    if (SOIL_KEYS.includes(blocks[t.id].key)) y++; // aimed at the soil under a crop
    const id = g.world.getBlock(t.x, y, t.z);
    if (id <= 0 || !isGrowing(blocks[id])) return false;
    g.hand.swingNow();
    g.sim.grow(t.x, y, t.z);
    if (g.world.getBlock(t.x, y, t.z) === id) { g.say("It will not grow here"); return true; }
    g.sound("fertilize", t.x + 0.5, y + 0.5, t.z + 0.5);
    g.particles.burst([t.x + 0.5, y + 0.4, t.z + 0.5], PUFF.rgb, PUFF.count, PUFF.speed, PUFF.size, PUFF.life, PUFF.gravity);
    this.spend();
    return true;
  }

  /** Command. The Watering Can on crop soil (or on a crop): wets a patch of soil round it and hurries the crops on it. Unlimited: it never runs dry. */
  water(t) {
    const g = this.g;
    if (!t) return false;
    const soilY = SOIL_KEYS.includes(blocks[t.id].key) ? t.y : t.y - 1; // aimed at a crop: the soil under it
    if (!SOIL_KEYS.includes(blocks[g.world.getBlock(t.x, soilY, t.z)]?.key)) return false;
    g.hand.swingNow();
    const wetted = wateredPatch(WATER_RADIUS).filter(([dx, dz]) => this.wet(t.x + dx, soilY, t.z + dz));
    if (!wetted.length) { g.say("The soil is already wet"); return true; }
    g.sound("can_pour", t.x + 0.5, soilY + 1, t.z + 0.5);
    g.particles.burst([t.x + 0.5, soilY + 1.3, t.z + 0.5], DROPS.rgb, DROPS.count, DROPS.speed, DROPS.size, DROPS.life, DROPS.gravity);
    return true;
  }

  /** Command. Wets one dry soil cell and hurries the crop standing on it (its next stage is queued again at the wet pace). Returns whether the cell was dry soil. */
  wet(x, y, z) {
    const g = this.g;
    if (g.world.getBlock(x, y, z) !== ID.tilled) return false;
    g.sim.set(x, y, z, ID.tilled_wet);
    const cropId = g.world.getBlock(x, y + 1, z), crop = cropId > 0 ? blocks[cropId] : null;
    if (crop?.ripens) g.sim.schedule(x, y + 1, z, ripenDelay(crop, "tilled_wet", Math.random()), "grow");
    return true;
  }

  /** Command. Eats the Gilded Apple: hunger and health. It works on a full hunger bar when hurt, and refuses only when both are full. */
  eatGilded(held) {
    const g = this.g, p = g.player;
    if (p.mode === "survival" && p.hunger >= HUNGER_FULL && p.health >= PLAYER.maxHealth) { g.say("Not hungry"); return true; }
    p.feed(held.hunger, saturationOfFood(held));
    p.health = healed(p.health, held.heal, PLAYER.maxHealth);
    g.sound(`eat_${foodKind(held.key)}`); g.sound("gilded_chime"); g.hand.eatNow();
    this.spend();
    return true;
  }
}
