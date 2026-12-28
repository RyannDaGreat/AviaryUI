// The Moon's radiation without a browser: the flare schedule (same for everyone, spaced 10 to 25 minutes, warning before the flare), cover over the
// head (three blocks stop it, two do not, glass does not, a closed room, a ship and a Radiation Shield do), the slow harm of a flare, the noise,
// the runtime (toasts, sounds, drain, death cause, HUD snapshot, the /flare command), the new block and item, and the armour effect.
// Run: node tests/radiation.mjs     Exit code 1 when a check fails.
import {
  SHIELD_BLOCKS, PROBE_RANGE, SLOT_SECONDS, SLOT_SPREAD, FLARE_WARNING, FLARE_SECONDS, BACKGROUND_DOSE, DAMAGE_FROM, DRAIN_PER_SECOND, NOISE_PEAK, VISOR_SHIELD,
  warningStart, flareState, nextWarning, coverOf, coverAbove, exposure, dose, drainRate, noiseOpacity, meterText, phaseToast,
} from "../src/game/space/radrules.js";
import {Radiation} from "../src/game/space/radiation.js";
import {Player} from "../src/game/player.js";
import {blocks, ID} from "../src/game/blocks.js";
import {items, ITEM} from "../src/game/items.js";
import {wornEffects, wornLines} from "../src/game/armor/catalog.js";
import {cubeWorld, CUBE_WORLDS} from "../src/game/space/worlds.js";
import {registerGameCommands} from "../src/game/chatcommands.js";
import {CommandRegistry} from "../src/game/commands.js";
import {causeName} from "../src/game/mobs.js";
import {itemDesc} from "../src/game/describe.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

/* ---------- the schedule ---------- */
const SLOTS = 400;
const starts = Array.from({length: SLOTS}, (_, k) => warningStart(k));
check("schedule: the same every time (a pure function of the clock)", starts.every((s, k) => s === warningStart(k)) && flareState(12345.6).phase === flareState(12345.6).phase);
const gaps = starts.slice(1).map((s, k) => s - starts[k]);
check("schedule: gaps between warnings are 10 to 25 minutes", Math.min(...gaps) >= 600 && Math.max(...gaps) <= 1500, `${Math.min(...gaps).toFixed(0)} to ${Math.max(...gaps).toFixed(0)} s`);
check("schedule: the gaps are not all alike (hashed, not a fixed beat)", new Set(gaps.map(g => Math.round(g / 30))).size > 10);
check("schedule: a whole flare (warning and flare) ends inside its own slot", starts.every((s, k) => s + FLARE_WARNING + FLARE_SECONDS < (k + 1) * SLOT_SECONDS) && SLOT_SPREAD + FLARE_WARNING + FLARE_SECONDS < SLOT_SECONDS);
{
  const w = warningStart(7);
  const phases = [w - 1, w, w + FLARE_WARNING - 0.1, w + FLARE_WARNING, w + FLARE_WARNING + FLARE_SECONDS - 0.1, w + FLARE_WARNING + FLARE_SECONDS].map(t => flareState(t).phase);
  check("phases: calm, warning, warning, flare, flare, calm", phases.join() === "calm,warning,warning,flare,flare,calm", phases.join());
  check("warning comes before the flare: no harm during the warning", flareState(w + 10).intensity === 0 && flareState(w + 10).left > 0);
  const peak = flareState(w + FLARE_WARNING + FLARE_SECONDS / 2).intensity;
  check("flare: reaches full strength, starts and ends at nothing", peak === 1 && flareState(w + FLARE_WARNING).intensity === 0 && flareState(w + FLARE_WARNING + FLARE_SECONDS - 0.001).intensity < 0.01, `peak ${peak}`);
  check("nextWarning: the coming one when calm, the next slot's during a flare", nextWarning(w - 100) === w && nextWarning(w + 10) === warningStart(8) && nextWarning(w + 200) === warningStart(8));
  check("toWarning counts down to the warning", Math.abs(flareState(w - 100).toWarning - 100) < 1e-9);
}

