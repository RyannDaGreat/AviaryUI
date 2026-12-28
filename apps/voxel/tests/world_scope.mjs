// The world scope (src/game/scope.js): what a world adds to the scene is removed and freed when it stops; kept things stay.
import * as THREE from "three";
import {WorldScope, keepAcrossWorlds, texturesOfMaterial} from "../src/game/scope.js";

let failed = 0;
const check = (name, ok) => { console.log(ok ? "ok  " : "FAIL", name); if (!ok) failed++; };
/** Counts the dispose events of a three.js resource. */
const watch = r => { const c = {n: 0}; r.addEventListener("dispose", () => c.n++); return c; };

const scene = new THREE.Scene(), kept = new THREE.DataTexture(new Uint8Array(4), 1, 1), forgotten = [];
const scope = new WorldScope(scene, {keep: () => [kept], forget: o => forgotten.push(o)});
const persistentMesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
scene.add(persistentMesh); // added before any world: not the scope's

// world 1
scope.begin();
const tex = new THREE.DataTexture(new Uint8Array(4), 1, 1), geo = new THREE.BoxGeometry(), mat = new THREE.MeshBasicMaterial({map: tex}), shared = new THREE.MeshBasicMaterial({map: kept});
const [tc, gc, mc, sc, kc] = [tex, geo, mat, shared, kept].map(watch);
const group = new THREE.Group(); group.add(new THREE.Mesh(geo, mat), new THREE.Mesh(new THREE.BoxGeometry(), shared));
scene.add(group);
const empty = new THREE.Group(); scene.add(empty); // an empty group nobody removes: the original leak
const lazy = keepAcrossWorlds(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial())); scene.add(lazy);
const detached = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()), dc = watch(detached.geometry);
scene.add(detached); scene.remove(detached); // a system that removed its object but did not free it
const order = []; scope.own(() => order.push("first")); scope.own(() => order.push("second"));
let ticks = 0; const target = new EventTarget(), listener = () => ticks++; scope.listen(target, "x", listener);
const timer = scope.interval(() => {}, 100000);
check("scene holds the world's objects while it runs", scene.children.length === 4 && group.parent === scene);

scope.end();
check("scene children after the world stops: only what is kept", scene.children.length === 2 && scene.children.includes(persistentMesh) && scene.children.includes(lazy));
check("world objects are removed", group.parent === null && empty.parent === null);
check("geometry, material and the world's own texture are freed", gc.n === 1 && mc.n === 1 && tc.n === 1);
check("a texture on the keep list is not freed", kc.n === 0);
check("the shared material (kept texture) is still freed once: three.js uploads it again on use", sc.n === 1);
check("an object a system removed itself is freed too", dc.n === 1);
check("disposers run last in, first out", order.join() === "second,first");
target.dispatchEvent(new Event("x")); check("listen: the listener is gone", ticks === 0);
check("persistent object and its geometry untouched", persistentMesh.parent === scene && lazy.geometry);
check("the renderer was told to forget every swept object", forgotten.includes(group) && forgotten.includes(empty));
check("the sweep counted what it freed", scope.lastSweep.objects === 3 && scope.lastSweep.disposers === 4 && scope.lastSweep.textures === 1);

// world 2: a second round must not touch world 1's survivors again, and begin() while open ends the old scope
scope.begin(); const g2 = new THREE.Group(); scene.add(g2); scope.begin();
check("begin() on an open scope ends it first", g2.parent === null);
scope.end(); scope.end(); check("end() twice is harmless", scene.children.length === 2);
check("texturesOfMaterial reads shader uniform arrays", texturesOfMaterial(new THREE.ShaderMaterial({uniforms: {a: {value: [tex, kept]}, b: {value: 3}}})).length === 2);

if (failed) { console.log(failed, "FAILED"); process.exit(1); }
console.log("all passed");
