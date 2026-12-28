// Encoders: WAV (16/24/32f), MP3 (lamejs in a Blob worker), Ogg Opus (WebCodecs, when available).
import lameSrc from 'lamejs/lame.min.js?raw';

export function encodeWav(chans, sr, bits = 16, dither = true) {
  const nch = chans.length;
  const n = chans[0].length;
  const bytes = bits / 8;
  const dataLen = n * nch * bytes;
  const buf = new ArrayBuffer(44 + dataLen);
  const dv = new DataView(buf);
  const wstr = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  wstr(0, 'RIFF'); dv.setUint32(4, 36 + dataLen, true); wstr(8, 'WAVE');
  wstr(12, 'fmt '); dv.setUint32(16, 16, true);
  dv.setUint16(20, bits === 32 ? 3 : 1, true);
  dv.setUint16(22, nch, true);
  dv.setUint32(24, sr, true);
  dv.setUint32(28, sr * nch * bytes, true);
  dv.setUint16(32, nch * bytes, true);
  dv.setUint16(34, bits, true);
  wstr(36, 'data'); dv.setUint32(40, dataLen, true);
  let o = 44;
  let seed = 22222;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < nch; k++) {
      let v = chans[k][i];
      if (v !== v) v = 0;
      if (bits === 32) { dv.setFloat32(o, v, true); o += 4; continue; }
      if (bits === 24) {
        let q = v * 8388607;
        if (dither) q += rnd() - rnd();
        q = Math.max(-8388608, Math.min(8388607, Math.round(q)));
        dv.setUint8(o, q & 255); dv.setUint8(o + 1, (q >> 8) & 255); dv.setUint8(o + 2, (q >> 16) & 255);
        o += 3; continue;
      }
      let q = v * 32767;
      if (dither) q += rnd() - rnd();
      q = Math.max(-32768, Math.min(32767, Math.round(q)));
      dv.setInt16(o, q, true); o += 2;
    }
  }
  return new Blob([buf], { type: 'audio/wav' });
}

// ------------------------------------------------------------ MP3
const workerCode = `
${lameSrc}
self.onmessage = function (e) {
  var d = e.data, nch = d.chans.length, n = d.chans[0].length;
  var enc = new lamejs.Mp3Encoder(nch, d.sr, d.kbps);
  var out = [], BS = 1152 * 8;
  function conv(src, a, b) {
    var o = new Int16Array(b - a);
    for (var i = a; i < b; i++) { var v = src[i] * 32767; o[i - a] = v > 32767 ? 32767 : v < -32768 ? -32768 : v; }
    return o;
  }
  for (var i = 0; i < n; i += BS) {
    var j = Math.min(n, i + BS);
    var l = conv(d.chans[0], i, j);
    var buf = nch > 1 ? enc.encodeBuffer(l, conv(d.chans[1], i, j)) : enc.encodeBuffer(l);
    if (buf.length) out.push(new Uint8Array(buf));
    if (((i / BS) & 15) === 0) self.postMessage({ progress: i / n });
  }
  var end = enc.flush();
  if (end.length) out.push(new Uint8Array(end));
  self.postMessage({ done: true, parts: out.map(function (p) { return p.buffer; }) }, out.map(function (p) { return p.buffer; }));
};
`;

export function mp3RateOk(sr) {
  return [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000].includes(sr);
}

export function encodeMp3(chans, sr, kbps, onProgress) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([workerCode], { type: 'text/javascript' }));
    let w;
    try {
      w = new Worker(url);
    } catch (err) {
      URL.revokeObjectURL(url);
      // Fallback: run on the main thread in slices
      try {
        const lamejs = new Function(lameSrc + ';return lamejs;')();
        const nch = chans.length, n = chans[0].length;
        const enc = new lamejs.Mp3Encoder(nch, sr, kbps);
        const out = [];
        const BS = 1152 * 8;
        const conv = (src, a, b) => { const o = new Int16Array(b - a); for (let i = a; i < b; i++) { const v = src[i] * 32767; o[i - a] = v > 32767 ? 32767 : v < -32768 ? -32768 : v; } return o; };
        let i = 0;
        const step = () => {
          const t0 = performance.now();
          while (i < n && performance.now() - t0 < 30) {
            const j = Math.min(n, i + BS);
            const l = conv(chans[0], i, j);
            const buf = nch > 1 ? enc.encodeBuffer(l, conv(chans[1], i, j)) : enc.encodeBuffer(l);
            if (buf.length) out.push(new Uint8Array(buf));
            i = j;
          }
          onProgress && onProgress(i / n);
          if (i < n) setTimeout(step, 0);
          else { const e = enc.flush(); if (e.length) out.push(new Uint8Array(e)); resolve(new Blob(out, { type: 'audio/mpeg' })); }
        };
        step();
      } catch (e2) { reject(e2); }
      return;
    }
    w.onmessage = (e) => {
      if (e.data.progress != null) onProgress && onProgress(e.data.progress);
      if (e.data.done) {
        w.terminate(); URL.revokeObjectURL(url);
        resolve(new Blob(e.data.parts, { type: 'audio/mpeg' }));
      }
    };
    w.onerror = (e) => { w.terminate(); URL.revokeObjectURL(url); reject(new Error('MP3 encoder failed: ' + (e.message || 'worker error'))); };
    const copies = chans.map((c) => c.slice());
    w.postMessage({ chans: copies, sr, kbps }, copies.map((c) => c.buffer));
  });
}

