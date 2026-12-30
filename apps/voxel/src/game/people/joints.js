/**
 * Draw calls of a person. A limb is two parts (upper, lower: people/designer.js) so it can bend, but a limb that is straight, and a head with its hat on, are drawn as ONE mesh (the `whole`
 * mesh: both parts' geometry merged, hung from the upper part's node). Only while a joint is bent (the lower node turned) or the hat is hidden are the separate meshes drawn, so a
 * villager costs 6 draw calls at rest, as before the elbows and knees, and up to 10 (11 with the hat shown apart) only while a limb is bent.
 *
 * Glossary: upper/lower = the two parts of a joint (armL/foreL, legL/shinL, head/hat); whole = the merged mesh of both; settle = choose which meshes are drawn.
 */

/** Command. Adds the `whole` mesh of a joint beside the upper part's own mesh, and records the lower part on its upper's node. Called by the builders (mobs.js buildModel, finds/figures.js buildFigure) for every part after its mesh is made.
 * @param {Record<string, object>} parts - nodes built so far, by name @param {object} p - the part row (`wholeGeometry` on an upper part, `lowerOf` on a lower part, whose parent is the upper)
 * @param {object} node - the part's node @param {object} mesh - the part's own mesh @param {object} material - the material of the whole mesh
 * @param {(geometry: object, material: object) => object} makeMesh - makes a mesh (THREE.Mesh: kept as a parameter so this file needs no three.js import)
 */
export function addJointMeshes(parts, p, node, mesh, material, makeMesh) {
  if (p.wholeGeometry) {
    const whole = makeMesh(p.wholeGeometry, material);
    whole.position.copy(mesh.position);
    node.add(whole);
    node.userData.joint = {whole, upper: mesh, lower: null};
  }
  if (p.lowerOf) {
    const joint = parts[p.parent].userData.joint;
    if (!joint) throw new Error(`joints: ${p.name} is the lower part of ${p.parent}, which has no whole mesh`);
    joint.lowerNode = node; joint.lower = mesh;
  }
}

/**
 * Command. Chooses the meshes drawn for every joint of a model: the whole mesh when the lower node is shown and straight, else the upper and lower meshes apart (a hidden lower node shows only the upper).
 * Call it after anything that turns a lower node (elbows, knees) or hides one (the hat): poses.js applyPose and people/handwork.js setFigure do.
 * @param {Record<string, object>} parts - nodes by name
 */
export function settleJoints(parts) {
  for (const node of Object.values(parts)) {
    const joint = node.userData?.joint;
    if (!joint) continue;
    const r = joint.lowerNode.rotation, together = joint.lowerNode.visible && r.x === 0 && r.y === 0 && r.z === 0;
    joint.whole.visible = together; joint.upper.visible = !together; joint.lower.visible = !together;
  }
}

/**
 * Query. How many meshes (draw calls) an object draws: meshes that are visible with every ancestor visible.
 * @param {object} root - a three.js object @returns {number}
 */
export function drawCalls(root) {
  let n = 0;
  const walk = o => { if (!o.visible) return; if (o.isMesh) n++; o.children.forEach(walk); };
  walk(root);
  return n;
}

/** Command. Shows or hides the hat of a model (a review render without it) and settles the head. @param {Record<string, object>} parts @param {boolean} shown */
export function setHat(parts, shown) {
  if (!parts.hat) return;
  parts.hat.visible = shown;
  settleJoints(parts);
}
