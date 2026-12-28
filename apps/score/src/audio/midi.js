/**
 * Standard MIDI File writer and reader. No dependencies.
 *
 * Ticks are integers (ppq ticks per quarter note). Tempo is in quarter notes per minute.
 */

const HEADER_TAG = 'MThd';
const TRACK_TAG = 'MTrk';
const HEADER_BODY_BYTES = 6; // format, track count, division: three 16 bit numbers
const FORMAT_SIMULTANEOUS_TRACKS = 1; // what writeMidi produces
const FORMAT_SINGLE_TRACK = 0;
const FORMAT_INDEPENDENT_TRACKS = 2;
const SMPTE_FLAG = 0x8000; // top bit of the division field marks SMPTE time (frames per second) instead of ticks per quarter note
const TAG_BYTES = 4; // chunk tags are 4 ASCII characters
const UINT32_BYTES = 4; // chunk lengths
const UINT16_BYTES = 2; // format, track count and division in the header
const TEMPO_BYTES = 3; // microseconds per quarter note in the tempo meta event
const MAX_PPQ = 0x7fff; // the division field has 15 bits for ticks per quarter note
const MICROSECONDS_PER_MINUTE = 60e6;
const MAX_TEMPO_MICROSECONDS = 0xffffff; // the tempo meta event stores microseconds per quarter note in 3 bytes
const TEMPO_DECIMALS = 3; // bpm read back is rounded to this many decimals (the file stores whole microseconds, about 1e-5 bpm resolution)
const TIME_SIG_CLOCKS_PER_CLICK = 24; // MIDI clocks per metronome click, the conventional value
const TIME_SIG_32NDS_PER_QUARTER = 8; // notated 32nd notes per MIDI quarter note, the conventional value
const MAX_TIME_SIG_NUMERATOR = 255; // one byte
const MAX_DATA_BYTE = 127;
const CHANNEL_COUNT = 16;
const PERCUSSION_CHANNEL = 9; // channel 10 in 1-based numbering
const VLQ_PAYLOAD_BITS = 7; // a variable-length quantity carries 7 bits per byte
const VLQ_PAYLOAD_MASK = 0x7f;
const VLQ_CONTINUE = 0x80; // set on every byte of a variable-length quantity except the last
const MAX_VLQ_BYTES = 4; // the standard limits variable-length quantities to 4 bytes

const META = 0xff;
const SYSEX = 0xf0;
const SYSEX_CONTINUE = 0xf7;
const META_TRACK_NAME = 0x03;
const META_END_OF_TRACK = 0x2f;
const META_TEMPO = 0x51;
const META_TIME_SIG = 0x58;
const META_KEY_SIG = 0x59;
const NOTE_OFF = 0x8;
const NOTE_ON = 0x9;
const PROGRAM_CHANGE = 0xc;
const CHANNEL_PRESSURE = 0xd;
const STATUS_BIT = 0x80; // set on status bytes, clear on data bytes
const STATUS_KIND_SHIFT = 4;
const CHANNEL_MASK = 0x0f;
const SYSTEM_STATUS_START = 0xf0;
const PRIORITY = { meta: 0, program: 1, noteOff: 2, noteOn: 3 }; // order of events at the same tick: note-off before note-on

/**
 * Pure function. Variable-length quantity encoding (7 bits per byte, high bit set on all but the last byte).
 *
 * @param {number} value - Integer from 0 to 268435455
 * @returns {number[]} 1 to 4 bytes
 *
 * @example vlq(0) // [0]
 * @example vlq(127) // [127]
 * @example vlq(128) // [129, 0]
 * @example vlq(16384) // [129, 128, 0]
 */
export function vlq(value) {
  if (!Number.isInteger(value) || value < 0 || value >= 2 ** (VLQ_PAYLOAD_BITS * MAX_VLQ_BYTES)) {
    throw new Error('Cannot write ' + value + ' as a MIDI variable-length quantity');
  }
  const bytes = [value & VLQ_PAYLOAD_MASK];
  for (let rest = value >>> VLQ_PAYLOAD_BITS; rest > 0; rest >>>= VLQ_PAYLOAD_BITS) {
    bytes.unshift((rest & VLQ_PAYLOAD_MASK) | VLQ_CONTINUE);
  }
  return bytes;
}

