/*
  Demo pictures for the factory disk, painted with canvas at start-up and stored as PNG data URLs (so Doodle can open,
  edit and save them like any other picture). All original; penguins and ice are the house motif.
  Each painter takes a 2D context and its size; `picture(name)` returns {name, data}.
*/

/**
 * Near-pure function (seeded): a small deterministic random generator, so pictures come out the same every boot.
 *
 * Examples:
 *   const r = seeded(1); r() === seeded(1)() // true
 */
export function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/** Command. Draws a standing penguin at (x, y) (feet), height h. */
function penguin(g, x, y, h, {facing = 1, wave = false} = {}) {
  const w = h * 0.55;
  g.save();
  g.translate(x, y);
  g.scale(facing, 1);
  g.fillStyle = "#f08a1c";  // feet
  g.beginPath(); g.ellipse(-w * 0.2, -h * 0.02, w * 0.2, h * 0.04, 0, 0, Math.PI * 2); g.ellipse(w * 0.2, -h * 0.02, w * 0.2, h * 0.04, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#15171c";  // body
  g.beginPath(); g.ellipse(0, -h * 0.42, w * 0.5, h * 0.42, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(0, -h * 0.82, w * 0.34, h * 0.18, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#fbfbf6";  // belly and face
  g.beginPath(); g.ellipse(w * 0.05, -h * 0.38, w * 0.34, h * 0.34, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(w * 0.1, -h * 0.8, w * 0.2, h * 0.11, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#ffd24a";  // chest blush
  g.beginPath(); g.ellipse(w * 0.08, -h * 0.66, w * 0.18, h * 0.05, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#15171c";  // eye
  g.beginPath(); g.arc(w * 0.16, -h * 0.84, h * 0.025, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#f08a1c";  // beak
  g.beginPath(); g.moveTo(w * 0.28, -h * 0.82); g.lineTo(w * 0.5, -h * 0.78); g.lineTo(w * 0.28, -h * 0.75); g.fill();
  g.fillStyle = "#23262e";  // flipper
  g.beginPath();
  if (wave) { g.ellipse(-w * 0.48, -h * 0.68, w * 0.1, h * 0.2, -0.9, 0, Math.PI * 2); }
  else { g.ellipse(-w * 0.42, -h * 0.42, w * 0.1, h * 0.24, 0.25, 0, Math.PI * 2); }
  g.fill();
  g.restore();
}

/** Command. A vertical gradient fill of a rectangle. */
function sky(g, x, y, w, h, stops) {
  const gradient = g.createLinearGradient(0, y, 0, y + h);
  stops.forEach(([at, colour]) => gradient.addColorStop(at, colour));
  g.fillStyle = gradient;
  g.fillRect(x, y, w, h);
}

const PAINTERS = {
  /** The rookery at noon: blue sky, ice shelf, a crowd of penguins. */
  "Rookery.png": (g, w, h) => {
    const random = seeded(7);
    sky(g, 0, 0, w, h * 0.6, [[0, "#3d8fe0"], [1, "#bfe6ff"]]);
    g.fillStyle = "#fff8"; for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(random() * w, random() * h * 0.3, 40 + random() * 30, 10, 0, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = "#dcecf8"; g.beginPath(); g.moveTo(0, h * 0.55); for (let x = 0; x <= w; x += 20) g.lineTo(x, h * 0.5 + Math.sin(x / 37) * 8); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    sky(g, 0, h * 0.6, w, h * 0.4, [[0, "#f4f9ff"], [1, "#cfe2f2"]]);
    const crowd = Array.from({length: 22}, () => ({x: random() * w, y: h * 0.62 + random() * h * 0.33}));
    crowd.sort((a, b) => a.y - b.y).forEach((p, i) => penguin(g, p.x, p.y, 18 + (p.y - h * 0.6) * 0.35, {facing: random() > 0.5 ? 1 : -1, wave: i === 11}));
  },
  /** A big friendly portrait. */
  "Penguin Portrait.png": (g, w, h) => {
    sky(g, 0, 0, w, h, [[0, "#ffe9a8"], [1, "#ffb067"]]);
    g.fillStyle = "#ffffff55"; for (let r = 30; r < w; r += 34) { g.beginPath(); g.arc(w / 2, h * 0.45, r, 0, Math.PI * 2); g.lineWidth = 10; g.strokeStyle = "#ffffff30"; g.stroke(); }
    penguin(g, w / 2, h * 0.95, h * 0.85, {wave: true});
    g.fillStyle = "#7a3b10"; g.font = `bold ${Math.round(h * 0.08)}px Georgia, serif`; g.textAlign = "center"; g.fillText("Hello!", w * 0.78, h * 0.18);
  },
  /** Iceberg at sunset, reflected in the sea. */
  "Iceberg Sunset.png": (g, w, h) => {
    sky(g, 0, 0, w, h * 0.55, [[0, "#2b1b5a"], [0.55, "#c2456b"], [1, "#ffb15a"]]);
    g.fillStyle = "#ffd88a"; g.beginPath(); g.arc(w * 0.7, h * 0.52, h * 0.09, Math.PI, 0); g.fill();
    sky(g, 0, h * 0.55, w, h * 0.45, [[0, "#3b2a6a"], [1, "#0d1838"]]);
    g.fillStyle = "#ffd88a55"; for (let i = 0; i < 10; i++) g.fillRect(w * 0.62 + Math.sin(i) * 12, h * 0.57 + i * 9, w * 0.16 - i * 3, 2);
    g.fillStyle = "#e9e2ff"; g.beginPath(); g.moveTo(w * 0.12, h * 0.55); g.lineTo(w * 0.2, h * 0.32); g.lineTo(w * 0.27, h * 0.38); g.lineTo(w * 0.34, h * 0.24); g.lineTo(w * 0.46, h * 0.55); g.fill();
    g.fillStyle = "#b7a8e8"; g.beginPath(); g.moveTo(w * 0.34, h * 0.24); g.lineTo(w * 0.46, h * 0.55); g.lineTo(w * 0.36, h * 0.55); g.fill();
    g.fillStyle = "#9a8ad055"; g.beginPath(); g.moveTo(w * 0.12, h * 0.55); g.lineTo(w * 0.2, h * 0.74); g.lineTo(w * 0.34, h * 0.82); g.lineTo(w * 0.46, h * 0.55); g.fill();
  },
  /** A hand-drawn map of the island, like a treasure map. */
  "Island Map.png": (g, w, h) => {
    const random = seeded(3);
    g.fillStyle = "#e9d9b0"; g.fillRect(0, 0, w, h);
    g.fillStyle = "#7fb7d8"; g.fillRect(8, 8, w - 16, h - 16);
    g.fillStyle = "#f6f3ea"; g.beginPath();
    for (let a = 0; a < Math.PI * 2; a += 0.2) { const r = (0.3 + random() * 0.08) * Math.min(w, h); const x = w / 2 + Math.cos(a) * r * 1.3, y = h / 2 + Math.sin(a) * r; a ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.closePath(); g.fill(); g.strokeStyle = "#5a4a2a"; g.lineWidth = 2; g.stroke();
    g.setLineDash([5, 4]); g.beginPath(); g.moveTo(w * 0.3, h * 0.6); g.bezierCurveTo(w * 0.4, h * 0.3, w * 0.6, h * 0.7, w * 0.66, h * 0.42); g.stroke(); g.setLineDash([]);
    g.strokeStyle = "#c0302a"; g.lineWidth = 4; g.beginPath(); g.moveTo(w * 0.64, h * 0.39); g.lineTo(w * 0.69, h * 0.45); g.moveTo(w * 0.69, h * 0.39); g.lineTo(w * 0.64, h * 0.45); g.stroke();
    g.fillStyle = "#5a4a2a"; g.font = `bold ${Math.round(h * 0.06)}px Georgia, serif`; g.fillText("Fish here!", w * 0.6, h * 0.36);
    g.font = `italic ${Math.round(h * 0.05)}px Georgia, serif`; g.fillText("Rookery", w * 0.22, h * 0.66);
    penguin(g, w * 0.3, h * 0.62, h * 0.12);
    g.strokeStyle = "#5a4a2a"; g.lineWidth = 2; g.beginPath(); g.arc(w * 0.86, h * 0.2, h * 0.07, 0, Math.PI * 2); g.stroke();
    g.font = `bold ${Math.round(h * 0.05)}px Georgia, serif`; g.textAlign = "center"; g.fillText("N", w * 0.86, h * 0.2 + h * 0.018);
  },
  /** Night sky with a green aurora over a snowy hill and a tiny igloo. */
  "Aurora Night.png": (g, w, h) => {
    const random = seeded(11);
    sky(g, 0, 0, w, h, [[0, "#020818"], [1, "#0d2a44"]]);
    g.fillStyle = "#fff"; for (let i = 0; i < 90; i++) g.fillRect(Math.floor(random() * w), Math.floor(random() * h * 0.6), 1, 1);
    for (let band = 0; band < 3; band++) {
      g.fillStyle = ["#3dff9a30", "#40e0ff28", "#b070ff22"][band];
      const curve = (x, k) => h * (0.16 + band * 0.08) + Math.sin(x / 40 + band * 1.7 + k * 0.3) * 16 + Math.sin(x / 13 + band) * 4 + k * 3;
      for (let k = 0; k < 6; k++) {  // a ribbon: down along the curve, back along a curve a curtain's height above it
        const curtain = h * (0.1 - k * 0.012);
        g.beginPath();
        for (let x = 0; x <= w; x += 6) g.lineTo(x, curve(x, k));
        for (let x = w; x >= 0; x -= 6) g.lineTo(x, curve(x, k) - curtain);
        g.fill();
      }
    }
    g.fillStyle = "#dfe9f5"; g.beginPath(); g.moveTo(0, h * 0.8); g.quadraticCurveTo(w * 0.5, h * 0.6, w, h * 0.82); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    g.fillStyle = "#f6fbff"; g.beginPath(); g.arc(w * 0.62, h * 0.76, h * 0.07, Math.PI, 0); g.fill();
    g.fillStyle = "#ffcf6a"; g.beginPath(); g.arc(w * 0.62, h * 0.76, h * 0.025, Math.PI, 0); g.fill();
    penguin(g, w * 0.48, h * 0.8, h * 0.1, {facing: 1});
  },
  /** A child's crayon drawing, with wobbly lines. */
  "Fridge Drawing.png": (g, w, h) => {
    const random = seeded(5);
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, w, h);
    const wobble = (points, colour, width = 4) => { g.strokeStyle = colour; g.lineWidth = width; g.lineCap = "round"; g.beginPath(); points.forEach(([x, y], i) => { const px = x + random() * 3, py = y + random() * 3; i ? g.lineTo(px, py) : g.moveTo(px, py); }); g.stroke(); };
    g.fillStyle = "#ffe14a"; g.beginPath(); g.arc(w * 0.82, h * 0.18, h * 0.1, 0, Math.PI * 2); g.fill();
    for (let a = 0; a < Math.PI * 2; a += 0.6) wobble([[w * 0.82 + Math.cos(a) * h * 0.13, h * 0.18 + Math.sin(a) * h * 0.13], [w * 0.82 + Math.cos(a) * h * 0.2, h * 0.18 + Math.sin(a) * h * 0.2]], "#f0b020", 3);
    wobble(Array.from({length: 30}, (_, i) => [i * w / 29, h * 0.8 + Math.sin(i) * 4]), "#3aa0e0", 6);
    wobble([[w * 0.3, h * 0.78], [w * 0.25, h * 0.45], [w * 0.32, h * 0.3], [w * 0.4, h * 0.45], [w * 0.36, h * 0.78], [w * 0.3, h * 0.78]], "#202020", 5);
    wobble([[w * 0.3, h * 0.72], [w * 0.29, h * 0.5], [w * 0.35, h * 0.5], [w * 0.34, h * 0.72]], "#bbbbbb", 3);
    wobble([[w * 0.36, h * 0.36], [w * 0.44, h * 0.38], [w * 0.36, h * 0.4]], "#ff8a1c", 4);
    g.fillStyle = "#202020"; g.font = `bold ${Math.round(h * 0.09)}px "Comic Sans MS", cursive`; g.fillText("ME + DAD", w * 0.48, h * 0.55);
    wobble([[w * 0.62, h * 0.78], [w * 0.6, h * 0.62], [w * 0.65, h * 0.55], [w * 0.7, h * 0.62], [w * 0.68, h * 0.78], [w * 0.62, h * 0.78]], "#202020", 5);
  },
};

export const PICTURE_NAMES = Object.keys(PAINTERS);
const SIZE = {w: 320, h: 240};

/**
 * Near-pure function (paints a canvas; same output each call). A demo picture as a PNG data URL.
 *
 * Examples:
 *   picture("Rookery.png").startsWith("data:image/png") // true
 */
export function picture(name, size = SIZE) {
  const canvas = document.createElement("canvas");
  canvas.width = size.w; canvas.height = size.h;
  PAINTERS[name](canvas.getContext("2d"), size.w, size.h);
  return canvas.toDataURL("image/png");
}

/**
 * Near-pure function (paints). The same picture in one bit per pixel with ordered dithering, for the classic-Mac-style
 * system's black-and-white feel.
 */
export function pictureOneBit(name, size = SIZE) {
  const canvas = document.createElement("canvas");
  canvas.width = size.w; canvas.height = size.h;
  const g = canvas.getContext("2d");
  PAINTERS[name](g, size.w, size.h);
  const image = g.getImageData(0, 0, size.w, size.h), d = image.data;
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < size.h; y++) for (let x = 0; x < size.w; x++) {
    const i = (y * size.w + x) * 4, lum = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;
    const v = lum > (BAYER[(y % 4) * 4 + (x % 4)] + 0.5) / 16 ? 255 : 0;
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  g.putImageData(image, 0, 0);
  return canvas.toDataURL("image/png");
}
