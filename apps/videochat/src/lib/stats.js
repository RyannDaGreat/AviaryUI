/*
  Connection readouts: how each peer connection is carried, and how much data moved. Pure helpers over WebRTC stats.
*/

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB'];
const BITS_PER_UNIT_STEP = 10;  // binary units: 1 KB = 2^10 B

/**
 * Pure function. How one peer connection is carried, from its WebRTC stats: 'direct' if the nominated candidate pair uses
 * no relay, 'relay' if either end is a TURN relay candidate, 'connecting' if no pair has succeeded yet.
 *
 * @param {Map<string, object>} stats - result of RTCPeerConnection.getStats()
 * @returns {'direct' | 'relay' | 'connecting'}
 *
 * @example connectionKind(new Map([['p', {type: 'candidate-pair', state: 'succeeded', nominated: true, localCandidateId: 'l', remoteCandidateId: 'r'}], ['l', {candidateType: 'srflx'}], ['r', {candidateType: 'relay'}]])) // 'relay'
 * @example connectionKind(new Map([['p', {type: 'candidate-pair', state: 'succeeded', nominated: true, localCandidateId: 'l', remoteCandidateId: 'r'}], ['l', {candidateType: 'host'}], ['r', {candidateType: 'host'}]])) // 'direct'
 * @example connectionKind(new Map()) // 'connecting'
 */
export function connectionKind(stats) {
  const pair = [...stats.values()].find(stat => stat.type === 'candidate-pair' && stat.state === 'succeeded' && stat.nominated);
  if (!pair) return 'connecting';
  const relayed = [pair.localCandidateId, pair.remoteCandidateId].some(id => stats.get(id)?.candidateType === 'relay');
  return relayed ? 'relay' : 'direct';
}

/**
 * Pure function. Bytes moved on a connection (sent plus received), from its transport stats.
 *
 * @param {Map<string, object>} stats - result of RTCPeerConnection.getStats()
 * @returns {number}
 *
 * @example transportBytes(new Map([['t', {type: 'transport', bytesSent: 100, bytesReceived: 50}]])) // 150
 * @example transportBytes(new Map()) // 0
 */
export function transportBytes(stats) {
  let bytes = 0;
  for (const stat of stats.values()) if (stat.type === 'transport') bytes += (stat.bytesSent ?? 0) + (stat.bytesReceived ?? 0);
  return bytes;
}

/**
 * Pure function. Counts repeated labels into "N label" strings, in first-seen order.
 *
 * @param {string[]} labels
 * @returns {string[]}
 *
 * @example summarize(['direct', 'relay', 'direct']) // ['2 direct', '1 relay']
 * @example summarize([]) // []
 */
export function summarize(labels) {
  const counts = new Map();
  for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1);
  return [...counts].map(([label, n]) => `${n} ${label}`);
}

/**
 * Pure function. Human-readable byte count (binary units).
 *
 * @param {number} bytes - non-negative
 * @returns {string}
 *
 * @example formatBytes(0) // "0 B"
 * @example formatBytes(1536) // "1.5 KB"
 * @example formatBytes(2.6e6) // "2.5 MB"
 */
export function formatBytes(bytes) {
  const i = bytes ? Math.min(BYTE_UNITS.length - 1, Math.floor(Math.log2(bytes) / BITS_PER_UNIT_STEP)) : 0;
  return (bytes / 2 ** (BITS_PER_UNIT_STEP * i)).toFixed(i ? 1 : 0) + ' ' + BYTE_UNITS[i];
}

/**
 * Pure function. A clock readout, m:ss or h:mm:ss.
 *
 * @param {number} seconds - non-negative
 * @returns {string}
 *
 * @example formatClock(5) // "0:05"
 * @example formatClock(125) // "2:05"
 * @example formatClock(3725) // "1:02:05"
 */
export function formatClock(seconds) {
  const whole = Math.floor(seconds), h = Math.floor(whole / 3600), m = Math.floor(whole / 60) % 60, s = whole % 60;
  const pad = n => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
