import {ADCMuxInputType, avrInstruction, EEPROMMemoryBackend} from "avr8js";
import {
  ANALOG_PIN_COUNT, BUILTIN_LED_PIN, CYCLES_PER_MS, DRIVE_HIGH, DRIVE_HIZ, DRIVE_LOW, DRIVE_PULLUP, EEPROM_BYTES,
  FIRST_ANALOG_PIN, FLASH_BYTES, MCU_PIN_COUNT, MCU_PIN_NAMES, MODE_IN, MODE_OUT, MODE_PULLUP, VCC_VOLTS,
} from "./constants.js";
import {parseIntelHex} from "./hex.js";
import {createMcu, mcuPinOfPortBit} from "./mcu.js";
import {buildWiring} from "./wiring.js";
import {LevelResolver} from "./netLevel.js";
import {buildComponents, ElementBuilder} from "./network.js";
import {GROUND} from "./solver.js";
import {LED_BURN_AMPS, LED_BURN_MS, PART_MODELS} from "./parts.js";
import {PinTrace} from "./pinTrace.js";

/** One advance() call simulates at most this much CPU time (ms): a stalled tab must not freeze the page on return. */
export const MAX_CATCHUP_MS = 1100;
/** Wall-clock time one advance() may spend (ms). The rest of the requested time is dropped so the UI stays responsive. */
export const DEFAULT_WORK_BUDGET_MS = 50;
/** The instruction loop checks the wall clock every this many CPU cycles. */
const WORK_CHECK_CYCLES = 20_000;
/** Components with PWM or tone on a pin are re-solved at most this often (ms of CPU time). */
export const SOLVE_INTERVAL_MS = 20;
const SOLVE_INTERVAL_CYCLES = SOLVE_INTERVAL_MS * CYCLES_PER_MS;
/** A queued serial byte waits this many cycles before the receiver is polled again (1 ms). */
const RX_RETRY_CYCLES = CYCLES_PER_MS;
/** An AVR pin is rated 40 mA. */
const PIN_LIMIT_AMPS = 0.04;
/** The on-board LED uses the same brightness curve as an LED part. */
const BRIGHTNESS_EXPONENT = 0.6;
/** Smoothing of the reported MIPS (weight of the newest sample). */
const MIPS_SMOOTHING = 0.3;
const MILLIAMPS = 1000;
/** Part types that are boards (they carry pins and rails but have no behaviour of their own). */
const BOARD_PART_TYPES = new Set(["uno", "breadboard"]);
const UNO_PIN_MODES =[MODE_IN, MODE_OUT, MODE_PULLUP];
const MODE_CODE_IN = 0, MODE_CODE_OUT = 1, MODE_CODE_PULLUP = 2;

/** Query. Milliseconds on a monotonic clock that exists in node and browsers. */
const wallClockMs = () => performance.now();

/** The usual serial rates. The AVR divider only gets near them (UBRR 103 gives 9615 for 9600). */
const NOMINAL_BAUDS = [300, 600, 1200, 2400, 4800, 9600, 14400, 19200, 28800, 31250, 38400, 57600, 76800, 115200, 230400, 250000, 500000, 1000000, 2000000];
const NOMINAL_BAUD_TOLERANCE = 0.03;

/**
 * Pure function. The usual baud rate a real rate is within 3% of, else the real rate itself.
 *
 * @param {number} actual - baud rate from the divider, Hz
 * @returns {number}
 *
 * @example nominalBaud(9615) // 9600
 * @example nominalBaud(115_200 * 1.0) // 115200
 * @example nominalBaud(12345) // 12345
 */
export function nominalBaud(actual) {
  const best = NOMINAL_BAUDS.reduce((a, b) => Math.abs(b - actual) < Math.abs(a - actual) ? b : a);
  return Math.abs(best - actual) <= best * NOMINAL_BAUD_TOLERANCE ? best : actual;
}

