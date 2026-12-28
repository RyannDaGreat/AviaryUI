// Sky events (src/game/skyevents.js), without a browser: meteors, showers, eclipses, the dimmed sky, no allocation per frame, the World Profile.
// Run: node tests/skyevents.mjs     Exit code 1 when a check fails.
import {METEOR_SLOTS, MOON_PHASES, showerNight, radiantAt, meteorFill, eclipseAt, eclipseSky, eclipseDim, eclipseDay, eclipseCycle, squareOverlap, eclipseMoonHalf, skyNotice} from "../src/game/skyevents.js";
import {skyState} from "../src/game/render.js";
import {allows} from "../src/game/universe/profiles.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const arrays = () => [0, 1, 2].map(() => new Float32Array(METEOR_SLOTS * 4));
const near = (a, b, eps = 1e-4) => Math.abs(a - b) < eps;

/** Meteors seen over `seconds` of 10 Hz frames on a night: distinct (slot, start) pairs. */
function countMeteors(day, seconds) {
  const [a, b, c] = arrays(), seen = new Set();
  for (let t = 0; t < seconds; t += 0.1) {
    meteorFill(a, b, c, t, day, 0.75);
    for (let i = 0; i < METEOR_SLOTS; i++) if (c[i * 4 + 3] > 0) seen.add(`${i}:${(a[i * 4] * 1000).toFixed(0)}:${(a[i * 4 + 2] * 1000).toFixed(0)}`);
  }
  return seen.size;
}

// 1. showers: about one night in six
const showers = [...Array(600).keys()].filter(showerNight).length;
check("showers: about one night in six", showers > 60 && showers < 140, `(${showers} of 600)`);

// 2. geometry of every live meteor: unit p, unit t, t perpendicular to p, n = p x t unit, brightness in (0, 1], head at a growing angle
{
  const [a, b, c] = arrays();
  let bad = 0, live = 0;
  for (const day of [0, 1, 2, 3, 4, 5, 6, 7]) for (let t = 0; t < 200; t += 0.37) {
    meteorFill(a, b, c, t, day, (t / 720) % 1);
    for (let i = 0; i < METEOR_SLOTS; i++) {
      const at = i * 4; if (c[at + 3] <= 0) continue; live++;
      const p = [a[at], a[at + 1], a[at + 2]], tt = [b[at], b[at + 1], b[at + 2]], n = [c[at], c[at + 1], c[at + 2]];
      const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
      if (!near(dot(p, p), 1) || !near(dot(tt, tt), 1) || !near(dot(p, tt), 0) || !near(dot(n, n), 1) || !near(dot(n, p), 0) || c[at + 3] > 1 || a[at + 3] < 0 || b[at + 3] <= 0) bad++;
    }
  }
  check("meteors: p, t, n are an orthonormal frame, trail and brightness in range", bad === 0 && live > 50, `(${live} live samples, ${bad} bad)`);
}

// 3. rates: a shower night shows many more than a plain night; a plain night shows a few
{
  const plain = [...Array(40).keys()].find(d => !showerNight(d)), shower = [...Array(40).keys()].find(showerNight);
  const nPlain = countMeteors(plain, 300), nShower = countMeteors(shower, 300);
  check("rates: a plain night, 300 s, shows 4 to 30 meteors", nPlain >= 4 && nPlain <= 30, `(${nPlain})`);
  check("rates: a shower night shows at least 4 times as many", nShower >= nPlain * 4, `(${nShower} vs ${nPlain})`);
}

// 4. a shower's meteors start near the radiant and run away from it
{
  const day = [...Array(40).keys()].find(showerNight), [a, b, c] = arrays(), R = [0, 0, 0];
  let checked = 0, bad = 0;
  for (let t = 0; t < 300; t += 0.2) {
    const tod = 0.7; radiantAt(R, 0, day, tod); meteorFill(a, b, c, t, day, tod);
    for (let i = 0; i < METEOR_SLOTS; i++) {
      const at = i * 4; if (c[at + 3] <= 0) continue; checked++;
      const dotR = a[at] * R[0] + a[at + 1] * R[1] + a[at + 2] * R[2], away = b[at] * R[0] + b[at + 1] * R[1] + b[at + 2] * R[2];
      if (Math.acos(Math.min(1, dotR)) > 0.61 || away > 1e-4) bad++; // within the reach, and the heading does not point back toward the radiant
    }
  }
  check("showers: meteors start within 0.6 rad of the radiant and head away from it", checked > 20 && bad === 0, `(${checked} checked, ${bad} bad)`);
  const high = [0, 0, 0]; radiantAt(high, 0, day, 0.75);
  check("showers: the radiant is above the horizon at midnight and a unit vector", high[1] > 0.25 && near(Math.hypot(...high), 1), `(y ${high[1].toFixed(2)})`);
  const r2 = [0, 0, 0]; radiantAt(r2, 0, day, 0.8);
  check("showers: the radiant turns with the stars (moves over time)", Math.hypot(r2[0] - high[0], r2[1] - high[1], r2[2] - high[2]) > 0.05);
}

// 5. a meteor starts and ends dim and peaks in the middle of its life
{
  const [a, b, c] = arrays(), shower = [...Array(40).keys()].find(showerNight);
  let peak = 0, edge = 1;
  for (let t = 0; t < 400; t += 0.02) { meteorFill(a, b, c, t, shower, 0.75); for (let i = 0; i < METEOR_SLOTS; i++) { const v = c[i * 4 + 3]; if (v > 0) { peak = Math.max(peak, v); edge = Math.min(edge, v); } } }
  check("meteors: brightness fades in and out", peak > 0.95 && edge < 0.2, `(peak ${peak.toFixed(2)}, edge ${edge.toFixed(2)})`);
}

