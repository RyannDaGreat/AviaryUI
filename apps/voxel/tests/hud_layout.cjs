// Regression check (owner msgs 474 and 'the food symbol is still hovering above the number for the health symbol'): no two pieces of the survival HUD overlap.
// Measures the bounding box of every leaf piece of the status bar (icons, pips, numbers), the hotbar slots, the held-item name and the right-hand pills
// at three window sizes, with short and long numbers and at each UI scale, and fails when two pieces from DIFFERENT cells intersect or a piece sticks out
// of its bar. Pieces inside one cell (a meter's pips and its own number) are checked too: they must not intersect.
// Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):  NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/hud_layout.cjs <url> [outDir]
// SCALES=1,2 limits the UI scales; ONLY=busy,zone limits the cases. Prints one line per case (ok / FAIL with the pairs); the exit code is the number of failures.
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");

const BASE = process.argv[2] ?? "http://localhost:47615/";
const OUT = path.resolve(process.argv[3] ?? path.join(__dirname, "../../../agents/.scratchpad/hudfix295/shots"));
const SCALES = (process.env.SCALES ?? "1,2,3").split(",").map(Number);
const SIZES = [[1280, 720], [1920, 1080], [1024, 600]];
/** UI scales above this are not tried in the smallest window: at scale 3 a 1024x600 window is a 341x200 pixel-art screen with a three-line shortcut bar taking half of it (known limit, report). */
const MAX_SCALE_IN_SMALL_WINDOW = 2;
/**
 * Status numbers to try. `minHeight`: the case is skipped in shorter windows: six pills of 600 px each cannot stand side by side in a 1024 px wide window,
 * so five or more wide rows at once cannot fit a 600 px high one (known limit, agents/reports/hudfix295.md).
 * Numbers: normal, and the long ones the owner mentioned (health 100 and 1000, armour of 3 digits).
 */
const CASES = [
  {name: "normal", health: 20, hunger: 20, defense: 5, heldName: false},
  {name: "long", health: 1000, hunger: 1000, defense: 100, heldName: true},
  // every optional HUD row on at once: toast, sprint pill, compass, region, ammo, vehicle, boss, pickup, the cart ride
  {name: "busy", minHeight: 720, health: 100, hunger: 20, defense: 12, heldName: true, extra: {
    toast: "Saved the world", sprinting: true, speed: 9, pointer: {bearing: 0.5, distance: 1234}, region: "The Glass Moors", season: "Late autumn", chartedCount: 12, regionCharted: true,
    ammo: {gun: "Long Rifle", ammo: "rifle rounds", count: 24, mag: 5, magSize: 8, reload: 0},
    boss: {name: "The Hollow Colossus", health: 300, max: 500}, pickup: "Picked up 3 Iron Ingots",
    ride: {speed: 14, g: 2.4, lateral: 0.5, junction: {options: [-1, 0, 1], pick: 0}, held: false, coaster: false, end: false}}},
  {name: "zone", health: 20, hunger: 20, defense: 5, heldName: true, extra: {
    toast: "Saved the world", region: "The Glass Moors", season: "Late autumn", chartedCount: 12, regionCharted: true, pointer: {bearing: 0.5, distance: 1234},
    zone: {banner: true, name: "The Whispering Fen", danger: 3, max: 5, word: "Dangerous", color: "#c44", alpha: 1}}},
  // the right-hand column at its tallest, in a vehicle (a ride and a vehicle never happen together)
  {name: "vehicle", minHeight: 720, health: 20, hunger: 20, defense: 5, heldName: true, extra: {
    pointer: {bearing: 0.5, distance: 1234}, region: "The Glass Moors", season: "Late autumn", chartedCount: 12, regionCharted: true,
    ammo: {gun: "Long Rifle", ammo: "rifle rounds", count: 24, mag: 5, magSize: 8, reload: 0}, vehicle: {name: "Field Tank", speed: 12, fuel: 40, fuelMax: 100, shells: 6, reload: 0, siren: false},
    boss: {name: "The Hollow Colossus", health: 300, max: 500}, pickup: "Picked up 3 Iron Ingots"}},
  {name: "mid", health: 100, hunger: 20, defense: 12, heldName: true},
];
const SCALE_KEY = "penguin-voxel-ui-scale";
const TOLERANCE = 0.5;  // sub-pixel rounding of getBoundingClientRect
const SETTLE_MS = 500;
fs.mkdirSync(OUT, {recursive: true});
const wait = ms => new Promise(r => setTimeout(r, ms));
let failed = 0;

/**
 * Page-side. Every piece of the HUD that must not overlap another: [name, rect]. A piece is a leaf that draws something
 * (icon, pip row, number, hotbar slot, pill). Containers (the bar, the meter box) are not pieces; they are the "bar" a piece must stay inside.
 */
