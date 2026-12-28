def sub(path, old, new, count=1):
    s = open(path).read()
    if old not in s:
        raise SystemExit(f'NOT FOUND in {path}: {old[:70]!r}')
    s = s.replace(old, new, count)
    open(path, 'w').write(s)

# ---------- Timeline: ruler scrub listener leak, visible-range ticks, fit zoom ----------
T = 'src/components/Timeline.svelte'
sub(T, """  function rulerDown(e) {
    if (e.button !== 0) return;
    rulerDrag = true;
    e.currentTarget.setPointerCapture(e.pointerId);""", """  function rulerDown(e) {
    if (e.button !== 0) return;
    rulerDrag = true;
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);""")
sub(T, """    const up = () => { rulerDrag = false; S.snapLine = null; e.currentTarget.removeEventListener('pointermove', mv); e.currentTarget.removeEventListener('pointerup', up); };
    e.currentTarget.addEventListener('pointermove', mv);
    e.currentTarget.addEventListener('pointerup', up);""", """    const up = () => { rulerDrag = false; S.snapLine = null; el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
    el.addEventListener('pointermove', mv);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);""")
sub(T, "    S.zoom = clamp((scroller.clientWidth - HEAD - 50) / e, 6, 900);", "    S.zoom = clamp((scroller.clientWidth - HEAD - 50) / e, 6, 200);")
# visible ticks
sub(T, "  let editingTrack = $state(null);", "  let editingTrack = $state(null);\n  let scrollX = $state(0);")
sub(T, "    const ro = new ResizeObserver(() => { viewW = scroller.clientWidth; });", "    const onScroll = () => { scrollX = scroller.scrollLeft; };\n    scroller.addEventListener('scroll', onScroll, { passive: true });\n    const ro = new ResizeObserver(() => { viewW = scroller.clientWidth; });")
sub(T, "    return () => { ro.disconnect(); scroller.removeEventListener('wheel', wheel);", "    return () => { ro.disconnect(); scroller.removeEventListener('scroll', onScroll); scroller.removeEventListener('wheel', wheel);")
sub(T, """    const out = [];
    const n = Math.ceil(total / major);
    const sub = major >= 1 ? (major % 5 === 0 ? 5 : major % 2 === 0 ? 4 : 5) : 5;
    for (let i = 0; i <= n; i++) {""", """    const out = [];
    const t0 = Math.max(0, (scrollX - 200) / zoom), t1 = (scrollX + viewW + 200) / zoom;
    const i0 = Math.max(0, Math.floor(t0 / major)), n = Math.min(Math.ceil(total / major), Math.ceil(t1 / major));
    const sub = major >= 1 ? (major % 5 === 0 ? 5 : major % 2 === 0 ? 4 : 5) : 5;
    for (let i = i0; i <= n; i++) {""")

# ---------- ClipView: fade handles must not cover trim zones ----------
C = 'src/components/ClipView.svelte'
sub(C, 'style="left:{Math.max(0, clip.fadeIn * zoom - 4)}px"', 'style="left:{Math.max(12, clip.fadeIn * zoom - 4)}px"')
sub(C, 'style="right:{Math.max(0, clip.fadeOut * zoom - 4)}px"', 'style="right:{Math.max(12, clip.fadeOut * zoom - 4)}px"')

