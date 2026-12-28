// Tallow Moor, solved with real input (walkthrough: agents/reports/ages293.md).
// A lamp lit out of turn gutters and resets the moor; then light the four cairns in the order of their pale bands (one band first), walk the
// causeway that rises from the bog, enter the chandlery, light its shrine, open the chest, come home. Page functions cannot see this
// module's constants, so the numbers are inside them.
import {runAgeTest, isMain} from "./ages/harness.mjs";

export const id = "moor";
export const solve = async ({page, step, shot, touchBook}) => {
  await step("link moor", async () => { await A.link("moor"); return A.pos(); });
  await shot("arrival");
  await step("a lamp lit out of turn (cairn 3) gutters and nothing is raised", async () => {
    const [x, y, z] = [44, 42, 22];
    const say = await A.useVia([[x + 2.5, z + 0.5], [x - 1.5, z + 0.5], [x + 0.5, z + 2.5], [x + 0.5, z - 1.5]], [x, y, z], {level: 41, label: "cairn 3 first"});
    return {say, n: A.runtime().n};
  });
  await step("light the cairns in band order 1, 2, 3, 4", async () => {
    const lamps = [[36, 42, -38], [-46, 42, 18], [44, 42, 22], [-38, 42, -36]], say = [];
    for (const [x, y, z] of lamps) say.push(await A.useVia([[x + 0.5, z + 2.5], [x + 2.5, z + 0.5], [x - 1.5, z + 0.5], [x + 0.5, z - 1.5]], [x, y, z], {level: 41, label: `cairn ${x},${z}`}));
    return {say, n: A.runtime().n};
  });
  await step("the last lamp lifts the fog; the causeway rises and the chandlery door opens", async () => {
    await A.sim(8);
    return {n: A.runtime().n, done: A.runtime().done};
  });
  await shot("causeway");
  await step("walk the causeway to the chandlery", async () => {
    await A.goTo([0.5, 41, 0.5], {label: "into the chandlery"});
    return A.pos();
  });
  await shot("chandlery");
  await step("light the shrine and open the chest", async () => {
    const say = [await A.useVia([[2.5, -0.5], [3.5, -0.5]], [3, 41, -3], {level: 41, label: "shrine"})];
    await A.useVia([[-2.5, -0.5], [-3.5, -0.5]], [-3, 41, -3], {level: 41, label: "chest"});
    return {say, uiOpen: __voxel.game.uiOpen, crate: !!__voxel.game.openCrate};
  });
  await shot("chest");
  await page.keyboard.press("Escape");
  await step("home across the causeway to the arrival lectern", async () => {
    await A.goTo([2.5, 41, 45.5], {label: "to lectern"});
    await A.useVia([[2.5, 45.5], [3.5, 45.5]], [3, 41, 47], {level: 41, label: "lectern"});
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
