<!-- Join: the card a friend's invite link opens. Choose a name and a colour, press Join, and wait for the host. -->
<script>
  import {onMount} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {PLAYER_COLORS, cleanName} from "../game/net/codec.js";
  import {loadPlayerPrefs, savePlayerPrefs} from "../game/net/prefs.js";

  /**
   * @type {{net: object, onjoin: (player: {name: string, color: string}) => Promise<void>, oncancel: () => void}}
   * net: the connection state (`game.net.state`). onjoin joins the host's world and starts it (it throws the reason when that fails); oncancel stops waiting and closes the card.
   */
  let {net, onjoin, oncancel} = $props();
  let modal;
  const prefs = loadPlayerPrefs();
  let name = $state(prefs.name), color = $state(prefs.color), note = $state(""), joining = $state(false);

  onMount(() => modal.open());
  export const close = () => modal.close();

  /** Command. Remembers the name and colour. */
  function remember() { savePlayerPrefs({name, color}); }

  /** Command. Joins. A failure is shown on the card; waiting for a host that is not there yet is not a failure (the status line says so). */
  async function join() {
    remember(); note = ""; joining = true;
    try { await onjoin({name: cleanName(name) || prefs.name, color}); }
    catch (err) { if (!err.cancelled) note = err.message; }
    finally { joining = false; }
  }
</script>

<Modal bind:this={modal} title="Join a friend's world" class="wide" cancel="Cancel" onclose={oncancel}>
  <p>You opened an invite link. Choose how you appear, then join. If the host is not online yet, this page waits for them.</p>
  <div class="section-title">You</div>
  <div class="theme-toolbar framed" aria-label="Your penguin">
    <span class="bar-label joined-control sq-2">Name</span>
    <label class="bar-field"><input aria-label="Player name" bind:value={name} onchange={() => { name = cleanName(name) || prefs.name; remember(); }} spellcheck="false" disabled={joining} /></label>
  </div>
  <div class="swatches" role="radiogroup" aria-label="Colour">
    {#each PLAYER_COLORS as c}
      <button class="theme-control swatch" class:active={color === c} role="radio" aria-checked={color === c} aria-label={`Colour ${c}`} style:--swatch={c} type="button" disabled={joining} onclick={() => { color = c; remember(); }}></button>
    {/each}
  </div>
  {#if joining}<p class="status" role="status">{net.text}</p>{/if}
  {#if note}<p class="error-text" role="alert">{note}</p>{/if}

  {#snippet actions()}
    <button class="theme-control bar-primary" type="button" use:squares={{min: 4}} disabled={joining || !cleanName(name)} onclick={join}>Join</button>
  {/snippet}
</Modal>

<style>
  .swatches { display: flex; gap: var(--space-small); flex-wrap: wrap; }
  .swatch { width: var(--toolbar-height); height: var(--toolbar-height); padding: var(--zero); background: var(--swatch); }
  .swatch.active { outline: var(--line-width) solid var(--accent); outline-offset: calc(-2 * var(--line-width)); }
  .status { color: var(--text); }
</style>
