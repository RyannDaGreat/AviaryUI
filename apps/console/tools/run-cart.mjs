#!/usr/bin/env node
// Headless FLOE-8 runner: runs a cart for N frames with scripted input and writes PNG frames (for testing demo carts).
// Usage: node tools/run-cart.mjs <cart.floe> [--frames 600] [--shots 60,300,600] [--hold "0-120:1,4;130-200:0"]
//          [--keys "10-20:space"] [--mouse "30:80,60,1"] [--out dir] [--scale 3]
//   --hold  frame ranges (inclusive) and the buttons held (0 left 1 right 2 up 3 down 4 A 5 B 6 X 7 Y), ";" separated
//   --keys  frame ranges and keyboard key names held
//   --mouse "frame:x,y,left" sets the mouse from that frame on
// Prints trace() output, the sound calls made, and any error with its line; exits 1 on a cart error.
import {readFileSync, writeFileSync, mkdirSync} from "node:fs";
import {join, basename} from "node:path";
import {encode} from "fast-png";
import {parseCart} from "../src/machine/cart.js";
import {Machine, SCREEN_W, SCREEN_H} from "../src/machine/machine.js";
import {BUTTONS} from "../src/machine/spec.js";

/** Pure function. Parses "--name value" pairs into an object. @example parseArgs(["a.floe", "--frames", "9"]) // {_: ["a.floe"], frames: "9"} */
function parseArgs(argv) {
  const args = {_: []};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith("--")) args[argv[i].slice(2)] = argv[++i];
    else args._.push(argv[i]);
  }
  return args;
}

/** Pure function. Parses "0-120:1,4;130:0" into [{from, to, values}]. @example parseRanges("5-9:a,b") // [{from: 5, to: 9, values: ["a", "b"]}] */
function parseRanges(text) {
  if (!text) return [];
  return text.split(";").filter(Boolean).map(part => {
    const [range, values] = part.split(":");
    const [from, to = from] = range.split("-").map(Number);
    return {from, to, values: values.split(",")};
  });
}

const args = parseArgs(process.argv.slice(2));
if (!args._[0]) { console.error("usage: node tools/run-cart.mjs <cart.floe> [--frames N] [--shots a,b,c] [--hold ...] [--out dir]"); process.exit(2); }
const frames = Number(args.frames ?? 600);
const shots = new Set((args.shots ?? String(frames)).split(",").map(Number));
const holds = parseRanges(args.hold), keys = parseRanges(args.keys), mice = parseRanges(args.mouse);
const out = args.out ?? ".";
const scale = Number(args.scale ?? 3);
mkdirSync(out, {recursive: true});

const soundLog = [];
const audio = Object.fromEntries(["playSfx", "stopSfx", "playSong", "stopSong", "playNote", "stopChannel", "stopAll"].map(op => [op, (...a) => soundLog.push(`${op}(${a.join(",")})`)]));
const memoryStore = new Map();
const cart = parseCart(readFileSync(args._[0], "utf8"));
let machine;
const started = performance.now();
try {
  machine = new Machine(cart, {audio, storage: {get: k => memoryStore.get(k) ?? null, set: (k, v) => memoryStore.set(k, v)}, onTrace: text => console.log(`trace: ${text}`)});
  for (let f = 1; f <= frames; f++) {
    const down = new Array(BUTTONS.length).fill(false);
    for (const hold of holds) if (f >= hold.from && f <= hold.to) hold.values.forEach(b => { down[Number(b)] = true; });
    machine.setButtons(0, down);
    machine.setKeys(keys.filter(k => f >= k.from && f <= k.to).flatMap(k => k.values));
    for (const m of mice) if (f === m.from) { const [x, y, left] = m.values.map(Number); machine.setMouse({x, y, left: Boolean(left)}); }
    machine.frame();
    if (shots.has(f)) {
      const rgba = new Uint8Array(SCREEN_W * SCREEN_H * 4);
      machine.gfx.toRGBA(rgba);
      const big = new Uint8Array(SCREEN_W * scale * SCREEN_H * scale * 4);
      for (let y = 0; y < SCREEN_H * scale; y++) for (let x = 0; x < SCREEN_W * scale; x++) {
        const from = (Math.floor(y / scale) * SCREEN_W + Math.floor(x / scale)) * 4, to = (y * SCREEN_W * scale + x) * 4;
        big.set(rgba.subarray(from, from + 4), to);
      }
      const file = join(out, `${basename(args._[0]).replace(/\.floe$/, "")}_f${String(f).padStart(5, "0")}.png`);
      writeFileSync(file, encode({width: SCREEN_W * scale, height: SCREEN_H * scale, data: big, channels: 4}));
      console.log(`shot: ${file}`);
    }
  }
} catch (error) {
  console.error(`CART ERROR${error.line ? ` (line ${error.line})` : ""}: ${error.message}${error.traceback ? "\n" + error.traceback : ""}`);
  process.exit(1);
}
const ms = performance.now() - started;
console.log(`ran ${frames} frames in ${ms.toFixed(0)} ms (${(ms / frames).toFixed(2)} ms per frame)`);
const counts = new Map();
for (const call of soundLog) counts.set(call, (counts.get(call) ?? 0) + 1);
console.log(`sound calls: ${soundLog.length}${counts.size ? " — " + [...counts].slice(0, 20).map(([k, v]) => `${k}x${v}`).join(" ") : ""}`);
