<script>
  import { onMount, onDestroy } from 'svelte';
  import { Game, DT } from '../lib/engine.js';
  import { drawGame } from '../lib/render.js';
  import { Input, gamepadSupported } from '../lib/input.js';
  import { sfx, playMusic, stopMusic, setMusicSpeed, pauseMusic, unpauseMusic, initAudio, resumeAudio } from '../lib/audio.js';
  import { getSprite } from '../lib/art.js';
  import { audioSettings, applyAudioSettings } from '../lib/ui.svelte.js';
  import Ico from './Ico.svelte';

  // mode: 'test' (from editor), 'single' (demo / file), 'campaign'
  let { level, startAt = null, mode = 'single', title = '', campaign = null, onexit, onnext, onretrylevel } = $props();

  let canvas, wrap;
  let game, input;
  let raf = 0, last = 0, acc = 0, time = 0, frameN = 0;
  let paused = $state(false);
  let result = $state(null);
  let hud = $state({ hp: 2, maxHp: 3, coins: 0, gems: 0, score: 0, time: 0, timed: false, keys: [], wings: false, orb: false, star: 0, hint: null, toast: '', state: 'play', hurry: false, boss: null, totalCoins: 0 });
  let padName = $state('');
  let touchUI = $state(false);
  let deathBanner = $state(false);
  let showHelp = $state(true);
  const gpOK = gamepadSupported();
  const secure = typeof window !== 'undefined' && window.isSecureContext;

  const urlCache = {};
  function spriteURL(name, frame = 0) {
    const k = name + frame;
    if (!urlCache[k]) urlCache[k] = getSprite(name, frame, level.theme).toDataURL();
    return urlCache[k];
  }

  function newGame(carry) {
    game = new Game(level, { startAt, carry: carry || (campaign ? campaign.carry : null) });
    result = null; deathBanner = false;
    resize();
    window.__pp = { game, input };
    const m = level.music;
    if (m && m !== 'none') playMusic(m); else stopMusic();
    setMusicSpeed(1);
  }

  function resize() {
    if (!wrap || !canvas) return;
    const cw = wrap.clientWidth, ch = wrap.clientHeight;
    const S = Math.max(1, Math.round(ch / 224));
    const lw = Math.max(160, Math.ceil(cw / S)), lh = Math.max(120, Math.ceil(ch / S));
    canvas.width = lw; canvas.height = lh;
    canvas.style.width = lw * S + 'px'; canvas.style.height = lh * S + 'px';
    if (game) game.setView(lw, lh);
  }

  function handleEvents() {
    for (const ev of game.events) {
      if (ev.t === 'hurry') setMusicSpeed(ev.on ? 1.25 : 1);
      else if (ev.t === 'goal') { stopMusic(); sfx('win_jingle'); }
      else if (ev.t === 'died') { deathBanner = true; showHelp = false; }
      else if (ev.t === 'respawn') { deathBanner = false; const m = level.music; if (m && m !== 'none') playMusic(m); }
      else if (ev.t === 'boss') { /* music continues */ }
      else if (ev.t === 'win') {
        const st = game.stats;
        const pct = game.totalCoins ? st.coins / game.totalCoins : 1;
        const stars = 1 + (st.deaths === 0 ? 1 : 0) + (pct >= 0.8 ? 1 : 0);
        result = { stats: { ...st }, stars, totalCoins: game.totalCoins, timeLeft: game.timeLeft, timed: !!game.timeLimit };
      }
    }
    game.events.length = 0;
  }

  function loop(ts) {
    raf = requestAnimationFrame(loop);
    if (!last) last = ts;
    const dt = Math.min(0.1, (ts - last) / 1000); last = ts;
    const st = input.poll();
    padName = input.padName;
    if (input.pausePressed && !result) togglePause();
    if (input.restartPressed && !result && !paused) restart();
    if (!paused) {
      acc += dt;
      let n = 0;
      while (acc >= DT && n < 6) { game.update(st); acc -= DT; n++; handleEvents(); }
      if (n === 6) acc = 0;
      time += dt;
    }
    if (canvas && game) {
      const ctx = canvas.getContext('2d');
      drawGame(ctx, game, canvas.width, canvas.height, time);
    }
    if ((frameN++ & 1) === 0 && game) hud = game.hud();
  }

  function togglePause() {
    if (result) return;
    paused = !paused;
    if (paused) { pauseMusic(); sfx('pause'); } else { unpauseMusic(); sfx('pause'); }
  }
  function restart() {
    paused = false; unpauseMusic(); acc = 0;
    newGame(campaign ? campaign.carry : null);
    if (onretrylevel) onretrylevel();
  }

  function onkey(e) {
    if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (result && (e.key === 'Enter')) { e.preventDefault(); if (result && (mode === 'campaign' && onnext)) onnext(result); else onexit && onexit('done'); }
    else if (result && e.key === 'r') restart();
    if (e.code === 'KeyM' && !e.ctrlKey) { audioSettings.muted = !audioSettings.muted; applyAudioSettings(); }
    if (e.code === 'Backspace' && paused) onexit && onexit('quit');
  }

  onMount(() => {
    initAudio(); resumeAudio();
    input = new Input(); input.attach();
    touchUI = typeof window !== 'undefined' && (('ontouchstart' in window) || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches));
    newGame();
    const ro = new ResizeObserver(() => resize()); ro.observe(wrap);
    raf = requestAnimationFrame(loop);
    const hideHelp = setTimeout(() => (showHelp = false), 9000);
    return () => { ro.disconnect(); clearTimeout(hideHelp); };
  });
  onDestroy(() => {
    cancelAnimationFrame(raf);
    if (input) input.detach();
    stopMusic(); setMusicSpeed(1);
    if (typeof window !== 'undefined') window.__pp = undefined;
  });

  // touch controls
  function tb(name, v) { if (input) input.touch[name] = v; }
  const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const KEYCOL = { gold: '#ffd84a', ruby: '#ff4a6a', azure: '#4ac8ff' };
