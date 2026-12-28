<!--
  Sounds: turn system sounds on or off, and listen to each event's sound and the startup and shutdown music.
-->
<script>
  import {SOUND_NAMES, playSfx} from "../../os/sfx.js";
  import {chime} from "../../boot/chimes.js";

  let {os, win, draft = $bindable(), onchange} = $props();

  const LABELS = {ding: "Default beep", error: "Critical stop", warning: "Exclamation", notify: "Notification", minimize: "Minimize",
    maximize: "Maximize", restore: "Restore", bin: "Empty bin", click: "Menu click"};
  let selected = $state("ding");

  /** Command. Plays a sound from the list (even when system sounds are off: this is a preview). */
  function preview(name) {
    if (name === "startup" || name === "shutdown") return chime(os.skin, name);
    playSfx(name, os.skin);
  }
</script>

<div class="sounds">
  <label class="r-check"><input type="checkbox" checked={draft.sounds} onchange={event => { draft.sounds = event.currentTarget.checked; onchange?.(); }} />Play system sounds</label>
  <span>Events:</span>
  <div class="r-list list" role="listbox" aria-label="Events">
    {#each [...SOUND_NAMES, "startup", "shutdown"] as name}
      <div class={["r-item", "event", {sel: selected === name}]} role="option" tabindex="-1" aria-selected={selected === name}
        onclick={() => selected = name} ondblclick={() => preview(name)} onkeydown={event => { if (event.key === "Enter") preview(name); }}>
        <img src={os.icon("speaker", 16)} alt="" />{LABELS[name] ?? (name === "startup" ? `Start ${os.def.name}` : `Exit ${os.def.name}`)}
      </div>
    {/each}
  </div>
  <div class="row"><span class="fill"></span><button type="button" class="r-btn" onclick={() => preview(selected)}>▶ Play</button></div>
</div>

<style>
  .sounds { --gap: 6px; display: flex; flex-direction: column; gap: var(--gap); height: 100%; }
  .list { flex: 1; min-height: 0; }
  .event { display: flex; align-items: center; gap: var(--gap); }
  .event img { image-rendering: pixelated; }
  .row { display: flex; gap: var(--gap); }
  .fill { flex: 1; }
</style>
