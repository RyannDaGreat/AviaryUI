// The real World's readers and writers can be handed around as plain functions (blockedBetween(world.getBlock, ...), a helper's `{getBlock}`): they must not lose their `this`.
// A builders' crew did exactly this in the browser and threw "reading 'minY' of undefined" every frame, while the tests' stand-in worlds (closures) hid it.
// Run: node tests/world_unbound.mjs     Exit code 1 when a check fails.
globalThis.self = {postMessage() {}};
globalThis.Worker = class {
  constructor() { this.onmessage = null; this.onerror = null; }
  postMessage() {}
  addEventListener() {}
  terminate() {}
};
const {World} = await import("../src/game/world.js");

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

const world = new World({seed: "penguin", workers: 1});
for (const name of ["getBlock", "setBlock", "getLight", "topY", "readyAt", "shownAt"]) {
  const loose = world[name];
  let threw = null;
  try { loose(0, 70, 0, 1); } catch (e) { threw = e; }
  check(`world.${name} works taken off the world and called alone`, !threw, threw ? String(threw) : "");
}
console.log(failed ? `${failed} FAILED` : "all unbound-world checks pass");
process.exit(failed ? 1 : 0);
