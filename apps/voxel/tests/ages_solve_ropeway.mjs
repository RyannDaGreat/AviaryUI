// Ropeway, solved with real input (walkthrough: agents/reports/ages293.md).
// Open the sluice (the winch runs on spring water). The car stops at the ledge the counterweights pick: one weight the low ledge, two the middle,
// three the top. Only two weights hang at the station; the third sits on the middle ledge, where a lever drops it down the chute. So: hang two
// weights, ride to the middle ledge, drop the third, ride home, hang all three, ride to the top: shrine, chest, ride home, lectern.
// Page functions cannot see this module's constants, so the numbers are inside them.
import {runAgeTest, isMain} from "./ages/harness.mjs";

export const id = "ropeway";
export const solve = async ({page, step, shot, touchBook}) => {
  await step("link ropeway", async () => { await A.link("ropeway"); return A.pos(); });
  await shot("arrival");
  await step("the car will not move while the drum is dry; open the sluice", async () => {
    const ring = ([x, z]) => [[x + 2.5, z + 0.5], [x + 1.5, z + 1.5], [x + 1.5, z - 0.5], [x + 0.5, z + 2.5], [x - 1.5, z + 0.5]];
    const say = [await A.useVia(ring([-21, 2]), [-21, 51, 2], {level: 51, label: "send, dry"})];
    say.push(await A.useVia(ring([-26, 5]), [-26, 51, 5], {level: 51, label: "sluice"}));
    await A.sim(4);
    return {say, power: A.runtime().power};
  });
  await shot("station");
  await step("hang weights 1 and 2, send the car: the middle ledge", async () => {
    const ring = ([x, z]) => [[x + 2.5, z + 0.5], [x + 1.5, z + 1.5], [x + 1.5, z - 0.5], [x + 0.5, z + 2.5], [x - 1.5, z + 0.5]];
    await A.useVia(ring([-24, -4]), [-24, 51, -4], {level: 51, label: "weight 1"});
    await A.useVia(ring([-24, -2]), [-24, 51, -2], {level: 51, label: "weight 2"});
    const say = await A.useVia(ring([-21, 2]), [-21, 51, 2], {level: 51, label: "send"});
    const arrived = await A.until(() => A.runtime().at === 2 && !A.runtime().car.moving, 90);
    await A.sim(2);
    return {say, arrived, at: A.runtime().at, pos: A.pos(), hung: A.runtime().hung};
  });
  await shot("middle_ledge");
  await step("drop the third weight down the chute, ride the car home", async () => {
    const ring = ([x, z]) => [[x + 1.5, z + 0.5], [x + 1.5, z + 1.5], [x + 1.5, z - 0.5], [x + 0.5, z + 2.5], [x + 0.5, z - 1.5]];
    const say = [await A.useVia(ring([21, -24]), [21, 59, -24], {level: 59, label: "chute lever"})];
    await A.sim(3);
    say.push(await A.useVia(ring([21, -21]), [21, 59, -21], {level: 59, label: "ledge lever: home"}));
    const arrived = await A.until(() => A.runtime().at === 0 && !A.runtime().car.moving, 90);
    await A.sim(2);
    return {say, arrived, third: A.runtime().third, pos: A.pos()};
  });
  await step("hang the third weight, send the car: the top ledge", async () => {
    const ring = ([x, z]) => [[x + 2.5, z + 0.5], [x + 1.5, z + 1.5], [x + 1.5, z - 0.5], [x + 0.5, z + 2.5], [x - 1.5, z + 0.5]];
    await A.useVia(ring([-24, 0]), [-24, 51, 0], {level: 51, label: "weight 3"});
    const say = await A.useVia(ring([-21, 2]), [-21, 51, 2], {level: 51, label: "send"});
    const arrived = await A.until(() => A.runtime().at === 3 && !A.runtime().car.moving, 90);
    await A.sim(2);
    return {say, arrived, hung: A.runtime().hung, pos: A.pos()};
  });
  await shot("top_ledge");
  await step("light the shrine, open the chest", async () => {
    const say = [await A.useVia([[26.5, -38.5], [25.5, -38.5], [27.5, -38.5]], [26, 73, -40], {level: 73, label: "shrine"})];
    await A.useVia([[24.5, -38.5], [23.5, -38.5], [25.5, -38.5]], [24, 73, -40], {level: 73, label: "chest"});
    return {say, uiOpen: __voxel.game.uiOpen, crate: !!__voxel.game.openCrate};
  });
  await shot("chest");
  await page.keyboard.press("Escape");
  await step("ride home from the top ledge", async () => {
    const ring = ([x, z]) => [[x + 1.5, z + 0.5], [x + 1.5, z + 1.5], [x + 1.5, z - 0.5], [x + 0.5, z + 2.5], [x + 0.5, z - 1.5]];
    const say = await A.useVia(ring([21, -35]), [21, 73, -35], {level: 73, label: "top ledge lever"});
    const arrived = await A.until(() => A.runtime().at === 0 && !A.runtime().car.moving, 90);
    await A.sim(2);
    return {say, arrived, pos: A.pos()};
  });
  await step("the station lectern", async () => {
    await A.goTo([-24.5, 51, 7.5], {label: "to lectern"});
    await A.useVia([[-24.5, 7.5], [-24.5, 8.5]], [-26, 51, 7], {level: 51, label: "lectern"});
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
