// Arcade cabinets without a browser: the list (cabinet -> game, title, colours), the blocks and items (four facings each, appended last), the right click, and the
// DOM-free logic of the overlay (states, the sibling check, the game leaving its page, Escape forwarding). The browser side is tests/arcade_embed.cjs.
// Run: node apps/voxel/tests/arcade_cabinets.mjs     Exit code 1 when a check fails.
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {blocks, ID, placedId} from "../src/game/blocks.js";
import {items, ITEM} from "../src/game/items.js";
import {CABINETS, cabinetKey, cabinetOfKey, cabinetById, gamePath, pickCabinets, KEY_PREFIX} from "../src/game/arcade/cabinets.js";
import {nextState, pageTitle, isSibling, leftGame, forwardEscape, CLOSED, CHECKING, PLAYING, MISSING} from "../src/game/arcade/overlay.js";
import {useCabinet} from "../src/game/arcade/use.js";
import {cabinetBoxes} from "../src/game/arcade/blockdefs.js";
import {tileNames} from "../src/game/arcade/tiles.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const DOCS = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "docs");

/* ---------- the list ---------- */
check("six cabinets, each game id used once", CABINETS.length === 6 && new Set(CABINETS.map(c => c.id)).size === CABINETS.length);
check("every cabinet has a title, a line and two colours of three bytes", CABINETS.every(c => c.title && c.line && [c.body, c.screen].every(rgb => rgb.length === 3 && rgb.every(v => Number.isInteger(v) && v >= 0 && v <= 255))));
check("no two cabinets share a screen colour", new Set(CABINETS.map(c => c.screen.join())).size === CABINETS.length);
check("every game is an app of the suite (docs/<id>/index.html)", CABINETS.every(c => fs.existsSync(path.join(DOCS, c.id, "index.html"))), CABINETS.filter(c => !fs.existsSync(path.join(DOCS, c.id, "index.html"))).map(c => c.id).join());
check("a game path is relative, one folder up", CABINETS.every(c => gamePath(c.id) === `../${c.id}/`));

/* ---------- the doctests of cabinets.js ---------- */
check("cabinetKey north and south", cabinetKey("pinball", 0) === "arcade_cab_pinball" && cabinetKey("tanks", 2) === "arcade_cab_tanks_s");
check("cabinetOfKey finds any facing", cabinetOfKey("arcade_cab_retro_w").id === "retro" && cabinetOfKey("arcade_cab_platform").title === "Platformer");
check("cabinetOfKey says null for other blocks and bad facings", cabinetOfKey("oak_planks") === null && cabinetOfKey("arcade_cab_pinball_x") === null && cabinetOfKey("arcade_cab_") === null && cabinetOfKey("") === null);
check("cabinetById", cabinetById("tanks").title === "Artillery" && cabinetById("nope") === undefined);
check("pickCabinets: distinct, stable for a seed, bounded by the list", pickCabinets(7, 4).length === 4 && new Set(pickCabinets(7, 4).map(c => c.id)).size === 4 && same(pickCabinets(7, 4), pickCabinets(7, 4)) && pickCabinets(1, 99).length === 6);
check("pickCabinets varies with the seed", new Set(Array.from({length: 40}, (_, s) => pickCabinets(s, 3).map(c => c.id).join())).size > 10);
check("every cabinet is picked by some seed first (no dead colourway)", new Set(Array.from({length: 200}, (_, s) => pickCabinets(s, 1)[0].id)).size === CABINETS.length);

/* ---------- blocks and items ---------- */
const FACINGS = [0, 1, 2, 3];
check("four blocks per cabinet, in four facings, with the same game", CABINETS.every(c => FACINGS.every(f => {
  const id = ID[cabinetKey(c.id, f)], b = blocks[id];
  return id !== undefined && b.facing === f && b.cabinet === c.id && b.boxes.length === 3 && b.light > 0 && b.item === cabinetKey(c.id);
})));
const firstBlock = blocks.findIndex(b => b.key.startsWith(KEY_PREFIX));
check("the cabinet blocks are one run in the registry, in game then facing order", same(blocks.slice(firstBlock, firstBlock + 24).map(b => b.key), CABINETS.flatMap(c => FACINGS.map(f => cabinetKey(c.id, f)))) && firstBlock > 5000);
check("every cabinet block key is a cabinet key", blocks.filter(b => b.key.startsWith(KEY_PREFIX)).every(b => cabinetOfKey(b.key)?.id === b.cabinet));
const firstItem = items.findIndex(i => i?.key.startsWith(KEY_PREFIX));
check("six items, one per game, in one run", same(items.slice(firstItem, firstItem + 6).map(i => i.key), CABINETS.map(c => cabinetKey(c.id))));
check("each item places its block", CABINETS.every(c => items[ITEM[cabinetKey(c.id)]].block === ID[cabinetKey(c.id)]));
check("breaking any facing drops the one item", CABINETS.every(c => FACINGS.every(f => blocks[ID[cabinetKey(c.id, f)]].item === cabinetKey(c.id))));
check("placing faces the player (the front looks back at them)", CABINETS.every(c => FACINGS.every(f => placedId(blocks[ID[cabinetKey(c.id)]], {nx: 0, ny: 1, nz: 0}, f) === ID[cabinetKey(c.id, (f + 2) % 4)])));
check("the front tile is on the -z face of the root and the tiles are painted per game", CABINETS.every(c => {
  const boxes = cabinetBoxes(tileNames(c.id));
  return boxes.every(b => b[6][5] === tileNames(c.id).front && b[6][0] === tileNames(c.id).side);
}));


