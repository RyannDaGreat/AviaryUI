/**
 * Build-time. Prints one line per downloaded MIDI: id, bpm, meter, bars, notes, pitch range, key, tracks.
 * Usage: node analyze.mjs <downloads folder>
 */
import {readdirSync} from "node:fs";
import {join} from "node:path";
import {readMidi} from "./midi.mjs";

const dir = process.argv[2];
for (const name of readdirSync(dir).filter(n => n.startsWith("midi-")).sort((a, b) => Number(a.slice(5)) - Number(b.slice(5)))) {
  const m = readMidi(join(dir, name, "piece.mid"));
  const lo = Math.min(...m.notes.map(n => n.midi)), hi = Math.max(...m.notes.map(n => n.midi));
  console.log(name.padEnd(11), `${m.bpm.toFixed(0)}bpm`, m.sig.join("/"), `${m.bars.toFixed(0)}bars`, `${m.notes.length}n`, `${lo}-${hi}`, m.key.name, m.key.score.toFixed(2), m.tracks.join(","));
}
