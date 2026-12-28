/**
 * The races (owner playtest, msg 267: "more races (orcs, elves)"): two humanoid peoples besides the gnomes, each living only in its own wild place (wild/races.js).
 *
 *   Orc   Heavy, green, tusked, an axe in hand. Lives in an Orc Camp in dry rocky country (mesa, peaks, crater, hollow). Hostile: step into the camp and one shouts (the
 *         tell everyone hears), then the camp fights with the axe, which goes up before it comes down (the same camp watch as bandits, bestiary/outlaws.js `watch`).
 *   Elf   Slim, pointed ears, green and brown clothes, a bow. Lives in an Elf Glade in forest (woods, needle, glade, weald, bloom). Peaceful and shy: it keeps its distance
 *         from you and goes on with its day; hit one (or hit its glade) and it shoots, keeping its distance, for as long as it is angry.
 * Neither spawns from the biome tables: they are met where they live, so they are never a nuisance on the open land or near villages.
 */
import {limb, deco, entry, steer, drive, wander, pair} from "./kit.js";
import {move} from "./schema.js";
import {person, walkPose, watch, shouting, offDuty, melee, skirmish} from "./outlaws.js";

/** Skin colours of the orcs and of the elves (one is picked per creature by its look key). */
const ORC_SKIN = ["#6a8a4a", "#587a3e", "#7a8e56"], ELF_SKIN = ["#f0d8b8", "#e6c9a4", "#d8b890"];
/** Pure function. A look key: the digit picks a skin and a hair colour. @example lookOf("2", ["a", "b", "c"]) // "c" */
const lookOf = (digit, list) => list[+digit % list.length];
/** Near-pure function (uses Math.random). A random look digit. */
const randomDigit = () => String(Math.floor(Math.random() * 10));

/* ---------- orc ---------- */

const ORC_HIT = {reach: 2.0, wind: 0.7, damage: 5, knock: 6, every: 1.4, speed: 3.0, sound: "bst_club_swing"};
const ORC_HAIR = ["#1a1410", "#2a1a10", "#3a2a1a"];
const orc = entry("orc", {
  def: {name: "Orc", note: "Lives in camps in dry, rocky country. Shouts when it spots you, then the whole camp comes with axes.", size: [0.7, 1.9], health: 28, speed: 3.0, cap: 6, danger: 3, hostile: true, leash: 20, blood: [0.45, 0.6, 0.2],
    drops: [["hide", 1, 2, 0.6], ["bone", 1, 2, 0.5], ["gnome_coin", 1, 3, 0.5]], snd: {idle: "mob_orc_idle", hurt: "mob_orc_hurt", die: "mob_orc_die"},
    buddy: {element: "beast", rarity: 3, catch: 0.25, size: "large", moves: [move("axe", "Axe", "beast", 6, "melee"), move("roar", "Roar", "beast", 0, "buff")]}},
  variant: hue => ({hue: hue ?? randomDigit()}),
  model: ({hue}) => [
    ...person({skin: lookOf(hue, ORC_SKIN), hair: lookOf(hue, ORC_HAIR), shirt: "#5a4636", pants: "#3a2e24", boots: "#241c16", belt: "#2a1e14", big: true}),
    ...pair("tusk", "head", [0.06, 0.13, 0.06], [0.1, -0.13, -0.225], "#eee6d0"), // stand out of the face
    deco("brow", "head", [0.42, 0.06, 0.06], [0, 0.1, -0.225], "#2a3a1a"),
    ...pair("pauldron", "body", [0.26, 0.16, 0.34], [0.42, 0.3, 0], "#4a4a52"), deco("chestHide", "body", [0.74, 0.3, 0.44], [0, 0.12, 0], "#7a5a3a"),
    limb("axe", "handR", [0.08, 0.9, 0.08], [0, -0.02, 0], "#6a4a2a"), deco("axeBlade", "axe", [0.07, 0.32, 0.3], [0, -0.38, -0.16], "#9a9aa0"),
  ],
  ai(a) {
    if (!watch(a, "mob_orc_shout")) return offDuty(a);
    if (shouting(a)) return drive(a);
    return melee(a, ORC_HIT);
  },
  anim(m, {set, swing}) {
    const s = m.state;
    walkPose(set, swing, s === "wind" || s === "recover" || s === "shout");
    if (s === "wind") set("armR", 2.7, 0, -0.2); else if (s === "recover") set("armR", 0.6); else if (s === "shout") { set("armR", 2.9, 0, 0.3); set("armL", 2.9, 0, -0.3); }
  },
});

