// Built-in demo projects. Everything is generated procedurally (scenes, titles, synthesized audio).
import { createProject, createTrack, createClip, createEffect, setKeyframe } from './project.js';
import { defaultTitle, TITLE_PRESETS } from './titles.js';
import { MUSIC_BY_ID } from './gen/music.js';
import { SCENES } from './gen/scenes.js';
import { uid, deepClone } from './util.js';

function builder(project) {
  const api = {
    track(type, name) {
      const t = createTrack(type, name);
      project.tracks.push(t);
      return t.id;
    },
    synthMedia(synthId) {
      let m = project.media.find((x) => x.synth === synthId);
      if (!m) {
        const info = MUSIC_BY_ID[synthId];
        m = { id: uid('med'), name: info.name, kind: 'audio', synth: synthId, dur: info.duration, w: 0, h: 0, hasAudio: true, size: 0, embedded: false };
        project.media.push(m);
      }
      return m;
    },
    add(trackId, type, start, dur, o = {}) {
      const extra = { name: o.name || type };
      if (o.gen) extra.gen = { scene: o.gen, params: { ...(o.params || {}) } };
      if (type === 'title') extra.title = { ...defaultTitle(o.text || 'Title'), ...(o.title || {}) };
      if (o.color) extra.color = o.color;
      if (o.media) extra.media = o.media;
      const c = createClip(type, trackId, start, dur, extra);
      if (o.p) Object.assign(c.p, o.p);
      if (o.blend) c.blend = o.blend;
      if (o.fit) c.fit = o.fit;
      if (o.in) c.in = o.in;
      if (o.speed) c.speed = o.speed;
      if (o.tin) c.tin = { type: o.tin[0], dur: o.tin[1] };
      if (o.tout) c.tout = { type: o.tout[0], dur: o.tout[1] };
      if (o.fadeIn) c.fadeIn = o.fadeIn;
      if (o.fadeOut) c.fadeOut = o.fadeOut;
      for (const [fxType, params] of o.fx || []) c.fx.push(createEffect(fxType, params || {}));
      for (const key in o.kf || {}) {
        let k = key;
        const m = /^fx(\d+)\.(.+)$/.exec(key);
        if (m) k = `fx.${c.fx[+m[1]].id}.${m[2]}`;
        for (const [t, v, e] of o.kf[key]) setKeyframe(c, k, t, v, e || 'easeInOut');
      }
      c.mediaDur = o.mediaDur;
      project.clips.push(c);
      return c;
    },
    scene(trackId, sceneId, start, dur, o = {}) {
      return api.add(trackId, 'gen', start, dur, { name: SCENES[sceneId].name, gen: sceneId, ...o });
    },
    title(trackId, text, start, dur, presetId, title = {}, o = {}) {
      const pr = presetId ? deepClone(TITLE_PRESETS[presetId].t) : {};
      return api.add(trackId, 'title', start, dur, { name: 'Title: ' + text.split('\n')[0].slice(0, 22), text, title: { ...pr, text, ...title }, ...o });
    },
    music(trackId, synthId, start, o = {}) {
      const m = api.synthMedia(synthId);
      const info = MUSIC_BY_ID[synthId];
      const c = api.add(trackId, 'audio', start, o.dur || info.duration, { name: info.name, media: m.id, mediaDur: info.duration, ...o });
      if (o.vol !== undefined) c.p.volume = o.vol;
      if (o.env) for (const [t, v] of o.env) setKeyframe(c, 'volume', t, v, 'linear');
      return c;
    },
  };
  return api;
}

