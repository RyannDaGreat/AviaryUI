/*
  The .tune format: a small text tracker score, so songs are plain text files you can read and edit in Jotter.

    # comment (a # after a space or at the line start; F#5 is a sharp)
    title: Iceberg Waltz
    tempo: 132          beats per minute
    steps: 4            steps per beat (4 = sixteenth notes)
    lead: square 0.5 | E5 - - - G5 - . . | [C6 B5]x2 |
    bass: triangle   | C3 . . . G2 . . . |
    drums: noise     | k . h . s . h . |

  A track line is `name: wave [volume] | tokens`. Lines with the same name continue that track (without the wave).
  Tokens, one step each:
    C4, D#5, Bb3   a note (octave 0–9)          -   hold the previous note one more step
    .              rest                          |   bar line (ignored, for reading)
    k s h o c      drums (on a noise track): kick, snare, closed hat, open hat, crash
    [ ... ]xN      repeat the group N times (groups nest)
  Waves: square, pulse, triangle, sawtooth, sine, organ, noise.
*/

export const WAVES = ["square", "pulse", "triangle", "sawtooth", "sine", "organ", "noise"];
const DRUMS = new Set(["k", "s", "h", "o", "c"]);
const NOTE_OFFSETS = {c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11};

/**
 * Pure function. MIDI number of a note name, or null if it is not one.
 *
 * Examples:
 *   noteNumber("A4")  // 69
 *   noteNumber("C#5") // 73
 *   noteNumber("Bb3") // 58
 *   noteNumber("k")   // null
 */
export function noteNumber(token) {
  const match = /^([a-g])([#b]?)(\d)$/i.exec(token);
  if (!match) return null;
  const [, letter, accidental, octave] = match;
  return 12 * (Number(octave) + 1) + NOTE_OFFSETS[letter.toLowerCase()] + (accidental === "#" ? 1 : accidental === "b" ? -1 : 0);
}

/**
 * Pure function. Expands [ ... ]xN groups in a token list.
 *
 * Examples:
 *   expand(["[", "C4", "-", "]x2", "."]) // ["C4", "-", "C4", "-", "."]
 *   expand(["[", "[", "k", "]x2", "s", "]x2"]) // ["k", "k", "s", "k", "k", "s"]
 */
export function expand(tokens) {
  const stack = [[]];
  for (const token of tokens) {
    if (token === "[") stack.push([]);
    else if (/^\]x\d+$/.test(token) || token === "]") {
      if (stack.length < 2) throw new Error(`"${token}" has no matching "["`);
      const group = stack.pop(), times = token === "]" ? 1 : Number(token.slice(2));
      for (let i = 0; i < times; i++) stack.at(-1).push(...group);
    } else stack.at(-1).push(token);
  }
  if (stack.length > 1) throw new Error(`a "[" is never closed`);
  return stack[0];
}

/**
 * Pure function. Turns step tokens into events {step, length, note | drum} (holds lengthen the previous note).
 *
 * Examples:
 *   toEvents(["C4", "-", ".", "E4"], false) // [{step: 0, length: 2, note: 60}, {step: 3, length: 1, note: 64}]
 *   toEvents(["k", ".", "s"], true)          // [{step: 0, length: 1, drum: "k"}, {step: 2, length: 1, drum: "s"}]
 */
export function toEvents(tokens, drums) {
  const events = [];
  tokens.forEach((token, step) => {
    if (token === ".") return;
    if (token === "-") {
      const last = events.at(-1);
      if (last && last.step + last.length === step) last.length += 1;
      return;
    }
    if (drums) {
      if (!DRUMS.has(token)) throw new Error(`"${token}" is not a drum (use k s h o c)`);
      events.push({step, length: 1, drum: token});
    } else {
      const note = noteNumber(token);
      if (note === null) throw new Error(`"${token}" is not a note`);
      events.push({step, length: 1, note});
    }
  });
  return events;
}

/**
 * Pure function. Parses a .tune text. Throws an Error naming the line for anything it cannot read.
 *
 * Returns:
 *   {title, tempo, steps, length (steps), tracks: [{name, wave, volume, events}]}
 *
 * Examples:
 *   const tune = parseTune("title: Hi\ntempo: 120\nlead: square | C4 - E4 .\nbass: triangle 0.4 | C3 . . .");
 *   tune.title                 // "Hi"
 *   tune.tracks[1].volume      // 0.4
 *   tune.length                // 4
 *   tune.tracks[0].events[0]   // {step: 0, length: 2, note: 60}
 */
export function parseTune(text) {
  const header = {title: "Untitled", tempo: 120, steps: 4};
  const tracks = new Map();
  text.split("\n").forEach((raw, i) => {
    const line = raw.replace(/(^|\s)#.*/, "").trim();  // "#" after a space starts a comment; in F#5 it is a sharp
    if (!line) return;
    const fail = message => { throw new Error(`Line ${i + 1}: ${message}`); };
    const colon = line.indexOf(":");
    if (colon < 0) fail("expected `name: ...`");
    const key = line.slice(0, colon).trim().toLowerCase(), rest = line.slice(colon + 1).trim();
    if (key === "title") return void (header.title = rest);
    if (key === "tempo" || key === "steps") {
      const value = Number(rest);
      if (!(value > 0)) fail(`${key} must be a positive number`);
      return void (header[key] = value);
    }
    const words = rest.split(/\s+/);
    const track = tracks.get(key) ?? {name: key, wave: null, volume: 0.5, tokens: []};
    let body = rest;
    if (WAVES.includes(words[0])) {  // settings come first: a wave, then an optional volume
      track.wave = words[0];
      body = rest.slice(rest.indexOf(words[0]) + words[0].length);
      const volume = Number(words[1]);
      if (words[1] && !Number.isNaN(volume)) {
        if (!(volume >= 0 && volume <= 1)) fail("volume must be between 0 and 1");
        track.volume = volume;
        body = body.slice(body.indexOf(words[1]) + words[1].length);
      }
    } else if (!tracks.has(key) && /^[a-z]+$/.test(words[0])) fail(`unknown wave "${words[0]}" (use ${WAVES.join(", ")})`);
    if (!track.wave) fail(`track "${key}" needs a wave on its first line`);
    track.tokens.push(...body.replace(/\[/g, " [ ").replace(/\](x\d+)?/g, " ]$1 ").split(/\s+/).filter(token => token && token !== "|"));
    tracks.set(key, track);
  });
  const parsed = [...tracks.values()].map(track => {
    let tokens;
    try { tokens = expand(track.tokens); } catch (error) { throw new Error(`Track ${track.name}: ${error.message}`); }
    let events;
    try { events = toEvents(tokens, track.wave === "noise"); } catch (error) { throw new Error(`Track ${track.name}: ${error.message}`); }
    return {name: track.name, wave: track.wave, volume: track.volume, length: tokens.length, events};
  });
  if (!parsed.length) throw new Error("This tune has no tracks.");
  return {...header, length: Math.max(...parsed.map(track => track.length)), tracks: parsed};
}

/**
 * Pure function. Seconds per step for a tune.
 *
 * Examples:
 *   stepSeconds({tempo: 120, steps: 4}) // 0.125
 */
export function stepSeconds(tune) {
  return 60 / tune.tempo / tune.steps;
}

/**
 * Pure function. Formats seconds as m:ss.
 *
 * Examples:
 *   clock(75.4) // "1:15"
 *   clock(0)    // "0:00"
 */
export function clock(seconds) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