/**
 * Pure function. Big endian bytes of an unsigned integer.
 *
 * @param {number} value
 * @param {number} byteCount
 * @returns {number[]}
 *
 * @example bigEndian(480, 2) // [1, 224]
 * @example bigEndian(500000, 3) // [7, 161, 32]
 */
export function bigEndian(value, byteCount) {
  return Array.from({ length: byteCount }, (_, i) => Math.floor(value / 256 ** (byteCount - 1 - i)) % 256);
}

/**
 * Pure function. A meta event: 0xFF, type, length, data.
 *
 * @param {number} type
 * @param {number[]} data
 * @returns {number[]}
 *
 * @example metaEvent(0x2f, []) // [255, 47, 0]
 * @example metaEvent(0x03, [65, 66]) // [255, 3, 2, 65, 66]
 */
export function metaEvent(type, data) {
  return [META, type, ...vlq(data.length), ...data];
}

/**
 * Pure function. Throws a clear Error unless value is an integer in [min, max].
 *
 * @param {string} what - Name used in the error message
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number} value
 *
 * @example checkInteger('velocity', 64, 1, 127) // 64
 */
export function checkInteger(what, value, min, max) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(what + ' must be an integer from ' + min + ' to ' + max + ', got ' + value);
  }
  return value;
}

/**
 * Pure function. Tempo meta event for a tempo in quarter notes per minute.
 *
 * @param {number} bpm - May be fractional
 * @returns {number[]}
 *
 * @example tempoEvent(120) // [255, 81, 3, 7, 161, 32]
 */
export function tempoEvent(bpm) {
  if (!(bpm > 0)) throw new Error('Tempo must be a positive number of beats per minute, got ' + bpm);
  const microseconds = Math.round(MICROSECONDS_PER_MINUTE / bpm);
  if (microseconds > MAX_TEMPO_MICROSECONDS) {
    throw new Error('Tempo ' + bpm + ' bpm is too slow for a MIDI file (the tempo field holds at most ' + MAX_TEMPO_MICROSECONDS + ' microseconds per beat)');
  }
  return metaEvent(META_TEMPO, bigEndian(microseconds, TEMPO_BYTES));
}

/**
 * Pure function. Time signature meta event.
 *
 * @param {number} num - Beats per bar
 * @param {number} den - Beat unit, a power of two (4 = quarter note)
 * @returns {number[]}
 *
 * @example timeSigEvent(3, 4) // [255, 88, 4, 3, 2, 24, 8]
 * @example timeSigEvent(6, 8) // [255, 88, 4, 6, 3, 24, 8]
 */
export function timeSigEvent(num, den) {
  checkInteger('Time signature numerator', num, 1, MAX_TIME_SIG_NUMERATOR);
  const exponent = Math.log2(den);
  if (!Number.isInteger(exponent) || exponent < 0) throw new Error('Time signature denominator must be a power of two, got ' + den);
  return metaEvent(META_TIME_SIG, [num, exponent, TIME_SIG_CLOCKS_PER_CLICK, TIME_SIG_32NDS_PER_QUARTER]);
}

/**
 * Pure function. Events of one note-carrying track as {tick, priority, bytes}: program change, then note-on and note-off per note.
 *
 * @param {{name?: string, channel: number, program: number, notes: {tick: number, duration: number, midi: number, velocity: number}[]}} track
 * @param {number} index - Track number, used in error messages
 * @returns {{tick: number, priority: number, bytes: number[]}[]}
 */
export function trackEvents(track, index) {
  const label = 'Track ' + index + ' (' + (track.name ?? '') + ')';
  const channel = checkInteger(label + ' channel', track.channel, 0, CHANNEL_COUNT - 1);
  const program = checkInteger(label + ' program', track.program, 0, MAX_DATA_BYTE);
  const events = [{ tick: 0, priority: PRIORITY.program, bytes: [(PROGRAM_CHANGE << STATUS_KIND_SHIFT) | channel, program] }];
  track.notes.forEach((note, i) => {
    const noteLabel = label + ' note ' + i;
    checkInteger(noteLabel + ' tick', note.tick, 0, Number.MAX_SAFE_INTEGER);
    checkInteger(noteLabel + ' duration', note.duration, 1, Number.MAX_SAFE_INTEGER);
    checkInteger(noteLabel + ' midi', note.midi, 0, MAX_DATA_BYTE);
    checkInteger(noteLabel + ' velocity', note.velocity, 1, MAX_DATA_BYTE);
    events.push(
      { tick: note.tick, priority: PRIORITY.noteOn, bytes: [(NOTE_ON << STATUS_KIND_SHIFT) | channel, note.midi, note.velocity] },
      { tick: note.tick + note.duration, priority: PRIORITY.noteOff, bytes: [(NOTE_OFF << STATUS_KIND_SHIFT) | channel, note.midi, 0] },
    );
  });
  return events;
}