// ------------------------------------------------------------------ 1. Channel intro
function buildIntro() {
  const p = createProject({ name: 'Penguin TV — Channel Intro', width: 1280, height: 720, fps: 30, empty: true });
  const B = builder(p);
  const T = {
    fade: B.track('video', 'Fade'), title: B.track('video', 'Titles'), fxl: B.track('video', 'Grade'), over: B.track('video', 'Overlays'),
    logo: B.track('video', 'Logo'), world: B.track('video', 'World'), bg: B.track('video', 'Background'),
    mus: B.track('audio', 'Music'), sfx: B.track('audio', 'Effects'),
  };
  const DROP = 3.75, LEN = 12;
  B.scene(T.bg, 'flowGradient', 0, LEN, {
    params: { c1: '#071033', c2: '#1b3fbf', c3: '#35c6ff', c4: '#6a2cff', speed: 1.4 },
    kf: { scaleX: [[0, 100, 'linear'], [LEN, 118, 'linear']], scaleY: [[0, 100, 'linear'], [LEN, 118, 'linear']] },
  });
  B.scene(T.bg, 'particleField', 0, LEN, { name: 'Particles', params: { bg: '#00000000', count: 340, speed: 0.8 }, blend: 'screen', p: { opacity: 75 }, tin: ['fade', 1.5] });
  B.scene(T.world, 'synthGrid', DROP - 0.3, LEN - DROP + 0.3, {
    params: { sky: '#0b0236', grid: '#35d8ff', sunTop: '#ffd65a', sunBottom: '#ff3d9a', speed: 1.3 },
    tin: ['iris', 1.6], p: { opacity: 100 },
    fx: [['colorBasic', { saturation: 1.15, contrast: 0.08 }], ['glow', { threshold: 0.6, radius: 36, intensity: 0.9 }]],
    kf: { scaleX: [[0, 135, 'expoOut'], [2.4, 100, 'expoOut']], scaleY: [[0, 135, 'expoOut'], [2.4, 100, 'expoOut']] },
  });
  B.scene(T.logo, 'penguinLogo', DROP, LEN - DROP, {
    params: { primary: '#2e7bff', accent: '#ffb14a', wordmark: 0 },
    p: { y: -70 },
    fx: [['glow', { threshold: 0.45, radius: 46, intensity: 0.9, color: '#9fe3ff' }]],
    kf: { scaleX: [[0, 112, 'easeOut'], [LEN - DROP, 100, 'linear']], scaleY: [[0, 112, 'easeOut'], [LEN - DROP, 100, 'linear']], y: [[0, -70, 'linear'], [3, -70, 'easeInOut'], [4.2, -95, 'easeInOut']] },
  });
  B.scene(T.over, 'sparks', DROP + 0.2, 6, { blend: 'add', p: { opacity: 90 }, tout: ['fade', 1] });
  B.scene(T.over, 'lightLeak', 7.4, 4.6, { blend: 'screen', p: { opacity: 70 }, tin: ['fade', 1.2], tout: ['fade', 1.2] });
  B.scene(T.over, 'filmDust', 0, LEN, { blend: 'screen', p: { opacity: 45 } });
  B.add(T.fxl, 'adjust', 0, LEN, {
    name: 'Final grade', fx: [['colorBasic', { contrast: 0.12, saturation: 1.1 }], ['vignette', { amount: 0.55, size: 0.5, softness: 0.7 }], ['grain', { amount: 0.08, size: 1.4 }]],
  });
  B.title(T.title, 'PENGUIN TV', DROP + 0.6, LEN - DROP - 0.6 - 0.2, 'cinematic', {
    font: 'sans', weight: 800, size: 10.5, spacing: 16, posY: 76, color: '#ffffff', glowColor: '#35c6ff', glowBlur: 30, inAnim: 'tracking', inDur: 1.6, outAnim: 'fade', outDur: 0.6,
  });
  B.title(T.title, 'A PENGUIN MOTION ORIGINAL', DROP + 2.4, LEN - DROP - 2.4 - 0.2, 'cinematic', {
    font: 'sans', weight: 500, size: 2.8, spacing: 38, posY: 88, color: '#ffd9a0', glow: false, shadow: true, inAnim: 'fade', inDur: 1.2, outAnim: 'fade', outDur: 0.6,
  });
  B.title(T.title, 'coming up…', 0.4, DROP - 0.8, null, { font: 'mono', size: 4.5, weight: 500, color: '#9fe3ff', inAnim: 'typewriter', inDur: 1.4, outAnim: 'blur', outDur: 0.5, shadow: false, glow: true, glowColor: '#35c6ff', glowBlur: 20 });
  B.add(T.fade, 'solid', 0, 1.0, { name: 'Fade from black', color: '#000000', tout: ['fade', 1.0] });
  B.add(T.fade, 'solid', LEN - 1.2, 1.2, { name: 'Fade to black', color: '#000000', tin: ['fade', 1.2] });
  B.music(T.mus, 'introAnthem', 0, { dur: LEN, fadeOut: 1.4 });
  B.music(T.sfx, 'riser', 0, { name: 'Riser', in: 0.25, dur: DROP });
  B.music(T.sfx, 'impact', DROP - 0.1);
  B.music(T.sfx, 'whoosh', DROP - 0.8, { vol: 0.8 });
  B.music(T.sfx, 'stinger', DROP + 0.1, { vol: 0.7 });
  p.markers.push({ id: uid('mk'), t: DROP, name: 'Drop' });
  return p;
}

