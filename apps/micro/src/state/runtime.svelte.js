/**
 * Runtime: compile, simulator and serial state, and the animation loop that drives the simulator in real time.
 * The UI reads `build`, `sim`, `serial`, `plot` and `view`; it changes them only through the functions here.
 */
import {Simulation} from "../sim/engine.js";
import {compileSketch} from "../compiler/compile.js";
import {project} from "./project.svelte.js";
import {playBuzzers, stopAudio, unlockAudio} from "../io/audio.js";
import {appendText, parsePlotLine, LINE_ENDINGS} from "../io/serialText.js";
import {PART_TYPES} from "../parts/catalog.js";

const SNAPSHOT_INTERVAL_MS = 33;  // the UI redraws the simulator state about 30 times a second
const ACTIVITY_MS = 90;  // how long the TX/RX LEDs stay lit after a byte
const SERIAL_LINES_KEPT = 5000;  // the monitor's DOM gets slow beyond this many lines
const PLOT_POINTS_KEPT = 500;  // samples per plotted series (the plotter's width)
const DEFAULT_BAUD = 9600;
const RUNTIME_PROP_KEYS = new Set(["pressed"]);  // props that change while the simulation runs, beside the catalog's `runtime` ones

/** Compile result and status. */
export const build = $state({phase: "idle", stage: "", result: null, error: null, hexOfRun: null});
/** Simulator status. */
export const sim = $state({loaded: false, running: false, paused: false, speed: 1, baud: 0, mips: 0, timeMs: 0});
/** Serial monitor and plotter data. */
export const serial = $state({lines: [], partial: "", monitorBaud: DEFAULT_BAUD, autoBaud: true, lineEnding: "nl", mismatch: false});
export const plot = $state({series: {}, order: [], version: 0});
/** The latest simulator snapshot (replaced every frame), and the serial activity LEDs. */
export const view = $state({snap: null, tx: false, rx: false});

let engine = null;
let rafId = 0;
let lastFrame = 0;
let lastSnapshot = 0;
let lastTx = 0, lastRx = 0;
let topologyKey = "";

/** Pure function. A key that changes when the circuit's wiring or static props change (not runtime props such as a knob). */
function circuitKey(circuit) {
  const staticProps = part => Object.entries(part.props ?? {}).filter(([key]) => !RUNTIME_PROP_KEYS.has(key) && !PART_TYPES[part.type].props.find(def => def.key === key)?.runtime);
  return JSON.stringify([circuit.parts.map(part => [part.id, part.type, part.x, part.y, part.rot, staticProps(part)]), circuit.wires.map(wire => [wire.a, wire.b])]);
}

/** Query. The simulator, created on first use. */
function simulation() {
  if (!engine) {
    engine = new Simulation({onSerialByte: receiveByte});
    engine.speed = sim.speed;
  }
  return engine;
}

/** Command. Handles a byte the sketch sent over Serial. */
function receiveByte(byte) {
  lastRx = performance.now();
  const baud = engine?.baud ?? 0;
  if (serial.autoBaud && baud && baud !== serial.monitorBaud) serial.monitorBaud = baud;
  serial.mismatch = baud !== 0 && baud !== serial.monitorBaud;
  const text = serial.mismatch ? "\uFFFD" : String.fromCharCode(byte);
  const next = appendText({lines: [], partial: serial.partial}, text);
  serial.partial = next.partial;
  for (const line of next.finished) {
    serial.lines.push({text: line, dir: "rx"});
    for (const sample of parsePlotLine(line)) addPlotSample(sample);
  }
  if (serial.lines.length > SERIAL_LINES_KEPT) serial.lines.splice(0, serial.lines.length - SERIAL_LINES_KEPT);
  plot.version++;
}


/** Command. Adds one sample to its plotter series. */
function addPlotSample({label, value}) {
  if (!plot.series[label]) { plot.series[label] = []; plot.order.push(label); }
  const values = plot.series[label];
  values.push(value);
  if (values.length > PLOT_POINTS_KEPT) values.splice(0, values.length - PLOT_POINTS_KEPT);
}

/** Command. Clears the monitor and the plotter. */
export function clearSerial() {
  serial.lines.length = 0;
  serial.partial = "";
  plot.series = {};
  plot.order = [];
  plot.version++;
}

/** Command. Sends text to the board as the user typed it, plus the chosen line ending. */
export function sendSerial(text) {
  const ending = LINE_ENDINGS.find(e => e.value === serial.lineEnding).text;
  simulation().serialWrite(text + ending);
  lastTx = performance.now();
  serial.lines.push({text, dir: "tx"});
}

