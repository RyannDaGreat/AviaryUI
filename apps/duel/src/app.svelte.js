/**
 * App-wide state: current view, theme, the running match, the user's decks, and a notice line. One object, read and
 * written by components.
 */
import {saveDeckLocal, loadDecksLocal} from './ui/storage.js';
import {Match} from './game/match.svelte.js';
import {COACHES} from './demos/coach.js';

export const FAMILIES = ['nocturne', 'whiteboard', 'graphite', 'tide', 'sandstone', 'loam'];
export const VIEWS = ['play', 'decks', 'rules'];

const params = new URLSearchParams(location.search);

/** Shared app state. `view` is one of VIEWS; `match` is the running Match or null. */
export const app = $state({
  view: VIEWS.includes(params.get('view')) ? params.get('view') : 'play',
  theme: params.get('theme') === 'light' ? 'light' : 'dark',
  family: FAMILIES.includes(params.get('family')) ? params.get('family') : FAMILIES[0],
  match: null,
  /** Decks the user built: [{id, name, cards: string[]}]. */
  decks: loadDecksLocal(),
  /** The deck open in the builder. */
  draft: null,
  /** One line of feedback (saved, loaded, errors): {text, kind: 'info' | 'error'}. */
  notice: null,
  /** Demo running (id), for the title and the coach. */
  demo: null,
  /** The coach panel of the running demo (see demos/coach.js), or null once hidden. */
  coach: null,
  /** The deck-builder tour: its step number, or null when no tour runs. */
  tour: null,
  /** The new-match form: mode 'ai' | 'spectate' | 'hotseat', deck ids and AI levels per seat, who starts. */
  setup: {mode: 'ai', decks: [null, null], levels: ['hard', 'hard'], first: 'random', names: ['Player', 'AI']},
});

/** Command. Shows a line of feedback in the status bar. */
export function notify(text, kind = 'info') {
  app.notice = {text, kind, at: Date.now()};
}

/** Command. Writes the user's decks to the browser's storage. */
export function persistDecks() {
  if (!saveDeckLocal(app.decks)) notify('This browser would not keep your decks. Save them to a file from the Files menu.', 'error');
}

/**
 * Command. Starts a match from a config and shows the table. Stops the previous match's AI.
 *
 * @param {object} config - see `Match`
 * @param {string | null} [demo] - id of the demo that started it
 */
export function startMatch(config, demo = null) {
  if (app.match) app.match.dispose();
  app.match = new Match(config);
  app.demo = demo;
  app.coach = COACHES[demo] ?? null;
  app.view = 'play';
  app.match.start();
}

/** Command. Leaves the table: stops the AI and shows the new-match form. */
export function leaveMatch() {
  if (app.match) app.match.dispose();
  app.match = null;
  app.demo = null;
  app.coach = null;
}
