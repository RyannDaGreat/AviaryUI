<!--
  Audio bench (?dev=audio): a button per sound effect, track and jingle, hurry/pause toggles and volume sliders.
  Also exposes window.__renderAll / window.__schedulerTrace for the offline verification script
  (agents/.scratchpad/platform/audio/): it renders everything through the real output chain in OfflineAudioContexts.
-->
<script>
  import {initAudio, sfx, SFX_NAMES, setVolume, getVolume, setMuted, isMuted, buildOutputChain, playSfxInto} from "../game/audio.js";
  import {TRACKS, JINGLE_NAMES, playMusic, stopMusic, setHurry, pauseMusic, playJingle, currentTrack, renderTrackInto, renderJingleInto, schedulerTrace} from "../game/music.js";

  const BUSES = ["master", "music", "sfx"];
  const SAMPLE_RATE = 44100;
  const WINDOW_SECONDS = 0.05;  // short-term loudness window (50 ms) for the levelling check
  const SILENCE = 0.001;  // -60 dBFS: below this a sample counts as silent when measuring durations
  const SFX_RENDER_SECONDS = 2;  // longest effect (die) is ~1.2 s
  const SPAM_RATE_HZ = 10;  // the coin stress test: coins collected this often
  const SPAM_COUNT = 30;
  const PITCH_SPREAD = 0.06;  // ± pitch variation the game is expected to apply to repeated coins

  let volumes = $state(Object.fromEntries(BUSES.map(bus => [bus, getVolume(bus)])));
  let muted = $state(isMuted());
  let hurry = $state(false);
  let paused = $state(false);
  let pitch = $state(1);
  let pan = $state(0);
  let playing = $state(null);
  let status = $state("");

  /** Command. Starts audio (first click is the user gesture) and refreshes the shown track. */
  function wake() {
    initAudio();
    playing = currentTrack();
  }

  /** Command. Plays a jingle and shows when it ends. */
  async function jingle(name) {
    wake();
    status = `jingle ${name}…`;
    await playJingle(name);
    status = `jingle ${name} done`;
    playing = currentTrack();
  }

  /** Command. Plays SPAM_COUNT coins at SPAM_RATE_HZ with slight random pitch, like a coin row. */
  function coinSpam() {
    wake();
    for (let i = 0; i < SPAM_COUNT; i++) setTimeout(() => sfx("coin", {pitch: 1 + (Math.random() * 2 - 1) * PITCH_SPREAD}), i * 1000 / SPAM_RATE_HZ);
  }

  /**
   * Pure function. Level statistics of a rendered stereo buffer.
   *
   * @param {Float32Array[]} channels
   * @param {number} rate - sample rate
   * @returns {{peak, rmsDb, maxShortDb, start, end, nan}} peak linear; dB values in dBFS; start/end s of non-silence
   *
   * @example measure([new Float32Array([0, 0.5, -0.5, 0])], 4) // {peak: 0.5, nan: 0, start: 0.25, end: 0.75, ...}
   */
  function measure(channels, rate) {
    const length = channels[0].length;
    const window = Math.round(WINDOW_SECONDS * rate);
    let peak = 0, sum = 0, nan = 0, first = -1, last = -1, windowSum = 0, maxWindow = 0;
    for (let i = 0; i < length; i++) {
      let square = 0;
      for (const ch of channels) {
        const x = ch[i];
        if (Number.isNaN(x)) { nan++; continue; }
        const mag = Math.abs(x);
        if (mag > peak) peak = mag;
        if (mag > SILENCE) { if (first < 0) first = i; last = i; }
        square += x * x / channels.length;
      }
      sum += square;
      windowSum += square;
      if (i >= window) {
        let old = 0;
        for (const ch of channels) old += (ch[i - window] ** 2) / channels.length;
        windowSum -= old;
      }
      if (i >= window - 1) maxWindow = Math.max(maxWindow, windowSum / window);
    }
    const db = x => 10 * Math.log10(Math.max(x, 1e-12));
    const active = last > first ? last - first + 1 : 1;
    return {peak, rmsDb: db(sum / active), maxShortDb: db(maxWindow), start: first / rate, end: (last + 1) / rate, nan};
  }

  /**
   * Pure function. A 16-bit PCM WAV file of the channels, base64 encoded.
   *
   * @example wavBase64([new Float32Array(4)], 8000).slice(0, 4) // "UklG" ("RIFF")
   */
  function wavBase64(channels, rate) {
    const frames = channels[0].length, count = channels.length, bytes = 2;
    const view = new DataView(new ArrayBuffer(44 + frames * count * bytes));
    const text = (offset, s) => [...s].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
    text(0, "RIFF"); view.setUint32(4, 36 + frames * count * bytes, true); text(8, "WAVEfmt ");
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, count, true); view.setUint32(24, rate, true);
    view.setUint32(28, rate * count * bytes, true); view.setUint16(32, count * bytes, true); view.setUint16(34, 8 * bytes, true);
    text(36, "data"); view.setUint32(40, frames * count * bytes, true);
    for (let i = 0, o = 44; i < frames; i++) for (const ch of channels) { view.setInt16(o, Math.max(-1, Math.min(1, ch[i])) * 0x7fff, true); o += bytes; }
    let binary = "";
    const u8 = new Uint8Array(view.buffer);
    for (let i = 0; i < u8.length; i += 0x8000) binary += String.fromCharCode(...u8.subarray(i, i + 0x8000));
    return btoa(binary);
  }

  /**
   * Command (renders audio offline). Renders one item through the real output chain and measures it.
   *
   * @param {"sfx"|"track"|"jingle"|"mix"} kind - mix = a track with a stomp every half second on top
   * @returns {Promise<object>} measure() stats plus the WAV (if wav) and the bus volumes used
   */
  async function renderOne(kind, name, seconds, {wav = false, rate = 1} = {}) {
    const ctx = new OfflineAudioContext(2, Math.ceil(seconds * SAMPLE_RATE), SAMPLE_RATE);
    const chain = buildOutputChain(ctx, ctx.destination);
    if (kind === "sfx") playSfxInto(ctx, chain.sfx, name, {}, 0);
    if (kind === "track" || kind === "mix") renderTrackInto(ctx, chain.music, name, seconds, rate);
    if (kind === "mix") for (let t = 0.5; t < seconds - 0.5; t += 0.5) playSfxInto(ctx, chain.sfx, "stomp", {}, t);
    if (kind === "jingle") renderJingleInto(ctx, chain.music, name, 0);
    const buffer = await ctx.startRendering();
    const channels = [buffer.getChannelData(0), buffer.getChannelData(1)];
    return {kind, name, rate, ...measure(channels, SAMPLE_RATE), ...(wav ? {wav: wavBase64(channels, SAMPLE_RATE)} : {})};
  }

  /** Command (dev hook). Renders every effect, track and jingle; see renderOne. */
  async function renderAll({trackSeconds = 8, wav = false} = {}) {
    const out = [];
    for (const name of SFX_NAMES) out.push(await renderOne("sfx", name, SFX_RENDER_SECONDS, {wav}));
    for (const {id} of TRACKS) out.push(await renderOne("track", id, trackSeconds, {wav}));
    for (const {id} of TRACKS) out.push(await renderOne("track", id, trackSeconds, {wav: false, rate: 1.25}));
    for (const name of JINGLE_NAMES) out.push(await renderOne("jingle", name, 8, {wav}));
    out.push(await renderOne("mix", "glacier", trackSeconds, {wav}));
    return out;
  }

  if (import.meta.env.DEV) Object.assign(window, {__renderAll: renderAll, __renderOne: renderOne, __schedulerTrace: schedulerTrace});
