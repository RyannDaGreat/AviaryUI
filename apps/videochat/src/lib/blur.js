/**
 * Background blur for a video chat.
 *
 * Takes the camera track, segments the person with MediaPipe's selfie segmenter (model and wasm are bundled in
 * public/mediapipe/, nothing is fetched from the internet) and returns a new track from a canvas: background blurred,
 * person sharp.
 *
 * Per frame: camera -> small canvas (SEG_WIDTH wide, same aspect) -> segmenter -> person-probability mask -> mask is
 * temporally smoothed and contrast-shaped -> output = blurred small canvas scaled up, with the sharp camera frame
 * clipped by the mask drawn on top.
 */
import { FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision';
import { blurSupported } from './media.js';

// Folder (relative to the page, vite base is './') that holds the model and the wasm. public/mediapipe/ is copied to it.
const ASSET_DIR = 'mediapipe/';
const MODEL_FILE = 'selfie_segmenter.tflite';
const DEFAULT_DELEGATES = ['GPU', 'CPU']; // tried in order

const TARGET_FPS = 30;
const FRAME_INTERVAL_MS = 1000 / TARGET_FPS;
// A frame callback (rVFC/rAF) that stays silent this long is assumed dead (hidden tab) and the timer takes over.
const WATCHDOG_INTERVAL_MS = FRAME_INTERVAL_MS * 2;
const DEFAULT_RADIUS = 12;
// Segmentation runs on the main thread (a frame can cost 10 to 300 ms, depending on delegate and machine). It may take at
// most this share of the time: when it is slow the mask is refreshed less often (and reused) instead of dropping the
// video frame rate or freezing the page.
const SEG_MAX_SHARE = 0.4;
// Weight of the newest sample in the running averages of the per-frame costs.
const COST_NEW_WEIGHT = 0.2;

// The segmenter and the background blur run on a downscaled copy of the frame: the model input is 256x256 anyway and
// the mask readback (GPU -> CPU) stays small.
const SEG_WIDTH = 256;
// Mask shaping: confidence below LOW is background, above HIGH is person, smoothstep in between (soft edge).
const MASK_LOW = 0.3;
const MASK_HIGH = 0.7;
// Weight of the new mask in the exponential average with the previous one (removes flicker, costs a little lag).
const MASK_NEW_WEIGHT = 0.6;
const MAX_ALPHA = 255;
const HAVE_CURRENT_DATA = 2;
const WARMUP_TIMEOUT_MS = 10000;
const WARMUP_TIMESTAMP_MS = 0; // below every real timestamp (performance.now() > 0)
// Canvas blur() is a gaussian: its tails reach about 3 sigma, so the mirrored border is 3 * radius wide.
const BLUR_TAIL_SIGMAS = 3;

// blurSupported() lives in media.js, so the lobby can ask without loading this module (and its model code).
export {blurSupported};

/**
 * Pure function. Clamps x to [0, 1].
 *
 * @param {number} x
 * @returns {number}
 *
 * @example clamp01(1.7) // 1
 * @example clamp01(0.25) // 0.25
 */
export function clamp01(x) {
  return Math.min(1, Math.max(0, x));
}

/**
 * Pure function. Hermite smoothstep: 0 below `low`, 1 above `high`, smooth S-curve between.
 *
 * @param {number} low
 * @param {number} high
 * @param {number} x
 * @returns {number}
 *
 * @example smoothstep(0, 1, 0.5) // 0.5
 * @example smoothstep(0.3, 0.7, 0.9) // 1
 */
export function smoothstep(low, high, x) {
  const t = clamp01((x - low) / (high - low));
  return t * t * (3 - 2 * t);
}

/**
 * Pure function. Size of a frame scaled to `width`, keeping the aspect ratio. Height is rounded and at least 1.
 *
 * @param {number} srcWidth
 * @param {number} srcHeight
 * @param {number} width
 * @returns {{width: number, height: number}}
 *
 * @example fitWidth(1280, 720, 256) // {width: 256, height: 144}
 * @example fitWidth(640, 480, 256) // {width: 256, height: 192}
 */
export function fitWidth(srcWidth, srcHeight, width) {
  return { width, height: Math.max(1, Math.round(srcHeight * width / srcWidth)) };
}

/**
 * Pure function. Blur radius for the downscaled canvas, so the blur looks the same size on the full-size output.
 *
 * @param {number} radius - radius in output pixels
 * @param {number} smallWidth
 * @param {number} outWidth
 * @returns {number} radius in downscaled pixels
 *
 * @example scaledRadius(12, 256, 1024) // 3
 * @example scaledRadius(12, 256, 256) // 12
 */
export function scaledRadius(radius, smallWidth, outWidth) {
  return radius * smallWidth / outWidth;
}

/**
 * Pure function. Width of the mirrored border added around the frame before blurring (so the blur does not fade to
 * transparent at the edges). At most one frame size: the mirror is a single tile on each side (technical limit of
 * drawMirrorPadded).
 *
 * @param {number} blurPx - blur radius in canvas pixels
 * @param {number} width
 * @param {number} height
 * @returns {number}
 *
 * @example edgePad(3, 256, 144) // 9
 * @example edgePad(500, 256, 144) // 144
 */
export function edgePad(blurPx, width, height) {
  return Math.min(Math.ceil(BLUR_TAIL_SIGMAS * blurPx), width, height);
}

/**
 * Pure function. Whether the mask should be refreshed on this frame so segmentation stays within its time share.
 *
 * @param {number} now - ms
 * @param {number} lastStart - ms when the last segmentation started, -Infinity if none
 * @param {number} costMs - running average of one segmentation
 * @param {number} share - max share of time segmentation may use, in (0, 1]
 * @returns {boolean}
 *
 * @example shouldSegment(1000, 960, 10, 0.4) // true (40 ms passed, 25 ms needed)
 * @example shouldSegment(1000, 960, 100, 0.4) // false (250 ms needed)
 */
export function shouldSegment(now, lastStart, costMs, share) {
  return now - lastStart >= costMs / share;
}

/**
 * Pure function. Exponential running average.
 *
 * @param {number} average
 * @param {number} sample
 * @param {number} weight - weight of the sample, [0, 1]
 * @returns {number}
 *
 * @example runningAverage(10, 20, 0.2) // 12
 */
export function runningAverage(average, sample, weight) {
  return average + (sample - average) * weight;
}

/**
 * Pure function. Next strictly increasing timestamp (the segmenter rejects equal or decreasing ones).
 *
 * @param {number} last - previous timestamp, -Infinity if none
 * @param {number} now - candidate timestamp
 * @returns {number}
 *
 * @example nextTimestamp(100, 100) // 101
 * @example nextTimestamp(100, 133.3) // 133.3
 */
export function nextTimestamp(last, now) {
  return now > last ? now : last + 1;
}

/**
 * Command. Writes the shaped, temporally smoothed person alpha into `alphaOut` (RGBA bytes, only A is written) and
 * updates `state` (the previous smoothed mask) in place.
 *
 * @param {Float32Array} confidence - person probability per pixel, [0, 1], length W*H
 * @param {Float32Array} state - previous smoothed mask, same length; mutated
 * @param {Uint8ClampedArray} alphaOut - RGBA pixels, length 4*W*H; alpha channel overwritten
 *
 * @example // confidence [1], state [0] -> state [0.6], alpha byte 215 (smoothstep(0.3, 0.7, 0.6) * 255)
 */
export function writeAlpha(confidence, state, alphaOut) {
  for (let i = 0; i < confidence.length; i++) {
    state[i] += (confidence[i] - state[i]) * MASK_NEW_WEIGHT;
    alphaOut[i * 4 + 3] = MAX_ALPHA * smoothstep(MASK_LOW, MASK_HIGH, state[i]);
  }
}

/**
 * Query. URL of a bundled asset, resolved against the page so it works from any sub folder.
 *
 * @param {string} file - file name inside public/mediapipe/, or '' for the folder
 * @returns {string}
 *
 * @example assetUrl('selfie_segmenter.tflite') // 'https://host/sub/folder/mediapipe/selfie_segmenter.tflite'
 */
function assetUrl(file) {
  return new URL(ASSET_DIR + file, document.baseURI).href;
}

/**
 * Command. Creates a 2D canvas of the given size.
 *
 * @param {number} width
 * @param {number} height
 * @returns {{canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D}}
 */
function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('blur: 2d canvas context unavailable');
  ctx.imageSmoothingQuality = 'high';
  return { canvas, ctx };
}

