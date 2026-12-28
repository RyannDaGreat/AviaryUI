// Minimal FLAC writer (verbatim subframes) used only to create test files.
function crc8(bytes) {
  let c = 0;
  for (const b of bytes) { c ^= b; for (let i = 0; i < 8; i++) c = c & 0x80 ? ((c << 1) ^ 0x07) & 0xff : (c << 1) & 0xff; }
  return c;
}
function crc16(bytes) {
  let c = 0;
  for (const b of bytes) { c ^= b << 8; for (let i = 0; i < 8; i++) c = c & 0x8000 ? ((c << 1) ^ 0x8005) & 0xffff : (c << 1) & 0xffff; }
  return c;
}
function utf8Num(n) {
  if (n < 0x80) return [n];
  if (n < 0x800) return [0xc0 | (n >> 6), 0x80 | (n & 63)];
  return [0xe0 | (n >> 12), 0x80 | ((n >> 6) & 63), 0x80 | (n & 63)];
}

export function encodeFlac16(chans, sr) {
  const nch = chans.length, total = chans[0].length, BS = 4096;
  const out = [];
  out.push(Buffer.from('fLaC'));
  const si = Buffer.alloc(38);
  si[0] = 0x80; si[3] = 34; // last-metadata-block, STREAMINFO, length 34
  si.writeUInt16BE(BS, 4); si.writeUInt16BE(BS, 6);
  // min/max frame size left 0 (unknown)
  const v = (BigInt(sr) << 44n) | (BigInt(nch - 1) << 41n) | (15n << 36n) | BigInt(total);
  si.writeBigUInt64BE(v, 14);
  out.push(si);
  let frame = 0;
  for (let pos = 0; pos < total; pos += BS, frame++) {
    const n = Math.min(BS, total - pos);
    const hdr = [0xff, 0xf8];
    const bsCode = n === BS ? 12 : 7; // 7 => 16-bit (blocksize-1) after header
    hdr.push((bsCode << 4) | 9); // 9 = 44.1 kHz
    hdr.push(((nch - 1) << 4) | (4 << 1)); // channel assignment, 16 bits
    hdr.push(...utf8Num(frame));
    if (bsCode === 7) hdr.push(((n - 1) >> 8) & 255, (n - 1) & 255);
    hdr.push(crc8(hdr));
    const body = [];
    for (let c = 0; c < nch; c++) {
      body.push(0x02);
      for (let i = 0; i < n; i++) { const s = chans[c][pos + i] & 0xffff; body.push(s >> 8, s & 255); }
    }
    const frameBytes = Buffer.from([...hdr, ...body]);
    const crc = crc16(frameBytes);
    out.push(frameBytes, Buffer.from([crc >> 8, crc & 255]));
  }
  return Buffer.concat(out);
}