/** The simulated Uno-class board with its circuit. See the file header of each module for the parts of the model. */
export class Simulation {
  /**
   * Command.
   *
   * @param {{onSerialByte?: (byte: number) => void}} [options] - `onSerialByte` gets every byte the sketch sends on USART0
   */
  constructor({onSerialByte} = {}) {
    this.onSerialByte = onSerialByte ?? (() => {});
    /** Multiplier of real time, 0.1 .. 64. */
    this.speed = 1;
    /** Wall-clock budget of one advance() call (ms). Set to Infinity in headless tests. */
    this.workBudgetMs = DEFAULT_WORK_BUDGET_MS;
    this.loaded = false;
    this.flash = new Uint16Array(FLASH_BYTES / 2);
    this.flashBytes = new Uint8Array(this.flash.buffer);
    this.eepromBackend = new EEPROMMemoryBackend(EEPROM_BYTES);
    this.pinMode = new Uint8Array(MCU_PIN_COUNT);
    this.pinLevel = new Uint8Array(MCU_PIN_COUNT);
    this.inputLevel = new Uint8Array(MCU_PIN_COUNT);
    this.pinDuty = new Float64Array(MCU_PIN_COUNT);
    this.pinDrive = new Int8Array(MCU_PIN_COUNT).fill(DRIVE_HIZ);
    this.traces = Array.from({length: MCU_PIN_COUNT}, () => new PinTrace());
    this.models = new Map();
    this.overrides = new Map();
    this.diodeMemory = new Map();
    this.rxQueue = [];
    this.rxScheduled = false;
    this.pumpRx = () => this.pumpRxNow();
    this.mips = 0;
    this.epoch = 0;
    this.ready = false;
    this.resetMcu();
    this.setCircuit({parts: [], wires: []});
  }

  // ---------------------------------------------------------------- public API

  /**
   * Command. Parses Intel HEX, loads it into flash, and resets the MCU. EEPROM survives.
   *
   * @param {string} hexText
   */
  loadHex(hexText) {
    const {bytes} = parseIntelHex(hexText);
    this.flashBytes.set(bytes);
    this.loaded = true;
    this.reset();
  }

  /**
   * Command. Installs a circuit: rebuilds nets, part models and the solver structure. Does not reset the MCU. A part
   * keeps its runtime state when its id and type stay the same.
   *
   * @param {{parts: object[], wires: object[]}} circuit - as in parts/catalog.js
   */
  setCircuit(circuit) {
    this.ready = false;
    this.circuit = circuit;
    const wiring = buildWiring(circuit);
    this.wiring = wiring;
    this.boardId = wiring.entries.find(entry => entry.part.type === "uno")?.part.id ?? "board";
    this.netVolts = Float64Array.from(wiring.fixedVolts, v => Number.isNaN(v) ? 0 : v);
    this.env = {
      wiring, netVolts: this.netVolts, resolver: null,
      schedule: (callback, cycles) => this.cpu.addClockEvent(callback, cycles),
      driveNet: (net, level) => this.driveNet(net, level),
    };
    const builder = new ElementBuilder();
    const live = new Map();
    for (const entry of wiring.entries) {
      const model = this.modelFor(entry);
      if (!model) continue;
      entry.rawProps = entry.props;
      entry.props = this.withOverrides(entry);
      live.set(entry.part.id, model);
      model.attach(entry, this.env);
      model.build(builder);
    }
    this.models = live;
    for (const id of this.overrides.keys()) if (!live.has(id)) this.overrides.delete(id);
    this.assignDiodeMemory(builder);
    this.builder = builder;
    this.resolver = new LevelResolver({
      netCount: wiring.netCount, fixedLevel: wiring.fixedLevel, mcuPinsOnNet: wiring.mcuPinsOnNet,
      resistors: builder.resistors, pinDrive: this.pinDrive,
    });
    this.env.resolver = this.resolver;
    const pinSources = [];
    wiring.mcuNet.forEach((net, pin) => { if (net >= 0) pinSources.push({a: net, b: GROUND, g: 0, i: 0, pin}); });
    this.components = buildComponents(wiring, builder, pinSources);
    this.componentOfNet = new Int32Array(wiring.netCount).fill(-1);
    this.localOfNet = new Int32Array(wiring.netCount).fill(-1);
    this.components.forEach((comp, c) => comp.nets.forEach((net, i) => { this.componentOfNet[net] = c; this.localOfNet[net] = i; }));
    for (const model of this.models.values()) { model.refresh(); model.refreshPower(); }
    this.buildSubscriptions();
    this.epoch++;
    this.lastBurnCycle = this.cpu?.cycles ?? 0;
    this.ready = true;
    this.refreshAllInputs();
    this.syncSubscriptions();
    this.updateSolution();
  }

