/*
  Local recording of the call. Every frame, the tiles on the stage are painted onto one canvas (video where a picture
  exists, a name card where it does not), and the audio of every person is mixed into one track. A MediaRecorder turns
  both into a WebM file. Nothing leaves the computer.
*/

const RECORD_WIDTH = 1280;
const RECORD_HEIGHT = 720;
const RECORD_FPS = 25;
const CHUNK_MS = 1000;  // MediaRecorder hands over data this often, so a long call never sits in one buffer
const VIDEO_BITS_PER_SECOND = 2_500_000;
const CARD_FONT_PX = 28;
const LABEL_HEIGHT_PX = 36;  // the name strip along the bottom of a recorded tile
const LABEL_FONT_PX = 20;
const LABEL_PAD_PX = 12;
const LABEL_SCRIM = 'rgb(0 0 0 / 55%)';
const MIME_CANDIDATES = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];

/**
 * Query. The best WebM type this browser records, or null if it cannot record WebM.
 * @returns {string | null}
 */
export function recordingType() {
  return MIME_CANDIDATES.find(type => window.MediaRecorder?.isTypeSupported(type)) ?? null;
}

/**
 * Pure function. How a source rectangle maps onto the recording canvas: one scale and an offset that centre the stage.
 *
 * @param {number} stageWidth
 * @param {number} stageHeight
 * @param {number} canvasWidth
 * @param {number} canvasHeight
 * @returns {{scale: number, dx: number, dy: number}}
 *
 * @example fitStage(640, 360, 1280, 720) // {scale: 2, dx: 0, dy: 0}
 * @example fitStage(400, 400, 800, 400) // {scale: 1, dx: 200, dy: 0}
 */
export function fitStage(stageWidth, stageHeight, canvasWidth, canvasHeight) {
  const scale = Math.min(canvasWidth / stageWidth, canvasHeight / stageHeight);
  return {scale, dx: (canvasWidth - stageWidth * scale) / 2, dy: (canvasHeight - stageHeight * scale) / 2};
}

/**
 * Command. Paints one frame of the stage onto the canvas. Reads each `.tile` element in the stage for its box, its
 * `video`, its `.name` text and its `data-name`; a tile with `data-picture="off"` gets a name card.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {HTMLElement} stage - the element holding the tiles
 * @param {{background: string, card: string, ink: string}} colours - resolved CSS colours
 */
export function paintStage(ctx, stage, colours) {
  const box = stage.getBoundingClientRect();
  const {scale, dx, dy} = fitStage(box.width, box.height, ctx.canvas.width, ctx.canvas.height);
  ctx.fillStyle = colours.background;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  for (const tile of stage.querySelectorAll('.tile')) {
    const rect = tile.getBoundingClientRect();
    const x = dx + (rect.left - box.left) * scale, y = dy + (rect.top - box.top) * scale, w = rect.width * scale, h = rect.height * scale;
    const video = tile.querySelector('video');
    if (tile.dataset.picture !== 'off' && video && video.videoWidth) {
      const fit = tile.dataset.fit === 'contain';
      const ratio = fit ? Math.min(w / video.videoWidth, h / video.videoHeight) : Math.max(w / video.videoWidth, h / video.videoHeight);
      const drawWidth = video.videoWidth * ratio, drawHeight = video.videoHeight * ratio;
      ctx.save();
      ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
      if (tile.dataset.mirrored === 'true') { ctx.translate(x + w / 2, 0); ctx.scale(-1, 1); ctx.translate(-(x + w / 2), 0); }
      ctx.drawImage(video, x + (w - drawWidth) / 2, y + (h - drawHeight) / 2, drawWidth, drawHeight);
      ctx.restore();
    } else {
      ctx.fillStyle = colours.card;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = colours.ink;
      ctx.font = `${CARD_FONT_PX}px sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(tile.dataset.name ?? '', x + w / 2, y + h / 2);
    }
    const label = tile.querySelector('.name')?.textContent;
    if (label) {
      ctx.fillStyle = LABEL_SCRIM;
      ctx.fillRect(x, y + h - LABEL_HEIGHT_PX, w, LABEL_HEIGHT_PX);
      ctx.fillStyle = '#ffffff';
      ctx.font = `${LABEL_FONT_PX}px sans-serif`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(label, x + LABEL_PAD_PX, y + h - LABEL_HEIGHT_PX / 2, w - 2 * LABEL_PAD_PX);
    }
  }
}

/**
 * Command. Starts recording the stage and the given audio streams.
 *
 * @param {{stage: HTMLElement, audioStreams: () => MediaStream[], colours: () => {background: string, card: string, ink: string}}} options
 *   audioStreams is read when recording starts; later streams (people who join, a new microphone) go in through addAudio.
 * @returns {{stop: () => Promise<Blob>, addAudio: (stream: MediaStream) => void, type: string}} stop() ends the recording and resolves with the file contents
 */
export function startRecording({stage, audioStreams, colours}) {
  const type = recordingType();
  if (!type) throw new Error('This browser cannot record video.');
  const canvas = Object.assign(document.createElement('canvas'), {width: RECORD_WIDTH, height: RECORD_HEIGHT});
  const ctx = canvas.getContext('2d');
  const audio = new AudioContext(), mix = audio.createMediaStreamDestination();
  // A destination with no source makes no audio frames, and MediaRecorder then waits for them and never writes a byte.
  // A constant source of silence keeps the audio track alive even when nobody is speaking or everyone is muted.
  const silence = audio.createConstantSource();
  silence.offset.value = 0;
  silence.connect(mix);
  silence.start();
  const mixed = new Set();  // audio tracks already in the mix: a stream seen twice must not play twice as loud
  /** Command. Adds the audio of a stream to the mix, once per track (a person who joins mid-recording, a new microphone). */
  const addAudio = stream => {
    for (const track of stream.getAudioTracks()) {
      if (mixed.has(track)) continue;
      mixed.add(track);
      audio.createMediaStreamSource(new MediaStream([track])).connect(mix);
    }
  };
  audioStreams().forEach(addAudio);
  const output = new MediaStream([...canvas.captureStream(RECORD_FPS).getVideoTracks(), ...mix.stream.getAudioTracks()]);
  const recorder = new MediaRecorder(output, {mimeType: type, videoBitsPerSecond: VIDEO_BITS_PER_SECOND});
  const chunks = [];
  recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
  // A timer, not requestAnimationFrame: a recording must go on while the tab is in the background, and rAF stops there.
  const paint = () => paintStage(ctx, stage, colours());
  paint();
  const timer = setInterval(paint, 1000 / RECORD_FPS);
  recorder.start(CHUNK_MS);
  return {
    type,
    addAudio,
    stop: () => new Promise((resolve, reject) => {
      clearInterval(timer);
      recorder.onerror = event => reject(event.error);
      recorder.onstop = () => { output.getTracks().forEach(track => track.stop()); audio.close(); resolve(new Blob(chunks, {type: 'video/webm'})); };
      recorder.stop();
    }),
  };
}
