/*
 * Synth Keys - a small WebAudio instrument (plain JS, no libraries, no samples).
 *
 * Signal path:  voices (oscillator -> ADSR gain) -> master gain -> compressor -> analyser -> speakers
 *               drum machine (oscillators + noise)  ->  the same master gain
 *
 *  - 2-octave piano (25 keys) rendered as DOM buttons; playable with mouse/touch (glide while dragging)
 *    and the computer keyboard: A S D F G H J K L ; '  = white keys, W E T Y U O P = black keys.
 *  - Waveform select, ADSR sliders, volume and octave shift (also Z / X keys).
 *  - Live oscilloscope drawn on a canvas from an AnalyserNode (time-domain data).
 *  - 16-step drum sequencer (kick / snare / hat). Steps are scheduled ahead of time on the
 *    audio clock (lookahead scheduler), so timing stays tight even when the UI thread is busy.
 *  - The AudioContext is created / resumed lazily on the first user gesture; a friendly message is
 *    shown when the Web Audio API is not available.
 */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var AC = window.AudioContext || window.webkitAudioContext;

  // ---------- state ----------
  var ctx = null, master = null, analyser = null, noiseBuf = null;
  var octave = 4;
  var voices = {};            // keyId -> { osc, gain, release(), }
  var settings = { wave: 'sawtooth', attack: 0.02, decay: 0.25, sustain: 0.6, release: 0.5, volume: 0.6 };

  // ---------- keyboard layout ----------
  var NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var BLACK = { 1: 1, 3: 1, 6: 1, 8: 1, 10: 1 };
  var NUM_KEYS = 25; // C .. C two octaves up
  // computer key -> semitone offset from the lowest C
  var KEYMAP = {
    a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11,
    k: 12, o: 13, l: 14, p: 15, ';': 16, "'": 17
  };
  var keyLabel = {};
  Object.keys(KEYMAP).forEach(function (k) { keyLabel[KEYMAP[k]] = k.toUpperCase(); });

  var piano = $('piano');
  var keyEls = [];

  function buildPiano() {
    var whiteCount = 0, i;
    for (i = 0; i < NUM_KEYS; i++) if (!BLACK[i % 12]) whiteCount++;
    var wPct = 100 / whiteCount;
    var wIndex = 0;
    for (i = 0; i < NUM_KEYS; i++) {
      var isBlack = !!BLACK[i % 12];
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'key ' + (isBlack ? 'black' : 'white');
      b.dataset.index = i;
      b.setAttribute('aria-label', NOTE_NAMES[i % 12]);
      b.tabIndex = -1;
      b.textContent = keyLabel[i] || '';
      if (isBlack) {
        b.style.width = (wPct * 0.6) + '%';
        b.style.left = (wIndex * wPct - wPct * 0.3) + '%';
      } else {
        b.style.width = wPct + '%';
        b.style.left = (wIndex * wPct) + '%';
        wIndex++;
      }
      piano.appendChild(b);
      keyEls.push(b);
    }
  }

  // ---------- audio engine ----------
  function showUnsupported() {
    $('unsupported').hidden = false;
    $('start-hint').hidden = true;
  }

  function ensureAudio() {
    if (!AC) { showUnsupported(); return false; }
    if (!ctx) {
      try {
        ctx = new AC();
      } catch (err) { showUnsupported(); return false; }
      master = ctx.createGain();
      master.gain.value = settings.volume;
      var comp = ctx.createDynamicsCompressor();
      analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      master.connect(comp);
      comp.connect(analyser);
      analyser.connect(ctx.destination);
      // one second of white noise, reused by snare and hat
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    $('start-hint').hidden = true;
    return true;
  }

  function midiToFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function baseMidi() { return 12 * (octave + 1); } // C4 = 60

  function noteOn(id) {
    if (!ensureAudio() || voices[id]) return;
    var t = ctx.currentTime;
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = settings.wave;
    osc.frequency.value = midiToFreq(baseMidi() + id);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.8, t + settings.attack);
    g.gain.setTargetAtTime(0.8 * settings.sustain, t + settings.attack, Math.max(settings.decay / 3, 0.005));
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    voices[id] = { osc: osc, gain: g };
    keyEls[id].classList.add('active');
  }

  function noteOff(id) {
    var v = voices[id];
    if (!v) return;
    delete voices[id];
    keyEls[id].classList.remove('active');
    var t = ctx.currentTime;
    var rel = settings.release;
    v.gain.gain.cancelScheduledValues(t);
    v.gain.gain.setValueAtTime(Math.max(v.gain.gain.value, 0.0001), t);
    v.gain.gain.setTargetAtTime(0, t, rel / 4);
    v.osc.stop(t + rel + 0.1);
    v.osc.onended = function () { v.osc.disconnect(); v.gain.disconnect(); };
  }

  function allOff() { Object.keys(voices).forEach(function (k) { noteOff(Number(k)); }); }

  // ---------- piano input ----------
  var pointerNote = {}; // pointerId -> key index
  piano.addEventListener('pointerdown', function (e) {
    var k = e.target.closest('.key');
    if (!k) return;
    e.preventDefault();
    var id = Number(k.dataset.index);
    pointerNote[e.pointerId] = id;
    noteOn(id);
    try { piano.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  piano.addEventListener('pointermove', function (e) {
    if (pointerNote[e.pointerId] == null) return;
    var under = document.elementFromPoint(e.clientX, e.clientY);
    var k = under && under.closest ? under.closest('.key') : null;
    if (!k) return;
    var id = Number(k.dataset.index);
    if (id !== pointerNote[e.pointerId]) {
      noteOff(pointerNote[e.pointerId]);
      pointerNote[e.pointerId] = id;
      noteOn(id);
    }
  });
  function pointerEnd(e) {
    if (pointerNote[e.pointerId] == null) return;
    noteOff(pointerNote[e.pointerId]);
    delete pointerNote[e.pointerId];
  }
  piano.addEventListener('pointerup', pointerEnd);
  piano.addEventListener('pointercancel', pointerEnd);

  var heldKeys = {};
  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var tag = e.target && e.target.tagName;
    if (tag === 'SELECT' || (tag === 'INPUT' && e.target.type !== 'range')) return;
    var key = e.key.toLowerCase();
    if (key === 'z' || key === 'x') { if (!e.repeat) shiftOctave(key === 'z' ? -1 : 1); return; }
    if (!(key in KEYMAP) || e.repeat) return;
    e.preventDefault();
    heldKeys[key] = true;
    noteOn(KEYMAP[key]);
  });
  window.addEventListener('keyup', function (e) {
    var key = e.key.toLowerCase();
    if (heldKeys[key]) { delete heldKeys[key]; noteOff(KEYMAP[key]); }
  });
  window.addEventListener('blur', function () { heldKeys = {}; if (ctx) allOff(); });

  // ---------- controls ----------
  function shiftOctave(d) {
    octave = Math.max(1, Math.min(7, octave + d));
    $('oct-val').textContent = octave;
    if (ctx) allOff();
  }
  $('oct-down').addEventListener('click', function () { shiftOctave(-1); });
  $('oct-up').addEventListener('click', function () { shiftOctave(1); });

  $('wave').addEventListener('change', function (e) { settings.wave = e.target.value; });

  var fmt = {
    attack: function (v) { return v.toFixed(2) + 's'; },
    decay: function (v) { return v.toFixed(2) + 's'; },
    sustain: function (v) { return Math.round(v * 100) + '%'; },
    release: function (v) { return v.toFixed(2) + 's'; },
    volume: function (v) { return Math.round(v * 100) + '%'; }
  };
  Object.keys(fmt).forEach(function (name) {
    var input = $(name);
    function update() {
      var v = parseFloat(input.value);
      settings[name] = v;
      $(name + '-o').textContent = fmt[name](v);
      if (name === 'volume' && master) master.gain.setTargetAtTime(v, ctx.currentTime, 0.01);
    }
    input.addEventListener('input', update);
    update();
  });

  // ---------- oscilloscope ----------
  var canvas = $('scope');
  var g2 = canvas.getContext('2d');
  var scopeData = null;

  function drawScope() {
    requestAnimationFrame(drawScope);
    var w = canvas.width, h = canvas.height;
    g2.fillStyle = '#090b14';
    g2.fillRect(0, 0, w, h);
    g2.strokeStyle = 'rgba(124, 92, 255, .18)';
    g2.lineWidth = 1;
    g2.beginPath();
    for (var x = 0; x <= w; x += w / 10) { g2.moveTo(x, 0); g2.lineTo(x, h); }
    for (var y = 0; y <= h; y += h / 4) { g2.moveTo(0, y); g2.lineTo(w, y); }
    g2.stroke();

    g2.lineWidth = 2;
    g2.strokeStyle = '#ff4fa3';
    g2.shadowColor = '#ff4fa3';
    g2.shadowBlur = 8;
    g2.beginPath();
    if (!analyser) {
      g2.moveTo(0, h / 2); g2.lineTo(w, h / 2);
    } else {
      if (!scopeData) scopeData = new Uint8Array(analyser.fftSize);
      analyser.getByteTimeDomainData(scopeData);
      // trigger on a rising zero crossing for a steadier picture
      var start = 0;
      for (var i = 1; i < scopeData.length / 2; i++) {
        if (scopeData[i - 1] < 128 && scopeData[i] >= 128) { start = i; break; }
      }
      var n = scopeData.length / 2;
      for (var j = 0; j < n; j++) {
        var px = j / (n - 1) * w;
        var py = (scopeData[start + j] / 255) * h;
        if (j === 0) g2.moveTo(px, py); else g2.lineTo(px, py);
      }
    }
    g2.stroke();
    g2.shadowBlur = 0;
  }

  // ---------- drum machine ----------
  var ROWS = [
    { name: 'Kick', pattern: '1000100010001001' },
    { name: 'Snare', pattern: '0000100000001000' },
    { name: 'Hat', pattern: '1010101010101011' }
  ];
  var steps = ROWS.map(function (r) { return r.pattern.split('').map(function (c) { return c === '1'; }); });
  var stepEls = [];
  var playing = false, current = 0, nextTime = 0, timer = null, drawQueue = [], lastShown = -1;

  function buildGrid() {
    var grid = $('grid');
    ROWS.forEach(function (row, r) {
      var lbl = document.createElement('div');
      lbl.className = 'lbl';
      lbl.textContent = row.name;
      grid.appendChild(lbl);
      stepEls[r] = [];
      for (var s = 0; s < 16; s++) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'step' + (s % 4 === 0 ? ' beat' : '') + (steps[r][s] ? ' on' : '');
        b.setAttribute('aria-label', row.name + ' step ' + (s + 1));
        b.setAttribute('aria-pressed', steps[r][s]);
        b.dataset.row = r; b.dataset.step = s;
        grid.appendChild(b);
        stepEls[r][s] = b;
      }
    });
    grid.addEventListener('click', function (e) {
      var b = e.target.closest('.step');
      if (!b) return;
      var r = +b.dataset.row, s = +b.dataset.step;
      steps[r][s] = !steps[r][s];
      b.classList.toggle('on', steps[r][s]);
      b.setAttribute('aria-pressed', steps[r][s]);
      if (steps[r][s] && ensureAudio() && !playing) playDrum(r, ctx.currentTime + 0.01); // audition
    });
  }

  function playDrum(row, t) {
    if (row === 0) kick(t); else if (row === 1) snare(t); else hat(t);
  }
  function noiseSource(t, dur) {
    var n = ctx.createBufferSource();
    n.buffer = noiseBuf;
    n.start(t, Math.random() * 0.5, dur);
    return n;
  }
  function kick(t) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(1, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + 0.4);
  }
  function snare(t) {
    var n = noiseSource(t, 0.25), hp = ctx.createBiquadFilter(), g = ctx.createGain();
    hp.type = 'highpass'; hp.frequency.value = 1500;
    g.gain.setValueAtTime(0.7, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    n.connect(hp); hp.connect(g); g.connect(master);
    var o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(120, t + 0.1);
    og.gain.setValueAtTime(0.5, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    o.connect(og); og.connect(master);
    o.start(t); o.stop(t + 0.15);
  }
  function hat(t) {
    var n = noiseSource(t, 0.08), hp = ctx.createBiquadFilter(), g = ctx.createGain();
    hp.type = 'highpass'; hp.frequency.value = 7500;
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    n.connect(hp); hp.connect(g); g.connect(master);
  }

  function scheduler() {
    var bpm = parseFloat($('bpm').value);
    var stepDur = 60 / bpm / 4; // sixteenth notes
    while (nextTime < ctx.currentTime + 0.12) {
      for (var r = 0; r < ROWS.length; r++) if (steps[r][current]) playDrum(r, nextTime);
      drawQueue.push({ step: current, time: nextTime });
      nextTime += stepDur;
      current = (current + 1) % 16;
    }
  }

  function showPlayhead() {
    requestAnimationFrame(showPlayhead);
    var shown = lastShown;
    if (ctx) {
      while (drawQueue.length && drawQueue[0].time <= ctx.currentTime) shown = drawQueue.shift().step;
    }
    if (shown !== lastShown || !playing) {
      for (var r = 0; r < stepEls.length; r++) {
        if (lastShown >= 0) stepEls[r][lastShown].classList.remove('now');
        if (playing && shown >= 0) stepEls[r][shown].classList.add('now');
      }
      lastShown = playing ? shown : -1;
    }
  }

  function setPlaying(on) {
    if (on && !ensureAudio()) return;
    playing = on;
    var btn = $('play');
    btn.innerHTML = on ? '&#9632; Stop' : '&#9654; Play';
    btn.classList.toggle('on', on);
    if (on) {
      current = 0;
      nextTime = ctx.currentTime + 0.06;
      drawQueue = [];
      scheduler();
      timer = setInterval(scheduler, 25);
    } else {
      clearInterval(timer);
      drawQueue = [];
    }
  }

  $('play').addEventListener('click', function () { setPlaying(!playing); });
  $('clear').addEventListener('click', function () {
    steps.forEach(function (row, r) {
      for (var s = 0; s < 16; s++) { row[s] = false; stepEls[r][s].classList.remove('on'); stepEls[r][s].setAttribute('aria-pressed', false); }
    });
  });
  $('bpm').addEventListener('input', function (e) { $('bpm-o').textContent = e.target.value + ' BPM'; });
  $('bpm-o').textContent = $('bpm').value + ' BPM';

  // ---------- init ----------
  buildPiano();
  buildGrid();
  if (!AC) showUnsupported();
  drawScope();
  showPlayhead();
})();
