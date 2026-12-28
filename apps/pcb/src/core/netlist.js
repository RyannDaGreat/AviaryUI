/**
 * Netlist and electrical rules check (ERC), computed from the schematic.
 * Connection rules (like KiCad): wire ends and vertices, pins and labels at the same point are joined; a wire end, pin or label
 * lying on the middle of another wire is joined to it; wires that merely cross are not. Labels and power symbols with the
 * same name are one net everywhere.
 */
import {symbolById, partPoint, powerGraphics} from "./symbols.js";
import {naturalCompare} from "./model.js";

const key = (x, y) => `${Math.round(x * 100) / 100},${Math.round(y * 100) / 100}`;
const DRIVER_TYPES = new Set(["output", "bidir", "tristate", "passive", "power_out", "open_collector"]);
const CONFLICTS = [["output", "output"], ["output", "power_out"], ["power_out", "power_out"]];

/** Pure function. A union-find with path halving. @example const u = unionFind(); u.union('a', 'b'); u.find('a') === u.find('b') // true */
function unionFind() {
  const parent = new Map();
  const find = a => {
    if (!parent.has(a)) parent.set(a, a);
    while (parent.get(a) !== a) { parent.set(a, parent.get(parent.get(a))); a = parent.get(a); }
    return a;
  };
  return {find, union: (a, b) => { parent.set(find(a), find(b)); }, keys: () => [...parent.keys()]};
}

/**
 * Pure function. Every pin of every part, on the sheet.
 * @param {object} schematic
 * @returns {object[]} [{uid, ref, symbol, num, name, type, x, y, side}]
 * @example sheetPins({parts: [{uid: 'a', ref: 'R1', symbol: 'R', x: 0, y: 0}]}).map(p => [p.num, p.x, p.y]) // [['1', 0, -20], ['2', 0, 20]]
 */
export function sheetPins(schematic) {
  return schematic.parts.flatMap(part => symbolById(part.symbol).pins.map(pin => {
    const [x, y] = partPoint([pin.x, pin.y], part);
    return {uid: part.uid, ref: part.ref, symbol: part.symbol, num: pin.num, name: pin.name, type: pin.type, x, y, side: pin.side};
  }));
}

/**
 * Pure function. Build the netlist from a schematic.
 * @param {object} schematic {parts, wires, labels, powers, noconnects}
 * @returns {{nets: object[], pinNet: Map<string, string>, pointNet: Map<string, string>, junctions: number[][], pins: object[]}}
 *   nets: [{name, auto, pins: [{uid, ref, num, name, type}], labels, powers, names}]; pinNet maps `uid:num` to a net name; pointNet maps "x,y" to a net name.
 * @example buildNetlist({parts: [], wires: [], labels: [], powers: []}).nets // []
 */