# ---------- Graph editor: own keys + clamp to parameter bounds ----------
G = 'src/components/GraphEditor.svelte'
sub(G, 'class="gc" tabindex="0"', 'class="gc" data-own-keys tabindex="0"')
sub(G, "import { PARAMS, parseKey, setKeyframe, paramAt } from '../lib/project.js';", "import { PARAMS, parseKey, setKeyframe, paramAt, paramBounds } from '../lib/project.js';")
sub(G, "      if (!ev.shiftKey || true) arr[idx].v = Math.round(yv(my) * 10000) / 10000;", "      arr[idx].v = clampV(Math.round(yv(my) * 10000) / 10000);")
sub(G, "  function pos(e) {", "  function clampV(v) {\n    const b = key ? paramBounds(clip, key) : null;\n    return b ? clamp(v, b[0], b[1]) : v;\n  }\n  function pos(e) {")
sub(G, "      } else k.v = v;\n    }, { coalesce: 'kfval' + key + i });", "      } else k.v = clampV(v);\n    }, { coalesce: 'kfval' + key + i });")
sub(G, "      setKeyframe(c, key, Math.round(t * 1000) / 1000, evalKeyframes(c.kf[key], t));", "      setKeyframe(c, key, Math.round(t * 1000) / 1000, clampV(evalKeyframes(c.kf[key], t)));")

# ---------- project.js: param bounds ----------
P = 'src/lib/project.js'
sub(P, "export function clampParam(key, v) {", """export function paramBounds(clip, key) {
  const f = parseKey(key);
  if (f) {
    const fx = clip.fx.find((x) => x.id === f.fx);
    const pd = fx && EFFECTS[fx.type].params.find((p) => p.k === f.name);
    return pd && pd.type === 'range' ? [pd.min, pd.max] : null;
  }
  const d = PARAMS[key];
  return d ? [d.min, d.max] : null;
}

export function clampParam(key, v) {""")

# ---------- store.setParam: clamp effect params too ----------
S_ = 'src/lib/store.svelte.js'
sub(S_, """    const d = PARAMS[key];
    if (typeof value === 'number' && d && !parseKey(key)) value = clamp(value, d.min, d.max);""", """    if (typeof value === 'number') { const b = paramBounds(c, key); if (b) value = clamp(value, b[0], b[1]); }""")
sub(S_, "kfIndexAt, baseValue, setBaseValue, paramAt, isAnimated, CLIP_COLORS, PARAMS, parseKey,", "kfIndexAt, baseValue, setBaseValue, paramAt, isAnimated, CLIP_COLORS, PARAMS, parseKey, paramBounds,")

# ---------- fileio: validation + friendlier errors ----------
F = 'src/lib/fileio.js'
sub(F, """  const p = createProject({ empty: true, name: raw.name, width: raw.width, height: raw.height, fps: raw.fps, bg: raw.bg });
  Object.assign(p, raw);""", """  const num = (v, lo, hi, d) => (typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  const p = createProject({ empty: true, name: typeof raw.name === 'string' && raw.name.trim() ? raw.name : 'Untitled', bg: typeof raw.bg === 'string' ? raw.bg : '#000000' });
  Object.assign(p, raw);
  p.width = Math.round(num(raw.width, 64, 8192, 1280));
  p.height = Math.round(num(raw.height, 64, 8192, 720));
  p.fps = Math.round(num(raw.fps, 1, 240, 30));
  p.name = typeof raw.name === 'string' && raw.name.trim() ? raw.name : 'Untitled';
  p.bg = /^#[0-9a-f]{6}$/i.test(raw.bg) ? raw.bg : '#000000';
  p.inPoint = typeof raw.inPoint === 'number' && isFinite(raw.inPoint) ? raw.inPoint : null;
  p.outPoint = typeof raw.outPoint === 'number' && isFinite(raw.outPoint) ? raw.outPoint : null;""")
sub(F, "  p.media = raw.media || [];\n  p.markers = raw.markers || [];", "  p.media = Array.isArray(raw.media) ? raw.media : [];\n  p.markers = Array.isArray(raw.markers) ? raw.markers.filter((m) => m && isFinite(m.t)) : [];")
sub(F, """    const json = JSON.parse(new TextDecoder().decode(await file.slice(12, 12 + len).arrayBuffer()));""", """    if (len <= 0 || 12 + len > file.size) throw new Error('This project file is truncated or corrupted (its header is incomplete).');
    let json;
    try { json = JSON.parse(new TextDecoder().decode(await file.slice(12, 12 + len).arrayBuffer())); } catch (e) { throw new Error('This project file is truncated or corrupted (could not read its project data).'); }""")