  /**
   * Command. Changes a runtime property of a part (button `pressed`, pot `position`, tmp36 `tempC`, hcsr04
   * `distanceCm`) and applies it at once. A later setCircuit keeps it until the circuit's own value for that prop changes.
   *
   * @param {string} partId
   * @param {string} key
   * @param {*} value
   */
  setPartProp(partId, key, value) {
    const model = this.models.get(partId);
    if (!model) throw new Error(`setPartProp: no simulated part "${partId}"`);
    const base = this.rawProp(partId, key);
    if (!this.overrides.has(partId)) this.overrides.set(partId, new Map());
    this.overrides.get(partId).set(key, {value, base});
    model.props[key] = value;
    model.refresh();
    this.refreshAllPower();
    this.epoch++;
    this.netChanged();
    this.updateSolution();
  }

  /** Command. MCU reset (the Uno's RESET button): registers, SRAM, peripherals and parts' transient state; flash and EEPROM stay. */
  reset() {
    this.resetMcu();
    for (const record of this.diodeMemory.values()) { record.burnt = false; record.overCycles = 0; }
    for (const model of this.models.values()) model.reset();
    this.rxQueue.length = 0;
    this.rxScheduled = false;
    this.epoch++;
    this.lastBurnCycle = 0;
    this.refreshAllPower();
    this.refreshAllInputs();
    this.syncSubscriptions();
    this.updateSolution();
  }

  /**
   * Command. Runs the MCU for `wallMs * speed` ms of CPU time (at most MAX_CATCHUP_MS, and at most `workBudgetMs` of
   * wall time), then updates the solved circuit.
   *
   * @param {number} wallMs - wall-clock time since the last call
   * @returns {{cycles: number, simMs: number}} what was actually simulated
   */
  advance(wallMs) {
    if (!this.loaded) return {cycles: 0, simMs: 0};
    const cpu = this.cpu;
    const startCycles = cpu.cycles;
    const target = startCycles + Math.round(Math.min(wallMs * this.speed, MAX_CATCHUP_MS) * CYCLES_PER_MS);
    const startMs = wallClockMs();
    let instructions = 0;
    while (cpu.cycles < target) {
      const chunkEnd = Math.min(target, cpu.cycles + WORK_CHECK_CYCLES);
      while (cpu.cycles < chunkEnd) { avrInstruction(cpu); cpu.tick(); instructions++; }
      if (wallClockMs() - startMs > this.workBudgetMs) break;
    }
    const elapsedMs = wallClockMs() - startMs;
    if (elapsedMs > 0 && instructions > 0) {
      const sample = instructions / elapsedMs / 1000;
      this.mips = this.mips === 0 ? sample : this.mips + MIPS_SMOOTHING * (sample - this.mips);
    }
    this.updateSolution();
    const cycles = cpu.cycles - startCycles;
    return {cycles, simMs: cycles / CYCLES_PER_MS};
  }

  /**
   * Command. Bytes arriving at the MCU's RX pin, delivered one per character time at the current baud rate. They wait
   * while the sketch has not enabled the receiver (Serial.begin).
   *
   * @param {Uint8Array|number[]|string} bytesOrString - a string is sent as UTF-8
   */
  serialWrite(bytesOrString) {
    const bytes = typeof bytesOrString === "string" ? new TextEncoder().encode(bytesOrString) : bytesOrString;
    for (const byte of bytes) this.rxQueue.push(byte);
    this.scheduleRx(1);
  }

  /** Query. Current USART0 baud rate (snapped to the nominal rate when within 3%: 9615 reads as 9600), 0 when Serial was not begun. */
  get baud() {
    const {usart} = this.mcu;
    return usart.rxEnable || usart.txEnable ? nominalBaud(usart.baudRate) : 0;
  }

  /** Query. The live 1024 byte EEPROM. */
  get eeprom() {
    return this.eepromBackend.memory;
  }

