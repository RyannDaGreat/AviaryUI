// Pointer-based drag & drop for sticky notes (works with mouse and pen; touch users get the "move" menu).
import { app, moveCard } from './store.svelte.js';

export const drag = $state({ active: false, id: null, text: '', x: 0, y: 0, w: 0, h: 0, ox: 0, oy: 0, col: null, index: null });

let pending = null;

export function pressCard(e, card) {
  if (e.button !== 0 || e.target.closest('button,textarea,input,a,select,[role=menu]')) return;
  const rect = e.currentTarget.getBoundingClientRect();
  pending = { id: card.id, text: card.text, sx: e.clientX, sy: e.clientY, rect };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onCancel);
}

function target(e) {
  const el = document.elementFromPoint(e.clientX, e.clientY);
  const colEl = el && el.closest ? el.closest('[data-col]') : null;
  if (!colEl) {
    drag.col = null;
    drag.index = null;
    return;
  }
  drag.col = colEl.dataset.col;
  if (app.board && app.board.sortVotes) {
    drag.index = null;
    return;
  }
  const cards = [...colEl.querySelectorAll('[data-card]')].filter((c) => c.dataset.card !== drag.id);
  let idx = 0;
  for (const c of cards) {
    const r = c.getBoundingClientRect();
    if (r.top + r.height / 2 < e.clientY) idx += 1;
  }
  drag.index = idx;
}

function onMove(e) {
  if (!pending) return;
  if (!drag.active) {
    if (Math.hypot(e.clientX - pending.sx, e.clientY - pending.sy) < 6) return;
    drag.active = true;
    drag.id = pending.id;
    drag.text = pending.text;
    drag.w = pending.rect.width;
    drag.h = pending.rect.height;
    drag.ox = pending.sx - pending.rect.left;
    drag.oy = pending.sy - pending.rect.top;
    document.body.classList.add('dragging');
  }
  drag.x = e.clientX - drag.ox;
  drag.y = e.clientY - drag.oy;
  target(e);
}

function finish() {
  window.removeEventListener('pointermove', onMove);
  window.removeEventListener('pointerup', onUp);
  window.removeEventListener('pointercancel', onCancel);
  document.body.classList.remove('dragging');
  pending = null;
  drag.active = false;
  drag.id = null;
  drag.col = null;
  drag.index = null;
}

function onUp() {
  if (drag.active && drag.col) moveCard(drag.id, drag.col, drag.index);
  finish();
}
function onCancel() {
  finish();
}
