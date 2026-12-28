/**
 * "Regolith": the Moon by day. D lydian at 60 BPM: Dmaj9 - Eadd9 - Bm9 - Aadd9 (I - II - vi - V; the E major chord is the lydian sound).
 * Built by moon-common.mjs (see its header for the form). Original composition for Penguin Voxel, made with Penguin Beats (apps/beats).
 */
import {moonSong} from "./moon-common.mjs";

export const NAME = "Regolith";
export default function build() {
  return moonSong({
    name: NAME, bpm: 60,
    chords: [["D", "maj9"], ["E", "add9"], ["B", "min9"], ["A", "add9"]],
    roots: ["D3", "E3", "B2", "A2"],
    bellA: ["-:8 A5:4 F#6:4", "G#6:8 E6:4 B5:4", "-:4 D6:4 F#6:8", "E6:12 -:4"],
    bellB: ["F#6:6 A6:2 F#6:8", "G#6:8 B6:8", "D6:6 F#6:2 B6:8", "A6:8 E6:8"],
  });
}
