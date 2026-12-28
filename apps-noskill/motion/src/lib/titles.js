import { ease } from './easing.js';
import { clamp } from './util.js';

export const FONTS = {
  sans: ['Clean Sans', 'system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, "DejaVu Sans", sans-serif'],
  display: ['Impact Display', 'Impact, "Arial Black", Haettenschweiler, "DejaVu Sans", sans-serif'],
  serif: ['Classic Serif', 'Georgia, "Times New Roman", "DejaVu Serif", serif'],
  mono: ['Monospace', 'ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace'],
  rounded: ['Rounded', '"Arial Rounded MT Bold", "Trebuchet MS", Verdana, "DejaVu Sans", sans-serif'],
  script: ['Script', '"Brush Script MT", "Segoe Script", "Comic Sans MS", cursive'],
  condensed: ['Condensed', '"Arial Narrow", "Roboto Condensed", "Liberation Sans Narrow", sans-serif'],
};

export const TITLE_ANIMS = [
  ['none', 'None'], ['fade', 'Fade'], ['rise', 'Rise (per letter)'], ['drop', 'Drop (per letter)'], ['typewriter', 'Typewriter'],
  ['pop', 'Pop (per letter)'], ['tracking', 'Tracking'], ['blur', 'Blur'], ['slideL', 'Slide from right'], ['slideR', 'Slide from left'], ['zoom', 'Zoom'],
];

export function defaultTitle(text = 'Your Title') {
  return {
    text, font: 'sans', size: 10, weight: 700, italic: false, color: '#ffffff', stroke: '#000000', strokeW: 0,
    shadow: true, shadowColor: '#000000aa', shadowBlur: 12, glow: false, glowColor: '#5ad1ff', glowBlur: 24,
    box: false, boxColor: '#10182a', boxOpacity: 80, boxPad: 40, boxRadius: 14,
    align: 'center', spacing: 0, lineH: 1.15, posX: 50, posY: 50, upper: false,
    inAnim: 'fade', inDur: 0.6, outAnim: 'fade', outDur: 0.5,
  };
}

export const TITLE_PRESETS = {
  basic: { name: 'Bold Title', t: { text: 'Bold Title', size: 12, weight: 800, inAnim: 'rise', inDur: 0.9 } },
  cinematic: { name: 'Cinematic', t: { text: 'C I N E M A T I C', font: 'serif', size: 7, weight: 400, spacing: 30, inAnim: 'tracking', inDur: 1.6, outAnim: 'fade', outDur: 0.8, shadow: false, glow: true, glowColor: '#ffd9a0', glowBlur: 18 } },
  lowerThird: { name: 'Lower Third', t: { text: 'Name Surname\nRole or location', size: 5.2, weight: 700, align: 'left', posX: 11, posY: 83, box: true, boxPad: 26, boxColor: '#0b2a4a', boxOpacity: 85, inAnim: 'slideR', inDur: 0.6, outAnim: 'fade', outDur: 0.4, shadow: false, lineH: 1.3 } },
  typewriter: { name: 'Typewriter', t: { text: 'Typing something...', font: 'mono', size: 6, weight: 500, inAnim: 'typewriter', inDur: 1.8, outAnim: 'fade', outDur: 0.4 } },
  popLetters: { name: 'Pop Letters', t: { text: 'POP!', font: 'rounded', size: 18, weight: 900, color: '#ffd23f', stroke: '#8a2a00', strokeW: 9, inAnim: 'pop', inDur: 1.0, outAnim: 'zoom', outDur: 0.5 } },
  neon: { name: 'Neon Glow', t: { text: 'NEON NIGHTS', font: 'sans', size: 10, weight: 700, color: '#ffe6fb', glow: true, glowColor: '#ff3df2', glowBlur: 40, shadow: false, inAnim: 'blur', inDur: 1.0, spacing: 8 } },
  subtitle: { name: 'Subtitle', t: { text: 'A subtitle line goes here', size: 4.4, weight: 600, posY: 90, box: true, boxPad: 16, boxColor: '#000000', boxOpacity: 55, boxRadius: 8, inAnim: 'fade', inDur: 0.25, outAnim: 'fade', outDur: 0.25, shadow: false } },
  stroke: { name: 'Outline Impact', t: { text: 'BIG IMPACT', font: 'display', size: 16, weight: 400, color: '#ffffff', stroke: '#e0457b', strokeW: 6, inAnim: 'drop', inDur: 0.8, shadow: true } },
};

