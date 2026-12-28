<!--
  Playable keyboard display: press a key to play it, slide across keys to glide between them. Held notes (from any source:
  mouse, computer keyboard, MIDI) light up.
-->
<script>
  const WHITE = [0, 2, 4, 5, 7, 9, 11];  // semitones of the white keys in an octave
  const BLACK = [1, 3, -1, 6, 8, 10, -1];  // black key to the right of each white key (-1: none)
  const BLACK_WIDTH = 0.6;  // black key width as a fraction of a white key
  const BLACK_HEIGHT = 0.6;  // black key length as a fraction of the keyboard height

  let {base = 48, octaves = 2, notes = [], onnote} = $props();

  let pressed = $state(null);  // note held by the pointer
  const whites = $derived(Array.from({length: octaves * 7 + 1}, (_, i) => base + Math.floor(i / 7) * 12 + WHITE[i % 7]));
  const blacks = $derived(Array.from({length: octaves * 7}, (_, i) => BLACK[i % 7] < 0 ? null : {note: base + Math.floor(i / 7) * 12 + BLACK[i % 7], slot: i}).filter(Boolean));
  const lit = $derived(new Set([...notes, ...(pressed === null ? [] : [pressed])]));

  /** Command. Move the pointer's note to `note` (or release with null). */
  function press(note) {
    if (note === pressed) return;
    if (pressed !== null) onnote(pressed, false);
    pressed = note;
    if (note !== null) onnote(note, true);
  }

  /** Query. The key note under a pointer event, or null. */
  function noteAt(event) {
    const key = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-note]");
    return key ? Number(key.dataset.note) : null;
  }

  /** Command. Press the key under the pointer and capture the pointer for glides. */
  function down(event) {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    press(noteAt(event));
  }
</script>

<div class="keys" role="group" aria-label="Keyboard" onpointerdown={down} onpointermove={event => pressed !== null && press(noteAt(event))}
  onpointerup={() => press(null)} onpointercancel={() => press(null)} style:--whites={whites.length}>
  {#each whites as note, i}
    <div class="white" class:lit={lit.has(note)} data-note={note} style:left="calc({i} * var(--full) / var(--whites))" role="presentation"></div>
  {/each}
  {#each blacks as b}
    <div class="black" class:lit={lit.has(b.note)} data-note={b.note} role="presentation"
      style:left="calc(({b.slot} + 1 - {BLACK_WIDTH / 2}) * var(--full) / var(--whites))" style:width="calc({BLACK_WIDTH} * var(--full) / var(--whites))"
      style:height="{BLACK_HEIGHT * 100}%"></div>
  {/each}
</div>

<style>
  .keys { position: relative; width: var(--full); height: var(--full); background: var(--line); touch-action: none; cursor: pointer; }
  .white { position: absolute; top: var(--zero); bottom: var(--zero); width: calc(var(--full) / var(--whites) + var(--line-width)); background: var(--key-white); border: var(--line-width) solid var(--line); }
  .black { position: absolute; top: var(--zero); background: var(--key-black); border: var(--line-width) solid var(--line); z-index: 1; }
  .white.lit, .black.lit { background: var(--accent); }
</style>