const measure = () => {
  const r = e => { const b = e.getBoundingClientRect(); return {left: b.left, right: b.right, top: b.top, bottom: b.bottom}; };
  const pieces = [];
  const add = (name, e) => { if (e && e.getBoundingClientRect().width > 0) pieces.push({name, ...r(e), clipped: e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1}); };  // clipped: its content is bigger than its box (text cut off or wrapped out of sight)
  const bar = document.querySelector('.hud-bottom [aria-label="Status"]');
  if (!bar) return null;
  [...bar.children].forEach((cell, i) => {
    if (cell.classList.contains("meter")) {
      add(`cell${i} ${cell.getAttribute("aria-label")} pips`, cell.querySelector(".pips"));
      add(`cell${i} ${cell.getAttribute("aria-label")} number`, cell.querySelector(".value"));
    } else add(`cell${i} ${cell.getAttribute("aria-label") ?? cell.title ?? cell.className}`, cell);
  });
  document.querySelectorAll('.hud-bottom [aria-label="Hotbar"] .slot').forEach((s, i) => add(`slot${i}`, s));
  add("held name", document.querySelector(".hud-item-name"));
  add("held desc", document.querySelector(".hud-item-desc"));
  document.querySelectorAll(".hud-right > *").forEach((e, i) => add(`pill${i} ${e.getAttribute("aria-label") ?? ""}`, e));
  document.querySelectorAll(".hud-top > :not(.ride-hud)").forEach((e, i) => add(`top${i}`, e));
  document.querySelectorAll(".ride-hud > *").forEach((e, i) => add(`ride${i}`, e));
  document.querySelectorAll(".hud-left > *").forEach((e, i) => add(`left${i}`, e));
  add("zone card", document.querySelector(".zone-card"));
  add("chat", document.querySelector(".chat"));
  // stage: the game view, the window minus the shortcut bar (and any banner above it)
  const probe = document.createElement("i"); probe.style.cssText = "position:absolute;width:var(--line-width)"; document.body.append(probe);
  const seam = probe.getBoundingClientRect().width; probe.remove();  // bordered cells share one line: Aviary overlaps neighbours by exactly this
  return {seam, pieces, bar: r(bar), stage: r(document.querySelector(".hud")), hotbar: r(document.querySelector('.hud-bottom [aria-label="Hotbar"]'))};
};

/** Pure function. The failures of one measurement: pairs of intersecting pieces and pieces outside their bar. */
const problems = m => {
  if (!m) return ["status bar not found"];
  const out = [], p = m.pieces;
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
    const a = p[i], b = p[j];
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (w > TOLERANCE + m.seam && h > TOLERANCE) out.push(`"${a.name}" overlaps "${b.name}" by ${w.toFixed(1)}x${h.toFixed(1)}`);
  }
  for (const a of p.filter(x => x.clipped)) out.push(`"${a.name}" is clipped: its content does not fit its box`);
  for (const a of p.filter(x => x.name.startsWith("cell"))) if (a.left < m.bar.left - TOLERANCE || a.right > m.bar.right + TOLERANCE) out.push(`"${a.name}" sticks out of the status bar (${a.left.toFixed(1)}..${a.right.toFixed(1)} vs ${m.bar.left.toFixed(1)}..${m.bar.right.toFixed(1)})`);
  for (const a of p) if (a.left < m.stage.left - TOLERANCE || a.right > m.stage.right + TOLERANCE || a.top < m.stage.top - TOLERANCE || a.bottom > m.stage.bottom + TOLERANCE) out.push(`"${a.name}" is outside the game view`);
  return out;
};

(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 300000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  try {
    for (const scale of SCALES) {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      await page.setViewport({width: 1280, height: 720});
      await page.evaluateOnNewDocument((k, v) => localStorage.setItem(k, v), SCALE_KEY, String(scale));
      await page.goto(`${BASE}?theme=dark&backdrop=off`, {waitUntil: "load"});
      await page.waitForFunction("window.__voxel", {timeout: 60000});
      await page.evaluate(async () => {
        const w = ms => new Promise(r => setTimeout(r, ms));
        __voxel.startWorld({name: "t", seed: "penguin", mode: "survival", time: 0.3});
        const g = __voxel.game; g.input.scripted = true;
        while (!g.world || g.loading || !g.hud) await w(100);
        await w(500);
      });
      for (const c of CASES.filter(c => !process.env.ONLY || process.env.ONLY.split(",").includes(c.name))) {
        // the game sends the HUD snapshot through onHud: wrap it once and overwrite the status numbers (and the held name) with this case's values
        await page.evaluate(c => {
          const g = __voxel.game;
          if (!g.__hudOrig) { g.__hudOrig = g.onHud; g.onHud = h => g.__hudOrig({...h, ...window.__hudOverride}); }
          window.__hudOverride = {health: c.health, maxHealth: Math.max(20, c.health), hunger: c.hunger, maxHunger: Math.max(20, c.hunger), saturation: 0, defense: c.defense, ...c.extra, heldName: c.heldName ? "Iron Pickaxe of Long Names" : ""};
        }, c);
        for (const [w, h] of SIZES.filter(([, h]) => h >= (c.minHeight ?? 0) && (h >= 720 || scale <= MAX_SCALE_IN_SMALL_WINDOW))) {
          await page.setViewport({width: w, height: h});
          await page.evaluate(() => window.dispatchEvent(new Event("resize")));
          await wait(SETTLE_MS);
          const m = await page.evaluate(measure);
          const bad = problems(m);
          const name = `s${scale}_${w}x${h}_${c.name}`;
          if (bad.length) failed++;
          console.log(bad.length ? "FAIL" : "ok  ", name, bad.length ? "\n  " + bad.join("\n  ") : `${m.pieces.length} pieces`);
          if (bad.length || process.env.SHOTS) await page.screenshot({path: path.join(OUT, `${name}.png`)});
        }
      }
      if (errors.length) { failed++; console.log("FAIL page errors at scale", scale, errors.slice(0, 5)); }
      await page.close();
    }
  } finally { await browser.close(); }
  console.log(failed ? `${failed} failure(s)` : "all ok");
  process.exit(failed);
})();
