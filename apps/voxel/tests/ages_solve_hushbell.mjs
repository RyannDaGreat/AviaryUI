// Hushbell, solved with real input (walkthrough: agents/reports/ages293.md).
// Each of the four towers has a shutter that sets its bell's note (each use turns it one step, four steps round). The map beside the gate
// carves the right setting for each tower; the horn below the wall rings the bells in order and the ice cracks when they match
// (settings 2, 0, 3, 1). Then the bell hall: shrine, chest, home. Page functions cannot see this module's constants, so numbers are inside.
import {runAgeTest, isMain} from "./ages/harness.mjs";

export const id = "hushbell";
export const solve = async ({page, step, shot, touchBook}) => {
  await step("link hushbell", async () => { await A.link("hushbell"); return A.pos(); });
  await shot("arrival");
  await step("set the four shutters to 2, 0, 3, 1 (walk to each tower, turn its shutter)", async () => {
    const shutters = [[-18, 49, -35, 1, 2], [16, 49, -15, -1, 0], [-16, 49, 9, 1, 3], [18, 49, 31, -1, 1]], notes = [];
    for (const [x, y, z, face, turns] of shutters) {
      for (let k = 0; k < turns; k++) await A.useVia([[x + face * 2.5, z + 0.5], [x + face * 2.5, z + 2.5], [x + face * 2.5, z - 1.5]], [x, y, z], {plan: true, label: `shutter ${x},${z}`});
      notes.push(null);
    }
    return {notes: A.runtime().notes};
  });
  await shot("shutters_set");
  await step("blow the horn below the gate wall; the ice cracks", async () => {
    const say = await A.useVia([[0.5, -57.5], [1.5, -57.5], [-0.5, -57.5]], [0, 45, -59], {plan: true, label: "horn"});
    const open = await A.until(() => A.runtime().open, 30);
    await A.sim(6);
    return {say, open};
  });
  await shot("gate_open");
  await step("into the bell hall: shrine and chest", async () => {
    await A.goTo([0.5, 45, -72.5], {label: "hall"});
    const say = [await A.useVia([[0.5, -75.5], [1.5, -75.5]], [0, 45, -78], {level: 45, label: "shrine"})];
    await A.useVia([[-3.5, -74.5], [-2.5, -74.5]], [-4, 45, -76], {level: 45, label: "chest"});
    return {say, uiOpen: __voxel.game.uiOpen, crate: !!__voxel.game.openCrate};
  });
  await shot("hall");
  await page.keyboard.press("Escape");
  await step("home: the arrival lectern", async () => {
    await A.goTo([2.5, 45, 53.5], {label: "to lectern"});
    await A.useVia([[2.5, 53.5], [3.5, 53.5]], [3, 45, 55], {level: 45, label: "lectern"});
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
