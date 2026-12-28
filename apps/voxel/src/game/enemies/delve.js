/**
 * The bosses and mini-bosses of the dungeons (dungeons/encounters.js places them). Twelve creatures from one fight table: each lists the attacks it
 * knows by phase; every attack is telegraphed (the model blinks and a sound plays for the wind-up, kit.js `warn`) and can be avoided by moving.
 *
 *  Bosses (one per dungeon kind, guarding the vault, asleep until you enter the arena, sealed: the seal under it breaks when it dies):
 *   moss_colossus (Vine Temple), scarab_matriarch (Sand Tomb), drowned_matron (Drowned Crypt), forge_warden (Anvil Vault),
 *   gale_herald (Wind Temple), rime_stag (Frost Catacomb), ore_maw (Lost Mine), bastion_marshal (Ruined Bastion), culvert_behemoth (Old Sewer).
 *  Mini-bosses (guard a key room): gate_knight, cask_brute, hex_caster.
 *
 * Attacks: slam (a shockwave round its feet), volley (a fan of bolts), charge (a straight dash), nova (a ring of bolts), summon (minions of the
 * dungeon's roster), rain (bolts fall round the player). A phase change (health below 60% and 25%) is a short pause in which it takes no damage.
 * Tier scales it: `m.tier` (dungeons/tier.js) raises damage, speed and bolt counts; `m.maxHp` is its scaled health.
 */
import {blk, limb, stalk, inRange, touching, hurtPlayer, puff, say, go, warn, steer, drive, hover, sees, eye, progress} from "./kit.js";
import {prelude, summon, ring, fan, breakSeal, phaseFor, PHASE_AT} from "./bosses.js";

/** Numbers of every attack: wind-up seconds (before tier speed-up), reach or range, damage, knock, and bolt speed. */
const FIGHT = {
  slam: {warn: 0.9, reach: 4.4, damage: 8, knock: 9, shock: 6},
  volley: {warn: 0.8, bolts: 3, spread: 0.2, speed: 12, damage: 4, minRange: 4},
  charge: {warn: 0.9, minRange: 5, maxRange: 15, speed: 3.4, time: 0.8, damage: 9, knock: 11},
  nova: {warn: 1.0, bolts: 10, speed: 7.5, damage: 4},
  summon: {warn: 0.9, every: 11, count: 2},
  rain: {warn: 0.7, drops: 7, radius: 4, height: 7, speed: 9, damage: 4, spacing: 0.18},
};
/** After an attack: seconds of rest by phase (it is open to blows), and seconds between attacks when walking. */
const REST = [1.3, 1.1, 0.8], THINK = 0.5;
/** A phase change: seconds it takes no damage (bosses.js TRANSFORM) is run by the shared prelude. Per tier above 1: share more damage, speed and wind-up speed. */
const TIER_STEP = 0.1;
/** Distance (blocks) a creature that slams holds, and one that does not (charge and volley need more than 4 and 5 blocks), and how far inside it backs off. */
const MELEE_KEEP = 3, RANGED_KEEP = 7, KEEP_SLACK = 1.5;
/** Phase three's extra speed. */
const ENRAGE = 1.3;

/** Pure function. The fight scaling of a creature: damage, speed and wind-up shortening by tier and phase. @example rageOf(1, 1) // 1 */
export const rageOf = (tier, phase) => 1 + TIER_STEP * (tier - 1) + (phase === 3 ? ENRAGE - 1 : 0);

/**
 * Command. One attack goes off (the wind-up is over).
 *
 * @param {object} a - the creature's AI frame
 * @param {object} spec - the creature's table row
 * @param {string} name - an attack of FIGHT
 * @param {number} rage - rageOf(tier, phase)
 */
