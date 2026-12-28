<script>
  import Icon from './Icon.svelte';
  import { DEMOS_META } from '../lib/demometa.js';
  import { app, toast } from '../lib/state.svelte.js';
  import { openDemo, newProjectAction, importDialog, openProjectFile } from '../lib/io.js';
  import { runCommand } from '../lib/commands.js';
  import { loadRecovery, clearRecovery } from '../lib/recovery.js';
  import { deserializeProject } from '../lib/projectfile.js';
  import { loadingProject } from '../lib/state.svelte.js';
  import { onMount } from 'svelte';

  let recov = $state(null);
  onMount(async () => { recov = await loadRecovery(); });

  async function restore() {
    try {
      const { project } = await deserializeProject(recov.blob);
      loadingProject(project, project.name);
      app.dirty = true;
      toast('Restored the autosaved session “' + project.name + '”.', 'ok');
    } catch (e) { toast('Could not restore the autosaved session: ' + e.message, 'error'); }
  }
  async function dismiss() { await clearRecovery(); recov = null; }

  // deterministic mini waveform art per card
  function art(seed, n = 64) {
    let s = seed * 9301 + 49297;
    const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    let d = '';
    for (let i = 0; i < n; i++) {
      const env = Math.sin((i / n) * Math.PI) * 0.8 + 0.2;
      const h = (4 + rnd() * 30 * env) | 0;
      d += `M${i * 5 + 2} ${24 - h / 2}v${h}`;
    }
    return d;
  }
  const accents = ['#5ad1ff', '#b8f35b', '#ffb703', '#a78bfa'];
</script>

