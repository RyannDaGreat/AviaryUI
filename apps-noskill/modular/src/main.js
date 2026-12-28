import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';
import * as store from './lib/store.svelte.js';
import { actions } from './lib/actions.js';
const { newPatch, UI, S } = store;

newPatch({ fresh: true });
const app = mount(App, { target: document.getElementById('app') });
// expose a tiny hook for automated tests
window.__penguin = { UI, S, store, actions };
export default app;
