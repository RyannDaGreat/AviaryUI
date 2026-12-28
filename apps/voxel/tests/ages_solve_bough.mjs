// Greatbough, solved with real input (see agents/reports/ages293.md for the walkthrough).
// Four sap wheels, one lift: wheels 1 and 2 to A wake the lift motor; ride up and set wheel 4 to A; come down and set wheel 3 to B to wake
// the crown lamp; ride to the crown and light the Age Lantern; come home by the lectern at the foot of the tree.
import {runAgeTest, isMain} from "./ages/harness.mjs";
import {sapPlan, WHEEL_ANGLES, WHEEL_LEVELS} from "../src/game/ages/gen/boughShapes.js";
import {BOUGH, BOUGH_LIFT, BOUGH_ARRIVAL} from "../src/game/ages/layouts.js";

const plan = sapPlan();
/** Standing spots (x, z) in the open middle of a wheel's room, a few blocks off its angle, so the crosshair clears the furniture. */
const NEAR_R = [6.3, 5.2], NEAR_DA = [0.45, -0.45, 0.2, -0.2, 0.7, -0.7];
const spotsFor = angle => NEAR_R.flatMap(r => NEAR_DA.map(da => [r * Math.cos(angle + da), r * Math.sin(angle + da)]));
/** Spots in front of the lift doorway, south of the shaft, to pull the levers beside it. */
const LEVER_SPOTS = [[0.5, 6.5], [1.5, 6.5], [-0.5, 6.5], [0.5, 7.5]];
const lever = (floor, up) => [up ? 2 : -2, floor, BOUGH.shaft + 2];

export const id = "bough";
export const solve = async ({step, shot, touchBook, page}) => {
  const wheel = i => plan.wheels[i];
  const args = {wheels: plan.wheels, spots: WHEEL_ANGLES.map(spotsFor), levels: WHEEL_LEVELS, levers: BOUGH_LIFT.stops.map(f => [lever(f, true), lever(f, false)]), leverSpots: LEVER_SPOTS, stops: BOUGH_LIFT.stops, lectern: BOUGH_ARRIVAL.lectern, crown: {top: BOUGH.floors.at(-1)}};
  await step("link bough", async () => { await A.link("bough"); return A.pos(); });
  await shot("arrival");
  /** Page-side: sets wheel i to the wanted state (0 A, 1 B) by using it until it shows (a use turns it to the other state). */
  await page.evaluate(a => {
    window.WH = a;
    window.setWheel = async (i, want) => {
      const w = a.wheels[i];
      for (let k = 0; k < 2 && A.runtime().states[i] !== want; k++) await A.useVia(a.spots[i], w, {level: a.levels[i], label: `wheel ${i}`});
      return A.runtime().states[i];
    };
    window.ride = async (fromFloorIdx, up) => {
      const [upL, downL] = a.levers[fromFloorIdx], idle = () => !A.runtime().cage.moving && !A.runtime().cage.riding;
      await A.useVia(a.leverSpots, up ? upL : downL, {level: a.stops[fromFloorIdx], label: "lever"});
      await A.until(idle, 30);
      if (A.runtime().stop !== fromFloorIdx + (up ? 1 : -1)) { // the first pull only called the cage; pull again to ride
        await A.useVia(a.leverSpots, up ? upL : downL, {level: a.stops[fromFloorIdx], label: "lever again"});
        await A.until(idle, 30);
      }
      return A.runtime().stop;
    };
  }, args);
  await step("wheel 1 to A (ground floor)", () => setWheel(0, 0));
  await shot("wheel1");
  await step("walk up the stair to the second landing; wheel 2 to A: the lift motor catches", async () => {
    const s = await setWheel(1, 0);
    return {state: s, latched: A.runtime().latched, say: A.say()};
  });
  await shot("wheel2");
  await step("ride the lift up two landings to the fourth floor (80)", async () => {
    const a = await ride(1, true), b = await ride(2, true);
    return {stops: [a, b], pos: A.pos()};
  });
  await step("wheel 4 to A", () => setWheel(3, 0));
  await shot("wheel4");
  await step("down one landing; wheel 3 to B: the crown lamp lights and the gate opens", async () => {
    const stop = await ride(3, false);
    const s = await setWheel(2, 1);
    return {stop, state: s, latched: A.runtime().latched, say: A.say()};
  });
  await step("ride to the crown", async () => {
    const a = await ride(2, true), b = await ride(3, true);
    return {stops: [a, b], pos: A.pos()};
  });
  await shot("crown");
  await step("light the Age Lantern in the crown", async () => {
    const top = WH.crown.top;
    const say = await A.useVia([[0.5, -3.5], [2.5, -3.5], [-2.5, -3.5], [0.5, -2]], [0, top, -6], {level: top, label: "lantern"});
    return {say, key: A.blockKey(0, top, -6)};
  });
  await shot("lantern_lit");
  await step("ride the lift down to the foot of the tree", async () => {
    const stops = [];
    for (const i of [4, 3, 2, 1]) stops.push(await ride(i, false));
    return {stops, pos: A.pos()};
  });
  await step("read the book on the lectern at the foot", async () => {
    const [x, y, z] = WH.lectern;
    await A.useVia([[x - 1.5, z + 0.5], [x - 1.5, z - 1.5], [x + 0.5, z - 1.5]], WH.lectern, {level: y, label: "lectern"});
    await A.until(() => __voxel.game.uiOpen, 10);
    return {uiOpen: __voxel.game.uiOpen};
  });
  await touchBook(shot);
  await step("linked home", async () => {
    const t0 = Date.now();
    while ((__voxel.game.ages.id !== null || __voxel.game.ages.linking || __voxel.game.loading) && Date.now() - t0 < 120000) await A.wait(200);
    if (__voxel.game.ages.linking || __voxel.game.loading) throw new Error("the home world did not finish loading in 120 s");
    if (__voxel.game.ages.id !== null) throw new Error(`the book did not take us home: still in ${__voxel.game.ages.id}`);
    return {age: __voxel.game.ages.id, pos: A.pos()};
  });
};

if (isMain(import.meta.url)) await runAgeTest(id, solve);
