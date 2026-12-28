import 'iconify-icon';
import {addCollection} from 'iconify-icon';
import icons from 'virtual:icons';
import './aviary/themes/themes-base.css';
import './aviary/themes/nocturne.css';
import './aviary/themes/whiteboard.css';
import './aviary/themes/graphite.css';
import './aviary/themes/tide.css';
import './aviary/themes/sandstone.css';
import './aviary/themes/loam.css';
import './aviary/base.css';
import './aviary/bar/bar.css';
import './app.css';
import {mount} from 'svelte';
import App from './App.svelte';
import {immediateTooltips} from './aviary/javascript/tooltips.js';
import {applyTheme, report} from './lib/ui.svelte.js';

addCollection(icons);  // only the icons the app names: no runtime Iconify API requests
applyTheme();
// A dead page must say why: any uncaught error goes to the status bar (and the console).
window.addEventListener('error', event => report(`Error: ${event.message}`));
window.addEventListener('unhandledrejection', event => report(`Error: ${event.reason?.message ?? event.reason}`));
mount(App, {target: document.getElementById('app')});
immediateTooltips();