</script>

<svelte:window onkeydown={onkey} />
<div class="play" bind:this={wrap} data-testid="play-screen">
  <canvas bind:this={canvas} data-testid="game-canvas"></canvas>

  <div class="hud">
    <div class="left">
      <div class="hearts" aria-label="Health">
        {#each Array(hud.maxHp) as _, i}
          <img class="pix" src={spriteURL('heart', i < hud.hp ? 0 : 1)} alt={i < hud.hp ? 'heart' : 'empty heart'} width="26" height="26" />
        {/each}
      </div>
      <div class="chip" data-testid="hud-coins"><img class="pix" src={spriteURL('coin', 0)} alt="coins" width="24" height="24" /> <b>{hud.coins}</b></div>
      {#if hud.gems}<div class="chip"><img class="pix" src={spriteURL('gem', 0)} alt="gems" width="24" height="24" /> <b>{hud.gems}</b></div>{/if}
      {#each hud.keys as k}<div class="chip"><img class="pix" src={spriteURL('key_' + k, 0)} alt="{k} key" width="24" height="24" /></div>{/each}
      {#if hud.wings}<div class="chip pow" title="Double jump"><img class="pix" src={spriteURL('feather', 0)} alt="double jump" width="22" height="22" /></div>{/if}
      {#if hud.orb}<div class="chip pow" title="Snowballs: press X"><img class="pix" src={spriteURL('orb', 0)} alt="snowballs" width="22" height="22" /> <kbd>X</kbd></div>{/if}
      {#if hud.star > 0}<div class="chip pow star">★ {Math.ceil(hud.star)}</div>{/if}
    </div>
    <div class="mid title-font">{title}</div>
    <div class="right">
      <div class={['chip', hud.hurry && 'hurry']} data-testid="hud-time"><Ico name="clock" size={18} /> <b>{fmtTime(hud.time)}</b>{#if !hud.timed}<span class="dim sm"> elapsed</span>{/if}</div>
      <div class="chip" data-testid="hud-score">★ <b>{hud.score}</b></div>
      <button class="ibtn" onclick={(e) => { e.currentTarget.blur(); togglePause(); }} aria-label="Pause" data-testid="pause-btn"><Ico name="pause" size={18} /></button>
      <button class="ibtn" onclick={(e) => { e.currentTarget.blur(); audioSettings.muted = !audioSettings.muted; applyAudioSettings(); }} aria-label="Mute sound" data-testid="mute-btn"><Ico name={audioSettings.muted ? 'mute' : 'sound'} size={18} /></button>
    </div>
  </div>

  {#if hud.boss}
    <div class="boss" data-testid="boss-bar"><span class="title-font">GRAND WALRUS</span><div class="bar"><div style="width:{(hud.boss.hp / hud.boss.max) * 100}%"></div></div></div>
  {/if}
  {#if hud.toast}<div class="toast-in" role="status">{hud.toast}</div>{/if}
  {#if hud.hint}<div class="sign-in" data-testid="sign-text"><Ico name="scroll" size={18} /> {hud.hint}</div>{/if}
  {#if deathBanner}<div class="death title-font">Oops!</div>{/if}
  {#if showHelp && !paused && !result}
    <div class="help">
      <span><kbd>←</kbd><kbd>→</kbd> move</span><span><kbd>Space</kbd>/<kbd>Z</kbd> jump</span><span><kbd>X</kbd>/<kbd>Shift</kbd> run</span><span><kbd>↓</kbd> duck / slide</span><span><kbd>Esc</kbd> pause</span>
      {#if mode === 'test'}<span><kbd>Esc</kbd> → back to editor</span>{/if}
    </div>
  {/if}

  {#if touchUI}
    <div class="touch">
      <div class="dpad">
        <button onpointerdown={() => tb('left', true)} onpointerup={() => tb('left', false)} onpointerleave={() => tb('left', false)} aria-label="Left">◀</button>
        <button onpointerdown={() => tb('right', true)} onpointerup={() => tb('right', false)} onpointerleave={() => tb('right', false)} aria-label="Right">▶</button>
        <button onpointerdown={() => tb('down', true)} onpointerup={() => tb('down', false)} onpointerleave={() => tb('down', false)} aria-label="Duck">▼</button>
      </div>
      <div class="acts">
        <button onpointerdown={() => tb('run', true)} onpointerup={() => tb('run', false)} onpointerleave={() => tb('run', false)} aria-label="Run">RUN</button>
        <button class="big" onpointerdown={() => tb('jump', true)} onpointerup={() => tb('jump', false)} onpointerleave={() => tb('jump', false)} aria-label="Jump">JUMP</button>
      </div>
    </div>
  {/if}

  {#if paused}
    <div class="overlay" data-testid="pause-menu">
      <div class="card">
        <h2 class="title-font">Paused</h2>
        <div class="col">
          <button class="btn primary" onclick={togglePause} data-testid="resume">Resume</button>
          <button class="btn" onclick={restart} data-testid="restart-level">Restart level <kbd>R</kbd></button>
          <div class="vol"><span>Music</span><input type="range" min="0" max="1" step="0.05" bind:value={audioSettings.music} oninput={applyAudioSettings} aria-label="Music volume" /></div>
          <div class="vol"><span>Effects</span><input type="range" min="0" max="1" step="0.05" bind:value={audioSettings.sfx} oninput={applyAudioSettings} aria-label="Effects volume" /></div>
          <label class="vol"><span>Mute all</span><input type="checkbox" bind:checked={audioSettings.muted} onchange={applyAudioSettings} /></label>
          <button class="btn danger" onclick={() => onexit && onexit('quit')} data-testid="quit">{mode === 'test' ? 'Back to editor' : 'Quit to menu'}</button>
        </div>
        <p class="dim sm pad"><a href="../../" data-testid="pause-suite-link">← Penguin Suite</a></p>
        <p class="dim sm pad">
          Gamepad: {#if padName}<b>{padName}</b> connected{:else if gpOK && secure}none detected — press a button on your pad{:else if gpOK}the browser only exposes gamepads on https:// or localhost; keyboard works everywhere{:else}not supported in this browser; use the keyboard{/if}
        </p>
      </div>
    </div>
  {/if}

  {#if result}
    <div class="overlay" data-testid="level-complete">
      <div class="card wide">
        <h2 class="title-font big">Level Clear!</h2>
        <div class="stars">{#each [0, 1, 2] as s}<span class={s < result.stars && 'on'}>★</span>{/each}</div>
        <table>
          <tbody>
            <tr><td>Coins</td><td>{result.stats.coins}{result.totalCoins ? ' / ' + result.totalCoins : ''}</td></tr>
            <tr><td>Aurora gems</td><td>{result.stats.gems}</td></tr>
            <tr><td>Time</td><td>{fmtTime(result.stats.time)}</td></tr>
            <tr><td>Deaths</td><td>{result.stats.deaths}</td></tr>
            {#if result.stats.timeBonus}<tr><td>Time bonus</td><td>+{result.stats.timeBonus}</td></tr>{/if}
            <tr class="total"><td>Score</td><td>{result.stats.score}</td></tr>
          </tbody>
        </table>
        <div class="row" style="justify-content:center; margin-top:14px">
          <button class="btn" onclick={restart} data-testid="replay">Replay <kbd>R</kbd></button>
          {#if mode === 'campaign' && onnext}
            <button class="btn primary" onclick={() => onnext(result)} data-testid="next-level">{campaign && campaign.last ? 'Finish ★' : 'Next level ▶'} <kbd>Enter</kbd></button>
          {:else}
            <button class="btn primary" onclick={() => onexit && onexit('done')} data-testid="done">{mode === 'test' ? 'Back to editor' : 'Back to menu'} <kbd>Enter</kbd></button>
          {/if}
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
  .play { position: fixed; inset: 0; background: #05070f; display: grid; place-items: center; overflow: hidden; }
  canvas { display: block; image-rendering: pixelated; }
  .hud { position: absolute; top: 0; left: 0; right: 0; display: flex; align-items: flex-start; padding: 10px 12px; gap: 12px; pointer-events: none; }
  .hud > * { pointer-events: auto; }
  .left, .right { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .left { flex: 1; } .right { justify-content: flex-end; flex: 1; }
  .mid { color: rgba(255,255,255,.75); text-shadow: 0 2px 0 rgba(0,0,0,.6); font-size: 14px; padding-top: 6px; text-align: center; max-width: 30vw; }
  .hearts { display: flex; gap: 2px; background: rgba(8, 14, 36, .65); padding: 4px 8px; border-radius: 10px; border: 1px solid rgba(120,160,255,.3); }
  .chip { background: rgba(8, 14, 36, .65); border: 1px solid rgba(120,160,255,.3); border-radius: 10px; padding: 4px 10px; display: flex; align-items: center; gap: 6px; font-size: 16px; text-shadow: 0 1px 0 #000; min-height: 36px; }
  .chip b { font-variant-numeric: tabular-nums; }
  .chip.hurry { background: rgba(160, 20, 40, .8); animation: blink .5s infinite alternate; }
  .chip.pow { border-color: var(--accent2); }
  .chip.star { color: #ffe27a; }
  .sm { font-size: 11px; }
  .pix { image-rendering: pixelated; }
  .ibtn { background: rgba(8, 14, 36, .65); border: 1px solid rgba(120,160,255,.3); border-radius: 10px; width: 36px; height: 36px; display: grid; place-items: center; }
  .ibtn:hover { background: rgba(40, 60, 120, .85); }
  .boss { position: absolute; top: 58px; left: 50%; transform: translateX(-50%); width: min(420px, 60vw); text-align: center; text-shadow: 0 2px 0 #000; font-size: 13px; letter-spacing: .15em; color: #ffd8a8; }
  .boss .bar { height: 12px; border: 2px solid #ffd8a8; border-radius: 8px; background: rgba(0,0,0,.6); overflow: hidden; margin-top: 3px; }
  .boss .bar div { height: 100%; background: linear-gradient(#ff7a5a, #d83c3c); transition: width .25s; }
  .toast-in, .sign-in { position: absolute; left: 50%; transform: translateX(-50%); background: rgba(8, 14, 36, .82); border: 1px solid rgba(160,200,255,.4); padding: 8px 16px; border-radius: 12px; font-size: 16px; max-width: min(720px, 90vw); text-align: center; box-shadow: 0 6px 24px rgba(0,0,0,.4); }
  .toast-in { top: 100px; color: #ffe9a8; }
  .sign-in { bottom: 24%; background: rgba(60, 40, 12, .9); border-color: #d8a44a; color: #fff1d0; }
  .death { position: absolute; top: 40%; left: 50%; transform: translate(-50%); font-size: 54px; color: #fff; text-shadow: 0 4px 0 #c0233c, 0 0 20px rgba(255,80,100,.6); animation: pop .4s; }
  .help { position: absolute; bottom: 14px; left: 50%; transform: translateX(-50%); display: flex; gap: 14px; flex-wrap: wrap; justify-content: center; background: rgba(8, 14, 36, .72); padding: 6px 14px; border-radius: 10px; font-size: 13px; color: var(--dim); pointer-events: none; }
  .overlay { position: absolute; inset: 0; background: rgba(4, 8, 22, .65); display: grid; place-items: center; backdrop-filter: blur(2px); }
  .card { background: linear-gradient(#1b2b5c, #101a3a); border: 2px solid var(--line2); border-radius: 16px; padding: 20px 28px; min-width: 300px; text-align: center; box-shadow: 0 20px 60px rgba(0,0,0,.6); }
  .card.wide { min-width: 380px; }
  h2 { margin: 0 0 12px; font-size: 28px; color: var(--accent); text-shadow: 0 3px 0 #06102a; }
  h2.big { font-size: 38px; color: #ffe27a; }
  .col { display: flex; flex-direction: column; gap: 10px; }
  .vol { display: flex; align-items: center; justify-content: space-between; gap: 14px; }
  .vol input[type='range'] { width: 150px; }
  .stars { font-size: 44px; letter-spacing: 8px; color: #3a4a7a; margin-bottom: 8px; }
  .stars .on { color: #ffd84a; text-shadow: 0 0 14px rgba(255,216,74,.7); }
  table { margin: 0 auto; border-collapse: collapse; min-width: 260px; font-size: 17px; }
  td { padding: 4px 10px; text-align: left; } td:last-child { text-align: right; font-variant-numeric: tabular-nums; font-weight: 700; }
  tr.total td { border-top: 1px solid var(--line2); font-size: 22px; color: #ffe27a; padding-top: 8px; }
  .pad { margin: 12px 0 0; max-width: 320px; }
  .touch { position: absolute; inset: auto 0 12px 0; display: flex; justify-content: space-between; padding: 0 16px; pointer-events: none; }
  .touch button { pointer-events: auto; width: 68px; height: 68px; border-radius: 50%; background: rgba(40, 70, 150, .55); border: 2px solid rgba(160,200,255,.5); color: white; font-weight: 800; touch-action: none; }
  .touch .dpad, .touch .acts { display: flex; gap: 10px; align-items: flex-end; }
  .touch .big { width: 84px; height: 84px; background: rgba(240, 150, 40, .6); }
  @keyframes blink { to { filter: brightness(1.6); } }
  @keyframes pop { from { transform: translate(-50%) scale(.3); opacity: 0; } }
</style>
