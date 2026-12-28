// Built-in demo projects (all parametric: change a parameter and the model rebuilds).
import { SB, feat, newProject } from './builder.js';

const X = (id, v) => ({ id, ...v });

function bracket() {
  const p = newProject('Mounting bracket');
  p.params = [
    { name: 'width', expr: '80', note: 'plate width (X)' },
    { name: 'depth', expr: '50', note: 'base depth (Y)' },
    { name: 'thick', expr: '6', note: 'plate thickness' },
    { name: 'height', expr: '45', note: 'wall height (Z)' },
    { name: 'hole_d', expr: '6.5', note: 'mounting hole diameter' },
    { name: 'inset', expr: '11', note: 'hole distance from edges' },
    { name: 'rib_t', expr: '5', note: 'gusset thickness' },
    { name: 'rib_x', expr: '20', note: 'gusset position' },
    { name: 'corner', expr: '6', note: 'corner fillet radius' },
  ];
  const f = p.features;
  // base
  let s = new SB('sk_base', 'Base sketch', { kind: 'std', name: 'XY', offset: '0' });
  let r = s.rect(0, 0, 80, 50);
  s.con('coincident', [r.p[0], 'O']);
  s.dim('distance', [r.l[0]], 'width');
  s.dim('distance', [r.l[3]], 'depth');
  f.push(s.build());
  f.push(feat.extrude('ex_base', 'Base plate', 'sk_base', { dist: 'thick', op: 'new' }));
  // wall on XZ
  s = new SB('sk_wall', 'Wall sketch', { kind: 'std', name: 'XZ', offset: '0' });
  r = s.rect(0, 0, 80, 45);
  s.con('coincident', [r.p[0], 'O']);
  s.dim('distance', [r.l[0]], 'width');
  s.dim('distance', [r.l[3]], 'height');
  f.push(s.build());
  f.push(feat.extrude('ex_wall', 'Back wall', 'sk_wall', { dist: 'thick', reverse: true, op: 'join' }));
  // gusset
  s = new SB('sk_rib', 'Gusset sketch', { kind: 'std', name: 'YZ', offset: 'rib_x' });
  const t = s.poly([[0, 0], [35, 0], [0, 31.5]], true);
  s.con('coincident', [t.p[0], 'O']);
  s.con('horizontal', [t.l[0]]);
  s.con('vertical', [t.l[2]]);
  s.dim('distance', [t.l[0]], 'depth*0.7');
  s.dim('distance', [t.l[2]], 'height*0.7');
  f.push(s.build());
  f.push(feat.extrude('ex_rib', 'Gusset', 'sk_rib', { mode: 'sym', dist: 'rib_t', op: 'join' }));
  f.push(feat.mirror('mi_rib', 'Mirror gusset', 'ex_rib', { plane: 'YZ', offset: 'width/2' }));
  // base holes
  s = new SB('sk_holes', 'Hole sketch', { kind: 'std', name: 'XY', offset: 'thick' });
  const c = s.P(11, 39);
  const hc = s.C(c, 3.25);
  s.dim('diameter', [hc], 'hole_d');
  s.dim('hdist', ['O', c], 'inset');
  s.dim('vdist', ['O', c], 'depth-inset');
  f.push(s.build());
  f.push(feat.extrude('ex_holes', 'Mounting hole', 'sk_holes', { mode: 'through', reverse: true, op: 'cut' }));
  f.push(feat.pattern('pa_holes', 'Hole pattern', 'ex_holes', { kind: 'linear', dir: 'X', count: '2', spacing: 'width-2*inset' }));
  // wall slot
  s = new SB('sk_slot', 'Slot sketch', { kind: 'std', name: 'XZ', offset: '0' });
  const sl = s.slot(28, 28, 52, 28, 4);
  s.dim('hdist', ['O', sl.c1], 'width/2-12');
  s.dim('vdist', ['O', sl.c1], 'height*0.62');
  s.con('horizontal', [sl.c1, sl.c2]);
  s.dim('distance', [sl.c1, sl.c2], '24');
  s.dim('radius', [sl.arcs[0]], '4');
  f.push(s.build());
  f.push(feat.extrude('ex_slot', 'Wall slot', 'sk_slot', { mode: 'through', reverse: true, op: 'cut' }));
  // fillets & chamfers
  f.push(feat.fillet('fi_corner', 'Round plate corners', {
    mode: 'fillet', size: 'corner', target: 'ex_base',
    edges: [{ p: [0, 50, 3], q: [0, 50, 1.5], len: 6 }, { p: [80, 50, 3], q: [80, 50, 1.5], len: 6 }],
  }));
  f.push(feat.fillet('ch_top', 'Chamfer wall top', {
    mode: 'chamfer', size: '2', target: 'ex_base',
    edges: [{ p: [40, 0, 45], q: [20, 0, 45], len: 80 }, { p: [40, 6, 45], q: [20, 6, 45], len: 80 }],
  }));
  return p;
}

