<script>
  /**
   * What the timeline shows before there is any audio: the four ways to begin (record, import, open a project, new
   * empty track) as square tiles, and the built-in demo sessions with a line about each.
   */
  import * as act from "../actions.js";
  import {session} from "../state.svelte.js";
  import {DEMOS} from "../demos/index.js";
  import {micUnavailableReason} from "../audio/recorder.js";

  const mic = micUnavailableReason();
  const STARTS = [
    {label: "Record", icon: "mdi:microphone", run: () => act.record(session.deviceId), hint: mic},
    {label: "Import", icon: "mdi:file-music-outline", run: () => act.importAudio()},
    {label: "Open", icon: "mdi:folder-open-outline", run: () => act.openProjectFile()},
    {label: "Empty track", icon: "mdi:plus", run: () => act.newTrack()},
  ];
</script>

<div class="start">
  <header>
    <iconify-icon icon="mdi:waveform" class="mark"></iconify-icon>
    <div>
      <h1>Penguin Audio</h1>
      <p>Record, import and edit sound. Drop audio files anywhere on this page.</p>
    </div>
  </header>
  <h2>Start</h2>
  <div class="tiles">
    {#each STARTS as start}
      <button class="theme-control tile" type="button" title={start.hint ?? undefined} onclick={start.run}><iconify-icon icon={start.icon}></iconify-icon>{start.label}</button>
    {/each}
  </div>
  {#if mic}<p class="note" role="note">{mic}</p>{/if}
  <h2>Demos</h2>
  <div class="demos">
    {#each DEMOS as demo}
      <button class="theme-control demo" type="button" onclick={() => act.openDemo(demo.id)}>
        <iconify-icon icon={demo.icon}></iconify-icon>
        <span class="name">{demo.name}</span>
        <span class="about">{demo.description}</span>
      </button>
    {/each}
  </div>
</div>

<style>
  .start { flex: none; padding: calc(2 * var(--space-large)); display: flex; flex-direction: column; gap: var(--space-medium); align-items: flex-start; }
  header { display: flex; align-items: center; gap: var(--space-large); margin-bottom: var(--space-medium); }
  .mark { --mark-size: calc(var(--toolbar-height) * 1.5); width: var(--mark-size); height: var(--mark-size); font-size: var(--mark-size); color: var(--accent); }  /* the kit fixes an icon's box to --icon-size, so the box grows with the glyph */
  h1 { margin: var(--zero); font-family: var(--font-label); font-weight: normal; font-size: calc(var(--font-size-normal) * 2); letter-spacing: var(--letter-spacing); text-transform: uppercase; }
  header p { margin: var(--zero); color: var(--muted); }
  h2 { margin: var(--space-medium) var(--zero) var(--zero); font-family: var(--font-label); font-weight: normal; font-size: var(--font-size-small); letter-spacing: var(--letter-spacing); text-transform: uppercase; color: var(--muted); }
  .tiles, .demos { display: flex; flex-wrap: wrap; gap: var(--space-large); }
  .tile { width: var(--tile-size); height: var(--tile-size); flex-direction: column; justify-content: center; border: var(--line-width) solid var(--line); }
  .tile iconify-icon { color: var(--accent); margin-bottom: var(--space-small); }  /* the kit already scales a button's icon (--button-icon-scale): a bigger font-size on top made it overlap the label */
  .demo { width: calc(2 * var(--tile-size) + var(--toolbar-step)); height: var(--tile-size); display: grid; grid-template-columns: var(--toolbar-height) 1fr; grid-template-rows: auto 1fr; align-content: center; text-align: left; border: var(--line-width) solid var(--line); text-transform: none; gap: var(--zero) var(--space-small); padding: var(--zero) var(--space-medium) var(--zero) var(--space-small); }
  .demo iconify-icon { grid-row: 1 / 3; align-self: center; justify-self: center; color: var(--accent); }
  .demo .name { align-self: end; font-family: var(--font-label); text-transform: uppercase; font-size: var(--font-size-small); letter-spacing: var(--letter-spacing); }
  .demo .about { align-self: start; color: var(--muted); font-size: var(--font-size-small); letter-spacing: normal; line-height: 1.4; margin-top: var(--space-small); }
  .note { margin: var(--zero); color: var(--muted); font-size: var(--font-size-small); max-width: calc(8 * var(--tile-size)); }
</style>