// ------------------------------------------------------------------ 2. Travel montage
function buildMontage() {
  const p = createProject({ name: 'Golden Hour — Travel Montage', width: 1280, height: 720, fps: 30, empty: true });
  const B = builder(p);
  const T = {
    fade: B.track('video', 'Fades'), title: B.track('video', 'Titles'), grade: B.track('video', 'Master grade'),
    leak: B.track('video', 'Light leaks'), v1: B.track('video', 'Scenes'), mus: B.track('audio', 'Music'), sfx: B.track('audio', 'Effects'),
  };
  const scenes = [
    { id: 'sunsetCoast', name: 'Ember Coast', sub: 'Golden hour on the shore', look: [['wheels', { liftX: -0.4, liftY: -0.35, gainX: 0.4, gainY: 0.32 }], ['colorBasic', { contrast: 0.12, saturation: 1.12 }]], tin: null, pan: [-30, 24] },
    { id: 'alpineMountains', name: 'Frostpeak Pass', sub: 'Above the cloud line', look: [['colorBasic', { temperature: -0.2, saturation: 1.1, exposure: 0.08 }], ['wheels', { liftX: -0.15, liftY: -0.35, gainX: 0.18, gainY: 0.08 }]], tin: ['wipeR', 1], pan: [28, -14] },
    { id: 'neonCity', name: 'Neon Harbour', sub: 'After dark', look: [['colorBasic', { saturation: 1.3, vibrance: 0.3, contrast: 0.1 }], ['glow', { threshold: 0.5, radius: 34, intensity: 1.0 }]], tin: ['slideL', 1], pan: [-22, 10] },
    { id: 'desertDunes', name: 'Ochre Dunes', sub: 'A sea of sand', look: [['colorBasic', { temperature: 0.25, saturation: 1.05, contrast: -0.05 }], ['grain', { amount: 0.05, size: 1.6 }]], tin: ['iris', 1], pan: [24, 16] },
    { id: 'auroraNight', name: 'Aurora Fjord', sub: 'Lights in the north', look: [['colorBasic', { exposure: 0.15, saturation: 1.2 }], ['glow', { threshold: 0.45, radius: 50, intensity: 0.9, color: '#bffff0' }]], tin: ['blur', 1.2], pan: [-18, -12] },
    { id: 'tropicalIsland', name: 'Lagoon Isles', sub: 'The end of the map', look: [['colorBasic', { saturation: 1.25, vibrance: 0.2, contrast: 0.08, temperature: 0.06 }]], tin: ['zoomOut', 1], pan: [20, 8] },
  ];
  scenes.forEach((s, i) => {
    const start = i * 4, dur = i === scenes.length - 1 ? 10 : 5;
    B.scene(T.v1, s.id, start, dur, {
      name: s.name + ' scene', fx: s.look, tin: s.tin || undefined,
      kf: {
        scaleX: [[0, 104, 'linear'], [dur, 118, 'linear']], scaleY: [[0, 104, 'linear'], [dur, 118, 'linear']],
        x: [[0, -s.pan[0] * 0.6, 'easeInOut'], [dur, s.pan[0], 'easeInOut']], y: [[0, -s.pan[1] * 0.6, 'easeInOut'], [dur, s.pan[1], 'easeInOut']],
      },
    });
    B.title(T.title, `${s.name}\n${s.sub}`, i ? start + 1.0 : 3.3, i ? 2.8 : 1.6, 'lowerThird', { size: 4.8, boxColor: '#101a33', boxOpacity: 80 });
    if (i > 0) B.scene(T.leak, 'lightLeak', start - 0.7, 2.0, { blend: 'screen', p: { opacity: 65 }, tin: ['fade', 0.5], tout: ['fade', 1.0], params: {} });
  });
  B.add(T.grade, 'adjust', 0, 30, {
    name: 'Master grade (curves + vignette)',
    fx: [['curves', { curves: { m: [[0, 0.02], [0.28, 0.22], [0.72, 0.8], [1, 0.98]], r: [[0, 0], [1, 1]], g: [[0, 0], [1, 1]], b: [[0, 0.03], [1, 0.96]] } }], ['vignette', { amount: 0.5, size: 0.55, softness: 0.65 }], ['grain', { amount: 0.07, size: 1.3 }]],
  });
  B.title(T.title, 'GOLDEN HOUR', 0.3, 2.9, 'cinematic', { size: 11, weight: 700, spacing: 22, inDur: 1.8, glowColor: '#ffb14a', posY: 44 });
  B.title(T.title, 'six places · one afternoon', 1.2, 2.0, null, { size: 3.2, weight: 400, spacing: 30, font: 'serif', posY: 56, italic: true, color: '#ffffff', inAnim: 'fade', inDur: 0.9, outAnim: 'fade', outDur: 0.5, shadow: true, shadowBlur: 24, weight: 600 });
  B.title(T.title, 'THE END', 24.2, 5.4, 'popLetters', { size: 16, color: '#ffe9bd', stroke: '#7a2a10', strokeW: 5, inDur: 1.2, outAnim: 'fade', outDur: 0.8, posY: 42 });
  B.title(T.title, 'made entirely with generated media in Penguin Motion', 25.4, 3.2, 'subtitle', { size: 3, posY: 62, inDur: 1, outDur: 0.6 });
  B.add(T.fade, 'solid', 0, 1.2, { name: 'Open', color: '#000000', tout: ['fade', 1.2] });
  B.add(T.fade, 'solid', 28.6, 1.4, { name: 'Close', color: '#000000', tin: ['fade', 1.4] });
  B.music(T.mus, 'travelChill', 0, { dur: 30, env: [[0, 0.0], [2, 0.9], [24, 0.9], [30, 0]], vol: 1 });
  B.music(T.sfx, 'whoosh', 3.5, { vol: 0.5 });
  B.music(T.sfx, 'whoosh', 11.5, { vol: 0.5 });
  B.music(T.sfx, 'sparkle', 19.4, { vol: 0.5 });
  B.music(T.sfx, 'impact', 24.1, { vol: 0.55 });
  for (let i = 1; i < 6; i++) p.markers.push({ id: uid('mk'), t: i * 4, name: scenes[i].name });
  return p;
}

