/**
 * The guided path's actions. Each step does its work and moves to the next view.
 */
import {app, notify, runErcNow, runDrcNow} from "./store.svelte.js";
import {annotateParts, updatePcb} from "./actions.js";
import {makeSchematicFromBreadboard} from "../breadboard/bridge.js";

/**
 * Command. Do the work of a guide step, then show the next view.
 * @param {'breadboard'|'schematic'|'board'} view the step being finished
 */
export async function runGuideStep(view) {
  if (view === "breadboard") {
    const made = await makeSchematicFromBreadboard();
    notify(made);
    app.view = "schematic";
  } else if (view === "schematic") {
    annotateParts(false);
    runErcNow();
    updatePcb();
    app.view = "board";
  } else if (view === "board") {
    runDrcNow();
    app.view = "output";
  }
}