<div class="start">
  <div class="hero">
    <svg class="mascot" viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <linearGradient id="ice" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#e9f6ff" /><stop offset="1" stop-color="#9fd6f5" /></linearGradient>
        <radialGradient id="glow" cx="50%" cy="45%" r="55%"><stop offset="0" stop-color="#5ad1ff" stop-opacity=".45" /><stop offset="1" stop-color="#5ad1ff" stop-opacity="0" /></radialGradient>
      </defs>
      <circle cx="60" cy="58" r="56" fill="url(#glow)" />
      <ellipse cx="60" cy="70" rx="30" ry="38" fill="#101a30" />
      <ellipse cx="60" cy="78" rx="19" ry="28" fill="url(#ice)" />
      <path d="M30 62c-9 10-11 26-7 38 8-5 12-15 12-26z" fill="#0c1426" />
      <path d="M90 62c9 10 11 26 7 38-8-5-12-15-12-26z" fill="#0c1426" />
      <circle cx="50" cy="48" r="6.500" fill="#fff" /><circle cx="70" cy="48" r="6.500" fill="#fff" />
      <circle cx="51.500" cy="49" r="3" fill="#0c1426" /><circle cx="68.500" cy="49" r="3" fill="#0c1426" />
      <path d="M53 58h14l-7 9z" fill="#ffa63d" />
      <path d="M40 24c4-8 12-12 20-12s16 4 20 12" fill="none" stroke="#5ad1ff" stroke-width="5" stroke-linecap="round" />
      <rect x="31" y="22" width="9" height="19" rx="4.500" fill="#5ad1ff" /><rect x="80" y="22" width="9" height="19" rx="4.500" fill="#5ad1ff" />
      <path d="M44 100c4 5 9 5 12 0M64 100c4 5 9 5 12 0" fill="none" stroke="#ffa63d" stroke-width="5" stroke-linecap="round" />
    </svg>
    <div>
      <h1>Penguin Audio</h1>
      <p class="sub">Record, edit and mix audio in your browser. Waveforms and spectrograms, effects with preview, MP3 / WAV / OGG export. Nothing leaves your computer.</p>
      <div class="actions">
        <button class="btn primary big" onclick={() => { app.screen = 'editor'; runCommand('tr.record'); }}><Icon name="rec" /> Record</button>
        <button class="btn big" onclick={newProjectAction}><Icon name="plus" /> New project</button>
        <button class="btn big" onclick={importDialog}><Icon name="import" /> Import audio</button>
        <button class="btn big" onclick={() => openProjectFile()}><Icon name="folder" /> Open project</button>
      </div>
    </div>
  </div>

  {#if !app.secure.secure}
    <div class="banner warn" role="alert">
      <b>Plain-http page ({location.host}).</b> The browser blocks microphone capture and native file dialogs here.
      You can still import audio, edit, apply effects, play, and <b>save/export — files download normally</b>.
      Use https:// or localhost to enable the microphone.
    </div>
  {/if}
  {#if recov}
    <div class="banner ok">
      <span>Found an autosaved session “{recov.name}” from {new Date(recov.time).toLocaleString()}.</span>
      <span class="grow"></span>
      <button class="btn small primary" onclick={restore}>Restore</button>
      <button class="btn small" onclick={dismiss}>Discard</button>
    </div>
  {/if}

  <h2>Start with a demo session</h2>
  <div class="cards">
    {#each DEMOS_META as d, i}
      <button class="card" style="--ac:{accents[i % 4]}" onclick={() => openDemo(d.id)} aria-label="Open demo {d.title}">
        <svg viewBox="0 0 320 48" class="wf" preserveAspectRatio="none"><path d={art(i + 3, 64)} stroke={accents[i % 4]} stroke-width="2.500" stroke-linecap="round" /></svg>
        <div class="ct"><Icon name={d.icon} size={20} /> {d.title}</div>
        <div class="cs">{d.tagline}</div>
        <div class="cd">{d.description}</div>
        <div class="tags">{#each d.tags as t}<span>{t}</span>{/each}</div>
      </button>
    {/each}
  </div>
  <p class="foot">Tip: press <kbd>?</kbd> in the editor for keyboard shortcuts · everything runs locally; demo audio is synthesized on the fly.</p>
</div>

<style>
  .start { flex: 1; overflow: auto; padding: 28px 6vw 40px; background: radial-gradient(1200px 500px at 20% -10%, #14305a 0%, transparent 60%), radial-gradient(900px 500px at 110% 10%, #1b1f4d 0%, transparent 55%), var(--bg); user-select: text; }
  .hero { display: flex; gap: 28px; align-items: center; max-width: 1100px; margin: 0 auto 18px; }
  .mascot { width: 150px; height: 150px; flex: none; filter: drop-shadow(0 8px 24px rgba(90, 209, 255, 0.3)); }
  h1 { margin: 0 0 6px; font-size: 44px; letter-spacing: -0.02em; background: linear-gradient(90deg, #e9f6ff, #5ad1ff 60%, #7cf5c0); -webkit-background-clip: text; background-clip: text; color: transparent; }
  .sub { margin: 0 0 16px; font-size: 16px; color: var(--muted); max-width: 640px; line-height: 1.5; }
  .actions { display: flex; flex-wrap: wrap; gap: 10px; }
  .big { padding: 10px 18px; font-size: 14px; display: inline-flex; gap: 8px; align-items: center; }
  .banner { max-width: 1100px; margin: 0 auto 14px; padding: 10px 14px; border-radius: 9px; display: flex; gap: 10px; align-items: center; line-height: 1.45; }
  .banner.warn { background: #3a2a0a; border: 1px solid #8a6a1e; color: #ffdf9a; }
  .banner.ok { background: #0d2c28; border: 1px solid #1f7a66; color: #b5f5df; }
  .grow { flex: 1; }
  h2 { max-width: 1100px; margin: 22px auto 12px; font-size: 14px; text-transform: uppercase; letter-spacing: 0.14em; color: var(--muted); }
  .cards { max-width: 1100px; margin: 0 auto; display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; }
  .card { text-align: left; background: linear-gradient(160deg, #15264a, #0f1b35); border: 1px solid var(--line2); border-radius: 14px; padding: 14px 16px 14px; display: flex; flex-direction: column; gap: 6px; transition: transform 0.15s, border-color 0.15s, box-shadow 0.15s; color: var(--text); }
  .card:hover { transform: translateY(-3px); border-color: var(--ac); box-shadow: 0 14px 34px rgba(0, 0, 0, 0.4), 0 0 0 1px var(--ac) inset; }
  .wf { width: 100%; height: 48px; opacity: 0.9; }
  .ct { display: flex; align-items: center; gap: 8px; font-size: 17px; font-weight: 650; color: var(--ac); }
  .cs { font-weight: 600; }
  .cd { color: var(--muted); font-size: 12.5px; line-height: 1.5; }
  .tags { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 4px; }
  .tags span { font-size: 10.5px; padding: 1px 8px; border-radius: 99px; background: #0b1527; border: 1px solid var(--line2); color: var(--muted); }
  .foot { text-align: center; color: var(--dim); margin-top: 26px; }
  kbd { background: #1b2b4a; border: 1px solid var(--line2); border-radius: 4px; padding: 0 5px; font-family: var(--mono); font-size: 11px; }
</style>