// ------------------------------------------------------------------ 3. Green screen
function buildGreen() {
  const p = createProject({ name: 'Green-Screen Penguin Party', width: 1280, height: 720, fps: 30, empty: true });
  const B = builder(p);
  const T = {
    title: B.track('video', 'Titles'), fx: B.track('video', 'Overlay'), front: B.track('video', 'Penguin (keyed)'), mid: B.track('video', 'Orbs (keyed)'),
    raw: B.track('video', 'Raw footage'), bg: B.track('video', 'Background'), mus: B.track('audio', 'Music'), sfx: B.track('audio', 'Effects'),
  };
  const KEY = 3.2, LEN = 15;
  const chroma = (sim = 0.3) => ['chroma', { key: '#00ff00', similarity: sim, smooth: 0.12, spill: 0.8, choke: 0.08, feather: 0.8 }];
  B.scene(T.raw, 'greenPenguin', 0, KEY + 0.6, { name: 'Raw green-screen take', tout: ['wipeL', 0.6] });
  B.scene(T.bg, 'neonCity', KEY, 6, { name: 'Backdrop: city', fx: [['colorBasic', { saturation: 1.1 }]], tin: ['wipeR', 0.6], kf: { scaleX: [[0, 100, 'linear'], [6.2, 112, 'linear']], scaleY: [[0, 100, 'linear'], [6.2, 112, 'linear']] } });
  B.scene(T.bg, 'synthGrid', KEY + 5.4, LEN - KEY - 5.4, { name: 'Backdrop: synth grid', tin: ['blur', 1.2], fx: [['glow', { threshold: 0.6, radius: 30, intensity: 0.8 }]] });
  B.scene(T.mid, 'greenOrbs', KEY + 0.4, LEN - KEY - 0.4, { name: 'Orbs (keyed)', fx: [chroma(0.3)], tin: ['fade', 0.6], p: { scaleX: 100, scaleY: 100 } });
  B.scene(T.front, 'greenPenguin', KEY, LEN - KEY, {
    name: 'Penguin A (keyed)', fx: [chroma(0.3), ['glow', { threshold: 0.8, radius: 24, intensity: 0.5 }]], tin: ['zoomOut', 0.5], in: 0.4,
    kf: { x: [[0, 0, 'easeInOut'], [4, -260, 'easeInOut'], [8, -260, 'easeInOut'], [11, -150, 'backOut']], scaleX: [[0, 100, 'easeOut'], [4, 88, 'easeInOut'], [11.8, 88, 'linear']], scaleY: [[0, 100, 'easeOut'], [4, 88, 'easeInOut'], [11.8, 88, 'linear']] },
  });
  B.scene(T.front, 'greenPenguin', KEY + 4.2, LEN - KEY - 4.2, {
    name: 'Penguin B (keyed, recoloured)', params: { body: '#5a1c6e', accent: '#37d0ff', scarf: '#ffd23f' }, in: 1.1,
    fx: [chroma(0.3), ['colorBasic', { hue: 0, saturation: 1.1 }]], tin: ['slideL', 0.7], p: { x: 300, y: 20, scaleX: 82, scaleY: 82 },
    kf: { rotation: [[0, 0, 'easeInOut'], [1.5, -4, 'easeInOut'], [3, 4, 'easeInOut'], [4.5, -3, 'easeInOut'], [6.5, 3, 'easeInOut']] },
  });
  B.scene(T.fx, 'confetti', 9.2, 5.8, { blend: 'normal', tin: ['fade', 0.3], tout: ['fade', 1.0] });
  B.title(T.title, 'STEP 1 · SHOOT ON GREEN', 0.2, KEY - 0.2, 'lowerThird', { text: 'STEP 1 · SHOOT ON GREEN\nA flat, evenly lit green backdrop', size: 4.6 });
  B.title(T.title, 'STEP 2 · KEY OUT THE GREEN', KEY + 0.2, 3.2, 'lowerThird', { text: 'STEP 2 · KEY OUT THE GREEN\nChroma Key effect · spill suppression · edge feather', size: 4.2, boxColor: '#0d3b2a' });
  B.title(T.title, 'KEYED!', KEY - 0.1, 1.5, 'popLetters', { size: 17, posY: 40, inDur: 0.7 });
  B.title(T.title, 'STEP 3 · COMPOSITE', KEY + 3.8, 3.2, 'lowerThird', { text: 'STEP 3 · COMPOSITE\nNew backdrop · glow · a second keyed take', size: 4.4, boxColor: '#3a1757' });
  B.title(T.title, 'LIVE FROM ANTARCTICA', 10.2, 4.6, 'stroke', { size: 10.5, inDur: 0.9, outAnim: 'fade', outDur: 0.6, posY: 18, stroke: '#2a0a5a', strokeW: 8, color: '#fff7d6' });
  B.music(T.mus, 'funkJam', 0, { dur: LEN, fadeOut: 1.2 });
  B.music(T.sfx, 'whoosh', KEY - 0.4, { vol: 0.7 });
  B.music(T.sfx, 'sparkle', KEY, { vol: 0.7 });
  B.music(T.sfx, 'click', 0.2, { vol: 0.6 });
  B.music(T.sfx, 'stinger', 10.2, { vol: 0.5 });
  p.markers.push({ id: uid('mk'), t: KEY, name: 'Key ON' });
  return p;
}

