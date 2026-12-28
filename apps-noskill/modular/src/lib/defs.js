// Module definitions shared by the UI and the DSP engine (plain data, no framework imports).
// Signal conventions inside the engine:
//   audio   : +-1 full scale
//   pitch   : 1 V/oct, 0 = C4 (261.626 Hz)
//   gate    : 0 / 1       trigger : short 1 pulse (>= 2 ms)
//   CV      : unitless, typically +-1 (envelopes 0..1)

export const CATS = {
  source: { name: 'Sources', color: '#ff9a3c' },
  mod: { name: 'Modulation', color: '#3ddc97' },
  filter: { name: 'Filter & Amp', color: '#b48cff' },
  util: { name: 'Utilities', color: '#6fb7ff' },
  seq: { name: 'Sequencing', color: '#ffd23f' },
  fx: { name: 'Effects', color: '#ff6fae' },
  view: { name: 'Scopes', color: '#4de1e8' },
  io: { name: 'In / Out', color: '#e6eef7' },
};

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export const SCALES = [
  { name: 'Chromatic', mask: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1] },
  { name: 'Major', mask: [1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1] },
  { name: 'Minor', mask: [1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0] },
  { name: 'Dorian', mask: [1, 0, 1, 1, 0, 1, 0, 1, 0, 1, 1, 0] },
  { name: 'Phrygian', mask: [1, 1, 0, 1, 0, 1, 0, 1, 1, 0, 1, 0] },
  { name: 'Lydian', mask: [1, 0, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1] },
  { name: 'Mixolydian', mask: [1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0] },
  { name: 'Harm. Minor', mask: [1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 0, 1] },
  { name: 'Maj Pentatonic', mask: [1, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0] },
  { name: 'Min Pentatonic', mask: [1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 0] },
  { name: 'Blues', mask: [1, 0, 0, 1, 0, 1, 1, 1, 0, 0, 1, 0] },
  { name: 'Whole Tone', mask: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0] },
  { name: 'Hirajoshi', mask: [1, 0, 1, 1, 0, 0, 0, 1, 1, 0, 0, 0] },
  { name: 'Custom', mask: null },
];

export const WT_BANKS = ['Organ', 'Glass', 'Vocal', 'Bell', 'Digital', 'Strings', 'Sweep', 'Metal'];

const K = (label, min, max, def, o = {}) => ({ type: 'knob', label, min, max, def, ...o });
const I = (label, min, max, def, o = {}) => ({ type: 'knob', label, min, max, def, step: 1, unit: 'int', ...o });
const C = (label, options, def, o = {}) => ({ type: 'choice', label, options, def, ...o });
const T = (label, def, o = {}) => ({ type: 'toggle', label, def, ...o });
const A = (def) => ({ type: 'array', def });
const IN = (id, label) => ({ id, label });

const W4 = ['Sine', 'Tri', 'Saw', 'Square'];
const WG4 = ['sine', 'tri', 'saw', 'square'];