function fire(a, spec, name, rage) {
  const {m, dist} = a, b = m.body, p = a.ctx.player, F = FIGHT[name], tag = spec.tag, dmg = Math.round(F.damage * rage);
  if (name === "slam") {
    say(a, "foe_seal"); puff(a, spec.rgb, 36, 4.5, 0.15, 0.8, 2, 0.05);
    if (dist < F.reach && Math.abs(p.y - b.y) < 1.8) hurtPlayer(a, Math.round(F.damage * rage), F.knock, tag);
    ring(a, 8, F.shock, 3, spec.look, Math.random() * 6);
  } else if (name === "volley") {
    say(a, "foe_cast");
    fan(a, F.bolts + Math.floor((rage - 1) * 5), F.spread, F.speed, dmg, spec.look, eye(a, 0.7), 0);
  } else if (name === "nova") {
    say(a, "foe_wail"); ring(a, F.bolts + Math.floor((rage - 1) * 6), F.speed, dmg, spec.look, Math.random() * 6);
  } else if (name === "summon") {
    say(a, "foe_cast"); summon(a, spec.minion, F.count + (m.stage ?? 1) - 1);
  } else if (name === "rain") {
    say(a, "foe_hiss");
    for (let i = 0; i < F.drops; i++) {
      const x = p.x + (Math.random() - 0.5) * 2 * F.radius, z = p.z + (Math.random() - 0.5) * 2 * F.radius;
      // each bolt starts a little higher than the last so they land one after another, not at once
      a.mobs.hooks.shoot({x, y: p.y + F.height + i * F.spacing * F.speed, z, vx: 0, vy: -F.speed, vz: 0, damage: dmg, kind: spec.look, gravity: 0, by: m.kind});
    }
  }
}

/**
 * Query. The attacks that make sense now: the ones the creature knows in this phase, in range, off cooldown.
 *
 * @returns {string[]}
 */
function usable(a, spec, phase) {
  const {m, dist} = a;
  return spec.attacks.slice(0, phase).flat().filter(name => {
    if (name === "slam") return dist < FIGHT.slam.reach - 0.6;
    if (name === "charge") return dist > FIGHT.charge.minRange && dist < FIGHT.charge.maxRange && m.body.onGround;
    if (name === "volley") return dist > FIGHT.volley.minRange && sees(a, eye(a, 0.7));
    if (name === "summon") return (m.summonT ?? 0) <= 0;
    return true;
  });
}

/** The boss bar picture of each boss (an `mdi:` icon name, ui/BossBar.svelte; the Hollow King of halls.js is here too). */
const ICONS = {moss_colossus: "mdi:leaf", scarab_matriarch: "mdi:bug", drowned_matron: "mdi:waves", forge_warden: "mdi:anvil", gale_herald: "mdi:weather-windy", rime_stag: "mdi:snowflake", ore_maw: "mdi:diamond-stone",
  bastion_marshal: "mdi:shield-sword", culvert_behemoth: "mdi:pipe", hollow_king: "mdi:crown"};

/** The Field Guide line of each creature (12 words at most: tests/describe.mjs). */
const NOTES = {
  moss_colossus: "Sleeps in the vine temple vault. Slams, charges, and rains acid.",
  scarab_matriarch: "Guards the sand tomb vault. Charges, fires bolts, and calls help.",
  drowned_matron: "Rises in the crypt vault. Fires bolts, slams, and calls the drowned.",
  forge_warden: "Walks the anvil vault. Slams, charges, and sends rings of sparks.",
  gale_herald: "Hangs over the wind temple vault. Fires bolts, and dives.",
  rime_stag: "Waits in the frost vault. Charges and fires shards of ice.",
  ore_maw: "Lives in the mine vault. Charges, slams, and rains rock.",
  bastion_marshal: "Holds the bastion vault. Fires volleys, charges, and calls guards.",
  culvert_behemoth: "Fills the sewer vault. Slams, spits bolts, and calls the dead.",
  gate_knight: "A dungeon guard in heavy iron. Slams, and later charges.",
  cask_brute: "A dungeon guard that slams, and later charges.",
  hex_caster: "A dungeon guard that keeps back and fires bolts.",
};

/**
 * Query. A creature entry (kit-style `{def, model, ai, anim, hurt, death}`) from a table row.
 *
 * @param {object} spec - {id, name, boss, seal, size, health, speed, rgb, look, minion, attacks: [phase 1, phase 2 adds, phase 3 adds], model, drops, fly, light, tag}
 */
