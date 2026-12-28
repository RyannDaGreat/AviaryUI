/**
 * "Earthlight": the Moon by night. A dorian at 56 BPM: Am9 - Fmaj7 - Cadd9 - Em7 (i - VI - III - v), the bell tune low and slow under the blue Earth.
 * Built by moon-common.mjs (see its header for the form). Original composition for Penguin Voxel, made with Penguin Beats (apps/beats).
 */
import {moonSong} from "./moon-common.mjs";

export const NAME = "Earthlight";
export default function build() {
  return moonSong({
    name: NAME, bpm: 56,
    chords: [["A", "min9"], ["F", "maj7"], ["C", "add9"], ["E", "min7"]],
    roots: ["A2", "F2", "C3", "E3"],
    bellA: ["-:8 E6:4 C6:4", "A5:8 F6:4 E6:4", "-:4 G6:4 E6:8", "D6:12 -:4"],
    bellB: ["C7:6 A6:2 E6:8", "F6:8 A6:8", "G6:6 E6:2 C6:8", "B5:8 G5:8"],
  });
}