function gear() {
  const p = newProject('Involute spur gear');
  p.params = [
    { name: 'module', expr: '2.5', note: 'tooth size (mm)' },
    { name: 'teeth', expr: '24', note: 'number of teeth' },
    { name: 'pressure', expr: '20', note: 'pressure angle (deg)' },
    { name: 'thick', expr: '12', note: 'face width' },
    { name: 'bore', expr: '10', note: 'shaft bore diameter' },
    { name: 'hub_d', expr: '26', note: 'hub diameter' },
    { name: 'rim', expr: '5', note: 'rim width below the teeth' },
    { name: 'web', expr: '4', note: 'web thickness' },
    { name: 'hole_n', expr: '6', note: 'number of lightening holes' },
    { name: 'key_w', expr: '4', note: 'keyway width' },
    { name: 'key_h', expr: '2.5', note: 'keyway depth beyond bore' },
    { name: 'pitch_d', expr: 'module*teeth', note: 'pitch diameter (derived)' },
    { name: 'root_r', expr: 'pitch_d/2-1.25*module', note: 'root radius (derived)' },
    { name: 'hole_r', expr: '(root_r-rim+hub_d/2)/2', note: 'lightening hole circle radius' },
    { name: 'hole_d', expr: '(root_r-rim-hub_d/2)*0.7', note: 'lightening hole diameter' },
  ];
  const f = p.features;
  let s = new SB('sk_gear', 'Gear profile', { kind: 'std', name: 'XY', offset: '0' });
  s.G('O', { module: 'module', teeth: 'teeth', pressure: 'pressure', clearance: '0.25', backlash: '0' });
  const bc = s.C('O', 5);
  s.dim('diameter', [bc], 'bore');
  f.push(s.build());
  f.push(feat.extrude('ex_gear', 'Gear blank', 'sk_gear', { dist: 'thick', op: 'new' }));
  s = new SB('sk_recess', 'Web recess', { kind: 'std', name: 'XY', offset: 'thick' });
  const c1 = s.C('O', 22), c2 = s.C('O', 13);
  s.dim('diameter', [c1], '2*(root_r-rim)');
  s.dim('diameter', [c2], 'hub_d');
  f.push(s.build());
  f.push(feat.extrude('ex_recess', 'Web recess', 'sk_recess', { dist: '(thick-web)/2', reverse: true, op: 'cut' }));
  f.push(feat.mirror('mi_recess', 'Mirror recess', 'ex_recess', { plane: 'XY', offset: 'thick/2' }));
  s = new SB('sk_lh', 'Lightening hole', { kind: 'std', name: 'XY', offset: 'thick' });
  const hp = s.P(17.4, 0);
  const hcir = s.C(hp, 3.1);
  s.con('pointOn', [hp, 'AX']);
  s.dim('hdist', ['O', hp], 'hole_r');
  s.dim('diameter', [hcir], 'hole_d');
  f.push(s.build());
  f.push(feat.extrude('ex_lh', 'Lightening hole', 'sk_lh', { mode: 'through', reverse: true, op: 'cut' }));
  f.push(feat.pattern('pa_lh', 'Hole circular pattern', 'ex_lh', { kind: 'circular', dir: 'Z', count: 'hole_n', angle: '360' }));
  s = new SB('sk_key', 'Keyway', { kind: 'std', name: 'XY', offset: 'thick' });
  const k = s.rect(-2, 0, 2, 7.5);
  s.con('pointOn', [k.p[0], 'AX']);
  s.dim('hdist', ['O', k.p[0]], '-key_w/2');
  s.dim('distance', [k.l[0]], 'key_w');
  s.dim('vdist', [k.p[0], k.p[3]], 'bore/2+key_h');
  f.push(s.build());
  f.push(feat.extrude('ex_key', 'Keyway', 'sk_key', { mode: 'through', reverse: true, op: 'cut' }));
  return p;
}

