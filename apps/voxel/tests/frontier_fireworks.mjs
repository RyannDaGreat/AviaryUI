// The fireworks of a festival (src/game/frontier/world/festivalsky.js): a shell is lit from the launch spot beside the crowd at the times the evening's program says, climbs with a trail and a launch whoosh,
// then bursts over the crowd with a bang late by its travel time, sparks and a fading flash of light. No browser: a fake runtime counts what the sky asks of the game.
// Run: node tests/frontier_fireworks.mjs     Exit code 1 when a check fails.
import {FestivalSky, trailHeights, flashStrength, rocketAt, WHOOSH_VOLUME, BANG_VOLUME, CRACKLE_AFTER, CRACKLE_LEVEL} from "../src/game/frontier/world/festivalsky.js";
import {shellAt, SHELL_HEIGHT} from "../src/game/frontier/world/occasions.js";
import {delayFor} from "../src/game/sfx/sky.js";

let failed = 0;
const check = (ok, label, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label, info); };
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

check(JSON.stringify(trailHeights(0, 2, 0.5)) === "[0.5,1,1.5,2]", "a trail has a spark every spacing blocks of the climb");
check(trailHeights(1, 1.2, 0.5).length === 0, "a climb shorter than the spacing leaves no spark");
check(trailHeights(0.5, 1, 0.5).join() === "1", "a spark is not left twice at the same height from one frame to the next");
check(flashStrength(0) === 1 && flashStrength(100) === 0, "a flash is full at the burst and gone later");
check(JSON.stringify(rocketAt({x0: 0, z0: 0, y0: 10, x1: 8, z1: -4, top: 30}, 20)) === JSON.stringify({x: 4, z: -2}) && rocketAt({x0: 0, z0: 0, y0: 10, x1: 8, z1: -4, top: 30}, 10).x === 0, "a rocket climbs on the line from the launch spot to its burst");

// The evening's program as life.js eveningOf makes it, reduced to what the sky reads. The shells are due at 0.70, 0.705, 0.71 of the occasion's day.
const LAUNCH = [120, 100], MIDDLE = [100, 100], GROUND = 10, SHELL_TIMES = [0.7, 0.705, 0.71], STEP_SECONDS = 0.1, DAY_STEP = 0.0045, OCCASION = {kind: "festival", id: 3, site: {kind: "hall", spot: MIDDLE}};
const make = (evening = {launch: LAUNCH, middle: MIDDLE, occasion: OCCASION, program: {shellTimes: SHELL_TIMES}}) => {
  const log = {sounds: [], adds: 0, bursts: 0};
  const rt = {g: {sound: (name, x, y, z, opts) => log.sounds.push({name, x, y, z, ...opts}), particles: {add: () => { log.adds++; }, burst: () => { log.bursts++; }}}, plan: {towns: [{id: 0}]}, ground: {heightAt: () => GROUND}};
  return {log, sky: new FestivalSky(rt, () => evening)};
};
const player = {x: 100, y: 12, z: 100}, far = {x: 1000, y: 12, z: 1000}, occasionOf = () => OCCASION;

