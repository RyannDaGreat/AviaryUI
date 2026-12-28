// Every Age's solve script in one browser session (the browser's slow start is paid once). AGES=a,b,c picks some (default: all ten, in the plan's order).
// An Age that fails is reported and the run goes on with the next; the run fails at the end when any failed. Shots are named <age>_<label>.
import {runAgeTest} from "./ages/harness.mjs";

const IDS = (process.env.AGES ?? "kettle,bough,noonwatch,gloam,moor,kilnglass,hushbell,ropeway,mirrormere,saltcellar").split(",");
const modules = await Promise.all(IDS.map(id => import(`./ages_solve_${id}.mjs`)));

await runAgeTest("all", async ctx => {
  const failed = [];
  for (const mod of modules) {
    console.log(`== ${mod.id}`);
    try { await mod.solve({...ctx, shot: label => ctx.shot(`${mod.id}_${label}`)}); }
    catch (e) { console.log(`FAIL ${mod.id}: ${e.message.slice(0, 600)}`); failed.push(mod.id); await ctx.page.keyboard.press("Escape"); }
  }
  console.log(failed.length ? `FAILED AGES: ${failed.join(", ")}` : "ALL AGES SOLVED");
  if (failed.length) throw new Error(`failed: ${failed.join(", ")}`);
});
