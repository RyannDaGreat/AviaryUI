/**
 * Giant Trilobite (the Fossil Gallery's own monster): a shell the size of a wheel that crawls round the dig site. It sees you at a distance, then curls (the tell,
 * with a dry scrape), and rolls at you in a straight line as fast as a sprint. A hit while it rolls hurts and knocks you back. When the roll ends (it hit you, hit a wall, or
 * ran out of steam) it lies uncurled and dizzy for a few seconds: that is when it is soft. So the fight is: step aside from the roll, then cut it while it wobbles.
 *
 *  - curled (tell and roll): it takes only TRILO.curled of a blow, the shell turns it away;
 *  - dizzy: it takes TRILO.soft times a blow;
 *  - the roll cannot turn: it goes where you stood when the tell ended.
 *
 * Cheap AI: one distance per frame, no block reads.
 */
import {blk, deco, pair, entry, go, warn, say, steer, drive, wander, touching, hurtPlayer, power} from "../kit.js";

/**
 * Distances in blocks, times in seconds. `sight`: how far it notices you; `tell`: the curl before the roll; `roll`: the longest roll; `speed`: roll speed; `damage` and `knock`: the hit;
 * `dizzy`: how long it lies soft after a roll; `calm`: pause after the dizzy spell before it may roll again; `curled`: share of a blow taken while curled; `soft`: multiple of a blow taken while dizzy;
 * `walk`: its crawl; `roam`: how far from home it crawls.
 */
export const TRILO = {sight: 11, tell: 0.65, roll: 1.6, speed: 9.5, damage: 5, knock: 9, dizzy: 2.8, calm: 1.5, curled: 0.2, soft: 2, walk: 0.9, roam: 7};
/** The roll turns the shell this fast (radians per second), and the curl folds head and tail this far (radians). */
const SPIN = 16, FOLD = 1.25;

const SHELL = "#6f6657", RIDGE = "#857a66", GROOVE = "#4f4838", HEAD = "#7a705c", TAIL = "#625a48", FOOT = "#4a4232", EYE = "#e8c860";

/** Pure function. The share of a blow a trilobite takes in a state. @example blowShare("roll") // 0.2 @example blowShare("dizzy") // 2 @example blowShare("walk") // 1 */
export const blowShare = state => state === "tell" || state === "roll" ? TRILO.curled : state === "dizzy" ? TRILO.soft : 1;

/**
 * Command. One step of the trilobite. States: "idle" and "walk" (crawls), "tell" (curls, faces you), "roll" (straight line at the heading fixed at the end of the tell), "dizzy" (lies soft), "calm" (crawls, no roll yet).
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 */
function trilobiteAi(a) {
  const {m, dist, toP} = a, b = m.body, S = m.bst, T = TRILO, p = a.ctx.player;
  if (m.state === "tell") {
    steer(a, 0, 0, {face: false}); a.face(toP);
    if (m.timer <= 0) { S.dir = toP; S.hit = false; go(m, "roll", T.roll); say(a, "ug_trilo_roll", 0.9); }
  } else if (m.state === "roll") {
    steer(a, S.dir, T.speed);
    if (!S.hit && touching(a, b.w / 2 + 0.2, 1.4)) { S.hit = true; hurtPlayer(a, T.damage * power(m), T.knock, "giant_trilobite"); say(a, "foe_lunge", 0.7); }
    if (S.hit || b.hitWall || m.timer <= 0) go(m, "dizzy", T.dizzy);
  } else if (m.state === "dizzy") {
    steer(a, 0, 0, {face: false});
    if (m.timer <= 0) go(m, "calm", T.calm);
  } else {
    if (m.state === "calm" && m.timer <= 0) m.state = "walk";
    if (m.state !== "calm" && dist < T.sight && !p.dead && Math.abs(p.y - b.y) < 3) { go(m, "tell", T.tell); warn(m, T.tell); say(a, "ug_trilo_curl"); }
    else wander(a, T.roam, T.walk);
  }
  return drive(a, {jump: 0});
}

const giant_trilobite = entry("giant_trilobite", {
  def: {name: "Giant Trilobite", note: "Wheel-sized shell. It curls and rolls at you. Hit it when dizzy.", size: [1.3, 0.75], health: 26, speed: TRILO.walk, hostile: true, danger: 1, cap: 3,
    herd: [1, 1], weight: 0.9, blood: [0.42, 0.4, 0.3], drops: [["fossil_bone", 1, 2, 0.5], ["ammonite_shell", 1, 1, 0.45], ["snail_shell", 1, 2, 0.3]], snd: {idle: "ug_trilo_curl", hurt: "ug_bone_hit", die: "ug_bone_clatter"}},
  model: () => [
    blk("shell", "root", [1.1, 0.5, 0.9], [0, 0.4, 0], SHELL),
    deco("lobe", "shell", [0.34, 0.12, 0.9], [0, 0.3, 0], RIDGE),
    deco("ring0", "shell", [1.16, 0.08, 0.08], [0, 0.22, -0.26], GROOVE), deco("ring1", "shell", [1.16, 0.08, 0.08], [0, 0.22, 0], GROOVE), deco("ring2", "shell", [1.16, 0.08, 0.08], [0, 0.22, 0.26], GROOVE),
    ...pair("foot", "shell", [0.1, 0.14, 0.7], [0.5, -0.3, 0], FOOT),
    blk("head", "shell", [1.0, 0.42, 0.5], [0, -0.04, -0.68], HEAD),
    deco("brow", "head", [0.5, 0.14, 0.3], [0, 0.26, 0.02], RIDGE),
    ...pair("eye", "head", [0.14, 0.18, 0.14], [0.36, 0.24, -0.08], EYE, {glow: true}),
    blk("tail", "shell", [0.8, 0.34, 0.5], [0, -0.08, 0.68], TAIL),
    deco("spike", "tail", [0.14, 0.14, 0.3], [0, 0.04, 0.32], RIDGE),
  ],
  ai: trilobiteAi,
  /** A curled trilobite takes TRILO.curled of a blow, a dizzy one TRILO.soft times a blow. */
  hurt: (m, amount) => amount * blowShare(m.state),
  /** Command. Curled: head and tail folded under, the shell shakes in the tell and spins in the roll. Dizzy: the shell sways and the head droops. */
  anim(m, {set, swing}) {
    const s = m.state, curled = s === "tell" || s === "roll";
    set("head", curled ? FOLD : s === "dizzy" ? 0.5 : swing * 0.1, 0, 0);
    set("tail", curled ? -FOLD : 0, 0, 0);
    set("shell", s === "roll" ? m.age * SPIN : 0, 0, s === "tell" ? Math.sin(m.age * 60) * 0.12 : s === "dizzy" ? Math.sin(m.age * 4) * 0.25 : 0);
  },
});

export const FOSSIL_KINDS = {giant_trilobite};
