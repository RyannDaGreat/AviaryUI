<script>
  import { onMount, onDestroy } from 'svelte';
  import { DEMOS } from '../lib/demos.js';
  import { drawEditorView } from '../lib/render.js';
  import { drawBackdrop } from '../lib/backdrops.js';
  import { getTile, getSprite } from '../lib/art.js';
  import { playMusic, stopMusic, initAudio, resumeAudio } from '../lib/audio.js';
  import { fsAccessInfo } from '../lib/storage.js';
  import { audioSettings, applyAudioSettings } from '../lib/ui.svelte.js';
  import { gamepadSupported } from '../lib/input.js';
  import Ico from './Ico.svelte';

  let { actions, hasAutosave = false } = $props();
  let bg, hero;
  let raf = 0, thumbs = [];
  const info = fsAccessInfo();
  const secure = window.isSecureContext;

  function drawBg(t) {
    raf = requestAnimationFrame(drawBg);
    if (!bg) return;
    const w = bg.clientWidth, h = bg.clientHeight;
    const S = Math.max(2, Math.round(h / 200));
    const lw = Math.ceil(w / S), lh = Math.ceil(h / S);
    if (bg.width !== lw || bg.height !== lh) { bg.width = lw; bg.height = lh; }
    const ctx = bg.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const time = t / 1000;
    const cam = time * 22;
    drawBackdrop(ctx, 'ice', cam, 60, lw, lh, 99999, 400, time, 1);
    // scrolling ground strip with a running penguin
    const gy = lh - 36;
    const frame = Math.floor(time * 8) % 4;
    for (let x = -1; x < lw / 16 + 2; x++) {
      const wx = Math.floor(cam * 1.6 / 16) + x;
      const sx = x * 16 - ((cam * 1.6) % 16);
      ctx.drawImage(getTile('ice', 1, 1 | 2 | 8 | 0, 0), 0, 0, 16, 16, Math.round(sx), gy, 16, 16);
      ctx.drawImage(getTile('ice', 1, 15, 0), 0, 0, 16, 16, Math.round(sx), gy + 16, 16, 16);
      ctx.drawImage(getTile('ice', 1, 15, 0), 0, 0, 16, 16, Math.round(sx), gy + 32, 16, 16);
      void wx;
    }
    const spr = getSprite('hero_run', Math.floor(time * 10), 'ice');
    const hx = Math.round(lw * 0.5 - 8 + Math.sin(time * 0.7) * lw * 0.04);
    ctx.drawImage(spr, hx, gy - 16);
  }

  function makeThumbs() {
    thumbs = DEMOS.map((d) => d.build());
  }
  const thumb = (idx) => (node) => {
    const lv = thumbs[idx];
    const W = 330, H = 124;
    node.width = W; node.height = H;
    const ctx = node.getContext('2d');
    const z = Math.max(H / (lv.h * 16), W / (lv.w * 16));
    const v = { x: 0, y: Math.max(0, lv.h * 16 - H / z), z, w: W, h: H };
    drawEditorView(ctx, lv, v, { time: 0, grid: false, smooth: true, layers: { bg: true, main: true, fg: true, ents: true }, active: 'main', dim: false });
  };
  makeThumbs();

  onMount(() => { raf = requestAnimationFrame(drawBg); });
  onDestroy(() => cancelAnimationFrame(raf));
  function kickAudio() { initAudio(); resumeAudio(); playMusic('title'); }
  const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
</script>

