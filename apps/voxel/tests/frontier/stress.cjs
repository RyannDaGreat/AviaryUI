// Frontier stress: x1000 for a few sim years with rain forced on and off, then a 25-year jump under rain, the player standing in Coldfield. FAILS (throws) on any page error and on the
// residents' loop reporting a resident with no creature (life.js reportNoCreature). Run through a script runner that loads the demo and calls the export with (page, shot, sleep), e.g.
//   EXTRA_QS="&sim=v7" RUN_TIMEOUT=500 bash agents/.scratchpad/tools/browser_slot.sh node <shot.cjs> http://127.0.0.1:<port>/ <outdir> tests/frontier/stress.cjs
const TOWN = "Coldfield", FLY_HEIGHT = 14, FLY_BACK = 10; // the player hovers above and behind the town's middle, in view of the residents
const FAST_SPEED = 1000, SPELLS = 12, SPELL_MS = 8000, JUMP_YEARS = 25, JUMP_WAIT_MS = 30000, DRY_WAIT_MS = 20000; // 12 spells of 8 s at x1000 = about 11 sim years
const REPORT = /frontier: resident .* has no creature/;

module.exports = async (page, shot, sleep) => {
  const ev = (f, ...a) => page.evaluate(f, ...a), faults = [];
  page.on("pageerror", e => faults.push("page error: " + (e.stack || e.message).split("\n").slice(0, 4).join(" | ")));
  page.on("console", m => { if (REPORT.test(m.text())) faults.push(m.text()); });
  const town = await ev(name => { const t = __voxel.game.ages.run.plan.towns.find(t => t.name === name); return {cx: t.cx, cz: t.cz}; }, TOWN);
  const groundY = await ev((x, z) => __voxel.game.ages.run.ground.heightAt(Math.floor(x), Math.floor(z)), town.cx, town.cz);
  await ev((x, y, z) => { const p = __voxel.game.player; p.mode = "creative"; p.flying = true; p.teleport(x, y, z); p.body.vy = 0; }, town.cx, groundY + FLY_HEIGHT, town.cz + FLY_BACK);
  const year = () => ev(() => { const s = __voxel.game.ages.run.state.snap; return s.day / s.daysPerYear; });
  const start = await year();
  await ev(speed => __voxel.game.ages.run.setSpeed(speed), FAST_SPEED);
  for (let i = 0; i < SPELLS; i++) { await ev(i => __voxel.game.weather.set(i % 2 ? "clear" : "rain"), i); await sleep(SPELL_MS); }
  const fast = await year();
  await ev(years => { const g = __voxel.game; g.weather.set("rain"); g.ages.run.setSpeed(1); g.ages.run.jump(years); }, JUMP_YEARS);
  await sleep(JUMP_WAIT_MS);
  await ev(() => __voxel.game.weather.set("clear"));
  await sleep(DRY_WAIT_MS);
  const end = await year();
  console.log(`STRESS years ${start.toFixed(1)} -> ${fast.toFixed(1)} (x${FAST_SPEED}) -> ${end.toFixed(1)} (after a ${JUMP_YEARS}-year jump)`);
  if (end - start < JUMP_YEARS) faults.push(`the sim did not advance: ${start} -> ${end}`);
  console.log(faults.length ? "FAIL " + faults.length + " fault(s)" : "ok   no page error and no resident without a creature");
  for (const f of faults) console.log("  " + f);
  if (faults.length) throw new Error("frontier stress: " + faults.length + " fault(s)");
};