function enclosure() {
  const p = newProject('Electronics enclosure with lid');
  p.params = [
    { name: 'L', expr: '100', note: 'length (X)' },
    { name: 'W', expr: '64', note: 'width (Y)' },
    { name: 'H', expr: '30', note: 'box height' },
    { name: 'wall', expr: '2.5', note: 'wall thickness' },
    { name: 'corner', expr: '6', note: 'outer corner radius' },
    { name: 'lid_t', expr: '2.5', note: 'lid thickness' },
    { name: 'lip', expr: '1.6', note: 'lid lip thickness' },
    { name: 'boss_d', expr: '7', note: 'screw boss diameter' },
    { name: 'boss_off', expr: '5', note: 'boss distance from outer walls' },
    { name: 'screw_d', expr: '2.6', note: 'screw pilot hole' },
    { name: 'explode', expr: '22', note: 'lid lift (0 = closed)' },
  ];
  const f = p.features;
  const rr = (s, cx, cy, w, h, r, ex) => s.roundRect(cx, cy, w, h, r, { ...ex, center: true });
  let s = new SB('sk_base', 'Outline', { kind: 'std', name: 'XY', offset: '0' });
  rr(s, 0, 0, 100, 64, 6, { r: 'corner', w: 'L-2*corner', h: 'W-2*corner' });
  f.push(s.build());
  f.push(feat.extrude('ex_base', 'Base', 'sk_base', { dist: 'H', op: 'new' }));
  s = new SB('sk_cav', 'Cavity', { kind: 'std', name: 'XY', offset: 'wall' });
  rr(s, 0, 0, 95, 59, 3.5, { r: 'corner-wall', w: 'L-2*corner', h: 'W-2*corner' });
  f.push(s.build());
  f.push(feat.extrude('ex_cav', 'Hollow out', 'sk_cav', { dist: 'H', op: 'cut', target: 'ex_base' }));
  s = new SB('sk_boss', 'Boss', { kind: 'std', name: 'XY', offset: 'wall' });
  let c = s.P(45, 27);
  let ci = s.C(c, 3.5);
  s.dim('diameter', [ci], 'boss_d');
  s.dim('hdist', ['O', c], 'L/2-boss_off');
  s.dim('vdist', ['O', c], 'W/2-boss_off');
  f.push(s.build());
  f.push(feat.extrude('ex_boss', 'Screw boss', 'sk_boss', { dist: 'H-wall-3', op: 'join', target: 'ex_base' }));
  f.push(feat.pattern('pa_boss', 'Boss pattern', 'ex_boss', { kind: 'linear', dir: 'X', count: '2', spacing: '-(L-2*boss_off)', count2: '2', dir2: 'Y', spacing2: '-(W-2*boss_off)' }));
  s = new SB('sk_pilot', 'Pilot hole', { kind: 'std', name: 'XY', offset: 'H-3' });
  c = s.P(45, 27);
  ci = s.C(c, 1.3);
  s.dim('diameter', [ci], 'screw_d');
  s.dim('hdist', ['O', c], 'L/2-boss_off');
  s.dim('vdist', ['O', c], 'W/2-boss_off');
  f.push(s.build());
  f.push(feat.extrude('ex_pilot', 'Pilot hole', 'sk_pilot', { dist: 'H-wall-6', reverse: true, op: 'cut', target: 'ex_base' }));
  f.push(feat.pattern('pa_pilot', 'Pilot pattern', 'ex_pilot', { kind: 'linear', dir: 'X', count: '2', spacing: '-(L-2*boss_off)', count2: '2', dir2: 'Y', spacing2: '-(W-2*boss_off)' }));
  // USB port in front wall
  s = new SB('sk_port', 'Port', { kind: 'std', name: 'XZ', offset: 'W/2' });
  let r = s.rect(-31, 8, -19, 14);
  s.dim('distance', [r.l[0]], '12');
  s.dim('distance', [r.l[3]], '6');
  s.dim('hdist', ['O', r.p[0]], '-L/4-6');
  s.dim('vdist', ['O', r.p[0]], '8');
  f.push(s.build());
  f.push(feat.extrude('ex_port', 'USB port', 'sk_port', { mode: 'sym', dist: 'wall*2+1', op: 'cut', target: 'ex_base' }));
  // vents in side wall
  s = new SB('sk_vent', 'Vent slot', { kind: 'std', name: 'YZ', offset: 'L/2' });
  r = s.rect(-16.5, 8, -13.5, 22);
  s.dim('distance', [r.l[0]], '3');
  s.dim('distance', [r.l[3]], '14');
  s.dim('hdist', ['O', r.p[0]], '-16.5');
  s.dim('vdist', ['O', r.p[0]], '8');
  f.push(s.build());
  f.push(feat.extrude('ex_vent', 'Vent slot', 'sk_vent', { mode: 'sym', dist: 'wall*2+1', op: 'cut', target: 'ex_base' }));
  f.push(feat.pattern('pa_vent', 'Vent pattern', 'ex_vent', { kind: 'linear', dir: 'Y', count: '6', spacing: '6.6' }));
  f.push(feat.fillet('fi_bottom', 'Round bottom edge', { mode: 'fillet', size: '1.2', target: 'ex_base', edges: [{ p: [0, 0, 0], q: [0, 0, 0], len: 317.7 }] }));
  // lid
  s = new SB('sk_lid', 'Lid outline', { kind: 'std', name: 'XY', offset: 'H+explode' });
  rr(s, 0, 0, 100, 64, 6, { r: 'corner', w: 'L-2*corner', h: 'W-2*corner' });
  f.push(s.build());
  f.push(feat.extrude('ex_lid', 'Lid', 'sk_lid', { dist: 'lid_t', op: 'new' }));
  s = new SB('sk_lip', 'Lid lip', { kind: 'std', name: 'XY', offset: 'H+explode' });
  rr(s, 0, 0, 94.6, 58.6, 3.3, { r: 'corner-wall-0.2', w: 'L-2*corner', h: 'W-2*corner' });
  rr(s, 0, 0, 91.4, 55.4, 1.7, { r: 'corner-wall-0.2-lip', w: 'L-2*corner', h: 'W-2*corner' });
  f.push(s.build());
  f.push(feat.extrude('ex_lip', 'Lid lip', 'sk_lip', { dist: '3', reverse: true, op: 'join', target: 'ex_lid' }));
  s = new SB('sk_lh', 'Lid screw hole', { kind: 'std', name: 'XY', offset: 'H+explode' });
  c = s.P(45, 27);
  ci = s.C(c, 1.8);
  s.dim('diameter', [ci], 'screw_d+1');
  s.dim('hdist', ['O', c], 'L/2-boss_off');
  s.dim('vdist', ['O', c], 'W/2-boss_off');
  f.push(s.build());
  f.push(feat.extrude('ex_lh', 'Lid screw hole', 'sk_lh', { dist: 'lid_t+1', op: 'cut', target: 'ex_lid', mode: 'two', dist2: '4' }));
  f.push(feat.pattern('pa_lh', 'Lid hole pattern', 'ex_lh', { kind: 'linear', dir: 'X', count: '2', spacing: '-(L-2*boss_off)', count2: '2', dir2: 'Y', spacing2: '-(W-2*boss_off)' }));
  f.push(feat.fillet('ch_lid', 'Chamfer lid edge', { mode: 'chamfer', size: '1', target: 'ex_lid', edges: [{ p: [0, 0, 54.5], q: [0, 0, 54.5], len: 317.7 }] }));
  return p;
}

