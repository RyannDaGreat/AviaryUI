// Gloam Orchard, solved with real input (walkthrough: agents/reports/ages293.md).
// Light lanterns 1, 2 and 3 and leave 4 dark: each bud then has exactly two lit lanterns in reach, the orchard ripens and a stalk climbs to the
// vault. Light the shrine, open the chest, come home. Page functions cannot see this module's constants, so the numbers are inside them.
import {runAgeTest, isMain} from "./ages/harness.mjs";

export const id = "gloam";
export const solve = async ({page, step, shot, touchBook}) => {
  await step("link gloam", async () => { await A.link("gloam"); return A.pos(); });
  await shot("arrival");
  await step("light lanterns 1, 2, 3 (not 4)", async () => {
    const lamps = [[-8, 6], [-1, -6], [7, 3]], say = [];
    for (const [x, z] of lamps) say.push(await A.useVia([[x + 0.5, z + 2.5], [x + 2.5, z + 0.5], [x - 1.5, z + 0.5], [x + 0.5, z - 1.5]], [x, 43, z], {level: 41, label: `lamp ${x},${z}`}));
    return {say, lit: A.runtime().lit};
  });
  await shot("lamps");
  await step("the orchard ripens and the stalk grows", async () => {
    const ripe = await A.until(() => A.runtime().ripe, 30);
    await A.sim(20);
    return {ripe};
  });
  await shot("ripe");
  await step("climb the stalk to the vault ledge", async () => {
    await A.goTo([0.5, 63, -52.5], {label: "stalk and ledge"});
    return A.pos();
  });
  await shot("vault");
  await step("light the shrine, open the chest", async () => {
    const say = [await A.useVia([[0.5, -54.5], [1.5, -54.5]], [0, 63, -57], {level: 63, label: "shrine"})];
    await A.useVia([[-2.5, -53.5], [-1.5, -54.5]], [-3, 63, -56], {level: 63, label: "chest"});
    return {say, uiOpen: __voxel.game.uiOpen, crate: !!__voxel.game.openCrate};
  });
  await shot("chest");
  await page.keyboard.press("Escape");
  await step("back down the stalk to the arrival lectern", async () => {
    await A.goTo([2.5, 41, 33.5], {label: "to lectern"});
    await A.useVia([[2.5, 33.5], [3.5, 33.5]], [3, 41, 35], {level: 41, label: "lectern"});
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
