// The modal stack (src/aviary/javascript/escape.js) without a browser: which layer an Escape closes, what a lost pointer lock means, the guard.
// Usage: node apps/voxel/tests/escape_stack.mjs
const handlers = {};
globalThis.addEventListener = (type, fn) => { (handlers[type] ??= []).push(fn); };
globalThis.requestAnimationFrame = fn => setTimeout(fn, 0);
let dialogOpen = false;
globalThis.document = {pointerLockElement: null, querySelectorAll: () => dialogOpen ? [{}] : []};
const {escapeLayer, escapeStack, escapeClosingNow, lockLost, startEscapeGuard, onEscapeFault, BACK, CARD, PAUSE, BLOCKER} = await import("../src/aviary/javascript/escape.js");

let failed = 0;
const check = (name, ok, detail = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, detail); };
const tick = (ms = 0) => new Promise(r => setTimeout(r, ms));
/** Command. Sends a key event to the capture listeners the way the browser does; returns whether the app (a later listener) would still see it. */
function press(key, {repeat = false} = {}) {
  const event = {key, repeat, stopped: false, preventDefault() {}, stopImmediatePropagation() { this.stopped = true; }};
  for (const fn of handlers.keydown) fn(event);
  return !event.stopped;
}
const release = async key => { for (const fn of handlers.keyup) fn({key}); await tick(30); };  // two animation frames later the press has ended

const log = [];
const closer = name => () => log.push(name);

// order: the top layer closes, one per press
const offA = escapeLayer(closer("A"), "A"), offB = escapeLayer(closer("B"), "B");
check("Escape closes only the top layer", press("Escape") === false && log.join() === "B", log.join());
check("that press is a closing press", escapeClosingNow());
check("a held key (repeat) does nothing and does not reach the app", press("Escape", {repeat: true}) === false && log.join() === "B");
await release("Escape");
check("the closing press ends after the key goes up", !escapeClosingNow());
offB();  // the closed thing removes its own layer, as Modal does (a second removal is harmless)
check("the next press closes the next layer", press("Escape") === false && log.join() === "B,A");
await release("Escape");
offA();
check("with nothing open the press goes on to the app", press("Escape") === true && !escapeClosingNow());
check("other keys are never touched", press("KeyE") === true);

// a blocker swallows Escape and closes nothing
const offBlock = escapeLayer(null, "death card", BLOCKER);
check("a blocker swallows Escape", press("Escape") === false && escapeStack().join() === "blocker: death card" && !escapeClosingNow());
check("a lost pointer with only a blocker open means the pause screen", lockLost() === "pause");
offBlock();

// the lock policy
check("a lost pointer in plain play means the pause screen", lockLost() === "pause");
const offMenu = escapeLayer(closer("menu"), "menu");
check("a lost pointer while a menu is open means back in the game", lockLost() === BACK);
offMenu();
const offPause = escapeLayer(closer("pause"), "pause card", PAUSE);
check("a lost pointer with the pause card open means back in the game", lockLost() === BACK);
offPause();
log.length = 0;
const offCardA = escapeLayer(closer("cardA"), "card A", CARD), offCardB = escapeLayer(closer("cardB"), "card B", CARD);
check("the browser's Escape (a lost pointer, no key) closes the top card and means back in the game", lockLost() === BACK && log.join() === "cardB" && escapeStack().join() === "card: card A");
offCardB(); offCardA();
log.length = 0;
const offCard = escapeLayer(closer("card"), "card", CARD), offDialog = escapeLayer(closer("dialog"), "dialog");
check("a lost pointer with a menu over a card does not close the card", lockLost() === BACK && log.length === 0);
offDialog(); offCard();
escapeLayer(closer("one"), "one");
press("Escape");
check("a lost pointer during the Escape press that closed something means back in the game", lockLost() === BACK);
await release("Escape");

// the guard
const reports = [];
onEscapeFault(text => reports.push(text));
let uiOpen = false;
const stop = startEscapeGuard(() => uiOpen);
await tick(1200);
check("the guard is quiet when nothing is open", reports.length === 0);
uiOpen = true;
await tick(1200);
check("the guard reports a surface that took the pointer without a layer, once", reports.length === 1 && reports[0].includes("did not add a layer"), reports.join(" | "));
const offUi = escapeLayer(closer("late"), "late surface");
await tick(700);
check("the guard accepts it once a layer exists", reports.length === 1);
offUi(); uiOpen = false;
// an Escape press that closed a dialog: its layer is gone a moment before the dialog's close event clears uiOpen; no report in that window
escapeLayer(closer("closing"), "closing dialog");
uiOpen = true;
press("Escape");
await tick(1200);
check("the guard does not report during an Escape press that closed something", reports.length === 1, reports.join(" | "));
await release("Escape");
uiOpen = false;
const offUi2 = escapeLayer(closer("late2"), "late surface 2");
uiOpen = true;
await tick(700);
offUi2(); uiOpen = false;
dialogOpen = true;
await tick(1200);
check("the guard reports a native dialog open with no layer", reports.length === 2 && reports[1].includes("dialog is open"), reports.join(" | "));
dialogOpen = false;
stop();

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
