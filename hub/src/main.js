import 'iconify-icon';
import {addCollection} from 'iconify-icon';
import mdi from 'virtual:mdi-subset';
import '@fontsource/jetbrains-mono/latin-400.css';
import './aviary/themes/themes-base.css';
import './aviary/themes/nocturne.css';
import './aviary/themes/whiteboard.css';
import './aviary/themes/graphite.css';
import './aviary/themes/tide.css';
import './aviary/themes/sandstone.css';
import './aviary/themes/loam.css';
import './aviary/base.css';
import './aviary/bar/bar.css';
import {mount} from 'svelte';
import {immediateTooltips} from './aviary/javascript/tooltips.js';
import App from './App.svelte';

addCollection(mdi);  // bundled icons only: no runtime Iconify API requests
const target = document.getElementById('app');
const gallery = import.meta.env.DEV && new URLSearchParams(location.search).has('gallery');  // dev-only kit gallery, for checks/
const Root = gallery ? (await import('./dev/Gallery.svelte')).default : App;
mount(Root, {target});
immediateTooltips();
