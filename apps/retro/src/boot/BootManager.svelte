<!--
  Penguin Boot Manager: a text-mode menu that picks the system to start, as dual-boot loaders did. Arrow keys and
  Enter, or click a row. A countdown starts the highlighted system unless a key is pressed.
-->
<script>
  import {SKINS} from "../os/skins.js";
  import {audioContext} from "../os/sfx.js";

  let {os} = $props();

  const COUNTDOWN = 15;  // seconds before the highlighted system starts on its own
  const COLUMNS = 40;    // the text grid is this many characters of the font size wide (as a 40-column text mode)
  const systems = Object.values(SKINS);
  let index = $state(Math.max(0, systems.findIndex(skin => skin.id === os.skin)));
  let seconds = $state(COUNTDOWN);
  let counting = $state(true);
  let root = $state();

  $effect(() => {
    if (!counting) return;
    const timer = setInterval(() => { seconds -= 1; if (seconds <= 0) start(); }, 1000);
    return () => clearInterval(timer);
  });
  $effect(() => { root?.focus(); });

  /** Command. Starts the highlighted system (and unlocks audio, since this is a user gesture). */
  function start(i = index) {
    counting = false;
    audioContext();
    os.boot(systems[i].id);
  }

  /** Command. Arrow keys move, Enter starts; any key stops the countdown. */
  function keydown(event) {
    counting = false;
    if (event.key === "ArrowDown") { event.preventDefault(); index = (index + 1) % systems.length; }
    else if (event.key === "ArrowUp") { event.preventDefault(); index = (index + systems.length - 1) % systems.length; }
    else if (event.key === "Enter") { event.preventDefault(); event.stopPropagation(); start(); }  // stop: the boot sequence now listening on the window must not take this Enter as "skip"
    else if (/^[1-9]$/.test(event.key) && Number(event.key) <= systems.length) { event.stopPropagation(); start(Number(event.key) - 1); }
  }
</script>

<div class="manager" style="--size:{os.screenSize.w / COLUMNS}px" role="menu" aria-label="Boot manager" tabindex="-1" bind:this={root} onkeydown={keydown}>
  <pre class="banner" aria-hidden="true">{`   .--.
  |o_o |    PENGUIN BOOT MANAGER  v2.1
  |:_/ |    (C) 1993-2001 Rookery Systems
 //   \\ \\
(|     | )
/'\\_   _/\`\\
\\___)=(___/`}</pre>
  <p class="lead">Choose a system to start:</p>
  <div class="list">
    {#each systems as skin, i}
      <button type="button" role="menuitem" class={["row", {on: i === index}]} onpointerenter={() => { index = i; counting = false; }} onclick={() => start(i)}>
        <span class="num">{i + 1}.</span><span class="name">{skin.name}</span><span class="style">{skin.style}</span><span class="era">{skin.era}</span>
      </button>
    {/each}
  </div>
  <p class="hint">Use ↑ and ↓ to choose, Enter to start. Click works too.</p>
  <p class="count">{counting ? `${systems[index].name} starts in ${seconds} s. Press any key to wait.` : " "}</p>
  <p class="foot">Penguin Retro: every system, name, icon, sound and picture here is original.</p>
</div>

<style>
  .manager {
    --ink: #c0c0c0; --bright: #ffffff; --dim: #808080; --bar: #c0c0c0; --bar-ink: #000; --accent: #55ffff;
    --pad: 5%; --row-h: 1.8em; --num-w: 2.5em; --name-w: 10em; --style-w: 14em;
    position: absolute; inset: 0; background: #000; color: var(--ink); font-family: var(--r-font-mono); font-size: var(--size);
    padding: var(--pad); display: flex; flex-direction: column; gap: 0.5em; outline: none;
  }
  .banner { margin: 0; color: var(--accent); line-height: 1.05; font-family: inherit; }
  .lead { margin: 0.6em 0 0; color: var(--bright); }
  .list { display: flex; flex-direction: column; border: 2px solid var(--dim); padding: 0.3em; }
  .row { display: flex; align-items: center; height: var(--row-h); padding: 0 0.5em; background: none; border: 0; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .row.on { background: var(--bar); color: var(--bar-ink); }
  .num { width: var(--num-w); }
  .name { width: var(--name-w); }
  .style { width: var(--style-w); }
  .era { opacity: 0.8; }
  .hint, .count, .foot { margin: 0; }
  .count { color: var(--bright); min-height: 1.2em; white-space: pre; }
  .foot { margin-top: auto; color: var(--dim); }
</style>
