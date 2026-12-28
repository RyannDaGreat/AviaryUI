/**
 * Danger signposts (agents/plans/bestiary.md, "Danger ratings"): a post with a board in the rating's colour, the zone's name, its rating word
 * and pips. They stand where a road crosses into a zone of another rating (one on each side, each facing the traveller who is about to
 * enter) and at the way in of every rated site. Placement follows from the terrain and the roads and sites the generator reports, so every
 * player sees the same signs. They are scene objects, not blocks: they cannot be broken and cost no chunk rebuild.
 */
import * as THREE from "three";
import {heading} from "../enemies/kit.js";
import {DANGER, MAX_DANGER, zoneAt, sitesAt} from "./zones.js";

/** Road samples this many blocks apart look for a change of rating; a sign stands this far from the road's middle line (past the shoulder). */
const SAMPLE = 4, ROADSIDE = 3.5;
/** Sign size (blocks): post height and width, board width, height and thickness, and how high the board's middle stands. */
const SIGN = {post: 2.4, postW: 0.14, w: 1.7, h: 1, d: 0.08, mid: 1.85};
/** Board texture size (pixels) and its layout: border, name line, rating line, pip size and gap. */
const TEX = {w: 256, h: 152, border: 8, nameY: 52, wordY: 92, nameFont: 30, wordFont: 22, pip: 18, pipGap: 8, pipY: 112};
const WOOD = "#6b4a2b", INK = "#1b1410", PAPER = "#f2e8d0";

/**
 * Query (reads the terrain's regions). The signs of one road: where consecutive samples fall in zones of different ratings, a sign on each
 * side, each facing the traveller coming toward the other zone and naming it.
 *
 * @param {object} gen - the world's terrain
 * @param {Iterable<object>} sites - reported sites (zones.js sitesAt)
 * @param {number[][]} line - the road's points [[x, z], ...] (structures/roads.js route)
 * @returns {Array<{key: string, x: number, z: number, yaw: number, zone: object}>} yaw: the board's face looks along this heading
 */
export function roadSigns(gen, sites, line) {
  const out = [], pts = resample(line, SAMPLE), zones = pts.map(([x, z]) => zoneAt(gen, sites, x, z));
  for (let i = 0; i + 1 < pts.length; i++) {
    const za = zones[i], zb = zones[i + 1];
    if (!za || !zb || za.danger === zb.danger) continue;
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], go = heading(bx - ax, bz - az);
    out.push(roadside(ax, az, go, zb), roadside(bx, bz, go + Math.PI, za));
  }
  return out;
}

/**
 * Pure function. A sign on the right of a traveller at a road point heading `go`, its face toward them, naming `zone`.
 * @example roadside(0, 0, 0, {key: "region:3"}).x // 3.5 (heading 0 is -z, so the right hand is +x)
 */
export function roadside(x, z, go, zone) {
  const sx = x + Math.cos(go) * ROADSIDE, sz = z - Math.sin(go) * ROADSIDE;
  return {key: `road:${Math.round(sx)},${Math.round(sz)}:${zone.key}`, x: sx, z: sz, yaw: go + Math.PI, zone};
}

/**
 * Pure function. Points along a polyline every `step` blocks (the ends included).
 * @example resample([[0, 0], [10, 0]], 4) // [[0, 0], [4, 0], [8, 0], [10, 0]]
 */
export function resample(line, step) {
  const out = [line[0]];
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1], len = Math.hypot(bx - ax, bz - az);
    for (let t = step; t < len; t += step) out.push([ax + (bx - ax) * t / len, az + (bz - az) * t / len]);
    out.push([bx, bz]);
  }
  return out;
}

