// Kettle Isles, solved with real input (see agents/reports/ages293.md for the walkthrough).
// Spend the boiler's steam in the Pressure Hall, cross the bridge, turn the room, ride the tram, open the sea gate, ride the sub,
// light the Great Lamp, come home by the same roads.
import {runAgeTest, isMain} from "./ages/harness.mjs";

export const id = "kettle";
export const solve = async ({page, step, shot, touchBook}) => {
  await step("link kettle", async () => { await A.link("kettle"); return A.pos(); });
  await shot("arrival");
  await step("walk the pier to the boiler isle and into the Pressure Hall", async () => {
    await A.walkPath([[30, 0.5], [38, 0.5], [41, 5.5], [45.5, 5.5], [45.5, 11.5]], {label: "to hall"});
    return A.pos();
  });
  await shot("hall");
  await step("steam: bridge (dial 1), turning room twice (dial 2), tram (dial 3), sea gate (dial 4); the boiler refills one unit per 12 s", async () => {
    const say = [], dial = k => A.use([42 + 2 * k, 38, 15]), wheel = () => A.use([45, 36, 15]);
    say.push(await dial(0), await wheel());
    say.push(await dial(1), await wheel(), await wheel());
    await A.sim(12.5);
    say.push(await dial(2), await wheel());
    await A.sim(12.5);
    say.push(await dial(3), await wheel());
    return {say, run: A.runtime().toJSON()};
  });
  await shot("hall_after");
  await step("walk out of the hall, round the boiler, over the lowered drawbridge", async () => {
    await A.walkPath([[45.5, 5.5], [37, 5], [37, -10], [46, -12], [46, -22]], {label: "to bridge"});
    const bridgeDown = await A.until(() => A.runtime().bridgeStep === 12, 20);
    await A.walkPath([[46, -44]], {label: "over bridge"});
    return {bridgeDown, run: A.runtime().toJSON()};
  });
  await shot("bridge_end");
  await step("into the turning room by its south door, turn it twice with the lever", async () => {
    await A.walkPath([[46, -49.5], [46, -53]], {label: "into room"});
    const say = [await A.use([46, 36, -56]), null];
    await A.until(() => !A.runtime().turning, 5);
    say[1] = await A.use([46, 36, -56]);
    await A.until(() => !A.runtime().turning, 5);
    return {say, rot: A.runtime().rot};
  });
  await shot("room_turned");
  await step("out of the east door, along the catwalk to the station", async () => {
    await A.walkPath([[50, -56], [57, -56], [89, -56], [100, -56], [104.5, -55.5]], {label: "catwalk"});
    return A.pos();
  });
  await step("tram lever: ride to the dock", async () => {
    const say = await A.use([106, 36, -54]);
    const arrived = await A.until(() => A.runtime().tramAt === "dock", 60);
    return {say, arrived, pos: A.pos()};
  });
  await shot("dock");
  await step("sea gate lever on the dock; the sub", async () => {
    await A.walkPath([[165, -52], [175.5, -50], [175.5, -47]], {label: "to slip"});
    const say = await A.use([174, 36, -47]);
    const arrived = await A.until(() => A.runtime().subAt === "dome", 60);
    return {say, arrived, pos: A.pos()};
  });
  await shot("dome");
  await step("light the Great Lamp", async () => {
    await A.walkPath([[172.5, 8]], {label: "to lamp"});
    const say = [await A.use([172, 13, 8])];
    return {say, key: A.blockKey(172, 13, 8)};
  });
  await shot("lamp_lit");
  await step("open the vault chest in the dome", async () => {
    await A.walkPath([[166.5, 7]], {label: "to chest"});
    await A.use([166, 13, 9]);
    return {uiOpen: __voxel.game.uiOpen, crate: !!__voxel.game.openCrate};
  });
  await shot("chest");
  await page.keyboard.press("Escape");
  await step("climb the shaft ladder to the lamp islet and back down", async () => {
    await A.walkPath([[172.5, 13]], {label: "to shaft"});
    const top = await A.climbTo([172.5, 15.5], 36, {label: "ladder up"});
    await A.climbTo([172.5, 15.5], 14, {label: "ladder down"});
    return {top, down: A.pos()};
  });
  await step("sub lever in the dome: the sub carries you back to the slip", async () => {
    await A.goTo([170.5, 13, 3.5], {label: "to sub lever"});
    const say = await A.use([170, 13, 2]);
    const arrived = await A.until(() => A.runtime().subAt === "slip", 60);
    return {say, arrived, pos: A.pos()};
  });
  await shot("sub_home");
  await step("dock pump gives the tram steam; ride back to the station", async () => {
    const spots = [[164.5, -52.5], [165.5, -52.5], [163.5, -52.5]];
    const say = [await A.useVia(spots, [165, 36, -54], {level: 36, label: "pump"})];
    say.push(await A.use([165, 36, -54]));
    const arrived = await A.until(() => A.runtime().tramAt === "station", 60);
    return {say, arrived, pos: A.pos()};
  });
  await step("back along the catwalk into the room (still turned twice); haul it round once by hand and leave by the south door", async () => {
    await A.goTo([49.5, 36, -56.5], {label: "into room by the east door"});
    const say = await A.use([46, 36, -56]);
    await A.until(() => !A.runtime().turning, 5);
    return {say, rot: A.runtime().rot, pos: A.pos()};
  });
  await step("south door, bridge, boiler isle, pier, landing", async () => {
    await A.goTo([46.5, 36, -46.5], {label: "south door"});
    await A.goTo([3.5, 36, -2.5], {label: "to landing lectern"});
    return A.pos();
  });
  await shot("landing");
  await step("read the home book (a real use on the lectern) and touch its picture", async () => {
    await A.useVia([[3.5, -1.5], [2.5, -3.5]], [4, 36, -3], {level: 36, label: "lectern"});
    await A.until(() => __voxel.game.uiOpen, 10);
    return {uiOpen: __voxel.game.uiOpen};
  });
  await touchBook(shot);
  await step("linked home", async () => {
    await A.until(() => __voxel.game.ages.id === null && !__voxel.game.loading && __voxel.game.ages.linking === false, 1);
    const t0 = Date.now();
    while ((__voxel.game.ages.id !== null || __voxel.game.ages.linking || __voxel.game.loading) && Date.now() - t0 < 120000) await A.wait(200);
    if (__voxel.game.ages.linking || __voxel.game.loading) throw new Error("the home world did not finish loading in 120 s");
    if (__voxel.game.ages.id !== null) throw new Error(`the book did not take us home: still in ${__voxel.game.ages.id}`);
    return {age: __voxel.game.ages.id, pos: A.pos()};
  });
};

if (isMain(import.meta.url)) await runAgeTest(id, solve);
