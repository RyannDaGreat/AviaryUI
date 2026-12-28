// Small in-place radix-2 complex FFT with cached twiddles.
// createFFT(n) -> { n, forward(re, im), inverse(re, im) }
// inverse() is scaled by 1/n so inverse(forward(x)) === x.

const cache = new Map();

export function createFFT(n) {
  if (cache.has(n)) return cache.get(n);
  if (n < 2 || (n & (n - 1)) !== 0) throw new Error('FFT size must be a power of two');
  const levels = Math.log2(n) | 0;
  const cos = new Float32Array(n / 2);
  const sin = new Float32Array(n / 2);
  for (let i = 0; i < n / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / n);
    sin[i] = Math.sin((2 * Math.PI * i) / n);
  }
  const rev = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let b = 0; b < levels; b++) r |= ((i >>> b) & 1) << (levels - 1 - b);
    rev[i] = r;
  }
  function transform(re, im, sign) {
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (j > i) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >>> 1;
      const step = n / size;
      for (let i = 0; i < n; i += size) {
        for (let j = i, k = 0; j < i + half; j++, k += step) {
          const l = j + half;
          const wr = cos[k];
          const wi = sign * sin[k];
          const tre = re[l] * wr + im[l] * wi;
          const tim = -re[l] * wi + im[l] * wr;
          re[l] = re[j] - tre;
          im[l] = im[j] - tim;
          re[j] += tre;
          im[j] += tim;
        }
      }
    }
  }
  const fft = {
    n,
    forward(re, im) { transform(re, im, 1); },
    inverse(re, im) {
      transform(re, im, -1);
      const s = 1 / n;
      for (let i = 0; i < n; i++) { re[i] *= s; im[i] *= s; }
    },
  };
  cache.set(n, fft);
  return fft;
}

export function hann(n) {
  const w = new Float32Array(n);
  for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
  return w;
}
