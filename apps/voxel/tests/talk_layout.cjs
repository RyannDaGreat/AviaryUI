// Layout check of the villager talk window (ui/Talk.svelte, talk/): the longest lines the table can make fit the window at every UI scale, in a 1024x600 window and a
// small and a large one. For each case it opens the window with the worst-case talk (a long name, the three longest lines, four replies of the longest wording) and fails when
// the window sticks out of the viewport, a reply button is clipped, covered or outside the viewport, or the text is cut off sideways.
// Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):  NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/talk_layout.cjs <url> [outDir]
// SCALES=1,2 limits the UI scales; SIZES=1024x600 limits the window sizes. Prints one line per case; the exit code is the number of failures.
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");

const BASE = process.argv[2] ?? "http://localhost:47615/";
const OUT = path.resolve(process.argv[3] ?? path.join(__dirname, "../../../agents/.scratchpad/talk295/layout"));
const SCALES = (process.env.SCALES ?? "1,2,3").split(",").map(Number);
const SIZES = (process.env.SIZES ?? "1024x600,1280x720,800x480").split(",").map(s => s.split("x").map(Number));
const SCALE_KEY = "penguin-voxel-ui-scale";
const LOAD_LIMIT_MS = 480000, POLL_MS = 3000, SETTLE_MS = 700, TOLERANCE = 0.5;
/** What a place hint can say at its longest ("north-east, about 2000 steps") and the longest name of a landmark. */
const LONGEST_WHERE = "north-east, about 2000 steps", LONGEST_PLACE = "an orchard keeper's hut";
fs.mkdirSync(OUT, {recursive: true});
const wait = ms => new Promise(r => setTimeout(r, ms));
let failed = 0;

/** Page-side. The problems of the open talk window: a list of strings (empty when it fits). */
const measure = () => {
  const d = document.querySelector("dialog[open] .talk-body")?.closest("dialog");
  if (!d) return ["no talk window is open"];
  const problems = [], r = d.getBoundingClientRect(), W = innerWidth, H = innerHeight;
  if (r.left < 0 || r.top < 0 || r.right > W + 0.5 || r.bottom > H + 0.5) problems.push(`window ${Math.round(r.left)},${Math.round(r.top)}-${Math.round(r.right)},${Math.round(r.bottom)} sticks out of ${W}x${H}`);
  const body = d.querySelector(".talk-body");
  if (body.scrollWidth > body.clientWidth + 1) problems.push(`text is cut off sideways (${body.scrollWidth} > ${body.clientWidth})`);
  for (const b of d.querySelectorAll(".talk-choice")) {
    b.scrollIntoView({block: "nearest"});  // a long talk scrolls inside the window: every reply must be reachable, so each is checked after scrolling to it
    const q = b.getBoundingClientRect(), cx = (q.left + q.right) / 2, cy = (q.top + q.bottom) / 2;
    if (q.left < -0.5 || q.right > W + 0.5 || q.top < -0.5 || q.bottom > H + 0.5) problems.push(`reply "${b.textContent}" is outside the viewport`);
    else { const top = document.elementFromPoint(cx, cy); if (!b.contains(top)) problems.push(`reply "${b.textContent}" is covered or clipped`); }
    if (b.scrollWidth > b.clientWidth + 1) problems.push(`reply "${b.textContent}" is cut off (${b.scrollWidth} > ${b.clientWidth})`);
  }
  for (const l of d.querySelectorAll(".talk-line")) { const q = l.getBoundingClientRect(); if (q.bottom > H + 0.5 || q.right > W + 0.5) problems.push("a line is outside the viewport"); }
  return problems;
};

(async () => {
  const {TEMPLATES, LANDMARKS, ASKS, TRADE_ASKS, BYE_ASKS} = await import(path.resolve(__dirname, "../src/game/talk/lines.js"));
  const fillWorst = t => t.replaceAll("{where}", LONGEST_WHERE).replaceAll("{place}", LONGEST_PLACE).replaceAll("{Place}", "An orchard keeper's hut").replace(/\{([A-Za-z]+)\}/g, (w, k) => k.length > 6 ? "Thimblewick" : "Brookmere").replace(/\{([^{}|]*\|[^{}]*)\}/g, (w, g) => g.split("|").sort((a, b) => b.length - a.length)[0]);
  const all = [...Object.values(TEMPLATES).flat().map(t => t.text), ...LANDMARKS.flatMap(l => l.says)].map(fillWorst).sort((a, b) => b.length - a.length);
  const longest = (list, n) => [...list].sort((a, b) => b.length - a.length).slice(0, n);
  const worst = {name: "Wren Thimblewick the shopkeeper", lines: longest(all, 3), choices: [...Object.values(ASKS).map(a => longest(a, 1)[0]), longest(TRADE_ASKS, 1)[0], longest(BYE_ASKS, 1)[0]].sort((a, b) => b.length - a.length).slice(0, 4).map((text, index) => ({text, index}))};
  console.log("worst case:", JSON.stringify({lines: worst.lines.map(l => l.length), choices: worst.choices.map(c => c.text)}));
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 1800000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  try {
    for (const scale of SCALES) {
      const page = await browser.newPage();
      await page.setViewport({width: 1024, height: 600});
      page.on("pageerror", e => console.log("pageerror", e.message));
      await page.evaluateOnNewDocument((key, v) => localStorage.setItem(key, v), SCALE_KEY, String(scale));
      await page.goto(`${BASE}index.html?theme=dark&backdrop=off`, {waitUntil: "load"});
      await page.waitForFunction("window.__voxel", {timeout: 100000});
      await page.evaluate(() => { __voxel.startWorld({name: "t", seed: "penguin", mode: "survival", time: 0.3}); });
      for (let t = 0; ; t += POLL_MS) {
        if (await page.evaluate("!!(__voxel.game?.world && !__voxel.game.loading && __voxel.game.hud)")) break;
        if (t > LOAD_LIMIT_MS) throw new Error("world did not load in time");
        await wait(POLL_MS);
      }
      for (const [w, h] of SIZES) {
        await page.setViewport({width: w, height: h});
        await wait(SETTLE_MS);
        await page.evaluate(talk => { const g = __voxel.game; g.emit("vg-talk", talk); }, worst);
        await wait(SETTLE_MS);
        const problems = await page.evaluate(measure), name = `scale${scale}_${w}x${h}`;
        await page.screenshot({path: path.join(OUT, `${name}.png`)});
        console.log(problems.length ? `FAIL ${name}: ${problems.join("; ")}` : `ok   ${name}`);
        failed += problems.length ? 1 : 0;
        await page.keyboard.press("Escape");
        await wait(SETTLE_MS);
      }
      await page.close();
    }
  } finally { await browser.close(); }
  console.log(failed ? `${failed} failing case(s)` : "all cases fit");
  process.exit(failed);
})().catch(e => { console.error("SCRIPT ERROR", e); process.exit(99); });
