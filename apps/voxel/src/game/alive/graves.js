/**
 * The hats on village graves (living-world plan E2): a small red gnome hat on each grave post (alive/villages.js) near the player, for as
 * long as the post stands. Graves are "grave" deeds in the world's memory (place "x,y,z" of the post), so they come back after a reload.
 */
import {cellLightAt} from "../shaders/mob.js";
import * as THREE from "three";
import {ID} from "../blocks.js";
import {part} from "../animals.js";
import {buildFigure} from "../finds/figures.js";

/** Graves within this many blocks of the player show their hat. */
const HAT_RADIUS = 64;
/** The post (a stone wall block, fence shaped) is this tall; the hat sits on it. */
const POST_TOP = 1;
/** The Gnome Hat item's colours (items.js icon). */
const HAT_RED = "#d85a5a", BRIM_WHITE = "#f2f2ee";

/** Query. The parts of a gnome hat lying on a post (a white brim, a red cone of three boxes, tipped a little); y = 0 is the post top. */
const hatParts = () => [
  part("brim", "root", [0.42, 0.06, 0.42], [0, 0, 0], [0, 0.03, 0], BRIM_WHITE),
  part("cone1", "brim", [0.3, 0.14, 0.3], [0, 0.03, 0], [0, 0.07, 0], HAT_RED),
  part("cone2", "cone1", [0.2, 0.14, 0.2], [0, 0.14, 0], [0, 0.07, 0], HAT_RED, {rot: [0.25, 0, 0]}),
  part("cone3", "cone2", [0.1, 0.12, 0.1], [0, 0.14, 0.02], [0, 0.06, 0], HAT_RED),
];

/**
 * Pure function. The post position of a grave deed's place.
 * @param {string} place - "x,y,z" @returns {number[]}
 * @example gravePos("4,65,-7") // [4, 65, -7]
 */
export const gravePos = place => place.split(",").map(Number);

export class Graves {
  /** @param {THREE.Scene} scene */
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.hats = new Map(); // place -> hat group
  }

  /**
   * Command. Once a second: a hat on every standing grave post near the player, none elsewhere, lit like the creatures there.
   * @param {import("./memory.js").Memory} memory @param {object} world @param {{x: number, z: number}} player
   */
  update(memory, world, player) {
    const keep = new Set();
    for (const d of memory.deedsOf("grave")) {
      const [x, y, z] = gravePos(d.place);
      if (Math.hypot(x + 0.5 - player.x, z + 0.5 - player.z) > HAT_RADIUS || world.getBlock(x, y, z) !== ID.stone_wall) continue;
      keep.add(d.place);
      if (!this.hats.has(d.place)) this.hats.set(d.place, this.hat(x, y, z));
      cellLightAt(this.hats.get(d.place).lit, world, x, y + POST_TOP, z);
    }
    for (const [place, hat] of this.hats) if (!keep.has(place)) this.drop(place, hat);
  }

  /** Command. A hat figure on the post at (x, y, z), added to the group. */
  hat(x, y, z) {
    const fig = buildFigure(hatParts());
    fig.group.position.set(x + 0.5, y + POST_TOP, z + 0.5);
    this.group.add(fig.group);
    return fig;
  }

  /** Command. Takes a hat away and frees its materials. */
  drop(place, fig) {
    this.group.remove(fig.group); fig.lit.dispose(); fig.bright.dispose();
    fig.group.traverse(o => o.geometry?.dispose());
    this.hats.delete(place);
  }

  /** Command. Removes every hat (the world is closing). */
  dispose() { for (const [place, fig] of this.hats) this.drop(place, fig); this.group.removeFromParent(); }
}
