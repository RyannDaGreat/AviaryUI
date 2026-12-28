/**
 * Preferences (colour family, light or dark, AI speed) kept in localStorage. Storage can be blocked (private windows, site data off):
 * then the app still works, `prefs.notice` says that nothing is remembered, and the problem goes to the console.
 */
export const FAMILIES = ['nocturne', 'whiteboard', 'graphite', 'tide', 'sandstone', 'loam'];
const KEY = 'penguin-summoner-prefs';
const DEFAULTS = {family: 'nocturne', theme: 'dark', speed: 1};

/** Query. The saved preferences merged over the defaults; a storage failure is reported, not hidden. */
function load() {
  try {
    return {...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}')};
  } catch (error) {
    console.warn('Preferences are not available:', error);
    return {...DEFAULTS, notice: `Settings are not remembered here (${error.message}).`};
  }
}

export const prefs = $state(load());

/** Command. Writes the preferences to localStorage and the theme to the page. */
export function applyPrefs() {
  Object.assign(document.documentElement.dataset, {family: prefs.family, theme: prefs.theme});
  const {notice, ...rest} = prefs;
  try { localStorage.setItem(KEY, JSON.stringify(rest)); } catch (error) { console.warn('Preferences not saved:', error); prefs.notice = `Settings are not remembered here (${error.message}).`; }
}
