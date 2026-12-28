// Renders one song of the game's music from its Penguin Beats source to the shipped opus, and checks it.
//
//   node apps/voxel/tools/music/render.mjs <theme>/<name> [--tail=6] [--lufs=-18] [--mono] [--bitrate=96k] [--skip-render] [--source=FILE]
//
// Source: apps/voxel/tools/music/<theme>/<name>.pbeats (a Penguin Beats project file) or <name>.mjs (a module whose default export
// `build()` returns a project, written with the factories of apps/beats/src/model/project.js and src/demos/compose.js).
// Output: apps/voxel/public/audio/music/<theme>/<name>.opus, plus the WAV render in agents/.scratchpad/music/<theme>/<name>.wav.
//
// How: Penguin Beats renders offline with the browser's OfflineAudioContext, so this starts the Beats dev server (Vite, a free port
// from 33000 to 38999), opens it in headless Chromium (puppeteer from apps/beats), calls `__engine.renderWav(project)` (the same
// render as File > Export WAV) and saves the WAV. finish.py then makes the loop seamless, sets the loudness, encodes opus and runs
// the analysis. --skip-render runs only finish.py on the WAV already there. On the shared build machine run the command through
// agents/.scratchpad/tools/browser_slot.sh (RAM limiter for Chromium).
import {createRequire} from "node:module";
import {execFileSync} from "node:child_process";
import {createServer as createNetServer} from "node:net";
import {existsSync, mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {dirname, join, resolve} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../../..");  // the repo root: tools/music -> tools -> voxel -> apps -> root
const BEATS = join(ROOT, "apps/beats");
const WAV_DIR = join(ROOT, "agents/.scratchpad/music");
const OPUS_DIR = join(ROOT, "apps/voxel/public/audio/music");
const PORT_RANGE = {from: 33000, to: 38999};  // the ports the agents of this repo may use
const NAV_TIMEOUT_MS = 300000;
const RENDER_TIMEOUT_MS = 3600000;  // a long song with WebSurge channels renders for many minutes
const CHUNK_BYTES = 6 * 1024 * 1024;  // base64 characters per page-to-node transfer: the WAV of a 3 minute song is 35 MB
const DEFAULT_TAIL_SECONDS = 6;

/**
 * Pure function. The command-line options of the form --name=value and --flag.
 *
 * @example parseArgs(["meadow/a", "--tail=4", "--mono"])  // {_: ["meadow/a"], tail: "4", mono: true}
 */
export function parseArgs(argv) {
  const out = {_: []};
  for (const arg of argv) {
    const match = /^--([\w-]+)(?:=(.*))?$/.exec(arg);
    if (match) out[match[1]] = match[2] ?? true; else out._.push(arg);
  }
  return out;
}

/** Query. A port in the allowed range that nothing listens on. */
async function freePort() {
  for (let attempt = 0; attempt < 200; attempt++) {
    const port = PORT_RANGE.from + Math.floor(Math.random() * (PORT_RANGE.to - PORT_RANGE.from + 1));
    const free = await new Promise(done => { const s = createNetServer().once("error", () => done(false)).once("listening", () => s.close(() => done(true))).listen(port, "127.0.0.1"); });
    if (free) return port;
  }
  throw new Error(`render: no free port between ${PORT_RANGE.from} and ${PORT_RANGE.to} after 200 tries`);
}

/** Query, async. The project of a song source: a .pbeats file parsed, or a .mjs module's `build()`. */
async function loadProject(base, file = null) {
  if (file) return file.endsWith(".pbeats") ? JSON.parse(readFileSync(file, "utf8")) : (await import(pathToFileURL(resolve(file)))).default();
  if (existsSync(`${base}.pbeats`)) return JSON.parse(readFileSync(`${base}.pbeats`, "utf8"));
  if (existsSync(`${base}.mjs`)) return (await import(pathToFileURL(`${base}.mjs`))).default();
  throw new Error(`render: no source for this song: put ${base}.pbeats or ${base}.mjs there`);
}

/** Command, async. Renders the project to a 16-bit stereo WAV in the Beats page and writes it. Returns the WAV's path. */
export async function renderWav(project, wavPath, tail) {
  const require = createRequire(join(BEATS, "package.json"));
  const puppeteer = require("puppeteer");
  const {createServer} = await import(pathToFileURL(require.resolve("vite")));
  const port = await freePort();
  const server = await createServer({root: BEATS, server: {host: "127.0.0.1", port, strictPort: true}, logLevel: "warn"});
  await server.listen();
  const browser = await puppeteer.launch({headless: true, protocolTimeout: RENDER_TIMEOUT_MS, args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"]});
  try {
    const page = await browser.newPage();
    const problems = [];
    page.on("console", m => { if (m.type() === "error") problems.push(m.text()); });
    page.on("pageerror", e => problems.push(e.message));
    await page.goto(`http://127.0.0.1:${port}/?demo=none`, {waitUntil: "load", timeout: NAV_TIMEOUT_MS});
    await page.waitForFunction("globalThis.__engine", {timeout: NAV_TIMEOUT_MS});
    const t0 = Date.now();
    const size = await page.evaluate(async (project, tailSeconds, chunk) => {
      const blob = await __engine.renderWav(project, {mode: "song", tailSeconds});
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let text = "";
      for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      globalThis.__wav = btoa(text);
      return globalThis.__wav.length;
    }, project, tail, CHUNK_BYTES);
    const parts = [];
    for (let at = 0; at < size; at += CHUNK_BYTES) parts.push(Buffer.from(await page.evaluate((a, n) => globalThis.__wav.slice(a, a + n), at, CHUNK_BYTES), "base64"));
    mkdirSync(dirname(wavPath), {recursive: true});
    writeFileSync(wavPath, Buffer.concat(parts));
    console.log(`render: ${wavPath} (${(Buffer.concat(parts).length / 1048576).toFixed(1)} MB) rendered in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    if (problems.length) throw new Error(`render: the Beats page logged errors:\n${problems.join("\n")}`);
  } finally {
    await browser.close();
    await server.close();
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const [song] = args._;
  if (!/^[\w-]+\/[\w-]+$/.test(song ?? "")) throw new Error("usage: node apps/voxel/tools/music/render.mjs <theme>/<name> [--tail=6] [--lufs=-18] [--mono] [--bitrate=96k] [--skip-render] [--source=FILE]");
  const tail = Number(args.tail ?? DEFAULT_TAIL_SECONDS), wavPath = join(WAV_DIR, `${song}.wav`);
  if (!args["skip-render"]) await renderWav(await loadProject(join(HERE, song), args.source), wavPath, tail);
  else if (!existsSync(wavPath)) throw new Error(`render: --skip-render but ${wavPath} does not exist`);
  const finishArgs = [join(HERE, "finish.py"), wavPath, join(OPUS_DIR, `${song}.opus`), `--tail=${tail}`];
  if (args.lufs) finishArgs.push(`--target_lufs=${args.lufs}`);
  if (args.mono) finishArgs.push("--mono");
  if (args.bitrate) finishArgs.push(`--bitrate=${args.bitrate}`);
  execFileSync("python3", finishArgs, {stdio: "inherit", cwd: HERE});  // throws (exit 1) when a check fails: the opus is written anyway, so it can be listened to
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch(error => { console.error(error); process.exit(1); });