// ------------------------------------------------------------------ 4. Colour grade lab
function buildGrade() {
  const p = createProject({ name: 'Colour Grade Lab', width: 1280, height: 720, fps: 30, empty: true });
  const B = builder(p);
  const T = {
    title: B.track('video', 'Labels'), c3: B.track('video', 'Right'), c2: B.track('video', 'Middle'), c1: B.track('video', 'Left'), base: B.track('video', 'Base'),
    mus: B.track('audio', 'Music'),
  };
  const LEN = 16;
  B.add(T.base, 'solid', 0, LEN, { name: 'Backdrop', color: '#0c1220' });
  const sceneP = { scene: 'sunsetCoast' };
  const col = (track, cropL, cropR, fx, kf = {}) => B.scene(track, 'sunsetCoast', 0, LEN, { name: 'Sunset coast', p: { cropL, cropR }, fx, kf });
  col(T.c1, 0, 66.667, []);
  col(T.c2, 33.333, 33.333, [
    ['wheels', { liftX: -0.4, liftY: -0.3, gainX: 0.42, gainY: 0.3 }], ['colorBasic', { contrast: 0.15, saturation: 1.15 }],
  ], {
    'fx0.liftX': [[0, 0, 'easeInOut'], [5, -0.5, 'easeInOut'], [10, 0.4, 'easeInOut'], [15, -0.4, 'easeInOut']],
    'fx0.liftY': [[0, 0, 'easeInOut'], [5, -0.4, 'easeInOut'], [10, -0.1, 'easeInOut'], [15, -0.3, 'easeInOut']],
    'fx0.gainX': [[0, 0, 'easeInOut'], [5, 0.5, 'easeInOut'], [10, -0.2, 'easeInOut'], [15, 0.42, 'easeInOut']],
    'fx0.gainY': [[0, 0, 'easeInOut'], [5, 0.3, 'easeInOut'], [10, 0.5, 'easeInOut'], [15, 0.3, 'easeInOut']],
  });
  col(T.c3, 66.667, 0, [
    ['colorBasic', { saturation: 0, contrast: 0.3 }],
    ['curves', { curves: { m: [[0, 0], [0.3, 0.2], [0.7, 0.82], [1, 1]], r: [[0, 0], [1, 1]], g: [[0, 0], [1, 1]], b: [[0, 0], [1, 1]] } }],
    ['vignette', { amount: 0.6, size: 0.45, softness: 0.7 }],
  ], { 'fx0.saturation': [[0, 0, 'linear'], [6, 0, 'easeInOut'], [10, 1.4, 'easeInOut'], [15, 0.2, 'easeInOut']] });
  const lab = (text, x, start, dur) => B.title(T.title, text, start, dur, null, { size: 3, weight: 800, spacing: 6, posX: x, posY: 92, box: true, boxColor: '#000000', boxOpacity: 60, boxPad: 18, inAnim: 'rise', inDur: 0.7, outAnim: 'fade', outDur: 0.4, shadow: false });
  lab('ORIGINAL', 16.67, 0.4, LEN - 0.8);
  lab('WHEELS · ANIMATED', 50, 0.6, LEN - 1.2);
  lab('CURVES · B&W → COLOUR', 83.33, 0.8, LEN - 1.6);
  B.title(T.title, 'COLOUR GRADE LAB', 0.3, 3.4, 'cinematic', { size: 8, posY: 40, weight: 700, spacing: 20, glowColor: '#ffb14a', inAnim: 'tracking', inDur: 1.4 });
  const dv = B.add(T.title, 'adjust', 0, LEN, { name: 'Divider lines + vignette', fx: [['vignette', { amount: 0.35, size: 0.6, softness: 0.8 }]] });
  B.music(T.mus, 'travelChill', 0, { dur: LEN, fadeIn: 1, fadeOut: 2, vol: 0.9 });
  return p;
}

