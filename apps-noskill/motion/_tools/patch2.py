import re

f = 'src/lib/store.svelte.js'
s = open(f).read()

# ---- 1. proper keyframe split with easing subdivision
start = s.index("  const splitKf = (arr, side) => {")
end = s.index("  const newKfL = {}, newKfR = {};")
s = s[:start] + """  const splitKf = (arr, side) => {
    const r = splitKeys(arr, rel);
    return side === 'l' ? r[0] : r[1];
  };
""" + s[end:]

helpers = '''
// ---- keyframe splitting that preserves easing curves ----
function cubicPoint(p, t) {
  // x1,y1,x2,y2 control points of a unit cubic bezier -> point at t
  const mt = 1 - t;
  return [3 * mt * mt * t * p[0] + 3 * mt * t * t * p[2] + t * t * t, 3 * mt * mt * t * p[1] + 3 * mt * t * t * p[3] + t * t * t];
}
function splitBezierEase(p, u0) {
  // find t0 where x(t0) = u0
  let lo = 0, hi = 1;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (cubicPoint(p, m)[0] < u0) lo = m; else hi = m; }
  const t0 = (lo + hi) / 2;
  const P = [[0, 0], [p[0], p[1]], [p[2], p[3]], [1, 1]];
  const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const P01 = lerp2(P[0], P[1], t0), P12 = lerp2(P[1], P[2], t0), P23 = lerp2(P[2], P[3], t0);
  const P012 = lerp2(P01, P12, t0), P123 = lerp2(P12, P23, t0), M = lerp2(P012, P123, t0);
  const r = (n) => Math.round(n * 1000) / 1000;
  const e0 = M[1];
  const left = Math.abs(e0) < 1e-4 || M[0] < 1e-4 ? null : [r(P01[0] / M[0]), r(P01[1] / e0), r(P012[0] / M[0]), r(P012[1] / e0)];
  const right = Math.abs(1 - e0) < 1e-4 || 1 - M[0] < 1e-4 ? null : [r((P123[0] - M[0]) / (1 - M[0])), r((P123[1] - e0) / (1 - e0)), r((P23[0] - M[0]) / (1 - M[0])), r((P23[1] - e0) / (1 - e0))];
  return { e0, left, right };
}
function splitKeys(arr, rel) {
  const eps = 1e-6;
  const before = arr.filter((k) => k.t < rel - eps), after = arr.filter((k) => k.t > rel + eps);
  const exact = arr.find((k) => Math.abs(k.t - rel) <= eps);
  const L = before.map((k) => ({ ...k })), R = after.map((k) => ({ ...k, t: k.t - rel }));
  if (exact) {
    L.push({ ...exact, t: rel });
    R.unshift({ ...exact, t: 0 });
  } else if (before.length && after.length) {
    const a = before[before.length - 1], b = after[0];
    const u0 = (rel - a.t) / (b.t - a.t);
    const name = a.e || 'easeInOut';
    const last = L[L.length - 1];
    const bz = name === 'bezier' ? a.b : BEZIER_PRESETS[name];
    if (name === 'hold') {
      L.push({ t: rel, v: a.v, e: 'linear' });
      R.unshift({ t: 0, v: a.v, e: 'hold' });
    } else if (bz) {
      const sp = splitBezierEase(bz, u0);
      const vb = a.v + (b.v - a.v) * sp.e0;
      if (sp.left) { last.e = 'bezier'; last.b = sp.left; } else { last.e = 'linear'; delete last.b; }
      L.push({ t: rel, v: vb, e: 'linear' });
      R.unshift(sp.right ? { t: 0, v: vb, e: 'bezier', b: sp.right } : { t: 0, v: vb, e: 'linear' });
    } else {
      // function easings (bounce / elastic): bake the two halves into short linear runs
      const N = 8;
      const val = (u) => a.v + (b.v - a.v) * ease(name, u);
      last.e = 'linear'; delete last.b;
      for (let i = 1; i < N; i++) L.push({ t: a.t + ((rel - a.t) * i) / N, v: val((u0 * i) / N), e: 'linear' });
      const vb = val(u0);
      L.push({ t: rel, v: vb, e: 'linear' });
      const bake = [{ t: 0, v: vb, e: 'linear' }];
      for (let i = 1; i < N; i++) bake.push({ t: ((b.t - rel) * i) / N, v: val(u0 + ((1 - u0) * i) / N), e: 'linear' });
      R.unshift(...bake);
    }
  } else if (before.length) {
    R.push({ t: 0, v: before[before.length - 1].v, e: 'linear' });
  } else if (after.length) {
    L.push({ t: 0, v: after[0].v, e: 'linear' });
  }
  return [L, R];
}
'''
s = s.replace("function paramAtArr(arr, t) {", helpers + "\nfunction paramAtArr(arr, t) {", 1)
s = s.replace("import { uid, clamp, deepClone } from './util.js';", "import { uid, clamp, deepClone } from './util.js';\nimport { BEZIER_PRESETS, ease } from './easing.js';", 1)

# ---- 8. silent delete on locked tracks
s = s.replace("""  const ids = new Set(S.selection);
  edit('Delete', (p) => {
    p.clips = p.clips.filter((c) => !ids.has(c.id) || (trackById(c.track) && trackById(c.track).lock));
  });
  S.selection = [];""", """  const ids = new Set(S.selection);
  const locked = S.selection.map(clipById).filter((c) => c && trackById(c.track) && trackById(c.track).lock);
  edit('Delete', (p) => {
    p.clips = p.clips.filter((c) => !ids.has(c.id) || (trackById(c.track) && trackById(c.track).lock));
  });
  S.selection = locked.map((c) => c.id);
  if (locked.length) toast(`${locked.length} clip${locked.length > 1 ? 's' : ''} on locked tracks ${locked.length > 1 ? 'were' : 'was'} not deleted — unlock the track first`, 'warn', 4000);""", 1)
s = s.replace("""  const ids = new Set(S.selection);
  edit('Ripple delete', (p) => {""", """  const ids = new Set(S.selection);
  const lockedN = S.selection.map(clipById).filter((c) => c && trackById(c.track) && trackById(c.track).lock).length;
  if (lockedN) toast(`${lockedN} clip${lockedN > 1 ? 's' : ''} on locked tracks ${lockedN > 1 ? 'were' : 'was'} not deleted — unlock the track first`, 'warn', 4000);
  edit('Ripple delete', (p) => {""", 1)

# ---- 9. paste: playhead advances so repeated pastes do not stack
s = s.replace("""  S.selection = ids;
}

export function detachAudio""", """  S.selection = ids;
  const pasted = S.project.clips.filter((c) => ids.includes(c.id));
  if (pasted.length) S.time = Math.max(...pasted.map(clipEnd));
}

export function detachAudio""", 1)

# project name guard
s = s.replace("""export function updateProjectSettings(patch) {
  edit('Project settings', (p) => { Object.assign(p, patch); });""", """export function updateProjectSettings(patch) {
  if ('name' in patch && !String(patch.name).trim()) patch = { ...patch, name: 'Untitled' };
  edit('Project settings', (p) => { Object.assign(p, patch); });""", 1)
open(f, 'w').write(s)
print('store patched', 'splitKeys' in s)
