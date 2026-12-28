/*
  Builds a graph document from a short description, for the demo graphs: nodes by type with only the params that differ
  from the defaults, links by name, optional groups and notes. Positions come from the layered layout unless a node gives
  its own `at: [column, row]` in squares.
*/
import {defOf, defaultParams} from "../engine/registry.js";
import {emptyDoc} from "./doc.svelte.js";
import {nodeBox} from "./layout.js";
import {layerLayout} from "./autolayout.js";

const GAP_X_SQUARES = 1.5;     // between layers
const GAP_Y_SQUARES = 0.5;     // between nodes of one layer
const COLUMN_SQUARES = 5.5;     // column pitch of .column(): a 4-square node and 1.5 squares of cables
const FRAME_PAD_SQUARES = 0.5;
const NOTE_SQUARES = {w: 5, h: 2.5};

/**
 * Query. Starts a graph description. Chain `.node`, `.link`, `.group`, `.note`, then `.build(unit)`.
 *
 * @param {string} name - Document name
 * @returns {object} builder
 *
 * @example makeGraph("T").node("a", "perlin", {scale: 4}).node("b", "invert").link("a", "b").build(40).links.length // 1
 */
export function makeGraph(name) {
  const nodes = [], links = [], groups = [], notes = [], columns = [];
  let settings = {};
  const api = {
    /** Command. Adds a node: key (for links), type, params that differ from the defaults, options {at, label}. */
    node(key, type, params = {}, options = {}) { nodes.push({key, type, params, ...options}); return api; },
    /** Command. Links `from` ("key" or "key.port") to `to` ("key" or "key.port"); an unnamed port is the first one that fits. */
    link(from, to) { links.push([from, to]); return api; },
    /** Command. Several links `from -> key.port`: pass {port: "from"} pairs for one target. */
    feed(target, inputs) { for (const [port, from] of Object.entries(inputs)) links.push([from, `${target}.${port}`]); return api; },
    /** Command. Places nodes in a column (x = column * 5.5 squares), stacked top to bottom from y0 (squares), in the order given. */
    column(index, keys, y0 = 0) { columns.push({index, keys, y0}); return api; },
    group(title, keys, color = groups.length) { groups.push({title, keys, color}); return api; },
    note(text, near, offset = [0, -3]) { notes.push({text, near, offset}); return api; },
    settings(values) { settings = values; return api; },
    /** Query. The document, laid out with the given unit (the Aviary square in px). */
    build(unit) {
      const byKey = new Map(nodes.map((node, index) => [node.key, {...node, id: `n${index + 1}`}]));
      const resolveEnd = (text, side) => {
        const [key, port] = text.split(".");
        const node = byKey.get(key);
        if (!node) throw new Error(`Demo "${name}": unknown node "${key}"`);
        const def = defOf(node.type);
        const list = side === "out" ? def.outputs : def.inputs;
        const chosen = port ? list.find(p => p.id === port) : list[0];
        if (!chosen) throw new Error(`Demo "${name}": node "${key}" (${node.type}) has no ${side === "out" ? "output" : "input"} "${port ?? "(first)"}"`);
        return {id: node.id, port: chosen.id};
      };
      const docLinks = links.map(([from, to], index) => {
        const a = resolveEnd(from, "out"), b = resolveEnd(to, "in");
        return {id: `l${index + 1}`, from: a.id, fromPort: a.port, to: b.id, toPort: b.port};
      });
      const list = [...byKey.values()];
      const boxes = new Map(list.map(node => [node.id, nodeBox(defOf(node.type), unit)]));
      const auto = layerLayout(list, docLinks, boxes, {gapX: GAP_X_SQUARES * unit, gapY: GAP_Y_SQUARES * unit, snap: unit / 2});
      const placed = new Map();
      for (const {index, keys, y0} of columns) {
        let y = y0 * unit;
        for (const key of keys) {
          const node = byKey.get(key);
          if (!node) throw new Error(`Demo "${name}": column names unknown node "${key}"`);
          placed.set(node.id, {x: index * COLUMN_SQUARES * unit, y});
          y += boxes.get(node.id).height + GAP_Y_SQUARES * unit;
        }
      }
      const docNodes = list.map(node => {
        const at = placed.get(node.id) ?? (node.at ? {x: node.at[0] * unit, y: node.at[1] * unit} : auto.get(node.id));
        return {id: node.id, type: node.type, x: at.x, y: at.y, params: {...defaultParams(defOf(node.type)), ...node.params}, ...(node.label ? {label: node.label} : {})};
      });
      const rect = ids => {
        const chosen = docNodes.filter(n => ids.includes(n.id));
        const x = Math.min(...chosen.map(n => n.x)), y = Math.min(...chosen.map(n => n.y));
        const right = Math.max(...chosen.map(n => n.x + boxes.get(n.id).width)), bottom = Math.max(...chosen.map(n => n.y + boxes.get(n.id).height));
        return {x, y, w: right - x, h: bottom - y};
      };
      const pad = FRAME_PAD_SQUARES * unit;
      const frames = groups.map((group, index) => {
        const box = rect(group.keys.map(key => byKey.get(key).id));
        return {id: `f${index + 1}`, x: box.x - pad, y: box.y - pad - unit / 2, w: box.w + 2 * pad, h: box.h + 2 * pad + unit / 2, title: group.title, color: group.color};
      });
      const comments = notes.map((note, index) => {
        const box = rect([byKey.get(note.near).id]);
        return {id: `c${index + 1}`, x: box.x + note.offset[0] * unit, y: box.y + note.offset[1] * unit, w: NOTE_SQUARES.w * unit, h: NOTE_SQUARES.h * unit, text: note.text};
      });
      return {...emptyDoc(name), nodes: docNodes, links: docLinks, frames, comments, settings: {...emptyDoc().settings, ...settings}};
    },
  };
  return api;
}
