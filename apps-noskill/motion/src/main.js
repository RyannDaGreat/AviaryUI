import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';
import * as store from './lib/store.svelte.js';
import * as project from './lib/project.js';

// handy for debugging / automated tests
window.__S = store.S;
window.__store = store;
window.__projectLib = project;

const app = mount(App, { target: document.getElementById('app') });
export default app;
