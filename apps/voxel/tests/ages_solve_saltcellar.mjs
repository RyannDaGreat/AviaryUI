// Saltcellar, solved with real input (walkthrough: agents/reports/ages293.md).
// Three brine valves each feed a channel to the foot of one segment of a crystal stair. The cistern feeds one channel at a time and crystal
// only takes on crystal: open valve 1, shut it, open valve 2, shut it, open valve 3. The stair reaches the gallery: shrine, chest, home.
// Page functions cannot see this module's constants, so the numbers are inside them.
import {runAgeTest, isMain} from "./ages/harness.mjs";

export const id = "saltcellar";
export const solve = async ({page, step, shot, touchBook}) => {
  await step("link saltcellar", async () => { await A.link("saltcellar"); return A.pos(); });
  await shot("arrival");
  await step("valve 2 first: the brine soaks into bare floor (crystal only takes on crystal)", async () => {
    const [x, y, z] = [-16, 31, 4];
    const say = [await A.useVia([[x + 0.5, z + 2.5], [x + 2.5, z + 0.5], [x - 1.5, z + 0.5]], [x, y, z], {level: 31, label: "valve 2 early"})];
    say.push(await A.use([x, y, z]));
    return {say, grown: A.runtime().grown};
  });
  await step("valves 1, 2, 3 in turn, each shut before the next opens; each grows its segment of the stair", async () => {
    const valves = [[16, 31, 4], [-16, 31, 4], [-14, 31, -13]], say = [];
    for (const [x, y, z] of valves) {
      const spots = [[x + 0.5, z + 2.5], [x + 2.5, z + 0.5], [x - 1.5, z + 0.5], [x + 0.5, z - 1.5]];
      say.push(await A.useVia(spots, [x, y, z], {level: 31, label: `valve ${x},${z} open`}));
      await A.sim(6);
      say.push(await A.use([x, y, z]));
    }
    return {say, grown: A.runtime().grown};
  });
  await shot("stair");
  await step("climb the crystal stair to the gallery", async () => {
    await A.goTo([0.5, 46, -24.5], {label: "stair and gallery"});
    return A.pos();
  });
  await shot("gallery");
  await step("light the shrine, open the chest", async () => {
    const say = [await A.useVia([[0.5, -26.5], [-0.5, -26.5], [1.5, -26.5]], [0, 46, -29], {level: 46, label: "shrine"})];
    await A.useVia([[-2.5, -26.5], [-3.5, -26.5]], [-3, 46, -28], {level: 46, label: "chest"});
    return {say, uiOpen: __voxel.game.uiOpen, crate: !!__voxel.game.openCrate};
  });
  await shot("chest");
  await page.keyboard.press("Escape");
  await step("home: down the stair to the arrival lectern", async () => {
    await A.goTo([2.5, 31, 17.5], {label: "to lectern"});
    await A.useVia([[2.5, 17.5], [3.5, 17.5]], [3, 31, 19], {level: 31, label: "lectern"});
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
