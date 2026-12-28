<!-- An arcade cabinet (window as large as the screen allows while a game shows or loads, the usual small dialog for the plain message): a game of Penguin Suite in a frame over the world. The game is the sibling app next to this page (../<id>/ when the suite is hosted); when it is not there the cabinet says so. The frame is removed when the dialog closes, so the game stops and its sound with it. Escape inside the frame closes the dialog like any other layer (game/arcade/overlay.js forwardEscape). -->
<script>
  import {onMount, onDestroy} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {gamePath} from "../game/arcade/cabinets.js";
  import {CLOSED, PLAYING, MISSING, MISSING_TEXT, nextState, isSibling, leftGame, forwardEscape} from "../game/arcade/overlay.js";

  let {cabinet, onclose} = $props();
  let modal, frame = $state(null);
  let state = $state(nextState(CLOSED, "open"));
  /** Why the check failed, when the request itself did (a network error), shown under the plain message. */
  let problem = $state("");
  const url = new URL(gamePath(cabinet.id), location.href).href;
  let stopForwarding = null;

  /** Command. Looks for the game next to this page; the frame opens only when it is there. */
  async function look() {
    let verdict;
    try {
      const answer = await fetch(url);
      verdict = isSibling({ok: answer.ok, html: await answer.text()}, document.title);
    } catch (error) {
      problem = `The request for ${url} failed: ${error.message}`;
      verdict = false;
    }
    state = nextState(state, verdict ? "found" : "missing");
  }

  /** Command. The game has loaded (or gone to another page): wire Escape, then give it the keyboard. */
  function loaded() {
    const win = frame.contentWindow;
    if (leftGame(url, win.location.href)) { state = nextState(state, "left"); modal.close(); return; }  // the game's own Penguin Suite button goes to the hub: that closes the cabinet
    stopForwarding?.();
    stopForwarding = forwardEscape(win, window, (type, init) => new KeyboardEvent(type, init));
    win.focus();
  }

  onMount(() => { modal.open(); look(); });
  onDestroy(() => stopForwarding?.());
  /** Command. The dialog closed (any way): the state ends, then the app is told (it takes the pointer back). */
  function closed(event) { state = nextState(state, "close"); onclose(event); }
</script>

<Modal bind:this={modal} title={`${cabinet.title} cabinet`} class={state === MISSING ? "" : "cabinet"} cancel="Close" onclose={closed}>
  {#if state === PLAYING}
    <iframe class="cabinet-frame" bind:this={frame} src={url} title={cabinet.title} allow="autoplay; fullscreen; gamepad; clipboard-write" onload={loaded}></iframe>
  {:else if state === MISSING}
    <div class="cabinet-note plain-body"><p><strong>{cabinet.title}</strong></p><p>{MISSING_TEXT}</p>{#if problem}<p class="note error-text">{problem}</p>{/if}</div>
  {:else}
    <div class="cabinet-note plain-body"><p class="note">Starting {cabinet.title}</p></div>
  {/if}
  {#snippet actions()}<span class="note cabinet-line">{cabinet.line}</span>{/snippet}
</Modal>