  /**
   * Query (refreshes the solved circuit if its inputs changed). The state the UI draws.
   *
   * @returns {{timeMs: number, cycles: number, mips: number, loaded: boolean,
   *   mcu: {pins: Object<string, {mode: string, level: number, duty: number}>, builtinLed: number},
   *   parts: Object<string, object>, warnings: {partId: string, text: string}[]}}
   */
  snapshot() {
    this.refreshAllPower();
    this.updateSolution();
    const now = this.cpu.cycles;
    const pins = {};
    MCU_PIN_NAMES.forEach((name, pin) => {
      const out = this.pinMode[pin] === MODE_CODE_OUT;
      const level = out ? this.pinLevel[pin] : this.inputLevel[pin];
      pins[name] = {mode: UNO_PIN_MODES[this.pinMode[pin]], level, duty: out ? this.traces[pin].duty(now) : level};
    });
    const builtin = pins.D13;
    const parts = {};
    for (const [id, model] of this.models) parts[id] = model.state(now);
    return {
      timeMs: now / CYCLES_PER_MS, cycles: now, mips: this.mips, loaded: this.loaded,
      mcu: {pins, builtinLed: builtin.mode === MODE_OUT ? Math.pow(builtin.duty, BRIGHTNESS_EXPONENT) : 0},
      parts, warnings: this.collectWarnings(),
    };
  }

  // ---------------------------------------------------------------- MCU

  /** Command. Creates a fresh chip, wires the listeners, and clears the pin state. */
  resetMcu() {
    this.mcu = createMcu(this.flash, this.eepromBackend);
    this.cpu = this.mcu.cpu;
    this.pinMode.fill(MODE_CODE_IN);
    this.pinLevel.fill(0);
    this.inputLevel.fill(0);
    this.pinDrive.fill(DRIVE_HIZ);
    for (const trace of this.traces) trace.reset();
    const {ports, usart, adc} = this.mcu;
    for (const name of Object.keys(ports)) {
      const port = ports[name], ddrAddress = port.portConfig.DDR;
      port.addListener(value => this.onPortChange(name, port, this.cpu.data[ddrAddress], value));
    }
    usart.onByteTransmit = byte => this.onSerialByte(byte);
    usart.onRxComplete = () => this.scheduleRx(1);
    const defaultRead = adc.onADCRead;
    adc.onADCRead = input => {
      if (input.type === ADCMuxInputType.SingleEnded && input.channel < ANALOG_PIN_COUNT) adc.channelValues[input.channel] = this.adcVolts(input.channel);
      defaultRead(input);
    };
    this.rxScheduled = false;
  }

  /**
   * Command. A port register changed: update the pins it covers, then tell whoever is interested.
   * Runs for every pin edge (an 800 kHz NeoPixel stream is 1.6 million of these per second): no allocation.
   */
  onPortChange(portName, port, ddr, value) {
    const cycle = this.cpu.cycles;
    let changed = 0;
    for (let bit = 0; bit < 8; bit++) {
      const pin = mcuPinOfPortBit(portName, bit);
      if (pin < 0) continue;
      const out = (ddr >> bit) & 1, high = (value >> bit) & 1;
      const mode = out ? MODE_CODE_OUT : high ? MODE_CODE_PULLUP : MODE_CODE_IN, level = out & high;
      if (mode === this.pinMode[pin] && level === this.pinLevel[pin]) continue;
      this.pinMode[pin] = mode;
      this.pinLevel[pin] = level;
      this.pinDrive[pin] = out ? (high ? DRIVE_HIGH : DRIVE_LOW) : high ? DRIVE_PULLUP : DRIVE_HIZ;
      this.traces[pin].set(cycle, level);
      changed |= 1 << bit;
    }
    if (!this.ready) return;
    for (let bit = 0; bit < 8; bit++) if (changed & (1 << bit)) this.pinChanged(mcuPinOfPortBit(portName, bit), cycle);
  }

  /** Command. Pin `pin` changed: refresh the inputs it can influence, then check the parts watching nets it can influence. */
  pinChanged(pin, cycle) {
    this.refreshInput(pin); // a pin that just became an input reads its net
    const affected = this.affectedInputs[pin];
    for (let i = 0; i < affected.length; i++) this.refreshInput(affected[i]);
    const subs = this.subsByPin[pin];
    for (let i = 0; i < subs.length; i++) this.checkSubscription(subs[i], cycle);
  }

  /** Command. Feeds the logic level of an input pin's net into the MCU (PIN register, pin-change interrupts). */
  refreshInput(pin) {
    if (this.pinMode[pin] === MODE_CODE_OUT || this.wiring.mcuNet[pin] < 0) return;
    const bit = this.resolver.level(this.wiring.mcuNet[pin]) === 1 ? 1 : 0;
    if (bit === this.inputLevel[pin]) return;
    this.inputLevel[pin] = bit;
    const {port, bit: portBit} = this.portOfPin(pin);
    port.setPin(portBit, bit === 1);
  }

