// Noonwatch, solved with real input (walkthrough: agents/reports/ages293.md).
// Cross the arch to the dial, turn the crank 19 notches (14 -> 33) so the three needles' shadows reach the three notches, the iris opens,
// walk down the vault stair, light the lamp, open the chest, visit the observatory ledger and the garden bench, come home.
// Page functions run in the browser: they cannot see this module's constants, so the numbers are written inside them.
import {runAgeTest, isMain} from "./ages/harness.mjs";

export const id = "noonwatch";
export const solve = async ({page, step, shot, touchBook}) => {
  await step("link noonwatch", async () => { await A.link("noonwatch"); return A.pos(); });
  await shot("arrival");
  await step("cross the arch and the causeway to the dial", async () => {
    await A.goTo([0.5, 61, 30.5], {label: "causeway"});
    return A.pos();
  });
  await step("look out over the dial", async () => { await A.face(0, 66, 0); return A.pos(); });
  await shot("dial_before");
  await step("turn the crank to step 33 (target step; it starts at 14)", async () => {
    const crank = [0, 61, 26], from = [[0.5, 29.5], [2.5, 28.5], [-1.5, 28.5]];
    while (A.runtime().step < 33) await A.useVia(from, crank, {level: 61, label: "crank"});
    return {step: A.runtime().step};
  });
  await step("the sun follows the crank and the iris opens", async () => {
    const open = await A.until(() => A.runtime().open, 60);
    await A.sim(5);
    return {open, step: A.runtime().step};
  });
  await step("look out over the dial from the crank", async () => { await A.face(0, 66, 0); return A.pos(); });
  await shot("dial_after");
  await step("down the vault stair", async () => {
    await A.goTo([-1.5, 49, 4.5], {label: "stair to vault"});
    return A.pos();
  });
  await shot("vault");
  await step("light the vault lamp", async () => {
    const say = await A.useVia([[2.5, -1.5], [1.5, -2.5], [3.5, -1.5]], [3, 49, -3], {level: 49, label: "lamp"});
    return {say, key: A.blockKey(3, 49, -3)};
  });
  await shot("lamp");
  await step("open the vault chest", async () => {
    await A.useVia([[-4.5, 1.5], [-3.5, 3.5], [-4.5, 4.5]], [-5, 49, 3], {level: 49, label: "chest"});
    return {uiOpen: __voxel.game.uiOpen, crate: !!__voxel.game.openCrate};
  });
  await shot("chest");
  await page.keyboard.press("Escape");
  await step("climb out, reach the observatory ledger", async () => {
    await A.goTo([-53.5, 67, -18.5], {label: "to observatory"});
    return {pos: A.pos(), seen: A.blockKey(-54, 67, -20)};
  });
  await step("reach the garden bench", async () => {
    await A.goTo([51.5, 57, -24.5], {label: "to garden"});
    return {pos: A.pos(), seen: A.blockKey(52, 57, -26)};
  });
  await step("back to the arrival islet and the home lectern", async () => {
    await A.goTo([2.5, 61, 66.5], {label: "to lectern"});
    await A.useVia([[4.5, 70.5], [3.5, 71.5], [4.5, 69.5], [2.5, 71.5]], [3, 61, 70], {level: 61, label: "lectern"});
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
