/**
 * Colour family and light/dark mode on <html> (data-family, data-theme). A URL query (?theme=dark&family=graphite,
 * before the hash) overrides the saved choice, for screenshots and audits.
 */

/** The kit's colour families, in menu order. */
export const FAMILIES = [
  {value: "nocturne", label: "Nocturne"}, {value: "tide", label: "Tide"}, {value: "sandstone", label: "Sandstone"}, {value: "loam", label: "Loam"},
  {value: "graphite", label: "Graphite"}, {value: "whiteboard", label: "Whiteboard"},
];

const params = new URLSearchParams(location.search);
/** Theme forced by the URL, if any: {theme?, family?}. */
export const forced = {theme: params.get("theme"), family: params.get("family")};

/**
 * Command. Apply a family and mode to the document.
 *
 * Examples:
 *     applyTheme("tide", "dark")  // <html data-family="tide" data-theme="dark">
 */
export function applyTheme(family, theme) {
  Object.assign(document.documentElement.dataset, {family: forced.family ?? family, theme: forced.theme ?? theme});
}