/* ---------- cover over the head ---------- */
const REGOLITH = blocks[ID.regolith], GLASS = blocks[ID.glass], AIR = blocks[0], SHIELD = blocks[ID.radiation_shield];
const columnOf = cells => y => coverOf(cells[y] ?? AIR);
const roof = (n, def) => Object.fromEntries(Array.from({length: n}, (_, i) => [11 + i, def]));
check("coverOf: rock counts one, glass and air none, a Radiation Shield three", coverOf(REGOLITH) === 1 && coverOf(GLASS) === 0 && coverOf(AIR) === 0 && coverOf(SHIELD) === SHIELD_BLOCKS);
check("coverOf: leaves, crystal and plants are no cover", ["oak_leaves", "crystal_amber", "torch", "tallgrass"].every(k => coverOf(blocks[ID[k]]) === 0));
check("cover: 3 blocks of regolith over the head shield", exposure({cover: coverAbove(columnOf(roof(3, REGOLITH)), 10), skyLight: 15}) === 0);
check("cover: 2 blocks do not", exposure({cover: coverAbove(columnOf(roof(2, REGOLITH)), 10), skyLight: 15}) === 1);
check("cover: a roof of glass does not", exposure({cover: coverAbove(columnOf(roof(4, GLASS)), 10), skyLight: 15}) === 1);
check("cover: the blocks need not touch (a gap of air between them)", coverAbove(columnOf({12: REGOLITH, 15: REGOLITH, 19: REGOLITH}), 10) === 3);
check("cover: a roof high above counts up to PROBE_RANGE, no further", coverAbove(columnOf(roof(3, REGOLITH)), 11 - 1 - PROBE_RANGE + 3) === SHIELD_BLOCKS && coverAbove(columnOf({[10 + PROBE_RANGE + 1]: REGOLITH}), 10) === 0);
{
  let lookups = 0;
  coverAbove(y => { lookups++; return 0; }, 10);
  const open = lookups; lookups = 0;
  coverAbove(y => { lookups++; return 1; }, 10);
  check("cover scan: open sky costs PROBE_RANGE lookups, a thick roof stops after SHIELD_BLOCKS", open === PROBE_RANGE && lookups === SHIELD_BLOCKS, `${open} and ${lookups} lookups`);
}
check("cover: one Radiation Shield alone shields", exposure({cover: coverAbove(columnOf({12: SHIELD}), 10), skyLight: 15}) === 0);
check("shelter: a closed room (no sky light at the head) is a base", exposure({cover: 1, skyLight: 0}) === 0);
check("shelter: a doorway letting the light in is not", exposure({cover: 1, skyLight: 6}) === 1);
check("shelter: aboard the ship", exposure({cover: 0, skyLight: 15, aboard: true}) === 0);
check("shelter: a Shield Visor keeps most of it off", Math.abs(exposure({cover: 0, skyLight: 15, visor: VISOR_SHIELD}) - (1 - VISOR_SHIELD)) < 1e-9);

