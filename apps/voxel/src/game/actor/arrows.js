/**
 * The arrows a villager looses. They fly with the player's own flight (military/arrowflight.js flyFrame: gravity, short steps, stopped by the first block or creature),
 * hit with the player's blow (blowDamage, knockOf, STAGGER) through the creature's own hurt path (`mobs.hurt`), and are REAL items all the way: the arrow leaves the
 * pack when it is loosed, flies, and lands as a drop (in a wall, at the creature's feet, or where its flight ran out) to be picked up again. No arrow is made or lost.
 * (The player's spent arrow is a real drop too, one rule for both: military/guns.js landArrow; before, it vanished: not approved by the owner.)
 */
import {ITEM} from "../items.js";
import {newStack} from "../inventory.js";
import {STAGGER, ARROW_AT_FEET, landingPoint, flyFrame, blowDamage, knockOf} from "../military/arrowflight.js";
export {landingPoint}; // the tests of the actor's bow read it here

export class Arrows {
  /**
   * @param {object} realm - an actor realm with `mobs` ({rayHit, hurt}), `rayShot(origin, dir, len)`, `drops`, and optionally `fx` and `arrowView` ({add(p), move(p), remove(p)} for the picture)
   */
  constructor(realm) {
    this.realm = realm;
    /** The arrows in the air: {key, gun, ammo, spec, pos, vel, age, by}. */
    this.flying = [];
  }

  /**
   * Command. Looses an arrow: it is in the air from now on and moves with `update`.
   *
   * @param {{key: string, gun: object, ammo: object, muzzle: number[], dir: number[], by?: object}} shot - key: the arrow item; gun: the bow's GUNS entry; ammo: its AMMO entry; muzzle: where it starts; dir: unit direction; by: who loosed it
   * @returns {object} the arrow in flight
   */
  launch({key, gun, ammo, muzzle, dir, by = null}) {
    const p = {key, gun, ammo, spec: gun.proj, pos: [...muzzle], vel: dir.map(v => v * gun.proj.speed), age: 0, by};
    this.flying.push(p);
    this.realm.arrowView?.add(p);
    return p;
  }

  /** Command. Moves every arrow through dt seconds; the ones that struck or ran out of flight land as drops. */
  update(dt) {
    for (const p of [...this.flying]) {
      p.age += dt;
      p.from = [...p.pos];
      let face = null, hitMob = null;
      const done = flyFrame(p, dt, {rayShot: (o, d, l) => this.realm.rayShot(o, d, l), rayHit: (o, d, l) => this.realm.mobs.rayHit(o, d, l)}, {
        onMob: (q, hit) => { hitMob = hit.mob; this.strike(q, hit.mob); return true; },
        onBlock: (q, block) => { face = block; return true; },
      });
      if (done || p.age > p.spec.life) this.land(p, hitMob ? hitMob.body : null, face);
      else this.realm.arrowView?.move(p);
    }
  }

  /** Command. An arrow reaches a creature: the player's damage for its distance and where it hit, the knockback, the stagger, through the creature's own hurt path. */
  strike(p, mob) {
    const {damage, head} = blowDamage(p.gun, p.ammo, p.age * p.spec.speed, p.pos, mob.body);
    mob.byPerson = true; // a person's kill of game lies as a carcass to be butchered (carcass.js)
    mob.hitHead = head; // read by a soldier's armour (front/plates.js): a head hit goes past the plate
    this.realm.mobs.hurt(mob, damage, p.from[0], p.from[2], knockOf(damage));
    mob.hitHead = false;
    mob.cooldown = Math.max(mob.cooldown, STAGGER);
    this.realm.fx?.({name: "arrow_hit", x: p.pos[0], y: p.pos[1], z: p.pos[2], mob});
  }

  /** Command. An arrow comes down: it stops flying and lies as a drop where it is (at a creature's feet when it hit one; out of the wall's face when it stuck). */
  land(p, body, face) {
    this.flying.splice(this.flying.indexOf(p), 1);
    this.realm.arrowView?.remove(p);
    const at = body ? [body.x, body.y + ARROW_AT_FEET, body.z] : landingPoint(p.pos, face);
    this.realm.drops.spawn(newStack(ITEM[p.key], 1), at, [0, 0, 0]);
    p.landed = at; p.hit = !!body; // hit: it struck a creature (the hunter's record of hits and misses reads it)
  }
}