export function buildNetlist(schematic) {
  const pins = sheetPins(schematic);
  const uf = unionFind();
  const points = new Map();  // key -> [x, y]
  const note = (x, y) => { const k = key(x, y); points.set(k, [x, y]); uf.find(k); return k; };
  pins.forEach(p => note(p.x, p.y));
  schematic.labels.forEach(l => note(l.x, l.y));
  schematic.powers.forEach(p => note(p.x, p.y));
  (schematic.noconnects ?? []).forEach(n => note(n.x, n.y));
  const segments = [];
  for (const wire of schematic.wires) {
    for (let i = 0; i < wire.pts.length; i++) {
      const k = note(...wire.pts[i]);
      if (i) { uf.union(key(...wire.pts[i - 1]), k); segments.push([wire.pts[i - 1], wire.pts[i]]); }
    }
  }
  const degree = new Map();
  const bump = (k, n) => degree.set(k, (degree.get(k) ?? 0) + n);
  for (const [a, b] of segments) {
    bump(key(...a), 1); bump(key(...b), 1);
    const [x1, x2, y1, y2] = [Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1])];
    for (const [k, [x, y]] of points) {
      const interior = x >= x1 && x <= x2 && y >= y1 && y <= y2 && k !== key(...a) && k !== key(...b) && (a[0] === b[0] ? x === a[0] : y === a[1]);
      if (interior) { uf.union(key(...a), k); bump(k, 2); }
    }
  }
  pins.forEach(p => bump(key(p.x, p.y), 1));
  const junctions = [...degree].filter(([, n]) => n >= 3).map(([k]) => points.get(k)).filter(([x, y]) => segments.some(([a, b]) => onSegment([x, y], a, b)));

  // names: labels and power symbols; same name joins groups everywhere
  const byName = new Map();
  const nameAt = (name, x, y) => { const k = key(x, y); if (!byName.has(name)) byName.set(name, k); else uf.union(byName.get(name), k); };
  schematic.labels.forEach(l => nameAt(l.name, l.x, l.y));
  schematic.powers.forEach(p => nameAt(p.net, p.x, p.y));

  const groups = new Map();
  const group = k => { const r = uf.find(k); if (!groups.has(r)) groups.set(r, {pins: [], labels: new Set(), powers: new Set(), keys: []}); return groups.get(r); };
  for (const k of points.keys()) group(k).keys.push(k);
  pins.forEach(p => group(key(p.x, p.y)).pins.push({uid: p.uid, ref: p.ref, num: p.num, name: p.name, type: p.type}));
  schematic.labels.forEach(l => group(key(l.x, l.y)).labels.add(l.name));
  schematic.powers.forEach(p => group(key(p.x, p.y)).powers.add(p.net));

  const used = new Set();
  const nets = [];
  for (const g of groups.values()) {
    if (!g.pins.length && !g.labels.size && !g.powers.size) continue;
    g.pins.sort((a, b) => naturalCompare(a.ref, b.ref) || naturalCompare(a.num, b.num));
    const names = [...g.powers, ...g.labels];
    let name = names[0], auto = false;
    if (!name) {
      name = `Net-(${g.pins[0].ref}-Pad${g.pins[0].num})`;
      auto = true;
      if (g.keys.length === 1 && g.pins.length === 1) name = `unconnected-(${g.pins[0].ref}-Pad${g.pins[0].num})`;
    }
    while (used.has(name)) name += "_";
    used.add(name);
    nets.push({name, auto, pins: g.pins, labels: [...g.labels], powers: [...g.powers], names, keys: g.keys, unconnected: auto && g.keys.length === 1 && g.pins.length === 1});
  }
  nets.sort((a, b) => naturalCompare(a.name, b.name));
  const pinNet = new Map(), pointNet = new Map();
  for (const net of nets) {
    net.pins.forEach(p => pinNet.set(`${p.uid}:${p.num}`, net.name));
    net.keys.forEach(k => pointNet.set(k, net.name));
  }
  return {nets, pinNet, pointNet, junctions, pins};
}

/** Pure function. Whether a point lies on an axis-aligned segment. @example onSegment([5, 0], [0, 0], [10, 0]) // true */
export function onSegment([x, y], a, b) {
  return x >= Math.min(a[0], b[0]) && x <= Math.max(a[0], b[0]) && y >= Math.min(a[1], b[1]) && y <= Math.max(a[1], b[1]) && (a[0] === b[0] ? x === a[0] : y === a[1]);
}

/**
 * Pure function. Electrical rules check.
 * @param {object} schematic
 * @param {object} [netlist] from buildNetlist (computed when missing)
 * @returns {{severity: 'error'|'warning', code: string, message: string, x?: number, y?: number, net?: string, refs?: string[]}[]}
 * @example runErc({parts: [{uid: 'a', ref: 'R1', symbol: 'R', value: '1k', footprint: 'R_0603', x: 0, y: 0}], wires: [], labels: [], powers: [], noconnects: []}).filter(e => e.code === 'unconnected-pin').length // 2
 */
