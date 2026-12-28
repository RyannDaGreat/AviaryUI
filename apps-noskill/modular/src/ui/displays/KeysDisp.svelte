<script>
  import { UI, S, noteOn, noteOff, controller, toast } from '../../lib/store.svelte.js';
  import { enableMidi } from '../../lib/midi.js';
  let { mod } = $props();
  const WHITE_PC = [0, 2, 4, 5, 7, 9, 11];
  const BLACK = { 1: 0, 3: 1, 6: 3, 8: 4, 10: 5 };
  const KW = 15, KH = 58;
  const base = $derived(UI.kbBase ?? 60);
  const whites = $derived(Array.from({ length: 15 }, (_, i) => base + Math.floor(i / 7) * 12 + WHITE_PC[i % 7]));
  const blacks = $derived.by(() => {
    const out = [];
    for (let o = 0; o < 2; o++) for (const [pc, pos] of Object.entries(BLACK)) out.push({ note: base + o * 12 + +pc, x: (o * 7 + pos) * KW + KW * 0.68 });
    return out;
  });
  let held = null;
  function down(e, note) {
    e.stopPropagation(); e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    held = note; noteOn(note, 0.5 + 0.5 * Math.min(1, Math.max(0, (e.offsetY || 20) / KH)));
  }
  function up(e) { if (held !== null) { noteOff(held); held = null; } }
  function enter(e, note) { if (e.buttons && held !== null && held !== note) { noteOff(held); held = note; noteOn(note, 0.8); } }

  // pitch bend (springs back) & mod wheel
  let bend = $state(0), modv = $state(0);
  function wheelDown(e, which) {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    wheelMove(e, which);
  }
  function wheelMove(e, which) {
    if (!(e.buttons & 1)) return;
    const r = e.currentTarget.getBoundingClientRect();
    const t = 1 - Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    if (which === 'bend') { bend = t * 2 - 1; if (Math.abs(bend) < 0.06) bend = 0; controller('bend', bend); }
    else { modv = t; controller('mod', modv); }
  }
  function wheelUp(e, which) { if (which === 'bend') { bend = 0; controller('bend', 0); } }
  const midi = $derived(UI.midi);
</script>

<div class="keysdisp">
  <div class="keyrow">
    <div class="wheels">
      <div class="wheel" role="slider" tabindex="-1" aria-label="Pitch bend" aria-valuenow={bend} title="Pitch bend" onpointerdown={(e) => wheelDown(e, 'bend')} onpointermove={(e) => wheelMove(e, 'bend')} onpointerup={(e) => wheelUp(e, 'bend')}><i style="bottom:{(bend * 0.5 + 0.5) * 100}%"></i></div>
      <div class="wheel" role="slider" tabindex="-1" aria-label="Mod wheel" aria-valuenow={modv} title="Mod wheel" onpointerdown={(e) => wheelDown(e, 'mod')} onpointermove={(e) => wheelMove(e, 'mod')} onpointerup={(e) => wheelUp(e, 'mod')}><i style="bottom:{modv * 100}%"></i></div>
    </div>
    <div class="piano" style="width:{15 * KW}px;height:{KH}px">
      {#each whites as n, i}
        <div class={['pk w', (UI.keysDown[n]) && 'down']} style="left:{i * KW}px;width:{KW - 1}px;height:{KH}px" data-note={n}
          onpointerdown={(e) => down(e, n)} onpointerup={up} onpointercancel={up} onpointerenter={(e) => enter(e, n)} role="button" tabindex="-1" aria-label="key {n}">
          {#if n % 12 === 0}<span>C{Math.floor(n / 12) - 1}</span>{/if}
        </div>
      {/each}
      {#each blacks as b}
        <div class={['pk b', (UI.keysDown[b.note]) && 'down']} style="left:{b.x}px;width:{KW * 0.62}px;height:{KH * 0.62}px" data-note={b.note}
          onpointerdown={(e) => down(e, b.note)} onpointerup={up} onpointercancel={up} onpointerenter={(e) => enter(e, b.note)} role="button" tabindex="-1" aria-label="key {b.note}"></div>
      {/each}
    </div>
  </div>
  <div class="keyfoot">
    <span class="hint">type on A-K · Z/X octave</span>
    <button class={['midibtn', (midi.state === 'on') && 'on']} onclick={enableMidi} title={midi.msg}>
      MIDI {midi.state === 'on' ? '● ' + (midi.inputs.length || 0) : midi.state === 'unavailable' ? '✕' : '○'}
    </button>
  </div>
  {#if midi.state !== 'idle'}<div class="midimsg">{midi.msg}</div>{/if}
</div>