function easeOutBack(x) { return ease('backOut', x); }

function animState(type, p, i, n, isOut) {
  // p: 0 (hidden) -> 1 (shown)
  const s = { a: 1, dx: 0, dy: 0, sc: 1, blur: 0, space: 0, vis: 1 };
  if (type === 'none' || p >= 1) return s;
  const sign = isOut ? -1 : 1;
  const stag = n > 1 ? 0.7 : 0;
  const q = clamp((p * (1 + stag) - (isOut ? (n - 1 - i) : i) / Math.max(1, n) * stag), 0, 1);
  const e = ease('easeOut', q);
  switch (type) {
    case 'fade': s.a = ease('easeInOut', p); break;
    case 'rise': s.a = e; s.dy = sign * (1 - e) * 0.6; break;
    case 'drop': s.a = e; s.dy = -sign * (1 - ease('bounce', q)) * 1.0; s.a = Math.min(1, q * 3); break;
    case 'typewriter': s.vis = isOut ? (p > (n - 1 - i) / n ? 1 : 0) : (p * n > i ? 1 : 0); break;
    case 'pop': s.sc = easeOutBack(q); s.a = Math.min(1, q * 4); break;
    case 'tracking': s.a = ease('easeOut', p); s.space = (1 - ease('easeOut', p)) * 0.7; break;
    case 'blur': s.a = ease('easeOut', p); s.blur = (1 - ease('easeOut', p)) * 0.5; break;
    case 'slideL': s.a = ease('easeOut', Math.min(1, p * 1.6)); s.dx = sign * (1 - ease('cubicOut', p)) * 2.2; break;
    case 'slideR': s.a = ease('easeOut', Math.min(1, p * 1.6)); s.dx = -sign * (1 - ease('cubicOut', p)) * 2.2; break;
    case 'zoom': s.a = ease('easeOut', p); s.sc = 1 + (isOut ? 0.5 : 0.7) * (1 - ease('easeOut', p)); break;
    default: break;
  }
  return s;
}

export function titleIsAnimated(t) {
  return t.inAnim !== 'none' || t.outAnim !== 'none';
}

