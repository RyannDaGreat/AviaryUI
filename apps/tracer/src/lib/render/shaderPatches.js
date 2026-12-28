/**
 * Two patches to three-gpu-pathtracer 0.0.28's WebGL path tracing shader, applied to the material's source text before
 * it first compiles. Each throws when its anchor text is missing, so a package update cannot silently drop a patch.
 *
 * 1. Visible lights (uniform lightsVisible). The pinned shader only adds a light's emission when a scattered ray hits it
 *    (MIS weighted); camera rays pass through lights (its own TODO says so), so a Cornell box shows no ceiling panel.
 *    This inserts, before that block, a test for the first ray: if it hits a light nearer than the surface, the pixel is
 *    the light's emission and the path ends. No double counting: camera rays are never light-sampled.
 *
 * 2. Glass shadows (uniform glassShadows). Shadow rays normally pass straight through transmissive solids, tinted but
 *    not bent, so a pool floor gets plain sunlight under the water on top of its caustics (half the contrast, too
 *    bright). With glassShadows on, a refracting solid (transmissive, not thin-walled, IOR not 1) blocks shadow rays:
 *    light through water and glass then arrives only along traced refraction paths, which is what forms caustics.
 */

const LIGHT_ANCHOR = "if ( ! state.firstRay && ! state.transmissiveRay ) {";
const SHADOW_ANCHOR = "float transmissionFactor = ( 1.0 - metalness ) * transmission;";
const UNIFORM_ANCHOR = "uniform float environmentIntensity;";
const IOR_EPSILON = 0.01;  // an IOR this close to 1 does not bend light: treat it like a thin film

const LIGHT_PATCH = /* glsl */`
						if ( state.firstRay && lightsVisible ) {

							LightRecord cameraLightRec;
							bool cameraHitLight = false;
							vec3 cameraLightEmission = vec3( 0.0 );
							float cameraLightDist = hitType == NO_HIT ? INFINITY : surfaceHit.dist;
							for ( uint l = 0u; l < lights.count; l ++ ) {

								if ( intersectLightAtIndex( lights.tex, ray.origin, ray.direction, l, cameraLightRec ) && cameraLightRec.dist < cameraLightDist ) {

									cameraLightDist = cameraLightRec.dist;
									cameraLightEmission = cameraLightRec.emission;
									cameraHitLight = true;

								}

							}

							if ( cameraHitLight ) {

								gl_FragColor.rgb += cameraLightEmission * state.throughputColor;
								gl_FragColor.a = 1.0;
								break;

							}

						}

						`;

const SHADOW_PATCH = /* glsl */`
				if ( glassShadows && transmission > 0.0 && ! material.thinFilm && abs( material.ior - 1.0 ) > ${IOR_EPSILON} ) {

					result = true;
					break;

				}

				`;

/**
 * Pure function. Number of times a string occurs in a text.
 *
 * Examples:
 *   >>> // occurrences("a-b-a", "a") -> 2
 */
function occurrences(text, part) {
  return text.split(part).length - 1;
}

/**
 * Command. Patches a PhysicalPathTracingMaterial in place (before it first compiles) and adds its two uniforms.
 *
 * Args:
 *   material (PhysicalPathTracingMaterial): mutated
 *
 * Returns:
 *   {lightsVisible: {value: boolean}, glassShadows: {value: boolean}}: the uniforms
 */
export function patchShader(material) {
  const source = material.fragmentShader;
  for (const anchor of [LIGHT_ANCHOR, SHADOW_ANCHOR, UNIFORM_ANCHOR]) {
    if (occurrences(source, anchor) !== 1) throw new Error(`shaderPatches.js: three-gpu-pathtracer's shader changed ("${anchor}" is not there exactly once); update the patches for this version.`);
  }
  material.fragmentShader = source
    .replace(UNIFORM_ANCHOR, `${UNIFORM_ANCHOR}\n\t\t\t\tuniform bool lightsVisible;\n\t\t\t\tuniform bool glassShadows;`)
    .replace(LIGHT_ANCHOR, LIGHT_PATCH + LIGHT_ANCHOR)
    .replace(SHADOW_ANCHOR, SHADOW_ANCHOR + SHADOW_PATCH);
  material.uniforms.lightsVisible = {value: true};
  material.uniforms.glassShadows = {value: false};
  material.needsUpdate = true;
  return {lightsVisible: material.uniforms.lightsVisible, glassShadows: material.uniforms.glassShadows};
}