/**
 * Pure function. A complete MTrk chunk from events, with a track name first and an end-of-track event last.
 *
 * @param {string} name - Track name ('' for none)
 * @param {{tick: number, priority: number, bytes: number[]}[]} events - Any order
 * @returns {number[]}
 *
 * @example trackChunk('', []).length // 12
 */
export function trackChunk(name, events) {
  const sorted = events.map((event, order) => ({ ...event, order }))
    .sort((a, b) => a.tick - b.tick || a.priority - b.priority || a.order - b.order);
  const body = name ? [...vlq(0), ...metaEvent(META_TRACK_NAME, [...new TextEncoder().encode(name)])] : [];
  let previousTick = 0;
  for (const event of sorted) {
    body.push(...vlq(event.tick - previousTick), ...event.bytes);
    previousTick = event.tick;
  }
  body.push(...vlq(0), ...metaEvent(META_END_OF_TRACK, []));
  return [...[...TRACK_TAG].map(c => c.charCodeAt(0)), ...bigEndian(body.length, UINT32_BYTES), ...body];
}

/**
 * Pure function. Writes a format 1 Standard MIDI File. The first track holds the title, tempos and time signatures,
 * every following track holds one instrument.
 *
 * @param {object} score
 * @param {number} score.ppq - Ticks per quarter note
 * @param {{tick: number, bpm: number}[]} score.tempos - bpm may be fractional
 * @param {{tick: number, num: number, den: number}[]} score.timeSigs
 * @param {{name?: string, channel: number, program: number, notes: {tick: number, duration: number, midi: number, velocity: number}[]}[]} score.tracks
 *   channel 0-15, program 0-127, duration in ticks, velocity 1-127
 * @param {string} [score.title] - Written as the name of the first track
 * @returns {Uint8Array} the file
 *
 * @example writeMidi({ppq: 480, tempos: [], timeSigs: [], tracks: []}).length // 26
 */
export function writeMidi({ ppq, tempos, timeSigs, tracks, title }) {
  checkInteger('ppq', ppq, 1, MAX_PPQ);
  const meta = [
    ...tempos.map(t => ({ tick: checkInteger('Tempo tick', t.tick, 0, Number.MAX_SAFE_INTEGER), priority: PRIORITY.meta, bytes: tempoEvent(t.bpm) })),
    ...timeSigs.map(t => ({ tick: checkInteger('Time signature tick', t.tick, 0, Number.MAX_SAFE_INTEGER), priority: PRIORITY.meta, bytes: timeSigEvent(t.num, t.den) })),
  ];
  const chunks = [
    trackChunk(title ?? '', meta),
    ...tracks.map((track, i) => trackChunk(track.name ?? '', trackEvents(track, i))),
  ];
  const header = [...[...HEADER_TAG].map(c => c.charCodeAt(0)), ...bigEndian(HEADER_BODY_BYTES, UINT32_BYTES),
    ...bigEndian(FORMAT_SIMULTANEOUS_TRACKS, UINT16_BYTES), ...bigEndian(chunks.length, UINT16_BYTES), ...bigEndian(ppq, UINT16_BYTES)];
  return Uint8Array.from([...header, ...chunks.flat()]);
}

/**
 * A cursor over bytes. Every read checks the bounds and throws a clear Error instead of returning undefined.
 */
class ByteReader {
  /**
   * Command. Creates a reader over bytes[start, end).
   *
   * @param {Uint8Array} bytes
   * @param {number} start
   * @param {number} end
   */
  constructor(bytes, start = 0, end = bytes.length) {
    this.bytes = bytes;
    this.pos = start;
    this.end = end;
  }

  /**
   * Query. True while bytes remain.
   *
   * @returns {boolean}
   */
  hasMore() {
    return this.pos < this.end;
  }

  /**
   * Query. The next byte without consuming it.
   *
   * @returns {number}
   */
  peek() {
    if (!this.hasMore()) throw new Error('Truncated MIDI file: unexpected end at byte ' + this.pos);
    return this.bytes[this.pos];
  }

