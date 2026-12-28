// Mirrormere, solved with real input (walkthrough: agents/reports/ages293.md).
// The sun stone throws a beam over the water; five mirrors on posts turn between two settings. Turn the first three so the beam lands on the
// lock of the drowned tower: the lock lights, the mere drains, the tower door falls open on the vault. Shrine, chest, home. Page functions
// cannot see this module's constants, so the numbers are inside them.
import {runAgeTest, isMain} from "./ages/harness.mjs";
import {MERE_MIRRORS} from "../src/game/ages/placeLayouts.js";

/** Pure function. Standing spots [x, z] for turning mirror i: 2, 3 and 4 blocks out from its post along the boardwalk's axis (the mirror sits on a post in the water; from the cell beside the post the crosshair slides onto the post). Example: mirrorSpots(0)[0] is [-21.5, 0.5]. */
const mirrorSpots = i => {
  const [mx, mz] = MERE_MIRRORS[i], alongX = Math.abs(mx) >= Math.abs(mz), sx = alongX ? Math.sign(mx) : 0, sz = alongX ? 0 : Math.sign(mz);
  return [2, 3, 4].map(k => [mx + sx * k + 0.5, mz + sz * k + 0.5]);
};

export const id = "mirrormere";
export const solve = async ({page, step, shot, touchBook}) => {
  await step("link mirrormere", async () => { await A.link("mirrormere"); return A.pos(); });
  await shot("arrival");
  await step("turn mirrors 1, 2 and 3 (west, north-west, north)", async mirrors => {
    const say = [];
    for (const [x, z, spots] of mirrors) say.push(await A.useVia(spots, [x, 44, z], {plan: true, label: `mirror ${x},${z}`}));
    return {say, settings: A.runtime().settings, locked: A.runtime().locked};
  }, [0, 1, 2].map(i => [...MERE_MIRRORS[i], mirrorSpots(i)]));
  await shot("beam");
  await step("the lock lights and the mere drains", async () => {
    const locked = await A.until(() => A.runtime().locked, 20);
    const drained = await A.until(() => A.runtime().drained, 60);
    await A.sim(6);
    return {locked, drained};
  });
  await shot("drained");
  await step("down to the island and into the vault", async () => {
    await A.goTo([0.5, 37, 0.5], {label: "vault"});
    return A.pos();
  });
  await shot("vault");
  await step("light the shrine, open the chest", async () => {
    const say = [await A.useVia([[1.5, 0.5], [2.5, -0.5], [1.5, -2.5]], [1, 37, -1], {level: 37, label: "shrine"})];
    await A.useVia([[-0.5, 0.5], [-0.5, 1.5], [0.5, 0.5]], [-1, 37, -1], {level: 37, label: "chest"});
    return {say, uiOpen: __voxel.game.uiOpen, crate: !!__voxel.game.openCrate};
  });
  await shot("chest");
  await page.keyboard.press("Escape");
  await step("home: the arrival lectern", async () => {
    await A.goTo([2.5, 42, 31.5], {label: "to lectern"});
    await A.useVia([[2.5, 31.5], [3.5, 31.5]], [3, 42, 33], {level: 42, label: "lectern"});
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
