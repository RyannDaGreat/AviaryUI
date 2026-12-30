// The Frontier's acted scenes (src/game/frontier/world/scenes/): when an event is acted out, and what each scene is made of. Run: node tests/frontier_scenes.mjs
import {iterations} from "../src/game/frontier/index.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {worldPlan} from "../src/game/frontier/world/layout.js";
import {occasionOn} from "../src/game/frontier/world/occasions.js";
import {EVENT_LAG_DAYS, eventBaseDay, clockFractionOf, sceneStart, secondsInto} from "../src/game/frontier/world/scenes/clock.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

// ---- timing: the sim writes a day down when it ends, so an event of sim day D reaches the world on clock day D - base + 1 (the world steps the sim one whole day each time the clock crosses a day)
{
  const sim = iterations.v7.create(DEMO.seed), dpy = sim.snapshot().daysPerYear;
  sim.step(DEMO.years * dpy);
  const opened = sim.snapshot().day, base = eventBaseDay(dpy), seen = [];
  check(opened === DEMO.years * dpy && base === opened - EVENT_LAG_DAYS, `the world opens at sim day ${opened}; events are counted from ${base}`);
  let late = 0, festival = null;
  for (let clockDay = 1; clockDay <= 20 * dpy && !festival; clockDay++) {
    const from = sim.eventCount();
    sim.step(1);
    sim.events(from).forEach((e, i) => { const ev = {...e, index: from + i}; seen.push(ev); if (ev.day - base !== clockDay) late++; if (ev.kind === "festival" && ev.data?.phase === "show") festival = {ev, clockDay}; });
  }
  check(late === 0, `every event reaches the world on the clock day its offset says (${seen.length} events, ${late} off)`);
  if (festival) {
    const plan = worldPlan(sim.snapshot()), town = plan.towns.find(t => t.id === festival.ev.town), people = sim.people(town.id), at = festival.clockDay + 0.4;
    check(occasionOn(town, seen, at, base, people)?.kind === "festival", `the festival of sim day ${festival.ev.day} is on the day it reaches the world (clock day ${festival.clockDay})`);
    check(occasionOn(town, seen, at, DEMO.years * dpy, people) === null, "counted from the day the world opened, the same festival is never on (the old off-by-one)");
  } else check(false, "a festival happened in 20 years");
}

// ---- clock helpers
check(Math.abs(clockFractionOf(0.62) - 0.52) < 1e-9 && Math.abs(clockFractionOf(0.05) - 0.95) < 1e-9 && Math.abs(clockFractionOf(0.1)) < 1e-9, "a time of day maps to a clock fraction (the clock day starts at tod 0.1)");
check(Math.abs(sceneStart({day: 1200}, 1199, 0.62) - 1.52) < 1e-9, "a scene starts at its time of day on the day its event reaches the world");
check(secondsInto(1.52, 1.52, 90, 720) === 0 && Math.abs(secondsInto(1.52 + 45 / 720, 1.52, 90, 720) - 45) < 1e-6 && secondsInto(1.7, 1.52, 90, 720) === null && secondsInto(1.5, 1.52, 90, 720) === null, "seconds into a scene: 0 at the start, null before and after");

console.log(failed ? `${failed} FAILED` : "all scene checks pass");
process.exit(failed ? 1 : 0);
