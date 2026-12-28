export const FAMILIES = ['nocturne', 'whiteboard', 'graphite', 'tide', 'sandstone', 'loam'];
const STORAGE_KEY = 'penguin-suite:theme';  // same origin as every app on the published site, so an app may read it too

/**
 * Query. The starting theme: ?theme= and ?family= in the URL first (the checks use them), then the last choice saved in
 * this browser, then the system's light or dark preference with the first family.
 *
 * @returns {{mode: 'light'|'dark', family: string}}
 *
 * @example initialTheme()  // {mode: 'dark', family: 'nocturne'} on a system set to dark, first visit
 */
function initialTheme() {
  const params = new URLSearchParams(location.search);
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
  const system = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  const family = params.get('family') ?? saved.family;
  return {mode: params.get('theme') ?? saved.mode ?? system, family: FAMILIES.includes(family) ? family : FAMILIES[0]};
}

export const theme = $state(initialTheme());

/** Command. Apply the theme to <html> (data-theme, data-family) and save it in this browser. */
export function applyTheme() {
  Object.assign(document.documentElement.dataset, {theme: theme.mode, family: theme.family});
  localStorage.setItem(STORAGE_KEY, JSON.stringify(theme));
}
