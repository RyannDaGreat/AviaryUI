/**
 * A linking book as a three.js rig: the boxes of bookmodel.js as meshes, the cover and the two leaves hinged on the spine so the book opens
 * and closes smoothly (cover swings over, pages riffle and settle, a small picture of the Age fades in on the right page with a faint glow).
 * The same rig is the book on a pedestal in the world (bookstand.js) and the book in the hand (hand.js).
 *
 * Units: one unit of the rig is a sixteenth of a block; the rig's origin is the middle of the closed book's footprint on the surface it
 * lies on. Scale the group by 1/16 for a book on a pedestal.
 */
import * as THREE from "three";
import {PARTS, partQuads, bookPose, turnOf, FOOT, PAGE_TOP, PANEL_RECT} from "./bookmodel.js";
import {paintBookAtlas, panelPixels, ATLAS_SIZE} from "./bookart.js";
import {quadArrays, pixelTexture} from "../itemmesh.js";

/** Seconds a book takes to open and to close (closing is quicker). */
export const OPEN_SECONDS = 1.3, CLOSE_SECONDS = 0.8;
/** Seconds one page turn of an open book takes (`flip`). */
export const FLIP_SECONDS = 0.45;
/** Size in texels of the painted picture on the right page. */
const PANEL_W = 24, PANEL_H = 28;
/** The glow plane's size around the panel (units), its strongest opacity and how fast it breathes (radians per second) with how much. */
const GLOW_SIZE = [12, 14], GLOW_OPACITY = 0.34, GLOW_BREATH_RATE = 2.2, GLOW_BREATH = 0.25;
/** Height of the picture above the page, so it does not flicker against it (units). */
const PANEL_LIFT = 0.06;
/** Texels of the glow's soft falloff texture. */
const GLOW_TEXELS = 32;

/** @type {Map<string, THREE.BufferGeometry>} one geometry per part, shared by every rig */
const GEOMETRIES = new Map();
/** @type {Map<string, THREE.DataTexture>} one atlas per book art, shared by every rig of that book */
const ATLASES = new Map();
let glowTexture = null;

/** Query (fills a cache). The geometry of a part: positions relative to the part's own hinge line (turning parts) or to the footprint middle. */
function partGeometry(part) {
  if (GEOMETRIES.has(part.name)) return GEOMETRIES.get(part.name);
  const origin = part.pivot ? [part.pivot[0], part.pivot[1], FOOT[1]] : [FOOT[0], 0, FOOT[1]];
  const a = quadArrays(partQuads(part, origin)), g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(a.position, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(a.uv, 2));
  g.setAttribute("color", new THREE.BufferAttribute(a.color, 3));
  g.setIndex(new THREE.BufferAttribute(a.index, 1));
  g.computeBoundingSphere();
  GEOMETRIES.set(part.name, g);
  return g;
}

/** Query (fills a cache). The atlas texture of a book. */
export function bookAtlas(art) {
  const key = `${art.id}:${art.cover}:${art.trim}`;
  if (!ATLASES.has(key)) ATLASES.set(key, pixelTexture(paintBookAtlas(art), ATLAS_SIZE, ATLAS_SIZE));
  return ATLASES.get(key);
}

/** Query (fills a cache). A soft round falloff, white in the middle and clear at the edge, for the glow. */
function softTexture() {
  if (glowTexture) return glowTexture;
  const px = new Uint8Array(GLOW_TEXELS * GLOW_TEXELS * 4), half = GLOW_TEXELS / 2;
  for (let y = 0; y < GLOW_TEXELS; y++) for (let x = 0; x < GLOW_TEXELS; x++) {
    const d = Math.hypot((x + 0.5 - half) / half, (y + 0.5 - half) / half), a = Math.max(0, 1 - d) ** 2;
    px.set([255, 255, 255, Math.round(255 * a)], (y * GLOW_TEXELS + x) * 4);
  }
  glowTexture = pixelTexture(px, GLOW_TEXELS, GLOW_TEXELS);
  glowTexture.minFilter = glowTexture.magFilter = THREE.LinearFilter;
  return glowTexture;
}

