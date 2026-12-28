/*
 * Fish Dash — a tiny arcade game on <canvas>.
 *
 * You are a penguin sliding on the ice. Catch falling fish (+10), grab golden
 * fish for a bonus (+50), and dodge icicles. Every 100 points raises the level.
 * Everything is drawn with canvas paths — no images. Tweak the CONFIG object
 * below to change the feel of the game.
 */

const CONFIG = {
  lives: 3,
  accel: 0.9, // how quickly the penguin speeds up
  friction: 0.9, // 1 = frictionless ice
  maxSpeed: 9,
  spawnEvery: 38, // frames between spawns (shrinks with level)
};

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;
const $ = (id) => document.getElementById(id);

const keys = { left: false, right: false };
let state = 'menu'; // menu | play | paused | over
let player, items, particles, score, best, lives, level, frame, shake, flash;
best = 0;

function reset() {
  player = { x: W / 2, y: H - 70, vx: 0, dir: 1, squash: 0 };
  items = [];
  particles = [];
  score = 0;
  lives = CONFIG.lives;
  level = 1;
  frame = 0;
  shake = 0;
  flash = 0;
  updateHud();
}

function updateHud() {
  $('score').textContent = score;
  $('best').textContent = best;
  $('level').textContent = level;
  $('lives').textContent = '♥'.repeat(Math.max(0, lives)) + '♡'.repeat(Math.max(0, CONFIG.lives - lives));
}

function spawn() {
  const r = Math.random();
  const kind = r < 0.2 + level * 0.02 ? 'icicle' : r > 0.93 ? 'gold' : 'fish';
  items.push({
    kind,
    x: 30 + Math.random() * (W - 60),
    y: -30,
    vy: 2 + Math.random() * 1.5 + level * 0.35,
    rot: Math.random() * 6,
    spin: (Math.random() - 0.5) * 0.08,
  });
}

function burst(x, y, color, n = 14) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 1 + Math.random() * 4;
    particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1.5, life: 30 + Math.random() * 20, color });
  }
}

function update() {
  frame++;
  // movement with inertia
  const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  player.vx += dir * CONFIG.accel;
  player.vx *= CONFIG.friction;
  player.vx = Math.max(-CONFIG.maxSpeed, Math.min(CONFIG.maxSpeed, player.vx));
  player.x += player.vx;
  if (Math.abs(player.vx) > 0.4) player.dir = Math.sign(player.vx);
  if (player.x < 28 || player.x > W - 28) {
    player.x = Math.max(28, Math.min(W - 28, player.x));
    player.vx *= -0.4;
  }
  player.squash *= 0.85;

  if (frame % Math.max(14, CONFIG.spawnEvery - level * 3) === 0) spawn();

  for (const it of items) {
    it.y += it.vy;
    it.rot += it.spin;
    const dx = it.x - player.x;
    const dy = it.y - (player.y - 6);
    if (!it.dead && Math.abs(dx) < 30 && Math.abs(dy) < 34) {
      it.dead = true;
      if (it.kind === 'icicle') {
        lives--;
        shake = 14;
        flash = 10;
        burst(it.x, it.y, '#cfefff', 20);
        if (lives <= 0) gameOver();
      } else {
        const pts = it.kind === 'gold' ? 50 : 10;
        score += pts;
        player.squash = 1;
        burst(it.x, it.y, it.kind === 'gold' ? '#ffd166' : '#ff9a76');
        const nl = 1 + Math.floor(score / 100);
        if (nl > level) {
          level = nl;
          console.log('Level up! Now level', level);
        }
      }
      updateHud();
    }
    if (it.y > H + 40) it.dead = true;
  }
  items = items.filter((i) => !i.dead);

  for (const p of particles) {
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.15;
    p.life--;
  }
  particles = particles.filter((p) => p.life > 0);
  if (shake > 0) shake--;
  if (flash > 0) flash--;
}

function gameOver() {
  state = 'over';
  best = Math.max(best, score);
  updateHud();
  const o = $('overlay');
  o.classList.remove('hidden');
  o.querySelector('h1').textContent = 'Game over';
  o.querySelector('p').innerHTML = `You scored <b>${score}</b> and reached level <b>${level}</b>.<br />Best: <b>${best}</b>`;
  $('start').textContent = 'Play again';
  console.log('Game over, score', score);
}

// ---------- drawing ----------
function drawBackground() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#7cc4f5');
  g.addColorStop(0.62, '#d7f0ff');
  g.addColorStop(1, '#f5fcff');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // drifting snow
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 40; i++) {
    const x = (i * 97 + frame * (0.3 + (i % 5) * 0.1)) % W;
    const y = (i * 53 + frame * (0.6 + (i % 4) * 0.25)) % (H - 80);
    ctx.fillRect(x, y, 2 + (i % 3), 2 + (i % 3));
  }
  // ice floor
  ctx.fillStyle = '#e9f8ff';
  ctx.fillRect(0, H - 50, W, 50);
  ctx.strokeStyle = 'rgba(120,180,220,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, H - 50);
  ctx.lineTo(W, H - 50);
  ctx.stroke();
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(40 + i * 85, H - 40);
    ctx.lineTo(70 + i * 85, H - 14);
    ctx.stroke();
  }
}