/* ---------- harm ---------- */
{
  const w = warningStart(3), begin = w + FLARE_WARNING, dt = 1 / 60;
  const drainOver = (from, seconds, exp) => { let hp = 0; for (let t = from; t < from + seconds; t += dt) hp += drainRate(dose(flareState(t).intensity, exp)) * dt; return hp; };
  const minute = drainOver(begin + 20, 60, 1), whole = drainOver(w, FLARE_WARNING + FLARE_SECONDS + 30, 1), sheltered = drainOver(w, FLARE_WARNING + FLARE_SECONDS, 0), visor = drainOver(begin, FLARE_SECONDS, 1 - VISOR_SHIELD);
  check("harm: a minute at the peak costs about 3 to 4 hearts (6 to 8 points of 20)", minute >= 6 && minute <= 8, `${minute.toFixed(2)} points`);
  check("harm: a whole flare in the open does not kill a full-health player (20 points)", whole < 20, `${whole.toFixed(2)} points`);
  check("harm: none under cover, and none from the sunlight of an ordinary day", sheltered === 0 && drainRate(BACKGROUND_DOSE) === 0 && BACKGROUND_DOSE < DAMAGE_FROM);
  check("harm: a visor cuts it to well under half", visor < whole * 0.5, `${visor.toFixed(2)} against ${whole.toFixed(2)}`);
  check("harm: slow (never more than DRAIN_PER_SECOND a second)", drainRate(1) === DRAIN_PER_SECOND && DRAIN_PER_SECOND <= 0.25);
  check("harm: during the warning there is none", drainOver(w, FLARE_WARNING - 0.1, 1) === 0);
}
check("noise: none on a calm day, growing with the dose, full at 1", noiseOpacity(BACKGROUND_DOSE) === 0 && noiseOpacity(0.5) > 0 && noiseOpacity(0.5) < noiseOpacity(0.9) && noiseOpacity(1) === NOISE_PEAK);
check("meter and toast texts", meterText({phase: "calm", left: 0}, false) === "Calm" && /take cover/.test(meterText({phase: "warning", left: 30}, false)) && /sheltered/.test(meterText({phase: "flare", left: 30}, true))
  && phaseToast("calm", "warning").includes("3 blocks") && phaseToast("calm", "calm") === null && /All clear/.test(phaseToast("flare", "calm")));

