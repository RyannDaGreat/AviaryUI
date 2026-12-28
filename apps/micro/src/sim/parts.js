/**
 * Simulation models of the part types. A model lives as long as its part keeps its id and type (runtime state such as
 * the LCD contents survives circuit edits). Life cycle, driven by the Simulation:
 *   attach(entry, env)  every setCircuit: bind nets and props
 *   build(builder)      every setCircuit: add solver elements
 *   refresh()           after attach and after a runtime prop change: update element values from props
 *   refreshPower()      often: re-evaluate the supply (cheap)
 *   onLevel(slot, level, cycle)  a watched pin changed level (0 or 1; a floating net reads 0)
 *   reset()             MCU reset
 *   state(cycle)        the snapshot object the UI draws
 *   warnings()          strings about missing power / missing connections
 */
import {CPU_HZ, CYCLES_PER_MS, CYCLES_PER_US} from "./constants.js";
import {Hd44780, SPACE_CODE} from "./hd44780.js";
import {Ws281xDecoder} from "./ws281x.js";
import {ledBrightness, SWITCH_CLOSED_OHMS, MIN_RESISTANCE_OHMS} from "./network.js";

/** Forward voltage of an LED by colour (V) and the series resistance of the die and legs (ohm). */
export const LED_FORWARD_VOLTS = {red: 1.9, orange: 2.0, yellow: 2.0, green: 2.1, blue: 3.0, white: 3.0};
const LED_SERIES_OHMS = 8;
const RGB_FORWARD_VOLTS = {R: 1.9, G: 2.1, B: 3.0};
const SEG7_SEGMENTS = ["a", "b", "c", "d", "e", "f", "g", "dp"];

/** An LED that carries more than this (A) for LED_BURN_MS of simulated time burns out. The AVR pin rating is 40 mA. */
export const LED_BURN_AMPS = 0.04;
export const LED_BURN_MS = 300;

const BUZZER_LOAD_OHMS = 1000;
/** Buzzer frequency is 0 when the + pin had no edge for this long (ms). */
const BUZZER_SILENCE_MS = 50;
const BUZZER_SILENCE_CYCLES = BUZZER_SILENCE_MS * CYCLES_PER_MS;

/** The Servo library's pulse range: 544 us is 0 degrees, 2400 us is 180 degrees. */
export const SERVO_MIN_PULSE_US = 544;
export const SERVO_MAX_PULSE_US = 2400;
const SERVO_MAX_ANGLE = 180;
/** A servo that has seen no pulse yet shows its centre position. */
const SERVO_REST_ANGLE = 90;
/** The servo counts as moving for this long after its angle last changed (ms). */
const SERVO_MOVING_MS = 250;
/** The snapshot reports the pulse width in tenths of a microsecond. */
const PULSE_REPORT_SCALE = 10;

const TMP36_OFFSET_VOLTS = 0.5;
const TMP36_VOLTS_PER_DEGREE = 0.01;
const TMP36_OUTPUT_OHMS = 100;

/** Ultrasonic sensor timing: min trigger pulse 8 us, burst 500 us, 58 us of echo per cm, 38 ms when nothing is in range. */
const HCSR04_MIN_TRIGGER_CYCLES = 8 * CYCLES_PER_US;
const HCSR04_BURST_CYCLES = 500 * CYCLES_PER_US;
const HCSR04_US_PER_CM = 58;
const HCSR04_RANGE_CM = 400;
const HCSR04_TIMEOUT_US = 38_000;
/** The `pinging` flag stays up this long after a trigger so a frame-rate UI can show it (ms). */
const HCSR04_PING_DISPLAY_MS = 120;

/** LCD contrast: full when V0 is this far (V) below VDD, none at VDD. */
const LCD_FULL_CONTRAST_VOLTS = 5;
const LCD_FLOATING_V0_CONTRAST = 0.5;
const LCD_DATA_BITS = 8;

