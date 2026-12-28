/**
 * Slide content fonts. Every face is bundled (@fontsource), so a deck renders the same on every machine and offline.
 * The editor chrome uses the kit's Futura PT faces instead; these are only for what is on the slides.
 */
import "@fontsource/inter/400.css";
import "@fontsource/inter/400-italic.css";
import "@fontsource/inter/700.css";
import "@fontsource/inter/700-italic.css";
import "@fontsource/playfair-display/400.css";
import "@fontsource/playfair-display/400-italic.css";
import "@fontsource/playfair-display/700.css";
import "@fontsource/montserrat/400.css";
import "@fontsource/montserrat/400-italic.css";
import "@fontsource/montserrat/700.css";
import "@fontsource/merriweather/400.css";
import "@fontsource/merriweather/400-italic.css";
import "@fontsource/merriweather/700.css";
import "@fontsource/space-grotesk/400.css";
import "@fontsource/space-grotesk/700.css";
import "@fontsource/lora/400.css";
import "@fontsource/lora/400-italic.css";
import "@fontsource/lora/700.css";
import "@fontsource/dm-serif-display/400.css";
import "@fontsource/dm-serif-display/400-italic.css";
import "@fontsource/poppins/400.css";
import "@fontsource/poppins/400-italic.css";
import "@fontsource/poppins/700.css";
import "@fontsource/caveat/400.css";
import "@fontsource/caveat/700.css";
import "@fontsource/bebas-neue/400.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/700.css";

/** Every family a run may name; `css` is the font-family stack used when rendering, `pptx` the name written to PPTX files. */
export const FONTS = [
  {family: "Inter", css: "Inter, sans-serif", kind: "sans"},
  {family: "Montserrat", css: "Montserrat, sans-serif", kind: "sans"},
  {family: "Poppins", css: "Poppins, sans-serif", kind: "sans"},
  {family: "Space Grotesk", css: "'Space Grotesk', sans-serif", kind: "sans"},
  {family: "Playfair Display", css: "'Playfair Display', serif", kind: "serif"},
  {family: "DM Serif Display", css: "'DM Serif Display', serif", kind: "serif"},
  {family: "Merriweather", css: "Merriweather, serif", kind: "serif"},
  {family: "Lora", css: "Lora, serif", kind: "serif"},
  {family: "Bebas Neue", css: "'Bebas Neue', sans-serif", kind: "display"},
  {family: "Caveat", css: "Caveat, cursive", kind: "handwriting"},
  {family: "JetBrains Mono", css: "'JetBrains Mono', monospace", kind: "mono"},
];

/**
 * Pure function. CSS font-family stack for a family name; unknown names pass through with a sans fallback.
 *
 * @param {string} family - e.g. "Lora"
 * @returns {string}
 *
 * @example fontStack("Lora") // "Lora, serif"
 * @example fontStack("Comic Something") // "'Comic Something', sans-serif"
 */
export function fontStack(family) {
  return FONTS.find(font => font.family === family)?.css ?? `'${family}', sans-serif`;
}
