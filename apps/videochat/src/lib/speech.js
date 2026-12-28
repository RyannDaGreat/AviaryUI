/*
  Who is speaking. A meter reads one audio stream through WebAudio (an AnalyserNode: works on plain http, unlike
  AudioWorklet), and two pure helpers turn its samples into a level and a speaking flag.
*/

const FFT_SIZE = 512;  // samples per reading: about 10 ms at 48 kHz, enough for a level
const SILENCE_BYTE = 128;  // the byte value of zero in getByteTimeDomainData
const BYTE_SCALE = 128;  // one full swing of the byte value
const SPEAK_ON = 0.04;  // level at which a silent person starts to count as speaking (RMS, 0 to 1)
const SPEAK_OFF = 0.02;  // level below which a speaker stops (lower than SPEAK_ON, so the highlight does not flicker)
export const SPEAK_HOLD_MS = 600;  // a speaker keeps the highlight this long after the level drops

/**
 * Pure function. RMS level of unsigned-byte audio samples, 0 (silence) to 1 (full scale).
 *
 * @param {ArrayLike<number>} bytes - samples as from getByteTimeDomainData (128 is silence)
 * @returns {number}
 *
 * @example rms([128, 128, 128]) // 0
 * @example rms([255, 1, 255, 1]) // 0.9921875
 */
export function rms(bytes) {
  if (!bytes.length) return 0;
  let sum = 0;
  for (let i = 0; i < bytes.length; i++) { const v = (bytes[i] - SILENCE_BYTE) / BYTE_SCALE; sum += v * v; }
  return Math.sqrt(sum / bytes.length);
}

/**
 * Pure function. Whether someone is speaking, with hysteresis: it turns on above SPEAK_ON and stays on until the level
 * has been below SPEAK_OFF for SPEAK_HOLD_MS.
 *
 * @param {number} level - current RMS level
 * @param {number} now - milliseconds clock
 * @param {{speaking: boolean, quietSince: number | null}} previous
 * @returns {{speaking: boolean, quietSince: number | null}}
 *
 * @example nextSpeaking(0.1, 0, {speaking: false, quietSince: null}) // {speaking: true, quietSince: null}
 * @example nextSpeaking(0, 100, {speaking: true, quietSince: null}) // {speaking: true, quietSince: 100}
 * @example nextSpeaking(0, 800, {speaking: true, quietSince: 100}) // {speaking: false, quietSince: null}
 */
export function nextSpeaking(level, now, previous) {
  if (level >= SPEAK_ON) return {speaking: true, quietSince: null};
  if (!previous.speaking || level >= SPEAK_OFF) return {speaking: previous.speaking, quietSince: null};
  const quietSince = previous.quietSince ?? now;
  return now - quietSince >= SPEAK_HOLD_MS ? {speaking: false, quietSince: null} : {speaking: true, quietSince};
}

/**
 * Command. Opens a meter on the audio of a stream. Returns null when the stream has no audio track.
 * The audio is not routed to the speakers: only the video element plays it.
 *
 * @param {AudioContext} context
 * @param {MediaStream} stream
 * @returns {{read: () => number, close: () => void} | null} read() gives the current level, 0 to 1
 */
export function openMeter(context, stream) {
  if (!stream.getAudioTracks().length) return null;
  const analyser = context.createAnalyser();
  analyser.fftSize = FFT_SIZE;
  const source = context.createMediaStreamSource(new MediaStream(stream.getAudioTracks()));
  source.connect(analyser);
  const samples = new Uint8Array(analyser.fftSize);
  return {
    read() { analyser.getByteTimeDomainData(samples); return rms(samples); },
    close() { source.disconnect(); analyser.disconnect(); },
  };
}