/**
 * Pure function. Forward voltage of an LED colour; throws for an unknown colour.
 *
 * @param {string} color - "red", "green"...
 * @returns {number} volts
 *
 * @example forwardVolts("blue") // 3
 */
export function forwardVolts(color) {
  const volts = LED_FORWARD_VOLTS[color];
  if (volts === undefined) throw new Error(`Unknown LED colour "${color}"`);
  return volts;
}

/**
 * Pure function. Servo angle from a pulse width, like the Servo library maps it, clamped to 0..180.
 *
 * @param {number} pulseUs - high time of the signal pulse (microseconds)
 * @returns {number} degrees
 *
 * @example servoAngleFromPulse(1472) // 90
 * @example servoAngleFromPulse(544) // 0
 * @example servoAngleFromPulse(3000) // 180
 */
export function servoAngleFromPulse(pulseUs) {
  const angle = (pulseUs - SERVO_MIN_PULSE_US) / (SERVO_MAX_PULSE_US - SERVO_MIN_PULSE_US) * SERVO_MAX_ANGLE;
  return Math.min(SERVO_MAX_ANGLE, Math.max(0, angle));
}

/**
 * Pure function. Echo pulse length of the ultrasonic sensor for an obstacle at `distanceCm`.
 *
 * @param {number} distanceCm
 * @returns {number} microseconds
 *
 * @example echoMicroseconds(10) // 580
 * @example echoMicroseconds(500) // 38000
 */
export function echoMicroseconds(distanceCm) {
  return distanceCm > HCSR04_RANGE_CM ? HCSR04_TIMEOUT_US : distanceCm * HCSR04_US_PER_CM;
}

/** Base class: pin and prop access, the supply check, and no-op defaults for the life cycle methods. */
class PartModel {
  /**
   * Command. Creates the model with empty runtime state.
   *
   * @param {string} id - part id
   * @param {string} type - part type
   */
  constructor(id, type) {
    this.id = id;
    this.type = type;
    /** Names of the pins whose level changes are delivered to onLevel (the index is the `slot`). */
    this.watchPins = [];
    this.powered = true;
  }

  /** Command. Binds this part to its circuit entry (props with runtime overrides, pin-to-net lookup) and the simulator env. */
  attach(entry, env) {
    this.entry = entry;
    this.env = env;
    this.props = entry.props;
  }

  /** Query. Net id of a pin. */
  net(pin) { return this.entry.net(pin); }

  /** Query. Structural logic level of a pin: 1, 0 or -1 (floating). */
  level(pin) { return this.env.resolver.level(this.net(pin)); }

  /** Query. True when pin `high` reads 1 and pin `low` reads 0. */
  supplied(high, low) { return this.level(high) === 1 && this.level(low) === 0; }

  /** Query. True when some other part's pin or a board pin is on this pin's net. */
  connected(pin) { return this.env.wiring.terminalsOnNet(this.net(pin), this.id) > 0; }

  /** Query. Volts of a pin's net (mean of the last solve). */
  volts(pin) { return this.env.netVolts[this.net(pin)]; }

  /** Query. Missing-connection messages for the listed signal pins. */
  missing(pins) {
    return pins.filter(pin => !this.connected(pin)).map(pin => `${this.id}: ${pin} is not connected`);
  }

  /** Query. A "not powered" message when pin `high` is not on 5V or pin `low` is not on GND, else nothing. */
  powerWarning(high, low) {
    return this.supplied(high, low) ? [] : [`${this.id} is not powered: ${high} needs 5V and ${low} needs GND`];
  }

  /** Command. Adds this part's solver elements (default: none). */
  build() {}

  /** Command. Applies the current props to the part's elements (default: nothing to apply). */
  refresh() {}

  /** Command. Re-reads the supply pins and updates `powered` (default: no supply). */
  refreshPower() {}

  /** Command. A watched pin changed level (default: ignore). */
  onLevel() {}

  /** Command. MCU reset: clears transient state (default: none). */
  reset() {}

