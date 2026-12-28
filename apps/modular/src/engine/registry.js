/**
 * Every module type, by type id. Shared by the UI (panels) and the engine (DSP); no DOM here.
 *
 * MODULE DEFINITION (one object per type):
 *   type      unique lowercase id ("vco"); saved in patches, never rename
 *   name      panel title, short, shown uppercase ("VCO")
 *   title     name in the module browser ("Analog oscillator")
 *   info      one line for the browser ("Four waves, FM and hard sync")
 *   category  one of CATEGORIES
 *   w         panel width in squares; columns 0..w-1. Body height is ROWS rows (0..ROWS-1, ROWS = 7), below a one-square header
 *   params    [{id, label, kind, at: [col, row], ...}]  kinds:
 *               knob    min, max, def; size 1 (one cell) or 2 (2x2 cells); curve "exp" (needs min > 0) or "lin";
 *                       unit ("Hz", "s", "%", "dB", "st", "V", "x", ""); step (snap, e.g. 1); bipolar (arc from centre);
 *                       format(v) -> string for the readout (optional)
 *               slider  vertical; h rows (default 3); min, max, def, step, unit, format
 *               toggle  one cell, lit when 1; def 0 or 1
 *               choice  options: ["SIN", "TRI", ...], def index, w cells (default 2); a click steps through them
 *               button  momentary: 1 while held, 0 otherwise (manual trigger, reset)
 *             Labels: up to 6 characters on a one-cell control.
 *   inputs    [{id, label, at: [col, row]}]   jacks, one cell each
 *   outputs   [{id, label, at: [col, row]}]   jacks on a dark plate
 *   displays  [{kind, at: [col, row], w, h, key?}]  kinds and the ui() field they draw (key overrides the field name):
 *               scope    ui().scope: Float32Array[] (±1, up to 2 traces)
 *               spectrum ui().spectrum: Float32Array of bar heights 0..1 (low to high frequency)
 *               ring     ui().ring: {n, hits: number[] (0/1), pos}
 *               text     ui().text: string[] (one or two short lines)
 *               curve    ui().curve: {points: Float32Array (0..1), cursor: 0..1 or -1}
 *               meter    ui().meter: number[] (0..1 per channel)
 *               keys     interactive keyboard; sends {type: "note", note, velocity, on} to dsp.message; ui().keys: {notes: number[]}
 *   lights    [{at: [col, row]}]  LEDs centred in a cell (fractions allowed); ui().lights[i] is 0..1
 *   dsp       class: constructor(sampleRate); process(n, inp, out, p, ctx); optional ui(p), message(data)
 *               inp[portId]  Float32Array(n), zeros when unpatched; ctx.connected[portId] tells which are patched
 *               out[portId]  Float32Array(n) to fill (every sample, every block)
 *               p[paramId]   current parameter value (knobs and sliders glide; others jump)
 *               ctx.master   {left, right} Float32Array(n) the audio output module adds into
 *   Signal levels: see dsp.js (audio ±1, pitch 1 V/oct with 0 V = C4, gates 0/1, modulation 0..1 or ±1).
 */
import {SOURCES} from "./modules/sources.js";
import {MODULATION} from "./modules/modulation.js";
import {SEQUENCING} from "./modules/sequencing.js";
import {FILTERS} from "./modules/filters.js";
import {EFFECTS} from "./modules/effects.js";
import {UTILITIES} from "./modules/utilities.js";
import {SCOPES} from "./modules/scopes.js";
import {IO} from "./modules/io.js";

export const ROWS = 7;  // panel body height in squares: room for a display, two rows of knobs and two rows of jacks
export const CATEGORIES = ["Sources", "Modulation", "Sequencing", "Filters & amps", "Effects", "Utilities", "Scopes", "Input & output"];

export const MODULE_LIST = [...SOURCES, ...MODULATION, ...SEQUENCING, ...FILTERS, ...EFFECTS, ...UTILITIES, ...SCOPES, ...IO];
export const MODULES = Object.fromEntries(MODULE_LIST.map(def => [def.type, def]));
