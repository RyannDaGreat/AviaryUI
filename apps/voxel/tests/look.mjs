// The Look closer key (U): one action, one dispatcher (src/game/look.js). Priority cases, no double firing, the one rebinding row, the migration of old saved bindings.
// Run: node tests/look.mjs     Exit code 1 when a check fails.
import "../src/game/summon/register.js";
import {readFileSync} from "node:fs";
import {lookCloser, vehicleEntryId} from "../src/game/look.js";
import {ACTIONS, PLAIN_ACTIONS, defaultBindings, Input} from "../src/game/input.js";
import {migrateLook} from "../src/game/settings.js";
import {hintText} from "../src/game/space/hints.js";
import {guide} from "../src/game/guide/entries.js";
import {ENTRIES} from "../src/game/summon/entries.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const is = (r, want) => JSON.stringify(r) === JSON.stringify(want);
const aim = (kind, entryId = null) => ({kind, entryId});

// ---------- priority ----------
check("at a helm: hail, even with a sign and a held item", is(lookCloser({helm: true, aimed: aim("block"), guideId: "item:torch"}), {act: "hail"}));
check("a sign block: the reading view", is(lookCloser({helm: false, aimed: aim("block"), guideId: "item:torch"}), {act: "read"}));
check("a board (text plane): the reading view", is(lookCloser({helm: false, aimed: aim("plane"), guideId: null}), {act: "read"}));
check("a person with words and an entry: the guide, with a Read button", is(lookCloser({helm: false, aimed: aim("mob", "creature:gnome"), guideId: "creature:gnome"}), {act: "guide", id: "creature:gnome", read: true}));
check("a vehicle with a name and an entry: the guide, with a Read button", is(lookCloser({helm: false, aimed: aim("asm", "vehicle:tank"), guideId: null}), {act: "guide", id: "vehicle:tank", read: true}));
check("a person with words and no entry: the reading view", is(lookCloser({helm: false, aimed: aim("mob"), guideId: null}), {act: "read"}));
check("a vehicle with words and no entry: the reading view", is(lookCloser({helm: false, aimed: aim("asm"), guideId: "item:torch"}), {act: "read"}));
check("nothing readable: the guide on the held item or what you look at", is(lookCloser({helm: false, aimed: null, guideId: "item:torch"}), {act: "guide", id: "item:torch", read: false}));
check("nothing at all: nothing", is(lookCloser({helm: false, aimed: null, guideId: null}), {act: "none"}));
// ---------- no double firing: every input gives exactly one act ----------
{
  let n = 0, bad = [];
  for (const helm of [false, true]) for (const aimed of [null, aim("block"), aim("plane"), aim("mob"), aim("mob", "creature:x"), aim("asm"), aim("asm", "vehicle:x")]) for (const guideId of [null, "item:x"]) {
    n++; const r = lookCloser({helm, aimed, guideId});
    if (typeof r.act !== "string" || (r.act === "hail") !== helm) bad.push(JSON.stringify({helm, aimed, guideId}));
  }
  check(`each of ${n} situations gives one act, and hail only at a helm`, !bad.length, bad.join(" | "));
}

// ---------- the key list: one row ----------
const onU = ACTIONS.filter(a => a.key === "KeyU");
check("exactly one action is bound to U", onU.length === 1 && onU[0].id === "look", onU.map(a => a.id).join());
check("the row is called Look closer", ACTIONS.find(a => a.id === "look").label.startsWith("Look closer"));
check("the old ids are gone from the key list", !ACTIONS.some(a => ["hail", "guide", "read"].includes(a.id)));
check("Look closer ignores Shift (a shortcut, not a play control)", PLAIN_ACTIONS.has("look") && ![...PLAIN_ACTIONS].some(id => !ACTIONS.some(a => a.id === id)));
// ---------- rebinding keeps working: the one key moves, and U goes back to nothing ----------
{
  globalThis.window = new EventTarget(); globalThis.document = new EventTarget();
  const input = new Input(new EventTarget(), {canCapture: () => false}); input.scripted = true;
  const key = (type, code) => window.dispatchEvent(Object.assign(new Event(type, {cancelable: true}), {code, repeat: false, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false}));
  const press = code => { key("keydown", code); const r = input.wasPressed("look"); key("keyup", code); input.endFrame(); return r; };
  check("U looks closer by default", press("KeyU"));
  input.bindings = {...input.bindings, look: "KeyP"};
  check("after rebinding to P: P works, U does not", press("KeyP") && !press("KeyU") && !input.isBound("KeyU"));
}
// ---------- saved settings from before the merge ----------
{
  const run = (saved) => { const b = {...defaultBindings(), ...saved}; migrateLook(b, saved); return b; };
  check("saved U/U/U: Look closer stays U, old ids dropped", (b => b.look === "KeyU" && !("guide" in b) && !("hail" in b) && !("read" in b))(run({guide: "KeyU", hail: "KeyU", read: "KeyU"})));
  check("saved: Field Guide moved to G: Look closer takes G", run({guide: "KeyG"}).look === "KeyG");
  check("saved: Read moved to J, Hail to H: the first moved one wins (Read)", run({read: "KeyJ", hail: "KeyH"}).look === "KeyJ");
  check("saved with a Look closer binding already: it wins", run({look: "KeyP", guide: "KeyG"}).look === "KeyP");
  check("nothing saved: default U", run(undefined).look === "KeyU");
}
// ---------- all the words say the same key ----------
{
  const key = id => ({look: "U"})[id] ?? id;
  check("the hail hint names the Look closer key", hintText("hail", key).includes("Press U "));
  const read = f => readFileSync(new URL(f, import.meta.url), "utf8");
  check("signs/runtime.js shows the Look closer binding", read("../src/game/signs/runtime.js").includes("bindings.look") && !read("../src/game/signs/runtime.js").includes("bindings.read"));
  check("nothing in src asks the input for the old ids", !/wasPressed\("(hail|guide|read)"\)/.test(read("../src/game/interact.js") + read("../src/game/space/index.js") + read("../src/game/signs/runtime.js")));
}
// ---------- vehicles have guide entries by the id the dispatcher makes ----------
{
  const g = guide(), vehicles = ENTRIES.filter(e => e.category === "vehicle");
  const miss = vehicles.filter(e => vehicleEntryId(e.kind) !== `vehicle:${e.id}` || !g.byId.has(vehicleEntryId(e.kind)));
  check(`every one of ${vehicles.length} vehicle kinds maps to its guide entry`, !miss.length, miss.map(e => e.kind).join());
  check("an unknown kind has no entry", vehicleEntryId("traffic_car") === null);
}
process.exit(failed ? 1 : 0);