<svelte:window onpointerdown={kickAudio} onkeydown={kickAudio} />
<div class="start" data-testid="start-screen">
  <canvas class="bgc" bind:this={bg}></canvas>
  <div class="shade"></div>
  <header>
    <a class="suite" href="../../" data-testid="suite-link"><Ico name="link" size={15} /> Penguin Suite</a>
    <div class="grow"></div>
    <button class="btn small" onclick={() => { audioSettings.muted = !audioSettings.muted; applyAudioSettings(); }} aria-label="Toggle sound"><Ico name={audioSettings.muted ? 'mute' : 'sound'} size={16} /> {audioSettings.muted ? 'Sound off' : 'Sound on'}</button>
    <button class="btn small" onclick={actions.help} data-testid="help-btn"><Ico name="help" size={16} /> Controls</button>
    <button class="btn small" onclick={actions.about}>About</button>
  </header>

  <main>
    <h1 class="title-font"><span class="l1">Penguin</span><span class="l2">Platformer</span></h1>
    <p class="tag">Build a level. Play it. Share it. — a tight little platformer with a full level maker.</p>
    <div class="cta">
      <button class="btn primary big" onclick={actions.campaign} data-testid="play-campaign"><Ico name="play" size={20} /> Play campaign <small>6 levels</small></button>
      <button class="btn big" onclick={actions.newLevel} data-testid="new-level"><Ico name="pencil" size={20} /> New level</button>
      {#if hasAutosave}<button class="btn big" onclick={actions.continueEditing} data-testid="continue-editing"><Ico name="layers" size={20} /> Continue editing</button>{/if}
      <button class="btn big" onclick={actions.open} data-testid="open-file"><Ico name="open" size={20} /> Open file…</button>
    </div>

    <h2 class="title-font">Demo levels</h2>
    <div class="cards" data-testid="demo-cards">
      {#each DEMOS as d, i}
        <article class="card" data-testid={'demo-' + d.id}>
          <canvas {@attach thumb(i)} aria-label="Preview of {d.title}"></canvas>
          <div class="info">
            <h3>{i + 1}. {d.title}</h3>
            <p>{d.blurb}</p>
            <div class="diff" title="Difficulty">{stars(d.difficulty)}</div>
            <div class="row">
              <button class="btn small green" onclick={() => actions.playDemo(d.id)} data-testid={'play-' + d.id}><Ico name="play" size={14} /> Play</button>
              <button class="btn small" onclick={() => actions.editDemo(d.id)} data-testid={'edit-' + d.id}><Ico name="pencil" size={14} /> Edit a copy</button>
            </div>
          </div>
        </article>
      {/each}
    </div>
    <div class="more">
      <button class="btn small" onclick={actions.pack} data-testid="pack-btn"><Ico name="pack" size={15} /> Level packs</button>
      <button class="btn small" onclick={actions.library}><Ico name="layers" size={15} /> My levels</button>
    </div>
  </main>

  <footer>
    <span>{secure ? 'Secure context' : 'Plain http: files save as downloads'}</span>
    <span class="dim">·</span>
    <span class="dim">{info.available ? 'Native file dialogs on' : 'Download / file-chooser mode'}</span>
    <span class="dim">·</span>
    <span class="dim">Gamepad {gamepadSupported() && secure ? 'supported' : gamepadSupported() ? 'needs https or localhost' : 'unavailable'}</span>
    <span class="grow"></span>
    <span class="dim">Drop a level or pack file anywhere to open it</span>
  </footer>
</div>

<style>
  .start { position: fixed; inset: 0; overflow-y: auto; overflow-x: hidden; background: #0a1030; }
  .bgc { position: fixed; inset: 0; width: 100%; height: 100%; }
  .shade { position: fixed; inset: 0; background: linear-gradient(rgba(5,10,30,.35), rgba(5,10,30,.78) 60%, rgba(5,10,30,.92)); pointer-events: none; }
  header { position: sticky; top: 0; z-index: 5; display: flex; gap: 8px; padding: 10px 16px; align-items: center; background: linear-gradient(rgba(5,10,30,.7), transparent); }
  .suite { display: flex; align-items: center; gap: 6px; color: #fff; text-decoration: none; font-weight: 700; padding: 6px 12px; border-radius: 8px; border: 1px solid var(--line2); background: rgba(20,34,80,.75); }
  .suite:hover { background: var(--bg3); }
  main { position: relative; z-index: 2; max-width: 1180px; margin: 0 auto; padding: 0 20px 30px; text-align: center; }
  h1 { margin: 14px 0 4px; font-size: clamp(40px, 9vw, 92px); line-height: .92; display: flex; flex-direction: column; align-items: center; }
  h1 span { display: block; }
  .l1 { color: #fff; text-shadow: 0 4px 0 #2b5db8, 0 8px 0 #13306d, 0 14px 24px rgba(0,0,0,.6); }
  .l2 { color: var(--accent2); text-shadow: 0 4px 0 #c0601a, 0 8px 0 #6e330a, 0 14px 24px rgba(0,0,0,.6); font-size: .78em; }
  .tag { color: #d6e4ff; font-size: 17px; margin: 14px 0 22px; text-shadow: 0 2px 0 rgba(0,0,0,.6); }
  .cta { display: flex; gap: 12px; justify-content: center; flex-wrap: wrap; margin-bottom: 30px; }
  .btn.big { font-size: 17px; padding: 12px 22px; display: flex; align-items: center; gap: 9px; }
  .btn.big small { opacity: .7; font-weight: 500; }
  h2 { font-size: 22px; color: #fff; text-align: left; margin: 10px 0 12px; text-shadow: 0 2px 0 rgba(0,0,0,.6); }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 16px; text-align: left; }
  .card { background: rgba(14, 24, 58, .88); border: 1px solid var(--line2); border-radius: 14px; overflow: hidden; box-shadow: 0 8px 28px rgba(0,0,0,.45); transition: transform .12s, border-color .12s; display: flex; flex-direction: column; }
  .card:hover { transform: translateY(-3px); border-color: var(--accent); }
  .card canvas { width: 100%; height: 124px; display: block; image-rendering: auto; background: #000; border-bottom: 1px solid var(--line2); }
  .info { padding: 10px 14px 14px; }
  h3 { margin: 0 0 4px; font-size: 17px; color: var(--accent2); }
  p { margin: 0 0 6px; }
  .info p { color: #bcd0f8; font-size: 13.5px; min-height: 36px; }
  .diff { color: #ffd84a; letter-spacing: 2px; margin-bottom: 8px; font-size: 14px; }
  .more { margin-top: 22px; display: flex; gap: 10px; justify-content: center; }
  footer { position: sticky; bottom: 0; z-index: 3; display: flex; gap: 10px; padding: 7px 16px; font-size: 12px; background: rgba(5,10,30,.85); border-top: 1px solid var(--line); }
</style>
