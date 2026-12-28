<!--
  Pebble System 7 shell (classic-Mac-style): the global menu bar (logo menu, the active program's menus or the
  desktop's own File / Edit / View / Special, the clock, and the application menu listing open windows), the desktop
  with its icons in a column at the right edge (Pebble HD at the top, the Desktop folder's items below, the Trash in
  the bottom-right corner), and the windows. Desktop menu shortcuts work while no window is active.
  Looks: pebble.css. Props: os, windows (snippet that renders every window)
-->
<script>
  import Wallpaper from "../../os/ui/Wallpaper.svelte";
  import MenuBar from "../../os/ui/MenuBar.svelte";
  import DesktopIcons from "../shared/DesktopIcons.svelte";
  import {desktopEntries, binCount, emptyBin, canPaste, showHelp, BIN_PATH} from "../shared/commands.js";
  import {clockText} from "../shared/desktop.js";
  import {isSystemKey} from "../shared/settings.js";
  import {findShortcut} from "../../os/menus.js";

  let {os, windows} = $props();

  const CELL = {w: 76, h: 62};  // icon grid: the right-edge column spacing of the classic desktop at 640×480
  const MARGIN = 6;             // px from the screen edge to the first icon cell

  let desk = $state();
  let view = $state("icon");    // desktop View menu: "icon" | "name"

  const entries = $derived(desktopEntries(os, [
    {id: "sys:drive", kind: "machine", label: "Pebble HD", icon: "drive", path: "/"},
    {id: "sys:trash", kind: "bin", label: "Trash", icon: binCount(os) ? "bin-full" : "bin-empty", path: BIN_PATH, drop: true, corner: "bottom"},
  ], {hideExt: false, thumbnails: false}));
  const tasks = $derived(os.windows.filter(win => !win.owner));
  const menuWin = $derived(os.focused?.owner ? os.win(os.focused.owner) : os.focused);
  const front = $derived(menuWin && !menuWin.appId.startsWith("__") ? menuWin : null);

  /** Query. The logo menu: About, Control Panels, then every program by name. */
  function logoMenu() {
    const programs = os.apps.filter(app => app.id !== "control").sort((a, b) => os.appName(a.id).localeCompare(os.appName(b.id)));
    return {label: "Pebble", icon: "logo-pebble", items: [
      {label: "About This Computer…", action: about},
      {sep: true},
      {label: "Control Panels", icon: "control", action: () => os.launch("control")},
      {sep: true},
      ...programs.map(app => ({label: os.appName(app.id), icon: app.icon, action: () => os.launch(app.id)})),
    ]};
  }

  /** Query. The desktop's own menus, shown while no program window is active. */
  function desktopMenus() {
    const count = desk?.selection().length ?? 0, files = desk?.selection().filter(entry => entry.node).length ?? 0;
    return [
      {label: "File", items: [
        {label: "New Folder", shortcut: "Ctrl+N", action: () => desk.newItem("folder")},
        {label: "Open", shortcut: "Ctrl+O", disabled: !count, action: () => desk.openSelected()},
        {label: "Close Window", shortcut: "Ctrl+W", disabled: !os.focused, action: () => os.close(os.focusedId)},
        {sep: true},
        {label: "Get Info", shortcut: "Ctrl+I", disabled: !count, action: () => desk.propertiesSelected()},
        {label: "Move to Trash", disabled: !files, action: () => desk.deleteSelected({ask: false})},
        {sep: true},
        {label: "Find…", shortcut: "Ctrl+F", action: () => os.launch("explorer", {path: "/"})},
      ]},
      {label: "Edit", items: [
        {label: "Undo", shortcut: "Ctrl+Z", disabled: true},
        {sep: true},
        {label: "Cut", shortcut: "Ctrl+X", disabled: !files, action: () => desk.copySelected(true)},
        {label: "Copy", shortcut: "Ctrl+C", disabled: !files, action: () => desk.copySelected(false)},
        {label: "Paste", shortcut: "Ctrl+V", disabled: !canPaste(), action: () => desk.pasteHere()},
        {label: "Clear", disabled: !files, action: () => desk.deleteSelected({ask: false})},
        {label: "Select All", shortcut: "Ctrl+A", action: () => desk.selectAll()},
      ]},
      {label: "View", items: [
        {label: "by Icon", radio: true, checked: view === "icon", action: () => { view = "icon"; desk.lineUp(); }},
        {label: "by Name", radio: true, checked: view === "name", action: () => { view = "name"; desk.arrange("name"); }},
      ]},
      {label: "Special", items: [
        {label: "Clean Up Desktop", action: () => desk.lineUp()},
        {label: "Empty Trash…", disabled: !binCount(os), action: () => emptyBin(os, {binName: "Trash"})},
        {sep: true},
        {label: "Restart", action: () => os.shutdown("restart")},
        {label: "Shut Down", action: () => os.shutdown("off")},
      ]},
      {label: "Help", items: [{label: `${os.def.name} Help`, action: () => showHelp(os)}]},
    ];
  }

  /** Query. The application menu at the right: open windows, Hide Others, Show All. */
  function appMenu() {
    return {label: front ? front.title : "Finder", icon: front?.icon ?? "logo-pebble", items: [
      ...(tasks.length ? tasks.map(win => ({label: win.title, icon: win.icon ?? undefined, checked: win.id === os.focusedId,
        action: () => os.restore(win.id)})) : [{label: "No open windows", disabled: true}]),
      {sep: true},
      {label: "Hide Others", disabled: tasks.length < 2, action: () => { for (const win of tasks) if (win.id !== os.focusedId) os.minimize(win.id); }},
      {label: "Show All", disabled: !tasks.some(win => win.minimized), action: () => { for (const win of tasks) if (win.minimized) os.restore(win.id); }},
    ]};
  }

  const menus = $derived([logoMenu(), ...(front?.menus?.length ? front.menus : desktopMenus()), appMenu()]);

  /** Command. Opens (or brings forward) About This Computer. */
  function about() {
    const open = os.windows.find(win => win.appId === "__about");
    if (open) return os.restore(open.id);
    os.createWindow({appId: "__about", title: "About This Computer", icon: "logo-pebble", size: {w: 380, h: 250}, resizable: false,
      buttons: {min: true, max: false}, load: () => import("./About.svelte")});
  }

  /** Command. Desktop menu shortcuts while no window is active (windows route their own through the machine). */
  function keydown(event) {
    if (!isSystemKey(os, event) || os.focused || !(event.ctrlKey || event.metaKey)) return;
    const item = findShortcut(desktopMenus(), event);
    if (item) { event.preventDefault(); item.action(); }
  }
</script>

<svelte:window onkeydown={keydown} />

<div class="shell pebble-shell">
  <Wallpaper {os} />
  <DesktopIcons bind:this={desk} {os} {entries} cell={CELL} margin={MARGIN} fromRight binName="Trash" />
  {@render windows()}
  <div class="pb-menubar">
    <MenuBar {os} {menus} class="pb-bar" />
    <span class="pb-clock" data-tip={os.now.toLocaleDateString("en-US", {weekday: "long", month: "long", day: "numeric", year: "numeric"})}>{clockText(os.now, os.settings.clock24)}</span>
  </div>
  <div class="pb-corners" aria-hidden="true"></div>
</div>

<style>
  .shell { position: absolute; inset: 0; overflow: hidden; }
  .pb-menubar { position: absolute; left: 0; right: 0; top: 0; z-index: 50000; display: flex; }
  .pb-menubar :global(.pb-bar) { flex: 1; }
  .pb-menubar :global(.pb-bar .r-menubar-item:last-child) { margin-left: auto; }
  .pb-clock { position: absolute; top: 0; pointer-events: auto; }
  .pb-corners { position: absolute; inset: 0; z-index: 99990; pointer-events: none; }
</style>
