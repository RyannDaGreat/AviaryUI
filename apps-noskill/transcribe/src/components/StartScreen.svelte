<script>
  import Icon from './Icon.svelte';
  import Logo from './Logo.svelte';
  import { app, pickAndOpen, toggleRecording, openDemo, warmUp, setSetting } from '../lib/store.svelte.js';
  import { DEMOS } from '../lib/demos.js';
  import { langName } from '../lib/languages.js';
</script>

<main class="start" data-testid="start-screen">
  <div class="aurora" aria-hidden="true"><i></i><i></i><i></i></div>
  <div class="snow" aria-hidden="true">{#each Array(26) as _, i}<span style="--x:{(i * 37) % 100}%;--d:{8 + ((i * 7) % 9)}s;--s:{3 + (i % 4)}px;--delay:{-((i * 13) % 17)}s"></span>{/each}</div>

  <section class="hero">
    <div class="mark"><Logo size={76} /></div>
    <h1>Turn speech into text.<br /><span>Without it ever leaving your computer.</span></h1>
    <p class="lead">
      Drop in a recording or speak into your microphone. A Whisper model that ships inside this page listens, writes
      word-by-word timestamps, and lets you edit while it plays back.
    </p>

    <div class="actions">
      <button class="btn primary big" onclick={pickAndOpen} data-testid="start-open"><Icon name="open" size={18} />Open audio or video</button>
      <button class={['btn', 'big', app.rec && 'rec']} onclick={toggleRecording} data-testid="start-rec"><Icon name="mic" size={18} />Record</button>
      <button class="btn big ghost" onclick={() => app.dialog = 'help'}><Icon name="help" size={18} />Shortcuts &amp; help</button>
    </div>
    <p class="drop muted">or drop a file anywhere on this page · mp3, wav, m4a, ogg, flac, webm, mp4, mov</p>

    <div class="badges">
      <span class="chip good"><Icon name="lock" size={12} />100% local — no uploads</span>
      <span class="chip">Whisper {app.settings.model === 'base' ? 'base' : 'tiny'} · quantized</span>
      <span class="chip">{app.env.webgpu ? 'WebGPU → WASM fallback' : 'WASM engine'}</span>
      <span class="chip">99 languages</span>
    </div>
  </section>

  <section class="demos" aria-labelledby="demo-h">
    <h2 id="demo-h">Try a demo <small class="muted">— opens instantly with a ready transcript; re-run recognition any time</small></h2>
    <div class="grid">
      {#each DEMOS as d}
        <button class="demo card" onclick={() => openDemo(d.id)} data-demo={d.id} data-testid="demo-card">
          <span class="ico"><Icon name={d.icon} size={26} /></span>
          <span class="body">
            <b>{d.title}</b>
            <span class="muted">{d.blurb}</span>
            <span class="tags">{#each d.tags as t}<span class="chip">{t}</span>{/each}</span>
          </span>
          <span class="go"><Icon name="demos" size={18} /></span>
        </button>
      {/each}
    </div>
  </section>

  <section class="foot muted">
    <div>
      <label>
        Model
        <select value={app.settings.model} onchange={(e) => setSetting('model', e.currentTarget.value)} data-testid="model-select-start">
          <option value="tiny">Tiny (39M) — fastest</option>
          <option value="base">Base (74M) — more accurate</option>
        </select>
      </label>
      <button class="btn sm" onclick={warmUp} title="Download the model files into memory now">Pre-load model</button>
    </div>
    <div>Speech models are served from this same site (about 40–80 MB per size) — nothing is requested from other servers.</div>
  </section>
</main>

<style>
  .start { position: relative; height: 100%; overflow: auto; padding: 36px 24px 48px; isolation: isolate; }
  .aurora { position: absolute; inset: 0; z-index: -2; overflow: hidden; background: radial-gradient(1200px 600px at 50% -10%, #12395a 0%, transparent 70%); }
  .aurora i { position: absolute; width: 60vw; height: 36vh; border-radius: 50%; filter: blur(70px); opacity: .32; animation: drift 18s ease-in-out infinite alternate; }
  .aurora i:nth-child(1) { background: #1ddfc0; left: -10vw; top: -6vh; }
  .aurora i:nth-child(2) { background: #5b7bff; right: -12vw; top: 4vh; animation-delay: -6s; }
  .aurora i:nth-child(3) { background: #7fd6ff; left: 28vw; top: -14vh; opacity: .2; animation-delay: -11s; }
  :global(:root[data-theme='light']) .aurora i { opacity: .22; }
  @keyframes drift { to { transform: translate3d(8vw, 6vh, 0) scale(1.15); } }
  .snow { position: absolute; inset: 0; z-index: -1; pointer-events: none; overflow: hidden; }
  .snow span { position: absolute; top: -10px; left: var(--x); width: var(--s); height: var(--s); border-radius: 50%; background: #fff; opacity: .5; animation: fall var(--d) linear var(--delay) infinite; }
  @keyframes fall { to { transform: translate3d(30px, 105vh, 0); } }
  :global(:root[data-theme='light']) .snow span { background: #8bb9d4; }

  .hero { max-width: 820px; margin: 4vh auto 0; text-align: center; }
  .mark { display: inline-block; filter: drop-shadow(0 8px 24px rgba(67, 217, 201, .35)); animation: bob 4s ease-in-out infinite; }
  @keyframes bob { 50% { transform: translateY(-6px); } }
  h1 { font-size: clamp(28px, 4.6vw, 46px); line-height: 1.12; margin: 14px 0 12px; letter-spacing: -.6px; }
  h1 span { background: linear-gradient(90deg, var(--aurora), var(--ice), var(--aurora2)); -webkit-background-clip: text; background-clip: text; color: transparent; }
  .lead { color: var(--muted); max-width: 640px; margin: 0 auto 22px; font-size: 16.5px; }
  .actions { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; }
  .big { padding: 12px 20px; font-size: 16px; border-radius: 12px; }
  .drop { margin: 14px 0 12px; font-size: 13px; }
  .badges { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }

  .demos { max-width: 1040px; margin: 40px auto 0; }
  h2 { font-size: 18px; margin: 0 0 12px; }
  h2 small { font-weight: 400; font-size: 13px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 12px; }
  .demo { display: flex; gap: 14px; align-items: flex-start; text-align: left; padding: 16px; transition: transform .12s, border-color .12s, box-shadow .12s; }
  .demo:hover { transform: translateY(-2px); border-color: var(--aurora); box-shadow: var(--shadow); }
  .demo .ico { width: 46px; height: 46px; border-radius: 12px; display: grid; place-items: center; flex: none; color: var(--aurora); background: color-mix(in srgb, var(--aurora) 14%, var(--panel2)); border: 1px solid color-mix(in srgb, var(--aurora) 35%, var(--line)); }
  .demo .body { display: flex; flex-direction: column; gap: 6px; flex: 1; font-size: 14px; }
  .demo b { font-size: 16px; color: var(--text); }
  .tags { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 2px; }
  .go { color: var(--aurora); align-self: center; }
  .foot { max-width: 1040px; margin: 34px auto 0; display: flex; flex-direction: column; gap: 10px; font-size: 13px; align-items: center; text-align: center; }
  .foot label { margin-right: 8px; display: inline-flex; gap: 8px; align-items: center; }
</style>
