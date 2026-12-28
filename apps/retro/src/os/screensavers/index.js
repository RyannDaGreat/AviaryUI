/*
  Screensavers: each draws on a canvas until stopped. SAVERS[i] = {id, name, start(canvas, options) => stop}.
  Saver.svelte runs the chosen one full screen; the control panel runs it in its little monitor preview.
  options: {text} for the marquee.
*/
import {seeded} from "../../content/pictures.js";

/**
 * Command. Runs draw(t, dt) every animation frame until the returned stop() is called.
 */
function animate(draw) {
  let frame, last = performance.now();
  const tick = now => {
    draw(now / 1000, Math.min(0.05, (now - last) / 1000));
    last = now;
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}

/** Snowfield: flying forward through falling snow, like stars rushing past. */
function snowfield(canvas) {
  const g = canvas.getContext("2d"), random = seeded(1), COUNT = 220, DEPTH = 1000, SPEED = 260;
  const flakes = Array.from({length: COUNT}, () => ({x: random() * 2 - 1, y: random() * 2 - 1, z: random() * DEPTH}));
  return animate((t, dt) => {
    const {width: w, height: h} = canvas;
    g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
    for (const flake of flakes) {
      flake.z -= SPEED * dt;
      if (flake.z <= 1) Object.assign(flake, {x: random() * 2 - 1, y: random() * 2 - 1, z: DEPTH});
      const scale = w / 2 / flake.z * 300, x = w / 2 + flake.x * scale, y = h / 2 + flake.y * scale, size = Math.max(1, 3 - flake.z / 300);
      g.fillStyle = `rgba(220, 240, 255, ${1 - flake.z / DEPTH})`;
      g.fillRect(x, y, size, size);
    }
  });
}

/** Penguin Flight: penguins with little propeller hats glide across the night (penguins can fly in screensavers). */
function penguinFlight(canvas) {
  const g = canvas.getContext("2d"), random = seeded(2), COUNT = 9;
  const birds = Array.from({length: COUNT}, () => ({x: random(), y: random(), speed: 0.06 + random() * 0.08, size: 0.6 + random() * 0.6}));
  return animate((t, dt) => {
    const {width: w, height: h} = canvas, unit = h / 20;
    g.fillStyle = "#0a1030"; g.fillRect(0, 0, w, h);
    for (const bird of birds) {
      bird.x -= bird.speed * dt; bird.y += bird.speed * dt * 0.6;
      if (bird.x < -0.15 || bird.y > 1.15) { bird.x = 1.1 + random() * 0.3; bird.y = -0.2 + random() * 0.6; }
      const x = bird.x * w, y = bird.y * h, s = unit * bird.size;
      g.save(); g.translate(x, y); g.rotate(-0.35);
      g.fillStyle = "#15171c"; g.beginPath(); g.ellipse(0, 0, s * 1.4, s * 0.8, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#f8f8f4"; g.beginPath(); g.ellipse(s * 0.2, s * 0.2, s * 1.0, s * 0.5, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#f08a1c"; g.beginPath(); g.moveTo(-s * 1.4, -s * 0.1); g.lineTo(-s * 2, s * 0.05); g.lineTo(-s * 1.4, s * 0.15); g.fill();
      const flap = Math.sin(t * 12 + bird.size * 10) * s * 0.8;
      g.fillStyle = "#23262e"; g.beginPath(); g.ellipse(0, -s * 0.5, s * 0.25, s * 0.9 + flap * 0.3, 0.3, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#ffd24a"; g.fillRect(-s * 0.3, -s * 1.1, s * 0.6, s * 0.3);
      g.strokeStyle = "#c0c0c0"; g.lineWidth = 2; g.beginPath(); g.moveTo(-s * Math.abs(Math.cos(t * 20)), -s * 1.2); g.lineTo(s * Math.abs(Math.cos(t * 20)), -s * 1.2); g.stroke();
      g.restore();
    }
  });
}

/** Aurora Lines: two bouncing four-point shapes leave fading trails of colour. */
function auroraLines(canvas) {
  const g = canvas.getContext("2d"), random = seeded(3), TRAIL = 10;
  const shapes = [0, 1].map(k => ({hue: k * 160 + 120, points: Array.from({length: 4}, () => ({x: random(), y: random(), dx: (random() - 0.5) * 0.4, dy: (random() - 0.5) * 0.4})), trail: []}));
  return animate((t, dt) => {
    const {width: w, height: h} = canvas;
    g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
    for (const shape of shapes) {
      for (const p of shape.points) {
        p.x += p.dx * dt; p.y += p.dy * dt;
        if (p.x < 0 || p.x > 1) p.dx *= -1;
        if (p.y < 0 || p.y > 1) p.dy *= -1;
      }
      shape.trail.unshift(shape.points.map(p => ({x: p.x, y: p.y})));
      shape.trail.length = Math.min(shape.trail.length, TRAIL * 3);
      shape.hue = (shape.hue + dt * 20) % 360;
      shape.trail.forEach((points, i) => {
        if (i % 3) return;
        g.strokeStyle = `hsla(${shape.hue}, 90%, 60%, ${1 - i / shape.trail.length})`;
        g.lineWidth = 1.5; g.beginPath();
        points.forEach((p, j) => j ? g.lineTo(p.x * w, p.y * h) : g.moveTo(p.x * w, p.y * h));
        g.closePath(); g.stroke();
      });
    }
  });
}

/** Marquee: a message scrolls across the screen in big letters. */
function marquee(canvas, {text = "Penguin Retro"} = {}) {
  const g = canvas.getContext("2d"), SPEED = 0.18;
  let x = 1, row = 0.5;
  return animate((t, dt) => {
    const {width: w, height: h} = canvas, size = Math.round(h / 6);
    g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
    g.font = `bold italic ${size}px Georgia, serif`;
    const width = g.measureText(text).width / w;
    x -= SPEED * dt;
    if (x < -width) { x = 1; row = 0.25 + Math.random() * 0.5; }
    g.fillStyle = "#ffd24a"; g.fillText(text, x * w, row * h);
  });
}

export const SAVERS = [
  {id: "none", name: "(None)", start: null},
  {id: "snowfield", name: "Snowfield", start: snowfield},
  {id: "penguins", name: "Penguin Flight", start: penguinFlight},
  {id: "aurora", name: "Aurora Lines", start: auroraLines},
  {id: "marquee", name: "Marquee", start: marquee},
];

/** Pure function. A saver by id, or undefined. Example: saverById("marquee").name // "Marquee" */
export function saverById(id) {
  return SAVERS.find(saver => saver.id === id);
}