/**
 * Command. Draws `src` into the middle of `ctx`'s canvas and fills a `pad` wide border with mirrored copies of it
 * (3x3 tiles, outer tiles flipped). The canvas must be (src + 2*pad) in both directions and pad <= src size.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {HTMLCanvasElement} src
 * @param {number} pad
 */
function drawMirrorPadded(ctx, src, pad) {
  for (const tileY of [-1, 0, 1]) {
    for (const tileX of [-1, 0, 1]) {
      const flipX = tileX === 0 ? 1 : -1;
      const flipY = tileY === 0 ? 1 : -1;
      // A flipped tile's origin sits at its far edge: left tile at pad, right tile at pad + 2 * size.
      const originX = pad + (tileX === 1 ? 2 * src.width : 0);
      const originY = pad + (tileY === 1 ? 2 * src.height : 0);
      ctx.setTransform(flipX, 0, 0, flipY, originX, originY);
      ctx.drawImage(src, 0, 0);
    }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

/**
 * Command. Creates the segmenter with one delegate.
 *
 * @param {object} fileset - result of FilesetResolver.forVisionTasks
 * @param {'GPU'|'CPU'} delegate
 * @returns {Promise<ImageSegmenter>}
 */
function createSegmenter(fileset, delegate) {
  return ImageSegmenter.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: assetUrl(MODEL_FILE), delegate },
    runningMode: 'VIDEO',
    outputConfidenceMasks: true,
    outputCategoryMask: false,
  });
}

