/**
 * WebSurge messages in the status bar: the audio code reports through audio/websurge/status.js (loading, errors, the plain
 * http notice) and this module, imported once by App.svelte, puts the latest one on screen.
 */
import {app} from "./app.svelte.js";
import {onWebSurgeStatus} from "../audio/websurge/status.js";

onWebSurgeStatus(message => { app.status = message; });
