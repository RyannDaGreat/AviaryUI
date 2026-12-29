<!-- Online: choose your name and colour, start playing online, and while online see who is here, go to them, and how well the world is synced. -->
<script>
  import {onMount, onDestroy} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {PLAYER_COLORS, cleanName} from "../game/net/codec.js";
  import {loadPlayerPrefs, savePlayerPrefs} from "../game/net/prefs.js";

  /** Milliseconds between refreshes of the player list (distances change as people walk). */
  const REFRESH_MS = 1000;
  /**
   * @type {{game: object, net: object, playing: boolean, worldName?: string, onclose: () => void, onplay: (player: {name: string, color: string}) => void, onhost: (player: {name: string, color: string}) => Promise<void>, onleave: () => void}}
   * net: the connection state (`game.net.state`). playing: a world is running (it can be opened to friends). worldName: the name of that world in the list of worlds. onplay starts the online world; onhost opens the running world to friends (the app stores the world first and gives it back its own link); onleave goes back to the title screen.
   */
  let {game, net, playing = false, worldName = "", onclose, onplay, onhost, onleave} = $props();
  let modal;
  const prefs = loadPlayerPrefs();
  let name = $state(prefs.name), color = $state(prefs.color);
  let note = $state(""), tick = $state(0), starting = $state(false), bringPolicy = $state(game.net.bring.policy);
  const timer = setInterval(() => tick++, REFRESH_MS);

  const commons = $derived(net.role === "online"), hosting = $derived(net.role === "host"), guest = $derived(net.role === "guest");
  const online = $derived(net.role !== "solo");
  const players = $derived((tick, online ? game.net.players() : []));
  const canRetry = $derived(online && net.phase === "error");
  const canHost = $derived(!online && playing);

  /** Command. Opens the running world to friends: makes the link. A failure is shown in the dialog. */
  async function openToFriends() {
    remember(); note = "";
    try { await onhost({name: cleanName(name) || prefs.name, color}); }
    catch (err) { note = err.message; }
  }

  /** Command. Copies the invite link. Needs a secure page (https or localhost); otherwise it says so and the link can be selected by hand. */
  async function copyLink() {
    if (!navigator.clipboard) { note = "This page cannot copy by itself (it needs https). Select the link and copy it by hand."; return; }
    try { await navigator.clipboard.writeText(net.link); note = "Link copied."; }
    catch (err) { note = `The link could not be copied: ${err.message}. Select it and copy it by hand.`; }
  }

  /** Command. Makes a new link: the old one stops working and everyone has to come back with the new one. */
  function newLink() { try { game.net.newLink(); note = "New link made. The old link no longer works."; } catch (err) { note = err.message; } }

  /** Command. Stops sharing: everyone is dropped and the world goes on as your own world. */
  function stopSharing() { game.net.leave(); note = "The world is no longer open to friends."; }

  onMount(() => modal.open());
  onDestroy(() => clearInterval(timer));
  export const close = () => modal.close();

  /** Command. Remembers the name and colour. */
  function remember() { savePlayerPrefs({name, color}); }

  /** Command. Starts playing online. A failure is shown in the dialog (the app has already reported it). */
  async function play() {
    remember(); note = ""; starting = true;
    try { await onplay({name: cleanName(name) || prefs.name, color}); } // the app closes this dialog when the world starts
    catch (err) { note = err.message; }
    finally { starting = false; }
  }

  /** Command. Moves next to a player and closes the dialog. */
  function go(player) {
    try { game.net.teleportTo(player); modal.close(); }
    catch (err) { note = err.message; }
  }

  /** Command. Asks a player to come to where you stand (they may say /stay). */
  function bring(player) {
    try { note = game.net.bring.request(player); }
    catch (err) { note = err.message; }
  }
  /** Command. Sets who may bring you (warp/bring.js). */
  function setBring(policy) { note = game.net.bring.setPolicy(policy); bringPolicy = policy; }

  /** Query. A distance for the list. */
  const distanceText = player => player.self ? "you" : player.distance === null ? "..." : `${Math.round(player.distance)} blocks`;
  /** Query. A place for the list. */
  const placeText = player => player.x === undefined ? "" : `${Math.round(player.x)} ${Math.round(player.y)} ${Math.round(player.z)}`;
</script>