export function creature(spec) {
  const def = {name: spec.name, boss: !!spec.boss, size: spec.size, health: spec.health, speed: spec.speed, hostile: true, light: spec.light ?? 4, blood: spec.rgb, cap: spec.boss ? 1 : 2,
    weight: spec.boss ? 0.02 : 0.1, step: 1.05, tag: spec.tag, drops: spec.drops, fly: spec.fly, note: NOTES[spec.id], snd: {idle: "foe_hiss", hurt: "foe_clank", die: spec.boss ? "foe_roar" : "foe_crack"}};
  if (spec.boss) { def.seal = "seal_vault"; def.spent = "seal_spent"; def.phaseMarks = PHASE_AT; def.icon = ICONS[spec.id]; }
  return {
    def, model: spec.model,
    ai(a) {
      const {m, dist, toP} = a, b = m.body;
      if (spec.boss) { if (prelude(a, {puffRgb: spec.rgb})) return true; }
      else if (!inRange(a, spec.sight ?? 20)) { steer(a, 0, 0, {face: false}); return drive(a, {jump: 0}); }
      const ph = spec.boss ? m.stage ?? 1 : phaseFor(m.health / (m.maxHp ?? def.health)), rage = rageOf(m.tier ?? 1, ph);
      m.summonT = (m.summonT ?? FIGHT.summon.every) - a.dt;
      const state = m.state;
      if (FIGHT[state] && state !== "dash") {
        steer(a, toP, 0); a.face(toP);
        if (spec.fly) hover(a, a.ctx.player.y + 2.2);
        if (m.timer <= 0) {
          fire(a, spec, state, rage);
          if (state === "summon") m.summonT = FIGHT.summon.every;
          if (state === "charge") { go(m, "dash", FIGHT.charge.time); m.aim = toP; }
          else go(m, "recover", REST[ph - 1] / rage);
        }
      } else if (state === "dash") {
        const F = FIGHT.charge;
        steer(a, m.aim, spec.speed * F.speed * rage, {face: false});
        if (touching(a, 1.2, 1.8) && (m.hitDash ?? 0) <= 0) { m.hitDash = 1; hurtPlayer(a, Math.round(F.damage * rage), F.knock, spec.tag); say(a, "foe_clank"); }
        if (m.timer <= 0 || b.hitWall) { m.hitDash = 0; go(m, "recover", REST[ph - 1] / rage * 1.3); }
      } else if (state === "recover") {
        steer(a, toP, 0, {face: false});
        if (m.timer <= 0) go(m, "idle", THINK);
      } else {
        const keep = spec.attacks.slice(0, ph).flat().includes("slam") ? MELEE_KEEP : RANGED_KEEP; // a slammer closes in; the others hold a range where charge and volley work
        steer(a, dist < keep - KEEP_SLACK ? toP + Math.PI : toP, dist > keep || dist < keep - KEEP_SLACK ? spec.speed * rage : 0, {fly: !!spec.fly});
        if (spec.fly) hover(a, a.ctx.player.y + 2.2 + Math.sin(m.age) * 0.6);
        if (m.timer <= 0) {
          const options = usable(a, spec, ph);
          if (!options.length) go(m, "idle", THINK);
          else { const name = options[Math.floor(Math.random() * options.length)], t = FIGHT[name].warn / rage; go(m, name, t); warn(m, t); say(a, "foe_hiss"); }
        }
      }
      if (b.onGround && state !== "dash") { b.vx *= 0.85; b.vz *= 0.85; }
      return drive(a, {jump: 0, gravity: spec.fly ? 0 : undefined, drag: spec.fly ? 0.8 : 0});
    },
    hurt: (m, amount) => m.state === "transform" ? 0 : amount,
    anim(m, {P, set, swing, g}) {
      const wind = FIGHT[m.state] && m.state !== "dash", lift = wind ? -2.4 + progress(m.timer, m.tellMax || 1) * 1.2 : swing * 0.4;
      set("armR", lift); set("armL", wind ? lift : -swing * 0.4);
      set("legL", swing * 0.5); set("legR", -swing * 0.5);
      if (P.glow) P.glow.scale.setScalar(1 + Math.sin(m.age * 5) * 0.12 + (wind ? 0.4 : 0));
      g.rotation.x = m.state === "dash" ? 0.25 : 0;
      g.scale.y = m.state === "dash" || m.state === "slam" ? 0.92 : 1;
      if (spec.fly) g.position.y += Math.sin(m.age * 1.6) * 0.1;
    },
    death: (mobs, m) => { if (spec.boss) { breakSeal(mobs, m, "seal_spent"); mobs.onBossDown?.(m); } },
  };
}

/** Pure function. Two arms and two legs of a walker, in a body colour. */
export const walker = (body, y, arm = [0.3, 1.0, 0.3], leg = [0.34, 0.9, 0.36], x = 0.55) => [
  limb("armR", "body", arm, [x, 0.4, 0], body), limb("armL", "body", arm, [-x, 0.4, 0], body),
  limb("legR", "root", leg, [x * 0.5, y, 0], body), limb("legL", "root", leg, [-x * 0.5, y, 0], body),
];

