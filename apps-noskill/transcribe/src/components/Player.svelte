<script>
  import { onMount } from 'svelte';
  import Waveform from './Waveform.svelte';
  import Icon from './Icon.svelte';
  import { app, setMedia, onMediaEvent, togglePlay, skip, seekWord, setRate, setVolume, startTicker, attachAudioFile, setSetting } from '../lib/store.svelte.js';
  import { fmtClock } from '../lib/transcript.js';

  let el = $state();
  onMount(() => {
    setMedia(el);
    startTicker();
    return () => setMedia(null);
  });
  const events = ['play', 'pause', 'ended', 'seeked', 'timeupdate', 'loadedmetadata'];
  $effect(() => {
    if (!el) return;
    const hs = events.map((t) => {
      const h = () => onMediaEvent(t);
      el.addEventListener(t, h);
      return [t, h];
    });
    return () => hs.forEach(([t, h]) => el.removeEventListener(t, h));
  });
  const rates = [0.5, 0.75, 1, 1.25, 1.5, 2];
</script>

<section class="player card" aria-label="Player">
  <div class="top">
    <video bind:this={el} src={app.mediaUrl || undefined} class={app.isVideo && 'show'} playsinline preload="auto" aria-label="Media player"><track kind="captions" /></video>
    <div class="col">
      {#if app.hasAudio || app.peaks}
        <Waveform />
      {:else}
        <div class="noaudio">
          <Icon name="link" size={20} />
          <div><b>No audio attached</b><br /><span class="muted">The transcript is fully editable and exportable. Attach the original audio for playback and re-running recognition.</span></div>
          <button class="btn" onclick={attachAudioFile} data-testid="attach-audio">Attach audio…</button>
        </div>
      {/if}
      <div class="transport">
        <button class="btn icon" onclick={() => seekWord(-1)} disabled={!app.hasAudio} title="Previous word (Alt+←)" aria-label="Previous word"><Icon name="back" /></button>
        <button class="btn icon primary play" onclick={togglePlay} disabled={!app.hasAudio} title="Play / pause (Space)" aria-label={app.playing ? 'Pause' : 'Play'} data-testid="play-btn">
          <Icon name={app.playing ? 'pause' : 'play'} size={18} />
        </button>
        <button class="btn icon" onclick={() => seekWord(1)} disabled={!app.hasAudio} title="Next word (Alt+→)" aria-label="Next word"><Icon name="fwd" /></button>
        <span class="time" data-testid="time"><b>{fmtClock(app.time, true)}</b> / {fmtClock(app.doc.duration || 0)}</span>
        <span class="grow"></span>
        <label class="ctl" title="Playback speed ([ and ])">
          Speed
          <select value={app.rate} onchange={(e) => setRate(+e.currentTarget.value)}>
            {#each rates as r}<option value={r}>{r}×</option>{/each}
          </select>
        </label>
        <label class="ctl" title="Volume">
          Vol
          <input type="range" min="0" max="1" step="0.05" value={app.volume} oninput={(e) => setVolume(+e.currentTarget.value)} aria-label="Volume" />
        </label>
        <label class="ctl" title="Keep the transcript scrolled to the spoken word">
          <input type="checkbox" checked={app.settings.follow} onchange={(e) => setSetting('follow', e.currentTarget.checked)} /> Follow
        </label>
      </div>
    </div>
  </div>
</section>

<style>
  .player { padding: 10px; }
  .top { display: flex; gap: 12px; align-items: stretch; }
  video { display: none; width: 220px; max-height: 150px; border-radius: 10px; background: #000; align-self: flex-start; }
  video.show { display: block; }
  .col { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
  .transport { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .play { width: 42px; height: 38px; justify-content: center; }
  .time { font-family: var(--mono); font-size: 13px; color: var(--muted); margin-left: 8px; }
  .time b { color: var(--text); font-weight: 600; }
  .grow { flex: 1; }
  .ctl { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--muted); }
  .ctl select { padding: 3px 22px 3px 6px; }
  .ctl input[type='range'] { width: 80px; }
  .noaudio { display: flex; align-items: center; gap: 14px; padding: 18px; border: 1px dashed var(--line); border-radius: 10px; min-height: 100px; }
  .noaudio div { flex: 1; font-size: 14px; }
</style>
