<script>
  import { UI } from '../lib/store.svelte.js';
  const mac = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform);
  const C = mac ? '⌘' : 'Ctrl';
  const groups = [
    ['Patching', [['Drag jack → jack', 'Create a cable (outputs are the filled jacks)'], ['Drag from a patched input', 'Pick the cable up to re-patch or drop on empty space to remove it'], ['Click a cable', 'Select it: change its colour or delete it (Del)'], ['Several cables into one input', 'They are summed (mixed)']]],
    ['Knobs & sliders', [['Drag up / down', 'Change value'], ['Shift + drag', 'Fine control (10× slower)'], ['Double-click', 'Reset to default'], ['Click the readout', 'Type an exact value (e.g. 440, 2k, 120ms)'], ['Mouse wheel', 'Nudge (Shift = fine) · arrow keys when focused']]],
    ['Rack', [['Drag empty space', 'Pan'], ['Mouse wheel / pinch', 'Zoom at the pointer (Shift+wheel pans)'], ['Shift + drag', 'Marquee-select modules'], ['Drag a module header', 'Move (all selected move together)'], ['Double-click empty rack or /', 'Add a module (search)'], ['Right-click a module', 'Duplicate / delete']]],
    ['Keyboard', [['A W S E D F T G Y H U J K O L P ;', 'Play notes (a Keyboard module must be in the patch)'], ['Z / X', 'Octave down / up for the computer keyboard'], ['Space', 'Start / pause audio'], ['Alt+R', 'Record output to WAV'], [C + '+Z / ' + C + '+Shift+Z', 'Undo / redo'], [C + '+S / ' + C + '+O', 'Save / open patch'], [C + '+C / V / D / A', 'Copy / paste / duplicate / select all'], ['Del', 'Delete selection or selected cable'], ['Home · + · − · 0', 'Fit · zoom in · zoom out · 100%'], ['Alt+N · Alt+T · Alt+P', 'New patch · tidy layout · panic'], ['F1 or ?', 'This help']]],
  ];
</script>

<div class="overlay" role="presentation" onpointerdown={() => (UI.help = false)}>
  <div class="helpbox" role="dialog" aria-label="Keyboard shortcuts and tips" tabindex="-1" onpointerdown={(e) => e.stopPropagation()}>
    <button class="closex" onclick={() => (UI.help = false)} aria-label="Close help">×</button>
    <h2>Shortcuts &amp; tips</h2>
    <div class="helpgrid">
      {#each groups as [title, rows]}
        <section>
          <h3>{title}</h3>
          <dl>{#each rows as [k, v]}<dt>{k}</dt><dd>{v}</dd>{/each}</dl>
        </section>
      {/each}
    </div>
    <p class="fine">Signals: pitch is 1 V/oct (0 V = C4), gates/triggers are 0↔1, audio is ±1. Everything you hear is generated sample-by-sample by an engine running in an AudioWorklet (or a compatibility fallback on plain http).</p>
  </div>
</div>
