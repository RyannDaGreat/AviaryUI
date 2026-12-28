/**
 * Connector geometry. Pure functions.
 */
import {connectionSites} from "./shapes.js";
import {findElement} from "./deck.js";

/**
 * Pure function. The SVG path of a connector between its end points.
 * straight: one segment; elbow: horizontal–vertical–horizontal through the middle x (vertical-first when taller than
 * wide); curved: a cubic with horizontal (or vertical) tangents.
 *
 * @param {{start: {x, y}, end: {x, y}, route: string}} el
 * @returns {string}
 *
 * @example connectorPath({start: {x: 0, y: 0}, end: {x: 10, y: 20}, route: "straight"}) // "M0 0L10 20"
 * @example connectorPath({start: {x: 0, y: 0}, end: {x: 20, y: 10}, route: "elbow"}) // "M0 0H10V10H20"
 */
export function connectorPath(el) {
  const {start: a, end: b} = el;
  const wide = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
  if (el.route === "elbow") {
    if (wide) { const mx = (a.x + b.x) / 2; return `M${a.x} ${a.y}H${mx}V${b.y}H${b.x}`; }
    const my = (a.y + b.y) / 2; return `M${a.x} ${a.y}V${my}H${b.x}V${b.y}`;
  }
  if (el.route === "curved") {
    if (wide) { const mx = (a.x + b.x) / 2; return `M${a.x} ${a.y}C${mx} ${a.y} ${mx} ${b.y} ${b.x} ${b.y}`; }
    const my = (a.y + b.y) / 2; return `M${a.x} ${a.y}C${a.x} ${my} ${b.x} ${my} ${b.x} ${b.y}`;
  }
  return `M${a.x} ${a.y}L${b.x} ${b.y}`;
}

/**
 * Pure function. A connector end moved onto its attached shape's connection site (unchanged when unattached or the
 * shape is gone).
 *
 * @param {{x, y, elementId?: string, site?: number}} end
 * @param {object[]} elements - the slide's elements
 * @returns {{x, y, elementId?: string, site?: number}}
 *
 * @example attachedPoint({x: 0, y: 0}, []) // {x: 0, y: 0}
 */
export function attachedPoint(end, elements) {
  if (!end.elementId) return end;
  const target = findElement(elements, end.elementId);
  if (!target || target.type === "connector") return end;
  const site = connectionSites(target)[end.site ?? 0];
  return site ? {...end, x: site.x, y: site.y} : end;
}

/**
 * Pure function. Every connector of a slide with its attached ends following their shapes. Elements that are not
 * connectors pass through. Use after moving or resizing shapes.
 *
 * @param {object[]} elements
 * @returns {object[]}
 *
 * @example followConnectors([]) // []
 */
export function followConnectors(elements) {
  return elements.map(el => el.type === "connector" ? {...el, start: attachedPoint(el.start, elements), end: attachedPoint(el.end, elements)} : el);
}
