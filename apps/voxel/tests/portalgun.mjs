// Unit checks of the Portal Gun and its portals (no browser): opening placement, the open cells behind an opening, the eye crossing,
// the exact view mapping and the way out (passage), the screen rectangle of a view, the ray limit, the bolt path, the barrel aim and the
// model. Usage: node apps/voxel/tests/portalgun.mjs
import assert from "node:assert/strict";
import * as THREE from "three";
import {makePortal, mapPoint, mapVector, snapCentre, inHole, entersPortal, passage, NEAR_CLEAR, PORTAL_W, PORTAL_H} from "../src/game/portals.js";
import {viewRect, rectNdc} from "../src/game/shaders/portal.js";
import {rayExit, cellExit, PortalGun} from "../src/game/portalgun/gun.js";
import {boltAt} from "../src/game/portalgun/shot.js";
import {aimRotation, portalGunGeometry, PORTAL_GUN_POSE} from "../src/game/portalgun/model.js";

const near = (a, b, eps = 1e-9) => a.every((v, i) => Math.abs(v - b[i]) < eps);

assert.equal(PORTAL_W, 1); assert.equal(PORTAL_H, 2);
assert.equal(snapCentre(4.7, 1), 4.5); assert.equal(snapCentre(4.7, 2), 5); assert.equal(snapCentre(-0.2, 3), -0.5);

// a wall portal facing +z with its centre on the face at z = 0, and one on another wall facing +x
const A = makePortal([0.5, 2, 0], [0, 0, 1], [0, 1, 0]), B = makePortal([10, 6, 4.5], [1, 0, 0], [0, 1, 0]);
assert.equal(inHole(A, 0, 1, -1), true); assert.equal(inHole(A, 0, 2, -1), true);
assert.equal(inHole(A, 1, 1, -1), false); assert.equal(inHole(A, 0, 3, -1), false); assert.equal(inHole(A, 0, 1, -2), false); assert.equal(inHole(A, 0, 1, 0), false);
const F = makePortal([0.5, 5, 1], [0, 1, 0], [0, 0, -1]); // floor portal: two cells deep
assert.equal(inHole(F, 0, 4, 0), true); assert.equal(inHole(F, 0, 3, 0), true); assert.equal(inHole(F, 0, 2, 0), false);

// crossing: through the opening yes, beside it no, moving away no, stopping just short counts (NEAR_CLEAR)
assert.equal(entersPortal(A, [0.5, 2.6, 0.3], [0.5, 2.6, -0.05]), true);
assert.equal(entersPortal(A, [1.5, 2.6, 0.3], [1.5, 2.6, -0.05]), false);
assert.equal(entersPortal(A, [0.5, 2.6, -0.05], [0.5, 2.6, 0.3]), false);
assert.equal(entersPortal(A, [0.5, 2.6, 0.3], [0.5, 2.6, NEAR_CLEAR / 2]), true);
assert.equal(entersPortal(A, [0.5, 2.6, 0.3], [0.5, 2.6, NEAR_CLEAR * 2]), false);

// the mapping is rigid: a point just behind A comes out just in front of B; distances and directions keep
const eye = [0.6, 2.62, -0.01], out = mapPoint(A, B, eye);
assert.ok(near(out, [10.01, 6.62, 4.6], 1e-9), JSON.stringify(out));
assert.ok(near(mapVector(A, B, [0, 0, -1]), B.n));
const p = [0.2, 1.5, 3], q = [0.9, 2.4, 5];
assert.ok(Math.abs(Math.hypot(...p.map((v, i) => v - q[i])) - Math.hypot(...mapPoint(A, B, p).map((v, i) => v - mapPoint(A, B, q)[i]))) < 1e-9);

// the way out: walking on through a wall portal keeps the heading; out of a far portal standing on open ground the feet stay on its bottom edge
const ps = passage(A, makePortal([10.5, 2, 5], [0, 0, -1], [0, 1, 0]), [0.5, 2, 0.01], 1.62, [0, 0, -4], [0, 0, -1]);
assert.ok(near(ps.feet, [10.5, 1, 5 - NEAR_CLEAR], 1e-9) && near(ps.v, [0, 0, -4], 1e-9) && Math.abs(ps.look.yaw) < 1e-9 && ps.look.pitch === 0, JSON.stringify(ps));
const moon = makePortal([3.5, 41, 7.5], [1, 0, 0], [0, 1, 0]), pm = passage(A, moon, [0.5, 1.7, 0.01], 1.62, [0, 0, -4.3], [0, 0, -1]);
assert.ok(Math.abs(pm.feet[1] - 40) < 1e-9 && pm.feet[0] > 3.5 && near(pm.v, [4.3, 0, 0], 1e-9), JSON.stringify(pm));

// the screen rectangle of a portal (the docstring example) and its device coordinates
const cam = new THREE.PerspectiveCamera(90, 1, 0.1, 100); cam.updateMatrixWorld();
const vp = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
assert.deepEqual(viewRect({c: [0, 0, -4], r: [1, 0, 0], u: [0, 1, 0]}, vp, 100, 100), [37, 31, 63, 69]);
assert.equal(viewRect({c: [0, 0, -400], r: [1, 0, 0], u: [0, 1, 0]}, vp, 100, 100), null, "under MIN_VIEW_PIXELS");
assert.deepEqual(viewRect({c: [0, 0, 1], r: [1, 0, 0], u: [0, 1, 0]}, vp, 100, 100), [0, 0, 100, 100], "behind the camera: the whole view");
assert.deepEqual(rectNdc([0, 25, 50, 100], 100, 100), [-1, -0.5, 0, 1]);