  /**
   * Command. Reads one byte.
   *
   * @returns {number}
   */
  u8() {
    const value = this.peek();
    this.pos += 1;
    return value;
  }

  /**
   * Command. Reads a big endian unsigned integer.
   *
   * @param {number} byteCount
   * @returns {number}
   */
  uint(byteCount) {
    let value = 0;
    for (let i = 0; i < byteCount; i++) value = value * 256 + this.u8();
    return value;
  }

  /**
   * Command. Reads a variable-length quantity.
   *
   * @returns {number}
   */
  vlq() {
    let value = 0;
    for (let i = 0; i < MAX_VLQ_BYTES; i++) {
      const byte = this.u8();
      value = value * (VLQ_CONTINUE) + (byte & VLQ_PAYLOAD_MASK);
      if (!(byte & VLQ_CONTINUE)) return value;
    }
    throw new Error('Bad MIDI file: variable-length quantity longer than ' + MAX_VLQ_BYTES + ' bytes at byte ' + this.pos);
  }

  /**
   * Command. Reads n bytes.
   *
   * @param {number} n
   * @returns {Uint8Array}
   */
  take(n) {
    if (this.pos + n > this.end) throw new Error('Truncated MIDI file: wanted ' + n + ' bytes at byte ' + this.pos + ' but the chunk ends at ' + this.end);
    const slice = this.bytes.subarray(this.pos, this.pos + n);
    this.pos += n;
    return slice;
  }

  /**
   * Command. Reads a 4 character ASCII tag.
   *
   * @returns {string}
   */
  tag() {
    return String.fromCharCode(...this.take(TAG_BYTES));
  }
}

/**
 * Pure function. Bytes view of a Uint8Array, a typed array view or an ArrayBuffer.
 *
 * @param {Uint8Array | ArrayBuffer | ArrayBufferView} input
 * @returns {Uint8Array}
 *
 * @example toBytes(new Uint8Array([1, 2])).length // 2
 * @example toBytes(new ArrayBuffer(3)).length // 3
 */
export function toBytes(input) {
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  throw new Error('readMidi needs a Uint8Array or an ArrayBuffer, got ' + typeof input);
}

/**
 * Command. Reads and checks the MThd chunk. Moves the reader past it.
 *
 * @param {ByteReader} reader
 * @returns {{format: number, trackCount: number, ppq: number}}
 */
function readHeader(reader) {
  if (reader.end < TAG_BYTES || String.fromCharCode(...reader.bytes.subarray(0, TAG_BYTES)) !== HEADER_TAG) {
    throw new Error('Not a MIDI file: missing ' + HEADER_TAG + ' header');
  }
  reader.tag();
  const length = reader.uint(UINT32_BYTES);
  if (length < HEADER_BODY_BYTES) throw new Error('Bad MIDI file: header chunk is ' + length + ' bytes, needs at least ' + HEADER_BODY_BYTES);
  const format = reader.uint(UINT16_BYTES);
  const trackCount = reader.uint(UINT16_BYTES);
  const division = reader.uint(UINT16_BYTES);
  reader.take(length - HEADER_BODY_BYTES);
  if (division & SMPTE_FLAG) throw new Error('SMPTE time division (frames per second) is not supported, only ticks per quarter note');
  if (division === 0) throw new Error('Bad MIDI file: ticks per quarter note is 0');
  if (format === FORMAT_INDEPENDENT_TRACKS) throw new Error('MIDI format 2 (independent sequences) is not supported, only formats 0 and 1');
  if (format !== FORMAT_SINGLE_TRACK && format !== FORMAT_SIMULTANEOUS_TRACKS) throw new Error('Bad MIDI file: unknown format ' + format);
  return { format, trackCount, ppq: division };
}

/**
 * Pure function. Closes notes: matches note-ons with note-offs per channel and pitch (first on, first off),
 * and ends notes that never got a note-off at endTick.
 *
 * @param {{tick: number, channel: number, midi: number, velocity: number, on: boolean}[]} messages - In file order
 * @param {number} endTick
 * @returns {Map<number, {tick: number, duration: number, midi: number, velocity: number}[]>} channel -> notes sorted by tick, then pitch
 *
 * @example pairNotes([{tick: 0, channel: 0, midi: 60, velocity: 90, on: true}, {tick: 10, channel: 0, midi: 60, velocity: 0, on: false}], 20).get(0) // [{tick: 0, duration: 10, midi: 60, velocity: 90}]
 * @example pairNotes([{tick: 5, channel: 1, midi: 62, velocity: 80, on: true}], 20).get(1) // [{tick: 5, duration: 15, midi: 62, velocity: 80}]
 */
