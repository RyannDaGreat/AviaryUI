import 'iconify-icon';
import {mount} from 'svelte';
import './aviary/themes/themes-base.css';
import './aviary/themes/nocturne.css';
import './aviary/themes/whiteboard.css';
import './aviary/themes/graphite.css';
import './aviary/themes/tide.css';
import './aviary/themes/sandstone.css';
import './aviary/themes/loam.css';
import './aviary/base.css';
import './aviary/bar/bar.css';
import './duel.css';
import {immediateTooltips} from './aviary/javascript/tooltips.js';
import {registerIcons} from './ui/icons.js';
import App from './App.svelte';
import {app} from './app.svelte.js';

registerIcons();
if (import.meta.env.DEV) window.__duel = {app};  // dev only: lets the browser checks drive the app
mount(App, {target: document.getElementById('app')});
immediateTooltips();
