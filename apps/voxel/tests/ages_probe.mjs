// Probe: links to each Age given in AGES (comma list, default all), prints the arrival and takes one screenshot. Not a pass/fail test.
import {runAgeTest} from "./ages/harness.mjs";

const IDS = (process.env.AGES ?? "kettle,bough,noonwatch,gloam,moor,kilnglass,hushbell,ropeway,mirrormere,saltcellar").split(",");
await runAgeTest("probe", async ({step, shot}) => {
  for (const id of IDS) {
    await step(`link ${id}`, async id => { await A.link(id); return {pos: A.pos(), run: A.runtime()?.constructor.name, state: JSON.stringify(A.runtime()?.toJSON() ?? null).slice(0, 200)}; }, id);
    await shot(`${id}_arrival`);
  }
});
