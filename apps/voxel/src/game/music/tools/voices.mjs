/**
 * Build-time. Splits the notes of a piece into the parts the arranger needs: lead (top line), bass (lowest line), chord windows
 * (for the pad) and inner notes (the accompaniment). All functions are pure and work in units of UNIT beats (1/8 of a quarter note).
 */

/** One unit is this many quarter-note beats (a 32nd note); onsets are snapped to it. */
export const UNIT = 0.125;
/** A note this short (in beats) is an ornament and is not a lead note. */
const ORNAMENT_BEATS = 0.2;

/**
 * Pure function. Snaps a time in beats to whole units.
 *
 * @example toUnits(1.5) // 12
 * @example toUnits(0.33) // 3
 */
export const toUnits = beats => Math.round(beats / UNIT);

/**
 * Pure function. The notes sounding at time t (beats), lowest first.
 *
 * @param {{midi: number, t: number, dur: number}[]} notes
 * @example soundingAt([{midi: 60, t: 0, dur: 2}, {midi: 48, t: 0, dur: 1}], 0.5).map(n => n.midi) // [48, 60]
 */
export function soundingAt(notes, t) {
  return notes.filter(n => n.t <= t + 1e-6 && n.t + n.dur > t + 1e-6).sort((a, b) => a.midi - b.midi);
}

/**
 * Pure function. Lead line: the highest note at each onset, ornaments dropped, each note held until the next lead onset (at most
 * its own length times 1.5 so the line keeps its rests).
 *
 * @param {{midi: number, t: number, dur: number}[]} notes - sorted by onset
 * @returns {{t: number, midi: number, dur: number}[]}
 * @example leadLine([{t: 0, midi: 72, dur: 1}, {t: 0, midi: 60, dur: 1}, {t: 1, midi: 74, dur: 1}]).map(n => n.midi) // [72, 74]
 */
export function leadLine(notes) {
  const tops = new Map();
  for (const n of notes) {
    if (n.dur < ORNAMENT_BEATS) continue;
    const key = toUnits(n.t), cur = tops.get(key);
    if (!cur || n.midi > cur.midi) tops.set(key, n);
  }
  const line = [...tops.values()].sort((a, b) => a.t - b.t);
  return line.map((n, i) => {
    const next = line[i + 1];
    const room = next ? next.t - n.t : n.dur;
    return {t: n.t, midi: n.midi, dur: Math.max(UNIT, Math.min(n.dur * 1.5, room))};
  });
}

/**
 * Pure function. Bass line sampled at every whole beat: the lowest sounding note; equal neighbours merge, so only changes remain.
 *
 * @param {{midi: number, t: number, dur: number}[]} notes
 * @param {number} end - end of the excerpt in beats
 * @returns {{t: number, midi: number, dur: number}[]}
 */
export function bassLine(notes, end) {
  const out = [];
  for (let t = 0; t < end; t += 1) {
    const low = soundingAt(notes, t)[0];
    if (!low) continue;
    const last = out[out.length - 1];
    if (last && last.midi === low.midi && last.t + last.dur >= t - 1e-6) last.dur += 1;
    else out.push({t, midi: low.midi, dur: 1});
  }
  return out;
}

/**
 * Pure function. Chord windows for the pad: the window runs from one bass change to the next (at least one beat, at most `maxBeats`).
 * Each window holds the bass pitch class plus the strongest other pitch classes of everything sounding in it, as MIDI notes
 * (bass note first, then up to 3 notes stacked above it in a pad register).
 *
 * @param {{midi: number, t: number, dur: number}[]} notes
 * @param {{t: number, midi: number, dur: number}[]} bass - from `bassLine`
 * @param {number} end - end in beats
 * @param {number} maxBeats - longest window
 * @returns {{t: number, dur: number, midi: number[]}[]}
 * @example chordWindows([{midi: 48, t: 0, dur: 4}, {midi: 64, t: 0, dur: 4}, {midi: 67, t: 0, dur: 4}], [{t: 0, midi: 48, dur: 4}], 4, 4)[0].midi // [48, 64, 67]
 */
export function chordWindows(notes, bass, end, maxBeats) {
  const cuts = new Set([0, end]);
  for (const b of bass) cuts.add(b.t);
  for (let t = 0; t < end; t += maxBeats) cuts.add(t);
  const sorted = [...cuts].filter(t => t <= end).sort((a, b) => a - b);
  const windows = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i], b = sorted[i + 1];
    if (b - a < 1 - 1e-6 && windows.length) { windows[windows.length - 1].dur += b - a; continue; } // too short: join the previous window
    windows.push({t: a, dur: b - a});
  }
  return windows.map(w => {
    const weight = new Array(12).fill(0);
    let lowest = 127;
    for (const n of notes) {
      const overlap = Math.min(n.t + n.dur, w.t + w.dur) - Math.max(n.t, w.t);
      if (overlap <= 0) continue;
      weight[n.midi % 12] += overlap;
      if (n.midi < lowest) lowest = n.midi;
    }
    const bassNote = bass.find(x => x.t <= w.t + 1e-6 && x.t + x.dur > w.t + 1e-6)?.midi ?? lowest;
    const bassPc = bassNote % 12, peak = Math.max(...weight);
    const others = weight.map((v, pc) => ({pc, v})).filter(x => x.pc !== bassPc && x.v > peak * 0.12).sort((p, q) => q.v - p.v).slice(0, 3).map(x => x.pc);
    let prev = bassNote;
    const above = others.sort((p, q) => ((p - bassPc + 12) % 12) - ((q - bassPc + 12) % 12)).map(pc => { // stack upward from the bass
      let m = prev - (prev % 12) + pc;
      while (m <= prev) m += 12;
      prev = m;
      return m;
    });
    return {t: w.t, dur: w.dur, midi: [bassNote, ...above]};
  });
}

/**
 * Pure function. Inner notes: everything that is neither the lead nor the bass of its onset. This is the accompaniment (arpeggios and
 * figures) that the arranger thins out and gives to the soft voices.
 *
 * @param {{midi: number, t: number, dur: number}[]} notes
 * @param {{t: number, midi: number}[]} lead
 * @param {{t: number, midi: number}[]} bass
 * @returns {{t: number, midi: number, dur: number}[]}
 */
export function innerNotes(notes, lead, bass) {
  const isLead = new Set(lead.map(n => `${toUnits(n.t)}:${n.midi}`));
  const lowAt = new Map();
  for (const n of notes) {
    const key = toUnits(n.t);
    if (!lowAt.has(key) || n.midi < lowAt.get(key)) lowAt.set(key, n.midi);
  }
  return notes.filter(n => n.dur >= ORNAMENT_BEATS && !isLead.has(`${toUnits(n.t)}:${n.midi}`) && lowAt.get(toUnits(n.t)) !== n.midi);
}
