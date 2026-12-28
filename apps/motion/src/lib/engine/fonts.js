// The fonts titles can use, bundled with @fontsource (no network). Futura PT Medium/Book come from the Aviary kit
// (aviary/themes/themes-base.css @font-face). Imported once here; titles.js re-exports TITLE_FONTS.
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/700.css";
import "@fontsource/bebas-neue/400.css";
import "@fontsource/playfair-display/400.css";
import "@fontsource/playfair-display/700.css";
import "@fontsource/playfair-display/400-italic.css";
import "@fontsource/space-grotesk/400.css";
import "@fontsource/space-grotesk/700.css";
import "@fontsource/pacifico/400.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/800.css";
import "@fontsource/permanent-marker/400.css";
import "@fontsource/orbitron/400.css";
import "@fontsource/orbitron/700.css";
import "@fontsource/orbitron/900.css";
import "@fontsource/dm-serif-display/400.css";

/** [{value: CSS family, label, weights}]; weights are the bundled weights (the first is the default). */
export const TITLE_FONTS = [
  {value: "Futura PT Medium", label: "Futura Medium", weights: [400]},
  {value: "Futura PT Book", label: "Futura Book", weights: [400]},
  {value: "Inter", label: "Inter", weights: [600, 400, 800]},
  {value: "Space Grotesk", label: "Space Grotesk", weights: [700, 400]},
  {value: "Bebas Neue", label: "Bebas Neue", weights: [400]},
  {value: "Playfair Display", label: "Playfair Display", weights: [400, 700]},
  {value: "DM Serif Display", label: "DM Serif Display", weights: [400]},
  {value: "JetBrains Mono", label: "JetBrains Mono", weights: [400, 700]},
  {value: "Orbitron", label: "Orbitron", weights: [700, 400, 900]},
  {value: "Pacifico", label: "Pacifico", weights: [400]},
  {value: "Permanent Marker", label: "Permanent Marker", weights: [400]},
];

const FONT_PROBE_SIZE = "48px";  // any size: document.fonts.load only needs a valid font shorthand

/**
 * Query. Resolves when every title font (every bundled weight) is loaded, so canvas text never draws in a fallback.
 * Throws if a font fails to load.
 *
 * @returns {Promise<void>}
 */
export async function fontsReady() {
  const faces = TITLE_FONTS.flatMap(font => font.weights.map(weight => `${weight} ${FONT_PROBE_SIZE} "${font.value}"`));
  faces.push(`italic 400 ${FONT_PROBE_SIZE} "Playfair Display"`);
  const results = await Promise.all(faces.map(face => document.fonts.load(face)));
  const missing = faces.filter((face, index) => results[index].length === 0);
  if (missing.length) throw new Error(`Title fonts failed to load: ${missing.join(", ")}`);
}
