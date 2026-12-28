import { toast } from './store.svelte.js';

export const timer = $state({ total: 300, remaining: 300, running: false, finished: false });

let iv = null;
let endAt = 0;

function tick() {
  timer.remaining = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
  if (timer.remaining <= 0) {
    stopInterval();
    timer.running = false;
    timer.finished = true;
    toast("Time's up! ⏰ The timer has finished.", 'info', 6000);
    beep();
  }
}
function stopInterval() {
  if (iv) clearInterval(iv);
  iv = null;
}

export function startTimer() {
  if (timer.remaining <= 0) timer.remaining = timer.total;
  timer.finished = false;
  timer.running = true;
  endAt = Date.now() + timer.remaining * 1000;
  stopInterval();
  iv = setInterval(tick, 250);
}
export function pauseTimer() {
  tick();
  stopInterval();
  timer.running = false;
}
export function toggleTimer() {
  if (timer.running) pauseTimer();
  else startTimer();
}
export function resetTimer() {
  stopInterval();
  timer.running = false;
  timer.finished = false;
  timer.remaining = timer.total;
}
export function setTimerMinutes(m) {
  timer.total = m * 60;
  resetTimer();
}
export function addMinute() {
  timer.remaining += 60;
  timer.total = Math.max(timer.total, timer.remaining);
  timer.finished = false;
  if (timer.running) endAt += 60000;
}

export function fmt(s) {
  const m = Math.floor(s / 60);
  const r = s % 60;
  return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
}

function beep() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.connect(g);
    g.connect(ctx.destination);
    o.frequency.value = 880;
    g.gain.value = 0.08;
    o.start();
    o.stop(ctx.currentTime + 0.4);
    setTimeout(() => ctx.close(), 700);
  } catch {
    /* the toast already announced the end */
  }
}