/* ---------- the right click ---------- */
const emitted = [], sounds = [], game = {emit: (type, data) => emitted.push([type, data]), sound: (...a) => sounds.push(a)};
check("a right click on a cabinet opens its game", useCabinet(game, {x: 1, y: 2, z: 3, id: ID.arcade_cab_tanks_e}) === true && emitted.length === 1 && emitted[0][0] === "cabinet" && emitted[0][1].id === "tanks" && sounds.length === 1);
check("a right click on stone does nothing", useCabinet(game, {x: 0, y: 0, z: 0, id: ID.stone}) === false && emitted.length === 1);

/* ---------- the overlay logic ---------- */
check("states: open, found, close", nextState(CLOSED, "open") === CHECKING && nextState(CHECKING, "found") === PLAYING && nextState(PLAYING, "close") === CLOSED);
check("states: missing, and the game leaving", nextState(CHECKING, "missing") === MISSING && nextState(MISSING, "close") === CLOSED && nextState(PLAYING, "left") === CLOSED);
check("an answer that arrives after the overlay closed changes nothing", nextState(CLOSED, "found") === CLOSED && nextState(CLOSED, "missing") === CLOSED);
check("closing while checking", nextState(CHECKING, "close") === CLOSED);
let threw = "";
try { nextState(PLAYING, "open"); } catch (error) { threw = error.message; }
check("an impossible event throws, naming both", threw.includes("open") && threw.includes(PLAYING), threw);
check("every state has a way to close", [CLOSED, CHECKING, PLAYING, MISSING].every(s => nextState(s, "close") === CLOSED));
check("pageTitle", pageTitle("<html><head><title>Penguin Pinball</title></head>") === "Penguin Pinball" && pageTitle("<p>no head</p>") === "" && pageTitle("<TITLE> x </TITLE>") === "x");
const OWN = "Penguin Voxel";
check("a sibling page is a sibling", isSibling({ok: true, html: "<title>Penguin Pinball</title>"}, OWN));
check("the dev server's fallback (our own page) is not", !isSibling({ok: true, html: `<title>${OWN}</title>`}, OWN));
check("a missing page and a page with no title are not", !isSibling({ok: false, html: "<title>Penguin Pinball</title>"}, OWN) && !isSibling({ok: true, html: "Not found"}, OWN));
check("every built sibling has its own title", CABINETS.every(c => {
  const html = fs.readFileSync(path.join(DOCS, c.id, "index.html"), "utf8");
  return isSibling({ok: true, html}, OWN);
}));
check("the voxel page is never taken for a sibling", !isSibling({ok: true, html: fs.readFileSync(path.join(DOCS, "..", "apps", "voxel", "index.html"), "utf8")}, OWN));
check("leftGame: hash and query stay, the hub is a leave", !leftGame("http://h/pinball/", "http://h/pinball/?table=2#play") && leftGame("http://h/pinball/", "http://h/") && leftGame("http://h/pinball/", "http://h/tanks/"));

/* ---------- Escape forwarding ---------- */
const frameListeners = [], page = [];
const frameWindow = {addEventListener: (type, fn, opts) => frameListeners.push({type, fn, opts}), removeEventListener: (type, fn) => { const at = frameListeners.findIndex(l => l.type === type && l.fn === fn); if (at >= 0) frameListeners.splice(at, 1); }};
const pageWindow = {dispatchEvent: event => page.push(event)};
const stop = forwardEscape(frameWindow, pageWindow, (type, init) => ({type, ...init}));
const key = (type, k) => ({type, key: k, code: k, repeat: false, stopped: false, prevented: false, preventDefault() { this.prevented = true; }, stopImmediatePropagation() { this.stopped = true; }});
const send = event => frameListeners.filter(l => l.type === event.type).forEach(l => l.fn(event));
const esc = key("keydown", "Escape"), other = key("keydown", "KeyW"), up = key("keyup", "Escape");
send(esc); send(other); send(up);
check("Escape down and up reach the page, in the capture phase", same(page.map(e => e.type), ["keydown", "keyup"]) && page.every(e => e.key === "Escape") && frameListeners.every(l => l.opts.capture));
check("the frame's own game never sees that Escape", esc.stopped && esc.prevented && up.stopped);
check("other keys stay in the frame", !other.stopped && page.length === 2);
stop();
check("stopping removes both listeners", frameListeners.length === 0);

console.log(failed ? `${failed} checks FAILED` : "all arcade cabinet checks passed");
process.exit(failed ? 1 : 0);
