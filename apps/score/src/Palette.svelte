<!--
  Palette: the side panel of notation tiles, in collapsible sections. Every tile is a registered command, so a click does
  exactly what the menu item and the shortcut do. Tiles that need a selection are dimmed until one exists.
-->
<script>
  import TileGrid from './TileGrid.svelte';

  const KEYS = [[0, 'C'], [1, 'G'], [2, 'D'], [3, 'A'], [4, 'E'], [5, 'B'], [6, 'F#'], [7, 'C#'], [-1, 'F'], [-2, 'Bb'], [-3, 'Eb'], [-4, 'Ab'], [-5, 'Db'], [-6, 'Gb'], [-7, 'Cb']];
  const TIMES = [[2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [2, 2], [3, 2], [3, 8], [6, 8], [9, 8], [12, 8]];
  const SECTIONS = [
    {title: 'Notes', tiles: [
      ...[7, 6, 5, 4, 3, 2, 1].map(digit => ({id: `duration-${digit}`, label: {7: 'Whole note', 6: 'Half note', 5: 'Quarter note', 4: 'Eighth note', 3: '16th note', 2: '32nd note', 1: '64th note'}[digit], icon: {7: 'mdi:music-note-whole', 6: 'mdi:music-note-half', 5: 'mdi:music-note-quarter', 4: 'mdi:music-note-eighth', 3: 'mdi:music-note-sixteenth', 2: 'mdi:music-note-sixteenth', 1: 'mdi:music-note-sixteenth'}[digit]})),
      {id: 'dot', label: 'Dotted note', icon: 'mdi:circle-small'}, {id: 'rest', label: 'Rest', icon: 'mdi:music-rest-quarter'},
      {id: 'sharp', label: 'Sharp', icon: 'mdi:music-accidental-sharp'}, {id: 'flat', label: 'Flat', icon: 'mdi:music-accidental-flat'}, {id: 'natural', label: 'Natural', icon: 'mdi:music-accidental-natural'},
      {id: 'tie', label: 'Tie', squares: 2}, {id: 'slur', label: 'Slur', squares: 2}, {id: 'grace', label: 'Grace note', squares: 3},
    ]},
    {title: 'Dynamics', tiles: [...['ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff', 'sfz', 'fp'].map(name => ({id: `dynamic-${name}`, label: name, text: name, squares: 1, raw: true, italic: true, tight: true})),
      {id: 'crescendo', label: 'Crescendo'}, {id: 'diminuendo', label: 'Diminuendo'}]},
    {title: 'Articulation', tiles: [...['staccato', 'accent', 'tenuto', 'marcato', 'staccatissimo'].map(name => ({id: `artic-${name}`, label: name[0].toUpperCase() + name.slice(1)})),
      {id: 'fermata', label: 'Fermata'}, {id: 'arpeggio', label: 'Arpeggio'}]},
    {title: 'Ornaments', tiles: ['trill', 'mordent', 'inverted-mordent', 'turn', 'tremolo'].map(name => ({id: `orn-${name}`, label: {trill: 'Trill', mordent: 'Mordent', 'inverted-mordent': 'Inv. mordent', turn: 'Turn', tremolo: 'Tremolo'}[name]}))},
    {title: 'Tuplets', tiles: [2, 3, 4, 5, 6, 7, 9].map(count => ({id: `tuplet-${count}`, label: {2: 'Duplet', 3: 'Triplet', 4: 'Quadruplet', 5: 'Quintuplet', 6: 'Sextuplet', 7: 'Septuplet', 9: 'Nonuplet'}[count], text: String(count), squares: 1, raw: true, tight: true}))},
    {title: 'Clefs', tiles: [['treble', 'mdi:music-clef-treble'], ['bass', 'mdi:music-clef-bass'], ['alto', 'mdi:music-clef-alto'], ['tenor', 'mdi:music-clef-tenor']].map(([name, icon]) => ({id: `clef-${name}`, label: `${name[0].toUpperCase()}${name.slice(1)} clef`, icon}))},
    {title: 'Key signatures', tiles: KEYS.map(([fifths, name]) => ({id: `key-${fifths}`, label: `${name} major`, text: name, squares: 1, raw: true, tight: true}))},
    {title: 'Time signatures', tiles: TIMES.map(([num, den]) => ({id: `time-${num}-${den}`, label: `${num}/${den}`, text: `${num}/${den}`, squares: 2, raw: true}))},
    {title: 'Tempo', tiles: [...['largo', 'adagio', 'andante', 'moderato', 'allegro', 'vivace', 'presto'].map(name => ({id: `tempo-${name}`, label: name[0].toUpperCase() + name.slice(1)})), {id: 'tempo-custom', label: 'Custom tempo'}]},
    {title: 'Bars and repeats', tiles: [{id: 'repeat-start', label: 'Repeat start'}, {id: 'repeat-end', label: 'Repeat end'}, {id: 'ending-1', label: 'First ending'}, {id: 'ending-2', label: 'Second ending'},
      {id: 'barline-double', label: 'Double bar'}, {id: 'barline-final', label: 'Final bar'}, {id: 'barline-normal', label: 'Normal bar'}, {id: 'rehearsal', label: 'Rehearsal mark'}]},
    {title: 'Text', tiles: [{id: 'chord-symbol', label: 'Chord symbol'}, {id: 'lyrics', label: 'Lyrics'}, {id: 'lyrics-verse-2', label: 'Lyrics, verse 2'}, {id: 'expression', label: 'Expression'}, {id: 'fingering', label: 'Fingering'}]},
  ];
  let closed = $state(new Set(['Ornaments', 'Clefs', 'Tempo', 'Text']));

  /** Command. Open or close a section. */
  function toggle(title) {
    const next = new Set(closed);
    if (next.has(title)) next.delete(title); else next.add(title);
    closed = next;
  }
</script>

<div class="palette">
  {#each SECTIONS as section (section.title)}
    <div class="theme-toolbar"><button type="button" class="theme-control head bar-fill" aria-expanded={!closed.has(section.title)} onclick={() => toggle(section.title)}>
      <iconify-icon icon={closed.has(section.title) ? 'mdi:chevron-right' : 'mdi:chevron-down'}></iconify-icon><span>{section.title}</span></button></div>
    {#if !closed.has(section.title)}<TileGrid tiles={section.tiles} />{/if}
  {/each}
</div>

<style>
  .palette { overflow-y: auto; flex: 1; min-height: var(--zero); }
  .head { justify-content: flex-start; }
</style>