export const MODULES = {
  // ------------------------------------------------------------------ sources
  vco: {
    name: 'VCO', cat: 'source', desc: 'Voltage controlled oscillator with sine/tri/saw/square, FM, PWM and hard sync.',
    inputs: [IN('pitch', 'V/OCT'), IN('fm', 'FM'), IN('sync', 'SYNC'), IN('pwm', 'PWM')],
    outputs: [IN('out', 'OUT'), IN('sub', 'SUB')],
    params: {
      wave: C('Wave', W4, 2, { glyphs: WG4 }),
      oct: I('Oct', -3, 3, 0, { unit: 'oct' }),
      semi: I('Semi', -12, 12, 0, { unit: 'semi' }),
      fine: K('Fine', -100, 100, 0, { unit: 'cents', dec: 0, bipolar: true }),
      pw: K('Width', 0.05, 0.95, 0.5, { unit: 'pct' }),
      pwm: K('PWM', 0, 1, 0, { unit: 'pct' }),
      fm: K('FM', 0, 1, 0, { unit: 'pct' }),
    },
    ui: [['wave'], ['oct', 'semi', 'fine'], ['pw', 'pwm:pwm', 'fm:fm'], ['i.pitch', 'i.sync', 'o.out', 'o.sub']],
  },
  wt: {
    name: 'Wavetable', cat: 'source', desc: 'Wavetable oscillator that morphs through 16 frames of 8 banks.',
    inputs: [IN('pitch', 'V/OCT'), IN('pos', 'POS'), IN('fm', 'FM')],
    outputs: [IN('out', 'OUT')],
    params: {
      bank: C('Bank', ['Organ', 'Glass', 'Vocal', 'Bell', 'Digital', 'Strings', 'Sweep', 'Metal'], 0),
      pos: K('Position', 0, 1, 0, { unit: 'pct' }),
      posmod: K('Pos CV', -1, 1, 0.5, { unit: 'pct', bipolar: true }),
      oct: I('Oct', -3, 3, 0, { unit: 'oct' }),
      semi: I('Semi', -12, 12, 0, { unit: 'semi' }),
      fine: K('Fine', -100, 100, 0, { unit: 'cents', dec: 0, bipolar: true }),
      fm: K('FM', 0, 1, 0, { unit: 'pct' }),
    },
    ui: [['@wtdisp'], ['bank'], ['pos', 'posmod:pos', 'fm:fm'], ['oct', 'semi', 'fine'], ['i.pitch', 'o.out']],
  },
  noise: {
    name: 'Noise', cat: 'source', desc: 'White, pink and brown noise.',
    inputs: [], outputs: [IN('white', 'WHITE'), IN('pink', 'PINK'), IN('brown', 'BROWN')],
    params: {}, ui: [['@noisedisp'], ['o.white', 'o.pink', 'o.brown']],
  },
  drum: {
    name: 'Drum Voice', cat: 'source', desc: 'Synthesised kick, snare, hats, clap, tom and rim voice. Trigger it with any gate.',
    inputs: [IN('trig', 'TRIG'), IN('acc', 'ACC')],
    outputs: [IN('out', 'OUT')],
    params: {
      type: C('Type', ['Kick', 'Snare', 'C-Hat', 'O-Hat', 'Clap', 'Tom', 'Rim'], 0),
      tune: K('Tune', -12, 12, 0, { unit: 'semi', dec: 1, bipolar: true }),
      decay: K('Decay', 0, 1, 0.5, { unit: 'pct' }),
      tone: K('Tone', 0, 1, 0.5, { unit: 'pct' }),
      punch: K('Punch', 0, 1, 0.5, { unit: 'pct' }),
      drive: K('Drive', 0, 1, 0.2, { unit: 'pct' }),
      level: K('Level', 0, 1, 0.8, { unit: 'pct' }),
    },
    ui: [['type'], ['tune', 'decay', 'tone'], ['punch', 'drive', 'level'], ['i.trig', 'i.acc', 'o.out']],
  },
  pluck: {
    name: 'Pluck', cat: 'source', desc: 'Karplus-Strong plucked string. Trigger it and give it a pitch.',
    inputs: [IN('pitch', 'V/OCT'), IN('trig', 'TRIG')],
    outputs: [IN('out', 'OUT')],
    params: {
      decay: K('Decay', 0, 1, 0.6, { unit: 'pct' }),
      damp: K('Damp', 0, 1, 0.4, { unit: 'pct' }),
      bright: K('Bright', 0, 1, 0.6, { unit: 'pct' }),
      oct: I('Oct', -3, 3, 0, { unit: 'oct' }),
      level: K('Level', 0, 1, 0.8, { unit: 'pct' }),
    },
    ui: [['decay', 'damp', 'bright'], ['oct', 'level'], ['i.pitch', 'i.trig', 'o.out']],
  },

  // ----------------------------------------------------------------- modulation
  lfo: {
    name: 'LFO', cat: 'mod', desc: 'Low frequency oscillator: 7 shapes, depth, offset and a quadrature output.',
    inputs: [IN('rate', 'RATE'), IN('rst', 'RESET')],
    outputs: [IN('out', 'OUT'), IN('quad', 'QUAD')],
    params: {
      wave: C('Wave', ['Sine', 'Tri', 'Saw', 'Ramp', 'Square', 'S&H', 'Smooth'], 0, { glyphs: ['sine', 'tri', 'saw', 'ramp', 'square', 'rand', 'smooth'] }),
      rate: K('Rate', 0.02, 40, 1, { curve: 'exp', unit: 'hz' }),
      depth: K('Depth', 0, 1, 1, { unit: 'pct' }),
      offset: K('Offset', -1, 1, 0, { unit: 'pct', bipolar: true }),
      uni: T('Unipolar', 0),
    },
    ui: [['wave'], ['rate:rate', 'depth', 'offset'], ['uni'], ['i.rst', 'o.out', 'o.quad']],
  },
  adsr: {
    name: 'ADSR', cat: 'mod', desc: 'Exponential envelope generator. Gate in, envelope out.',
    inputs: [IN('gate', 'GATE')],
    outputs: [IN('out', 'OUT'), IN('inv', 'INV')],
    params: {
      a: K('Attack', 0.0005, 10, 0.01, { curve: 'exp', unit: 's' }),
      d: K('Decay', 0.005, 10, 0.3, { curve: 'exp', unit: 's' }),
      s: K('Sustain', 0, 1, 0.6, { unit: 'pct' }),
      r: K('Release', 0.005, 15, 0.4, { curve: 'exp', unit: 's' }),
      amt: K('Level', 0, 1, 1, { unit: 'pct' }),
    },
    ui: [['@envdisp'], ['a', 'd', 's'], ['r', 'amt'], ['i.gate', 'o.out', 'o.inv']],
  },
  rand: {
    name: 'Random', cat: 'mod', desc: 'Generative source: stepped random, smooth random, probability gates and a looping shift-register (Turing-style) sequence.',
    inputs: [IN('clk', 'CLK')],
    outputs: [IN('step', 'STEP'), IN('smooth', 'SMTH'), IN('gate', 'GATE'), IN('turing', 'LOOP')],
    params: {
      rate: K('Rate', 0.05, 20, 2, { curve: 'exp', unit: 'hz' }),
      range: K('Range', 0, 5, 1, { unit: 'num', dec: 2 }),
      offset: K('Offset', -2, 2, 0, { unit: 'num', dec: 2, bipolar: true }),
      slew: K('Slew', 0, 1, 0.5, { unit: 'pct' }),
      prob: K('Prob', 0, 1, 0.5, { unit: 'pct' }),
      lock: K('Lock', 0, 1, 0.5, { unit: 'pct' }),
      len: I('Length', 2, 16, 8),
    },
    ui: [['rate', 'range', 'offset'], ['slew', 'prob', 'lock'], ['len'], ['i.clk', 'o.step', 'o.smooth', 'o.gate', 'o.turing']],
  },

  // ------------------------------------------------------------- filter & amp
  vcf: {
    name: 'VCF', cat: 'filter', desc: 'Resonant state-variable filter: low pass (12/24 dB), band pass, high pass, notch.',
    inputs: [IN('in', 'IN'), IN('cut', 'CUT'), IN('kbd', 'V/OCT'), IN('res', 'RES')],
    outputs: [IN('out', 'OUT')],
    params: {
      mode: C('Mode', ['LP 12', 'LP 24', 'BP', 'HP', 'Notch'], 1),
      cutoff: K('Cutoff', 20, 20000, 1200, { curve: 'exp', unit: 'hz' }),
      res: K('Reso', 0, 1, 0.25, { unit: 'pct' }),
      drive: K('Drive', 0, 1, 0.1, { unit: 'pct' }),
      cv: K('CV Amt', -1, 1, 0.5, { unit: 'pct', bipolar: true }),
      track: K('Track', 0, 1, 0, { unit: 'pct' }),
    },
    ui: [['mode'], ['cutoff:cut', 'res:res', 'drive'], ['cv', 'track:kbd'], ['i.in', 'o.out']],
  },
  vca: {
    name: 'VCA', cat: 'filter', desc: 'Voltage controlled amplifier. With nothing patched into CV it is a plain gain knob.',
    inputs: [IN('in', 'IN'), IN('cv', 'CV')],
    outputs: [IN('out', 'OUT')],
    params: {
      gain: K('Gain', 0, 2, 1, { unit: 'pct' }),
      resp: C('Response', ['Lin', 'Exp'], 0),
    },
    ui: [['gain:cv', 'resp'], ['i.in', 'o.out']],
  },
  dist: {
    name: 'Distortion', cat: 'fx', desc: 'Soft clip, hard clip, wavefolder and bit-crusher.',
    inputs: [IN('in', 'IN'), IN('drive', 'DRIVE')],
    outputs: [IN('out', 'OUT')],
    params: {
      type: C('Type', ['Soft', 'Hard', 'Fold', 'Crush'], 0),
      drive: K('Drive', 0, 1, 0.4, { unit: 'pct' }),
      tone: K('Tone', 0, 1, 0.7, { unit: 'pct' }),
      mix: K('Mix', 0, 1, 1, { unit: 'pct' }),
      level: K('Level', 0, 1, 0.7, { unit: 'pct' }),
    },
    ui: [['type'], ['drive:drive', 'tone', 'mix'], ['level'], ['i.in', 'o.out']],
  },

  // ----------------------------------------------------------------- utilities
  mixer: {
    name: 'Mixer', cat: 'util', desc: 'Four channel mixer with faders.',
    inputs: [IN('in1', '1'), IN('in2', '2'), IN('in3', '3'), IN('in4', '4')],
    outputs: [IN('out', 'OUT')],
    params: {
      l1: K('1', 0, 1, 0.7, { unit: 'pct', slider: true }),
      l2: K('2', 0, 1, 0.7, { unit: 'pct', slider: true }),
      l3: K('3', 0, 1, 0.7, { unit: 'pct', slider: true }),
      l4: K('4', 0, 1, 0.7, { unit: 'pct', slider: true }),
      master: K('Master', 0, 1, 0.8, { unit: 'pct', slider: true }),
    },
    ui: [['i.in1', 'i.in2', 'i.in3', 'i.in4', 'sp'], ['l1', 'l2', 'l3', 'l4', 'master'], ['sp', 'sp', 'sp', 'sp', 'o.out']],
  },
  attn: {
    name: 'Attenuverter', cat: 'util', desc: 'Two channel attenuator / inverter / offset. Unpatched inputs become constant voltage sources.',
    inputs: [IN('in1', 'IN 1'), IN('in2', 'IN 2')],
    outputs: [IN('out1', 'OUT 1'), IN('out2', 'OUT 2')],
    params: {
      g1: K('Amount', -1, 1, 1, { unit: 'pct', bipolar: true }),
      o1: K('Offset', -2, 2, 0, { unit: 'num', dec: 2, bipolar: true }),
      g2: K('Amount', -1, 1, 1, { unit: 'pct', bipolar: true }),
      o2: K('Offset', -2, 2, 0, { unit: 'num', dec: 2, bipolar: true }),
    },
    ui: [['g1', 'o1'], ['i.in1', 'o.out1'], ['g2', 'o2'], ['i.in2', 'o.out2']],
  },
  sh: {
    name: 'Sample & Hold', cat: 'util', desc: 'Sample & hold or track & hold with slew. Uses internal noise when IN is unpatched.',
    inputs: [IN('in', 'IN'), IN('trig', 'TRIG')],
    outputs: [IN('out', 'OUT')],
    params: {
      mode: C('Mode', ['S&H', 'T&H'], 0),
      slew: K('Slew', 0, 1, 0, { unit: 's', curve: 'pow' }),
    },
    ui: [['mode', 'slew'], ['i.in', 'i.trig', 'o.out']],
  },
  quant: {
    name: 'Quantizer', cat: 'util', desc: 'Snaps pitch CV to a musical scale. Click the keys to build a custom scale.',
    inputs: [IN('in', 'IN'), IN('trig', 'TRIG')],
    outputs: [IN('out', 'OUT'), IN('chg', 'CHG')],
    params: {
      scale: C('Scale', SCALES.map((s) => s.name), 1),
      root: C('Root', NOTE_NAMES, 0),
      mask: A([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]),
    },
    ui: [['@qdisp'], ['scale'], ['root'], ['i.in', 'i.trig', 'o.out', 'o.chg']],
  },

  // ---------------------------------------------------------------- sequencing
  clock: {
    name: 'Clock', cat: 'seq', desc: 'Master clock with swing. Outputs quarter, eighth, sixteenth and triplet pulses.',
    inputs: [IN('run', 'RUN')],
    outputs: [IN('q', '1/4'), IN('e', '1/8'), IN('s', '1/16'), IN('t', '1/8T'), IN('rst', 'RST')],
    params: {
      bpm: K('Tempo', 20, 300, 120, { unit: 'bpm', dec: 1 }),
      swing: K('Swing', 0, 0.5, 0, { unit: 'pct2' }),
      pw: K('Gate', 0.05, 0.9, 0.4, { unit: 'pct' }),
      run: T('Run', 1),
    },
    ui: [['@clockdisp'], ['bpm', 'swing', 'pw'], ['run'], ['i.run', 'o.q', 'o.e', 'o.s'], ['sp', 'o.t', 'o.rst']],
  },
  clkdiv: {
    name: 'Clock Divider', cat: 'seq', desc: 'Divides an incoming clock by 2, 3, 4, 6, 8 and 16.',
    inputs: [IN('clk', 'CLK'), IN('rst', 'RST')],
    outputs: [IN('d2', '/2'), IN('d3', '/3'), IN('d4', '/4'), IN('d6', '/6'), IN('d8', '/8'), IN('d16', '/16')],
    params: {},
    ui: [['i.clk', 'i.rst'], ['o.d2', 'o.d3', 'o.d4'], ['o.d6', 'o.d8', 'o.d16']],
  },
  seq: {
    name: 'Step Sequencer', cat: 'seq', desc: 'Up to 16 steps of pitch, gate, accent and slide. Click or drag across the bars to draw a melody.',
    inputs: [IN('clk', 'CLK'), IN('rst', 'RST')],
    outputs: [IN('pitch', 'PITCH'), IN('gate', 'GATE'), IN('acc', 'ACC')],
    params: {
      steps: I('Steps', 1, 16, 8),
      len: K('Gate', 0.05, 1, 0.5, { unit: 'pct' }),
      glide: K('Glide', 0, 0.5, 0.06, { unit: 's', curve: 'pow' }),
      oct: I('Oct', -3, 3, 0, { unit: 'oct' }),
      dir: C('Dir', ['Fwd', 'Rev', 'Ping', 'Rand'], 0),
      notes: A([0, 0, 12, 0, 7, 0, 10, 3, 0, 0, 12, 0, 7, 5, 3, 0]),
      on: A([1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1]),
      acc: A([1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0]),
      slide: A([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
    },
    ui: [['@seqdisp'], ['steps', 'len', 'glide', 'oct', 'dir'], ['i.clk', 'i.rst', 'o.pitch', 'o.gate', 'o.acc']],
  },
  euclid: {
    name: 'Euclidean', cat: 'seq', desc: 'Euclidean rhythm generator: spreads N hits as evenly as possible over M steps.',
    inputs: [IN('clk', 'CLK'), IN('rst', 'RST')],
    outputs: [IN('out', 'OUT'), IN('inv', 'INV'), IN('eoc', 'EOC')],
    params: {
      steps: I('Steps', 1, 32, 16),
      hits: I('Hits', 0, 32, 5),
      rot: I('Rotate', 0, 31, 0),
      len: K('Gate', 0.05, 1, 0.4, { unit: 'pct' }),
    },
    ui: [['@eucdisp'], ['steps', 'hits', 'rot', 'len'], ['i.clk', 'i.rst', 'o.out', 'o.inv', 'o.eoc']],
  },

  // ------------------------------------------------------------------- effects
  delay: {
    name: 'Delay', cat: 'fx', desc: 'Stereo ping-pong delay with filtered, saturating feedback and tape-style wobble.',
    inputs: [IN('in', 'IN'), IN('time', 'TIME')],
    outputs: [IN('l', 'L'), IN('r', 'R')],
    params: {
      time: K('Time', 0.01, 2, 0.375, { curve: 'exp', unit: 's' }),
      fb: K('Feedback', 0, 0.95, 0.45, { unit: 'pct' }),
      tone: K('Tone', 0, 1, 0.6, { unit: 'pct' }),
      mix: K('Mix', 0, 1, 0.35, { unit: 'pct' }),
      mod: K('Wobble', 0, 1, 0.1, { unit: 'pct' }),
      pp: T('Ping-Pong', 1),
    },
    ui: [['time:time', 'fb', 'tone'], ['mix', 'mod', 'pp'], ['i.in', 'o.l', 'o.r']],
  },
  reverb: {
    name: 'Reverb', cat: 'fx', desc: 'Lush stereo reverb (feedback delay network). Decay at 100% freezes the tail.',
    inputs: [IN('l', 'IN L'), IN('r', 'IN R')],
    outputs: [IN('ol', 'L'), IN('or', 'R')],
    params: {
      size: K('Size', 0, 1, 0.6, { unit: 'pct' }),
      decay: K('Decay', 0, 1, 0.6, { unit: 'pct' }),
      damp: K('Damp', 0, 1, 0.4, { unit: 'pct' }),
      pre: K('Pre-delay', 0, 0.25, 0.02, { unit: 's', curve: 'pow' }),
      mod: K('Shimmer', 0, 1, 0.3, { unit: 'pct' }),
      mix: K('Mix', 0, 1, 0.3, { unit: 'pct' }),
    },
    ui: [['size', 'decay', 'damp'], ['pre', 'mod', 'mix'], ['i.l', 'i.r', 'o.ol', 'o.or']],
  },
  chorus: {
    name: 'Chorus', cat: 'fx', desc: 'Chorus, ensemble and flanger with stereo output.',
    inputs: [IN('in', 'IN')],
    outputs: [IN('l', 'L'), IN('r', 'R')],
    params: {
      mode: C('Mode', ['Chorus', 'Ensemble', 'Flanger'], 0),
      rate: K('Rate', 0.05, 8, 0.5, { curve: 'exp', unit: 'hz' }),
      depth: K('Depth', 0, 1, 0.5, { unit: 'pct' }),
      mix: K('Mix', 0, 1, 0.5, { unit: 'pct' }),
    },
    ui: [['mode'], ['rate', 'depth', 'mix'], ['i.in', 'o.l', 'o.r']],
  },

  // -------------------------------------------------------------------- scopes
  scope: {
    name: 'Oscilloscope', cat: 'view', desc: 'Two channel oscilloscope with trigger.',
    inputs: [IN('a', 'A'), IN('b', 'B'), IN('trig', 'EXT')],
    outputs: [],
    params: {
      time: C('Time', ['1 ms', '2 ms', '5 ms', '10 ms', '20 ms', '50 ms', '100 ms', '200 ms', '500 ms', '1 s', '2 s', '4 s'], 3),
      ga: K('Gain A', 0.1, 10, 1, { curve: 'exp', unit: 'x' }),
      gb: K('Gain B', 0.1, 10, 1, { curve: 'exp', unit: 'x' }),
      level: K('Trig', -1, 1, 0, { unit: 'num', dec: 2, bipolar: true }),
    },
    ui: [['@scopedisp'], ['time'], ['ga', 'gb', 'level'], ['i.a', 'i.b', 'i.trig']],
  },
  spectrum: {
    name: 'Spectrum', cat: 'view', desc: 'FFT spectrum analyser (log frequency).',
    inputs: [IN('in', 'IN')],
    outputs: [],
    params: {
      floor: K('Floor', -100, -30, -80, { unit: 'db', dec: 0 }),
      tilt: K('Tilt', 0, 6, 3, { unit: 'num', dec: 1 }),
      smooth: K('Smooth', 0, 0.95, 0.7, { unit: 'pct' }),
    },
    ui: [['@specdisp'], ['floor', 'tilt', 'smooth'], ['i.in']],
  },

  // ----------------------------------------------------------------------- i/o
  keys: {
    name: 'Keyboard / MIDI', cat: 'io', desc: 'Computer keyboard (A-K row, W-U for sharps; Z/X shift octave), on-screen keys and Web MIDI input.',
    inputs: [],
    outputs: [IN('pitch', 'PITCH'), IN('gate', 'GATE'), IN('vel', 'VEL'), IN('mod', 'MOD'), IN('bend', 'BEND')],
    params: {
      oct: I('Octave', -3, 3, 0, { unit: 'oct' }),
      glide: K('Glide', 0, 1, 0, { unit: 's', curve: 'pow' }),
      bend: I('Bend', 1, 12, 2, { unit: 'semi' }),
      hold: T('Hold', 0),
    },
    ui: [['@keysdisp'], ['oct', 'glide', 'bend', 'hold'], ['o.pitch', 'o.gate', 'o.vel', 'o.mod', 'o.bend']],
  },
  out: {
    name: 'Audio Output', cat: 'io', desc: 'The speakers. Right input is normalled to left.',
    inputs: [IN('l', 'L'), IN('r', 'R')],
    outputs: [],
    params: {
      vol: K('Volume', 0, 1, 0.7, { unit: 'vol' }),
      mute: T('Mute', 0),
    },
    ui: [['@outdisp'], ['vol', 'mute'], ['i.l', 'i.r']],
  },
  note: {
    name: 'Note', cat: 'io', desc: 'A sticky note for labelling your patch.',
    inputs: [], outputs: [],
    params: { text: { type: 'text', def: 'Note…' }, w: { type: 'num', def: 200 }, h: { type: 'num', def: 90 } },
    ui: [['@notedisp']],
    noDsp: true,
  },
};

export const MODULE_TYPES = Object.keys(MODULES);

export function defaultParams(type) {
  const d = MODULES[type];
  const out = {};
  for (const [k, p] of Object.entries(d.params)) out[k] = Array.isArray(p.def) ? p.def.slice() : p.def;
  return out;
}

export function volGain(v) { return v * v * 1.6; }

let uid = 0;
export function newId(type) {
  uid++;
  return type + '_' + Date.now().toString(36).slice(-4) + uid.toString(36) + Math.floor(Math.random() * 1296).toString(36);
}

export function inIndex(type, id) { return MODULES[type].inputs.findIndex((p) => p.id === id); }
export function outIndex(type, id) { return MODULES[type].outputs.findIndex((p) => p.id === id); }

// Euclidean rhythm: spreads `hits` as evenly as possible over `steps`, rotated left by `rot`.
export function euclidPattern(steps, hits, rot = 0) {
  steps = Math.max(1, Math.min(64, Math.round(steps)));
  hits = Math.max(0, Math.min(steps, Math.round(hits)));
  const out = new Array(steps).fill(0);
  if (hits === 0) return out;
  for (let i = 0; i < steps; i++) out[i] = (i * hits) % steps < hits ? 1 : 0;
  const r = ((Math.round(rot) % steps) + steps) % steps;
  return out.map((_, i) => out[(i + r) % steps]);
}