function bishop() {
  const p = newProject('Chess bishop (revolved)');
  p.params = [
    { name: 'base_r', expr: '17', note: 'plinth radius' },
    { name: 'plinth_h', expr: '4', note: 'plinth height' },
    { name: 'collar_r', expr: '9.5', note: 'collar radius' },
    { name: 'height', expr: '61', note: 'overall height (body)' },
    { name: 'finial', expr: '3.2', note: 'finial ball radius' },
    { name: 'slit_len', expr: '17', note: 'mitre slit length' },
    { name: 'slit_w', expr: '1.8', note: 'mitre slit width' },
    { name: 'slit_angle', expr: '40', note: 'mitre slit angle' },
  ];
  const f = p.features;
  let s = new SB('sk_prof', 'Profile', { kind: 'std', name: 'XZ', offset: '0' });
  const B = s.P(17, 0), C = s.P(17, 4);
  const s1 = [s.P(14.5, 6), s.P(9, 9), s.P(5.2, 15), s.P(4, 24)];
  const E = s.P(4.6, 32), F = s.P(9.5, 32.8), G = s.P(9.5, 35), H = s.P(4.5, 36.4);
  const s2 = [s.P(8, 40), s.P(9.8, 46), s.P(8.2, 52), s.P(4.2, 57)];
  const J = s.P(0, 61);
  s.L('O', B); s.L(B, C);
  s.S([C, ...s1, E], false);
  s.L(E, F); s.L(F, G); s.L(G, H);
  s.S([H, ...s2, J], false);
  s.L(J, 'O');
  s.con('horizontal', ['O', B]);
  s.dim('hdist', ['O', B], 'base_r');
  s.dim('vdist', [B, C], 'plinth_h');
  s.con('vertical', [B, C]);
  s.con('vertical', [F, G]);
  s.dim('hdist', ['O', F], 'collar_r');
  s.con('pointOn', [J, 'AY']);
  s.dim('vdist', ['O', J], 'height');
  f.push(s.build());
  f.push(feat.revolve('rv_body', 'Revolve body', 'sk_prof', { axis: 'AY', angle: '360', op: 'new' }));
  s = new SB('sk_ball', 'Finial', { kind: 'std', name: 'XZ', offset: '0' });
  const bc = s.P(0, 62.4);
  const bci = s.C(bc, 3.2);
  s.con('pointOn', [bc, 'AY']);
  s.dim('vdist', ['O', bc], 'height+finial*0.45');
  s.dim('radius', [bci], 'finial');
  f.push(s.build());
  f.push(feat.revolve('rv_ball', 'Finial ball', 'sk_ball', { axis: 'AY', op: 'join' }));
  s = new SB('sk_slit', 'Mitre slit', { kind: 'std', name: 'XZ', offset: '0' });
  const a = (40 * Math.PI) / 180, len = 17, w = 1.8;
  const cx = 4.5, cy = 50;
  const ux = Math.cos(a), uy = Math.sin(a), vx = -uy, vy = ux;
  const q = s.poly([
    [cx - (ux * len) / 2 - (vx * w) / 2, cy - (uy * len) / 2 - (vy * w) / 2],
    [cx + (ux * len) / 2 - (vx * w) / 2, cy + (uy * len) / 2 - (vy * w) / 2],
    [cx + (ux * len) / 2 + (vx * w) / 2, cy + (uy * len) / 2 + (vy * w) / 2],
    [cx - (ux * len) / 2 + (vx * w) / 2, cy - (uy * len) / 2 + (vy * w) / 2],
  ], true);
  s.con('perpendicular', [q.l[0], q.l[1]]);
  s.con('perpendicular', [q.l[1], q.l[2]]);
  s.con('perpendicular', [q.l[2], q.l[3]]);
  s.dim('hdist', ['O', q.p[0]], (cx - (ux * len) / 2 - (vx * w) / 2).toFixed(3));
  s.dim('vdist', ['O', q.p[0]], (cy - (uy * len) / 2 - (vy * w) / 2).toFixed(3));
  s.dim('distance', [q.l[0]], 'slit_len');
  s.dim('distance', [q.l[1]], 'slit_w');
  s.dim('angle', ['AX', q.l[0]], 'slit_angle');
  f.push(s.build());
  f.push(feat.extrude('ex_slit', 'Mitre slit', 'sk_slit', { mode: 'sym', dist: '40', op: 'cut' }));
  return p;
}

