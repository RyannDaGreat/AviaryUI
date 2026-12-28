// Kilnglass, solved with real input (walkthrough: agents/reports/ages293.md).
// The crank in the temple turns the roof lens an eighth at a time; its bright spot moves round a ring on the sand and must drop into the kiln's
// crucible (heading 1; it starts at 4, so five turns). With the sun in the crucible, stoke all three grates (each burns 45 s), then pull the pour
// lever: glass runs across the gorge and sets as a bridge. Cross it to the cooling house: shrine, chest, home. Page functions cannot see this
// module's constants, so the numbers are inside them.
import {runAgeTest, isMain} from "./ages/harness.mjs";

export const id = "kilnglass";
export const solve = async ({page, step, shot, touchBook}) => {
  await step("link kilnglass", async () => { await A.link("kilnglass"); return A.pos(); });
  await shot("arrival");
  await step("into the temple by the west door, to the crank", async () => {
    await A.goTo([0.5, 46, 5.5], {label: "temple"});
    return A.pos();
  });
  await shot("temple");
  await step("stoking before the sun is in the crucible fails; turn the crank five times", async () => {
    const say = [];
    await A.goTo([10.5, 46, -11.5], {label: "to the kiln, early"});
    say.push(await A.useVia([[10.5, -11.5], [10.5, -8.5]], [10, 46, -14], {level: 46, label: "early stoke"}));
    await A.goTo([0.5, 46, 5.5], {label: "back to the temple"});
    for (let k = 0; k < 5; k++) say.push(await A.useVia([[0.5, 5.5], [1.5, 5.5], [-0.5, 5.5], [1.5, 4.5]], [0, 46, 3], {level: 46, label: "crank"}));
    return {say, heading: A.runtime().heading, sunInKiln: A.runtime().sunInKiln};
  });
  await step("stoke the three grates", async () => {
    const say = [];
    await A.goTo([10.5, 46, -11.5], {label: "into the kiln"});
    say.push(await A.useVia([[10.5, -11.5], [10.5, -10.5], [11.5, -11.5]], [10, 46, -14], {level: 46, label: "grate 1"}));
    say.push(await A.useVia([[10.5, -8.5], [10.5, -9.5], [11.5, -8.5]], [10, 46, -6], {level: 46, label: "grate 2"}));
    say.push(await A.useVia([[14.5, -12.5], [14.5, -13.5], [13.5, -14.5]], [13, 46, -13], {level: 46, label: "grate 3"}));
    return {say, fires: A.runtime().fires};
  });
  await shot("kiln_fires");
  await step("pull the pour lever", async () => {
    const say = await A.useVia([[16.5, -6.5], [15.5, -6.5], [17.5, -6.5]], [13, 46, -7], {level: 46, label: "pour lever"});
    const poured = await A.until(() => A.runtime().poured, 60);
    return {say, poured};
  });
  await shot("bridge");
  await step("cross the glass bridge to the cooling house", async () => {
    await A.goTo([52.5, 46, -9.5], {label: "bridge and cooling house"});
    return A.pos();
  });
  await shot("cooling_house");
  await step("light the shrine, open the chest", async () => {
    const say = [await A.useVia([[54.5, -11.5], [53.5, -11.5], [55.5, -11.5]], [54, 46, -14], {level: 46, label: "shrine"})];
    await A.useVia([[52.5, -10.5], [51.5, -10.5], [52.5, -9.5]], [52, 46, -12], {level: 46, label: "chest"});
    return {say, uiOpen: __voxel.game.uiOpen, crate: !!__voxel.game.openCrate};
  });
  await shot("chest");
  await page.keyboard.press("Escape");
  await step("home: back over the bridge to the arrival lectern", async () => {
    await A.goTo([-21.5, 46, 3.5], {label: "to lectern"});
    await A.useVia([[-21.5, 3.5], [-21.5, 4.5]], [-23, 46, 3], {level: 46, label: "lectern"});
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