/* ---------- the runtime, on a small stand-in world ---------- */
const moon = cubeWorld("moon");
/** A stand-in game: a flat Moon with a roof of `roofCells` over the player at x=0, z=0 (cells by height). */
function stage({roofCells = {}, sky = 15, ship = null, terrain = {cube: moon}, clock = 0} = {}) {
  const log = {said: [], sounds: [], events: [], causes: []};
  const g = {
    space: {clock, inSpace: false, get ship() { return ship; }}, backdrop: false, world: {terrain,
      getBlock: (x, y, z) => roofCells[y] ?? (y <= 40 ? ID.stone : 0), getLight: () => ({sky})},
    player: new Player(), hitBy: null,
    say: t => log.said.push(t), sound: n => log.sounds.push(n),
    playerEvent: (type) => { log.events.push(type); if (type === "die") log.causes.push(g.hitBy); },
  };
  g.player.body.y = 41; g.player.mode = "survival";
  g.space.radiation = new Radiation(g);
  return {g, log, rad: g.space.radiation};
}
const step = (s, seconds, dt = 1 / 20) => { for (let t = 0; t < seconds; t += dt) { s.g.space.clock += dt; s.rad.update(dt); } };
{
  const w = warningStart(2);
  const s = stage({clock: w - 10}); // a player on the open plain, ten seconds before a warning
  s.rad.start({}); step(s, 5);
  check("runtime: calm before the warning: no toast, a meter with the background level", s.log.said.length === 0 && s.rad.hud().phase === "calm" && Math.abs(s.rad.hud().level - BACKGROUND_DOSE) < 1e-9);
  step(s, 6);
  check("runtime: the warning gives a toast and the alarm tone, once", s.log.said.length === 1 && /Solar flare in 45 s/.test(s.log.said[0]) && s.log.sounds.filter(n => n === "radiation_alarm").length === 1, s.log.said.join("|"));
  check("runtime: the meter pulses with the warning and the noise is off", s.rad.hud().phase === "warning" && s.rad.hud().noise === 0);
  step(s, FLARE_WARNING + 10);
  const hud = s.rad.hud();
  check("runtime: the flare crackles, the meter is high, the noise is on, health drops", s.log.sounds.includes("radiation_crackle") && hud.level > 0.8 && hud.noise > 0.3 && s.g.player.health < 20 && s.g.player.health > 15, `level ${hud.level.toFixed(2)} noise ${hud.noise.toFixed(2)} health ${s.g.player.health.toFixed(2)}`);
  check("runtime: harm has no hit flash, no cry and no knock", !s.log.events.includes("hurt") && s.g.player.body.vx === 0 && s.g.player.body.vy === 0 && s.g.player.invuln === 0);
  step(s, FLARE_SECONDS + 5);
  check("runtime: the all clear comes with a toast and a tone; the noise is off again", /All clear/.test(s.log.said.at(-1)) && s.log.sounds.at(-1) === "radiation_clear" && s.rad.hud().noise === 0);
}
{
  const w = warningStart(2), cover = Object.fromEntries([43, 44, 45].map(y => [y, ID.regolith]));
  const s = stage({clock: w + FLARE_WARNING + 30, roofCells: cover, sky: 0});
  s.rad.start({}); s.g.space.clock = w + FLARE_WARNING + 30; step(s, 20);
  check("runtime: under 3 blocks of regolith the meter stays low, the noise is off, health is untouched", s.rad.hud().level === 0 && s.rad.hud().sheltered && s.rad.hud().noise === 0 && s.g.player.health === 20, `level ${s.rad.hud().level}`);
  const open = stage({clock: w + FLARE_WARNING + 30}); open.rad.start({}); open.g.space.clock = w + FLARE_WARNING + 30; step(open, 20);
  check("runtime: the same flare in the open hurts", open.g.player.health < 20 && open.rad.hud().noise > 0);
  const two = stage({clock: 0, roofCells: {43: ID.regolith, 44: ID.regolith}, sky: 15}); two.rad.start({}); two.g.space.clock = w + FLARE_WARNING + 30; step(two, 20);
  check("runtime: 2 blocks over a hole open to the side do not shelter", two.g.player.health < 20);
  const glass = stage({roofCells: {43: ID.glass, 44: ID.glass, 45: ID.glass}, sky: 15}); glass.rad.start({}); glass.g.space.clock = w + FLARE_WARNING + 30; step(glass, 20);
  check("runtime: a roof of glass does not shelter", glass.g.player.health < 20);
  const aboard = stage({ship: {kind: "spaceship"}}); aboard.rad.start({}); aboard.g.space.clock = w + FLARE_WARNING + 30; step(aboard, 20);
  check("runtime: aboard the ship shelters", aboard.g.player.health === 20 && aboard.rad.hud().sheltered);
  const visor = stage({}); visor.g.player.gear = {...visor.g.player.gear, shield: VISOR_SHIELD}; visor.rad.start({}); visor.g.space.clock = w + FLARE_WARNING + 30; step(visor, 20);
  check("runtime: a worn Shield Visor halves it and more", visor.g.player.health < 20 && 20 - visor.g.player.health < (20 - open.g.player.health) * 0.5, `${(20 - visor.g.player.health).toFixed(2)} against ${(20 - open.g.player.health).toFixed(2)}`);
}
{
  const station = stage({terrain: {age: {station: true}}}); station.rad.start({}); step(station, 5);
  const home = stage({terrain: {}}); home.rad.start({}); step(home, 5);
  const garden = stage({terrain: {cube: cubeWorld("garden")}}); garden.rad.start({}); step(garden, 5);
  check("runtime: off in the station, the home world and the cube worlds with air (no snapshot, nothing drawn)", station.rad.hud() === null && home.rad.hud() === null && garden.rad.hud() === null);
  const creative = stage({}); creative.g.player.mode = "creative"; creative.rad.start({flare: 0}); step(creative, FLARE_WARNING + 30);
  check("runtime: creative mode is never harmed, but sees the meter", creative.g.player.health === 20 && creative.rad.hud().level > 0.5);
  const lethal = stage({}); lethal.rad.start({flare: 0}); lethal.g.player.health = 1; step(lethal, FLARE_WARNING + 60);
  check("runtime: a player with 1 point left dies of radiation, and the card says so", lethal.g.player.dead && lethal.log.events.filter(e => e === "die").length === 1 && lethal.log.causes[0] === "radiation" && causeName("radiation") === "radiation");
  check("Player.drain: no effect on the dead, none in creative", (() => { const p = new Player(); p.mode = "creative"; p.drain(5, () => {}); const q = new Player(); q.dead = true; q.drain(5, () => {}); return p.health === 20 && q.health === 20; })());
  const p = new Player(); p.healTimer = 3; p.drain(0.5, () => {});
  check("Player.drain: takes the points and stops natural healing for a moment", p.health === 19.5 && p.healTimer === 0);
}
{
  const demo = stage({clock: 5000}); demo.rad.start({flare: 3});
  const before = demo.g.space.clock; step(demo, 2);
  check("demo spec: flare: 3 starts a warning in 3 seconds, and the Moon's own clock is untouched", flareState(demo.rad.clock).phase === "calm" && Math.abs(demo.g.space.clock - before - 2) < 1e-6);
  step(demo, 2);
  check("demo spec: then the warning is on", demo.rad.hud().phase === "warning" && demo.log.said.length === 1);
  const cmd = stage({}); cmd.rad.start({});
  check("command: /flare gives a warning in 5 seconds; off puts the clock back", /5 seconds/.test(cmd.rad.command(undefined)) && Math.abs(nextWarning(cmd.rad.clock) - cmd.rad.clock - 5) < 1e-6 && /back/.test(cmd.rad.command("off")) && cmd.rad.skew === 0);
  let refused = false; try { cmd.rad.command("soon"); } catch (e) { refused = e.name === "Error" && /Use/.test(e.message); }
  const off = stage({terrain: {}}); off.rad.start({}); let wrong = false; try { off.rad.command(undefined); } catch (e) { wrong = /Moon/.test(e.message); }
  check("command: a bad number and a world without radiation are refused with a plain message", refused && wrong);
  const registry = new CommandRegistry(); registerGameCommands(registry);
  const flare = registry.get("flare");
  check("command: /flare is registered with help and usage", !!flare && /flare/.test(flare.usage) && flare.help.length > 20);
  const hudCmd = stage({}); hudCmd.rad.start({}); hudCmd.g.space.radiation = hudCmd.rad;
  check("command: /flare runs through the registry", registry.run("/flare 2", hudCmd.g)[0].includes("2 seconds"));
}