  /** Query. The avr8js port object and bit of an MCU pin. */
  portOfPin(pin) {
    const FIRST_PORTB_PIN = 8;
    if (pin < FIRST_PORTB_PIN) return {port: this.mcu.ports.D, bit: pin};
    if (pin < FIRST_ANALOG_PIN) return {port: this.mcu.ports.B, bit: pin - FIRST_PORTB_PIN};
    return {port: this.mcu.ports.C, bit: pin - FIRST_ANALOG_PIN};
  }

  /** Command. Re-reads the level of every input pin (after a circuit change, a button press, an echo edge, a reset). */
  refreshAllInputs() {
    for (let pin = 0; pin < MCU_PIN_COUNT; pin++) this.refreshInput(pin);
  }

  // ---------------------------------------------------------------- serial

  /** Command. Arranges for the receive pump to run in `cycles` CPU cycles, unless it is already arranged. */
  scheduleRx(cycles) {
    if (this.rxScheduled || this.rxQueue.length === 0) return;
    this.rxScheduled = true;
    this.cpu.addClockEvent(this.pumpRx, cycles);
  }

  /** Command. Hands the next queued byte to the USART; when the receiver is busy or off, tries again in 1 ms. */
  pumpRxNow() {
    this.rxScheduled = false;
    if (this.rxQueue.length === 0) return;
    if (this.mcu.usart.writeByte(this.rxQueue[0])) { this.rxQueue.shift(); return; } // onRxComplete continues with the next
    this.scheduleRx(RX_RETRY_CYCLES);
  }

  // ---------------------------------------------------------------- parts and subscriptions

  /** Query. The model for a circuit entry: reused when id and type are unchanged, else new; undefined for boards. */
  modelFor(entry) {
    const Model = PART_MODELS[entry.part.type];
    if (!Model && BOARD_PART_TYPES.has(entry.part.type)) return undefined;
    if (!Model) throw new Error(`The simulator has no model for part type "${entry.part.type}"`);
    const old = this.models.get(entry.part.id);
    return old && old.type === entry.part.type ? old : new Model(entry.part.id, entry.part.type);
  }

  /** Query. A part's props with the runtime overrides applied; drops overrides whose circuit value changed meanwhile. */
  withOverrides(entry) {
    const mine = this.overrides.get(entry.part.id);
    if (!mine) return entry.props;
    const props = {...entry.props};
    for (const [key, {value, base}] of [...mine]) {
      if (entry.props[key] !== base) mine.delete(key); else props[key] = value;
    }
    return props;
  }

  /** Query. The circuit's own value of a prop (without runtime overrides), for the override bookkeeping. */
  rawProp(partId, key) {
    return this.wiring.entries.find(entry => entry.part.id === partId).rawProps[key];
  }

  /** Command. Gives every diode a burn record that outlives setCircuit (keyed by owner part and index). */
  assignDiodeMemory(builder) {
    const counts = new Map();
    for (const diode of builder.diodes) {
      const n = counts.get(diode.owner) ?? 0;
      counts.set(diode.owner, n + 1);
      const key = `${diode.owner}#${n}`;
      if (!this.diodeMemory.has(key)) this.diodeMemory.set(key, diode.mem);
      diode.mem = this.diodeMemory.get(key);
    }
  }

  /** Command. Rebuilds which parts and which MCU inputs must be told when each MCU pin changes. */
  buildSubscriptions() {
    this.subsByPin = Array.from({length: MCU_PIN_COUNT}, () => []);
    this.affectedInputs = Array.from({length: MCU_PIN_COUNT}, () => []);
    this.allSubs = [];
    for (const model of this.models.values()) {
      model.watchPins.forEach((pinName, slot) => {
        const net = model.net(pinName);
        const sub = {model, slot, net, last: 0};
        this.allSubs.push(sub);
        for (const pin of this.resolver.influencingPins(net)) this.subsByPin[pin].push(sub);
      });
    }
    this.wiring.mcuNet.forEach((net, target) => {
      if (net < 0) return;
      for (const pin of this.resolver.influencingPins(net)) if (pin !== target) this.affectedInputs[pin].push(target);
    });
  }