// ------------------------------------------------------------------ 5. Keyframes & easing lab
function buildEasing() {
  const p = createProject({ name: 'Keyframes & Easing Lab', width: 1280, height: 720, fps: 30, empty: true });
  const B = builder(p);
  const T = {
    title: B.track('video', 'Labels'), logos: B.track('video', 'Racers'), bg: B.track('video', 'Backdrop'), mus: B.track('audio', 'Music'), sfx: B.track('audio', 'Effects'),
  };
  const LEN = 14;
  B.scene(T.bg, 'gridPaper', 0, LEN, { name: 'Grid paper', params: { bg: '#0f1830', line: '#7fb2ff', cell: 40 }, fx: [['vignette', { amount: 0.5 }]] });
  const eases = [['linear', 'Linear'], ['easeInOut', 'Ease in-out'], ['backOut', 'Back out'], ['bounce', 'Bounce'], ['elastic', 'Elastic'], ['expoOut', 'Expo out']];
  const rows = eases.length;
  eases.forEach(([e, label], i) => {
    const y = -250 + i * 100;
    const colr = ['#2e7bff', '#e0457b', '#1fae7e', '#e0902a', '#8a55d6', '#1fa5d0'][i];
    B.title(T.logos, 'PENGUIN', 0.8, LEN - 1.6, null, {
      size: 3.4, weight: 800, spacing: 8, box: true, boxColor: colr, boxOpacity: 100, boxPad: 26, boxRadius: 40, shadow: true, inAnim: 'none', outAnim: 'none',
    }, {
      name: 'Racer: ' + label, p: { y },
      kf: {
        x: [[0, -380, e], [2.2, 380, 'easeInOut'], [3.2, 380, e], [5.4, -380, 'easeInOut'], [6.4, -380, e], [8.6, 380, 'easeInOut'], [9.6, 380, e], [11.8, -380, 'linear']],
      },
    });
    B.title(T.title, label, 0, LEN, null, { size: 2.6, weight: 700, align: 'left', posX: 2.5, posY: 50 + (y / 720) * 100 - 3.4, shadow: true, color: '#cfe3ff', inAnim: 'slideR', inDur: 0.5, outAnim: 'none', spacing: 3 });
  });
  B.title(T.title, 'KEYFRAMES & EASING', 0.2, LEN - 0.2, 'cinematic', { size: 4.6, weight: 700, spacing: 20, posY: 6, glowColor: '#35c6ff', inAnim: 'fade', inDur: 1.2 });
  B.title(T.title, 'Select a racer, open the Keyframes tab and edit its curves', 0.2, LEN - 0.2, null, { size: 2.4, weight: 500, spacing: 6, posY: 95, color: '#8fb2ff', inAnim: 'fade', inDur: 1, shadow: false });
  B.music(T.mus, 'funkJam', 0, { dur: LEN, fadeOut: 1.5, vol: 0.8 });
  return p;
}

