<!--
  Player: one Ruffle instance showing one game (a catalogue game, or the bytes of a local .swf). The parent chooses scaling, volume and pause.
  Scaling: fit fills the area; integer uses the largest whole multiple of the game's own size that fits; actual is the game's own size (the area scrolls).
  Exposes restart(), fullscreen(), focusGame(), saveFile access is in the parent.
-->
<script>
  import {loadRuffle, loadOptions, PLAYER_OPTIONS, quietHardwareWarning, watchPanic} from "../lib/ruffle.js";
  import {say, status} from "../lib/status.svelte.js";

  let {game, data = null, scale = "fit", volume = 0.8, muted = false, paused = false, onloaded = () => {}, onfail = () => {}} = $props();

  const START_HINT = "Click the game once: browsers keep its sound and keyboard until you do, and some intros wait for it.";
  let area, host;
  let player = null;
  let hintedFor = null;  // the game (id and title, so each opened local file counts) the click hint was shown for
  let ready = $state(null);  // the Ruffle element once its game is running, else null: the volume and pause effects follow it (a plain `player` has no reactivity, so they never re-ran)
  let nonce = $state(0);  // bumped by restart(): a fresh Ruffle instance, so the game starts again
  let phase = $state("loading");  // loading | running | failed
  let failure = $state("");
  let native = $state({width: 0, height: 0});  // the game's own stage size, from its SWF header
  let area_size = $state({width: 0, height: 0});

  /** Pure function. The whole-number scale at which a stage fits an area (at least 1). @example wholeScale({width: 640, height: 480}, {width: 1300, height: 700}) // 1 @example wholeScale({width: 320, height: 240}, {width: 1300, height: 700}) // 2 */
  const wholeScale = (stage, space) => Math.max(1, Math.floor(Math.min(space.width / stage.width, space.height / stage.height)));

  const size = $derived.by(() => {
    if (scale === "fit" || !native.width) return {width: "100%", height: "100%"};
    const k = scale === "integer" ? wholeScale(native, area_size) : 1;
    return {width: `${native.width * k}px`, height: `${native.height * k}px`};
  });

  /** Command. Starts the game again from the beginning. */
  export function restart() { nonce++; }
  /** Command. Makes the game fill the screen. Throws a readable error where the browser has no fullscreen. */
  export function fullscreen() {
    if (!player?.fullscreenEnabled) throw new Error("This browser does not allow fullscreen.");
    player.requestFullscreen();
  }
  /** Command. Gives the game the keyboard. */
  export function focusGame() { player?.focus(); }
  /** Query. The native size of the running game, or null before it is known. */
  export const nativeSize = () => native.width ? {...native} : null;

  $effect(() => {
    void [game.id, data, nonce];
    let cancelled = false;
    phase = "loading";
    ready = null;
    failure = "";
    (async () => {
      const ruffle = await loadRuffle();
      if (cancelled) return;
      const element = ruffle.createPlayer();
      element.className = "ruffle-host";
      element.addEventListener("loadedmetadata", () => {
        native = {width: element.metadata.width, height: element.metadata.height};
        phase = "running";
        ready = element;  // volume and pause are applied by the effects below, after this event: Ruffle refuses calls made inside it ("Unable to borrow Ruffle instance")
        element.focus();
        if (hintedFor !== `${game.id}:${game.title}`) { hintedFor = `${game.id}:${game.title}`; say(START_HINT); }  // once per game: a restart (after an import or a delete) must not overwrite that action's message
        onloaded(element.metadata);
      });
      quietHardwareWarning(element, () => say("This browser draws in software (hardware acceleration is off), so some games may run slowly."));
      watchPanic(element, () => {
        if (cancelled) return;
        phase = "failed";
        failure = "Ruffle could not load or run it (its message is shown below).";
        say(`Could not start ${game.title}. Ruffle shows the reason on the game area.`, true);
        onfail(failure);
      });
      host.replaceChildren(element);
      player = element;
      const options = data ? {data, ...PLAYER_OPTIONS} : loadOptions(game);
      await element.load(options);
    })().catch(error => {
      if (cancelled) return;
      phase = "failed";
      failure = String(error?.message ?? error);
      onfail(failure);
    });
    return () => {
      cancelled = true; player?.remove(); player = null; ready = null;
      if (status.text === START_HINT) say("");  // the hint is about this game: it must not outlive it
    };
  });

  $effect(() => { if (ready) ready.volume = muted ? 0 : volume; });
  $effect(() => {
    if (!ready) return;
    if (paused) ready.pause(); else if (!ready.isPlaying) ready.play();
  });
  $effect(() => {
    const watcher = new ResizeObserver(([entry]) => { area_size = {width: entry.contentRect.width, height: entry.contentRect.height}; });
    watcher.observe(area);
    return () => watcher.disconnect();
  });
</script>

<div class="area" bind:this={area} data-scale={scale}>
  <div class="host" bind:this={host} style:width={size.width} style:height={size.height}></div>
  {#if phase === "loading"}<div class="notice" role="status"><iconify-icon icon="mdi:timer-sand"></iconify-icon>Loading {game.title}</div>{/if}
  {#if phase === "failed"}<div class="notice failed" role="alert"><iconify-icon icon="mdi:alert-circle-outline"></iconify-icon>Could not start this game: {failure}</div>{/if}
</div>

<style>
  .area { position: relative; width: var(--full); height: var(--full); display: grid; place-items: center; overflow: auto; background: var(--canvas); }
  .area[data-scale="actual"] { place-items: safe center; }  /* a game bigger than the area scrolls from its top left, not from its middle */
  .host { flex: none; display: block; position: relative; }
  .host :global(ruffle-player) { display: block; width: var(--full); height: var(--full); }
  .notice { position: absolute; inset: var(--zero) var(--zero) auto var(--zero); display: flex; align-items: center; gap: var(--space-small); padding: var(--space-small) var(--space-medium); background: var(--panel); border-bottom: var(--line-width) solid var(--line); color: var(--muted); font-size: var(--font-size-small); letter-spacing: var(--letter-spacing); text-transform: uppercase; }
  .notice.failed { color: var(--color-error); }
</style>