function flange() {
  const p = newProject('Pipe flange');
  p.params = [
    { name: 'od', expr: '90', note: 'flange outer diameter' },
    { name: 'thick', expr: '12', note: 'flange thickness' },
    { name: 'pipe_od', expr: '42', note: 'neck outer diameter' },
    { name: 'pipe_id', expr: '30', note: 'bore diameter' },
    { name: 'neck_h', expr: '22', note: 'neck height above flange' },
    { name: 'bolts', expr: '6', note: 'bolt count' },
    { name: 'bolt_d', expr: '8.5', note: 'bolt hole diameter' },
    { name: 'pcd', expr: '66', note: 'bolt circle diameter' },
  ];
  const f = p.features;
  let s = new SB('sk_prof', 'Profile', { kind: 'std', name: 'XZ', offset: '0' });
  const pts = [[15, 0], [45, 0], [45, 12], [21, 12], [21, 34], [15, 34]];
  const q = s.poly(pts, true);
  s.dim('hdist', ['O', q.p[0]], 'pipe_id/2');
  s.con('horizontal', [q.l[0]]);
  s.con('pointOn', [q.p[0], 'AX']);
  s.dim('hdist', [q.p[0], q.p[1]], '(od-pipe_id)/2');
  s.con('vertical', [q.l[1]]);
  s.dim('vdist', [q.p[1], q.p[2]], 'thick');
  s.con('horizontal', [q.l[2]]);
  s.dim('hdist', ['O', q.p[3]], 'pipe_od/2');
  s.con('vertical', [q.l[3]]);
  s.dim('vdist', [q.p[3], q.p[4]], 'neck_h');
  s.con('horizontal', [q.l[4]]);
  s.con('vertical', [q.l[5]]);
  f.push(s.build());
  f.push(feat.revolve('rv', 'Revolve flange', 'sk_prof', { axis: 'AY', op: 'new' }));
  s = new SB('sk_bolt', 'Bolt hole', { kind: 'std', name: 'XY', offset: 'thick' });
  const c = s.P(33, 0);
  const ci = s.C(c, 4.25);
  s.con('pointOn', [c, 'AX']);
  s.dim('hdist', ['O', c], 'pcd/2');
  s.dim('diameter', [ci], 'bolt_d');
  f.push(s.build());
  f.push(feat.extrude('ex_bolt', 'Bolt hole', 'sk_bolt', { mode: 'through', reverse: true, op: 'cut' }));
  f.push(feat.pattern('pa_bolt', 'Bolt circle', 'ex_bolt', { kind: 'circular', dir: 'Z', count: 'bolts', angle: '360' }));
  f.push(feat.fillet('fi_neck', 'Neck fillet', { mode: 'fillet', size: '3', target: 'rv', edges: [{ p: [0, 0, 12], q: [0, 0, 12], len: 132 }] }));
  return p;
}

export const DEMOS = [
  { id: 'bracket', title: 'Mounting bracket', blurb: 'L-bracket with gussets, slot, patterned holes, fillets and chamfers.', make: bracket },
  { id: 'gear', title: 'Involute spur gear', blurb: 'Module, teeth, pressure angle drive a true involute outline; web recess, lightening holes, keyway.', make: gear },
  { id: 'enclosure', title: 'Enclosure with lid', blurb: 'Two bodies: hollow box with bosses, port and vents, plus a lip lid. Slide “explode” to 0 to close it.', make: enclosure },
  { id: 'bishop', title: 'Chess bishop', blurb: 'Spline profile revolved about an axis, ball finial, mitre slit cut.', make: bishop },
  { id: 'flange', title: 'Pipe flange', blurb: 'Revolved flange with circular bolt pattern and a neck fillet.', make: flange },
];

export function makeDemo(id) {
  const d = DEMOS.find((x) => x.id === id);
  return d ? d.make() : newProject();
}
void X;
