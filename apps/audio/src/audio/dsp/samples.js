/**
 * Tiny array helper shared by the DSP modules. (Float32Array.from(array, fn) goes through the iterator protocol and
 * is ~50x slower than a plain loop in V8, which matters at 10 million samples.)
 */

/**
 * Pure function (when fn is pure). New Float32Array with out[i] = fn(src[i], i).
 *
 * @param {ArrayLike<number>} src  (N,)
 * @param {(v: number, i: number) => number} fn
 * @returns {Float32Array} (N,)
 *
 * @example mapSamples(new Float32Array([1, 2]), (v, i) => v * 10 + i)  // [10, 21]
 */
export function mapSamples(src, fn) {
    const out = new Float32Array(src.length);
    for (let i = 0; i < src.length; i++) out[i] = fn(src[i], i);
    return out;
}