<Modal bind:this={modal} title="Play online" class="wide" cancel="Close" {onclose}>
  <div class="section-title">You</div>
  <div class="theme-toolbar framed" aria-label="Your penguin">
    <span class="bar-label joined-control sq-2">Name</span>
    <label class="bar-field"><input aria-label="Player name" bind:value={name} onchange={() => { name = cleanName(name) || prefs.name; remember(); }} spellcheck="false" disabled={online} /></label>
  </div>
  <div class="swatches" role="radiogroup" aria-label="Colour">
    {#each PLAYER_COLORS as c}
      <button class="theme-control swatch" class:active={color === c} role="radio" aria-checked={color === c} aria-label={`Colour ${c}`} style:--swatch={c} type="button" disabled={online} onclick={() => { color = c; remember(); }}></button>
    {/each}
  </div>

  {#if online}
    {#if hosting}
      <div class="section-title">Your world is open to friends</div>
      <p>Send this link. Whoever opens it joins your world, at your time of day and in your weather.</p>
      <div class="theme-toolbar framed" aria-label="Invite link">
        <label class="bar-field"><input aria-label="Invite link" readonly value={net.link} onfocus={e => e.currentTarget.select()} spellcheck="false" /></label>
        <button class="theme-control" type="button" use:squares={{min: 3}} onclick={copyLink}>Copy</button>
        <button class="theme-control" type="button" use:squares={{min: 4}} title="Make a new link for this world. The old one stops working and everyone leaves." onclick={newLink}>New link</button>
      </div>
      <p class="note">Keep this page open and in front: the world stops when it closes or goes to the background. This is an early version: creatures and village folk run on every player's own computer, so they can differ between players.</p>
    {:else if guest}
      <div class="section-title">{net.hostName}'s world</div>
      {#if !net.hostHere && net.phase === "live"}<p class="error-text" role="alert">The host left. The world stays on this computer: use Save to keep a copy of it.</p>{/if}
    {:else}
      <div class="section-title">The shared world</div>
    {/if}
    <p class="status" role="status">{net.text}</p>
    <p class="status" role="status">{net.sync}</p>
    <p class="note">{net.cells} changed blocks are kept on this computer.{#if commons} Region {net.region}.{/if}</p>
    {#if net.error}<p class="error-text" role="alert">{net.error} You can keep playing: your changes are kept and spread when you are connected again.</p>{/if}
    <div class="section-title">Who may bring you</div>
    <div class="joined-controls" role="group" aria-label="Who may bring you">
      {#each [["auto", "Friends (3 s)"], ["ask", "Ask me"], ["off", "Nobody"]] as [policy, label]}<button class="theme-control" class:active={bringPolicy === policy} aria-pressed={bringPolicy === policy} type="button" use:squares={{min: 4}} onclick={() => setBring(policy)}>{label}</button>{/each}
    </div>
    <p class="note">Bring asks a player to come to you; Go takes you to them. /bring, /tp and /warp do the same. A player you bring moves after 3 seconds unless they type /stay.</p>
    <div class="section-title">{hosting ? "Connected now" : "Players online"} ({players.length})</div>
    <div class="players">
      {#each players as p (p.id)}
        <div class="player-row"><i class="dot" style:--swatch={p.color}></i><span class="who">{p.name}{p.self ? " (you)" : ""}</span><span class="note">{distanceText(p)}</span><span class="note place">{placeText(p)}</span>
          {#if !p.self}<span class="joined-controls"><button class="theme-control" type="button" use:squares={{min: 2}} disabled={p.x === undefined} onclick={() => go(p)}>Go</button><button class="theme-control" type="button" use:squares={{min: 3}} title="Ask this player to come to where you stand" onclick={() => bring(p)}>Bring</button></span>{/if}</div>
      {/each}
    </div>
  {:else}
    {#if canHost}
      <div class="section-title">Open {worldName ? `"${worldName}"` : "this world"} to friends</div>
      <p>Makes a link to the world you are playing now. Friends who open it join your world. Your world stays yours: it is saved on this computer, and the link stays with it, so the same link works the next time you open it to friends.</p>
    {/if}
    <div class="section-title">One world for everyone</div>
    <p>Everyone who plays online is in the same world, Penguin Commons. There is no server: your browser keeps its own copy of the changes and swaps them with the players you meet, so the world spreads from player to player. Nothing is checked, so anyone can change anything.</p>
    <p class="note">Offline play (a world of your own) is unchanged: use New world or a demo on the title screen.</p>
    {#if net.error}<p class="error-text" role="alert">{net.error}</p>{/if}
  {/if}
  {#if note}<p class="note" role="status">{note}</p>{/if}

  {#snippet actions()}
    {#if online}
      <button class="theme-control" type="button" use:squares={{min: 4}} onclick={() => game.net.retry()}>{canRetry ? "Try again" : "Reconnect"}</button>
      {#if hosting}<button class="theme-control bar-primary" type="button" use:squares={{min: 4}} onclick={stopSharing}>Stop sharing</button>
      {:else}<button class="theme-control bar-primary" type="button" use:squares={{min: 4}} onclick={onleave}>Leave online</button>{/if}
    {:else}
      {#if canHost}<button class="theme-control bar-primary" type="button" use:squares={{min: 4}} disabled={!cleanName(name)} onclick={openToFriends}>Open to friends</button>{/if}
      <button class="theme-control" class:bar-primary={!canHost} type="button" use:squares={{min: 4}} disabled={starting || !cleanName(name)} onclick={play}>Play online</button>
    {/if}
  {/snippet}
</Modal>

<style>
  .swatches { display: flex; gap: var(--space-small); flex-wrap: wrap; }
  .swatch { width: var(--toolbar-height); height: var(--toolbar-height); padding: var(--zero); background: var(--swatch); }
  .swatch.active { outline: var(--line-width) solid var(--accent); outline-offset: calc(-2 * var(--line-width)); }
  .status { color: var(--text); }
  .players { display: flex; flex-direction: column; }
  .player-row { display: flex; align-items: center; gap: var(--space-medium); min-height: var(--toolbar-height); border-bottom: var(--line-width) solid var(--line); font-size: var(--font-size-normal); }
  .player-row .who { flex: 1; }
  .dot { display: block; width: var(--toolbar-height); height: calc(var(--toolbar-height) / 2); background: var(--swatch); flex: none; }
</style>
