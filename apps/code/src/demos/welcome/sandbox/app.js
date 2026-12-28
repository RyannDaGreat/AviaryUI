// Drifting snow, and a penguin wherever you click. Change SNOWFLAKES or WIND to feel the difference.
const SNOWFLAKES = 140;
const WIND = 0.35;
const GROUND = 0.88; // where the ice starts, as a fraction of the height

const canvas = document.getElementById("scene");
const ctx = canvas.getContext("2d");
const count = document.getElementById("count");
const penguins = [];
let flakes = [];

function resize() {
  canvas.width = canvas.clientWidth;
  canvas.height = canvas.clientHeight;
  flakes = Array.from({length: SNOWFLAKES}, () => ({x: Math.random() * canvas.width, y: Math.random() * canvas.height, r: 1 + Math.random() * 2.5}));
}

function drawPenguin(p, time) {
  const waddle = Math.sin(time / 180 + p.phase) * 0.15;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(waddle);
  ctx.fillStyle = "#101820";
  ctx.beginPath(); ctx.ellipse(0, -p.size, p.size * 0.55, p.size, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#f4f7fa";
  ctx.beginPath(); ctx.ellipse(0, -p.size * 0.85, p.size * 0.36, p.size * 0.7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#f2a33a";
  ctx.beginPath(); ctx.moveTo(-p.size * 0.15, -p.size * 1.5); ctx.lineTo(p.size * 0.15, -p.size * 1.5); ctx.lineTo(0, -p.size * 1.3); ctx.fill();
  ctx.fillRect(-p.size * 0.4, -p.size * 0.06, p.size * 0.3, p.size * 0.08);
  ctx.fillRect(p.size * 0.1, -p.size * 0.06, p.size * 0.3, p.size * 0.08);
  ctx.restore();
}

function frame(time) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#dbe9f6";
  ctx.fillRect(0, canvas.height * GROUND, canvas.width, canvas.height);
  for (const p of penguins) drawPenguin(p, time);
  ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
  for (const f of flakes) {
    f.y = (f.y + f.r * 0.4) % canvas.height;
    f.x = (f.x + WIND * f.r + canvas.width) % canvas.width;
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
  }
  requestAnimationFrame(frame);
}

canvas.addEventListener("click", event => {
  const box = canvas.getBoundingClientRect();
  const y = Math.max(event.clientY - box.top, canvas.height * GROUND);
  penguins.push({x: event.clientX - box.left, y, size: 14 + y / canvas.height * 22, phase: Math.random() * 6});
  count.textContent = penguins.length;
});

window.addEventListener("resize", resize);
resize();
requestAnimationFrame(frame);