</script>

<main class="bench">
  <h1>Audio bench</h1>
  <p>{status} Track: {playing ?? "none"}</p>

  <section>
    <h2>Buses</h2>
    {#each BUSES as bus (bus)}
      <label>{bus} <input type="range" min="0" max="1" step="0.01" bind:value={volumes[bus]} oninput={() => setVolume(bus, volumes[bus])}> {volumes[bus].toFixed(2)}</label>
    {/each}
    <label><input type="checkbox" bind:checked={muted} onchange={() => setMuted(muted)}> mute</label>
  </section>

  <section>
    <h2>Sound effects</h2>
    <label>pitch <input type="range" min="0.5" max="2" step="0.01" bind:value={pitch}> {pitch.toFixed(2)}</label>
    <label>pan <input type="range" min="-1" max="1" step="0.1" bind:value={pan}> {pan.toFixed(1)}</label>
    <div class="grid">
      {#each SFX_NAMES as name (name)}
        <button onclick={() => { wake(); sfx(name, {pitch, pan}); }}>{name}</button>
      {/each}
      <button onclick={coinSpam}>coin ×{SPAM_RATE_HZ}/s</button>
    </div>
  </section>

  <section>
    <h2>Music</h2>
    <div class="grid">
      {#each TRACKS as track (track.id)}
        <button onclick={() => { wake(); playMusic(track.id); playing = currentTrack(); }}>{track.name} ({track.id}, {track.bpm} bpm, {track.bars} bars)</button>
      {/each}
      <button onclick={() => { stopMusic(); playing = currentTrack(); }}>stop</button>
    </div>
    <label><input type="checkbox" bind:checked={hurry} onchange={() => setHurry(hurry)}> hurry</label>
    <label><input type="checkbox" bind:checked={paused} onchange={() => pauseMusic(paused)}> pause</label>
  </section>

  <section>
    <h2>Jingles</h2>
    <div class="grid">
      {#each JINGLE_NAMES as name (name)}
        <button onclick={() => jingle(name)}>{name}</button>
      {/each}
    </div>
  </section>
</main>

<style>
  .bench { --gap: 8px; --pad: 16px; padding: var(--pad); font-family: monospace; display: grid; gap: var(--pad); }
  .grid { display: flex; flex-wrap: wrap; gap: var(--gap); }
  label { display: inline-flex; gap: var(--gap); align-items: center; margin-right: var(--pad); }
</style>
