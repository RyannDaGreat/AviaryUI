// Minimum light setting (src/game/brightness.js, its own key minLight; Brightness is separate and multiplies all light): the floor only lowers the darkest places; lit values never change; the moon's phase sets the night's light.
// Run: node tests/brightness295.mjs     Exit code 1 on a failed check.
import {floorLight, setMinLight, minLightScale} from "../src/game/brightness.js";
import {moonLight, MOON_PHASES} from "../src/game/skyevents.js";
import {skyState, setMoonLight} from "../src/game/render.js";

let failed = 0;
const check = (name, ok) => { console.log(`${ok ? "ok  " : "FAIL"} ${name}`); if (!ok) failed++; };
const LUMA = [0.2126, 0.7152, 0.0722], luma = c => c.reduce((s, v, i) => s + v * LUMA[i], 0);
const AMBIENT = [0.0575, 0.0575, 0.0575], CAVE = AMBIENT.map(v => v * 2.5), STEPS = 200;
const grey = v => [v, v, v];

check("darkness 0 gives zero floor on black", floorLight([0, 0, 0], AMBIENT, 0).every(v => v === 0));
check("darkness 0 leaves every light unchanged", [0, 0.01, 0.05, 0.3, 2].every(v => floorLight(grey(v), AMBIENT, 0).every(o => o === v)));
check("darkness 1 on black is the old floor", floorLight([0, 0, 0], AMBIENT, 1).every((v, i) => v === AMBIENT[i]));
check("lit values (at or above the floor) are identity at every darkness", [0, 0.25, 0.5, 1, 3].every(d => [[0.5, 0.4, 0.3], [2, 1, 0.5], grey(luma(AMBIENT) * d)].every(l => floorLight(l, AMBIENT, d).every((v, i) => Math.abs(v - l[i]) < 1e-12))));
check("old look: the old floor equals the new one at darkness 1 (reference sum)", [0, 0.02, 0.0575, 0.2].every(v => {
  const old = grey(v).map((x, i) => x + AMBIENT[i] * Math.min(Math.max(1 - luma(grey(v)) / luma(AMBIENT), 0), 1));
  return floorLight(grey(v), AMBIENT, 1).every((o, i) => Math.abs(o - old[i]) < 1e-12);
}));
for (const [name, amb] of [["surface", AMBIENT], ["deep cave", CAVE]]) {
  let mono = true, prevLight = -1;
  for (let i = 0; i <= STEPS; i++) { const l = luma(floorLight(grey(i / STEPS * 0.3), amb, 0.5)); if (l < prevLight - 1e-12) mono = false; prevLight = l; }
  check(`${name}: result is monotonic in the light`, mono);
  let mono2 = true, prev = -1;
  for (let i = 0; i <= STEPS; i++) { const l = luma(floorLight([0, 0, 0], amb, i / STEPS)); if (l < prev - 1e-12) mono2 = false; prev = l; }
  check(`${name}: result is monotonic in the darkness setting`, mono2);
  check(`${name}: never darker than the light given`, [0, 0.02, 0.1].every(v => floorLight(grey(v), amb, 0.7).every(o => o >= v)));
}
check("minLightScale follows setMinLight and starts at the default 1", (() => { const first = minLightScale(); setMinLight(0.25); const set = minLightScale(); setMinLight(1); return first === 1 && set === 0.25 && minLightScale() === 1; })());
const finalLight = (brightness, light, minLight) => floorLight(light, AMBIENT, minLight).map(v => v * brightness);
check("final light = brightness * max(light, floor): brightness 0 is black at any floor, minLight does not dim lit light", [0, 1].every(m => finalLight(0, grey(0.5), m).every(v => v === 0)) && finalLight(1, grey(0.5), 0).every(v => v === 0.5) && finalLight(2, grey(0.5), 0).every(v => v === 1));
check("old saves: minLight 1 and any brightness give the old result (old sum times brightness)", [0, 0.5, 1, 4].every(b => [0, 0.03, 0.4].every(v => {
  const old = grey(v).map((x, i) => (x + AMBIENT[i] * Math.min(Math.max(1 - luma(grey(v)) / luma(AMBIENT), 0), 1)) * b);
  return finalLight(b, grey(v), 1).every((o, i) => Math.abs(o - old[i]) < 1e-12);
})));

check("moonLight: full at day 0, new at the half cycle, symmetric, in 0..1", moonLight(0) === 1 && Math.abs(moonLight(MOON_PHASES / 2)) < 1e-12 && Math.abs(moonLight(2) - moonLight(6)) < 1e-12 && [...Array(MOON_PHASES).keys()].every(d => moonLight(d) >= 0 && moonLight(d) <= 1));

const MIDNIGHT = 0.75, NOON = 0.25;
const night = m => { setMoonLight(m); const s = skyState(MIDNIGHT); return {amb: luma(s.skyAmb.toArray()), dir: luma(s.lightColor.toArray()), s}; };
const full = night(1), half = night(0.5), fresh = night(0);
check("night: sky light and moon light fall from full to half to new moon", full.amb > half.amb && half.amb > fresh.amb && full.dir > half.dir && half.dir > fresh.dir);
check("night: new moon is nearly dark (moon light 0, sky light under a quarter of the full moon's)", fresh.dir === 0 && fresh.amb < full.amb * 0.25);
check("night: full moon still gives real light to see by (moon direct light > 0.05)", full.dir > 0.05);
setMoonLight(0);
const noon0 = skyState(NOON); setMoonLight(1); const noon1 = skyState(NOON);
const NOON_TOLERANCE = 1e-3; // the soft corner of the night floor leaves a tiny tail at noon (about 1e-5)
check("noon is the same at every moon phase", noon0.lightColor.equals(noon1.lightColor) && noon0.skyAmb.distanceTo(noon1.skyAmb) < NOON_TOLERANCE);
setMoonLight(1);
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
