<script>
  import { THEMES, THEME_LIST, BACKDROPS, MUSIC } from '../lib/defs.js';
  import { LIMITS } from '../lib/level.js';
  import { playMusic, stopMusic, initAudio } from '../lib/audio.js';
  import { untrack } from 'svelte';
  import Modal from './Modal.svelte';

  // mode 'new' creates a level; 'settings' edits the open level.
  let { mode = 'settings', level = null, onapply, onclose } = $props();
  const L = untrack(() => level) || { name: 'Untitled level', author: '', theme: 'ice', backdrop: 'ice', parallax: 1, timeLimit: 0, music: 'frost', gravity: 1, w: 100, h: 20 };

  let name = $state(L.name), author = $state(L.author || ''), theme = $state(L.theme), backdrop = $state(L.backdrop);
  let parallax = $state(L.parallax), music = $state(L.music), gravity = $state(String(L.gravity));
  let tMin = $state(Math.floor((L.timeLimit || 0) / 60)), tSec = $state((L.timeLimit || 0) % 60);
  let w = $state(L.w), h = $state(L.h);
  let anchorX = $state('left'), anchorY = $state('bottom');
  let followTheme = $state(untrack(() => mode) === 'new');
  let previewing = $state(false);
  const presets = [['Small', 60, 16], ['Medium', 100, 20], ['Large', 160, 24], ['Tall', 50, 48], ['Huge', 240, 30]];

  function onTheme() { if (followTheme) { backdrop = THEMES[theme].backdrop; music = THEMES[theme].music; } }
  function preview() { initAudio(); if (previewing) { stopMusic(); previewing = false; } else { playMusic(music); previewing = true; } }
  function apply() {
    const ww = Math.max(LIMITS.minW, Math.min(LIMITS.maxW, Math.round(+w) || 80));
    const hh = Math.max(LIMITS.minH, Math.min(LIMITS.maxH, Math.round(+h) || 20));
    const timeLimit = Math.max(0, Math.min(3600, (Math.round(+tMin) || 0) * 60 + (Math.round(+tSec) || 0)));
    stopMusic();
    onapply({ name: name.trim() || 'Untitled level', author: author.trim(), theme, backdrop, parallax: +parallax, music, gravity: +gravity, timeLimit, w: ww, h: hh, anchorX, anchorY });
  }
  function close() { if (previewing) stopMusic(); onclose(); }
</script>

<Modal title={mode === 'new' ? 'New level' : 'Level settings'} onclose={close} width={640} testid="level-dialog">
  <form class="grid" onsubmit={(e) => { e.preventDefault(); apply(); }}>
    <label class="full"><span>Level name</span><input bind:value={name} maxlength="60" data-testid="lv-name" /></label>
    <label><span>Author</span><input bind:value={author} maxlength="40" /></label>
    <label><span>Theme (tiles)</span>
      <select bind:value={theme} onchange={onTheme} data-testid="lv-theme">{#each THEME_LIST as t}<option value={t}>{THEMES[t].name}</option>{/each}</select>
    </label>
    <label><span>Background</span>
      <select bind:value={backdrop} data-testid="lv-backdrop">{#each Object.entries(BACKDROPS) as [k, v]}<option value={k}>{v}</option>{/each}</select>
    </label>
    <label><span>Parallax strength <output>{(+parallax).toFixed(1)}</output></span><input type="range" min="0" max="1.5" step="0.1" bind:value={parallax} /></label>
    <label><span>Music</span>
      <span class="row"><select class="grow" bind:value={music} data-testid="lv-music">{#each Object.entries(MUSIC) as [k, v]}<option value={k}>{v}</option>{/each}</select>
        <button type="button" class="btn small" onclick={preview}>{previewing ? '■ Stop' : '▶ Listen'}</button></span>
    </label>
    <label><span>Time limit</span>
      <span class="row"><input type="number" min="0" max="60" bind:value={tMin} style="width:70px" data-testid="lv-tmin" /> min <input type="number" min="0" max="59" bind:value={tSec} style="width:70px" /> sec <span class="dim sm">(0 = none)</span></span>
    </label>
    <label><span>Gravity</span>
      <select bind:value={gravity}><option value="0.7">Moon (floaty)</option><option value="1">Normal</option><option value="1.25">Heavy</option></select>
    </label>
    <fieldset class="full">
      <legend>Size (tiles) — max {LIMITS.maxW}×{LIMITS.maxH}</legend>
      <div class="row wrap">
        {#each presets as [n, pw, ph]}<button type="button" class="btn small" onclick={() => { w = pw; h = ph; }}>{n} {pw}×{ph}</button>{/each}
      </div>
      <div class="row" style="margin-top:8px">
        <label class="inl">Width <input type="number" bind:value={w} min={LIMITS.minW} max={LIMITS.maxW} data-testid="lv-w" /></label>
        <label class="inl">Height <input type="number" bind:value={h} min={LIMITS.minH} max={LIMITS.maxH} data-testid="lv-h" /></label>
        {#if mode === 'settings'}
          <label class="inl">Grow/shrink from
            <select bind:value={anchorX}><option value="left">left</option><option value="center">centre</option><option value="right">right</option></select>
            <select bind:value={anchorY}><option value="bottom">bottom</option><option value="center">middle</option><option value="top">top</option></select>
          </label>
        {/if}
      </div>
    </fieldset>
    <label class="full inl"><input type="checkbox" bind:checked={followTheme} data-testid="lv-follow" /> When I change the theme, also switch to its default music &amp; background</label>
    <div class="row full" style="justify-content:flex-end; margin-top:6px">
      <button type="button" class="btn" onclick={close}>Cancel</button>
      <button type="submit" class="btn primary" data-testid="lv-apply">{mode === 'new' ? 'Create level' : 'Apply'}</button>
    </div>
  </form>
</Modal>

<style>
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px 16px; }
  label { display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: var(--dim); }
  label.inl { flex-direction: row; align-items: center; gap: 8px; }
  .full { grid-column: 1 / -1; }
  input:not([type]), select, input[type='number'] { width: 100%; }
  fieldset { border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; margin: 0; }
  legend { color: var(--dim); font-size: 12px; padding: 0 6px; }
  .wrap { flex-wrap: wrap; } .sm { font-size: 11px; }
  output { color: var(--text); margin-left: 6px; }
  .row input[type='number'] { width: 80px; }
</style>
