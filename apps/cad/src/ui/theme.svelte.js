/**
 * Colour family and light/dark mode, kept on <html> (data-family, data-theme) and remembered in localStorage.
 */

export const FAMILIES = [
  {value: "nocturne", label: "Nocturne"},
  {value: "graphite", label: "Graphite"},
  {value: "whiteboard", label: "Whiteboard"},
  {value: "tide", label: "Tide"},
  {value: "sandstone", label: "Sandstone"}, {value: "loam", label: "Loam"},
];
const STORAGE_KEY = "penguin-cad-theme";

/**
 * Query. The remembered theme, else the system's light/dark preference with the first family. URL ?theme= and
 * ?family= win (the audit scripts use them).
 *
 * @returns {{family: string, mode: string}}
 */
function initialTheme() {
  const params = new URLSearchParams(location.search);
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
  const system = matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  return {family: params.get("family") ?? saved?.family ?? FAMILIES[0].value, mode: params.get("theme") ?? saved?.mode ?? system};
}

class Theme {
  family = $state("nocturne");
  mode = $state("dark");

  constructor() {
    Object.assign(this, initialTheme());
    $effect.root(() => {
      $effect(() => {
        Object.assign(document.documentElement.dataset, {family: this.family, theme: this.mode});
        localStorage.setItem(STORAGE_KEY, JSON.stringify({family: this.family, mode: this.mode}));
      });
    });
  }

  /** Command. Switches light and dark mode. */
  toggleMode() {
    this.mode = this.mode === "dark" ? "light" : "dark";
  }
}

export const theme = new Theme();
