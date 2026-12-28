/*
  Synthetic video for the demos: a drawn penguin with a moving beak, and a fake shared screen. Canvas drawing only, so
  the demos need no camera, no network and no secure context. The art is original.
*/

const CANVAS_WIDTH = 640;
const CANVAS_HEIGHT = 480;
const FRAME_RATE = 15;
const BEAK_OPEN_RATE = 14;  // beak flaps per second while speaking
const BLINK_PERIOD = 4;  // seconds between blinks
const BLINK_LENGTH = 0.12;  // seconds an eye stays shut
const SKY_BLUR_PX = 14;  // how far the background blurs with the blur switch on

/** The penguins of the demo room: name and a background hue in degrees. */
export const PENGUINS = [
  {name: 'Pip', hue: 200},
  {name: 'Waddle', hue: 28},
  {name: 'Skua', hue: 140},
  {name: 'Gentoo', hue: 290},
  {name: 'Rockhopper', hue: 350},
];

/**
 * Pure function. A CSS colour for a hue, lightness and saturation.
 *
 * @param {number} hue - degrees
 * @param {number} lightness - percent
 * @param {number} [saturation] - percent
 * @returns {string}
 *
 * @example hsl(200, 40) // "hsl(200 45% 40%)"
 */
export function hsl(hue, lightness, saturation = 45) {
  return `hsl(${hue} ${saturation}% ${lightness}%)`;
}

/**
 * Command. Draws the room behind a penguin: a sky gradient with a few ice shapes. Blurred when `blur` is on, like the
 * background blur switch does to a real camera.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} width
 * @param {number} height
 * @param {number} hue - degrees
 * @param {boolean} blur
 */
