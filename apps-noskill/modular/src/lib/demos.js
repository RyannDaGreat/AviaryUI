import { defaultParams } from './defs.js';

// Tiny patch builder used by the demos. Modules carry a (col,row) layout hint; the app measures the
// rendered panels and packs them into tidy columns (see arrange() in the store).
class B {
  constructor() { this.modules = []; this.cables = []; this.n = 0; }
  add(id, type, col, row, params = {}) {
    this.modules.push({ id, type, col, row, x: col * 260, y: row * 300, params: { ...defaultParams(type), ...params } });
    return id;
  }
  note(id, col, row, text, w = 220, h = 120) { return this.add(id, 'note', col, row, { text, w, h }); }
  // wire('a.out -> b.in')
  wire(spec, color) {
    const COLORS = ['#ff5d73', '#ffb347', '#ffe066', '#7ee787', '#4de1e8', '#6fa8ff', '#b48cff', '#ff7ad9'];
    const [a, b] = spec.split('->').map((s) => s.trim());
    const [fm, fp] = a.split('.'), [tm, tp] = b.split('.');
    this.cables.push({ id: 'c' + this.n, from: [fm, fp], to: [tm, tp], color: color || COLORS[this.n % COLORS.length] });
    this.n++;
  }
  wires(list) { list.forEach((s) => this.wire(s)); }
  done() { return { app: 'penguin-modular', version: 1, modules: this.modules, cables: this.cables }; }
}

// ===================================================================================== 1. Ambient drone
function ambient() {
  const b = new B();
  b.add('lfo1', 'lfo', 0, 0, { rate: 0.13, depth: 1 });
  b.add('lfo2', 'lfo', 0, 1, { rate: 0.045, depth: 0.8 });
  b.add('lfo3', 'lfo', 0, 2, { rate: 0.033, depth: 0.3, offset: 0.7, uni: 1 });
  b.note('n1', 0, 3, 'GLACIAL DRIFT\nFour detuned oscillators (D, A) breathe through a slow filter. Random "stars" twinkle on top, quantised to D minor pentatonic.\nTry: VCF Cutoff, Reverb Decay, Random Prob.', 230, 150);
  b.add('vco1', 'vco', 1, 0, { wave: 2, oct: -1, semi: 2 });
  b.add('vco2', 'vco', 1, 1, { wave: 2, oct: -1, semi: 2, fine: 12 });
  b.add('vco3', 'vco', 1, 2, { wave: 1, oct: -2, semi: 2 });
  b.add('vco4', 'vco', 1, 3, { wave: 3, oct: -1, semi: 9, fine: -6, pw: 0.4, pwm: 0.7 });
  b.add('mix1', 'mixer', 2, 0, { l1: 0.55, l2: 0.55, l3: 0.8, l4: 0.3, master: 0.7 });
  b.add('vcf', 'vcf', 2, 1, { mode: 1, cutoff: 850, res: 0.4, drive: 0.2, cv: 0.45 });
  b.add('vca', 'vca', 2, 2, { gain: 1 });
  b.add('rand', 'rand', 3, 0, { rate: 0.35, range: 1.0, offset: 0.3, prob: 0.55, slew: 0 });
  b.add('quant', 'quant', 3, 1, { scale: 9, root: 2 });
  b.add('vco5', 'vco', 3, 2, { wave: 0, oct: 1 });
  b.add('adsr', 'adsr', 3, 3, { a: 0.6, d: 1.8, s: 0, r: 3 });
  b.add('vca2', 'vca', 4, 0, { gain: 0.6 });
  b.add('delay', 'delay', 4, 1, { time: 0.62, fb: 0.55, tone: 0.45, mix: 0.5, mod: 0.2, pp: 1 });
  b.add('mix2', 'mixer', 4, 2, { l1: 0.75, l2: 0.35, l3: 0.35, l4: 0, master: 0.9 });
  b.add('chorus', 'chorus', 4, 3, { mode: 1, rate: 0.35, depth: 0.55, mix: 0.55 });
  b.add('reverb', 'reverb', 5, 0, { size: 0.85, decay: 0.88, damp: 0.45, pre: 0.04, mod: 0.5, mix: 0.55 });
  b.add('out', 'out', 5, 1, { vol: 0.46 });
  b.add('spec', 'spectrum', 5, 2, {});
  b.add('scope', 'scope', 5, 3, { time: 11 });
  b.wires([
    'lfo1.out -> vco4.pwm',
    'vco1.out -> mix1.in1', 'vco2.out -> mix1.in2', 'vco3.out -> mix1.in3', 'vco4.out -> mix1.in4',
    'mix1.out -> vcf.in', 'lfo2.out -> vcf.cut', 'vcf.out -> vca.in', 'lfo3.out -> vca.cv',
    'rand.step -> quant.in', 'quant.out -> vco5.pitch', 'rand.gate -> adsr.gate',
    'vco5.out -> vca2.in', 'adsr.out -> vca2.cv', 'vca2.out -> delay.in',
    'delay.l -> mix2.in2', 'delay.r -> mix2.in3', 'vca.out -> mix2.in1',
    'mix2.out -> chorus.in', 'chorus.l -> reverb.l', 'chorus.r -> reverb.r',
    'reverb.ol -> out.l', 'reverb.or -> out.r', 'reverb.ol -> spec.in',
    'lfo2.out -> scope.a', 'lfo3.out -> scope.b',
  ]);
  return b.done();
}

