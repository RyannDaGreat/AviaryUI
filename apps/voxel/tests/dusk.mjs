// Checks of the evening light (render.js skyState): from the sun's last light to midnight the light on a face never rises and never goes black,
// and the day is unchanged (owner msg 282e: grass got darker, turned black, then brightened and turned blue).
// Usage: node apps/voxel/tests/dusk.mjs   (exit code 1 when a check fails)
import {skyState} from "../src/game/render.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
/** TOLERANCE: the floor's softened corner (render.js FLOOR_SOFTNESS) leaves a rise of about 0.001 in light luminance, a 0.2% step. */
const TOLERANCE = 5e-3;
const LUMA = [0.2126, 0.7152, 0.0722], DAY_STEP = 0.0005, SUNSET = 0.5, MIDNIGHT = 0.75, NOON = 0.25;
const luma = v => v.x * LUMA[0] + v.y * LUMA[1] + v.z * LUMA[2];
/** Luminance of the light on an upward face (sky ambient plus the direct light on the flat ground). */
const upLight = s => luma(s.skyAmb) + luma(s.lightColor) * s.lightDir.y;
/** Luminance of the light on a face turned straight to the light. */
const litLight = s => luma(s.skyAmb) + luma(s.lightColor);
/** The values of f(skyState(t)) for t from a to b, as [t, value] pairs. */
const times = (a, b, f) => { const out = []; for (let t = a; t <= b; t += DAY_STEP) out.push([t, f(skyState(t))]); return out; };
const worstRise = series => series.slice(1).reduce((w, [, v], i) => Math.max(w, v - series[i][1]), 0);

const up = times(SUNSET, MIDNIGHT, upLight), lit = times(SUNSET, MIDNIGHT, litLight);
check("light on the flat ground never rises from sunset to midnight", worstRise(up) < TOLERANCE, `worst rise ${worstRise(up).toFixed(5)}`);
check("light on a face turned to the light never rises from sunset to midnight", worstRise(lit) < TOLERANCE, `worst rise ${worstRise(lit).toFixed(5)}`);
const darkest = Math.min(...up.map(([, v]) => v)), midnight = upLight(skyState(MIDNIGHT));
check("the evening is never darker than the night", darkest > midnight - TOLERANCE, `darkest ${darkest.toFixed(4)}, midnight ${midnight.toFixed(4)}`);
const noon = skyState(NOON);
check("noon is brighter than night", upLight(noon) > 2 * midnight);
check("the night is still blue-tinted light", skyState(MIDNIGHT).skyAmb.z > skyState(MIDNIGHT).skyAmb.x * 2);
check("noon has no moon fill (sky ambient is the day colour)", Math.abs(noon.skyAmb.x - 0.4) < 1e-3 && Math.abs(noon.skyAmb.z - 0.78) < 1e-3, noon.skyAmb.toArray().join(","));
process.exit(failed ? 1 : 0);