sub(F, """    for (const b of json.blobs || []) {
      blobs.set(b.id, file.slice(off, off + b.size, b.mime));
      off += b.size;
    }""", """    for (const b of json.blobs || []) {
      if (off + b.size > file.size) { blobs.delete(b.id); continue; }
      blobs.set(b.id, file.slice(off, off + b.size, b.mime));
      off += b.size;
    }""")
sub(F, "  try { j = JSON.parse(text); } catch (e) { throw new Error('This file is not a Penguin Motion project.'); }", "  try { j = JSON.parse(text); } catch (e) { throw new Error('This file is not a Penguin Motion project (it is not valid project data).'); }")

# ---------- Inspector timing clamps ----------
I = 'src/components/Inspector.svelte'
sub(I, """  function setTiming(field, v) {
    if (isNaN(v)) return;
    edit('Edit timing', (p) => {
      const c = p.clips.find((x) => x.id === clip.id);
      if (field === 'start') c.start = Math.max(0, v);
      else if (field === 'dur') c.dur = Math.max(0.05, v);
      else if (field === 'in') c.in = Math.max(0, v);
    }, { coalesce: 't:' + clip.id + field });
  }""", """  function setTiming(field, raw, el) {
    const v = parseFloat(raw);
    if (raw === '' || isNaN(v)) { if (el) el.value = { start: clip.start, dur: clip.dur, in: clip.in }[field].toFixed(2); return; }
    const m = S.project.media.find((x) => x.id === clip.media);
    const limited = m && m.dur && (clip.type === 'video' || clip.type === 'audio');
    edit('Edit timing', (p) => {
      const c = p.clips.find((x) => x.id === clip.id);
      if (field === 'start') c.start = Math.max(0, v);
      else if (field === 'in') c.in = limited ? Math.min(Math.max(0, v), Math.max(0, m.dur - 0.05)) : Math.max(0, v);
      if (field === 'dur' || field === 'in') {
        let d = field === 'dur' ? v : c.dur;
        d = Math.max(0.05, d);
        if (limited) d = Math.min(d, (m.dur - c.in) / (c.speed || 1));
        c.dur = Math.max(0.05, d);
      }
    }, { coalesce: 't:' + clip.id + field });
    if (el) { const cc = S.project.clips.find((x) => x.id === clip.id); if (cc) el.value = { start: cc.start, dur: cc.dur, in: cc.in }[field].toFixed(2); }
  }""")
for fld in ['start', 'dur', 'in']:
    sub(I, f"onchange={{(e) => setTiming('{fld}', +e.target.value)}}", f"onchange={{(e) => setTiming('{fld}', e.target.value, e.target)}}")

# ---------- shortcuts: let sliders keep their arrow keys ----------
K = 'src/lib/shortcuts.js'
sub(K, "  if (S.startScreen) return;", "  if (tag === 'INPUT' && e.target.type === 'range' && (k0(e) || false)) return;\n  if (S.startScreen) return;")
sub(K, "export function handleKey(e) {", "const k0 = (e) => e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End';\n\nexport function handleKey(e) {")

# ---------- engine: let the playhead go beyond the last clip ----------
E = 'src/lib/engine.js'
sub(E, "    S.time = clamp(t, 0, Math.max(endTime(), 0));\n    if (S.playing) this.restartAudioSoon(true);", "    S.time = clamp(t, 0, 3600);\n    if (S.playing) this.restartAudioSoon(true);")
sub(E, "    S.time = clamp(Math.round(S.time * fps) / fps + frames / fps, 0, endTime());", "    S.time = clamp(Math.round(S.time * fps) / fps + frames / fps, 0, Math.max(endTime() + 30, S.time));")
print('ok')