  /** Command. Calls a part's onLevel when the level of its watched net changed since last time (floating counts as 0). */
  checkSubscription(sub, cycle) {
    const raw = this.resolver.level(sub.net), level = raw === 1 ? 1 : 0;
    if (level === sub.last) return;
    sub.last = level;
    sub.model.onLevel(sub.slot, level, cycle);
  }

  /** Command. Records every subscription's current level without calling the part: used after the circuit or MCU changed. */
  syncSubscriptions() {
    for (const sub of this.allSubs) {
      const raw = this.resolver.level(sub.net);
      sub.last = raw === 1 ? 1 : 0;
    }
  }

  /** Command. A part drives a net (or releases it with -1); the effect reaches inputs and watchers at once. */
  driveNet(net, level) {
    this.resolver.partDrive[net] = level;
    if (this.ready) this.netChanged();
  }

  /** Command. Something that is not an MCU pin changed the logic levels (button, echo): recheck everything. */
  netChanged() {
    this.refreshAllInputs();
    const cycle = this.cpu.cycles;
    for (const sub of this.allSubs) this.checkSubscription(sub, cycle);
  }

  /** Command. Re-evaluates every part's supply; a change forces a re-solve. */
  refreshAllPower() {
    let changed = false;
    for (const model of this.models.values()) {
      const before = model.powered;
      model.refreshPower();
      if (model.powered !== before) changed = true;
    }
    if (changed) this.epoch++;
  }

  // ---------------------------------------------------------------- solving

  /**
   * Command. Brings the solved circuit up to date and runs the LED burn timer. A component is re-solved when the
   * digital state of its pins changed, when a part value changed, or (with PWM or a tone on a pin) every
   * SOLVE_INTERVAL_MS, as the mean over the pins' duty cycles.
   */
  updateSolution() {
    const now = this.cpu.cycles;
    let solved = false;
    for (const comp of this.components) solved = this.updateComponent(comp, now) || solved;
    const burned = this.runBurnTimer(now);
    if (solved || burned) this.solveWarnings = this.collectSolveWarnings();
  }

  /** Command. Solves one component if needed. Returns true when it did. */
  updateComponent(comp, now) {
    let sampled = false;
    for (const pin of comp.pinIndices) if (this.pinMode[pin] === MODE_CODE_OUT && this.traces[pin].edges(now) > 0) sampled = true;
    if (sampled) {
      if (comp.wasSampled && comp.epoch === this.epoch && now - comp.solvedAtCycle < SOLVE_INTERVAL_CYCLES) return false;
      for (const pin of comp.pinIndices) this.pinDuty[pin] = this.pinMode[pin] !== MODE_CODE_OUT ? 0 : this.traces[pin].edges(now) > 0 ? this.traces[pin].duty(now) : this.pinLevel[pin];
      comp.solve(this.pinMode, this.pinLevel, this.pinDuty, false, comp.mean);
    } else {
      const key = comp.stateKey(this.pinMode, this.pinLevel);
      if (!comp.wasSampled && comp.epoch === this.epoch && comp.key === key) return false;
      comp.key = key;
      comp.solve(this.pinMode, this.pinLevel, this.pinDuty, true, comp.mean);
    }
    comp.wasSampled = sampled;
    comp.epoch = this.epoch;
    comp.solvedAtCycle = now;
    comp.publish(comp.mean, this.netVolts);
    return true;
  }

  /** Command. Counts CPU time an LED spends above the burn current; burns it after LED_BURN_MS. Returns true if one burned. */
  runBurnTimer(now) {
    const elapsed = now - this.lastBurnCycle;
    this.lastBurnCycle = now;
    let burned = false;
    for (const diode of this.builder.diodes) {
      const mem = diode.mem;
      if (mem.burnt || Math.abs(diode.current) <= LED_BURN_AMPS) { mem.overCycles = 0; continue; }
      mem.overCycles += elapsed;
      if (mem.overCycles >= LED_BURN_MS * CYCLES_PER_MS) { mem.burnt = true; burned = true; this.epoch++; }
    }
    if (burned) for (const comp of this.components) this.updateComponent(comp, now);
    return burned;
  }