/**
 * Pure function. The way-in signs of the rated sites within `range` of a point.
 * @param {Iterable<object>} sites - reported sites (zones.js sitesAt), each with its `sign` {x, z, yaw}
 * @returns {Array<{key: string, x: number, z: number, yaw: number, zone: object}>}
 * @example gateSigns([{site: "bandit_camp", name: "Dustjaw Camp", x: 0, z: 0, radius: 20, danger: 4, sign: {x: 3, z: -17, yaw: 0}}], 0, 0, 50)[0].zone.danger // 4
 */
export function gateSigns(sites, x, z, range) {
  return sitesAt(sites, x, z, range).map(s => ({key: `gate:${s.site}:${s.x},${s.z}`, x: s.sign.x, z: s.sign.z, yaw: s.sign.yaw, zone: {name: s.name, danger: s.danger}}));
}

/** Board face materials by zone name and rating (shared by the signs of one zone). */
const faces = new Map();

/** Query (cached). The board face of a zone: name, rating word and pips on a board edged in the rating's colour. */
function boardFace(zone) {
  const key = `${zone.name}|${zone.danger}`;
  if (faces.has(key)) return faces.get(key);
  const c = document.createElement("canvas");
  c.width = TEX.w; c.height = TEX.h;
  const x = c.getContext("2d"), {color, word} = DANGER[zone.danger];
  x.fillStyle = color; x.fillRect(0, 0, TEX.w, TEX.h);
  x.fillStyle = PAPER; x.fillRect(TEX.border, TEX.border, TEX.w - 2 * TEX.border, TEX.h - 2 * TEX.border);
  x.fillStyle = INK; x.textAlign = "center"; x.textBaseline = "alphabetic";
  let size = TEX.nameFont;
  do { x.font = `bold ${size}px sans-serif`; size--; } while (x.measureText(zone.name).width > TEX.w - 4 * TEX.border && size > 1);
  x.fillText(zone.name, TEX.w / 2, TEX.nameY);
  x.font = `bold ${TEX.wordFont}px sans-serif`;
  x.fillText(`${word.toUpperCase()} - DANGER ${zone.danger}`, TEX.w / 2, TEX.wordY);
  const row = MAX_DANGER * TEX.pip + (MAX_DANGER - 1) * TEX.pipGap;
  for (let i = 0; i < MAX_DANGER; i++) {
    const px = (TEX.w - row) / 2 + i * (TEX.pip + TEX.pipGap);
    x.fillStyle = INK; x.fillRect(px, TEX.pipY, TEX.pip, TEX.pip);
    if (i < zone.danger) { x.fillStyle = color; x.fillRect(px + 3, TEX.pipY + 3, TEX.pip - 6, TEX.pip - 6); }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  faces.set(key, new THREE.MeshBasicMaterial({map: tex}));
  return faces.get(key);
}

const postGeo = new THREE.BoxGeometry(SIGN.postW, SIGN.post, SIGN.postW).translate(0, SIGN.post / 2, 0);
const boardGeo = new THREE.BoxGeometry(SIGN.w, SIGN.h, SIGN.d);
const woodMat = new THREE.MeshBasicMaterial({color: WOOD});

/**
 * Command. A sign object for the scene (feet at the group's origin, the board's face toward the group's -z, so rotation.y = the sign's yaw
 * turns the face to look along that heading). Geometry and materials are shared by every sign (the caller removes the group, nothing to free).
 * @returns {THREE.Group}
 */
export function makeSign(s) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(postGeo, woodMat));
  const board = new THREE.Mesh(boardGeo, [woodMat, woodMat, woodMat, woodMat, woodMat, boardFace(s.zone)]);
  board.position.set(0, SIGN.mid, -SIGN.postW);
  g.add(board);
  g.rotation.y = s.yaw;
  return g;
}

/** Command. Sets the brightness of every sign (the boards are unlit: they follow the daylight and the lamp instead). @param {number} k - 0..1 */
export function dimSigns(k) {
  woodMat.color.set(WOOD).multiplyScalar(k);
  for (const f of faces.values()) f.color.setScalar(k);
}
