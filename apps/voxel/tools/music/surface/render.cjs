/**
 * Render surface songs: build the Penguin Beats project of each song in Node, render it offline in headless Chromium with the
 * Penguin Beats engine (OfflineAudioContext, WebSurge presets), then run finish.py (loop wrap, loudness, limiter, Opus, analysis).
 *
 * One command, from the repo root (installs: `npm install` in apps/beats; needs ffmpeg with libopus, python3 with numpy, scipy,
 * pyloudnorm, fire):
 *     node apps/voxel/tools/music/surface/render.cjs <song id>...  [--url=http://host:port]
 * A song id is a file in songs/ (`morning-clover`). Without --url a Vite dev server for apps/beats is started and stopped here
 * (the engine is exposed as `__engine` in dev builds only). Output: apps/voxel/public/audio/music/<theme>/<id>.opus, its sidecar
 * apps/voxel/src/game/music/songs/<theme>/<id>.json (title, theme, pool from the song's META; `exclusive`: the new song replaces the
 * old generated pieces of that theme and pool; the loop is the whole file), the
 * rendered WAV in agents/.scratchpad/music_wav/ and the analysis JSON in agents/.scratchpad/music_analysis/.
 * Nobody listens to these: the analysis (loudness, true peak, seam, bands, silence) is the check.
 */
const {spawn, spawnSync} = require("node:child_process");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const {pathToFileURL} = require("node:url");

const REPO = path.resolve(__dirname, "../../../../..");
const BEATS = path.join(REPO, "apps/beats");
const SONGS = path.join(__dirname, "songs");
const OUT_ROOT = path.join(REPO, "apps/voxel/public/audio/music");
const WAV_DIR = path.join(REPO, "agents/.scratchpad/music_wav");
const ANALYSIS_DIR = path.join(REPO, "agents/.scratchpad/music_analysis");
const SIDECAR_ROOT = path.join(REPO, "apps/voxel/src/game/music/songs");
/** Seconds rendered after the song ends: the reverb (decay up to 9 s) and the longest release; finish.py adds it onto the head. */
const TAIL_SECONDS = 14;
/** Bytes of WAV moved from the page per call (base64 over the DevTools protocol). */
const CHUNK_BYTES = 3 * 1024 * 1024;
const SERVER_START_TIMEOUT_MS = 120000;
const PPQ = 96;

/** Command. Find a free TCP port. */
function freePort() {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => { const {port} = server.address(); server.close(() => resolve(port)); });
  });
}

/** Command. Start the apps/beats dev server; resolves {url, stop} once Vite prints its ready line. */
async function startServer() {
  const port = await freePort();
  const child = spawn(path.join(BEATS, "node_modules/.bin/vite"), ["--host", "127.0.0.1", "--port", String(port), "--strictPort"], {cwd: BEATS, stdio: ["ignore", "pipe", "inherit"]});
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Vite did not start")), SERVER_START_TIMEOUT_MS);
    child.stdout.on("data", chunk => { process.stdout.write(chunk); if (/ready in/.test(String(chunk))) { clearTimeout(timer); resolve(); } });
    child.on("exit", code => reject(new Error(`Vite exited with ${code}`)));
  });
  return {url: `http://127.0.0.1:${port}`, stop: () => child.kill()};
}

/** Pure function. Seconds of a project's arrangement (the last clip end). */
function songSeconds(project) {
  const ticks = Math.max(...project.clips.map(clip => clip.start + clip.length));
  return ticks * 60 / project.bpm / PPQ;
}

/** Command, async. Render one built project in the page and return the WAV bytes. */
async function renderInPage(page, project) {
  const size = await page.evaluate(async (project, tailSeconds) => {
    globalThis.__lastWav = await globalThis.__engine.renderWav(project, {mode: "song", tailSeconds});
    return globalThis.__lastWav.size;
  }, project, TAIL_SECONDS);
  const parts = [];
  for (let offset = 0; offset < size; offset += CHUNK_BYTES) {
    const base64 = await page.evaluate(async (offset, count) => {
      const bytes = new Uint8Array(await globalThis.__lastWav.slice(offset, offset + count).arrayBuffer());
      let text = "";
      for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
      return btoa(text);
    }, offset, CHUNK_BYTES);
    parts.push(Buffer.from(base64, "base64"));
  }
  return Buffer.concat(parts);
}

async function main() {
  const args = process.argv.slice(2);
  const urlFlag = args.find(arg => arg.startsWith("--url="));
  const ids = args.filter(arg => !arg.startsWith("--"));
  if (!ids.length) throw new Error("usage: node render.cjs <song id>... [--url=http://host:port]");
  const puppeteer = require(path.join(BEATS, "node_modules/puppeteer"));
  const server = urlFlag ? {url: urlFlag.slice("--url=".length), stop: () => {}} : await startServer();
  const browser = await puppeteer.launch({headless: true, args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"]});
  try {
    const page = await browser.newPage();
    page.on("console", message => { if (["error", "warning"].includes(message.type())) console.log(`[console.${message.type()}]`, message.text()); });
    page.on("pageerror", error => { throw error; });
    await page.goto(`${server.url}/?demo=none`, {waitUntil: "networkidle0"});
    await page.evaluate(async () => { await globalThis.__engine.start(); });
    for (const id of ids) {
      const started = Date.now();
      const song = await import(pathToFileURL(path.join(SONGS, `${id}.mjs`)).href);
      const project = song.build();
      const seconds = songSeconds(project);
      const wav = await renderInPage(page, project);
      fs.mkdirSync(WAV_DIR, {recursive: true});
      const wavPath = path.join(WAV_DIR, `${id}.wav`);
      fs.writeFileSync(wavPath, wav);
      console.log(`${id}: ${seconds.toFixed(1)} s song, ${wav.length} bytes WAV, rendered in ${((Date.now() - started) / 1000).toFixed(0)} s`);
      const out = path.join(OUT_ROOT, song.META.theme, `${id}.opus`);
      const finish = spawnSync("python3", [path.join(__dirname, "finish.py"), wavPath, out, `--seconds=${seconds}`], {encoding: "utf8", stdio: ["ignore", "pipe", "inherit"]});
      if (finish.status !== 0) throw new Error(`finish.py failed for ${id}`);
      process.stdout.write(finish.stdout);
      const {title, theme, pool} = song.META;
      fs.mkdirSync(path.join(SIDECAR_ROOT, theme), {recursive: true});
      fs.writeFileSync(path.join(SIDECAR_ROOT, theme, `${id}.json`), JSON.stringify({title, theme, pool, exclusive: true}, null, 2) + "\n");
      fs.mkdirSync(ANALYSIS_DIR, {recursive: true});
      fs.writeFileSync(path.join(ANALYSIS_DIR, `${id}.json`), finish.stdout);
    }
  } finally {
    await browser.close();
    server.stop();
  }
}

main().then(() => process.exit(0), error => { console.error(error); process.exit(1); });