/**
 * Command. Compiles the project's sketch files. Resolves with the result (ok or not). A toolchain fault shows in `build.error`
 * and is also thrown to the console.
 *
 * @returns {Promise<object|null>} the compile result, or null if the toolchain itself failed
 */
export async function compile() {
  if (build.phase === "compiling") return null;
  build.phase = "compiling";
  build.stage = "Starting";
  build.error = null;
  try {
    const result = await compileSketch({files: $state.snapshot(project.files), onStage: name => { build.stage = name; }});
    build.result = result;
    build.phase = result.ok ? "ok" : "error";
    return result;
  } catch (error) {
    build.phase = "error";
    build.error = error.message;
    console.error(error);
    return null;
  }
}

/** Command. Forgets the last build (errors, size, HEX): used when the project was replaced, so nothing of the old sketch stays on screen or can be uploaded. */
export function resetBuild() {
  Object.assign(build, {phase: "idle", stage: "", result: null, error: null, hexOfRun: null});
}

/** Command. Loads a compiled HEX into the simulator and starts it. A new program starts with an empty monitor and plotter. */
export function startSimulation(hex) {
  const machine = simulation();
  machine.setCircuit($state.snapshot(project.circuit));
  topologyKey = circuitKey(project.circuit);
  machine.loadHex(hex);  // throws for a bad HEX file: nothing below runs, so a running program and its monitor stay as they were
  unlockAudio();
  clearSerial();
  build.hexOfRun = hex;
  sim.loaded = true;
  sim.running = true;
  sim.paused = false;
  serial.mismatch = false;
  startLoop();
}

/** Command. Compile, then (if it built) run in the simulator. Resolves with the compile result. */
export async function runSketch() {
  unlockAudio();
  const result = await compile();
  if (result?.ok) startSimulation(result.hex);
  return result;
}

/** Command. Pauses or resumes the simulation. */
export function togglePause() {
  if (!sim.loaded) return;
  sim.paused = !sim.paused;
  if (sim.paused) stopAudio(); else lastFrame = performance.now();
}

/** Command. Resets the board like its reset button (the program restarts; EEPROM is kept). */
export function resetBoard() {
  if (!sim.loaded) return;
  engine.reset();
  sim.paused = false;
  lastFrame = performance.now();
}

/** Command. Stops the simulation and removes the loaded program. */
export function stopSimulation() {
  sim.running = false;
  sim.loaded = false;
  stopAudio();
  cancelAnimationFrame(rafId);
  rafId = 0;
  view.snap = engine ? engine.snapshot() : null;
}

/** Command. Sets the simulation speed multiplier. */
export function setSpeed(speed) {
  sim.speed = speed;
  if (engine) engine.speed = speed;
}

/** Command. Passes a runtime part change (button, knob, temperature, distance) to the simulator. */
export function setPartProp(partId, key, value) {
  if (engine) engine.setPartProp(partId, key, value);
}

/** Command. Tells the simulator the circuit changed; cheap when only runtime props changed. */
export function syncCircuit() {
  if (!engine) return;
  const key = circuitKey(project.circuit);
  if (key === topologyKey) return;
  topologyKey = key;
  engine.setCircuit($state.snapshot(project.circuit));
  view.snap = engine.snapshot();
}

/** Command. Shows the circuit with no program running (so parts and board are drawn from a snapshot). */
export function previewCircuit() {
  const machine = simulation();
  machine.setCircuit($state.snapshot(project.circuit));
  topologyKey = circuitKey(project.circuit);
  view.snap = machine.snapshot();
}

/** Command. Starts the animation loop (once). */
function startLoop() {
  if (rafId) return;
  lastFrame = performance.now();
  rafId = requestAnimationFrame(frame);
}

/** Command. One animation frame: advances the simulator by the wall time that passed and refreshes the UI state. */
function frame(now) {
  rafId = requestAnimationFrame(frame);
  if (sim.running && !sim.paused) {
    engine.advance(now - lastFrame);
  }
  lastFrame = now;
  if (now - lastSnapshot >= SNAPSHOT_INTERVAL_MS) {
    lastSnapshot = now;
    const snap = engine.snapshot();
    view.snap = snap;
    sim.mips = snap.mips ?? 0;
    sim.timeMs = snap.timeMs ?? 0;
    sim.baud = engine.baud;
    view.tx = now - lastTx < ACTIVITY_MS;
    view.rx = now - lastRx < ACTIVITY_MS;
    if (sim.running && !sim.paused) {
      const freqs = {};
      for (const [id, state] of Object.entries(snap.parts)) if ("freq" in state) freqs[id] = state.freq;
      playBuzzers(freqs);
    }
  }
}

/** Query. The simulator's EEPROM bytes (for the project file / viewer), or null before it exists. */
export const eepromBytes = () => engine?.eeprom ?? null;
