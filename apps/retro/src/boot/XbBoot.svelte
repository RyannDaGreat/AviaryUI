<!--
  Floe XB start-up: a short self test, the black splash with the logo and the sliding progress blocks, the blue
  welcome screen where you click your user name, then "Loading your personal settings" and the desktop.
-->
<script>
  import {onDestroy, untrack} from "svelte";
  import {Stages} from "./stages.svelte.js";
  import {playChime} from "./chimes.js";

  let {os} = $props();

  const POST_MS = 1200, SPLASH_MS = 3600, LOADING_MS = 1800;
  const DEMO_LOGIN_MS = 1200;  // a demo picks the user by itself after this long
  const BLOCK_PERIOD = 1600;   // ms for the three progress blocks to cross the track

  let now = $state(performance.now());
  let chosen = $state(null);
  const users = untrack(() => [{name: os.settings.user, icon: "user"}, {name: "Guest", icon: "app-toboggan"}]);
  const stages = untrack(() => new Stages([{name: "post", ms: POST_MS}, {name: "splash", ms: SPLASH_MS}, {name: "login", ms: null}, {name: "loading", ms: LOADING_MS}],
    {fast: os.fastBoot, ondone: () => os.bootDone(), onstage: name => {
      if (name === "login" && (os.fastBoot || os.pendingDemo)) setTimeout(() => login(users[0]), os.fastBoot ? 0 : DEMO_LOGIN_MS);
    }}));
  untrack(() => { if (os.bootStage) stages.goto(os.bootStage); });  // log off: straight back to the welcome screen

  let frame = requestAnimationFrame(function tick() { now = performance.now(); frame = requestAnimationFrame(tick); });
  onDestroy(() => { cancelAnimationFrame(frame); stages.stop(); });
  const elapsed = $derived(now - stages.started);

  /** Command. Logs a user in: the welcome message, the startup music, then the desktop. */
  function login(user) {
    if (stages.name !== "login") return;
    chosen = user;
    playChime(os, "startup");
    stages.next();
  }

  /** Command. Click or key skips a timed stage (not the log-in screen); Escape skips to it. */
  function skip(event) {
    if (stages.name === "login") return;
    if (event.key === "Escape") stages.skipAll();
    else if (event.type === "click" || event.type === "keydown") stages.next();
  }
</script>

<svelte:window onkeydown={skip} />