{
  const {log, sky} = make();
  sky.update(0.6955, player, STEP_SECONDS, occasionOf); // the first frame only remembers the time
  check(sky.rockets.length === 0, "the first frame launches nothing");
  sky.update(0.7, player, STEP_SECONDS, occasionOf);
  check(sky.rockets.length === 1, "a frame that reaches the time of the first shell lights it (and not the second)", `${sky.rockets.length} rockets`);
  const launch = log.sounds[0];
  check(launch.name === "firework_launch" && launch.x === LAUNCH[0] && launch.z === LAUNCH[1] && launch.volume === WHOOSH_VOLUME && launch.delay === undefined, "the whoosh is made at the launch spot, at its own volume, on the frame the shell is lit", JSON.stringify(launch));
  const burst = shellAt(MIDDLE, OCCASION.id, 0), r = sky.rockets[0];
  check(near(r.x1, burst.x) && near(r.z1, burst.z) && near(r.top, GROUND + burst.up) && near(r.x0, LAUNCH[0]), "the rocket is bound for its shell's burst over the crowd", `top ${r.top.toFixed(1)}`);
  check(log.bursts === 0, "nothing bursts on the launch frame: the rocket has to climb first");
  const climbSeconds = (r.top - r.y) / 14; // RISE_SPEED
  let frames = 0;
  while (sky.rockets.length && frames < 1000) { sky.update(0.7, player, STEP_SECONDS, occasionOf); frames++; }
  check(Math.abs(frames * STEP_SECONDS - climbSeconds) <= STEP_SECONDS + 1e-9 && log.bursts === 2, "the burst comes on the frame the rocket gets to its height (a ball and a glitter), no earlier", `${frames} frames for a ${climbSeconds.toFixed(2)} s climb`);
  const bang = log.sounds.find(s => s.name === "firework_burst"), crackle = log.sounds.find(s => s.name === "firework_crackle"), away = Math.hypot(player.x - bang.x, player.y - bang.y, player.z - bang.z);
  check(bang.volume === BANG_VOLUME && near(bang.delay, delayFor(away)) && near(bang.x, r.x1) && near(bang.y, r.top), "the bang is at the burst, at its volume, late by the sound's travel time to the player", `${away.toFixed(1)} blocks, ${bang.delay.toFixed(2)} s`);
  check(near(crackle.delay, bang.delay + CRACKLE_AFTER) && near(crackle.volume, BANG_VOLUME * CRACKLE_LEVEL), "the crackle follows the bang", `${crackle.delay.toFixed(2)} s`);
  check(WHOOSH_VOLUME < BANG_VOLUME && BANG_VOLUME <= 1 && CRACKLE_LEVEL < 1, "the whoosh is quieter than the bang and nothing is over the full level");
  check(log.adds > 0 && sky.lights().length === 1 && sky.lights()[0][3] > 0, "the climb leaves a trail of sparks and the burst lights the roofs", `${log.adds} sparks`);
  for (let i = 0; i < 30; i++) sky.update(0.7, player, STEP_SECONDS, occasionOf);
  check(sky.lights().length === 0, "the flash fades out and is removed");
  check(SHELL_HEIGHT[0] / 14 > 0.5, "a rocket takes over half a second to climb: the whoosh is heard before the bang");
}
{
  const {log, sky} = make();
  sky.update(0.6957, player, STEP_SECONDS, occasionOf); sky.update(0.7055, player, STEP_SECONDS, occasionOf);
  check(sky.rockets.length === 2, "two shells due in one frame: two rockets", `${sky.rockets.length}`);
  check(log.sounds.filter(s => s.name === "firework_launch").length === 2, "two whooshes");
}
{ // nothing when it is not the evening of the show, far from the player, after a jump, or when no shells go up (rain: no launch spot)
  const {log, sky} = make();
  sky.update(0.6, player, STEP_SECONDS, occasionOf); sky.update(0.65, player, STEP_SECONDS, occasionOf);
  check(sky.rockets.length === 0 && log.sounds.length === 0, "before the shells' times nothing goes up");
  const quiet = make(); quiet.sky.update(0.6955, far, STEP_SECONDS, occasionOf); quiet.sky.update(0.7, far, STEP_SECONDS, occasionOf);
  check(quiet.sky.rockets.length === 0 && quiet.log.sounds.length === 0, "a festival far from the player makes nothing");
  const jump = make(); jump.sky.update(0.6, player, STEP_SECONDS, occasionOf); jump.sky.update(0.8, player, STEP_SECONDS, occasionOf);
  check(jump.sky.rockets.length === 0 && jump.log.sounds.length === 0, "a jump of the clock over the whole show (x1000, a skip) launches nothing: no shell hangs");
  const rain = make({launch: null, middle: MIDDLE, occasion: OCCASION, program: {shellTimes: []}}); rain.sky.update(0.6955, player, STEP_SECONDS, occasionOf); rain.sky.update(0.7, player, STEP_SECONDS, occasionOf);
  check(rain.sky.rockets.length === 0 && rain.log.sounds.length === 0, "an evening with no launch spot (rain: no fireworks) launches nothing");
  const wedding = make(); wedding.sky.update(0.6955, player, STEP_SECONDS, () => ({...OCCASION, kind: "wedding"})); wedding.sky.update(0.7, player, STEP_SECONDS, () => ({...OCCASION, kind: "wedding"}));
  check(wedding.sky.rockets.length === 0, "only a festival has fireworks");
}
const stepped = make(); // the show at x1: a frame of 1/60 s is 1/60/720 of a day
{
  const frame = 1 / 60, perFrame = frame / 720; let tod = 0.6995, launched = 0;
  stepped.sky.update(tod, player, frame, occasionOf);
  while (tod < 0.7105) { tod += perFrame; stepped.sky.update(tod, player, frame, occasionOf); }
  launched = stepped.log.sounds.filter(s => s.name === "firework_launch").length;
  check(launched === 3, "frame by frame at x1 every shell goes up once", `${launched} whooshes`);
}

if (failed) { console.log(`${failed} fireworks checks FAILED`); process.exit(1); }
console.log("all frontier fireworks checks pass");