export function pairNotes(messages, endTick) {
  const open = new Map();
  const notes = new Map();
  const finish = (channel, start, tick) => {
    if (!notes.has(channel)) notes.set(channel, []);
    notes.get(channel).push({ tick: start.tick, duration: tick - start.tick, midi: start.midi, velocity: start.velocity });
  };
  for (const message of messages) {
    const key = message.channel * (MAX_DATA_BYTE + 1) + message.midi;
    if (message.on) {
      if (!open.has(key)) open.set(key, []);
      open.get(key).push(message);
    } else if (open.get(key)?.length) {
      finish(message.channel, open.get(key).shift(), message.tick);
    }
  }
  for (const queue of open.values()) {
    for (const start of queue) finish(start.channel, start, Math.max(endTick, start.tick));
  }
  for (const list of notes.values()) list.sort((a, b) => a.tick - b.tick || a.midi - b.midi || a.duration - b.duration);
  return notes;
}

/**
 * Command. Decodes one meta event into the parsed track.
 *
 * @param {object} parsed - The track being built
 * @param {number} tick
 * @param {number} type
 * @param {Uint8Array} data
 * @returns {void}
 */
function readMeta(parsed, tick, type, data) {
  if (type === META_TRACK_NAME && parsed.name === null) {
    parsed.name = new TextDecoder().decode(data);
  } else if (type === META_TEMPO && data.length === TEMPO_BYTES) {
    const microseconds = (data[0] << 16) | (data[1] << 8) | data[2];
    if (microseconds === 0) throw new Error('Bad MIDI file: tempo of 0 microseconds per beat at tick ' + tick);
    parsed.tempos.push({ tick, bpm: Number((MICROSECONDS_PER_MINUTE / microseconds).toFixed(TEMPO_DECIMALS)) });
  } else if (type === META_TIME_SIG && data.length >= 2) {
    parsed.timeSigs.push({ tick, num: data[0], den: 2 ** data[1] });
  } else if (type === META_KEY_SIG && data.length === 2) {
    parsed.keySigs.push({ tick, fifths: (data[0] << 24) >> 24, minor: data[1] === 1 });
  } else if (type === META_END_OF_TRACK) {
    parsed.endTick = tick;
  }
}

/**
 * Command. Parses the events of one MTrk chunk (running status, meta events, system exclusive).
 *
 * @param {ByteReader} reader - Positioned at the first event, ends at the chunk end
 * @returns {{name: string | null, tempos: object[], timeSigs: object[], keySigs: object[], messages: object[], programs: Map<number, {tick: number, program: number}[]>, endTick: number}}
 */
function readTrackEvents(reader) {
  const parsed = { name: null, tempos: [], timeSigs: [], keySigs: [], messages: [], programs: new Map(), endTick: 0 };
  let tick = 0;
  let running = 0;
  while (reader.hasMore()) {
    tick += reader.vlq();
    let status = reader.peek();
    if (status & STATUS_BIT) {
      reader.u8();
    } else if (running) {
      status = running;
    } else {
      throw new Error('Bad MIDI file: data byte without a status byte at byte ' + reader.pos);
    }
    if (status === META) {
      running = 0;
      const type = reader.u8();
      readMeta(parsed, tick, type, reader.take(reader.vlq()));
      if (type === META_END_OF_TRACK) break;
    } else if (status === SYSEX || status === SYSEX_CONTINUE) {
      running = 0;
      reader.take(reader.vlq());
    } else if (status >= SYSTEM_STATUS_START) {
      throw new Error('Unsupported MIDI status byte 0x' + status.toString(16) + ' at byte ' + (reader.pos - 1));
    } else {
      running = status;
      readChannelMessage(parsed, tick, status, reader);
    }
    parsed.endTick = Math.max(parsed.endTick, tick);
  }
  return parsed;
}

/**
 * Command. Reads the data bytes of a channel message and records notes and program changes.
 *
 * @param {object} parsed - The track being built
 * @param {number} tick
 * @param {number} status - Status byte below 0xF0
 * @param {ByteReader} reader
 * @returns {void}
 */