  /** Query. Messages about missing power or connections (default: none). */
  warnings() { return []; }

  /** Query. The snapshot object for the UI (default: empty). */
  state() { return {}; }
}

/** One LED: a diode from A to K; brightness from the solved current. */
class LedModel extends PartModel {
  /** Command. Adds the diode. */
  build(b) { this.diode = b.diode(this.net("A"), this.net("K"), forwardVolts(this.props.color), LED_SERIES_OHMS, this.id); }

  /** Query. `{brightness, burnt}`. */
  state() { return {brightness: ledBrightness(this.diode.light, this.diode.current), burnt: this.diode.mem.burnt}; }
}

/** RGB LED: three diodes between the colour pins and COM (direction by the `common` prop). */
class RgbLedModel extends PartModel {
  /** Command. Adds the three diodes. */
  build(b) {
    const common = this.net("COM"), cathode = this.props.common !== "anode";
    this.diodes = Object.keys(RGB_FORWARD_VOLTS).map(channel => {
      const pin = this.net(channel);
      return b.diode(cathode ? pin : common, cathode ? common : pin, RGB_FORWARD_VOLTS[channel], LED_SERIES_OHMS, this.id);
    });
  }

  /** Query. `{r, g, b, burnt}`, each colour 0..1. */
  state() {
    const [r, g, blue] = this.diodes.map(d => ledBrightness(d.light, d.current));
    return {r, g, b: blue, burnt: this.diodes.some(d => d.mem.burnt)};
  }
}

/** 7-segment digit: eight diodes between the segment pins and COM. */
class Seg7Model extends PartModel {
  /** Command. Adds the eight diodes. */
  build(b) {
    const common = this.net("COM"), cathode = this.props.common !== "anode", volts = forwardVolts(this.props.color);
    this.diodes = SEG7_SEGMENTS.map(segment => {
      const pin = this.net(segment);
      return b.diode(cathode ? pin : common, cathode ? common : pin, volts, LED_SERIES_OHMS, this.id);
    });
  }

  /** Query. `{segs: {a..g, dp: 0..1}, burnt}`. */
  state() {
    const segs = {};
    SEG7_SEGMENTS.forEach((name, i) => { segs[name] = ledBrightness(this.diodes[i].light, this.diodes[i].current); });
    return {segs, burnt: this.diodes.some(d => d.mem.burnt)};
  }
}

/** Piezo buzzer: a 1 kohm load; frequency measured from the + pin's rising edges. */
class BuzzerModel extends PartModel {
  /** Command. Watches the + pin. */
  constructor(id, type) {
    super(id, type);
    this.watchPins = ["+"];
    this.resetTiming();
  }

  /** Command. Adds the load resistor. */
  build(b) { b.resistor(this.net("+"), this.net("-"), BUZZER_LOAD_OHMS); }

  /** Command. Forgets the edge history. */
  resetTiming() { this.lastRise = -Infinity; this.lastEdge = -Infinity; this.periodCycles = 0; }

  /** Command. MCU reset. */
  reset() { this.resetTiming(); }

  /** Command. The buzzer sounds only with - on ground. */
  refreshPower() { this.powered = this.level("-") === 0; }

  /** Command. Measures the period between rising edges; a gap over the silence time starts over. */
  onLevel(slot, level, cycle) {
    if (level === 1) {
      this.periodCycles = cycle - this.lastRise > BUZZER_SILENCE_CYCLES ? 0 : cycle - this.lastRise;
      this.lastRise = cycle;
    }
    this.lastEdge = cycle;
  }

  /** Query. A "no ground" message when - is not on GND. */
  warnings() { return this.powered ? [] : [`${this.id} has no ground: connect - to GND`]; }

  /** Query. `{freq, level}`: Hz from the last full period (0 when silent) and 1 while sounding. */
  state(cycle) {
    const sounding = this.powered && this.periodCycles > 0 && cycle - this.lastEdge < BUZZER_SILENCE_CYCLES;
    return {freq: sounding ? CPU_HZ / this.periodCycles : 0, level: sounding ? 1 : 0};
  }
}

