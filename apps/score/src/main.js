import 'iconify-icon';
import {addCollection} from 'iconify-icon';
import {mount} from 'svelte';
import icons from './icons-used.json';  // only the icons the source names: see scripts/make-icons.mjs
import './aviary/themes/themes-base.css';
import './aviary/themes/nocturne.css';
import './aviary/themes/whiteboard.css';
import './aviary/themes/graphite.css';
import './aviary/themes/tide.css';
import './aviary/themes/sandstone.css';
import './aviary/themes/loam.css';
import './aviary/base.css';
import './aviary/bar/bar.css';
import '@fontsource/jetbrains-mono/400.css';
import './app.css';
import {immediateTooltips} from './aviary/javascript/tooltips.js';
import App from './App.svelte';

addCollection(icons);  // bundled icons: no runtime Iconify API requests
mount(App, {target: document.getElementById('app')});
immediateTooltips();
