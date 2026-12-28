/**
 * Module worker that computes spectrograms off the main thread.
 *
 * Create:  new Worker(new URL('./spectrogram.worker.js', import.meta.url), {type: 'module'})
 * Send:    worker.postMessage({id, channel, sampleRate, options}, [channel.buffer])   (channel: Float32Array, transferred)
 * Receive: {id, columns, rows, hop, minFreq, maxFreq, data}  (data: Uint8ClampedArray, transferred; see spectrogram.js)
 *          or {id, error} if the computation threw (the message is the Error's).
 */
import { spectrogram } from './spectrogram.js';

/**
 * Command (posts a message to the page). Computes one spectrogram request and replies with the result or the error.
 *
 * @param {MessageEvent} event  data: {id, channel, sampleRate, options}
 */
self.onmessage = event => {
    const { id, channel, sampleRate, options } = event.data;
    let result;
    try {
        result = spectrogram(channel, sampleRate, options);
    } catch (error) {
        self.postMessage({ id, error: String(error?.message ?? error) }); // reported to the page, which must show it
        throw error; // and still surfaces in the worker's console / onerror
    }
    self.postMessage({ id, ...result }, [result.data.buffer]);
};