/** 16x2 text LCD: an HD44780 fed from the pins on every E falling edge. */
class LcdModel extends PartModel {
  /** Command. Watches E. */
  constructor(id, type) {
    super(id, type);
    this.lcd = new Hd44780();
    this.watchPins = ["E"];
    this.powered = false;
  }

  /** Command. MCU reset: the LCD keeps its power, but the sketch restarts, so the controller starts over at the next power check. */
  reset() { this.lcd.reset(); this.powered = false; }

  /** Command. Power-up (VDD on 5V, VSS on GND) resets the controller. */
  refreshPower() {
    const powered = this.supplied("VDD", "VSS");
    if (powered && !this.powered) this.lcd.reset();
    this.powered = powered;
  }

  /** Command. E fell: the controller latches RS and the data pins (a floating pin reads 0). RW high would be a read: ignored. */
  onLevel(slot, level, cycle) {
    if (level !== 0 || !this.powered || this.level("RW") === 1) return;
    let data = 0;
    for (let bit = 0; bit < LCD_DATA_BITS; bit++) if (this.level(`D${bit}`) === 1) data |= 1 << bit;
    this.lcd.write(this.level("RS") === 1, data, cycle);
  }

  /** Query. Missing power, RS, E or RW. */
  warnings() {
    return [...this.powerWarning("VDD", "VSS"), ...this.missing(["RS", "E"]), ...(this.connected("RW") ? [] : [`${this.id}: RW is not connected (wire it to GND)`])];
  }

  /** Query. Contrast 0..1 from the voltage between VDD and V0 (0.5 when V0 is not connected). */
  contrast() {
    if (!this.powered) return 0;
    if (!this.connected("V0")) return LCD_FLOATING_V0_CONTRAST;
    return Math.min(1, Math.max(0, (this.volts("VDD") - this.volts("V0")) / LCD_FULL_CONTRAST_VOLTS));
  }

  /** Query. The LCD snapshot: powered, backlight, contrast, lines, cgram, visibleCodes, cursor, display, busy. */
  state(cycle) {
    const lcd = this.lcd, on = this.powered && lcd.displayOn;
    const visibleCodes = lcd.visibleCodes().map(row => row.map(code => on ? code : SPACE_CODE));
    return {
      powered: this.powered,
      backlight: this.powered && this.level("A") === 1 && this.level("K") === 0 ? 1 : 0,
      contrast: this.contrast(),
      lines: visibleCodes.map(row => row.map(code => String.fromCharCode(code)).join("")),
      cgram: lcd.cgramRows(), visibleCodes, cursor: on ? lcd.cursor() : {row: 0, col: 0, on: false, blink: false},
      display: on, busy: this.powered && lcd.busy(cycle),
    };
  }
}

/** Hobby servo: the high time of the SIG pulses gives the angle. */
class ServoModel extends PartModel {
  /** Command. Watches SIG. */
  constructor(id, type) {
    super(id, type);
    this.watchPins = ["SIG"];
    this.resetPulse();
  }

  /** Command. Back to the centre position with no pulse seen. */
  resetPulse() { this.riseCycle = 0; this.pulseUs = 0; this.angle = SERVO_REST_ANGLE; this.angleChangedAt = -Infinity; }

  /** Command. MCU reset. */
  reset() { this.resetPulse(); }

  /** Command. Needs V+ on 5V and GND on ground. */
  refreshPower() { this.powered = this.supplied("V+", "GND"); }

  /** Command. Times the high pulse of SIG; the falling edge sets the angle. */
  onLevel(slot, level, cycle) {
    if (level === 1) { this.riseCycle = cycle; return; }
    if (!this.powered || cycle === this.riseCycle) return;
    this.pulseUs = (cycle - this.riseCycle) / CYCLES_PER_US;
    const angle = servoAngleFromPulse(this.pulseUs);
    if (angle !== this.angle) { this.angle = angle; this.angleChangedAt = cycle; }
  }