  /** Query. Voltage the ADC sees on analog channel `channel` right now (an instant solve with the pins' current levels). */
  adcVolts(channel) {
    const pin = FIRST_ANALOG_PIN + channel, net = this.wiring.mcuNet[pin];
    if (net < 0) return 0;
    if (!Number.isNaN(this.wiring.fixedVolts[net])) return this.wiring.fixedVolts[net];
    const c = this.componentOfNet[net];
    if (c < 0) return this.pinMode[pin] === MODE_CODE_OUT ? this.pinLevel[pin] * VCC_VOLTS : this.pinMode[pin] === MODE_CODE_PULLUP ? VCC_VOLTS : 0;
    const comp = this.components[c], key = comp.stateKey(this.pinMode, this.pinLevel);
    if (comp.instantKey !== key || comp.instantEpoch !== this.epoch) {
      comp.solve(this.pinMode, this.pinLevel, this.pinDuty, true, comp.instant);
      comp.instantKey = key;
      comp.instantEpoch = this.epoch;
    }
    return comp.instant.v[this.localOfNet[net]];
  }

  // ---------------------------------------------------------------- warnings

  /** Query. All current warnings, without duplicates. */
  collectWarnings() {
    const list = [...this.wiring.warnings, ...(this.solveWarnings ?? [])];
    for (const model of this.models.values()) for (const text of model.warnings()) list.push({partId: model.id, text});
    const seen = new Set();
    return list.filter(w => { const key = `${w.partId}|${w.text}`; if (seen.has(key)) return false; seen.add(key); return true; });
  }

  /** Query. Warnings that come from the solved currents and from output pins fighting each other. */
  collectSolveWarnings() {
    const warnings = [];
    const mA = amps => Math.round(Math.abs(amps) * MILLIAMPS);
    const explained = new Set();
    for (const comp of this.components) {
      comp.diodeRefs.forEach((diode, n) => {
        if (diode.mem.burnt) { warnings.push({partId: diode.owner, text: `LED ${diode.owner} burnt out: it carried more than ${mA(LED_BURN_AMPS)} mA. Reset to replace it`}); return; }
        if (Math.abs(comp.mean.current[n]) <= LED_BURN_AMPS) return;
        const culprit = comp.pinIndices.findIndex((pin, i) => Math.abs(comp.mean.pinAmps[i]) > Math.abs(comp.mean.current[n]) / 2);
        if (culprit < 0) { warnings.push({partId: diode.owner, text: `LED ${diode.owner} carries ${mA(comp.mean.current[n])} mA: add a resistor`}); return; }
        const pin = comp.pinIndices[culprit];
        explained.add(pin);
        warnings.push({partId: diode.owner, text: `${MCU_PIN_NAMES[pin]} drives ${mA(comp.mean.current[n])} mA into LED ${diode.owner}: add a resistor`});
      });
      comp.pinIndices.forEach((pin, i) => {
        const amps = comp.mean.pinAmps[i];
        if (Math.abs(amps) <= PIN_LIMIT_AMPS || explained.has(pin)) return;
        const volts = comp.mean.v[this.localOfNet[this.wiring.mcuNet[pin]]];
        const where = amps > 0 && volts < 1 ? "is shorted to GND" : amps < 0 && volts > VCC_VOLTS - 1 ? "is shorted to 5V" : "is overloaded";
        warnings.push({partId: this.boardId, text: `${MCU_PIN_NAMES[pin]} ${where}: ${mA(amps)} mA (the pin limit is ${mA(PIN_LIMIT_AMPS)} mA)`});
      });
      if (comp.mean.nonConverged) warnings.push({partId: this.boardId, text: "The circuit did not settle (diodes in a loop)"});
    }
    return [...warnings, ...this.fightWarnings()];
  }

  /** Query. Output pins on one net that drive different levels. (An output against a rail shows up as a pin overload.) */
  fightWarnings() {
    const warnings = [];
    for (const pins of this.wiring.mcuPinsOnNet) {
      const drivers = pins.filter(pin => this.pinMode[pin] === MODE_CODE_OUT);
      const high = drivers.filter(pin => this.pinLevel[pin] === 1), low = drivers.filter(pin => this.pinLevel[pin] === 0);
      if (high.length && low.length) warnings.push({partId: this.boardId, text: `${MCU_PIN_NAMES[high[0]]} and ${MCU_PIN_NAMES[low[0]]} fight: one drives HIGH, the other LOW`});
    }
    return warnings;
  }
}