/* ---------- elf ---------- */

/** An elf that has not been hit keeps this many blocks from the player (it steps away at SHY_SPEED); the shot it fires when angry is a bow's: slow wind-up, a bolt. */
const SHY = 9, SHY_SPEED = 2.6, ROAM = 9, STROLL = 1.1;
const BOW = {keep: [8, 14], speed: 2.8, shot: {wind: 0.9, every: 2.0, look: "bolt", speed: 22, damage: 3, gravity: 6, from: 0.9, sound: "bst_sling_loose", windSound: "bst_sling_whirl"}};
const ELF_HAIR = ["#d8c070", "#8a5a2a", "#e8e4d8"];
const elf = entry("elf", {
  def: {name: "Elf", note: "Forest folk. Shy: keeps its distance. Hit one and it shoots back.", size: [0.6, 1.85], health: 14, speed: 2.8, cap: 5, danger: 0, leash: 18, blood: [0.75, 0.2, 0.2],
    drops: [["feather", 1, 2, 0.6], ["gnome_coin", 1, 2, 0.5], ["berries", 1, 3, 0.4]], snd: {idle: "mob_elf_idle", hurt: "mob_elf_hurt", die: "mob_elf_die"},
    buddy: {element: "beast", rarity: 2, catch: 0.3, size: "medium", moves: [move("arrow", "Arrow", "beast", 4, "shot"), move("dodge", "Dodge", "beast", 0, "buff")]}},
  variant: hue => ({hue: hue ?? randomDigit()}),
  model: ({hue}) => [
    ...person({skin: lookOf(hue, ELF_SKIN), hair: lookOf(hue, ELF_HAIR), shirt: "#4a6a3a", pants: "#6a5a3a", boots: "#4a3a26", belt: "#8a6a3a", presentation: +hue % 2 ? "feminine" : "masculine"}),
    ...pair("ear", "head", [0.1, 0.22, 0.06], [0.27, 0.1, 0.06], lookOf(hue, ELF_SKIN)), // pointed ears: tall, standing out of the sides of the head
    deco("cloak", "body", [0.6, 0.5, 0.12], [0, 0.04, 0.2], "#2e4a2a"), deco("circlet", "head", [0.46, 0.05, 0.46], [0, 0.17, 0], "#d8c070"),
    limb("bow", "handL", [0.05, 0.8, 0.05], [0, -0.02, 0], "#6a4a2a"), deco("bowString", "bow", [0.015, 0.8, 0.015], [0, 0, 0.12], "#e8e0c8"),
  ],
  ai(a) {
    const {m} = a;
    if (m.provoked > 0) return skirmish(a, BOW); // hit: it shoots, from a distance
    if (a.dist < SHY && !a.ctx.player.dead) { m.state = "walk"; steer(a, a.toP + Math.PI, SHY_SPEED); return drive(a); } // away from the player, facing the way it goes
    wander(a, ROAM, STROLL, [2, 5]);
    a.idleSound(20);
    return drive(a);
  },
  anim(m, {set, swing}) {
    const s = m.state;
    walkPose(set, swing, s === "aim");
    if (s === "aim") { set("armL", Math.PI / 2, 0, 0); set("armR", 1.5, 0, 0.2); }
  },
});

export const RACE_KINDS = {orc, elf};