export function drawTitle(ctx, w, h, t, local, dur) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const text = t.upper ? t.text.toUpperCase() : t.text;
  if (!text) return;
  const px = (t.size / 100) * h;
  const fam = (FONTS[t.font] || FONTS.sans)[1];
  ctx.font = `${t.italic ? 'italic ' : ''}${t.weight} ${px}px ${fam}`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const pIn = t.inDur > 0 && t.inAnim !== 'none' ? clamp(local / t.inDur, 0, 1) : 1;
  const pOut = t.outDur > 0 && t.outAnim !== 'none' ? clamp((dur - local) / t.outDur, 0, 1) : 1;
  const lines = text.split('\n');
  const total = lines.reduce((a, l) => a + l.length, 0) || 1;
  const spacing = (t.spacing / 100) * px;
  const lh = t.lineH * px;
  const asc = px * 0.8;
  // layout
  const L = [];
  let maxW = 0;
  let ci = 0;
  for (const line of lines) {
    const chars = [];
    let width = 0;
    for (let i = 0; i < line.length; i++) {
      const x = ctx.measureText(line.slice(0, i)).width + i * spacing;
      const cw = ctx.measureText(line[i]).width;
      chars.push({ ch: line[i], x, w: cw, idx: ci++ });
    }
    width = line.length ? ctx.measureText(line).width + (line.length - 1) * spacing : 0;
    maxW = Math.max(maxW, width);
    L.push({ chars, width });
  }
  const blockH = lh * lines.length;
  const cx = (t.posX / 100) * w, cy = (t.posY / 100) * h;
  const left = t.align === 'left' ? cx : t.align === 'right' ? cx - maxW : cx - maxW / 2;
  const top = cy - blockH / 2;

  const sIn = animState(t.inAnim, pIn, 0, 1, false);
  const sOut = animState(t.outAnim, pOut, 0, 1, true);
  const blockA = (t.inAnim === 'fade' || t.inAnim === 'slideL' || t.inAnim === 'slideR' || t.inAnim === 'zoom' ? sIn.a : 1) * (t.outAnim === 'fade' || t.outAnim === 'slideL' || t.outAnim === 'slideR' || t.outAnim === 'zoom' ? sOut.a : 1);
  const blockDx = (t.inAnim.startsWith('slide') ? sIn.dx : 0) + (t.outAnim.startsWith('slide') ? sOut.dx : 0);
  const blockSc = (t.inAnim === 'zoom' ? sIn.sc : 1) * (t.outAnim === 'zoom' ? sOut.sc : 1);

  ctx.save();
  // block transform (about block centre)
  ctx.translate(cx + blockDx * px, cy);
  ctx.scale(blockSc, blockSc);
  ctx.translate(-cx, -cy);

  if (t.box) {
    const pad = (t.boxPad / 100) * px;
    const bx = left - pad, by = top - pad * 0.6, bw = maxW + pad * 2, bh = blockH + pad * 1.2;
    ctx.save();
    ctx.globalAlpha = blockA * (t.boxOpacity / 100);
    ctx.fillStyle = t.boxColor;
    const r = Math.min((t.boxRadius / 100) * px * 3, bh / 2);
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(bx, by, bw, bh, r) : ctx.rect(bx, by, bw, bh);
    ctx.fill();
    ctx.restore();
  }

  L.forEach((line, li) => {
    const lx = t.align === 'left' ? left : t.align === 'right' ? left + (maxW - line.width) : left + (maxW - line.width) / 2;
    const by = top + li * lh + (lh - px) / 2 + asc;
    for (const c of line.chars) {
      if (c.ch === ' ') continue;
      const a = animState(t.inAnim, pIn, c.idx, total, false);
      const b = animState(t.outAnim, pOut, c.idx, total, true);
      const perIn = t.inAnim === 'rise' || t.inAnim === 'drop' || t.inAnim === 'pop' || t.inAnim === 'typewriter' || t.inAnim === 'tracking' || t.inAnim === 'blur';
      const perOut = t.outAnim === 'rise' || t.outAnim === 'drop' || t.outAnim === 'pop' || t.outAnim === 'typewriter' || t.outAnim === 'tracking' || t.outAnim === 'blur';
      const vis = (perIn ? a.vis : 1) * (perOut ? b.vis : 1);
      if (!vis) continue;
      const alpha = blockA * (perIn ? a.a : 1) * (perOut ? b.a : 1);
      if (alpha <= 0.002) continue;
      const sc = (perIn && t.inAnim === 'pop' ? a.sc : 1) * (perOut && t.outAnim === 'pop' ? b.sc : 1);
      const dy = ((perIn ? a.dy : 0) + (perOut ? b.dy : 0)) * px;
      const spc = ((perIn && t.inAnim === 'tracking' ? a.space : 0) + (perOut && t.outAnim === 'tracking' ? b.space : 0)) * px;
      const blur = ((perIn ? a.blur : 0) + (perOut ? b.blur : 0)) * px;
      const x = lx + c.x + (c.x - line.width / 2) * (spc / Math.max(1, line.width)) * 1.0;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x + c.w / 2, by + dy - px * 0.3);
      ctx.scale(sc, sc);
      ctx.translate(-c.w / 2, px * 0.3);
      if (blur > 0.5 && 'filter' in ctx) ctx.filter = `blur(${blur.toFixed(1)}px)`;
      if (t.glow) {
        ctx.shadowColor = t.glowColor;
        ctx.shadowBlur = (t.glowBlur / 100) * px * 2;
        ctx.fillStyle = t.color;
        ctx.fillText(c.ch, 0, 0);
        ctx.fillText(c.ch, 0, 0);
        ctx.shadowBlur = 0;
        ctx.shadowColor = 'transparent';
      } else if (t.shadow) {
        ctx.shadowColor = t.shadowColor;
        ctx.shadowBlur = (t.shadowBlur / 100) * px * 1.5;
        ctx.shadowOffsetY = px * 0.05;
      }
      if (t.strokeW > 0) {
        ctx.lineWidth = (t.strokeW / 100) * px;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = t.stroke;
        ctx.strokeText(c.ch, 0, 0);
      }
      ctx.fillStyle = t.color;
      ctx.fillText(c.ch, 0, 0);
      ctx.restore();
    }
  });
  ctx.restore();
}
