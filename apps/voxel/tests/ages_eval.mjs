// Debug tool, not a test: links to an Age (AGE), optionally teleports the player (TP=x,y,z), then runs the page-side async function body in the
// file EVAL_FILE (it may use `A`) and prints its JSON result. Example: AGE=kettle TP=172.5,14,14.5 EVAL_FILE=probe.js
import fs from "node:fs";
import {runAgeTest} from "./ages/harness.mjs";

await runAgeTest(`eval_${process.env.AGE}`, async ({step, shot}) => {
  await step(`link ${process.env.AGE}`, async id => { await A.link(id); return A.pos(); }, process.env.AGE);
  if (process.env.TP) await step("teleport (debug only)", async tp => { __voxel.game.player.teleport(...tp.split(",").map(Number)); await A.sim(1); await A.settle(); return A.pos(); }, process.env.TP);
  if (process.env.EVAL_FILE) {
    const body = fs.readFileSync(process.env.EVAL_FILE, "utf8");
    await step("eval", async src => await new (Object.getPrototypeOf(async function () {}).constructor)(src)(), body);
  }
  if (process.env.SHOT) await shot(process.env.SHOT);
});