export function runErc(schematic, netlist = buildNetlist(schematic)) {
  const out = [];
  const flagged = new Set((schematic.noconnects ?? []).map(n => key(n.x, n.y)));
  const push = (severity, code, message, extra = {}) => out.push({severity, code, message, ...extra});
  const pinPos = new Map(netlist.pins.map(p => [`${p.uid}:${p.num}`, p]));

  const seen = new Map();
  for (const part of schematic.parts) {
    if (/\?$/.test(part.ref)) push("error", "not-annotated", `${part.ref} has no number yet (use Annotate)`, {refs: [part.ref], x: part.x, y: part.y});
    else if (seen.has(part.ref)) push("error", "duplicate-ref", `Two parts are called ${part.ref}`, {refs: [part.ref], x: part.x, y: part.y});
    seen.set(part.ref, part);
    const symbol = symbolById(part.symbol);
    if (symbol.pins.length && !part.footprint) push("warning", "no-footprint", `${part.ref} has no footprint`, {refs: [part.ref], x: part.x, y: part.y});
    if (symbol.pins.length && !part.value) push("warning", "no-value", `${part.ref} has no value`, {refs: [part.ref], x: part.x, y: part.y});
  }
  for (const net of netlist.nets) {
    const names = [...new Set(net.names)];
    if (names.length > 1) push("error", "net-names", `Net has two names: ${names.join(" and ")}`, {net: net.name});
    const marked = net.keys.some(k => flagged.has(k));  // a no-connect flag on the pin or on a wire stub leaving it
    if (net.unconnected) {
      const pin = net.pins[0], at = pinPos.get(`${pin.uid}:${pin.num}`);
      if (pin.type !== "nc" && !marked) push("error", "unconnected-pin", `${pin.ref} pin ${pin.num} (${pin.name}) is not connected`, {x: at.x, y: at.y, refs: [pin.ref]});
      continue;
    }
    if (net.pins.length === 1) {
      const pin = net.pins[0], at = pinPos.get(`${pin.uid}:${pin.num}`);
      if (pin.type !== "nc" && !marked) push("warning", "single-pin-net", `Net ${net.name} reaches only ${pin.ref} pin ${pin.num}`, {x: at.x, y: at.y, net: net.name, refs: [pin.ref]});
    }
    const types = net.pins.map(p => p.type);
    for (const [a, b] of CONFLICTS) {
      const hitA = net.pins.filter(p => p.type === a);
      const hitB = a === b ? hitA : net.pins.filter(p => p.type === b);
      if (a === b ? hitA.length > 1 : hitA.length && hitB.length) {
        const first = a === b ? hitA[0] : hitA[0], second = a === b ? hitA[1] : hitB[0], at = pinPos.get(`${first.uid}:${first.num}`);
        push("error", "pin-conflict", `Two outputs drive net ${net.name}: ${first.ref} pin ${first.num} (${a}) and ${second.ref} pin ${second.num} (${b})`, {x: at.x, y: at.y, net: net.name, refs: [first.ref, second.ref]});
      }
    }
    const driven = types.some(t => DRIVER_TYPES.has(t)) || net.powers.length > 0;
    const powerIn = net.pins.filter(p => p.type === "power_in");
    if (powerIn.length && !driven) {
      const at = pinPos.get(`${powerIn[0].uid}:${powerIn[0].num}`);
      push("error", "power-not-driven", `Power pin ${powerIn[0].ref} pin ${powerIn[0].num} (${powerIn[0].name}) has no power source on net ${net.name}`, {x: at.x, y: at.y, net: net.name, refs: [powerIn[0].ref]});
    } else if (!driven && types.includes("input")) {
      const input = net.pins.find(p => p.type === "input"), at = pinPos.get(`${input.uid}:${input.num}`);
      push("warning", "input-not-driven", `Input ${input.ref} pin ${input.num} (${input.name}) is not driven by anything`, {x: at.x, y: at.y, net: net.name, refs: [input.ref]});
    }
  }
  const labelCount = new Map();
  schematic.labels.forEach(l => labelCount.set(l.name, (labelCount.get(l.name) ?? 0) + 1));
  for (const label of schematic.labels) {
    const net = netlist.pointNet.get(key(label.x, label.y));
    const pinsOnNet = netlist.nets.find(n => n.name === net)?.pins.length ?? 0;
    if (labelCount.get(label.name) === 1 && pinsOnNet < 2) push("warning", "lonely-label", `Label ${label.name} is used once and joins nothing`, {x: label.x, y: label.y, net: label.name});
  }
  return out;
}

