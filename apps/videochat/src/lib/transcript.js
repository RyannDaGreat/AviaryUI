/*
  Chat transcripts: the file format for saving and loading a room's chat. Pure helpers.
  A message is {id, name, text, t} with t in milliseconds since 1970.
*/

export const TRANSCRIPT_FORMAT = 'penguin-call-transcript';
const TRANSCRIPT_VERSION = 1;

/**
 * Pure function. The JSON file text of a transcript.
 *
 * @param {string} room - room name
 * @param {{id: string, name: string, text: string, t: number}[]} messages
 * @param {number} savedAt - milliseconds since 1970
 * @returns {string}
 *
 * @example JSON.parse(transcriptToJson('demo', [{id: 'a', name: 'Pip', text: 'hi', t: 1}], 5)).messages.length // 1
 */
export function transcriptToJson(room, messages, savedAt) {
  const kept = messages.map(({id, name, text, t}) => ({id, name, text, t}));
  return JSON.stringify({format: TRANSCRIPT_FORMAT, version: TRANSCRIPT_VERSION, room, savedAt, messages: kept}, null, 2);
}

/**
 * Pure function. The plain-text file of a transcript: one line per message, "[time] name: text".
 *
 * @param {string} room - room name
 * @param {{name: string, text: string, t: number}[]} messages
 * @param {(t: number) => string} formatTime - how a timestamp reads
 * @returns {string}
 *
 * @example transcriptToText('demo', [{name: 'Pip', text: 'hi', t: 0}], t => '09:00') // "Room: demo\n[09:00] Pip: hi\n"
 */
export function transcriptToText(room, messages, formatTime) {
  return `Room: ${room}\n` + messages.map(({name, text, t}) => `[${formatTime(t)}] ${name}: ${text}\n`).join('');
}

/**
 * Pure function. Messages from the text of a saved transcript. Throws an Error with a plain message when the file is not
 * a Penguin Call transcript, so the caller can show it.
 *
 * @param {string} text - file contents
 * @returns {{room: string, messages: {id: string, name: string, text: string, t: number}[]}}
 *
 * @example parseTranscript('{"format":"penguin-call-transcript","version":1,"room":"r","messages":[{"id":"a","name":"Pip","text":"hi","t":1}]}').messages[0].name // "Pip"
 * @example parseTranscript('not json') // throws Error("This file is not a chat transcript (it is not JSON).")
 */
export function parseTranscript(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('This file is not a chat transcript (it is not JSON).'); }
  if (data?.format !== TRANSCRIPT_FORMAT) throw new Error('This file is not a Penguin Call chat transcript.');
  if (data.version !== TRANSCRIPT_VERSION) throw new Error(`This transcript has version ${data.version}; this app reads version ${TRANSCRIPT_VERSION}.`);
  if (!Array.isArray(data.messages)) throw new Error('This transcript has no message list.');
  const messages = data.messages.map((message, index) => {
    const {id, name, text: body, t} = message ?? {};
    if (typeof name !== 'string' || typeof body !== 'string' || !Number.isFinite(t)) throw new Error(`Message ${index + 1} in this transcript is damaged.`);
    return {id: typeof id === 'string' ? id : `loaded-${index}`, name, text: body, t};
  });
  return {room: typeof data.room === 'string' ? data.room : '', messages};
}
