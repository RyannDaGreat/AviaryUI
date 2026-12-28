<!--
  App: the window. A top bar, one of three views (lobby, pre-join, call), the status bar and the shortcut bar, plus the
  command palette, the one-question dialog and the devices dialog. The first load decides the view from the URL.
-->
<script>
  import {onMount} from 'svelte';
  import Ask from './aviary/svelte/Ask.svelte';
  import CommandPalette from './aviary/svelte/CommandPalette.svelte';
  import ShortcutBar from './aviary/svelte/ShortcutBar.svelte';
  import TopBar from './components/TopBar.svelte';
  import StatusBar from './components/StatusBar.svelte';
  import DevicesDialog from './components/DevicesDialog.svelte';
  import Lobby from './views/Lobby.svelte';
  import Prejoin from './views/Prejoin.svelte';
  import Call from './views/Call.svelte';
  import {commands} from './lib/app-commands.js';
  import {DEMO_ROOM, roomFromHash, takeResume, ui, urlParams} from './lib/ui.svelte.js';
  import {joinNow, leave, openLobby, openPrejoin, startDemo} from './lib/flow.svelte.js';
  import {call, resumeAudio} from './lib/call.svelte.js';

  const context = $derived({view: ui.view});

  /** Command. Chooses the first view from the URL: a resumed call, a demo, a quick join, a room link, or the lobby. */
  async function start() {
    const resume = takeResume();
    const view = urlParams.get('view'), demo = urlParams.get('demo');
    if (resume) { await joinNow(resume.room, resume); return; }
    if (['solo', 'room', 'tabs'].includes(demo)) { await startDemo(demo); return; }
    if (view === 'lobby') return;
    if (view === 'call' || (urlParams.has('join') && ui.room)) { await joinNow(ui.room || DEMO_ROOM); return; }
    if (ui.room || view === 'prejoin') openPrejoin(ui.room || DEMO_ROOM);
  }

  /** Command. A new room in the address bar (the user edited the hash): leave any call and show its pre-join screen. */
  async function hashChanged() {
    const room = roomFromHash(location.hash);
    if (room === ui.room) return;
    if (call.phase === 'live') { await leave(); if (call.phase === 'live') return; }
    if (room) openPrejoin(room); else openLobby();
  }

  onMount(() => {
    const stop = [commands.listen(() => context)];
    addEventListener('hashchange', hashChanged);
    for (const type of ['pointerdown', 'keydown']) addEventListener(type, resumeAudio, true);  // the first action lets the browser play sound
    start();
    return () => {
      stop.forEach(off => off());
      removeEventListener('hashchange', hashChanged);
      for (const type of ['pointerdown', 'keydown']) removeEventListener(type, resumeAudio, true);
    };
  });
</script>

<div class="app">
  <TopBar />
  {#if ui.view === 'lobby'}<Lobby />{:else if ui.view === 'prejoin'}<Prejoin />{:else}<Call />{/if}
  <StatusBar />
  <ShortcutBar {commands} {context} />
</div>
<CommandPalette {commands} {context} bind:open={ui.paletteOpen} />
<Ask />
<DevicesDialog />

<style>
  .app { display: flex; flex-direction: column; height: 100dvh; }
</style>
