<!--
  TopBar: the first bar of every view. Left: back to the Penguin Suite hub, the app name, and (in a room) its name with
  a copy-link button. Right: Demos, command palette, theme family and light or dark.
-->
<script>
  import {ChevronDown} from 'lucide-svelte';
  import Dropdown from '../aviary/svelte/Dropdown.svelte';
  import {squares} from '../aviary/bar/squares.js';
  import {call} from '../lib/call.svelte.js';
  import {copyText} from '../lib/files.js';
  import {roomLink} from '../lib/links.js';
  import {applyTheme, FAMILIES, rememberTheme, ui} from '../lib/ui.svelte.js';
  import {startDemo} from '../lib/flow.svelte.js';

  const demoItems = [{value: 'solo', label: 'Solo preview'}, {value: 'room', label: 'Demo room'}, {value: 'tabs', label: 'Two tabs'}];
  const familyItems = FAMILIES.map(family => ({value: family, label: family[0].toUpperCase() + family.slice(1)}));
  const inRoom = $derived(ui.view !== 'lobby' && call.demo !== 'solo');
  const roomTitle = $derived(call.demo === 'solo' ? 'Solo preview' : ui.room);

  /** Command. Copies the link to this room. */
  async function copyLink() {
    await copyText(roomLink(location.href, ui.room, {}, ['relays']));
  }
  /** Command. Sets the theme family. */
  function setFamily(family) { ui.family = family; applyTheme(); rememberTheme(); }
  /** Command. Switches between light and dark. */
  function toggleMode() { ui.mode = ui.mode === 'dark' ? 'light' : 'dark'; applyTheme(); rememberTheme(); }
</script>

<header class="theme-toolbar" aria-label="Penguin Call">
  <a class="joined-control icon-button sq-1 hub" href="../" aria-label="Penguin Suite" title="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
  <span class="joined-control bar-label brand" use:squares={{min: 3}}>Penguin Call</span>
  {#if ui.view !== 'lobby'}<span class="bar-text room" aria-label="Room">{roomTitle}</span>{/if}
  {#if inRoom}<button class="theme-control icon-button sq-1" type="button" aria-label="Copy link" title="Copy link" onclick={copyLink}><iconify-icon icon="mdi:link-variant"></iconify-icon></button>{/if}
  <span class="bar-fill"></span>
  <div class="bar-slot sq-4">
    <Dropdown items={demoItems} ariaLabel="Demos" onchange={startDemo}>
      {#snippet trigger()}<iconify-icon icon="mdi:play-circle-outline"></iconify-icon><span class="dd-trigger-label">Demos</span><ChevronDown class="dd-caret" size={14} aria-hidden="true" />{/snippet}
    </Dropdown>
  </div>
  <button class="theme-control icon-button sq-1" type="button" aria-label="Commands" title="Commands · Ctrl K" onclick={() => { ui.paletteOpen = true; }}><iconify-icon icon="mdi:keyboard-outline"></iconify-icon></button>
  <div class="bar-slot sq-3 family">
    <Dropdown items={familyItems} value={ui.family} ariaLabel="Theme" onchange={setFamily} />
  </div>
  <button class="theme-control icon-button sq-1" type="button" aria-label="Light or dark" title="Light or dark" onclick={toggleMode}><iconify-icon icon={ui.mode === 'dark' ? 'mdi:weather-sunny' : 'mdi:weather-night'}></iconify-icon></button>
</header>

<style>
  .hub { color: var(--accent); text-decoration: none; }
  .brand { color: var(--text); text-transform: uppercase; letter-spacing: var(--letter-spacing); font-family: var(--font-label); }
  .room { color: var(--text); }
  @media (max-width: 40rem) { .brand, .family { display: none; } }  /* a phone-wide bar keeps the hub, the room and the main controls (a media query cannot read a token) */
</style>