// ===================================================================================== 2. Techno
function techno() {
  const b = new B();
  b.add('clk', 'clock', 0, 0, { bpm: 130, swing: 0.04, pw: 0.5 });
  b.note('n1', 0, 1, 'WAREHOUSE 130\nKick on every beat feeds an envelope that ducks the bass and stab (side-chain pump). Euclidean rhythms drive claps and hats; the sequencer rolls a minor bassline.\nTry: VCF Cutoff on the bass, Seq pattern, Clock tempo.', 230, 170);
  b.add('euc_clap', 'euclid', 1, 0, { steps: 8, hits: 2, rot: 2, len: 0.4 });
  b.add('euc_ch', 'euclid', 1, 1, { steps: 16, hits: 11, rot: 0, len: 0.3 });
  b.add('euc_oh', 'euclid', 1, 2, { steps: 16, hits: 4, rot: 2, len: 0.3 });
  b.add('euc_st', 'euclid', 1, 3, { steps: 16, hits: 5, rot: 3, len: 0.5 });
  b.add('kick', 'drum', 2, 0, { type: 0, tune: -1, decay: 0.55, tone: 0.5, punch: 0.65, drive: 0.3, level: 0.9 });
  b.add('clap', 'drum', 2, 1, { type: 4, decay: 0.5, tone: 0.5, level: 0.6 });
  b.add('chat', 'drum', 2, 2, { type: 2, decay: 0.3, tone: 0.55, level: 0.5 });
  b.add('ohat', 'drum', 2, 3, { type: 3, decay: 0.4, tone: 0.5, level: 0.45 });
  b.add('mixD', 'mixer', 3, 0, { l1: 0.9, l2: 0.6, l3: 0.55, l4: 0.5, master: 0.85 });
  b.add('duck', 'adsr', 3, 1, { a: 0.001, d: 0.28, s: 0, r: 0.05 });
  b.add('seq', 'seq', 3, 2, {
    steps: 16, len: 0.55, glide: 0.06, oct: 0,
    notes: [0, 0, 12, 0, 0, 0, 12, 10, 0, 0, 12, 0, 0, 3, 12, 7],
    on: [0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1],
    acc: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
    slide: [0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0],
  });
  b.add('vcoA', 'vco', 4, 0, { wave: 2, oct: -2 });
  b.add('vcoB', 'vco', 4, 1, { wave: 3, oct: -2, fine: 6, pw: 0.45 });
  b.add('mixB', 'mixer', 4, 2, { l1: 0.7, l2: 0.45, l3: 0, l4: 0, master: 0.9 });
  b.add('envF', 'adsr', 4, 3, { a: 0.002, d: 0.22, s: 0.05, r: 0.1 });
  b.add('vcfB', 'vcf', 5, 0, { mode: 1, cutoff: 240, res: 0.55, drive: 0.35, cv: 0.5 });
  b.add('envA', 'adsr', 5, 1, { a: 0.002, d: 0.25, s: 0.55, r: 0.08 });
  b.add('vcaB', 'vca', 5, 2, { gain: 1 });
  b.add('distB', 'dist', 5, 3, { type: 0, drive: 0.35, tone: 0.6, mix: 0.6, level: 0.8 });
  b.add('attn', 'attn', 6, 0, { g1: 1, o1: 1 });
  b.add('vcoS1', 'vco', 6, 1, { wave: 2, oct: 0 });
  b.add('vcoS2', 'vco', 6, 2, { wave: 3, oct: 0, semi: 7, fine: -8, pw: 0.35 });
  b.add('mixS', 'mixer', 6, 3, { l1: 0.6, l2: 0.45, l3: 0, l4: 0, master: 0.8 });
  b.add('envS', 'adsr', 7, 0, { a: 0.002, d: 0.18, s: 0, r: 0.12 });
  b.add('vcfS', 'vcf', 7, 1, { mode: 0, cutoff: 700, res: 0.5, drive: 0.1, cv: 0.5 });
  b.add('vcaS', 'vca', 7, 2, { gain: 0.9 });
  b.add('dlyS', 'delay', 7, 3, { time: 0.346, fb: 0.5, tone: 0.5, mix: 0.45, mod: 0.1, pp: 1 });
  b.add('mixM', 'mixer', 8, 0, { l1: 0.8, l2: 0.55, l3: 0.35, l4: 0.35, master: 0.9 });
  b.add('vcaD', 'vca', 8, 1, { gain: 1 });
  b.add('mixF', 'mixer', 8, 2, { l1: 0.9, l2: 0.85, l3: 0, l4: 0, master: 0.9 });
  b.add('rev', 'reverb', 9, 0, { size: 0.55, decay: 0.45, damp: 0.5, pre: 0.01, mod: 0.2, mix: 0.16 });
  b.add('out', 'out', 9, 1, { vol: 0.66 });
  b.add('scope', 'scope', 9, 2, { time: 4, ga: 1 });
  b.add('spec', 'spectrum', 9, 3, {});
  b.wires([
    'clk.q -> kick.trig', 'clk.q -> duck.gate',
    'clk.e -> euc_clap.clk', 'clk.s -> euc_ch.clk', 'clk.s -> euc_oh.clk', 'clk.s -> euc_st.clk', 'clk.s -> seq.clk',
    'euc_clap.out -> clap.trig', 'euc_ch.out -> chat.trig', 'euc_oh.out -> ohat.trig',
    'kick.out -> mixD.in1', 'clap.out -> mixD.in2', 'chat.out -> mixD.in3', 'ohat.out -> mixD.in4',
    'seq.pitch -> vcoA.pitch', 'seq.pitch -> vcoB.pitch', 'seq.gate -> envF.gate', 'seq.gate -> envA.gate',
    'vcoA.out -> mixB.in1', 'vcoB.out -> mixB.in2', 'mixB.out -> vcfB.in', 'envF.out -> vcfB.cut', 'seq.acc -> vcfB.cut',
    'vcfB.out -> vcaB.in', 'envA.out -> vcaB.cv', 'vcaB.out -> distB.in',
    'seq.pitch -> attn.in1', 'attn.out1 -> vcoS1.pitch', 'attn.out1 -> vcoS2.pitch',
    'euc_st.out -> envS.gate', 'vcoS1.out -> mixS.in1', 'vcoS2.out -> mixS.in2', 'mixS.out -> vcfS.in', 'envS.out -> vcfS.cut',
    'vcfS.out -> vcaS.in', 'envS.out -> vcaS.cv', 'vcaS.out -> dlyS.in',
    'distB.out -> mixM.in1', 'dlyS.l -> mixM.in2', 'dlyS.r -> mixM.in3',
    'mixM.out -> vcaD.in', 'duck.inv -> vcaD.cv',
    'mixD.out -> mixF.in1', 'vcaD.out -> mixF.in2',
    'mixF.out -> rev.l', 'rev.ol -> out.l', 'rev.or -> out.r',
    'kick.out -> scope.a', 'vcaB.out -> scope.b', 'rev.ol -> spec.in',
  ]);
  return b.done();
}

