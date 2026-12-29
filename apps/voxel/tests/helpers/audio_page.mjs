/**
 * Node side of the loudness tests: serves apps/voxel with vite (bare imports and CommonJS packages resolve as in the game) on a free local
 * port, opens `audio_page.html` in headless Chrome and hands the page to the caller; there `window.OA` is `offline_audio.mjs`.
 * Needs puppeteer (NODE_PATH, as the other browser tests).
 */
import {createServer as netServer} from "node:net";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
import {dirname, join} from "node:path";
import {createServer as viteServer} from "vite";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PORT_FROM = 49400, PORT_TO = 49900; // far from the dev server (49320), the docs server (28880) and the peek port (28700)
const PAGE_LOAD_MS = 120000; // the first load transforms the audio modules (a few hundred files)

/** Query, async. A free port in [PORT_FROM, PORT_TO]; throws when none is free. */
async function freePort() {
  for (let i = 0; i < 200; i++) {
    const port = PORT_FROM + Math.floor(Math.random() * (PORT_TO - PORT_FROM + 1));
    const free = await new Promise(done => { const s = netServer().once("error", () => done(false)).once("listening", () => s.close(() => done(true))).listen(port, "127.0.0.1"); });
    if (free) return port;
  }
  throw new Error(`audio_page: no free port in ${PORT_FROM}-${PORT_TO}`);
}

/**
 * Command, async. Runs `fn(page)` with a headless Chrome page on which `window.OA` is the offline audio module; stops the browser and the
 * server after. A page error or console error throws.
 *
 * @param {(page: object) => Promise<any>} fn
 * @returns {Promise<any>} what fn returned
 */
export async function withAudioPage(fn) {
  const puppeteer = createRequire(import.meta.url)("puppeteer");
  const port = await freePort();
  const server = await viteServer({root: ROOT, configFile: false, logLevel: "error", optimizeDeps: {noDiscovery: true, include: ["alea", "simplex-noise"]} /* no scan of the other pages; alea is CommonJS */, server: {host: "127.0.0.1", port, strictPort: true, watch: null /* a test never edits files: watching them only uses up the machine's inotify watchers (ENOSPC) */}});
  await server.listen();
  const browser = await puppeteer.launch({args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"]});
  try {
    const page = await browser.newPage();
    page.on("pageerror", e => { throw e; });
    page.on("console", m => { if (m.type() === "error" && !m.location().url?.endsWith("/favicon.ico")) throw new Error(`page console error: ${m.text()} (${m.location().url})`); }); // the favicon of a test page is not a fault
    await page.goto(`http://127.0.0.1:${port}/tests/helpers/audio_page.html`);
    await page.waitForFunction("window.ready === true", {timeout: PAGE_LOAD_MS});
    return await fn(page);
  } finally { await browser.close(); await server.close(); }
}
