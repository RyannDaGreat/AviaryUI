/**
 * The Crust Crawler (deep/biomes/magma_field.js): a flat, six-legged slab of cooled crust that lies on the plain of the Magma Cave among the fissures, and looks like more of the floor until it moves.
 * It wanders slowly. A player who comes within WARN blocks gets a warning first (it lifts off the ground and its seams flare), then it charges in a straight line at where they stood and cannot steer. The
 * charge hits once (fire damage, tag "lava_crust": heat gear cuts it) and shoves hard. After a charge it settles flat and still for REST seconds: that is the time to hit it. Side step the warning.
 */
import {blk, deco, pair, eyes, limb, entry, guardian, glowLevel} from "../kit.js";
import {move} from "../schema.js";

/**
 * The crawler's numbers, as kit.js `guardian` reads them. Distances in blocks, times in seconds, speeds in blocks per second. `warn`/`strike`: it notices from this far / charges if you are still this close
 * when the warning ends. `charge`: its speed and the longest it runs. `rest`: seconds flat and still after a charge. `damage` half hearts (fire), `knock`.
 */
const CRAWLER = {warn: 9, strike: 8, warnTime: 0.9, charge: {speed: 6.5, time: 1.4}, damage: 6, knock: 9, rest: 4, roam: 14, stroll: 0.7, restIdle: [3, 6], warnSound: "ug_crawler_creak", hitSound: "ug_crawler_slam", tag: "lava_crust"};
/** Glow of the seams: lying still, and the most the warning adds. */
const SEAM_REST = 0.35, SEAM_ALERT = 1;
const CRUST = "#2a2220", PLATE = "#3a2f2b", SEAM = "#ff6a1e", EYE = "#ffd36a", LEG = "#1f1917";

const crust_crawler = entry("crust_crawler", {
  def: {name: "Crust Crawler", note: "A crust slab on legs. It glows, then charges: step aside.", size: [1.1, 0.5], health: 24, speed: CRAWLER.stroll, hostile: true, danger: 3, cap: 5,
    fireproof: true, lit: true, blood: [1, 0.45, 0.12], weight: 0.5, drops: [["glow_dust", 1, 2, 0.6], ["magmarock", 1, 2, 0.5]], snd: {idle: "ug_crawler_creak", hurt: "bst_hurt_big", die: "bst_die_big"},
    buddy: {element: "fire", rarity: 2, catch: 0.4, size: "medium", moves: [move("crust_ram", "Crust Ram", "fire", 5, "melee"), move("slag_flake", "Slag Flake", "stone", 3, "melee")]}},
  model: () => [
    ...[-1, 0, 1].flatMap(i => [-1, 1].map(s => limb(`leg${i + 1}${s < 0 ? "L" : "R"}`, "root", [0.1, 0.3, 0.1], [s * 0.5, 0.3, i * 0.38], LEG))),
    blk("body", "root", [1.1, 0.26, 1.3], [0, 0.34, 0], CRUST),
    deco("plate", "body", [0.9, 0.1, 1.05], [0, 0.17, 0], PLATE),
    blk("seams", "body", [0.95, 0.04, 0.1], [0, 0.23, -0.2], SEAM, {glow: true, deco: true}),
    blk("seams2", "body", [0.1, 0.04, 0.8], [0.2, 0.23, 0.1], SEAM, {glow: true, deco: true}),
    blk("head", "body", [0.5, 0.2, 0.3], [0, -0.04, -0.7], CRUST), ...eyes("head", 0.16, 0.04, -0.16, 0.07, EYE),
    ...pair("mandible", "head", [0.08, 0.08, 0.2], [0.12, -0.1, -0.2], LEG),
  ],
  ai: a => guardian(a, CRAWLER),
  anim(m, {set}) {
    const alert = m.state === "alert", run = m.state === "charge", s = Math.sin(m.phase * 2.4) * Math.min(1, m.speedNow * 0.6);
    set("body", alert ? -0.25 : 0);
    [0, 1, 2].forEach(i => { const k = (i % 2 ? 1 : -1) * s * 0.7, up = alert ? -0.7 : run ? 0 : k; set(`leg${i}L`, up); set(`leg${i}R`, alert ? -0.7 : run ? 0 : -k); });
    glowLevel(m, SEAM_REST + (alert && m.tell > 0 ? SEAM_ALERT * (1 - m.tell / m.tellMax) : 0) + (run ? SEAM_ALERT : 0));
  },
});

export const CRAWLER_KINDS = {crust_crawler};
