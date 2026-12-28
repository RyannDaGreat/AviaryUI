/**
 * The Coin-Op Cheese Robot: a machine that stands on the Moon, powered down, with a gold light on its coin slot. It is an enemy plug-in entry for
 * enemies/index.js ({def, model, ai, anim, use}) and a creature of the Moon's spawn pool (creatures.js).
 *
 * The rules, all plain to the player (the Field Guide line and the toasts say them):
 * - Put a Brass Coin in (right click it with a coin): it wakes (a short boot, eyes turn red) and chases you at walking speed, so sprinting outruns it.
 *   Close up it winds a baseball bat over its head (the tell) and swings: modest damage and a knock back.
 * - It is a machine with a battery. After POWER seconds, or when you are more than GIVE_UP blocks away, it loses interest and powers down.
 *   To wake it again it needs another coin.
 * - Feed it a cheese wedge instead (right click with Moon Cheese) and it eats happily, goes green, and leaves you alone until it powers down.
 *   Cheese is its favourite food: it does not need to be hungry, it just cannot hold a grudge while it chews.
 * - Hit it and it is a machine like any other: 24 health, it drops scrap, a coin back now and then, and a cheese wedge now and then.
 *
 * Nothing about it is saved: a robot is part of the Moon's wandering population (a far one is forgotten like any creature), and a woken one that is left
 * behind just powers down.
 */
import {blk, limb, touching, hurtPlayer, say, go, warn, steer, drive, GRAVITY} from "../enemies/kit.js";
import {PLAYER, gravityOf} from "../player.js";
import {CommandError} from "../commands.js";

/** The coin that starts it, and the food that calms it (a cheese wedge: any item whose key says cheese). */
export const COIN = "gnome_coin";
/** Pure function. Whether an item key is cheese. @example isCheese("moon_cheese") // true */
export const isCheese = key => typeof key === "string" && /cheese/.test(key);

/**
 * Walking speed, sight, seconds: of boot, of power (one coin's worth of chasing), of eating, of powering down; blocks: reach of the bat, how far away it gives up;
 * seconds: of the bat's wind-up (the tell), of rest after a swing, of the swing's arc (anim only); damage points, knock in blocks per second.
 */
export const BOT = {speed: PLAYER.walk, boot: 1.4, power: 16, fed: 9, down: 1.6, reach: 1.9, giveUp: 28, wind: 0.6, rest: 1.5, arc: 0.22, damage: 3, knock: 8, step: 1, useRange: 4};
/** The states in which it is awake (anything else, such as the creature's starting "idle", is powered down). */
const AWAKE = new Set(["boot", "chase", "wind", "fed", "off"]);

/** Pure function. Whether a robot in this state is powered up (not "down"). @example awake("chase") // true; awake("idle") // false */
export const awake = state => AWAKE.has(state);

/**
 * Pure function. What a right click with an item does to a robot.
 *
 * @param {string} state - the robot's state
 * @param {string|undefined} held - the item key in hand
 * @returns {"coin"|"feed"|"hungry"|"busy"|null} "coin": it wakes; "feed": it eats and calms; "hungry": cheese offered to a sleeping robot (it needs a coin first); "busy": a coin offered to one that is already awake; null: nothing to do
 *
 * @example useResult("idle", "gnome_coin") // "coin"
 * @example useResult("chase", "moon_cheese") // "feed"
 * @example useResult("idle", "moon_cheese") // "hungry"
 * @example useResult("chase", "gnome_coin") // "busy"
 * @example useResult("chase", undefined) // null
 */
export function useResult(state, held) {
  if (held === COIN) return awake(state) ? "busy" : "coin";
  if (isCheese(held)) return state === "boot" || state === "chase" || state === "wind" ? "feed" : state === "fed" ? "busy" : awake(state) ? null : "hungry";
  return null;
}

/** Blocks ahead of the player where `/cheeserobot` stands a robot. */
const ROBOT_AHEAD = 6;

/**
 * Command. The `/cheeserobot` chat command: stands a powered down robot ROBOT_AHEAD blocks ahead of the player (for testing; robots also wander in by themselves).
 * @param {object} game
 * @returns {string} what to tell the player
 */
export function spawnRobot(game) {
  const t = game.world.terrain;
  if (!t?.cube || t.cube.atmosphere) throw new CommandError("The robots live on the Moon. Go there first.");
  const b = game.player.body, yaw = game.player.yaw, x = b.x - Math.sin(yaw) * ROBOT_AHEAD, z = b.z - Math.cos(yaw) * ROBOT_AHEAD;
  game.mobs.spawn("cheesebot", x, game.world.topY(Math.floor(x), Math.floor(z)) + 1, z);
  return "A Coin-Op Cheese Robot stands ahead, powered down. A Brass Coin wakes it. Moon Cheese calms it.";
}

