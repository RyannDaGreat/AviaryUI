// Library thumbnails for the media bin: procedural scenes rendered by one small shared compositor, titles drawn with
// Canvas 2D. Rendering is queued (one thumbnail per animation frame) so opening the Scenes tab never stalls the app.
import {Compositor} from "../engine/renderer.js";
import {GENERATORS, generatorDefaults} from "../engine/generators.js";
import {defaultTitle, drawTitle, fontsReady} from "../engine/titles.js";
import {newProject, newMedia, newClip} from "../model/project.js";

const THUMB_WIDTH = 320, THUMB_HEIGHT = 180;  // twice the tile's CSS size, sharp on high-density screens
const SCENE_TIME = 3;  // seconds into a scene: past any fade-in, most scenes are in full swing
const ANIMATE_FPS = 15;  // hover preview rate: smooth enough to read the motion, light on the GPU
const cache = new Map();
let compositor = null, queue = Promise.resolve();

/**
 * Near-pure function (new ids). A one-clip project showing a generator scene, for thumbnails.
 *
 * @param {string} id - Generator id
 * @returns {object} Project
 *
 * @example sceneProject("aurora").clips // one clip of a generator media
 */
export function sceneProject(id) {
  const spec = GENERATORS.find(entry => entry.id === id);
  const project = newProject({width: THUMB_WIDTH, height: THUMB_HEIGHT});
  const media = newMedia({name: spec.name, kind: "generator", source: {type: "generator", generator: id, params: generatorDefaults(spec)}});
  const clip = newClip({trackId: project.tracks[1].id, kind: "media", mediaId: media.id, start: 0, duration: 1e9});
  project.media[media.id] = media;
  project.clips[clip.id] = clip;
  return project;
}

/** Query. The shared thumbnail compositor (made on first use). */
function sharedCompositor() {
  if (!compositor) {
    compositor = new Compositor(new OffscreenCanvas(THUMB_WIDTH, THUMB_HEIGHT));
    compositor.setSize(THUMB_WIDTH, THUMB_HEIGHT);
  }
  return compositor;
}

/** Command. Renders a scene at time t and returns its pixels as an ImageBitmap. */
function renderScene(project, t) {
  const target = sharedCompositor();
  target.render(project, t, {frameFor: () => null});
  return createImageBitmap(target.canvas);
}

/** Command. Draws a title preset at the moment it is fully on screen. */
async function renderTitle(preset) {
  await fontsReady();
  const title = defaultTitle(preset);
  const canvas = new OffscreenCanvas(THUMB_WIDTH, THUMB_HEIGHT);
  const duration = title.inDuration + title.outDuration + 2;
  drawTitle(canvas.getContext("2d"), title, title.inDuration + 0.5, duration, THUMB_WIDTH, THUMB_HEIGHT);
  return createImageBitmap(canvas);
}

/**
 * Command (renders on first call, cached after). The thumbnail of a library entry.
 *
 * @param {{kind: "scene"|"title", id: string}} spec
 * @returns {Promise<ImageBitmap>}
 */
export function thumbnailFor({kind, id}) {
  const key = `${kind}:${id}`;
  if (!cache.has(key)) {
    const job = queue.then(() => new Promise(resolve => requestAnimationFrame(resolve)))
      .then(() => kind === "scene" ? renderScene(sceneProject(id), SCENE_TIME) : renderTitle(id));
    queue = job.catch(() => {});  // the queue goes on after a failed thumbnail; the failure itself is reported below
    cache.set(key, job.catch(error => { console.error(`Thumbnail ${key} failed:`, error); return null; }));
  }
  return cache.get(key);
}

/**
 * Command. Plays a scene in a tile's canvas until the returned stop function is called.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {string} id - Generator id
 * @returns {() => void} stop
 */
export function animateTile(canvas, id) {
  const project = sceneProject(id), ctx = canvas.getContext("2d"), started = performance.now();
  let running = true, last = 0;
  const frame = now => {
    if (!running) return;
    if (now - last >= 1000 / ANIMATE_FPS) {
      last = now;
      sharedCompositor().render(project, SCENE_TIME + (now - started) / 1000, {frameFor: () => null});
      ctx.drawImage(sharedCompositor().canvas, 0, 0, canvas.width, canvas.height);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return () => { running = false; };
}
