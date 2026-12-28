<!--
  Audience — the second window a presenter view opens (#/audience): it says hello on the BroadcastChannel, receives the
  deck and position once, then mirrors every action the presenter takes with its own follower player, drawn as a
  full-window slideshow. Double-click toggles full screen (a new window cannot ask for it without a user gesture).
-->
<script>
  import {onMount} from "svelte";
  import Slideshow from "./Slideshow.svelte";
  import {ShowPlayer, AUDIENCE_CHANNEL} from "./player.svelte.js";

  let player = $state.raw(null);

  /** Command. Enter or leave full screen. */
  function toggleFull() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(error => console.warn(`Audience: full screen refused (${error.message})`));
  }

  onMount(() => {
    document.title = "Penguin Slides — audience";
    const channel = new BroadcastChannel(AUDIENCE_CHANNEL);
    channel.onmessage = ({data}) => {
      if (data.type === "init") {
        player?.stop();
        const next = new ShowPlayer(data.deck, {follower: true});
        next.start(data.slide);
        next.jump(data.slide, data.done);
        next.ink = data.ink;
        player = next;
      } else if (data.type === "action" && player) player.apply(data.action);
    };
    channel.postMessage({type: "hello"});
    return () => { channel.close(); player?.stop(); };
  });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (Double-click is a shortcut for the browser's own full-screen key, F11.) -->
<div class="audience" ondblclick={toggleFull}>
  {#if player}
    {#key player}<Slideshow {player} audience />{/key}
  {:else}
    <p class="waiting">Waiting for the presenter view…</p>
  {/if}
</div>

<style>
  .audience { position: fixed; inset: var(--zero); background: var(--show-black); }
  .waiting { position: absolute; inset: var(--zero); display: grid; place-items: center; margin: var(--zero); color: var(--show-end-ink); font-size: var(--show-end-size); letter-spacing: var(--letter-spacing); }
</style>