/** Colours: cheese yellow and its holes, steel, the bat's wood and grip, and the lamps (red awake, green when fed, gold at the coin slot). */
const CHEESE = "#e9c64d", HOLE = "#b8942e", STEEL = "#9aa0aa", STEEL_DARK = "#5a606a", BAT = "#c89a5a", GRIP = "#3a2a1a", DARK = "#1c1c22", LAMP_RED = "#ff4a3a", SHOWN = {solid: "the anim shows and hides the eyes (show(P.eyeL))"}, LAMP_GREEN = "#7aff9a", COIN_GOLD = "#ffd75a";

/** Command. Shows or hides a model part (the lamps). */
const show = (part, on) => { if (part) part.visible = on; };

export const cheesebot = {
  def: {name: "Coin-Op Cheese Robot", size: [0.9, 1.9], health: 24, speed: BOT.speed, hostile: false, cap: 1, blood: [0.8, 0.75, 0.4],
    drops: [["iron_lump", 1, 2, 0.9], ["gnome_coin", 1, 1, 0.4], ["moon_cheese", 1, 1, 0.4]], snd: {idle: "moon_hum", hurt: "moon_thump", die: "moon_crack"},
    note: "A coin wakes it and it swings a bat. Cheese calms it."},
  model: () => [
    blk("body", "root", [0.8, 0.9, 0.6], [0, 1.05, 0], CHEESE),
    blk("hole1", "body", [0.18, 0.18, 0.02], [-0.2, -0.12, -0.31], HOLE), blk("hole2", "body", [0.12, 0.12, 0.02], [0.2, -0.28, -0.31], HOLE), blk("hole3", "body", [0.1, 0.1, 0.02], [0.18, 0.02, -0.31], HOLE),
    blk("slot", "body", [0.34, 0.07, 0.03], [0, 0.26, -0.31], DARK), blk("slotGlow", "body", [0.28, 0.025, 0.035], [0, 0.26, -0.32], COIN_GOLD, {glow: true}),
    blk("head", "body", [0.6, 0.45, 0.5], [0, 0.72, 0], STEEL),
    blk("eyeL", "head", [0.16, 0.12, 0.03], [-0.15, 0.03, -0.26], DARK, SHOWN), blk("eyeR", "head", [0.16, 0.12, 0.03], [0.15, 0.03, -0.26], DARK, SHOWN),
    blk("lampL", "head", [0.12, 0.09, 0.035], [-0.15, 0.03, -0.27], LAMP_RED, {glow: true}), blk("lampR", "head", [0.12, 0.09, 0.035], [0.15, 0.03, -0.27], LAMP_RED, {glow: true}),
    blk("lampG", "head", [0.3, 0.05, 0.035], [0, 0.03, -0.27], LAMP_GREEN, {glow: true}),
    blk("mouth", "head", [0.3, 0.05, 0.03], [0, -0.13, -0.26], STEEL_DARK),
    blk("mast", "head", [0.05, 0.3, 0.05], [0.18, 0.37, 0], STEEL_DARK), blk("bulb", "mast", [0.1, 0.1, 0.1], [0, 0.18, 0], COIN_GOLD, {glow: true}),
    blk("wedge", "head", [0.3, 0.12, 0.26], [-0.1, 0.28, 0.04], CHEESE), blk("wedgeHole", "wedge", [0.08, 0.05, 0.04], [0.06, 0.03, -0.12], HOLE),
    limb("armL", "body", [0.16, 0.62, 0.16], [-0.5, 0.35, 0], STEEL_DARK),
    limb("armR", "body", [0.16, 0.62, 0.16], [0.5, 0.35, 0], STEEL_DARK),
    blk("grip", "armR", [0.1, 0.28, 0.1], [0, -0.66, -0.02], GRIP), blk("bat", "armR", [0.15, 0.72, 0.15], [0, -1.14, -0.02], BAT),
    limb("legL", "root", [0.24, 0.62, 0.26], [-0.2, 0.62, 0], STEEL_DARK), blk("footL", "legL", [0.28, 0.1, 0.4], [0, -0.58, -0.06], DARK),
    limb("legR", "root", [0.24, 0.62, 0.26], [0.2, 0.62, 0], STEEL_DARK), blk("footR", "legR", [0.28, 0.1, 0.4], [0, -0.58, -0.06], DARK),
  ],

  /**
   * Command. A right click with an item: a coin wakes it, cheese calms it (see the rules at the top of the file). Called by mobs.js `interact`.
   * @returns {boolean} whether the click was used (a toast tells the player what happened, or what it wants)
   */
  use(mobs, m, held) {
    const what = useResult(m.state, held), b = m.body, h = mobs.hooks;
    if (!what) return false;
    if (what === "coin") { h.consumeHeld(); go(m, "boot", BOT.boot); m.left = BOT.power; h.sound("cheesebot_coin", b.x, b.y + 1, b.z); h.say("The robot whirs awake and its eyes turn red. Run, or feed it cheese."); }
    else if (what === "feed") { h.consumeHeld(); go(m, "fed", BOT.fed); h.sound("cheesebot_happy", b.x, b.y + 1, b.z); h.particles.burst([b.x, b.y + b.h + 0.2, b.z], [1, 0.9, 0.35], 14, 1.4, 0.1, 1, -1.5); h.say("The robot munches the cheese, glows green and calms down."); }
    else if (what === "hungry") h.say("Not yet. The robot is powered down: it wants a coin first.");
    else h.say(m.state === "fed" ? "The robot is busy chewing." : "The robot is already awake.");
    return true;
  },

  ai(a) {
    const {m, dt, toP} = a, T = BOT;
    m.cooldown = Math.max(0, m.cooldown ?? 0);
    const fall = () => drive(a, {gravity: GRAVITY * gravityOf(a.mobs.world), jump: 0, step: T.step});
    if (!awake(m.state)) { steer(a, m.dir, 0); return fall(); } // powered down: it stands where it is
    if (m.state === "boot") { a.face(toP); steer(a, toP, 0); if (m.timer <= 0) go(m, "chase", 0); return fall(); }
    if (m.state === "fed") { a.face(toP); steer(a, toP, 0); if (m.timer <= 0) go(m, "off", T.down); return fall(); }
    if (m.state === "off") { steer(a, toP, 0); if (m.timer <= 0) { go(m, "idle", 1); a.mobs.hooks.sound("cheesebot_down", m.body.x, m.body.y + 1, m.body.z); } return fall(); }
    m.left -= dt;
    if (m.left <= 0 || a.dist > T.giveUp || a.ctx.player.dead) { go(m, "off", T.down); return fall(); } // out of battery, or the player is far away: it loses interest
    if (m.state === "wind") {
      steer(a, toP, 0); a.face(toP);
      if (m.timer <= 0) {
        if (touching(a, T.reach + 0.5, 1.8)) { hurtPlayer(a, T.damage, T.knock, "cheesebot"); say(a, "moon_thump", 1); }
        say(a, "cheesebot_swing", 0.9);
        m.swungAt = m.age; m.cooldown = T.rest; go(m, "chase", 0);
      }
      return fall();
    }
    steer(a, toP, T.speed); // chasing, at the player's walking speed
    if (touching(a, T.reach, 1.8) && m.cooldown <= 0) { go(m, "wind", T.wind); warn(m, T.wind); say(a, "cheesebot_boot", 0.6); }
    a.idleSound(6);
    return fall();
  },

  anim(m, {set, swing, P}) {
    const on = awake(m.state) && m.state !== "off", fed = m.state === "fed", down = !awake(m.state) || m.state === "off";
    show(P.lampL, on && !fed); show(P.lampR, on && !fed); show(P.lampG, fed); show(P.eyeL, !on || fed); show(P.eyeR, !on || fed);
    show(P.slotGlow, down); // gold at the coin slot while it waits for a coin
    show(P.bulb, !down);
    const u = m.swungAt === undefined ? 1 : (m.age - m.swungAt) / BOT.arc, striking = u >= 0 && u < 1;
    const arm = m.state === "wind" ? -2.5 + Math.sin(m.age * 40) * 0.04 : striking ? -2.5 + 3.1 * u : down ? 0.1 : 0.2 - swing * 0.4;
    set("armR", arm, 0, 0); set("armL", down ? 0.05 : swing * 0.5, 0, 0);
    set("legL", down ? 0 : swing * 0.7); set("legR", down ? 0 : -swing * 0.7);
    set("head", down && m.state !== "off" ? 0.28 : fed ? Math.sin(m.age * 5) * 0.08 : 0, 0, 0);
  },
};
