// Project file format (.pgaudio): "PGAUDIO1" | u32 header length | header JSON (utf8, padded to 4) | float32 PCM blobs.
import { SRC, addSource, deepCopy, clipEnd } from './project.js';

const MAGIC = 'PGAUDIO1';

export function serializeProject(project, extra = {}) {
  const p = deepCopy(project);
  // used extent per source
  const ext = new Map();
  for (const t of p.tracks) {
    for (const c of t.clips) {
      const e = ext.get(c.srcId) || { lo: Infinity, hi: 0 };
      e.lo = Math.min(e.lo, c.off);
      e.hi = Math.max(e.hi, c.off + c.len);
      ext.set(c.srcId, e);
    }
  }
  const sources = [];
  const blobs = [];
  let offset = 0;
  for (const [id, e] of ext) {
    const s = SRC.get(id);
    if (!s) continue;
    const lo = Math.max(0, e.lo), hi = Math.min(s.length, e.hi);
    const len = Math.max(0, hi - lo);
    sources.push({ id, channels: s.ch.length, length: len, offset });
    for (const ch of s.ch) {
      const view = ch.subarray(lo, lo + len);
      blobs.push(view);
      offset += len * 4;
    }
    for (const t of p.tracks) for (const c of t.clips) if (c.srcId === id) c.off -= lo;
  }
  const header = { format: 'penguin-audio-project', version: 1, project: p, sources, ...extra };
  const hb = new TextEncoder().encode(JSON.stringify(header));
  const pad = (4 - ((8 + 4 + hb.length) % 4)) % 4;
  const pre = new Uint8Array(8 + 4 + hb.length + pad);
  for (let i = 0; i < 8; i++) pre[i] = MAGIC.charCodeAt(i);
  new DataView(pre.buffer).setUint32(8, hb.length + pad, true);
  pre.set(hb, 12);
  for (let i = 0; i < pad; i++) pre[12 + hb.length + i] = 32;
  const parts = [pre];
  for (const b of blobs) parts.push(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
  return new Blob(parts, { type: 'application/octet-stream' });
}

export async function deserializeProject(file) {
  const buf = await file.arrayBuffer();
  const u8 = new Uint8Array(buf);
  let magic = '';
  for (let i = 0; i < 8; i++) magic += String.fromCharCode(u8[i]);
  if (magic !== MAGIC) throw new Error('This is not a Penguin Audio project file.');
  const hlen = new DataView(buf).getUint32(8, true);
  const header = JSON.parse(new TextDecoder().decode(u8.subarray(12, 12 + hlen)));
  if (header.format !== 'penguin-audio-project') throw new Error('Unknown project format.');
  const base = 12 + hlen;
  const idMap = new Map();
  for (const s of header.sources) {
    const ch = [];
    for (let k = 0; k < s.channels; k++) {
      const start = base + s.offset + k * s.length * 4;
      ch.push(new Float32Array(buf.slice(start, start + s.length * 4)));
    }
    const src = addSource(ch, s.length);
    idMap.set(s.id, src.id);
  }
  const project = header.project;
  for (const t of project.tracks) {
    for (const c of t.clips) {
      c.srcId = idMap.get(c.srcId) || c.srcId;
      if (c.off + c.len > (SRC.get(c.srcId)?.length ?? 0)) c.len = Math.max(0, (SRC.get(c.srcId)?.length ?? 0) - c.off);
    }
    t.clips = t.clips.filter((c) => c.len > 0);
  }
  void clipEnd;
  return { project, meta: header };
}
