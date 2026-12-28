/**
 * The built-in demo scores (public-domain music). Each is a MusicXML file in src/demos, loaded on demand through the same
 * importer a user's file goes through.
 */
import catalog from './demos/demos.json';
import {musicXMLToScore} from './model/musicxml-read.js';
import {store} from './store.svelte.js';
import {view} from './view.js';

const sources = import.meta.glob('./demos/*.musicxml', {query: '?raw', import: 'default'});

/** The demo list: [{id, file, title, composer, kind, description}]. */
export const DEMOS = catalog;

/**
 * Command. Load a demo by id into the editor (history and selection reset).
 * @param {string} id
 * @returns {Promise<void>}
 */
export async function loadDemo(id) {
  const demo = DEMOS.find(item => item.id === id);
  if (!demo) throw new Error(`No demo called "${id}"`);
  const load = sources[`./demos/${demo.file}`];
  if (!load) throw new Error(`The demo file ${demo.file} is missing`);
  store.busy = `Opening ${demo.title}`;
  try {
    const {score, warnings} = musicXMLToScore(await load());
    store.load(score, demo.title);
    view.fit();
    store.say(warnings.length ? `${demo.title}: ${warnings[0]}` : `${demo.title}: ${demo.description}`);
  } catch (error) {
    store.say(`Could not open the demo: ${error.message}`, true);
    console.error(error);
  } finally {
    store.busy = '';
  }
}
