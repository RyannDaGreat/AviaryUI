<script>
  import { app } from '../lib/app.svelte.js';
  import { envNote } from '../lib/fileio.js';
  const shortcuts = [
    ['Run / restart cart', 'F5 or Ctrl+Enter'],
    ['Stop the cart', 'Esc'],
    ['Pause / resume', 'F6'],
    ['Full-screen play', 'Alt+Enter'],
    ['Save cartridge PNG', 'Ctrl+S'],
    ['Open cartridge', 'Ctrl+O'],
    ['New cart', 'Alt+N'],
    ['Undo / redo (any editor)', 'Ctrl+Z / Ctrl+Y (or Ctrl+Shift+Z)'],
    ['Switch tool tab', 'Alt+1 … Alt+5'],
    ['Capture cartridge label', 'F7'],
    ['Screenshot', 'F8'],
    ['Record / save GIF (max 20 s)', 'F9'],
    ['This help', 'F1'],
    ['Code: comment line', 'Ctrl+/'],
    ['Code: duplicate line', 'Ctrl+D'],
    ['Code: find', 'Ctrl+F'],
    ['Code: indent / outdent', 'Tab / Shift+Tab'],
    ['Code: autocomplete API', 'Ctrl+Space, then Tab/Enter'],
    ['Sprites: tools', 'P pencil · E eraser · F fill · L line · R rect · C circle · I pick · S select'],
    ['Sprites: flip / rotate', 'H / V / O'],
    ['Map: tools', 'P pencil · E eraser · F fill · R rect · I pick · S select'],
    ['SFX: play / stop', 'Space'],
    ['Tracker: notes', 'Z S X D C V G B H N J M (low octave) · Q 2 W 3 E R 5 T 6 Y 7 U (high)'],
    ['Tracker: play / stop', 'Space (song) · Shift+Space (pattern)'],
    ['Tracker: note-off / clear', '` (backquote) / Delete'],
    ['Game: player 1', 'Arrows · Z/C/Space = A · X/V = B · Enter = Start'],
    ['Game: player 2', 'W A S D · F = A · G = B · H = Start'],
  ];
  const specs = [
    ['Screen', '128 × 128 pixels, 16 fixed colours (Antarctic palette), remappable via pal()'],
    ['Sprites', '256 sprites of 8×8 on a 128×128 sheet, 8 flag bits per sprite'],
    ['Map', '128 × 64 tiles (tile 0 = empty), drawn with map()'],
    ['Sound', '4 channels · 8 waveforms · 64 SFX slots × 32 steps · 8 step effects'],
    ['Music', '16 instruments (ADSR), 64 patterns × 32 rows × 4 channels, order list with loop'],
    ['Code', 'Lua 5.3 (fengari); init() / update() / draw() at 60 fps; 64K characters'],
    ['Input', 'Two players: keyboard, gamepads, on-screen pad, mouse()'],
    ['Cartridge', 'PNG image 320 px wide; the data is hidden in the two low bits of each colour channel (≈0.75 bytes per pixel) with a CRC. Also .pgn (raw) and .lua export.'],
  ];
</script>

<div class="scrim" role="dialog" tabindex="-1" aria-label="Help" onpointerdown={(e) => { if (e.target === e.currentTarget) app.modal = null; }}>
  <div class="box panel">
    <div class="hd">
      <h2 class="pix">Help</h2>
      <button class="btn small" class:on={app.helpTopic === 'keys'} onclick={() => (app.helpTopic = 'keys')}>Shortcuts</button>
      <button class="btn small" class:on={app.helpTopic === 'specs'} onclick={() => (app.helpTopic = 'specs')}>Specs &amp; files</button>
      <span class="sp"></span>
      <button class="btn small" onclick={() => (app.modal = null)}>Close (Esc)</button>
    </div>
    {#if app.helpTopic === 'keys'}
      <table>
        <tbody>
          {#each shortcuts as [a, b]}<tr><td>{a}</td><td><span class="kbd">{b}</span></td></tr>{/each}
        </tbody>
      </table>
    {:else}
      <table>
        <tbody>
          {#each specs as [a, b]}<tr><td class="k">{a}</td><td>{b}</td></tr>{/each}
        </tbody>
      </table>
      <p class="note">Saving &amp; loading: {envNote() || 'your browser supports the File System Access API, so Save and Open use native file dialogs.'}</p>
    {/if}
  </div>
</div>

<style>
  .scrim { position: fixed; inset: 0; z-index: 600; background: #000b; display: flex; align-items: center; justify-content: center; }
  .box { width: min(760px, 94vw); max-height: 88vh; overflow: auto; padding: 14px 18px; border-color: var(--ice); box-shadow: 6px 6px 0 #000a; }
  .hd { display: flex; gap: 8px; align-items: center; margin-bottom: 10px; }
  h2 { margin: 0 12px 0 0; color: var(--beak); font-size: 16px; }
  .sp { flex: 1; }
  table { border-collapse: collapse; width: 100%; }
  td { padding: 3px 8px 3px 0; border-bottom: 1px solid var(--line); vertical-align: top; }
  td.k { color: var(--ice); white-space: nowrap; width: 90px; }
  .note { color: var(--beak); margin-top: 10px; }
</style>