/* ---------- blocks, items, armour ---------- */
check("Radiation Shield: a solid opaque block that counts as 3 blocks of cover, with a tile and a plain line", SHIELD.solid && SHIELD.opaque && SHIELD.shield === SHIELD_BLOCKS && SHIELD.desc.length > 20 && SHIELD.faceTiles.every(t => t >= 0));
check("Radiation Shield and Shield Visor: items exist with recipes", ITEM.radiation_shield !== undefined && ITEM.shield_visor !== undefined && items[ITEM.shield_visor].slot === "head" && items[ITEM.shield_visor].shield === VISOR_SHIELD);
check("items: described in words", itemDesc(ITEM.radiation_shield).length > 10 && itemDesc(ITEM.shield_visor).length > 10);
check("armour: the visor's effect is added to the worn effects and read in the Pack", wornEffects([items[ITEM.shield_visor], null, null, null]).shield === VISOR_SHIELD && wornEffects([null, null, null, null]).shield === 0
  && wornLines(wornEffects([items[ITEM.shield_visor], null, null, null])).some(l => /radiation/.test(l)));
check("the Moon is the only world without air among the cube worlds (radiation applies nowhere else)", CUBE_WORLDS.filter(w => !w.atmosphere).map(w => w.id).join() === "moon");

console.log(failed ? `${failed} failed` : "radiation: ok");
process.exit(failed ? 1 : 0);
