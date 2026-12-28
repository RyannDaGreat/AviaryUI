// File IO: File System Access API when present (secure contexts), otherwise download link / file input.

export const hasPicker = () => typeof window.showSaveFilePicker === 'function';

export async function saveBlob(blob, name, desc = 'File', accept = {}) {
  if (hasPicker()) {
    try {
      const handle = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: desc, accept }] });
      const w = await handle.createWritable();
      await w.write(blob);
      await w.close();
      return { ok: true, method: 'picker', name: handle.name };
    } catch (e) {
      if (e && e.name === 'AbortError') return { ok: false, cancelled: true };
      console.warn('Save picker failed, falling back to download:', e);
    }
  }
  return downloadBlob(blob, name);
}

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 4000);
  return { ok: true, method: 'download', name };
}

// Opens a file. Must be called synchronously from a user gesture.
// accept: array of extensions like ['.pfluid'] ; mime for picker: {'application/octet-stream': ['.pfluid']}
export function pickFile(exts, desc = 'File', mimeMap = {}) {
  if (typeof window.showOpenFilePicker === 'function') {
    const p = window.showOpenFilePicker({ types: [{ description: desc, accept: mimeMap }], multiple: false });
    return p.then((hs) => hs[0].getFile()).catch((e) => {
      if (e && e.name === 'AbortError') return null;
      console.warn('Open picker failed, falling back to file input:', e);
      return inputPick(exts);
    });
  }
  return inputPick(exts);
}

function inputPick(exts) {
  return new Promise((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = exts.join(',');
    inp.style.display = 'none';
    inp.setAttribute('data-testid', 'file-input');
    inp.className = 'pf-file-input';
    document.body.appendChild(inp);
    let done = false;
    const finish = (f) => { if (done) return; done = true; inp.remove(); resolve(f); };
    inp.addEventListener('change', () => finish(inp.files && inp.files[0] ? inp.files[0] : null));
    inp.addEventListener('cancel', () => finish(null));
    inp.click();
  });
}

// ---- binary scene container ----
const MAGIC = [0x50, 0x46, 0x4c, 0x44]; // PFLD

async function gzip(bytes) {
  if (typeof CompressionStream === 'undefined') return null;
  const cs = new CompressionStream('gzip');
  const w = cs.writable.getWriter();
  w.write(bytes); w.close();
  return new Uint8Array(await new Response(cs.readable).arrayBuffer());
}
async function gunzip(bytes) {
  if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot decompress scene files (DecompressionStream missing).');
  const ds = new DecompressionStream('gzip');
  const w = ds.writable.getWriter();
  w.write(bytes); w.close();
  return new Uint8Array(await new Response(ds.readable).arrayBuffer());
}

export async function packScene(header, f) {
  const parts = [f.ink, f.glow, f.walls, f.vel];
  header.layout = { dw: f.dw, dh: f.dh, sw: f.sw, sh: f.sh, lens: parts.map((p) => p.length) };
  let total = 0;
  for (const p of parts) total += p.length;
  const payload = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { payload.set(p, o); o += p.length; }
  let body = await gzip(payload);
  const gz = !!body;
  if (!body) body = payload;
  header.gz = gz;
  const hb = new TextEncoder().encode(JSON.stringify(header));
  const out = new Uint8Array(10 + hb.length + body.length);
  out.set(MAGIC, 0);
  out[4] = 1; out[5] = gz ? 1 : 0;
  new DataView(out.buffer).setUint32(6, hb.length, true);
  out.set(hb, 10);
  out.set(body, 10 + hb.length);
  return new Blob([out], { type: 'application/octet-stream' });
}

export async function unpackScene(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  if (buf.length < 12 || MAGIC.some((m, i) => buf[i] !== m)) throw new Error('This is not a Penguin Fluid scene file.');
  if (buf[4] !== 1) throw new Error('Unsupported scene file version.');
  const hl = new DataView(buf.buffer, buf.byteOffset).getUint32(6, true);
  if (hl <= 0 || 10 + hl > buf.length) throw new Error('Scene file is truncated.');
  const header = JSON.parse(new TextDecoder().decode(buf.subarray(10, 10 + hl)));
  let body = buf.subarray(10 + hl);
  if (buf[5] & 1) body = await gunzip(body);
  const L = header.layout;
  if (!L || ![L.dw, L.dh, L.sw, L.sh].every((n) => Number.isInteger(n) && n > 0 && n <= 4096)) throw new Error('Scene file has invalid dimensions.');
  const exp = [L.dw * L.dh * 4, L.dw * L.dh * 4, L.dw * L.dh * 4, L.sw * L.sh * 4];
  if (!L.lens || exp.some((e, i) => e !== L.lens[i]) || exp.reduce((a, b) => a + b, 0) !== body.length) throw new Error('Scene file data is corrupt.');
  let o = 0;
  const take = (n) => { const s = body.slice(o, o + n); o += n; return s; };
  const fields = { dw: L.dw, dh: L.dh, sw: L.sw, sh: L.sh, ink: take(exp[0]), glow: take(exp[1]), walls: take(exp[2]), vel: take(exp[3]) };
  return { header, fields };
}

export const stamp = () => new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