// ===================================================================================== 3. Berlin-school arp
function berlin() {
  const b = new B();
  b.add('clk', 'clock', 0, 0, { bpm: 104, swing: 0, pw: 0.5 });
  b.add('div', 'clkdiv', 0, 1, {});
  b.add('lfo1', 'lfo', 0, 2, { rate: 0.09, depth: 0.5 });
  b.add('lfo2', 'lfo', 0, 3, { rate: 0.31, depth: 1 });
  b.note('n1', 0, 4, 'BERLIN NIGHT DRIVE\nA 16-step arpeggio and a 4-step root sequence are summed, then snapped to A minor by the quantizer. Pulse-width and filter drift with slow LFOs; a dotted-eighth ping-pong delay does the rest.\nTry: Delay Feedback, VCF Cutoff, Seq notes.', 240, 170);
  b.add('seqA', 'seq', 1, 0, {
    steps: 16, len: 0.55, glide: 0, oct: 0,
    notes: [-3, 4, 9, 12, 16, 12, 9, 4, -3, 4, 9, 12, 19, 16, 12, 9],
    on: new Array(16).fill(1),
    acc: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
    slide: new Array(16).fill(0),
  });
  b.add('seqB', 'seq', 1, 1, {
    steps: 4, len: 0.95, glide: 0, oct: 0,
    notes: [0, -2, -4, -2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    on: new Array(16).fill(1), acc: new Array(16).fill(0), slide: new Array(16).fill(0),
  });
  b.add('quant', 'quant', 2, 0, { scale: 2, root: 9 });
  b.add('attn', 'attn', 2, 1, { g1: 1, o1: -0.25 });
  b.add('quant2', 'quant', 2, 2, { scale: 2, root: 9 });
  b.add('vco1', 'vco', 3, 0, { wave: 2, oct: 0, semi: 0 });
  b.add('vco2', 'vco', 3, 1, { wave: 3, oct: 0, fine: 9, pw: 0.35, pwm: 0.6 });
  b.add('wt', 'wt', 3, 2, { bank: 5, pos: 0.3, posmod: 0.6, oct: -1 });
  b.add('lfo3', 'lfo', 3, 3, { rate: 0.07, depth: 1, wave: 1 });
  b.add('mixA', 'mixer', 4, 0, { l1: 0.6, l2: 0.45, l3: 0, l4: 0, master: 0.85 });
  b.add('envF', 'adsr', 4, 1, { a: 0.003, d: 0.3, s: 0.1, r: 0.25 });
  b.add('envA', 'adsr', 4, 2, { a: 0.004, d: 0.32, s: 0.35, r: 0.4 });
  b.add('vcfP', 'vcf', 4, 3, { mode: 0, cutoff: 1300, res: 0.2, drive: 0, cv: 0 });
  b.add('vcf', 'vcf', 5, 0, { mode: 1, cutoff: 680, res: 0.5, drive: 0.25, cv: 0.45, track: 0.35 });
  b.add('vca', 'vca', 5, 1, { gain: 1 });
  b.add('delay', 'delay', 5, 2, { time: 0.433, fb: 0.52, tone: 0.55, mix: 0.42, mod: 0.15, pp: 1 });
  b.add('mix3', 'mixer', 6, 0, { l1: 0.7, l2: 0.7, l3: 0.35, l4: 0, master: 0.9 });
  b.add('chorus', 'chorus', 6, 1, { mode: 0, rate: 0.4, depth: 0.5, mix: 0.4 });
  b.add('reverb', 'reverb', 6, 2, { size: 0.72, decay: 0.7, damp: 0.5, pre: 0.025, mod: 0.35, mix: 0.35 });
  b.add('out', 'out', 7, 0, { vol: 0.52 });
  b.add('scope', 'scope', 7, 1, { time: 6 });
  b.add('spec', 'spectrum', 7, 2, {});
  b.wires([
    'clk.s -> seqA.clk', 'clk.q -> div.clk', 'div.d4 -> seqB.clk', 'clk.rst -> seqA.rst', 'clk.rst -> seqB.rst',
    'seqA.pitch -> quant.in', 'seqB.pitch -> quant.in', 'quant.out -> vco1.pitch', 'quant.out -> vco2.pitch', 'quant.out -> vcf.kbd',
    'seqB.pitch -> attn.in1', 'attn.out1 -> quant2.in', 'quant2.out -> wt.pitch',
    'lfo2.out -> vco2.pwm', 'lfo3.out -> wt.pos', 'lfo1.out -> vcf.cut',
    'vco1.out -> mixA.in1', 'vco2.out -> mixA.in2', 'mixA.out -> vcf.in',
    'seqA.gate -> envF.gate', 'seqA.gate -> envA.gate', 'envF.out -> vcf.cut',
    'vcf.out -> vca.in', 'envA.out -> vca.cv', 'vca.out -> delay.in',
    'delay.l -> mix3.in1', 'delay.r -> mix3.in2',
    'wt.out -> vcfP.in', 'vcfP.out -> mix3.in3',
    'mix3.out -> chorus.in', 'chorus.l -> reverb.l', 'chorus.r -> reverb.r',
    'reverb.ol -> out.l', 'reverb.or -> out.r', 'vca.out -> scope.a', 'quant.out -> scope.b', 'reverb.ol -> spec.in',
  ]);
  return b.done();
}

// ===================================================================================== 4. Generative bells
function bells() {
  const b = new B();
  b.add('rand1', 'rand', 0, 0, { rate: 1.6, range: 1.2, offset: 0.4, prob: 0.5, slew: 0 });
  b.add('rand2', 'rand', 0, 1, { rate: 0.8, range: 1.0, offset: -0.3, prob: 0.4, slew: 0 });
  b.add('rand3', 'rand', 0, 2, { rate: 2.4, range: 1.0, offset: 0.7, prob: 0.8, lock: 0.92, len: 8 });
  b.note('n1', 0, 3, 'GLASS GARDEN\nThree random sources play three voices, all snapped to C Lydian: an FM bell (carrier + decaying modulator), a Karplus-Strong pluck, and a looping shift-register melody on the Glass wavetable.\nTry: Random Prob / Lock, Quantizer scale, Reverb Decay.', 250, 190);
  b.add('quant1', 'quant', 1, 0, { scale: 5, root: 0 });
  b.add('quant2', 'quant', 1, 1, { scale: 5, root: 0 });
  b.add('quant3', 'quant', 1, 2, { scale: 5, root: 0 });
  b.add('vcoM', 'vco', 2, 0, { wave: 0, oct: 1, semi: 22 });
  b.add('vcoC', 'vco', 2, 1, { wave: 0, oct: 1, fm: 0.3 });
  b.add('pluck', 'pluck', 2, 2, { decay: 0.7, damp: 0.35, bright: 0.65, oct: 0, level: 0.8 });
  b.add('wt', 'wt', 2, 3, { bank: 1, pos: 0.45, posmod: 0, oct: 0 });
  b.add('envM', 'adsr', 3, 0, { a: 0.001, d: 1.0, s: 0, r: 1.0 });
  b.add('envC', 'adsr', 3, 1, { a: 0.002, d: 2.8, s: 0, r: 2.8 });
  b.add('envW', 'adsr', 3, 2, { a: 0.02, d: 0.9, s: 0, r: 0.9 });
  b.add('vcaM', 'vca', 4, 0, { gain: 1 });
  b.add('vcaC', 'vca', 4, 1, { gain: 0.8 });
  b.add('vcaW', 'vca', 4, 2, { gain: 0.45 });
  b.add('drone', 'vco', 4, 3, { wave: 0, oct: -2, semi: 0 });
  b.add('lfo', 'lfo', 5, 3, { rate: 0.08, depth: 0.3, offset: 0.35, uni: 1 });
  b.add('mix', 'mixer', 5, 0, { l1: 0.8, l2: 0.8, l3: 0.55, l4: 0.5, master: 0.9 });
  b.add('vcaDr', 'vca', 5, 1, { gain: 0.5 });
  b.add('delay', 'delay', 6, 0, { time: 0.5, fb: 0.5, tone: 0.5, mix: 0.4, mod: 0.2, pp: 1 });
  b.add('mix2', 'mixer', 6, 1, { l1: 0.7, l2: 0.7, l3: 0, l4: 0, master: 0.9 });
  b.add('reverb', 'reverb', 7, 0, { size: 0.85, decay: 0.8, damp: 0.35, pre: 0.03, mod: 0.5, mix: 0.5 });
  b.add('out', 'out', 7, 1, { vol: 0.62 });
  b.add('spec', 'spectrum', 7, 2, {});
  b.add('scope', 'scope', 7, 3, { time: 8 });
  b.wires([
    'rand1.step -> quant1.in', 'rand2.step -> quant2.in', 'rand3.turing -> quant3.in',
    'quant1.out -> vcoM.pitch', 'quant1.out -> vcoC.pitch', 'quant2.out -> pluck.pitch', 'quant3.out -> wt.pitch',
    'rand1.gate -> envM.gate', 'rand1.gate -> envC.gate', 'rand2.gate -> pluck.trig', 'rand3.gate -> envW.gate',
    'vcoM.out -> vcaM.in', 'envM.out -> vcaM.cv', 'vcaM.out -> vcoC.fm',
    'vcoC.out -> vcaC.in', 'envC.out -> vcaC.cv', 'wt.out -> vcaW.in', 'envW.out -> vcaW.cv',
    'vcaC.out -> mix.in1', 'pluck.out -> mix.in2', 'vcaW.out -> mix.in3',
    'drone.out -> vcaDr.in', 'lfo.out -> vcaDr.cv', 'vcaDr.out -> mix.in4',
    'mix.out -> delay.in', 'delay.l -> mix2.in1', 'delay.r -> mix2.in2',
    'mix2.out -> reverb.l', 'reverb.ol -> out.l', 'reverb.or -> out.r', 'reverb.ol -> spec.in', 'vcaC.out -> scope.a', 'vcaM.out -> scope.b',
  ]);
  return b.done();
}

// ===================================================================================== 5. Percussion
function percussion() {
  const b = new B();
  b.add('clk', 'clock', 0, 0, { bpm: 104, swing: 0.2, pw: 0.5 });
  b.note('n1', 0, 1, 'RHYTHM LAB\nEight Euclidean generators with different step counts drive seven synthesised drum voices, a shaker (noise + filter) and a kalimba. The 12-step tom and 14-step kalimba drift against the 16-step bar.\nTry: change any Hits / Steps / Rotate knob.', 250, 170);
  const POS = {'clk': [0, 0], 'n1': [0, 1], 'e_k': [1, 0], 'e_s': [1, 1], 'e_ch': [1, 2], 'e_oh': [1, 3], 'e_cl': [2, 0], 'e_t': [2, 1], 'e_r': [2, 2], 'e_sh': [2, 3], 'kick': [3, 0], 'snare': [3, 1], 'chat': [3, 2], 'ohat': [3, 3], 'clap': [4, 0], 'tom': [4, 1], 'rim': [4, 2], 'e_p': [4, 3], 'noise': [5, 0], 'vcfN': [5, 1], 'envN': [5, 2], 'vcaN': [5, 3], 'rand': [6, 0], 'quant': [6, 1], 'pluck': [6, 2], 'mixA': [7, 0], 'mixB': [7, 1], 'mixC': [7, 2], 'delay': [8, 0], 'reverb': [8, 1], 'out': [8, 2], 'scope': [9, 0], 'spec': [9, 1]};
  const eu = (id, row, steps, hits, rot, len = 0.35) => b.add(id, 'euclid', POS[id][0], POS[id][1], { steps, hits, rot, len });
  eu('e_k', 0, 16, 5, 0); eu('e_s', 1, 16, 2, 4); eu('e_ch', 2, 16, 11, 0, 0.3); eu('e_oh', 3, 16, 3, 6, 0.3);
  eu('e_cl', 4, 8, 3, 1); eu('e_t', 5, 12, 5, 0); eu('e_r', 6, 16, 7, 1, 0.2);
  b.add('kick', 'drum', 3, 0, { type: 0, tune: 0, decay: 0.55, tone: 0.45, punch: 0.6, drive: 0.25, level: 0.9 });
  b.add('snare', 'drum', 3, 1, { type: 1, tune: 0, decay: 0.4, tone: 0.5, punch: 0.5, drive: 0.15, level: 0.75 });
  b.add('chat', 'drum', 3, 2, { type: 2, decay: 0.25, tone: 0.5, level: 0.45 });
  b.add('ohat', 'drum', 3, 3, { type: 3, decay: 0.45, tone: 0.5, level: 0.4 });
  b.add('clap', 'drum', 4, 0, { type: 4, decay: 0.45, tone: 0.5, level: 0.55 });
  b.add('tom', 'drum', 4, 1, { type: 5, tune: -3, decay: 0.5, tone: 0.4, punch: 0.5, level: 0.7 });
  b.add('rim', 'drum', 4, 2, { type: 6, level: 0.55 });
  b.add('e_sh', 'euclid', 2, 3, { steps: 16, hits: 13, rot: 0, len: 0.3 });
  b.add('noise', 'noise', 5, 0, {});
  b.add('vcfN', 'vcf', 5, 1, { mode: 3, cutoff: 6500, res: 0.2, drive: 0, cv: 0 });
  b.add('envN', 'adsr', 5, 2, { a: 0.003, d: 0.07, s: 0, r: 0.05, amt: 0.7 });
  b.add('vcaN', 'vca', 5, 3, { gain: 0.8 });
  b.add('e_p', 'euclid', 4, 3, { steps: 14, hits: 5, rot: 0, len: 0.4 });
  b.add('rand', 'rand', 6, 0, { rate: 2, range: 1.0, offset: 0.4, prob: 1, slew: 0 });
  b.add('quant', 'quant', 6, 1, { scale: 9, root: 9 });
  b.add('pluck', 'pluck', 6, 2, { decay: 0.45, damp: 0.5, bright: 0.7, oct: 1, level: 0.7 });
  b.add('mixA', 'mixer', 7, 0, { l1: 0.9, l2: 0.8, l3: 0.7, l4: 0.7, master: 0.9 });
  b.add('mixB', 'mixer', 7, 1, { l1: 0.7, l2: 0.7, l3: 0.6, l4: 0.5, master: 0.9 });
  b.add('mixC', 'mixer', 7, 2, { l1: 0.9, l2: 0.9, l3: 0.55, l4: 0, master: 0.9 });
  b.add('delay', 'delay', 8, 0, { time: 0.43, fb: 0.38, tone: 0.45, mix: 0.22, mod: 0.1, pp: 1 });
  b.add('reverb', 'reverb', 8, 1, { size: 0.45, decay: 0.4, damp: 0.55, pre: 0.01, mod: 0.2, mix: 0.18 });
  b.add('out', 'out', 8, 2, { vol: 0.6 });
  b.add('scope', 'scope', 9, 0, { time: 6 });
  b.add('spec', 'spectrum', 9, 1, {});
  b.wires([
    'clk.s -> e_k.clk', 'clk.s -> e_s.clk', 'clk.s -> e_ch.clk', 'clk.s -> e_oh.clk', 'clk.e -> e_cl.clk', 'clk.s -> e_t.clk', 'clk.s -> e_r.clk', 'clk.s -> e_sh.clk', 'clk.s -> e_p.clk',
    'e_k.out -> kick.trig', 'e_s.out -> snare.trig', 'e_ch.out -> chat.trig', 'e_oh.out -> ohat.trig', 'e_cl.out -> clap.trig', 'e_t.out -> tom.trig', 'e_r.out -> rim.trig',
    'e_sh.out -> envN.gate', 'noise.white -> vcfN.in', 'vcfN.out -> vcaN.in', 'envN.out -> vcaN.cv',
    'rand.step -> quant.in', 'quant.out -> pluck.pitch', 'e_p.out -> pluck.trig', 'clk.e -> rand.clk',
    'kick.out -> mixA.in1', 'snare.out -> mixA.in2', 'chat.out -> mixA.in3', 'ohat.out -> mixA.in4',
    'clap.out -> mixB.in1', 'tom.out -> mixB.in2', 'rim.out -> mixB.in3', 'vcaN.out -> mixB.in4',
    'mixA.out -> mixC.in1', 'mixB.out -> mixC.in2', 'pluck.out -> mixC.in3',
    'mixC.out -> delay.in', 'delay.l -> reverb.l', 'delay.r -> reverb.r',
    'reverb.ol -> out.l', 'reverb.or -> out.r', 'mixC.out -> scope.a', 'reverb.ol -> spec.in',
  ]);
  return b.done();
}

// ===================================================================================== 6. Keys playground
function keys() {
  const b = new B();
  b.add('keys', 'keys', 0, 0, { oct: 0, glide: 0.04, bend: 2 });
  b.note('n1', 0, 1, 'PLAY ME\nType on the computer keyboard (A S D F G H J K, W E T Y U for sharps; Z / X change octave) or click the on-screen keys. The mod wheel (right slider) adds vibrato and opens the filter. A gentle kalimba pattern plays by itself so you can jam over it.', 250, 190);
  b.add('lfo', 'lfo', 1, 0, { rate: 5.4, depth: 1, wave: 0 });
  b.add('vcaV', 'vca', 1, 1, { gain: 0.06 });
  b.add('vco1', 'vco', 2, 0, { wave: 2, oct: 0 });
  b.add('vco2', 'vco', 2, 1, { wave: 3, oct: 0, fine: 7, pw: 0.4 });
  b.add('wt', 'wt', 2, 2, { bank: 2, pos: 0.15, posmod: 0.7, oct: 0 });
  b.add('mix', 'mixer', 3, 0, { l1: 0.55, l2: 0.35, l3: 0.35, l4: 0, master: 0.9 });
  b.add('envF', 'adsr', 3, 1, { a: 0.01, d: 0.5, s: 0.3, r: 0.4 });
  b.add('envA', 'adsr', 3, 2, { a: 0.008, d: 0.4, s: 0.6, r: 0.6 });
  b.add('vcf', 'vcf', 4, 0, { mode: 1, cutoff: 700, res: 0.3, drive: 0.1, cv: 0.45, track: 0.5 });
  b.add('vca', 'vca', 4, 1, { gain: 1 });
  b.add('clk', 'clock', 0, 2, { bpm: 92 });
  b.add('seq', 'seq', 1, 2, {
    steps: 8, len: 0.4, glide: 0, oct: 0,
    notes: [0, 7, 12, 7, 5, 12, 10, 7, 0, 0, 0, 0, 0, 0, 0, 0],
    on: [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0], acc: new Array(16).fill(0), slide: new Array(16).fill(0),
  });
  b.add('quant', 'quant', 2, 3, { scale: 2, root: 0 });
  b.add('pluck', 'pluck', 3, 3, { decay: 0.55, damp: 0.5, bright: 0.55, oct: 0, level: 0.65 });
  b.add('mix2', 'mixer', 5, 0, { l1: 0.8, l2: 0.55, l3: 0, l4: 0, master: 0.9 });
  b.add('chorus', 'chorus', 5, 1, { mode: 1, rate: 0.5, depth: 0.45, mix: 0.4 });
  b.add('delay', 'delay', 6, 0, { time: 0.4, fb: 0.35, tone: 0.55, mix: 0.25, mod: 0.1, pp: 1 });
  b.add('reverb', 'reverb', 6, 1, { size: 0.65, decay: 0.6, damp: 0.45, pre: 0.02, mod: 0.3, mix: 0.3 });
  b.add('out', 'out', 7, 0, { vol: 0.8 });
  b.add('scope', 'scope', 7, 1, { time: 3 });
  b.add('spec', 'spectrum', 7, 2, {});
  b.wires([
    'lfo.out -> vcaV.in', 'keys.mod -> vcaV.cv', 'keys.pitch -> vco1.pitch', 'keys.pitch -> vco2.pitch', 'keys.pitch -> wt.pitch',
    'vcaV.out -> vco1.pitch', 'vcaV.out -> vco2.pitch', 'vcaV.out -> wt.pitch',
    'vco1.out -> mix.in1', 'vco2.out -> mix.in2', 'wt.out -> mix.in3', 'mix.out -> vcf.in',
    'keys.gate -> envF.gate', 'keys.gate -> envA.gate', 'envF.out -> vcf.cut', 'keys.mod -> vcf.cut', 'keys.pitch -> vcf.kbd',
    'vcf.out -> vca.in', 'envA.out -> vca.cv', 'vca.out -> mix2.in1',
    'clk.e -> seq.clk', 'seq.pitch -> quant.in', 'quant.out -> pluck.pitch', 'seq.gate -> pluck.trig', 'pluck.out -> mix2.in2',
    'mix2.out -> chorus.in', 'chorus.l -> delay.in', 'chorus.r -> reverb.r', 'delay.l -> reverb.l',
    'reverb.ol -> out.l', 'reverb.or -> out.r', 'vca.out -> scope.a', 'reverb.ol -> spec.in',
  ]);
  return b.done();
}

export const DEMOS = [
  { id: 'ambient', name: 'Glacial Drift', blurb: 'Ambient drone: detuned saws breathe through a slow filter while random stars twinkle into a huge reverb.', tags: ['drone', 'LFO', 'reverb', 'random'], hue: 190, tip: 'Sit back, then pull the VCF Cutoff or Reverb Decay.', build: ambient },
  { id: 'techno', name: 'Warehouse 130', blurb: 'Four-on-the-floor techno: a side-chain ducking envelope, Euclidean hats and claps, a rolling acid-ish bassline.', tags: ['techno', 'sequencer', 'euclid', 'drums'], hue: 12, tip: 'Try the bass VCF Cutoff and the Seq bars.', build: techno },
  { id: 'berlin', name: 'Berlin Night Drive', blurb: 'Sequencer-school arpeggio: 16-step arp + chord roots into a scale quantizer, ping-pong echo and a string-wavetable pad.', tags: ['arpeggio', 'quantizer', 'delay', 'wavetable'], hue: 270, tip: 'Draw new notes in the arp bars — they stay in A minor.', build: berlin },
  { id: 'bells', name: 'Glass Garden', blurb: 'Generative bells: random sources, FM bell, plucked string and a looping shift-register melody in C Lydian.', tags: ['generative', 'FM', 'pluck', 'random'], hue: 165, tip: 'Raise a Random module\'s Lock to freeze its loop.', build: bells },
  { id: 'perc', name: 'Rhythm Lab', blurb: 'Pure percussion: eight Euclidean patterns, seven drum voices, a noise shaker and a kalimba with swing and polymeter.', tags: ['percussion', 'euclid', 'swing', 'drums'], hue: 38, tip: 'Change a Euclid module\'s Steps to shift the polymeter.', build: percussion },
  { id: 'keys', name: 'Play Me', blurb: 'A playable synth voice for your keyboard or MIDI — with vibrato on the mod wheel and a kalimba jamming along.', tags: ['keyboard', 'MIDI', 'wavetable', 'live'], hue: 320, tip: 'Press A S D F G H J K to play. Z / X shift octave.', build: keys },
];
export { B };