/**
 * Command. Creates the first segmenter that initialises and runs one warm-up frame (GPU failures often only show on the
 * first frame). GPU is tried first; its failure is reported with console.warn and returned, then CPU is used.
 *
 * @param {HTMLCanvasElement} warmupFrame - a drawn frame to run through the segmenter
 * @param {Array<'GPU'|'CPU'>} delegates - tried in order
 * @returns {Promise<{segmenter: ImageSegmenter, delegate: 'GPU'|'CPU', gpuError: Error|null}>}
 */
async function openSegmenter(warmupFrame, delegates) {
  const fileset = await FilesetResolver.forVisionTasks(assetUrl(''));
  const errors = {};
  for (const delegate of delegates) {
    let segmenter = null;
    try {
      segmenter = await createSegmenter(fileset, delegate);
      segmenter.segmentForVideo(warmupFrame, WARMUP_TIMESTAMP_MS, (result) => result.confidenceMasks[0].getAsFloat32Array()); // also compiles the mask readback
      return { segmenter, delegate, gpuError: errors.GPU ?? null };
    } catch (error) {
      errors[delegate] = error;
      console.warn(`blur: ${delegate} segmenter failed`, error);
      segmenter?.close();
    }
  }
  throw new Error(`blur: no segmenter delegate worked. GPU: ${errors.GPU}. CPU: ${errors.CPU}`, { cause: errors.CPU });
}

/**
 * Command. Starts a hidden video element playing `track` and waits for its first frame.
 *
 * @param {MediaStreamTrack} track
 * @returns {Promise<HTMLVideoElement>}
 */
async function playTrack(track) {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.srcObject = new MediaStream([track]);
  await video.play();
  const deadline = performance.now() + WARMUP_TIMEOUT_MS;
  while (video.readyState < HAVE_CURRENT_DATA || !video.videoWidth) {
    if (performance.now() > deadline) throw new Error('blur: camera track produced no frame');
    await new Promise((resolve) => setTimeout(resolve, FRAME_INTERVAL_MS));
  }
  return video;
}