  /** Query. Missing power or SIG. */
  warnings() { return [...this.powerWarning("V+", "GND"), ...this.missing(["SIG"])]; }

  /** Query. `{angle, pulseUs, powered, moving}`. */
  state(cycle) {
    return {
      angle: this.angle, pulseUs: Math.round(this.pulseUs * PULSE_REPORT_SCALE) / PULSE_REPORT_SCALE, powered: this.powered,
      moving: cycle - this.angleChangedAt < SERVO_MOVING_MS * CYCLES_PER_MS,
    };
  }
}

/** NeoPixel strip: a WS281x decoder on DIN. */
class NeopixelModel extends PartModel {
  /** Command. Watches DIN. */
  constructor(id, type) {
    super(id, type);
    this.watchPins = ["DIN"];
    this.decoder = new Ws281xDecoder(0);
  }

  /** Command. A change of the pixel count starts a new strip. */
  attach(entry, env) {
    super.attach(entry, env);
    if (this.decoder.pixelCount !== Number(this.props.count)) this.decoder = new Ws281xDecoder(Number(this.props.count));
  }

  /** Command. MCU reset: the strip goes dark. */
  reset() { this.decoder.reset(); }

  /** Command. Needs 5V on 5V and GND on ground. */
  refreshPower() { this.powered = this.supplied("5V", "GND"); }

  /** Command. Feeds the DIN edge to the decoder while powered. */
  onLevel(slot, level, cycle) { if (this.powered) this.decoder.edge(level, cycle); }

  /** Query. Missing power or DIN. */
  warnings() { return [...this.powerWarning("5V", "GND"), ...this.missing(["DIN"])]; }

  /** Query. `{powered, pixels}`: (count) x [r, g, b] 0..255. */
  state(cycle) {
    this.decoder.settle(cycle);
    return {powered: this.powered, pixels: this.decoder.pixels.map(p => [...p])};
  }
}

/** Push button: a switch between the L and R contact groups. */
class ButtonModel extends PartModel {
  /** Command. Adds the switch. */
  build(b) { this.link = b.switchBetween(this.net("L1"), this.net("R1")); }

  /** Command. Closes or opens the switch from `pressed`. */
  refresh() { this.link.g = this.props.pressed ? 1 / SWITCH_CLOSED_OHMS : 0; }

  /** Query. `{pressed}`. */
  state() { return {pressed: !!this.props.pressed}; }
}

/** Potentiometer: two resistors from the wiper to the ends. */
class PotModel extends PartModel {
  /** Command. Adds the two segments. */
  build(b) {
    this.low = b.resistor(this.net("1"), this.net("W"), 1);
    this.high = b.resistor(this.net("W"), this.net("3"), 1);
  }

  /** Command. Sets the two segments from `ohms` and `position` (0 = wiper at pin 1). */
  refresh() {
    const ohms = Number(this.props.ohms), position = Math.min(1, Math.max(0, Number(this.props.position)));
    this.low.g = 1 / Math.max(ohms * position, MIN_RESISTANCE_OHMS);
    this.high.g = 1 / Math.max(ohms * (1 - position), MIN_RESISTANCE_OHMS);
  }

  /** Query. `{position}`. */
  state() { return {position: Number(this.props.position)}; }
}

/** TMP36-style temperature sensor: a Thevenin source from the GND pin to OUT, 0.5 V + 10 mV per degree. */
class Tmp36Model extends PartModel {
  /** Command. Adds the source. */
  build(b) { this.source = b.source(this.net("OUT"), this.net("GND"), 1 / TMP36_OUTPUT_OHMS, 0); }

  /** Command. Applies the temperature (and the supply check). */
  refresh() { this.refreshPower(); }

