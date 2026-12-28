// Worker thread of tests/hangfuzz.mjs: loads one target, says "ready", then runs the cases the main thread sends. A case that never ends is killed by the main thread.
import {parentPort, workerData} from "node:worker_threads";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {TARGETS} from "./targets.mjs";

/** HANGFUZZ_SRC: another copy of src/game (the code before a fix), to prove the test finds the hang. */
const root = process.env.HANGFUZZ_SRC ? pathToFileURL(resolve(process.env.HANGFUZZ_SRC) + "/").href : new URL("../../src/game/", import.meta.url).href;
const target = TARGETS.find(t => t.id === workerData.id);
const module = await import(new URL(target.file, root));
parentPort.postMessage({ready: true});
parentPort.on("message", async ({i, args}) => {
  try { await target.call(module, args); parentPort.postMessage({i, outcome: "returned"}); }
  catch (err) { parentPort.postMessage({i, outcome: "threw", message: String(err.message).slice(0, 120)}); }
});
