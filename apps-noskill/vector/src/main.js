import { mount } from 'svelte';
import App from './App.svelte';
import * as store from './lib/store.svelte.js';
import * as model from './lib/model.js';
import * as interact from './lib/interact.svelte.js';

// Small debug/test hook (read-mostly): lets automated tests inspect the document state.
window.__pv = { app: store.app, store, model, interact };

const app = mount(App, { target: document.getElementById('app') });
export default app;