/**
 * Command. Starts background blur on a live camera track.
 *
 * Creates canvases, a hidden video and a segmenter; runs a render loop until stop(). The input track is never stopped.
 * Throws (rejects) if the track is not a live video track, produces no frame, or no segmenter delegate initialises.
 *
 * @param {MediaStreamTrack} track - live video track (the camera)
 * @param {{radius?: number, delegates?: Array<'GPU'|'CPU'>}} [options] - radius: blur radius in output pixels; delegates: order to try
 * @returns {Promise<{track: MediaStreamTrack, delegate: 'GPU'|'CPU', gpuError: Error|null, stop: () => void, setRadius: (n: number) => void, stats: () => {segmentMs: number, frameMs: number, frames: number}}>}
 *
 * @example
 * const blur = await startBlur(camera.getVideoTracks()[0], { radius: 12 });
 * pc.addTrack(blur.track);       // send the blurred video
 * blur.setRadius(20);            // stronger blur
 * blur.stop();                   // ends loop and blur.track, camera track stays live
 */
export async function startBlur(track, { radius = DEFAULT_RADIUS, delegates = DEFAULT_DELEGATES } = {}) {
  if (!blurSupported()) throw new Error('blur: canvas.captureStream or WebAssembly missing');
  if (track.kind !== 'video' || track.readyState !== 'live') throw new Error('blur: need a live video track');

  const video = await playTrack(track);
  const outSize = { width: video.videoWidth, height: video.videoHeight };
  const smallSize = fitWidth(outSize.width, outSize.height, SEG_WIDTH);
  const out = makeCanvas(outSize.width, outSize.height);
  const person = makeCanvas(outSize.width, outSize.height);
  const small = makeCanvas(smallSize.width, smallSize.height);
  const padded = makeCanvas(1, 1); // small frame + mirrored border, input of the blur
  const blurred = makeCanvas(1, 1); // blurred padded frame; without ctx.filter: the tiny frame that is scaled up
  const mask = makeCanvas(smallSize.width, smallSize.height);
  const maskPixels = mask.ctx.createImageData(smallSize.width, smallSize.height);
  const maskState = new Float32Array(smallSize.width * smallSize.height);
  const canBlurFilter = 'filter' in blurred.ctx; // Safari < 18 has no ctx.filter: then a tiny frame scaled up blurs

  small.ctx.drawImage(video, 0, 0, smallSize.width, smallSize.height);
  let opened;
  try {
    opened = await openSegmenter(small.canvas, delegates);
  } catch (error) {
    video.srcObject = null;
    throw error;
  }
  const { segmenter, delegate, gpuError } = opened;

  const outputTrack = out.canvas.captureStream(TARGET_FPS).getVideoTracks()[0];
  let blurRadius = radius;
  let pad = 0;
  let stopped = false;
  let lastTimestamp = -Infinity;
  let lastVideoTime = -1;
  let lastSegmentStart = -Infinity;
  let segmentMs = 0;
  let frameMs = 0;
  let frames = 0;
  let lastTickAt = performance.now();
  let frameHandle = null;
  let watchdog = null;

  /**
   * Command. Receives the confidence mask inside the segmenter callback: smooths it into the mask canvas.
   * @param {import('@mediapipe/tasks-vision').ImageSegmenterResult} result
   */
  function onMask(result) {
    const confidence = result.confidenceMasks[0];
    const values = confidence.getAsFloat32Array();
    if (values.length !== maskState.length) {
      throw new Error(`blur: mask is ${confidence.width}x${confidence.height}, expected ${smallSize.width}x${smallSize.height}`);
    }
    writeAlpha(values, maskState, maskPixels.data);
    mask.ctx.putImageData(maskPixels, 0, 0);
  }

  /**
   * Command. Sizes the blur canvases for the current radius (resizing clears them, so only call on radius change).
   */
  function layoutBackground() {
    const blurPx = scaledRadius(blurRadius, smallSize.width, outSize.width);
    if (canBlurFilter) {
      pad = edgePad(blurPx, smallSize.width, smallSize.height);
      padded.canvas.width = blurred.canvas.width = smallSize.width + 2 * pad;
      padded.canvas.height = blurred.canvas.height = smallSize.height + 2 * pad;
      blurred.ctx.filter = `blur(${blurPx}px)`;
    } else {
      const tiny = fitWidth(smallSize.width, smallSize.height, Math.max(1, Math.round(smallSize.width / Math.max(1, 2 * blurPx))));
      blurred.canvas.width = tiny.width;
      blurred.canvas.height = tiny.height;
    }
  }

  /**
   * Command. Renders one output frame from the current video frame (mutates all canvases).
   */
  function renderFrame() {
    const start = performance.now();
    small.ctx.drawImage(video, 0, 0, smallSize.width, smallSize.height);
    if (shouldSegment(start, lastSegmentStart, segmentMs, SEG_MAX_SHARE)) {
      lastSegmentStart = start;
      lastTimestamp = nextTimestamp(lastTimestamp, start);
      segmenter.segmentForVideo(small.canvas, lastTimestamp, onMask);
      segmentMs = runningAverage(segmentMs, performance.now() - start, segmentMs === 0 ? 1 : COST_NEW_WEIGHT);
    }

    // Background: blurred small frame scaled up (blur is cheap on the small canvas).
    if (canBlurFilter) {
      drawMirrorPadded(padded.ctx, small.canvas, pad);
      blurred.ctx.drawImage(padded.canvas, 0, 0);
      out.ctx.drawImage(blurred.canvas, pad, pad, smallSize.width, smallSize.height, 0, 0, outSize.width, outSize.height);
    } else {
      blurred.ctx.drawImage(small.canvas, 0, 0, blurred.canvas.width, blurred.canvas.height);
      out.ctx.drawImage(blurred.canvas, 0, 0, outSize.width, outSize.height);
    }

    // Person: sharp frame, keep only where the mask is opaque, then lay over the background.
    person.ctx.globalCompositeOperation = 'copy';
    person.ctx.drawImage(video, 0, 0, outSize.width, outSize.height);
    person.ctx.globalCompositeOperation = 'destination-in';
    person.ctx.drawImage(mask.canvas, 0, 0, outSize.width, outSize.height);
    out.ctx.drawImage(person.canvas, 0, 0);
    frames++;
    frameMs = runningAverage(frameMs, performance.now() - start, COST_NEW_WEIGHT);
  }

  /**
   * Command. One loop step: renders if the camera has a new frame, then schedules the next step.
   */
  function tick() {
    if (stopped) return;
    lastTickAt = performance.now();
    if (video.currentTime !== lastVideoTime) {
      lastVideoTime = video.currentTime;
      renderFrame();
    }
    schedule();
  }

  /**
   * Command. Registers the next frame callback: requestVideoFrameCallback (one call per camera frame) if available,
   * else requestAnimationFrame. Replaces any pending registration.
   */
  function schedule() {
    if (frameHandle !== null) cancelFrame();
    if ('requestVideoFrameCallback' in video) frameHandle = { rvfc: video.requestVideoFrameCallback(tick) };
    else frameHandle = { raf: requestAnimationFrame(tick) };
  }

  /**
   * Command. Cancels the pending frame callback.
   */
  function cancelFrame() {
    if (frameHandle?.rvfc !== undefined) video.cancelVideoFrameCallback(frameHandle.rvfc);
    if (frameHandle?.raf !== undefined) cancelAnimationFrame(frameHandle.raf);
    frameHandle = null;
  }

  /**
   * Command. Stops the loop, the segmenter, the output track and the hidden video. Leaves the input track alone.
   */
  function stop() {
    if (stopped) return;
    stopped = true;
    cancelFrame();
    clearInterval(watchdog);
    segmenter.close();
    outputTrack.stop();
    track.removeEventListener('ended', stop);
    video.pause();
    video.srcObject = null;
  }

  // Why a timer too: in a hidden/background tab browsers stop rAF and requestVideoFrameCallback, which would freeze the
  // outgoing video for the other side of the call. The timer (throttled, but alive) renders instead when the frame
  // callback has been silent for WATCHDOG_INTERVAL_MS.
  watchdog = setInterval(() => {
    if (performance.now() - lastTickAt > WATCHDOG_INTERVAL_MS) tick();
  }, FRAME_INTERVAL_MS);

  track.addEventListener('ended', stop);
  layoutBackground();
  renderFrame();
  schedule();

  return {
    track: outputTrack,
    delegate,
    gpuError,
    stop,
    stats: () => ({ segmentMs, frameMs, frames }),
    setRadius(n) {
      blurRadius = n;
      layoutBackground();
    },
  };
}
