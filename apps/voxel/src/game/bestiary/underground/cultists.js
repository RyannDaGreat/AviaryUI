/**
 * The cult of the underground shrines (deep/biomes/camps2.js cult shrine): the Hollow Cultist. It keeps to its shrine like the camp people of bestiary/outlaws.js (the same watch, shout
 * and fall back to its post), and fights from range: it keeps its distance, winds up for a second (the tell, a violet glow in the raised hands) and throws a bolt of violet fire.
 */
import {deco, pair, entry, drive} from "../kit.js";
import {person, walkPose, watch, shouting, skirmish, offDuty} from "../outlaws.js";

const ROBE = "#2a1f33", ROBE_TRIM = "#6a2a3a", HOOD = "#1c1424", SKIN = "#cdb9a8", BOLT = "#b06ae0";
/** Keep between these distances (blocks), walk at this speed, and the bolt: wind-up s, s between bolts, speed, damage, gravity. */
const CULTIST = {keep: [6, 11], speed: 2.4, shot: {wind: 1.0, every: 2.8, look: "popper", speed: 14, damage: 3, gravity: 6, from: 1.0, sound: "foe_crack", windSound: "foe_hiss"}};

const hollow_cultist = entry("hollow_cultist", {
  def: {name: "Hollow Cultist", note: "Guards its shrine and throws violet fire from a distance.", size: [0.6, 1.8], health: 12, speed: CULTIST.speed, cap: 5, danger: 4, hostile: true, leash: 20, blood: [0.5, 0.3, 0.6],
    drops: [["gnome_coin", 1, 2, 0.6], ["bone", 1, 2, 0.5]], snd: {idle: "foe_hiss", hurt: "bst_person_hurt", die: "bst_person_die"}},
  model: () => [
    ...person({skin: SKIN, shirt: ROBE, pants: ROBE, boots: HOOD}),
    deco("robe", "body", [0.66, 0.46, 0.42], [0, -0.5, 0], ROBE), deco("trim", "body", [0.68, 0.06, 0.44], [0, -0.74, 0], ROBE_TRIM),
    deco("hood", "head", [0.52, 0.5, 0.5], [0, 0.04, 0.03], HOOD), ...pair("glow", "head", [0.06, 0.05, 0.03], [0.1, 0.0, -0.27], BOLT, {glow: true}),
  ],
  ai(a) {
    if (!watch(a, "foe_hiss")) return offDuty(a);
    if (shouting(a)) return drive(a);
    return skirmish(a, CULTIST);
  },
  /** Command. The walk; both hands rise in the wind-up (state "aim") and the shout. */
  anim(m, {set, swing}) {
    const s = m.state, up = s === "aim" || s === "shout";
    walkPose(set, swing, up);
    if (up) { set("armR", 2.6, 0, -0.2); set("armL", 2.6, 0, 0.2); }
  },
});

export const CULTIST_KINDS = {hollow_cultist};
