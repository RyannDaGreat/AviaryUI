/**
 * Boot: mounts the Svelte app into the page root.
 */
import {mount} from "svelte";
import App from "./App.svelte";
import "./game.css";
import {app, live, hud} from "./app.svelte.js";
import {settings} from "./settings.svelte.js";
import {audio} from "./audio.js";

/** Command. Mount the app. @param {HTMLElement} root */
export function boot(root) {
  mount(App, {target: root});
  window.burrow = {app, live, hud, settings, audio};  // handle for browser tests and the console
}