// 6. eclipses: schedule
{
  const cycles = [...Array(400).keys()], solar = cycles.filter(k => eclipseCycle(k * MOON_PHASES, "solar")).length, lunar = cycles.filter(k => eclipseCycle(k * MOON_PHASES, "lunar")).length;
  check("eclipses: about one lunar cycle in four holds each kind", solar > 70 && solar < 130 && lunar > 70 && lunar < 130, `(solar ${solar}, lunar ${lunar} of 400)`);
  const sd = eclipseDay("solar", 0), ld = eclipseDay("lunar", 0);
  check("eclipses: the solar day is a new-moon day, the lunar day a full-moon day", sd % MOON_PHASES === 4 && ld % MOON_PHASES === 0, `(day ${sd}, ${ld})`);
  const e = [0, 0, 0, 0];
  eclipseAt(e, sd, 0.25); check("solar: noon is total (cover 1, centred)", near(e[0], 1) && near(e[1], 0) && near(e[2], 0));
  eclipseAt(e, sd, 0.1); check("solar: morning, no eclipse", e[0] === 0);
  eclipseAt(e, sd + 1, 0.25); check("solar: the next day, no eclipse", e[0] === 0 && e[3] === 0);
  const covers = [];
  for (let t = 0.18; t <= 0.32; t += 0.002) { eclipseAt(e, sd, t); covers.push(e[0]); }
  const total = covers.filter(v => v > 0.999).length * 0.002 * 720, partial = covers.filter(v => v > 0).length * 0.002 * 720;
  const rises = covers.every((v, i) => i === 0 || i >= covers.length / 2 || v >= covers[i - 1] - 1e-9) && covers.every((v, i) => i < covers.length / 2 || v <= covers[i - 1] + 1e-9);
  check("solar: cover rises to totality and falls again", rises && total > 15 && total < partial, `(totality ${total.toFixed(0)} s of ${partial.toFixed(0)} s)`);
  eclipseAt(e, ld, 0.75); check("lunar: midnight, the moon is full copper", near(e[3], 1) && e[0] === 0);
  eclipseAt(e, ld, 0.5); check("lunar: sunset, none", e[3] === 0);
  const a0 = e.slice(); eclipseAt(e, -3, 0.25); check("eclipses: a negative day does not throw or leak", e.length === a0.length);
}

// 7. square overlap
check("overlap: concentric covering square is 1", squareOverlap(0.07, eclipseMoonHalf(), 0, 0) === 1);
check("overlap: just touching is 0", squareOverlap(0.07, eclipseMoonHalf(), 0.07 + eclipseMoonHalf(), 0) === 0);
check("overlap: half way is 0.5", near(squareOverlap(0.07, 0.07, 0.07, 0), 0.5));

// 8. the eclipse sky: dark at totality, noon untouched without an eclipse, no allocation after the first frame, input not changed
{
  const noon = skyState(0.25), out = {}, before = noon.lightColor.clone();
  check("sky: no eclipse returns the same state", eclipseSky(noon, 0, 0, out) === noon);
  const dark = eclipseSky(noon, eclipseDim(1), 0, out);
  check("sky: totality: night share high, light mostly gone, input unchanged", dark.night > 0.6 && dark.lightStrength < 0.15 * noon.lightStrength && noon.lightColor.equals(before) && dark !== noon, `(night ${dark.night.toFixed(2)}, light ${dark.lightStrength.toFixed(2)})`);
  const vec = dark.zenith, again = eclipseSky(noon, eclipseDim(0.5), 0, out);
  check("sky: the same output object and vectors are reused (nothing allocated per frame)", again === out && again.zenith === vec);
  check("sky: half cover dims the world only a little", eclipseSky(noon, eclipseDim(0.5), 0, out).lightStrength > 0.8 * noon.lightStrength);
  const midnight = skyState(0.75), moon = eclipseSky(midnight, 0, 1, {});
  check("sky: lunar eclipse: moon light red over blue and dimmer", moon.lightColor.x / (moon.lightColor.z + 1e-9) > 1.5 * midnight.lightColor.x / (midnight.lightColor.z + 1e-9) && moon.lightStrength < midnight.lightStrength);
}

// 9. world profile
check("profile: the home world has meteors and eclipses", allows("home", "sky:meteors") && allows("home", "sky:eclipse"));
check("profile: the Moon (no air) has neither", !allows("moon", "sky:meteors") && !allows("moon", "sky:eclipse"));

// 10. the lines the player is told
{
  const both = {meteors: true, eclipse: true}, none = {meteors: false, eclipse: false}, sd = eclipseDay("solar", 0), ld = eclipseDay("lunar", 0), rain = [...Array(40).keys()].find(showerNight);
  check("notice: a shower night says so at dusk, once", skyNotice(rain, 0.59, 0.61, both) !== null && skyNotice(rain, 0.61, 0.63, both) === null && skyNotice(rain, 0.3, 0.32, both) === null);
  check("notice: an eclipse says so as it begins", /solar/.test(skyNotice(sd, 0.18, 0.2, both)) && /lunar/.test(skyNotice(ld, 0.65, 0.7, both)));
  check("notice: a world without them says nothing", [rain, sd, ld].every(d => [[0.59, 0.61], [0.18, 0.2], [0.65, 0.7]].every(([a, b]) => skyNotice(d, a, b, none) === null)));
  check("notice: the clock wrapping past dawn says nothing", skyNotice(rain, 0.99, 0.01, both) === null);
}

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
