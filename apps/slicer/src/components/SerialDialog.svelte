<!-- Send to printer over Web Serial. Experimental. Explains itself when the browser or the page (plain http) cannot do it. -->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {store} from "../store/store.svelte.js";
  import {BAUD_RATES, PrinterLink, serialUnavailableReason} from "../lib/serial.js";

  const PERCENT = 100;
  let modal = $state(), baud = $state(BAUD_RATES[0]), progress = $state(0), busy = $state(false), error = $state(""), control = {cancelled: false}, link = null;
  const reason = serialUnavailableReason();
  const hasGcode = $derived(Boolean(store.slice.gcode) && !store.stale);

  export const open = () => { error = ""; progress = 0; modal.open(); };

  /** Command. Connects and streams the G-code; errors are shown in the dialog. */
  async function send() {
    busy = true; error = ""; progress = 0; control = {cancelled: false};
    try {
      link = new PrinterLink();
      await link.connect(baud);
      await link.stream(store.slice.gcode, (done, total) => { progress = done / total; }, control);
      store.notify(control.cancelled ? "Print stopped" : "G-code sent to the printer");
    } catch (failure) {
      console.error(failure);
      error = failure.message;
    } finally {
      await link?.disconnect().catch(failure => console.error("could not close the port", failure));
      link = null; busy = false;
    }
  }
  const stop = () => { control.cancelled = true; };
</script>

<Modal bind:this={modal} title="Send to printer" class="fit">
  <div class="stack">
    <p class="tag">Experimental</p>
    {#if reason}
      <p class="message" role="alert">{reason}</p>
    {:else if !hasGcode}
      <p class="message">Slice the plate first, so there is G-code to send.</p>
    {:else}
      <p class="message">Connects to a printer on a USB serial port and streams the G-code line by line, waiting for each "ok". Heat-up and the start code come from your printer profile. Stay near the printer.</p>
      <div class="theme-toolbar framed" aria-label="Connection">
        <span class="bar-label joined-control sq-3">Baud rate</span>
        <div class="bar-slot sq-4"><Dropdown items={BAUD_RATES.map(value => ({value, label: String(value)}))} value={baud} ariaLabel="Baud rate" onchange={value => baud = value} /></div>
      </div>
      {#if busy || progress}<div class="bar" role="progressbar" aria-valuenow={Math.round(progress * PERCENT)} aria-valuemin="0" aria-valuemax="100"><div class="fill" style:width="{progress * PERCENT}%"></div></div>{/if}
      {#if error}<p class="message error" role="alert">{error}</p>{/if}
    {/if}
  </div>
  {#snippet actions()}
    {#if !reason && hasGcode}
      <button class="theme-control" type="button" use:squares={{min: 2}} disabled={!busy} onclick={stop}>Stop</button>
      <button class="theme-control primary" type="button" use:squares={{min: 3}} disabled={busy} onclick={send}>Connect and print</button>
    {/if}
  {/snippet}
</Modal>

<style>
  .stack { display: grid; gap: var(--space-large); width: calc(14 * var(--toolbar-step) + var(--line-width)); max-width: var(--full); }
  .tag { margin: var(--zero); font-family: var(--font-label); text-transform: uppercase; letter-spacing: var(--letter-spacing); font-size: var(--font-size-small); color: var(--accent); }
  .message { margin: var(--zero); line-height: 1.5; }
  .error { color: var(--color-error); }
  .bar { height: var(--space-medium); border: var(--line-width) solid var(--line); background: var(--canvas); }
  .fill { height: var(--full); background: var(--accent); }
</style>
