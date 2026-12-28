/**
 * Circuits for the library examples that need parts to show anything: a servo, an LCD, a NeoPixel strip, a jumper for the SPI loopback.
 * Each function builds a fresh circuit with the parts wired to the pins the example sketch uses. Examples with no part to show
 * (EEPROM, I2C, the shift register: the catalog has no such chip) have no circuit and open on the bare board.
 */
import {SERVO_POT} from "../demos/servo-pot.js";
import {lcdCircuit} from "../demos/lcd-thermometer.js";
import {stripCircuit} from "../demos/neopixel-rainbow.js";
import {COLOR} from "../demos/wiring.js";
import {createStandardBoard, wire} from "../sim/circuitBuilder.js";

/** Pure function. Servo on pin 9 and a knob on A0 (the Servo examples). */
export const servoCircuit = () => SERVO_POT.circuit();

/** Pure function. LCD with RS on 12 and E on 11 (the LiquidCrystal examples). */
export const lcdExampleCircuit = () => lcdCircuit({rs: 12, enable: 11});

/**
 * Pure function. A NeoPixel strip of `count` pixels on pin 6.
 *
 * @param {number} count
 * @returns {() => {parts: object[], wires: object[]}}
 * @example neopixelCircuit(16)().parts.find(p => p.id === "strip").props.count // 16
 */
export const neopixelCircuit = count => () => stripCircuit(count);

/** Pure function. The bare board with MOSI (11) wired to MISO (12), so the SPI example reads back what it sends. */
export const spiLoopbackCircuit = () => wire(createStandardBoard(), "uno.D11", "uno.D12", COLOR.green);