export const DEMOS = [
  { id: 'intro', name: 'Channel Intro', tag: 'Titles · glow · transitions', desc: 'A 12-second broadcast intro: animated gradient, synthwave world revealed by an iris wipe, a drawn-on penguin emblem, sparks, tracking-in titles, a master grade and a synthesized anthem with riser, impact and stinger.', build: buildIntro, accent: '#35c6ff', thumb: ['penguinLogo', 'synthGrid'] },
  { id: 'montage', name: 'Travel Montage', tag: 'Colour grading · Ken Burns', desc: 'Six procedural landscapes, each graded with lift/gamma/gain wheels, a master curves adjustment layer, five different transitions, lower-third titles, light leaks and a laid-back synthesized soundtrack with a volume envelope.', build: buildMontage, accent: '#ffb14a', thumb: ['sunsetCoast', 'auroraNight'] },
  { id: 'green', name: 'Green-Screen Party', tag: 'Chroma key · compositing', desc: 'Raw green-screen footage, then the Chroma Key effect with spill suppression drops two dancing penguins and bouncing orbs into a neon city — step-by-step with animated captions and a funky synthesized groove.', build: buildGreen, accent: '#4fd18b', thumb: ['greenPenguin', 'neonCity'] },
  { id: 'grade', name: 'Colour Grade Lab', tag: 'Wheels · curves · crop', desc: 'One shot, three treatments side by side: original, animated lift/gamma/gain wheels, and a black-and-white to colour reveal using RGB curves — everything keyframed so you can scrub and inspect.', build: buildGrade, accent: '#ff7a6b', thumb: ['sunsetCoast', 'tropicalIsland'] },
  { id: 'easing', name: 'Keyframes & Easing Lab', tag: 'Animation curves', desc: 'Six penguin racers share the same keyframed path but use different easing curves — linear, ease in-out, back, bounce, elastic and expo. Open the Keyframes tab to edit the curves yourself.', build: buildEasing, accent: '#b07dff', thumb: ['penguinLogo', 'gridPaper'] },
];