// the ray limit and the bolt
assert.equal(rayExit([0, 0, 0], [1, 0, 0], [-5, -5, -5], [10, 5, 5]), 10);
assert.equal(rayExit([20, 0, 0], [1, 0, 0], [-5, -5, -5], [10, 5, 5]), 0);
assert.deepEqual(cellExit([0.5, 0.5, 0.5], [1, 0, 0], [0, 0, 0]), {t: 0.5, axis: 0});
assert.equal(cellExit([0.5, 0.9, 0.5], [0, 0.6, -0.8], [0, 0, 0]).axis, 1);
assert.deepEqual(boltAt([0, 0, 0], [10, 0, 0], 4, 6), {head: [4, 0, 0], tail: [0, 0, 0], done: false});
assert.deepEqual(boltAt([0, 0, 0], [10, 0, 0], 12, 6), {head: [10, 0, 0], tail: [4, 0, 0], done: true});

// the barrel meets the view axis CONVERGE ahead: the turned barrel line passes through (0, 0, -10)
assert.ok(near(aimRotation([0, -0.1, 0], 0.1, 10), [0, 0, 0]));
const [pitch, yaw] = PORTAL_GUN_POSE.rot;
assert.ok(pitch > 0 && yaw > 0, "tipped up and turned in toward the middle");
const g = portalGunGeometry();
assert.ok(g.body.getAttribute("position").count > 300 && g.glow.getAttribute("position").count > 50, "a detailed model");
assert.ok(near(g.muzzle, [0, 0.1, -0.39]));
// portal pedestals (space/pedestals.js): the stamp, the anchors and the snap
import {pedestalCell, siteAnchors, nearestSite, PEDESTAL_HALF, PEDESTAL_RISE} from "../src/game/space/pedestals.js";
assert.deepEqual(pedestalCell(0, 0), [[0, "wall"], [1, "trim"], [2, "glow"]]);
assert.deepEqual(pedestalCell(4, 0), []);
assert.equal(Math.max(...pedestalCell(0, 0).map(c => c[0])), PEDESTAL_RISE, "the dais is PEDESTAL_RISE over the ground");
assert.equal(pedestalCell(3, 3).length, 5);
assert.deepEqual(siteAnchors(7, 2, 3, 2048, 5), siteAnchors(7, 2, 3, 2048, 5), "anchors follow from the seed");
assert.ok(siteAnchors(7, 2, 3, 2048).every(([u, v]) => u > 1024 && u < 2048 && v > 1024 && v < 2048), "anchors stay in their quarter");
assert.equal(nearestSite([{u: 100, v: 100}, {u: 900, v: 900}], 800, 700, 1024).u, 900);
assert.equal(nearestSite([{u: 100, v: 100}], 1000, 1000, 1024), null);
assert.ok(PEDESTAL_HALF === 3);

// far shots (owner msg 250): a shot at ANY body of the belt, from any world of it, opens a far link, and the world it leads to loads
const {TARGETS, fakeSpace, aimAt, gunShot, assertLoads, assertPedestal} = await import("./portal_belt.mjs");
const {cubeWorld} = await import("../src/game/space/worlds.js");
for (const from of TARGETS) {
  const space = fakeSpace(from);
  for (const id of TARGETS.filter(t => t !== from)) {
    const [eye, dir] = aimAt(space, id), seen = space.raycastBodies(eye, dir), aimed = space.raycastBodies(eye, dir, {bodies: [id]});
    assert.ok(seen, `${from}: a ray at ${id} meets some body`); // another body may stand in front of it (the home cube hides the far side of the sky)
    assert.equal(aimed?.body, id, `${from}: a ray at ${id} meets it when only it counts`);
    const {body, link} = gunShot(space, eye, dir, 0.7);
    assert.ok(body && link, `${from}: a shot at ${id} opens a far link`);
    const hitLink = gunShot(space, eye, dir).link, wanted = link.hit.body === id ? link : null;
    if (wanted) { assertLoads(wanted, space.surfaceSpec(wanted.hit), `${from} -> ${id}`); if (cubeWorld(id)) { console.log(`  ${from} -> ${id}: face ${wanted.hit.face}, pedestal ${!!wanted.hit.site}`); if (wanted.hit.site) assertPedestal(wanted, space.surfaceSpec(wanted.hit), `${from} -> ${id}`); } }
    else assertLoads(hitLink, space.surfaceSpec(hitLink.hit), `${from} -> ${id} (in front: ${hitLink.hit.body})`);
    assert.equal(link.world, link.hit.body === "home" ? "home" : link.hit.body, `${from}: the link leads to the world that was hit`);
  }
}
console.log(`far shots: ${TARGETS.length} worlds, every other body of the belt opens a far link and its world loads`);
console.log("portalgun: ok");
