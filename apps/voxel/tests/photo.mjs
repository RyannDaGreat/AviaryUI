// Photo mode (src/game/photo/index.js), no browser.
// Pure helpers, then the Photo class on a fake game: modes entered and left, the blur setting, the focus following the crosshair line, the picture download, and failures that are said and thrown.
// Run: node tests/photo.mjs     Exit code 1 when a check fails.
const {blurAperture, easeFocus, nearestHit, pictureName, photoHelp, Photo, DEFAULT_BLUR_STEPS, APERTURE_PER_STEP} = await import("../src/game/photo/index.js");
const {SPECTATOR} = await import("../src/game/spectator.js");
const {ACTIONS, defaultBindings} = await import("../src/game/input.js");

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

// ---- pure helpers ----
check("blurAperture: steps times the step size, 0 is off", near(blurAperture(4), 4 * APERTURE_PER_STEP) && blurAperture(0) === 0);
check("easeFocus: dt 0 keeps, a long time arrives, in between is between", easeFocus(10, 30, 0) === 10 && near(easeFocus(10, 30, 100), 30) && easeFocus(10, 30, 0.1) > 10 && easeFocus(10, 30, 0.1) < 30);
check("easeFocus: same result in one step or two half steps (frame rate independent)", near(easeFocus(10, 30, 0.2), easeFocus(easeFocus(10, 30, 0.1), 30, 0.1)));
check("nearestHit: the nearest of the hits, or far", nearestHit([{t: 12}, {t: 5}], 200) === 5 && nearestHit([null, null], 200) === 200 && nearestHit([{t: 500}], 200) === 200);
check("pictureName: a png named for the moment", pictureName(new Date("2026-12-24T10:30:15.250Z")) === "penguin-voxel-2026-12-24T10-30-15-250Z.png");
const keys = defaultBindings();
check("photoHelp names the keys", photoHelp(keys, true) === "Photo mode: Enter saves a picture, [ and ] change the blur, F2 leaves", photoHelp(keys, true));
check("photoHelp says when the card cannot blur", photoHelp(keys, false).includes("cannot blur"));
const bound = ACTIONS.map(a => a.key), photoKeys = ["photo", "photoSnap", "photoBlurLess", "photoBlurMore"].map(id => ACTIONS.find(a => a.id === id)?.key);
check("the four photo actions exist and their default keys are used by nothing else", photoKeys.every(Boolean) && photoKeys.every(k => bound.filter(b => b === k).length === 1), photoKeys.join(" "));

// ---- Photo on a fake game ----
/** Command. A game with what Photo reads: a player, the renderer's photo switch and camera, a world and creatures that answer a ray, a mode setter, a sound and message log. */
function fakeGame({canBlur = true, blockT = null, mobT = null} = {}) {
  const log = {says: [], sounds: [], modes: [], photoCalls: []};
  const g = {
    log, loading: false, backdrop: false, input: {bindings: keys},
    player: {mode: "creative", dead: false, eye: [0, 70, 0], dir: [0, 0, -1]},
    renderer: {camera: {far: 300}, setPhoto: on => { log.photoCalls.push(on); return on && canBlur; }, capturePicture: async () => ({blob: {size: 4321}, width: 640, height: 360})},
    world: {raycast: () => blockT === null ? null : {t: blockT}},
    mobs: {rayHit: () => mobT === null ? null : {t: mobT}},
    say: text => log.says.push(text), sound: name => log.sounds.push(name),
    setMode(mode) { log.modes.push(mode); g.player.mode = mode; },
  };
  return g;
}

let g = fakeGame({blockT: 40});
let photo = new Photo(g);
check("off: no hud, no blur, update does nothing", photo.hud() === null && photo.dof() === null && (photo.update(1), true) && g.log.modes.length === 0);
photo.enter();
check("enter: spectator mode, the renderer told, the keys said", photo.on && g.player.mode === SPECTATOR && g.log.photoCalls[0] === true && g.log.says.at(-1).startsWith("Photo mode:"), g.log.says.at(-1));
check("enter: focus starts on what the crosshair meets (the block at 40)", photo.focus === 40);
check("dof: the focus and the default blur", near(photo.dof().focus, 40) && near(photo.dof().aperture, blurAperture(DEFAULT_BLUR_STEPS)));
g.mobs.rayHit = () => ({t: 7});
for (let i = 0; i < 60; i++) photo.update(1 / 30);
check("update: the focus eases to a nearer creature on the line", near(photo.focus, 7, 0.01), String(photo.focus));
photo.changeBlur(-100);
check("blur never goes below 0 and 0 turns the lens off", photo.blur === 0 && photo.dof() === null && g.log.says.at(-1) === "Blur off");
photo.changeBlur(2);
check("blur steps up", photo.blur === 2 && g.log.says.at(-1) === "Blur 2");
photo.changeBlur(10000);
check("no upper limit on the blur", photo.blur === 10002);
photo.leave();
check("leave: back to the mode the player came from, the renderer told, off", !photo.on && g.player.mode === "creative" && g.log.photoCalls.at(-1) === false && photo.hud() === null);

g = fakeGame(); photo = new Photo(g);
g.player.mode = SPECTATOR; photo.enter(); photo.leave();
check("a player who was already a spectator stays one", g.log.modes.length === 0 && g.player.mode === SPECTATOR);

g = fakeGame(); photo = new Photo(g); photo.enter();
g.player.mode = "survival"; photo.update(0.016);
check("leaving spectator by another key ends photo mode and does not change the mode again", !photo.on && g.player.mode === "survival" && g.log.modes.length === 1);

g = fakeGame({canBlur: false}); photo = new Photo(g); photo.enter();
check("a card without half-float targets: photo mode works, the blur is off, and it says so", photo.on && photo.dof() === null && g.log.says.at(-1).includes("cannot blur"));

g = fakeGame(); g.loading = true; photo = new Photo(g); photo.enter();
check("cannot start while the world loads", !photo.on);
g = fakeGame(); g.player.dead = true; photo = new Photo(g); photo.enter();
check("cannot start when dead", !photo.on);

// snap needs a document for the download: a minimal one
const clicked = [];
globalThis.URL.createObjectURL = () => "blob:fake"; globalThis.URL.revokeObjectURL = () => {};
globalThis.document = {createElement: () => { const el = {click: () => clicked.push(el.download), remove() {}}; return el; }, body: {append() {}}};
g = fakeGame(); photo = new Photo(g); photo.enter();
const shot = await photo.snap();
check("snap: downloads a png, counts it, says its name and size", shot.width === 640 && clicked.length === 1 && clicked[0].endsWith(".png") && photo.shots === 1 && photo.hud().shots === 1 && g.log.says.at(-1).includes("640 x 360"), g.log.says.at(-1));
g.renderer.capturePicture = async () => { throw new Error("no canvas"); };
let thrown = null;
try { await photo.snap(); } catch (err) { thrown = err; }
check("snap: a failure is said in the game and thrown", thrown?.message === "no canvas" && g.log.says.at(-1) === "Could not save the picture: no canvas");
photo.leave();
check("snap: off does nothing", (await photo.snap()) === null && clicked.length === 1);


if (failed) { console.log(`${failed} check(s) failed`); process.exit(1); }
console.log("photo: all checks passed");