  /** Command. The source drives OUT only while VS is on 5V and GND on ground. */
  refreshPower() {
    this.powered = this.supplied("VS", "GND");
    const volts = TMP36_OFFSET_VOLTS + TMP36_VOLTS_PER_DEGREE * Number(this.props.tempC);
    this.source.i = this.powered ? volts / TMP36_OUTPUT_OHMS : 0;
  }

  /** Query. Missing power. */
  warnings() { return this.powerWarning("VS", "GND"); }

  /** Query. `{volts}` on OUT. */
  state() { return {volts: this.volts("OUT")}; }
}

/** HC-SR04 style ultrasonic sensor: a trigger pulse starts a burst, then ECHO goes high for 58 us per cm. */
class Hcsr04Model extends PartModel {
  /** Command. Watches TRIG; the scheduled callbacks are created once so the CPU can match them. */
  constructor(id, type) {
    super(id, type);
    this.watchPins = ["TRIG"];
    this.echoRise = () => this.startEcho();
    this.echoFall = () => this.endEcho();
    this.resetTiming();
  }

  /** Command. No measurement in progress. */
  resetTiming() { this.measuring = false; this.echoing = false; this.trigRise = -Infinity; this.pingUntil = -Infinity; }

  /** Command. MCU reset: pending echo events died with the old CPU. */
  reset() { this.resetTiming(); this.driveEcho(); }

  /** Command. Looks up the ECHO net. */
  attach(entry, env) { super.attach(entry, env); this.echoNet = this.net("ECHO"); }

  /** Command. Puts ECHO's drive onto its net (the resolver is new after every setCircuit). */
  refresh() { this.driveEcho(); }

  /** Command. ECHO is driven low (or high during the echo) while powered, released otherwise. */
  driveEcho() { this.env.driveNet(this.echoNet, this.powered ? (this.echoing ? 1 : 0) : -1); }

  /** Command. Needs VCC on 5V and GND on ground. */
  refreshPower() {
    const powered = this.supplied("VCC", "GND");
    if (powered !== this.powered) { this.powered = powered; this.driveEcho(); }
  }

  /** Command. TRIG rose or fell: a pulse of at least 8 us starts one measurement. */
  onLevel(slot, level, cycle) {
    if (!this.powered) return;
    if (level === 1) { this.trigRise = cycle; return; }
    if (this.measuring || cycle - this.trigRise < HCSR04_MIN_TRIGGER_CYCLES) return;
    this.measuring = true;
    this.pingUntil = cycle + HCSR04_PING_DISPLAY_MS * CYCLES_PER_MS;
    this.env.schedule(this.echoRise, HCSR04_BURST_CYCLES);
  }

  /** Command. The burst is over: ECHO goes high for the time of flight (distance read now). */
  startEcho() {
    this.echoing = true;
    this.driveEcho();
    this.env.schedule(this.echoFall, echoMicroseconds(Number(this.props.distanceCm)) * CYCLES_PER_US);
  }

  /** Command. ECHO goes low and the sensor can be triggered again. */
  endEcho() { this.echoing = false; this.measuring = false; this.driveEcho(); }

  /** Query. Missing power or TRIG. */
  warnings() { return [...this.powerWarning("VCC", "GND"), ...this.missing(["TRIG"])]; }

  /** Query. `{echoing, pinging}`. */
  state(cycle) { return {echoing: this.echoing, pinging: cycle < this.pingUntil}; }
}

/** Fixed resistor. */
class ResistorModel extends PartModel {
  /** Command. Adds the resistor. */
  build(b) { b.resistor(this.net("1"), this.net("2"), Number(this.props.ohms)); }
}

/** Part type -> model class. Types missing here are boards (uno, breadboard). */
export const PART_MODELS = {
  led: LedModel, rgb_led: RgbLedModel, seg7: Seg7Model, buzzer: BuzzerModel, lcd16x2: LcdModel, servo: ServoModel,
  neopixel: NeopixelModel, button: ButtonModel, pot: PotModel, tmp36: Tmp36Model, hcsr04: Hcsr04Model, resistor: ResistorModel,
};