/**
 * Pure function. Auto-annotation: new designators for parts whose reference ends in "?" (or all parts), numbered by position
 * (left to right, then top to bottom) per prefix, continuing after the highest number in use.
 * @param {object[]} parts schematic parts
 * @param {boolean} [all] renumber every part
 * @returns {Map<string, string>} uid -> new reference (only parts that change)
 * @example annotate([{uid: 'a', ref: 'R?', symbol: 'R', x: 0, y: 0}, {uid: 'b', ref: 'R1', symbol: 'R', x: 10, y: 0}]).get('a') // 'R2'
 * @example annotate([{uid: 'a', ref: 'R?', symbol: 'R', x: 50, y: 0}, {uid: 'b', ref: 'R?', symbol: 'R', x: 10, y: 0}], true).get('b') // 'R1'
 */
export function annotate(parts, all = false) {
  const changes = new Map();
  const prefixOf = part => symbolById(part.symbol).ref;
  const taken = new Map();
  if (!all) for (const p of parts) { const m = /^([A-Za-z]+)(\d+)$/.exec(p.ref); if (m) taken.set(m[1], Math.max(taken.get(m[1]) ?? 0, Number(m[2]))); }
  const todo = parts.filter(p => all || /\?$/.test(p.ref)).sort((a, b) => a.x - b.x || a.y - b.y);
  const ordered = [...todo].sort((a, b) => Math.round(a.x / 100) - Math.round(b.x / 100) || a.y - b.y || a.x - b.x);
  for (const part of ordered) {
    const prefix = prefixOf(part), next = (taken.get(prefix) ?? 0) + 1;
    taken.set(prefix, next);
    changes.set(part.uid, `${prefix}${next}`);
  }
  return changes;
}

/**
 * Pure function. The netlist as text, one block per net (a simple, readable, re-importable format).
 * @param {object} netlist from buildNetlist
 * @param {string} name project name
 * @returns {string}
 * @example exportNetlistText({nets: [{name: 'GND', pins: [{ref: 'R1', num: '2'}]}]}, 'x').includes('net "GND"') // true
 */
export function exportNetlistText(netlist, name) {
  const lines = [`(penguin-netlist "${name}")`];
  for (const net of netlist.nets) lines.push(`net "${net.name}" ${net.pins.map(p => `${p.ref}.${p.num}`).join(" ")}`);
  return lines.join("\n") + "\n";
}

/**
 * Pure function. Parse the text netlist back (also reads the KiCad-style "(net (code) (name) (node (ref R1) (pin 1)))" export).
 * @param {string} text
 * @returns {{name: string, nodes: {ref: string, pin: string}[]}[]}
 * @example parseNetlistText('net "GND" R1.2 C1.2').at(0).nodes.length // 2
 */
export function parseNetlistText(text) {
  if (/\(export\b/.test(text)) {
    return [...text.matchAll(/\(net\s+\(code\s+"?\d+"?\)\s+\(name\s+"?([^")]+)"?\)([\s\S]*?)(?=\(net\s+\(code|\)\s*\)\s*$)/g)].map(m => ({
      name: m[1], nodes: [...m[2].matchAll(/\(node\s+\(ref\s+"?([^")]+)"?\)\s+\(pin\s+"?([^")]+)"?\)/g)].map(n => ({ref: n[1], pin: n[2]})),
    }));
  }
  return text.split("\n").filter(l => l.startsWith("net ")).map(line => {
    const m = /^net "([^"]*)"\s*(.*)$/.exec(line);
    return {name: m[1], nodes: m[2].split(/\s+/).filter(Boolean).map(t => { const i = t.lastIndexOf("."); return {ref: t.slice(0, i), pin: t.slice(i + 1)}; })};
  });
}

export {powerGraphics};