function readChannelMessage(parsed, tick, status, reader) {
  const kind = status >> STATUS_KIND_SHIFT;
  const channel = status & CHANNEL_MASK;
  const oneDataByte = kind === PROGRAM_CHANGE || kind === CHANNEL_PRESSURE;
  const first = reader.u8();
  const second = oneDataByte ? 0 : reader.u8();
  if (kind === NOTE_ON) parsed.messages.push({ tick, channel, midi: first, velocity: second, on: second > 0 });
  else if (kind === NOTE_OFF) parsed.messages.push({ tick, channel, midi: first, velocity: second, on: false });
  else if (kind === PROGRAM_CHANGE) {
    if (!parsed.programs.has(channel)) parsed.programs.set(channel, []);
    parsed.programs.get(channel).push({ tick, program: first });
  }
}

/**
 * Pure function. Chooses the program of a channel: the last program change at or before the first note, else the first change, else 0.
 *
 * @param {{tick: number, program: number}[] | undefined} changes
 * @param {number} firstNoteTick
 * @returns {number}
 *
 * @example chooseProgram([{tick: 0, program: 40}, {tick: 100, program: 41}], 0) // 40
 * @example chooseProgram([{tick: 50, program: 41}], 0) // 41
 * @example chooseProgram(undefined, 0) // 0
 */
export function chooseProgram(changes, firstNoteTick) {
  if (!changes?.length) return 0;
  const before = changes.filter(change => change.tick <= firstNoteTick);
  return (before.length ? before[before.length - 1] : changes[0]).program;
}

/**
 * Pure function. Turns one parsed MTrk chunk into score tracks, one per channel that has notes.
 *
 * @param {object} parsed - Result of readTrackEvents
 * @returns {{name: string, channel: number, program: number, percussion: boolean, notes: object[]}[]}
 */
function chunkToTracks(parsed) {
  const byChannel = pairNotes(parsed.messages, parsed.endTick);
  const channels = [...byChannel.keys()].sort((a, b) => a - b);
  return channels.map(channel => {
    const notes = byChannel.get(channel);
    const base = parsed.name ?? '';
    const name = channels.length === 1 ? base : (base || 'Channel') + ' ' + (channel + 1);
    const percussion = channel === PERCUSSION_CHANNEL;
    return { name, channel, program: percussion ? 0 : chooseProgram(parsed.programs.get(channel), notes[0].tick), percussion, notes };
  });
}

/**
 * Command. Reads a Standard MIDI File (format 0 or 1).
 * Tracks without notes (such as a tempo track) are not returned, but their tempos, time signatures and key signatures are.
 * A track that uses several channels is split into one track per channel. Notes with duration 0 are kept.
 * Overlapping notes of the same pitch and channel are paired first note-on with first note-off (a MIDI file cannot say more).
 *
 * @param {Uint8Array | ArrayBuffer} input
 * @returns {{ppq: number, title: string, tempos: {tick: number, bpm: number}[], timeSigs: {tick: number, num: number, den: number}[], keySigs: {tick: number, fifths: number, minor: boolean}[], tracks: {name: string, channel: number, program: number, percussion: boolean, notes: {tick: number, duration: number, midi: number, velocity: number}[]}[]}}
 *   title is the name of the first track when that track has no notes, else ''
 */
export function readMidi(input) {
  const bytes = toBytes(input);
  const reader = new ByteReader(bytes);
  const { ppq } = readHeader(reader);
  const result = { ppq, title: '', tempos: [], timeSigs: [], keySigs: [], tracks: [] };
  let chunkIndex = 0;
  while (reader.hasMore()) {
    const tag = reader.tag();
    const length = reader.uint(UINT32_BYTES);
    const chunk = new ByteReader(bytes, reader.pos, reader.pos + length);
    if (chunk.end > bytes.length) throw new Error('Truncated MIDI file: a ' + tag + ' chunk claims to end at byte ' + chunk.end + ' but the file has ' + bytes.length + ' bytes');
    reader.pos = chunk.end;
    if (tag !== TRACK_TAG) continue;
    const parsed = readTrackEvents(chunk);
    result.tempos.push(...parsed.tempos);
    result.timeSigs.push(...parsed.timeSigs);
    result.keySigs.push(...parsed.keySigs);
    const tracks = chunkToTracks(parsed);
    if (chunkIndex === 0 && tracks.length === 0) result.title = parsed.name ?? '';
    result.tracks.push(...tracks);
    chunkIndex += 1;
  }
  for (const list of [result.tempos, result.timeSigs, result.keySigs]) list.sort((a, b) => a.tick - b.tick);
  return result;
}
