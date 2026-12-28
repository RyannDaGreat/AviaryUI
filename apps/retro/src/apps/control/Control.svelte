<!--
  Control Panel (Control Panels on Pebble): a folder of applets — Display (wallpaper, screensaver, colours,
  resolution), Desktop Pattern (Pebble), Sounds, Date & Time, Users and System. Each applet edits a draft of the
  settings; OK and Apply write it (os.updateSettings), Cancel drops it. win.args.page opens an applet directly.
-->
<script>
  import {untrack} from "svelte";
  import Display from "./Display.svelte";
  import Patterns from "./Patterns.svelte";
  import Sounds from "./Sounds.svelte";
  import DateTime from "./DateTime.svelte";
  import Users from "./Users.svelte";
  import SystemInfo from "./SystemInfo.svelte";

  let {os, win} = $props();

  // h: the window's client height for the applet (its content plus the OK / Cancel row), so no page has an empty strip
  const APPLETS = [
    {id: "display", name: "Display", icon: "cpl-display", component: Display, about: "Wallpaper, screensaver, colors and resolution", h: 420},
    {id: "patterns", name: "Desktop Pattern", icon: "cpl-colors", component: Patterns, about: "Draw your own desktop pattern", skins: ["pebble"], h: 320},
    {id: "sounds", name: "Sounds", icon: "cpl-sound", component: Sounds, about: "System sounds and startup music", h: 340},
    {id: "datetime", name: "Date & Time", icon: "cpl-datetime", component: DateTime, about: "Clock and calendar", h: 262},
    {id: "users", name: "Users", icon: "user", component: Users, about: "Your name at log-on", h: 175},
    {id: "system", name: "System", icon: "cpl-system", component: SystemInfo, about: "About this computer", h: 225},
  ];
  const FOLDER_H = 200;    // two rows of applet tiles and the status bar
  const FRAME_ROOM_H = 48; // room for title bar, menu bar and frame, as os.createWindow leaves
  const applets = APPLETS.filter(applet => !applet.skins || applet.skins.includes(os.skin));

  let page = $state(untrack(() => applets.find(applet => applet.id === win.args.page) ?? null));
  let selected = $state(null);
  let draft = $state(untrack(() => $state.snapshot(os.settings)));
  let dirty = $state(false);
  const direct = untrack(() => !!win.args.page);  // opened straight into an applet (desktop Properties): OK closes the window

  $effect(() => {  // a later "open the display page" (desktop Properties while this is open) switches page
    const wanted = win.args.page;
    untrack(() => { if (wanted && wanted !== page?.id) open(applets.find(applet => applet.id === wanted)); });
  });

  $effect(() => { os.setTitle(win, page ? `${page.name} Properties` : os.appName("control")); });

  $effect(() => {  // fit the window to the page, keeping its bottom on the screen
    const area = os.workArea, h = Math.min(page?.h ?? FOLDER_H, area.h - FRAME_ROOM_H);
    untrack(() => os.patch(win, {h, y: Math.max(area.y, Math.min(win.y, area.y + area.h - h - win.chrome.h))}));
  });

  /** Command. Opens an applet with a fresh draft of the settings. */
  function open(applet) {
    if (!applet) return;
    draft = $state.snapshot(os.settings);
    dirty = false;
    page = applet;
  }

  /** Command. Writes the draft to the running system. */
  function apply() {
    os.updateSettings(draft);
    dirty = false;
  }

  /** Command. Leaves the applet (back to the folder, or closes the window when opened directly). */
  function leave() {
    if (direct) os.close(win.id);
    else page = null;
  }

  $effect(() => {
    os.setMenus(win, [
      {label: "&File", items: [
        ...applets.map(applet => ({label: applet.name, icon: applet.icon, action: () => open(applet)})),
        {sep: true},
        {label: "&Close", action: () => os.close(win.id)},
      ]},
      {label: "&View", items: [{label: "&Control Panel folder", disabled: !page, action: () => page = null}]},
      {label: "&Help", items: [{label: "&About Control Panel", action: () => os.alert({title: "Control Panel", message: "Change how this computer looks and sounds.\nEvery change is saved in the disk image.", owner: win})}]},
    ]);
  });
</script>

<div class="control">
  {#if page}
    {const Applet = $derived(page.component)}
    <div class="applet">
      <Applet {os} {win} bind:draft onchange={() => dirty = true} />
    </div>
    <div class="footer">
      {#if !direct}<button type="button" class="r-btn back" onclick={() => page = null}>« Back</button>{/if}
      <span class="fill"></span>
      <button type="button" class="r-btn default" onclick={() => { apply(); leave(); }}>OK</button>
      <button type="button" class="r-btn" onclick={leave}>Cancel</button>
      <button type="button" class="r-btn" disabled={!dirty} onclick={apply}>Apply</button>
    </div>
  {:else}
    <div class="folder r-list" role="listbox" aria-label="Applets">
      {#each applets as applet (applet.id)}
        <button type="button" class={["tile", {sel: selected === applet.id}]} role="option" aria-selected={selected === applet.id}
          onclick={() => selected = applet.id} ondblclick={() => open(applet)} onkeydown={event => { if (event.key === "Enter") open(applet); }}>
          <img src={os.icon(applet.icon, 32)} alt="" /><span class="label">{applet.name}</span>
        </button>
      {/each}
    </div>
    <div class="r-statusbar"><span class="r-status">{applets.find(applet => applet.id === selected)?.about ?? `${applets.length} object(s)`}</span></div>
  {/if}
</div>

<style>
  .control {
    --pad: 8px; --gap: 6px; --tile-w: 84px; --tile-h: 72px; --button-w: 75px;
    display: flex; flex-direction: column; height: 100%; background: var(--r-face);
  }
  .folder { flex: 1; min-height: 0; display: flex; flex-wrap: wrap; align-content: flex-start; gap: var(--gap); padding: var(--pad); }
  .tile { width: var(--tile-w); height: var(--tile-h); display: flex; flex-direction: column; align-items: center; gap: var(--gap); padding: var(--gap) 0; border: 0; background: none; color: inherit; }
  .tile img { image-rendering: pixelated; }
  .tile.sel .label { background: var(--r-select); color: var(--r-select-text); }
  .label { padding: 0 2px; text-align: center; }
  .applet { flex: 1; min-height: 0; padding: var(--pad) var(--pad) 0; display: flex; flex-direction: column; overflow: auto; }
  .footer { display: flex; gap: var(--gap); padding: var(--pad); flex: none; }
  .footer .r-btn { width: var(--button-w); }
  .fill { flex: 1; }
</style>
