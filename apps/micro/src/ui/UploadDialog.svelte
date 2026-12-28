<!-- UploadDialog: flash the built sketch to a real Uno-compatible board over Web Serial (STK500v1 bootloader). -->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {hasWebSerial, uploadViaWebSerial} from "../io/stk500.js";
  import {build} from "../state/runtime.svelte.js";

  let modal;
  let state = $state({phase: "idle", message: "", done: 0, total: 0});
  const secure = window.isSecureContext;
  const supported = hasWebSerial();
  const hex = $derived(build.result?.ok ? build.result.hex : null);

  export const open = () => modal.open();

  /** Command. Asks for a port and uploads; shows progress and any error in the dialog. */
  async function upload() {
    state = {phase: "working", message: "Choose the board's port...", done: 0, total: 0};
    try {
      const result = await uploadViaWebSerial(hex, {onProgress: ({phase, done, total}) => { state = {phase: "working", message: phase, done, total}; }});
      state = {phase: "done", message: `Uploaded ${result.bytes} bytes in ${result.pages} pages and verified them. The sketch is running on the board.`, done: 0, total: 0};
    } catch (error) {
      if (error.name === "NotFoundError") { state = {phase: "idle", message: "", done: 0, total: 0}; return; }  // the user closed the port chooser
      console.error(error);
      state = {phase: "error", message: error.message, done: 0, total: 0};
    }
  }
</script>

<Modal bind:this={modal} title="Upload to a board" class="fit" cancel="Close">
  <div class="body">
    <p>Flashes the built sketch to a real <strong>Uno-compatible board</strong> (ATmega328P with the standard bootloader) over USB, using Web Serial and the STK500 protocol.</p>
    <ul>
      <li class:bad={!supported}>Web Serial: {supported ? "available" : "not available. Use Chrome or Edge."}</li>
      <li class:bad={!secure}>Secure context: {secure ? "yes" : "no. Web Serial only works over https or on localhost; this page is plain http."}</li>
      <li class:bad={!hex}>Build: {hex ? "ready" : "press Verify first (the sketch must build without errors)."}</li>
    </ul>
    <p class="note">Tested against a software model of the bootloader only. It has not been tried on real hardware.</p>
    <div class="status" role="status" aria-live="polite">
      {#if state.phase === "working"}{state.message}{state.total ? ` ${state.done} / ${state.total}` : ""}
      {:else if state.phase === "done"}<span class="ok">{state.message}</span>
      {:else if state.phase === "error"}<span class="err">{state.message}</span>
      {:else}&nbsp;{/if}
    </div>
  </div>
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 3}} disabled={!supported || !secure || !hex || state.phase === "working"} onclick={upload}>Choose port and upload</button>{/snippet}
</Modal>

<style>
  .body { display: flex; flex-direction: column; gap: var(--space-medium); width: calc(var(--toolbar-height) * 14); max-width: var(--full); }
  p, ul { margin: var(--zero); }
  ul { padding-left: var(--space-large); display: grid; gap: var(--space-small); }
  .bad { color: var(--color-warn); }
  .note { color: var(--muted); font-size: var(--font-size-small); }
  .status { min-height: calc(var(--toolbar-height) * 1.5); font-size: var(--font-size-small); overflow-wrap: anywhere; }
  .ok { color: var(--color-ok); }
  .err { color: var(--color-error); }
</style>
