/**
 * The creature of the Ash Plains: the ash wraith (owner msg 301). A tall thin shape in a grey rag, floating a hand over the ground, with two cold eyes under its hood.
 *
 *  - It drifts about while it has not seen you. Within `sight` blocks of you it wails once (the tell that it has seen you) and floats toward you at `speed`.
 *  - Within `reach` it winds up for `tell` seconds (the rag lifts, the eyes flare), then touches: damage and a knock back, tag "ash_wraith". Then it pulls back for `rest` seconds.
 *  - It keeps away from light: when the light at you (a carried lamp counts) or at the wraith is `shyLight` or more, it backs off to `keep` blocks and never strikes. A torch keeps one off.
 *  - It never passes through you (bodies do not overlap, contact.js) and does not pass through walls. Health is low: three sword hits.
 * Sounds: ug_wraith_wail, ug_wraith_touch, ug_wraith_end (sounds_ash.js).
 */
import {blk, limb, deco, tail, pair, entry, go, warn, say, steer, drive, wander, hover, touching, hurtPlayer, power, glowLevel} from "../kit.js";
import {lightAtPoint} from "./nests.js";

/**
 * The wraith's numbers. `sight`: it sees you from this far (blocks, horizontal). `speed`: its float toward you; `stroll`: its drift when it has not seen you; `roam`: how far it drifts from home.
 * `height`: blocks over your feet it floats at. `reach`: it winds up when you are this near; `tell`: the wind-up (seconds); `damage`, `knock`. `rest`: seconds it pulls back after a touch.
 * `shyLight`: the light level (0-15) at which it is afraid; `keep`: the distance it backs off to in light; `lightEvery`: seconds between two light readings; `wail`: least seconds between two wails.
 */
export const WRAITH = {sight: 24, speed: 2.1, stroll: 0.8, roam: 12, height: 0.5, reach: 1.7, tell: 0.6, damage: 5, knock: 3, rest: 2.5, shyLight: 9, keep: 7, lightEvery: 0.5, wail: 14};

/**
 * Pure function. Whether the wraith is afraid: the light at the player (a carried lamp counts) or at the wraith itself is at least WRAITH.shyLight.
 *
 * @param {{self: number, player: number}} light - light levels, 0 to 15
 * @example wraithShy({self: 2, player: 14}) // true (a torch in your hand)
 * @example wraithShy({self: 0, player: 3}) // false (the dark plain)
 */
export const wraithShy = ({self, player}) => Math.max(self, player) >= WRAITH.shyLight;

const RAG = "#9a9a9e", RAG_DARK = "#6c6c72", RAG_PALE = "#c4c4c8", HOOD = "#3a3a40", EYE = "#bfe8ff";

/**
 * Command. One AI step of the wraith. States: "drift" (wander, nothing seen), "stalk" (floats toward you), "shy" (light: backs off and watches), "tell" (the wind-up), "rest" (pulls back).
 * It reads light twice a second, never every frame.
 *
 * @param {object} a - an AI step (bestiary/kit.js entry) @returns {true}
 */
function wraithAi(a) {
  const {m, dt, toP, mobs} = a, b = m.body, W = WRAITH, p = a.ctx.player, world = mobs.world;
  m.bst.lightT = (m.bst.lightT ?? 0) - dt; m.bst.wailT = (m.bst.wailT ?? 0) - dt;
  if (m.bst.lightT <= 0) { m.bst.lightT = W.lightEvery; m.bst.light = {self: lightAtPoint(world, b.x, b.y + 0.5, b.z), player: Math.max(lightAtPoint(world, p.x, p.y + 1, p.z), a.ctx.lamp ?? 0)}; }
  const shy = m.bst.light ? wraithShy(m.bst.light) : false, seen = a.dist < W.sight && !p.dead, bob = Math.sin(m.age * 1.7 + m.id) * 0.2;
  let fly = p.y + W.height + bob;
  if (m.state === "tell") { a.face(toP); steer(a, toP, 0, {fly: true, face: false}); if (m.timer <= 0) { say(a, "ug_wraith_touch"); if (touching(a, W.reach, 2.2)) hurtPlayer(a, W.damage * power(m), W.knock, "ash_wraith"); go(m, "rest", W.rest); } }
  else if (m.state === "rest") { steer(a, toP + Math.PI, W.speed, {fly: true, face: false}); a.face(toP); if (m.timer <= 0) go(m, "drift", 0.5); }
  else if (seen && shy) { m.state = "shy"; steer(a, a.dist < W.keep ? toP + Math.PI : toP, a.dist < W.keep ? W.speed * 1.4 : 0, {fly: true, face: false}); a.face(toP); }
  else if (seen) {
    if (m.state !== "stalk" && m.bst.wailT <= 0) { say(a, "ug_wraith_wail"); m.bst.wailT = W.wail; }
    m.state = "stalk"; steer(a, toP, W.speed, {fly: true});
    if (touching(a, W.reach, 2.2) && m.cooldown <= 0) { m.cooldown = W.rest; go(m, "tell", W.tell); warn(m, W.tell); }
  } else {
    if (m.state === "shy" || m.state === "stalk") go(m, "drift", 1);
    wander(a, W.roam, W.stroll); fly = b.y + bob * 0.3;
  }
  hover(a, fly, {gain: 1.5, max: 1.5});
  return drive(a, {gravity: 0, jump: 0});
}

const ash_wraith = entry("ash_wraith", {
  def: {name: "Ash Wraith", note: "A thin grey shape in the haze. Light keeps it away.", size: [0.7, 2.0], health: 18, speed: WRAITH.speed, fly: true, hostile: true, danger: 2, cap: 4, weight: 0.5,
    blood: [0.7, 0.7, 0.72], drops: [["bone", 1, 2, 0.5]], snd: {idle: "ug_wraith_wail", hurt: "foe_hurt", die: "ug_wraith_end"}},
  model: () => [
    blk("robe", "root", [0.7, 1.2, 0.45], [0, 1.0, 0], RAG),
    deco("sash", "robe", [0.74, 0.12, 0.49], [0, -0.1, 0], RAG_DARK),
    tail("rag0", "robe", [0.6, 0.5, 0.4], [0, -0.55, 0.02], RAG_DARK), tail("rag1", "rag0", [0.4, 0.5, 0.3], [0, -0.3, 0.05], RAG_PALE),
    blk("head", "robe", [0.5, 0.52, 0.5], [0, 0.85, -0.04], HOOD),
    ...pair("eye", "head", [0.1, 0.07, 0.04], [0.11, 0.02, -0.25], EYE, {glow: true}),
    ...["L", "R"].map((side, i) => limb(`arm${side}`, "robe", [0.14, 0.95, 0.14], [(i ? 1 : -1) * 0.42, 0.5, -0.05], RAG_PALE, {rot: [-0.9, 0, (i ? 1 : -1) * 0.2]})),
  ],
  ai: wraithAi,
  /** Command. Sways the rag, reaches the arms out, and flares the eyes with the wind-up. */
  anim(m, {set}) {
    const tell = m.state === "tell" ? 1 : 0, sway = Math.sin(m.age * 2 + m.id);
    set("rag0", sway * 0.12 + tell * 0.3); set("rag1", Math.sin(m.age * 2.6 + m.id - 1) * 0.2);
    set("armL", -0.9 - tell * 0.6, 0, -0.2 + sway * 0.05); set("armR", -0.9 - tell * 0.6, 0, 0.2 - sway * 0.05);
    glowLevel(m, 1 + tell * 0.9 + (m.state === "stalk" ? 0.3 : 0));
  },
});

export const WRAITH_KINDS = {ash_wraith};