/* ============================== table rows ============================== */
const ROWS = [
  {id: "moss_colossus", name: "Moss Colossus", boss: true, size: [1.8, 3.2], health: 300, speed: 1.5, rgb: [0.4, 0.6, 0.3], look: "acid", minion: "mudmaw", tag: "moss_colossus",
    attacks: [["slam", "charge"], ["summon", "rain"], ["nova"]],
    model: () => [
      blk("body", "root", [1.7, 1.7, 1.1], [0, 2.1, 0], "#5e6a55"), blk("moss", "body", [1.8, 0.3, 1.2], [0, 0.7, 0], "#4a7a3a"), blk("chest", "body", [0.9, 0.9, 0.12], [0, 0.1, -0.6], "#2f6650"),
      blk("glow", "chest", [0.4, 0.4, 0.06], [0, 0, -0.06], "#d6a73a", {glow: true}),
      blk("head", "body", [0.9, 0.8, 0.8], [0, 1.2, -0.05], "#6e7a63"), blk("eyeL", "head", [0.2, 0.1, 0.04], [-0.22, 0.05, -0.42], "#d6a73a", {glow: true}), blk("eyeR", "head", [0.2, 0.1, 0.04], [0.22, 0.05, -0.42], "#d6a73a", {glow: true}),
      ...walker("#4a5a44", 1.3, [0.55, 1.6, 0.55], [0.6, 1.3, 0.6], 1.15)],
    drops: [["gnome_coin", 14, 24, 1], ["glow_dust", 3, 6, 1], ["moon_spore", 2, 5, 0.8]]},
  {id: "scarab_matriarch", name: "Scarab Matriarch", boss: true, size: [2.2, 1.7], health: 270, speed: 2.0, rgb: [0.3, 0.45, 0.9], look: "pulse", minion: "mudmaw", tag: "scarab_matriarch",
    attacks: [["charge", "volley"], ["summon", "slam"], ["nova"]],
    model: () => [
      blk("body", "root", [1.9, 0.9, 2.4], [0, 1.0, 0], "#2d4f9c"), blk("shell", "body", [2.1, 0.4, 2.6], [0, 0.45, 0.05], "#1d3a7a"), blk("stripe", "shell", [0.2, 0.06, 2.4], [0, 0.22, 0], "#e0b040", {glow: true}),
      blk("head", "body", [1.0, 0.6, 0.7], [0, 0.0, -1.4], "#d6a73a"), blk("horn", "head", [0.2, 0.2, 0.9], [0, 0.3, -0.6], "#e0b040"), blk("eyeL", "head", [0.16, 0.12, 0.04], [-0.28, 0.08, -0.36], "#ffe890", {glow: true}), blk("eyeR", "head", [0.16, 0.12, 0.04], [0.28, 0.08, -0.36], "#ffe890", {glow: true}),
      blk("glow", "body", [0.5, 0.2, 0.5], [0, 0.55, 0.6], "#7aa8ff", {glow: true}),
      ...walker("#1d3a7a", 0.7, [0.3, 0.9, 0.3], [0.3, 0.8, 0.3], 1.05)],
    drops: [["gnome_coin", 12, 20, 1], ["sunstone", 1, 3, 1], ["glow_dust", 2, 5, 1]]},
  {id: "drowned_matron", name: "Drowned Matron", boss: true, size: [1.0, 2.7], health: 280, speed: 1.9, rgb: [0.35, 0.8, 0.7], look: "pulse", minion: "cellghost", tag: "drowned_matron",
    attacks: [["volley", "slam"], ["summon", "rain"], ["nova", "charge"]],
    model: () => [
      blk("skirt", "root", [1.4, 1.3, 1.0], [0, 0.7, 0], "#2a4a4a"), blk("hem", "skirt", [1.5, 0.12, 1.1], [0, -0.6, 0], "#4f9b87"),
      blk("body", "root", [0.8, 1.0, 0.5], [0, 1.9, 0], "#3c4551"), blk("collar", "body", [0.9, 0.14, 0.6], [0, 0.45, 0], "#4f9b87"),
      blk("head", "body", [0.5, 0.55, 0.5], [0, 0.85, 0], "#c8d8d0"), blk("hair", "head", [0.58, 0.5, 0.5], [0, 0.1, 0.12], "#1e2a2e"), blk("eyeL", "head", [0.1, 0.08, 0.04], [-0.12, 0.02, -0.26], "#96f0dc", {glow: true}), blk("eyeR", "head", [0.1, 0.08, 0.04], [0.12, 0.02, -0.26], "#96f0dc", {glow: true}),
      limb("armR", "body", [0.22, 1.1, 0.22], [0.55, 0.4, 0], "#c8d8d0"), blk("lamp", "armR", [0.3, 0.38, 0.3], [0, -0.7, -0.35], "#96f0dc", {glow: true}),
      limb("armL", "body", [0.22, 1.1, 0.22], [-0.55, 0.4, 0], "#c8d8d0"), blk("glow", "body", [0.1, 0.1, 0.1], [0, 0.1, -0.3], "#96f0dc", {glow: true})],
    drops: [["gnome_coin", 12, 20, 1], ["tide_pearl", 1, 3, 1], ["glow_dust", 2, 5, 1]]},
  {id: "forge_warden", name: "Forge Warden", boss: true, size: [1.6, 3.0], health: 340, speed: 1.4, rgb: [1, 0.55, 0.2], look: "ember", minion: "sentinel", tag: "forge_warden",
    attacks: [["slam", "charge"], ["volley", "summon"], ["nova", "rain"]],
    model: () => [
      blk("body", "root", [1.5, 1.6, 0.9], [0, 2.0, 0], "#4b4c54"), blk("plate", "body", [1.6, 0.4, 1.0], [0, 0.55, 0], "#b47b3b"), blk("furnace", "body", [0.7, 0.7, 0.1], [0, -0.1, -0.5], "#2a2a30"), blk("glow", "furnace", [0.5, 0.5, 0.05], [0, 0, -0.04], "#ff9a3a", {glow: true}),
      blk("head", "body", [0.8, 0.7, 0.8], [0, 1.15, 0], "#34343c"), blk("visor", "head", [0.7, 0.12, 0.05], [0, 0.04, -0.42], "#ff9a3a", {glow: true}), blk("crest", "head", [0.14, 0.3, 0.7], [0, 0.45, 0], "#b47b3b"),
      limb("armR", "body", [0.5, 1.5, 0.5], [1.0, 0.55, 0], "#4b4c54"), blk("hammer", "armR", [0.9, 0.7, 0.7], [0, -1.7, -0.2], "#b47b3b"),
      limb("armL", "body", [0.5, 1.5, 0.5], [-1.0, 0.55, 0], "#4b4c54"),
      limb("legR", "root", [0.55, 1.3, 0.6], [0.45, 1.3, 0], "#34343c"), limb("legL", "root", [0.55, 1.3, 0.6], [-0.45, 1.3, 0], "#34343c")],
    drops: [["gnome_coin", 14, 24, 1], ["iron_ingot", 4, 8, 1], ["plate_scrap", 2, 5, 1]]},
  {id: "gale_herald", name: "Gale Herald", boss: true, fly: true, size: [1.4, 2.0], health: 250, speed: 2.4, rgb: [0.8, 0.9, 1], look: "needle", minion: "wardrone", tag: "gale_herald",
    attacks: [["volley", "rain"], ["charge", "summon"], ["nova"]],
    model: () => [
      blk("body", "root", [0.8, 1.2, 0.5], [0, 1.2, 0], "#e6e3da"), blk("sash", "body", [0.84, 0.14, 0.54], [0, -0.1, 0], "#7db3df"), blk("glow", "body", [0.3, 0.3, 0.06], [0, 0.25, -0.28], "#ecf6ff", {glow: true}),
      blk("head", "body", [0.5, 0.5, 0.5], [0, 0.9, 0], "#f4f0e8"), blk("eyeL", "head", [0.1, 0.06, 0.04], [-0.12, 0.02, -0.26], "#7db3df", {glow: true}), blk("eyeR", "head", [0.1, 0.06, 0.04], [0.12, 0.02, -0.26], "#7db3df", {glow: true}),
      blk("halo", "head", [0.9, 0.05, 0.9], [0, 0.45, 0], "#e2ba54", {glow: true}),
      ...[1, -1].flatMap(s => [blk(`wing${s}a`, "body", [1.6, 0.08, 0.5], [s * 1.1, 0.5, 0.2], "#dbe6f2", {rot: [0, 0, s * 0.25]}), blk(`wing${s}b`, "body", [1.2, 0.08, 0.4], [s * 0.9, 0.2, 0.3], "#c3d4e8", {rot: [0, 0, s * 0.35]})]),
      limb("armR", "body", [0.18, 0.9, 0.18], [0.5, 0.4, 0], "#f4f0e8"), limb("armL", "body", [0.18, 0.9, 0.18], [-0.5, 0.4, 0], "#f4f0e8")],
    drops: [["gnome_coin", 12, 20, 1], ["frostgem", 2, 4, 1], ["glow_dust", 3, 6, 1]]},
  {id: "rime_stag", name: "Rime Stag", boss: true, size: [1.8, 2.6], health: 290, speed: 2.2, rgb: [0.6, 0.85, 1], look: "needle", minion: "dripfang", tag: "rime_stag",
    attacks: [["charge", "volley"], ["rain", "summon"], ["nova", "slam"]],
    model: () => [
      blk("body", "root", [1.0, 1.0, 2.0], [0, 1.5, 0], "#c9d8e4"), blk("frost", "body", [1.1, 0.2, 2.1], [0, 0.55, 0], "#eef6fc"), blk("glow", "body", [0.3, 0.3, 0.3], [0, 0.1, -0.1], "#aee0ff", {glow: true}),
      blk("neck", "body", [0.5, 0.9, 0.5], [0, 0.55, -1.0], "#b4c8d8", {rot: [0.4, 0, 0]}), blk("head", "neck", [0.6, 0.55, 0.9], [0, 0.55, -0.2], "#c9d8e4"),
      blk("eyeL", "head", [0.12, 0.1, 0.04], [-0.2, 0.08, -0.46], "#7ad0ff", {glow: true}), blk("eyeR", "head", [0.12, 0.1, 0.04], [0.2, 0.08, -0.46], "#7ad0ff", {glow: true}),
      ...[1, -1].flatMap(s => [stalk(`antler${s}`, "head", [0.14, 1.2, 0.14], [s * 0.3, 0.3, 0.1], "#8fd0ff", {glow: true, rot: [0, 0, -s * 0.4]}), stalk(`tine${s}`, "head", [0.1, 0.7, 0.1], [s * 0.55, 0.9, 0.1], "#8fd0ff", {glow: true, rot: [0.3, 0, -s * 0.7]})]),
      ...walker("#8fa8bc", 1.0, [0.2, 1.0, 0.2], [0.22, 1.0, 0.22], 0.4)],
    drops: [["gnome_coin", 12, 20, 1], ["frostgem", 2, 5, 1], ["hide", 3, 6, 1]]},
  {id: "ore_maw", name: "Ore Maw", boss: true, size: [2.0, 1.8], health: 300, speed: 1.8, rgb: [0.85, 0.6, 0.3], look: "ember", minion: "mudmaw", tag: "ore_maw",
    attacks: [["charge", "slam"], ["rain", "summon"], ["nova"]],
    model: () => [
      blk("body", "root", [1.8, 1.2, 2.6], [0, 1.1, 0.3], "#6a6058"), blk("seam", "body", [1.9, 0.12, 2.7], [0, 0.3, 0], "#c88a40", {glow: true}), blk("ridge", "body", [0.5, 0.5, 2.2], [0, 0.8, 0.1], "#8a7a6a"),
      blk("head", "body", [1.5, 1.1, 0.9], [0, -0.05, -1.55], "#4a423c"), blk("maw", "head", [1.1, 0.5, 0.06], [0, -0.15, -0.48], "#1a1210"), blk("glow", "head", [0.5, 0.2, 0.06], [0, -0.15, -0.5], "#ffb050", {glow: true}),
      blk("eyeL", "head", [0.2, 0.12, 0.04], [-0.4, 0.3, -0.47], "#ffd070", {glow: true}), blk("eyeR", "head", [0.2, 0.12, 0.04], [0.4, 0.3, -0.47], "#ffd070", {glow: true}),
      ...[-1, 1].flatMap(s => [stalk(`crystal${s}a`, "body", [0.25, 0.9, 0.25], [s * 0.6, 0.6, 0.6], "#e0a050", {glow: true, rot: [0, 0, -s * 0.3]}), stalk(`crystal${s}b`, "body", [0.2, 0.7, 0.2], [s * 0.4, 0.6, -0.4], "#e0a050", {glow: true, rot: [0, 0, -s * 0.2]})]),
      ...walker("#4a423c", 0.7, [0.5, 1.0, 0.5], [0.45, 0.7, 0.45], 1.1)],
    drops: [["gnome_coin", 12, 20, 1], ["iron_ingot", 3, 7, 1], ["glow_dust", 2, 5, 1]]},
  {id: "bastion_marshal", name: "Bastion Marshal", boss: true, size: [1.1, 2.6], health: 310, speed: 1.9, rgb: [0.8, 0.3, 0.3], look: "pulse", minion: "hollowarmor", tag: "bastion_marshal",
    attacks: [["volley", "slam"], ["charge", "summon"], ["nova", "rain"]],
    model: () => [
      blk("body", "root", [1.0, 1.1, 0.6], [0, 1.9, 0], "#7a7670"), blk("tabard", "body", [0.8, 1.1, 0.08], [0, -0.1, -0.34], "#96282f"), blk("glow", "tabard", [0.3, 0.3, 0.04], [0, 0.1, -0.05], "#e0b840", {glow: true}),
      blk("head", "body", [0.6, 0.6, 0.6], [0, 0.9, 0], "#8a867e"), blk("visor", "head", [0.5, 0.08, 0.04], [0, 0.04, -0.31], "#ff6a4a", {glow: true}), blk("crest", "head", [0.1, 0.4, 0.6], [0, 0.45, 0], "#96282f"),
      blk("cape", "body", [1.0, 1.7, 0.08], [0, -0.3, 0.36], "#5a1a20"),
      limb("armR", "body", [0.3, 1.1, 0.3], [0.7, 0.45, 0], "#6a665e"), blk("blade", "armR", [0.1, 1.5, 0.2], [0, -1.1, -0.2], "#c8ccd4"),
      limb("armL", "body", [0.3, 1.1, 0.3], [-0.7, 0.45, 0], "#6a665e"), blk("banner", "armL", [0.08, 2.2, 0.08], [0, -0.6, -0.1], "#6a5a48"), blk("flag", "banner", [0.06, 0.7, 0.9], [0, 0.7, -0.5], "#96282f"),
      limb("legR", "root", [0.38, 1.0, 0.4], [0.25, 1.0, 0], "#5a5650"), limb("legL", "root", [0.38, 1.0, 0.4], [-0.25, 1.0, 0], "#5a5650")],
    drops: [["gnome_coin", 14, 24, 1], ["iron_ingot", 3, 6, 1], ["plate_scrap", 2, 5, 1]]},
  {id: "culvert_behemoth", name: "Culvert Behemoth", boss: true, size: [2.2, 2.0], health: 330, speed: 1.4, rgb: [0.55, 0.75, 0.25], look: "acid", minion: "zombie", tag: "culvert_behemoth",
    attacks: [["slam", "volley"], ["summon", "charge"], ["rain", "nova"]],
    model: () => [
      blk("body", "root", [2.0, 1.4, 1.8], [0, 1.3, 0], "#5a7048"), blk("belly", "body", [1.7, 0.7, 1.5], [0, -0.35, -0.1], "#8aa05a"), blk("moss", "body", [1.6, 0.2, 1.4], [0, 0.78, 0.1], "#3a5a30"),
      blk("head", "body", [1.3, 0.8, 1.0], [0, 0.3, -1.2], "#6a8454"), blk("mouth", "head", [1.1, 0.12, 0.06], [0, -0.18, -0.52], "#1a2414"), blk("glow", "head", [0.3, 0.2, 0.06], [0, 0.0, -0.52], "#b6e03a", {glow: true}),
      blk("eyeL", "head", [0.24, 0.2, 0.2], [-0.5, 0.5, -0.1], "#d8f060", {glow: true}), blk("eyeR", "head", [0.24, 0.2, 0.2], [0.5, 0.5, -0.1], "#d8f060", {glow: true}),
      blk("pipe", "body", [0.4, 0.9, 0.4], [0.6, 0.9, 0.4], "#8a7a50"),
      ...walker("#4a6038", 0.8, [0.6, 1.2, 0.6], [0.6, 0.8, 0.6], 1.2)],
    drops: [["gnome_coin", 12, 22, 1], ["iron_link", 3, 6, 1], ["glow_dust", 2, 5, 1]]},
  {id: "gate_knight", name: "Gate Knight", boss: false, size: [0.9, 2.1], health: 90, speed: 2.1, rgb: [0.75, 0.72, 0.8], look: "pulse", minion: "wickimp", tag: "gate_knight",
    attacks: [["slam", "charge"], ["volley"], []],
    model: () => [
      blk("body", "root", [0.8, 0.9, 0.5], [0, 1.4, 0], "#6a707c"), blk("belt", "body", [0.84, 0.12, 0.54], [0, -0.3, 0], "#c89a3a"),
      blk("head", "body", [0.55, 0.55, 0.55], [0, 0.75, 0], "#7a8090"), blk("visor", "head", [0.45, 0.08, 0.04], [0, 0.04, -0.29], "#9ad8ff", {glow: true}), blk("plume", "head", [0.08, 0.4, 0.34], [0, 0.4, 0.04], "#a02840"),
      ...walker("#4a505c", 0.9, [0.26, 0.9, 0.26], [0.3, 0.9, 0.3], 0.54)],
    drops: [["gnome_coin", 6, 12, 1], ["plate_scrap", 1, 3, 1]]},
  {id: "cask_brute", name: "Cask Brute", boss: false, size: [1.3, 1.8], health: 110, speed: 1.6, rgb: [0.7, 0.5, 0.3], look: "ember", minion: "mudmaw", tag: "cask_brute",
    attacks: [["slam"], ["charge"], []],
    model: () => [
      blk("body", "root", [1.3, 1.1, 1.0], [0, 1.3, 0], "#7a5a38"), blk("hoopA", "body", [1.4, 0.1, 1.1], [0, 0.25, 0], "#3a3a40"), blk("hoopB", "body", [1.4, 0.1, 1.1], [0, -0.25, 0], "#3a3a40"),
      blk("head", "body", [0.6, 0.5, 0.6], [0, 0.85, -0.1], "#a07a58"), blk("eyeL", "head", [0.12, 0.08, 0.04], [-0.14, 0.02, -0.32], "#ffb060", {glow: true}), blk("eyeR", "head", [0.12, 0.08, 0.04], [0.14, 0.02, -0.32], "#ffb060", {glow: true}),
      ...walker("#6a4a2e", 0.8, [0.4, 1.1, 0.4], [0.4, 0.8, 0.4], 0.85)],
    drops: [["gnome_coin", 6, 12, 1], ["iron_link", 2, 4, 1]]},
  {id: "hex_caster", name: "Hex Caster", boss: false, size: [0.7, 1.9], health: 70, speed: 1.9, rgb: [0.6, 0.4, 0.9], look: "shade", minion: "cellghost", tag: "hex_caster",
    attacks: [["volley"], ["summon", "nova"], []],
    model: () => [
      blk("robe", "root", [0.9, 1.2, 0.6], [0, 0.8, 0], "#3a2a58"), blk("hem", "robe", [1.0, 0.1, 0.7], [0, -0.55, 0], "#7a5ac8"),
      blk("body", "root", [0.6, 0.8, 0.4], [0, 1.6, 0], "#4a3a70"), blk("head", "body", [0.45, 0.45, 0.45], [0, 0.65, 0], "#d8d0e0"), blk("hood", "head", [0.55, 0.5, 0.5], [0, 0.1, 0.08], "#3a2a58"),
      blk("eyeL", "head", [0.1, 0.06, 0.04], [-0.1, 0.02, -0.24], "#d6a0ff", {glow: true}), blk("eyeR", "head", [0.1, 0.06, 0.04], [0.1, 0.02, -0.24], "#d6a0ff", {glow: true}),
      limb("armR", "body", [0.2, 0.9, 0.2], [0.42, 0.3, 0], "#d8d0e0"), blk("orb", "armR", [0.3, 0.3, 0.3], [0, -0.6, -0.3], "#b080ff", {glow: true}),
      limb("armL", "body", [0.2, 0.9, 0.2], [-0.42, 0.3, 0], "#d8d0e0")],
    drops: [["gnome_coin", 5, 10, 1], ["glow_dust", 1, 3, 1]]},
];

/** The creature entries by id, plugged into enemies/index.js. */
export const DELVE_ENEMIES = Object.fromEntries(ROWS.map(r => [r.id, creature(r)]));
/** Ids of the boss and mini-boss kinds. */
export const DELVE_BOSSES = ROWS.filter(r => r.boss).map(r => r.id), DELVE_MINIS = ROWS.filter(r => !r.boss).map(r => r.id);