export class BookRig {
  /**
   * @param {{id: string, cover: string, trim: string, look?: object}} art - from bookinfo.js `bookArt`
   */
  constructor(art) {
    this.art = art;
    this.group = new THREE.Group();
    this.open = 0; this.target = 0; this.applied = -1; this.clock = 0;
    /** How fast it opens and closes, as a share of the normal speed (a book on a stand drifts open slowly). */
    this.speed = 1;
    this.body = new THREE.MeshBasicMaterial({map: bookAtlas(art), vertexColors: true});
    this.turning = {}; // group name -> {node, part}
    for (const part of PARTS) {
      const mesh = new THREE.Mesh(partGeometry(part), this.body);
      if (!part.pivot) { mesh.position.set(0, 0, 0); this.group.add(mesh); continue; }
      let t = this.turning[part.group];
      if (!t) { t = this.turning[part.group] = {node: new THREE.Group(), part}; t.node.position.set(part.pivot[0] - FOOT[0], part.pivot[1], 0); this.group.add(t.node); }
      t.node.add(mesh);
    }
    const [x0, z0, x1, z1] = PANEL_RECT, cx = (x0 + x1) / 2 - FOOT[0], cz = (z0 + z1) / 2 - FOOT[1];
    const map = pixelTexture(panelPixels(art, PANEL_W, PANEL_H), PANEL_W, PANEL_H);
    this.panelMat = new THREE.MeshBasicMaterial({map, transparent: true, opacity: 0, depthWrite: false});
    this.panel = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), this.panelMat);
    this.panel.rotation.x = -Math.PI / 2; this.panel.position.set(cx, PAGE_TOP + PANEL_LIFT, cz);
    this.glowMat = new THREE.MeshBasicMaterial({map: softTexture(), color: new THREE.Color(art.trim), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending});
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(...GLOW_SIZE), this.glowMat);
    this.glow.rotation.x = -Math.PI / 2; this.glow.position.set(cx, PAGE_TOP + PANEL_LIFT * 2, cz);
    this.panel.visible = this.glow.visible = false;
    this.group.add(this.panel, this.glow);
    // the leaf that turns when you turn a page of an open book: the upper leaf's box, hinged like it, shown only while it turns (one more mesh, no more geometry)
    const leaf = PARTS.find(part => part.name === "leaf2");
    this.flipNode = new THREE.Group(); this.flipNode.position.set(leaf.pivot[0] - FOOT[0], leaf.pivot[1], 0); this.flipNode.visible = false;
    this.flipNode.add(new THREE.Mesh(partGeometry(leaf), this.body));
    this.group.add(this.flipNode);
    this.flipLeaf = leaf; this.flipShare = 0; this.flipDir = 0;
    /** Tints for the hand: the book is lit by the light round it; the picture and glow shine whatever the light. */
    this.tints = [{mat: this.body, shade: 1}, {mat: this.panelMat, shade: 1, glow: true}];
  }

  /**
   * Command. Turns a page of the open book: a leaf swings over the spine from the right to the left (dir 1, forward) or from the left to the
   * right (dir -1, back). Does nothing unless the book is open all the way.
   */
  flip(dir) {
    if (!this.isOpen) return;
    this.flipDir = dir; this.flipShare = dir > 0 ? 0 : 1; this.flipNode.visible = true;
  }

  /** Command. Asks the book to open (1) or close (0). */
  setTarget(target) { this.target = target; }

  /** Query. Whether the book is open all the way. */
  get isOpen() { return this.open >= 1; }

  /** Query. Whether the book is closed all the way. */
  get isClosed() { return this.open <= 0; }

  /** Command. Dims the book by the light at its place (0..1). The picture and glow keep shining. */
  light(v) { this.body.color.setScalar(v); }

  /** Command. Moves the opening on by `dt` seconds toward the target and poses the parts; does nothing while the book rests. */
  update(dt) {
    this.clock += dt;
    if (this.flipDir) {
      this.flipShare += this.flipDir * dt / FLIP_SECONDS;
      const turn = turnOf(this.flipLeaf, Math.min(1, Math.max(0, this.flipShare)));
      this.flipNode.rotation.z = turn.angle; this.flipNode.position.y = turn.y;
      if (this.flipShare >= 1 || this.flipShare <= 0) { this.flipDir = 0; this.flipNode.visible = false; }
    }
    const rate = this.speed * (this.target > this.open ? 1 / OPEN_SECONDS : 1 / CLOSE_SECONDS);
    this.open = this.target > this.open ? Math.min(this.target, this.open + dt * rate) : Math.max(this.target, this.open - dt * rate);
    if (this.open === this.applied && this.open < 1) return;
    this.applied = this.open;
    const pose = bookPose(this.open);
    for (const [name, {node, part}] of Object.entries(this.turning)) {
      const turn = turnOf(part, pose[name]);
      node.rotation.z = turn.angle; node.position.y = turn.y;
    }
    this.panelMat.opacity = pose.panel;
    this.panel.visible = this.glow.visible = pose.panel > 0;
    this.glowMat.opacity = pose.panel * GLOW_OPACITY * (1 + GLOW_BREATH * Math.sin(this.clock * GLOW_BREATH_RATE));
  }

  /** Command. Puts the opening at `open` (0..1) at once (tests, a book that starts open). */
  jump(open) { this.open = this.target = open; this.applied = -1; this.flipDir = 0; this.flipNode.visible = false; this.update(0); }

  /** Command. Frees what this rig owns (not the shared geometry and atlas). */
  dispose() {
    this.body.dispose(); this.panelMat.map.dispose(); this.panelMat.dispose(); this.panel.geometry.dispose(); this.glowMat.dispose(); this.glow.geometry.dispose();
  }
}
