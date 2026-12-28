/**
 * GLSL for surface detail (the Graphics setting of that name, textures/relief.js): the helpers that turn the slope of a texel into a
 * lighting normal. Included by the chunk fragment shader only while the SURFACE_DETAIL define is on. Needs `vRel` (chunk varying).
 *
 * The chunk shader keeps the face normal for shadows, the skylight gate and glass, and swaps the shading normal Nb for the texel's:
 * sun and moon light, hemisphere ambient, block light, dynamic lights, wet sheen and the material highlight (shaders/material.js) all see the pixel's own slope.
 */

/** The sun must still be in front of the face for a texel to catch it: the gate fades from this far behind the face plane to this far in front (cosine of the angle). */
const GATE_BEHIND = 0.05, GATE_AHEAD = 0.05;

export const DETAIL_GLSL = `
uniform float uDetail; // strength: a multiplier of the baked slopes (the slider); 0 is flat

/** The nearest axis direction of a vector (a face's u and v directions are always along block axes; this removes the noise of the derivatives far away). */
vec3 snapAxis(vec3 v) {
  vec3 a = abs(v), m = step(a.yzx, a) * step(a.zxy, a);
  return normalize(m * sign(v) + vec3(1e-6));
}

/**
 * How far the texel's slope tilts the normal, in world space: -(T * slope.u + B * slope.v), T and B the face's u and v directions
 * (from the screen derivatives of the position and of uv, snapped to the block axes). Add to a unit normal and renormalise.
 * Derivatives, so call it from uniform control flow.
 */
vec3 detailTilt(vec3 Ng, vec2 uv, vec2 slope) {
  vec3 dpx = dFdx(vRel), dpy = dFdy(vRel);
  vec2 dux = dFdx(uv), duy = dFdy(uv);
  vec3 px = cross(dpy, Ng), py = cross(Ng, dpx);
  vec3 T = snapAxis(px * dux.x + py * duy.x), B = snapAxis(px * dux.y + py * duy.y);
  return -(T * slope.x + B * slope.y) * uDetail;
}

/** 1 where the face looks at the light, fading to 0 just behind its plane: a bump tilted toward the sun must not light a face that turns away from it. */
float detailFacing(vec3 Ng, vec3 L) { return clamp((dot(Ng, L) + ${GATE_BEHIND.toFixed(2)}) / (${GATE_BEHIND.toFixed(2)} + ${GATE_AHEAD.toFixed(2)}), 0.0, 1.0); }
`;
