// Involute spur gear outline generator. Returns a closed CCW polygon [[x,y],...] centred on the origin.
const inv = (phi) => Math.tan(phi) - phi;

export function gearGeometry({ module: m = 2, teeth: z = 20, pressure = 20, clearance = 0.25, addendum = 1, backlash = 0 }) {
  z = Math.max(6, Math.round(z));
  const alpha = (pressure * Math.PI) / 180;
  const rp = (m * z) / 2;
  const rb = rp * Math.cos(alpha);
  const ra = rp + addendum * m;
  const rf = Math.max(0.2 * m, rp - (addendum + clearance) * m);
  return { z, alpha, rp, rb, ra, rf, m };
}

export function gearProfile(opts, flankPts = 9) {
  const g = gearGeometry(opts);
  const { z, alpha, rp, rb, ra, rf } = g;
  const bl = (opts.backlash || 0) / (2 * rp); // half tooth angle reduction
  const psi = (r) => {
    const rr = Math.max(r, rb + 1e-9);
    return Math.PI / (2 * z) + inv(alpha) - inv(Math.acos(Math.min(1, rb / rr))) - bl;
  };
  const rs = Math.max(rb, rf);
  const pts = [];
  const pol = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
  for (let i = 0; i < z; i++) {
    const th = (2 * Math.PI * i) / z;
    // root radial segment (if root circle is inside base circle)
    if (rf < rb - 1e-6) pts.push(pol(rf, th - psi(rb)));
    // rising flank
    for (let k = 0; k <= flankPts; k++) {
      const r = rs + ((ra - rs) * k) / flankPts;
      pts.push(pol(r, th - psi(r)));
    }
    // tip arc
    const pa = psi(ra);
    for (let k = 1; k < 3; k++) pts.push(pol(ra, th - pa + (2 * pa * k) / 3));
    // falling flank
    for (let k = flankPts; k >= 0; k--) {
      const r = rs + ((ra - rs) * k) / flankPts;
      pts.push(pol(r, th + psi(r)));
    }
    if (rf < rb - 1e-6) pts.push(pol(rf, th + psi(rb)));
    // root arc to next tooth
    const a0 = th + psi(rs), a1 = th + (2 * Math.PI) / z - psi(rs);
    if (a1 > a0) {
      const n = 3;
      for (let k = 1; k < n; k++) pts.push(pol(rf < rb - 1e-6 ? rf : rs, a0 + ((a1 - a0) * k) / n));
    }
  }
  return pts;
}
