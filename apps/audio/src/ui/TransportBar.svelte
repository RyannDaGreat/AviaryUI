<script>
  /**
   * The transport and edit bar: go to start, play, stop, record, go to end, loop; the playhead time; cut, copy, paste,
   * trim, silence; undo and redo; and the tool choice (select, time-shift, envelope) at the right.
   */
  import {session} from "../state.svelte.js";
  import {command} from "../commands.js";
  import {formatTime} from "../audio/model.js";

  const TOOLS = [{id: "select", label: "Select", icon: "mdi:cursor-text", keys: "1"}, {id: "shift", label: "Time shift", icon: "mdi:arrow-left-right", keys: "2"},
    {id: "envelope", label: "Envelope", icon: "mdi:vector-polyline", keys: "3"}];
  /** @type {[string, string, string?][]} command id, icon override, class */
  const EDIT = ["cut", "copy", "paste", "trim", "silence"];
  const HISTORY = ["undo", "redo"];

  /** Query. Tooltip text of a command: its name and shortcut. @example hint(command("undo")) // "Undo (Ctrl+Z)" */
  const hint = c => c.keys ? `${c.label} (${c.keys})` : c.label;
</script>

{#snippet button(id, extra = {})}
  {@const c = command(id)}
  <button class="theme-control icon-button {extra.class ?? ''}" type="button" title={hint(c)} aria-label={c.label} aria-pressed={extra.pressed} class:active={extra.pressed}
    disabled={c.can ? !c.can() : false} onclick={c.run}><iconify-icon icon={extra.icon ?? c.icon}></iconify-icon></button>
{/snippet}

<div class="theme-toolbar" aria-label="Transport bar">
  {@render button("toStart")}
  {@render button("play", {pressed: session.playing && !session.recording, icon: session.playing && !session.recording ? "mdi:pause" : "mdi:play"})}
  {@render button("stop")}
  {@render button("record", {pressed: session.recording, class: "record"})}
  {@render button("toEnd")}
  {@render button("loop", {pressed: session.loop})}
  <span class="joined-control bar-readout sq-4 clock" role="timer" aria-label="Position">{formatTime(session.playhead, session.rate)}</span>
  {#each EDIT as id}{@render button(id)}{/each}
  {#each HISTORY as id}{@render button(id)}{/each}
  <span class="bar-fill"></span>
  {#each TOOLS as tool}
    <button class="theme-control icon-button" class:active={session.tool === tool.id} type="button" aria-pressed={session.tool === tool.id} title="{tool.label} tool ({tool.keys})" aria-label="{tool.label} tool"
      onclick={() => { session.tool = tool.id; }}><iconify-icon icon={tool.icon}></iconify-icon></button>
  {/each}
</div>

<style>
  .record iconify-icon { color: var(--recording); }
  .clock { font-size: var(--font-size-normal); color: var(--text); }
</style>
