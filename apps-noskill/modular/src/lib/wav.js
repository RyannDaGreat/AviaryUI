// 16-bit stereo PCM WAV encoder (with light TPDF dither).
export function encodeWav(L, R, sr) {
  const n = L.length;
  const buf = new ArrayBuffer(44 + n * 4);
  const v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, n * 4, true);
  let o = 44;
  const q = (x) => {
    const d = (Math.random() - Math.random()) / 32768;
    let s = Math.round((x + d) * 32767);
    return s > 32767 ? 32767 : s < -32768 ? -32768 : s;
  };
  for (let i = 0; i < n; i++) {
    v.setInt16(o, q(L[i]), true); v.setInt16(o + 2, q(R[i]), true);
    o += 4;
  }
  return new Blob([buf], { type: 'audio/wav' });
}
