<script>
  import Modal from './Modal.svelte';
  let { onclose } = $props();
  let tab = $state('play');
</script>

<Modal title="Controls & shortcuts" {onclose} width={760} testid="help-dialog">
  <div class="tabs">
    <button class={tab === 'play' && 'on'} onclick={() => (tab = 'play')}>Playing</button>
    <button class={tab === 'edit' && 'on'} onclick={() => (tab = 'edit')}>Level editor</button>
    <button class={tab === 'tips' && 'on'} onclick={() => (tab = 'tips')}>Tips</button>
  </div>
  {#if tab === 'play'}
    <div class="two">
      <table>
        <thead><tr><th colspan="2">Keyboard</th></tr></thead>
        <tbody>
          <tr><td><kbd>←</kbd> <kbd>→</kbd> / <kbd>A</kbd> <kbd>D</kbd></td><td>Move (hold the run key to sprint)</td></tr>
          <tr><td><kbd>Space</kbd> / <kbd>Z</kbd> / <kbd>K</kbd> / <kbd>↑</kbd></td><td>Jump — hold for height, tap for a hop</td></tr>
          <tr><td><kbd>X</kbd> / <kbd>Shift</kbd> / <kbd>J</kbd></td><td>Run · throw snowball (Snow Orb)</td></tr>
          <tr><td><kbd>↓</kbd> / <kbd>S</kbd></td><td>Duck · belly-slide when running · climb down</td></tr>
          <tr><td><kbd>↑</kbd> / <kbd>W</kbd> at a ladder</td><td>Climb</td></tr>
          <tr><td><kbd>↓</kbd> + <kbd>Space</kbd> on a plank</td><td>Drop through one-way planks</td></tr>
          <tr><td><kbd>Esc</kbd> / <kbd>P</kbd></td><td>Pause · <kbd>R</kbd> restart level · <kbd>M</kbd> mute</td></tr>
        </tbody>
      </table>
      <table>
        <thead><tr><th colspan="2">Gamepad (standard mapping)</th></tr></thead>
        <tbody>
          <tr><td>Stick / D-pad</td><td>Move, duck, climb</td></tr>
          <tr><td>A / Y / LB</td><td>Jump</td></tr>
          <tr><td>X / B / RB / RT</td><td>Run · snowball</td></tr>
          <tr><td>Start</td><td>Pause</td></tr>
          <tr><td>Back / Select</td><td>Restart level</td></tr>
        </tbody>
      </table>
    </div>
    <p class="note">Wall-jump: press toward a wall while falling to slide, then jump. Stomp most enemies — but never Spike Urchins or Ice Slammers.</p>
  {:else if tab === 'edit'}
    <div class="two">
      <table>
        <thead><tr><th colspan="2">Tools</th></tr></thead>
        <tbody>
          <tr><td><kbd>B</kbd> <kbd>E</kbd> <kbd>L</kbd> <kbd>R</kbd> <kbd>F</kbd></td><td>Pencil · Eraser · Line · Rectangle · Fill</td></tr>
          <tr><td><kbd>S</kbd> <kbd>I</kbd> <kbd>H</kbd> <kbd>T</kbd></td><td>Select · Eyedropper · Pan · Test-from-spot</td></tr>
          <tr><td><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd></td><td>Layer: background · main · foreground</td></tr>
          <tr><td>Right-click</td><td>Erase (tiles and objects)</td></tr>
          <tr><td>Wheel · <kbd>+</kbd> <kbd>-</kbd></td><td>Zoom · <kbd>Home</kbd> fits the level</td></tr>
          <tr><td><kbd>Space</kbd>+drag / middle-drag</td><td>Pan · arrow keys also pan</td></tr>
        </tbody>
      </table>
      <table>
        <thead><tr><th colspan="2">Actions</th></tr></thead>
        <tbody>
          <tr><td><kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Y</kbd></td><td>Undo / redo</td></tr>
          <tr><td><kbd>Ctrl</kbd>+<kbd>S</kbd> / <kbd>O</kbd></td><td>Save / open a file</td></tr>
          <tr><td><kbd>Ctrl</kbd>+<kbd>C</kbd> <kbd>X</kbd> <kbd>V</kbd></td><td>Copy · cut · paste a selection</td></tr>
          <tr><td><kbd>Del</kbd></td><td>Delete selection / object</td></tr>
          <tr><td><kbd>P</kbd> · <kbd>Shift</kbd>+<kbd>P</kbd></td><td>Play-test from start · from cursor</td></tr>
          <tr><td><kbd>G</kbd> · <kbd>M</kbd></td><td>Toggle grid · minimap</td></tr>
        </tbody>
      </table>
    </div>
  {:else}
    <ul class="tips">
      <li>Every level needs a <b>Penguin start</b> and an <b>Igloo goal</b>. The editor warns you if one is missing.</li>
      <li>Select a moving platform or saw with the <b>Select</b> tool to set its range, speed and direction — its path is drawn in yellow.</li>
      <li>Locked doors need a key of the same colour. Put a solid column above a door so players cannot jump over it.</li>
      <li>Decor tiles can go on the background or foreground layer; foreground decor draws in front of the penguin.</li>
      <li>Jumps reach about 4½ tiles high. Gaps up to 4 tiles are walkable; up to 6 need a run; 7+ needs a Wing Feather.</li>
      <li>Everything you do is auto-saved in this browser. Use <b>File → Save</b> to keep a copy as a file you can share.</li>
    </ul>
  {/if}
</Modal>

<style>
  .tabs { display: flex; gap: 6px; margin-bottom: 12px; }
  .tabs button { background: var(--bg1); border: 1px solid var(--line); border-radius: 8px; padding: 6px 14px; color: var(--dim); font-weight: 600; }
  .tabs button.on { color: var(--accent2); border-color: var(--accent2); background: #2a2210; }
  .two { display: grid; grid-template-columns: 1.4fr 1fr; gap: 18px; }
  table { border-collapse: collapse; width: 100%; font-size: 13px; }
  th { text-align: left; color: var(--accent); padding: 4px 6px; border-bottom: 1px solid var(--line2); }
  td { padding: 5px 6px; vertical-align: top; border-bottom: 1px solid rgba(60, 82, 160, .3); } td:first-child { white-space: nowrap; }
  .note { color: var(--dim); font-size: 13px; margin: 14px 0 0; }
  .tips { line-height: 1.6; padding-left: 20px; margin: 0; font-size: 14px; }
  @media (max-width: 720px) { .two { grid-template-columns: 1fr; } }
</style>