function drawFish(it) {
  ctx.save();
  ctx.translate(it.x, it.y);
  ctx.rotate(it.rot * 0.2);
  const gold = it.kind === 'gold';
  ctx.fillStyle = gold ? '#ffc933' : '#ff7a59';
  ctx.beginPath();
  ctx.ellipse(0, 0, 18, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(15, 0);
  ctx.lineTo(28, -9);
  ctx.lineTo(28, 9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = gold ? '#fff2b3' : '#ffd0c0';
  ctx.beginPath();
  ctx.ellipse(-2, 3, 11, 4, 0, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = '#10243a';
  ctx.beginPath();
  ctx.arc(-9, -2, 2, 0, Math.PI * 2);
  ctx.fill();
  if (gold) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-4, -16);
    ctx.lineTo(-4, -22);
    ctx.moveTo(-7, -19);
    ctx.lineTo(-1, -19);
    ctx.stroke();
  }
  ctx.restore();
}

function drawIcicle(it) {
  ctx.save();
  ctx.translate(it.x, it.y);
  const g = ctx.createLinearGradient(0, -22, 0, 22);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(1, '#6fb7e8');
  ctx.fillStyle = g;
  ctx.strokeStyle = '#3d86b8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-11, -22);
  ctx.lineTo(11, -22);
  ctx.lineTo(0, 24);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawPenguin() {
  const { x, y, dir, squash, vx } = player;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(vx * 0.02);
  ctx.scale(dir * (1 + squash * 0.15), 1 - squash * 0.12);
  // shadow
  ctx.fillStyle = 'rgba(40,80,120,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 34, 26, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // feet
  ctx.fillStyle = '#ff9f1c';
  ctx.beginPath();
  ctx.ellipse(-10, 33, 9, 4, 0, 0, Math.PI * 2);
  ctx.ellipse(10, 33, 9, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  // body
  ctx.fillStyle = '#14233a';
  ctx.beginPath();
  ctx.ellipse(0, 6, 24, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  // flippers
  ctx.beginPath();
  ctx.ellipse(-24, 8 + Math.sin(frame * 0.3) * Math.min(3, Math.abs(vx)), 6, 15, 0.35, 0, Math.PI * 2);
  ctx.ellipse(24, 8 + Math.sin(frame * 0.3) * Math.min(3, Math.abs(vx)), 6, 15, -0.35, 0, Math.PI * 2);
  ctx.fill();
  // belly
  ctx.fillStyle = '#f7fcff';
  ctx.beginPath();
  ctx.ellipse(2, 12, 15, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  // eyes
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(2, -12, 6, 0, Math.PI * 2);
  ctx.arc(14, -12, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#10243a';
  ctx.beginPath();
  ctx.arc(4, -12, 2.6, 0, Math.PI * 2);
  ctx.arc(16, -12, 2.6, 0, Math.PI * 2);
  ctx.fill();
  // beak
  ctx.fillStyle = '#ff9f1c';
  ctx.beginPath();
  ctx.moveTo(6, -6);
  ctx.lineTo(22, -3);
  ctx.lineTo(6, 3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function draw() {
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  drawBackground();
  for (const it of items) it.kind === 'icicle' ? drawIcicle(it) : drawFish(it);
  drawPenguin();
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / 50);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, 4, 4);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  if (flash > 0) {
    ctx.fillStyle = `rgba(255,60,80,${flash / 30})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (state === 'paused') {
    ctx.fillStyle = 'rgba(6,22,44,0.6)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff';
    ctx.font = '700 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Paused', W / 2, H / 2);
  }
}

function loop() {
  if (state === 'play') update();
  draw();
  requestAnimationFrame(loop);
}

// ---------- input ----------
function setKey(e, down) {
  const k = e.key.toLowerCase();
  if (k === 'arrowleft' || k === 'a') keys.left = down;
  else if (k === 'arrowright' || k === 'd') keys.right = down;
  else return false;
  return true;
}
window.addEventListener('keydown', (e) => {
  if (setKey(e, true)) e.preventDefault();
  if (e.key.toLowerCase() === 'p') {
    if (state === 'play') state = 'paused';
    else if (state === 'paused') state = 'play';
  }
  if ((e.key === 'Enter' || e.key === ' ') && (state === 'menu' || state === 'over') && document.activeElement !== $('start')) startGame();
});
window.addEventListener('keyup', (e) => setKey(e, false));
for (const [id, k] of [['left', 'left'], ['right', 'right']]) {
  const b = $(id);
  const on = (v) => (ev) => {
    ev.preventDefault();
    keys[k] = v;
  };
  b.addEventListener('pointerdown', on(true));
  b.addEventListener('pointerup', on(false));
  b.addEventListener('pointerleave', on(false));
}

function startGame() {
  reset();
  state = 'play';
  $('overlay').classList.add('hidden');
  canvas.focus();
}
$('start').addEventListener('click', startGame);

reset();
loop();
