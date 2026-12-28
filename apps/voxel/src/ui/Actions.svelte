<!-- The "More" sheet of the touch pads: every game action that has no pad button, as a big tile, so no action needs a keyboard. -->
<script>
  import {onMount} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {ACTIONS} from "../game/input.js";
  import {padsFor, sheetActions} from "../game/touch/pads.js";

  let {game, hud, onclose, onspecial} = $props();
  let modal;
  onMount(() => modal.open());
  export const close = () => modal.close();

  /** The word and icon of each action's tile. An action not listed gets its settings label and a plain icon. */
  const TILE = {
    drop: ["Drop", "mdi:arrow-down-box"], lamp: ["Hand light", "mdi:flashlight"], mode: ["Mode", "mdi:hammer-wrench"], debug: ["Debug", "mdi:bug-outline"], perfReport: ["Report", "mdi:speedometer"],
    camera: ["Camera", "mdi:camera-flip-outline"], camera2: ["Camera 2", "mdi:camera-switch-outline"], reload: ["Reload", "mdi:reload"], vehicle: ["Ride", "mdi:car"], nav: ["Navigation", "mdi:compass-outline"],
    rocket: ["Rocket", "mdi:rocket-launch-outline"], hail: ["Hail shuttle", "mdi:hand-wave-outline"], spectator: ["Spectator", "mdi:ghost-outline"], photo: ["Photo mode", "mdi:camera"],
    inspect: ["Inspect", "mdi:magnify"], weaponWheel: ["Last weapon", "mdi:swap-horizontal"], buddy: ["Buddy", "mdi:paw"], buddyNext: ["Next buddy", "mdi:paw-outline"], pick: ["Pick block", "mdi:eyedropper"],
  };
  /** Tiles that are not one action: they open an app panel or press an action with a modifier. `special` goes to App.svelte. */
  const EXTRA = [
    {id: "dropStack", label: "Drop stack", icon: "mdi:package-down", run: () => game.input.tapAction("drop", "Ctrl")},
    {id: "places", label: "Warp", icon: "mdi:map-marker-star", special: "places"},
    {id: "locate", label: "Find", icon: "mdi:map-search", special: "locate"},
    {id: "items", label: "Item list", icon: "mdi:view-grid", special: "items"},
    {id: "noise", label: "Noise view", icon: "mdi:blur", special: "noise"},
    {id: "fullscreen", label: "Fullscreen", icon: "mdi:fullscreen", special: "fullscreen"},
    {id: "layout", label: "Move buttons", icon: "mdi:cursor-move", special: "layout"},
    {id: "palette", label: "All commands", icon: "mdi:console-line", special: "palette"},
  ];
  /** Actions with no use as a tap: a held key (sprint) or one the stick and pads already do. */
  const HELD_ONLY = new Set(["sprint"]);

  const pads = $derived(padsFor(hud.touch.context, hud.touch));
  const tiles = $derived([
    ...sheetActions(ACTIONS, pads).filter(a => !HELD_ONLY.has(a.id)).map(a => ({id: a.id, label: TILE[a.id]?.[0] ?? a.label, icon: TILE[a.id]?.[1] ?? "mdi:gesture-tap", title: a.label, run: () => game.input.tapAction(a.id)})),
    ...EXTRA,
  ]);
  /** Command. Closes the sheet, then (after the game has taken the screen back) does the tile's action: a game action read while the sheet is open would be forgotten. */
  function pick(tile) {
    modal.close();
    setTimeout(() => { if (tile.special) onspecial(tile.special); else tile.run(); }, RESUME_WAIT_MS);
  }
  /** The sheet's close goes back to the game; the action waits this long so the game is live again when it presses. */
  const RESUME_WAIT_MS = 120;
</script>

<Modal bind:this={modal} title="More actions" class="wide" cancel="Close" {onclose}>
  <div class="tiles">
    {#each tiles as tile (tile.id)}
      <div class="joined-controls"><button class="theme-control tile" type="button" title={tile.title ?? tile.label} onclick={() => pick(tile)}><iconify-icon icon={tile.icon}></iconify-icon><span class="tile-name">{tile.label}</span></button></div>
    {/each}
  </div>
</Modal>