<div class="boot">
  {#if stages.name === "post"}
    <button type="button" class="layer post" aria-label="Skip" onclick={skip}>
      <p>Rookery IceBIOS v8.10 · FLOE Quad-Fin 1.4 GHz · 262144K OK</p>
      <p>Booting from GLACIER HD 40G ...</p>
    </button>
  {:else if stages.name === "splash"}
    <button type="button" class="layer splash" aria-label="Skip" onclick={skip}>
      <div class="mark">
        <img src={os.icon("logo-floe", 48)} alt="" />
        <div class="words"><span class="brand">Floe</span><sup>XB</sup><span class="edition">Igloo Edition</span></div>
      </div>
      <div class="track">
        {#each [0, 1, 2] as i}<span class="block" style="left:{((elapsed / BLOCK_PERIOD + i * 0.06) % 1.25) * 100 - 15}%"></span>{/each}
      </div>
      <p class="copy">Copyright © Rookery Systems</p>
    </button>
  {:else if stages.name === "login"}
    <div class="layer welcome">
      <div class="band top"></div>
      <div class="middle">
        <div class="left">
          <img src={os.icon("logo-floe", 48)} alt="" />
          <p class="brandline">Floe<sup>XB</sup></p>
          <p class="hint">To begin, click your user name</p>
        </div>
        <div class="divider"></div>
        <div class="right">
          {#each users as user}
            <button type="button" class="user" onclick={() => login(user)}>
              <img src={os.icon(user.icon, 48)} alt="" /><span>{user.name}</span>
            </button>
          {/each}
        </div>
      </div>
      <div class="band bottom">
        <button type="button" class="turnoff" onclick={() => os.shutdown("off")}><span class="power"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v8M7.5 6.5a7.5 7.5 0 1 0 9 0" /></svg></span>Turn off computer</button>
        <span class="tip">After you log on, you can add or change accounts in the Control Panel.</span>
      </div>
    </div>
  {:else}
    <div class="layer welcome loading">
      <div class="band top"></div>
      <div class="middle"><p class="big">welcome</p><p class="hint">Loading {chosen?.name ?? ""}'s personal settings...</p></div>
      <div class="band bottom"></div>
    </div>
  {/if}
</div>

<style>
  .boot {
    --blue-dark: #00309c; --blue: #5a7edc; --blue-mid: #3c67d4; --band: #0b2c8f; --orange: #f0a040; --white: #ffffff;
    --track-w: 140px; --track-h: 14px; --block-w: 9px; --logo: 96px; --pad: 24px; --tile: 48px; --radius: 4px; --mono: 18px;
    position: absolute; inset: 0; background: #000; font-family: var(--r-font); color: var(--white);
  }
  .layer { position: absolute; inset: 0; width: 100%; padding: 0; border: 0; background: #000; color: inherit; font: inherit; cursor: default; }
  .post { padding: var(--pad); text-align: left; font-family: var(--r-font-mono); font-size: var(--mono); color: #aaa; }
  .post p { margin: 0 0 4px; }
  .splash { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 36px; }
  .mark { display: flex; align-items: center; gap: 14px; }
  .mark img { width: var(--logo); height: var(--logo); }
  .words { display: flex; align-items: flex-start; position: relative; font-weight: 700; font-size: 56px; line-height: 1; letter-spacing: -1px; }
  .words sup { font-size: 22px; color: var(--orange); margin-left: 4px; }
  .edition { position: absolute; right: 0; bottom: -18px; font-size: 13px; font-weight: 400; font-style: italic; letter-spacing: 0; color: #ccc; }
  .track { position: relative; width: var(--track-w); height: var(--track-h); border: 2px solid #b2b2b2; border-radius: 5px; overflow: hidden; }
  .block { position: absolute; top: 2px; bottom: 2px; width: var(--block-w); border-radius: 1px; background: linear-gradient(#a8c4ff, #2c5ad8 50%, #6c94ff); }
  .copy { position: absolute; bottom: var(--pad); left: var(--pad); margin: 0; font-size: 11px; color: #888; }
  .welcome { background: var(--blue); display: flex; flex-direction: column; }
  .band { height: 12%; background: var(--band); position: relative; display: flex; align-items: center; padding: 0 var(--pad); }
  .band.top::after, .band.bottom::before { content: ""; position: absolute; left: 0; right: 0; height: 2px; background: linear-gradient(90deg, transparent, var(--white) 30%, var(--orange) 70%, transparent); }
  .band.top::after { bottom: 0; } .band.bottom::before { top: 0; }
  .middle { flex: 1; display: flex; align-items: center; justify-content: center; gap: 40px; background: radial-gradient(ellipse at 15% 20%, #7c9ee8, var(--blue) 60%); }
  .left { width: 40%; text-align: right; }
  .left img { width: var(--logo); height: var(--logo); }
  .brandline { margin: 4px 0 18px; font-size: 40px; font-weight: 700; }
  .brandline sup { font-size: 16px; color: var(--orange); }
  .hint { margin: 0; font-size: 15px; }
  .divider { align-self: stretch; margin: 10% 0; width: 1px; background: linear-gradient(transparent, #c8d8ff, transparent); }
  .right { width: 40%; display: flex; flex-direction: column; gap: 12px; }
  .user { display: flex; align-items: center; gap: 14px; padding: 8px; width: 80%; border: 0; border-radius: var(--radius); background: transparent; color: var(--white); font: inherit; font-size: 19px; text-align: left; cursor: pointer; }
  .user:hover { background: linear-gradient(90deg, var(--blue-dark), transparent); }
  .user img { width: var(--tile); height: var(--tile); border: 2px solid var(--white); border-radius: var(--radius); background: #fff; }
  .turnoff { display: flex; align-items: center; gap: 8px; border: 0; background: none; color: var(--white); font: inherit; font-size: 14px; cursor: pointer; }
  .power { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 4px; background: linear-gradient(#f06a4a, #c3300f); border: 1px solid #fff; }
  .power svg { width: 16px; height: 16px; fill: none; stroke: #fff; stroke-width: 2.8; stroke-linecap: round; }  /* the power sign (no font has it reliably) */
  .tip { margin-left: auto; font-size: 12px; color: #c8d8ff; width: 40%; }
  .loading .middle { flex-direction: column; gap: 6px; }
  .big { margin: 0; font-size: 64px; font-style: italic; font-weight: 700; }
</style>