function drawRoom(ctx, width, height, hue, blur) {
  ctx.save();
  if (blur) ctx.filter = `blur(${SKY_BLUR_PX}px)`;
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, hsl(hue, 62));
  sky.addColorStop(1, hsl(hue, 30, 35));
  ctx.fillStyle = sky;
  ctx.fillRect(-SKY_BLUR_PX, -SKY_BLUR_PX, width + 2 * SKY_BLUR_PX, height + 2 * SKY_BLUR_PX);
  ctx.fillStyle = hsl(hue, 78, 30);
  for (const [x, y, size] of [[0.12, 0.2, 0.09], [0.86, 0.3, 0.06], [0.7, 0.12, 0.04], [0.2, 0.55, 0.05]]) {
    ctx.beginPath();
    ctx.arc(x * width, y * height, size * height, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = hsl(hue, 92, 20);
  ctx.fillRect(-SKY_BLUR_PX, height * 0.82, width + 2 * SKY_BLUR_PX, height);
  ctx.restore();
}

/**
 * Command. Draws one frame of a penguin: body, belly, eyes that blink, and a beak that flaps while it speaks.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} width
 * @param {number} height
 * @param {{hue: number, speaking: boolean, blur: boolean, seconds: number}} look
 */
export function drawPenguin(ctx, width, height, {hue, speaking, blur, seconds}) {
  drawRoom(ctx, width, height, hue, blur);
  const cx = width / 2, cy = height * 0.58, unit = height / 10;
  const bob = Math.sin(seconds * 2) * unit * 0.08 + (speaking ? Math.sin(seconds * BEAK_OPEN_RATE) * unit * 0.05 : 0);
  ctx.save();
  ctx.translate(0, bob);
  ctx.fillStyle = '#1b2430';
  ctx.beginPath(); ctx.ellipse(cx, cy, unit * 2.6, unit * 3.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx - unit * 2.7, cy + unit * 0.4, unit * 0.7, unit * 1.9, 0.35, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + unit * 2.7, cy + unit * 0.4, unit * 0.7, unit * 1.9, -0.35, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f4f1ea';
  ctx.beginPath(); ctx.ellipse(cx, cy + unit * 0.5, unit * 1.8, unit * 2.7, 0, 0, Math.PI * 2); ctx.fill();
  const blinking = seconds % BLINK_PERIOD < BLINK_LENGTH;
  const eyeY = cy - unit * 1.9;
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(cx + side * unit * 0.95, eyeY, unit * 0.55, blinking ? unit * 0.06 : unit * 0.6, 0, 0, Math.PI * 2); ctx.fill();
    if (!blinking) {
      ctx.fillStyle = '#10151c';
      ctx.beginPath(); ctx.arc(cx + side * unit * 0.95, eyeY + unit * 0.05, unit * 0.27, 0, Math.PI * 2); ctx.fill();
    }
  }
  const open = speaking ? (Math.sin(seconds * BEAK_OPEN_RATE) + 1) / 2 : 0;
  ctx.fillStyle = '#f0a22e';
  ctx.beginPath(); ctx.moveTo(cx - unit * 0.7, eyeY + unit * 1.0); ctx.lineTo(cx + unit * 0.7, eyeY + unit * 1.0); ctx.lineTo(cx, eyeY + unit * 1.9); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d4801c';
  ctx.beginPath(); ctx.moveTo(cx - unit * 0.55, eyeY + unit * 1.1 + open * unit * 0.5); ctx.lineTo(cx + unit * 0.55, eyeY + unit * 1.1 + open * unit * 0.5); ctx.lineTo(cx, eyeY + unit * 1.8 + open * unit * 0.6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d4801c';
  for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(cx + side * unit * 1.0, cy + unit * 3.5, unit * 0.9, unit * 0.32, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}

/**
 * Command. Draws one frame of a fake shared screen: a slide with a title, bars that grow, and a moving pointer.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} width
 * @param {number} height
 * @param {{title: string, seconds: number}} look
 */
export function drawScreen(ctx, width, height, {title, seconds}) {
  ctx.fillStyle = '#f7f8fa';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#1b2430';
  ctx.fillRect(0, 0, width, height * 0.09);
  ctx.fillStyle = '#ffffff';
  ctx.font = `${height * 0.045}px sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.fillText(title, width * 0.03, height * 0.045);
  const bars = [0.5, 0.8, 0.35, 0.65, 0.9];
  bars.forEach((value, index) => {
    const grown = value * (0.75 + 0.25 * Math.sin(seconds + index));
    ctx.fillStyle = hsl(200 + index * 24, 50);
    const barWidth = width * 0.12, x = width * (0.12 + index * 0.16);
    ctx.fillRect(x, height * 0.85 - grown * height * 0.55, barWidth, grown * height * 0.55);
  });
  ctx.fillStyle = '#9aa5b4';
  for (let line = 0; line < 3; line++) ctx.fillRect(width * 0.12, height * (0.17 + line * 0.05), width * (0.7 - line * 0.15), height * 0.015);
  const px = width * (0.5 + 0.3 * Math.cos(seconds * 0.9)), py = height * (0.5 + 0.2 * Math.sin(seconds * 1.3));
  ctx.fillStyle = '#1b2430';
  ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + width * 0.02, py + height * 0.05); ctx.lineTo(px + width * 0.008, py + height * 0.04); ctx.closePath(); ctx.fill();
}

/**
 * Command. A canvas that a draw function repaints on a timer, and its captured video stream. Call stop() to end it.
 *
 * @param {(ctx: CanvasRenderingContext2D, width: number, height: number, seconds: number) => void} draw
 * @returns {{stream: MediaStream, canvas: HTMLCanvasElement, stop: () => void}}
 */
export function canvasStream(draw) {
  const canvas = Object.assign(document.createElement('canvas'), {width: CANVAS_WIDTH, height: CANVAS_HEIGHT});
  const ctx = canvas.getContext('2d');
  const start = performance.now();
  const paint = () => draw(ctx, canvas.width, canvas.height, (performance.now() - start) / 1000);
  paint();
  const stream = canvas.captureStream(FRAME_RATE);
  // A timer, not requestAnimationFrame: the demo must keep moving in a background tab, and rAF stops there.
  const timer = setInterval(paint, 1000 / FRAME_RATE);
  return {stream, canvas, stop() { clearInterval(timer); stream.getTracks().forEach(track => track.stop()); }};
}
