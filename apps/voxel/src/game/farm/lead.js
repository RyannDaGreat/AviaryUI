/**
 * Leads: a Lead on an animal takes it for a walk, and a right click on a fence ties every animal you lead to that post. A led animal is held
 * within a few blocks of what holds it (the player, or the post); if the pull gets too long or the post is gone the lead snaps and drops.
 * Animals are pulled by moving their body, so whatever their own AI does, they cannot go farther than the lead allows.
 */
import {moveBody} from "../physics.js";
import {blocks} from "../blocks.js";
import {USES} from "./uses.js";
import {makeRope, stretchRope, dropRope} from "./look.js";
import {nameOf} from "./care.js";

/** Blocks a led animal may be from what holds it before it is pulled (slack), and how far before the lead snaps: held by the player, held by a post. */
const SLACK = 4, SNAP_PLAYER = 14, SNAP_POST = 9;
/** Fastest the lead pulls an animal (blocks per second), and the highest ledge it is pulled up. */
const PULL_SPEED = 9, PULL_STEP = 1.05;
/** Where the rope ends: at the animal's neck (share of its height), and in the player's hand (blocks down from the eye, and to the side of the view). */
const NECK_SHARE = 0.75, HAND_DROP = 0.55, HAND_SIDE = 0.3;
/** Where the rope ends on a post: how high in the block (blocks). */
const POST_HEIGHT = 0.8;
/** What the player is told when a lead breaks. */
const SNAP_MESSAGE = "The lead snapped";

/** Query. Whether a block is something a lead ties to: a fence, wall or rail post. */
export const isPost = id => id > 0 && blocks[id].shape === "fence";

/** Query. The point a led animal is held by: [x, y, z] of the player's hand or the post's top. */
function anchorOf(farm, m) {
  if (m.lead.to === "post") return [m.lead.x + 0.5, m.lead.y + POST_HEIGHT, m.lead.z + 0.5];
  const p = farm.g.player, eye = p.eye, side = [Math.cos(p.yaw) * HAND_SIDE, Math.sin(p.yaw) * -HAND_SIDE];
  return [eye[0] + side[0], eye[1] - HAND_DROP, eye[2] + side[1]];
}

/**
 * Command. A Lead on an animal that can be led.
 *
 * @param {object} farm @param {object} m
 * @param {{key: string}|undefined} held
 * @returns {boolean} whether the click was used
 */
export function leadOn(farm, m, held) {
  const g = farm.g;
  if (held?.key !== "lead" || !USES[m.kind]?.lead) return false;
  if (m.lead) { detach(farm, m); return true; } // a Lead on an animal that is led takes it off again
  g.mobs.hooks.consumeHeld();
  attach(farm, m, {to: "player"});
  g.sound("farm_lead", m.body.x, m.body.y + 0.6, m.body.z);
  g.say(`${nameOf(m)} is on a lead. Right click a fence to tie it`);
  return true;
}

/** Command. Puts an animal on a lead held by `to` ({to: "player"} or {to: "post", x, y, z}); it is yours from now on. */
export function attach(farm, m, to) {
  m.lead = to; farm.own(m);
  farm.led.add(m);
  m.leadRope ??= makeRope(farm.g.renderer.scene);
}

/** Command. Takes an animal off its lead; the lead drops. `message` is what the player is told (null: nothing). */
export function detach(farm, m, message = `${nameOf(m)} is off its lead`) {
  const g = farm.g;
  if (!m.lead) return;
  m.lead = null; farm.led.delete(m);
  if (m.leadRope) { dropRope(m.leadRope); m.leadRope = null; }
  g.drop("lead", 1, m.body.x, m.body.y + 0.5, m.body.z);
  if (message) g.say(message);
}

/**
 * Command. An empty hand (or anything that has no other use here) on a led animal takes the lead off.
 *
 * @returns {boolean} whether the click was used
 */
export function unlead(farm, m) {
  if (!m.lead) return false;
  detach(farm, m);
  return true;
}

/**
 * Command. A right click on a block: a fence ties every animal the player leads to it.
 *
 * @param {object} farm
 * @param {{x: number, y: number, z: number, id: number}} t - the block aimed at
 * @returns {boolean} whether the click was used
 */
export function tieAt(farm, t) {
  if (!isPost(t.id)) return false;
  const tied = [...farm.led].filter(m => m.lead.to === "player");
  if (!tied.length) return false;
  for (const m of tied) m.lead = {to: "post", x: t.x, y: t.y, z: t.z};
  farm.g.sound("farm_lead", t.x + 0.5, t.y + 0.5, t.z + 0.5);
  farm.g.say(tied.length === 1 ? `${nameOf(tied[0])} is tied to the fence` : `${tied.length} animals are tied to the fence`);
  return true;
}

/**
 * Command. One frame of every lead: pulls animals that strayed beyond the slack, snaps leads that are stretched too far or whose post is gone, and
 * draws the ropes.
 *
 * @param {object} farm
 * @param {number} dt - seconds
 */
export function pullLeads(farm, dt) {
  const g = farm.g;
  for (const m of [...farm.led]) {
    if (m.removed) { farm.led.delete(m); continue; }
    if (m.lead.to === "post" && !isPost(g.world.getBlock(m.lead.x, m.lead.y, m.lead.z))) { detach(farm, m, SNAP_MESSAGE); continue; }
    const anchor = anchorOf(farm, m), b = m.body, dx = anchor[0] - b.x, dz = anchor[2] - b.z, d = Math.hypot(dx, dz);
    if (d > (m.lead.to === "post" ? SNAP_POST : SNAP_PLAYER)) { detach(farm, m, SNAP_MESSAGE); continue; }
    if (d > SLACK && !m.ridden) {
      const move = Math.min(d - SLACK, PULL_SPEED * dt) / d;
      moveBody(g.world, b, dx * move, 0, dz * move, {step: PULL_STEP});
    }
    stretchRope(m.leadRope, anchor, [b.x, b.y + b.h * NECK_SHARE, b.z]);
  }
}