// ------------------------------------------------------------ Ogg Opus via WebCodecs
export function webCodecsOpusAvailable() {
  return typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined';
}

const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let r = i << 24;
    for (let j = 0; j < 8; j++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1;
    t[i] = r >>> 0;
  }
  return t;
})();
function oggCrc(bytes) {
  let crc = 0;
  for (let i = 0; i < bytes.length; i++) crc = ((crc << 8) ^ crcTable[((crc >>> 24) ^ bytes[i]) & 255]) >>> 0;
  return crc >>> 0;
}

class OggWriter {
  constructor(serial) { this.serial = serial; this.seq = 0; this.pages = []; }
  page(packets, granule, flags) {
    // packets: array of Uint8Array (each complete); lacing
    const lacing = [];
    let dataLen = 0;
    for (const p of packets) {
      let l = p.length;
      while (l >= 255) { lacing.push(255); l -= 255; }
      lacing.push(l);
      dataLen += p.length;
    }
    const out = new Uint8Array(27 + lacing.length + dataLen);
    const dv = new DataView(out.buffer);
    out.set([0x4f, 0x67, 0x67, 0x53], 0);
    out[4] = 0; out[5] = flags;
    dv.setUint32(6, granule >>> 0, true);
    dv.setUint32(10, Math.floor(granule / 4294967296) >>> 0, true);
    dv.setUint32(14, this.serial, true);
    dv.setUint32(18, this.seq++, true);
    dv.setUint32(22, 0, true);
    out[26] = lacing.length;
    out.set(lacing, 27);
    let o = 27 + lacing.length;
    for (const p of packets) { out.set(p, o); o += p.length; }
    dv.setUint32(22, oggCrc(out), true);
    this.pages.push(out);
  }
}

function resampleLinear(ch, from, to) {
  if (from === to) return ch;
  const n = Math.round((ch.length * to) / from);
  const out = new Float32Array(n);
  const r = from / to;
  for (let i = 0; i < n; i++) {
    const p = i * r, i0 = Math.floor(p), f = p - i0;
    out[i] = (ch[i0] || 0) * (1 - f) + (ch[Math.min(ch.length - 1, i0 + 1)] || 0) * f;
  }
  return out;
}

export async function encodeOggOpus(chans, sr, kbps, onProgress) {
  // Opus operates at 48k
  const RATE = 48000;
  const nch = Math.min(2, chans.length);
  const data = [];
  for (let k = 0; k < nch; k++) data.push(resampleLinear(chans[k], sr, RATE));
  const total = data[0].length;
  const packets = [];
  let err = null;
  const enc = new AudioEncoder({
    output: (chunk) => { const b = new Uint8Array(chunk.byteLength); chunk.copyTo(b); packets.push(b); },
    error: (e) => { err = e; },
  });
  enc.configure({ codec: 'opus', sampleRate: RATE, numberOfChannels: nch, bitrate: kbps * 1000 });
  const FR = 960;
  const pre = 312; // typical pre-skip
  for (let i = 0; i < total; i += FR * 25) {
    const n = Math.min(FR * 25, total - i);
    const planar = new Float32Array(n * nch);
    for (let k = 0; k < nch; k++) planar.set(data[k].subarray(i, i + n), k * n);
    const ad = new AudioData({ format: 'f32-planar', sampleRate: RATE, numberOfFrames: n, numberOfChannels: nch, timestamp: Math.round((i / RATE) * 1e6), data: planar });
    enc.encode(ad);
    ad.close();
    if (enc.encodeQueueSize > 50) await new Promise((r) => setTimeout(r, 0));
    onProgress && onProgress(i / total);
    if (err) throw err;
  }
  await enc.flush();
  enc.close();
  if (err) throw err;
  const ow = new OggWriter(0x50454e47);
  const head = new Uint8Array(19);
  head.set([0x4f, 0x70, 0x75, 0x73, 0x48, 0x65, 0x61, 0x64], 0);
  head[8] = 1; head[9] = nch;
  new DataView(head.buffer).setUint16(10, pre, true);
  new DataView(head.buffer).setUint32(12, sr, true);
  new DataView(head.buffer).setUint16(16, 0, true);
  head[18] = 0;
  ow.page([head], 0, 2);
  const vendor = new TextEncoder().encode('Penguin Audio');
  const tags = new Uint8Array(8 + 4 + vendor.length + 4);
  tags.set([0x4f, 0x70, 0x75, 0x73, 0x54, 0x61, 0x67, 0x73], 0);
  new DataView(tags.buffer).setUint32(8, vendor.length, true);
  tags.set(vendor, 12);
  new DataView(tags.buffer).setUint32(12 + vendor.length, 0, true);
  ow.page([tags], 0, 0);
  // audio pages: up to 40 packets per page (20 ms each)
  let granule = pre;
  for (let i = 0; i < packets.length; i += 40) {
    const group = packets.slice(i, i + 40);
    const last = i + 40 >= packets.length;
    granule = Math.min(total + pre, (i + group.length) * FR + pre);
    ow.page(group, last ? total + pre : granule, last ? 4 : 0);
  }
  return new Blob(ow.pages, { type: 'audio/ogg' });
}
