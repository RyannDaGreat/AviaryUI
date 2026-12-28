<!-- LinkDialog — the address (and, when nothing is selected, the text) of a hyperlink. -->
<script>
  import {onMount} from "svelte";
  import Modal from "../../aviary/svelte/Modal.svelte";
  import {squares} from "../../aviary/bar/squares.js";
  import {commands} from "../../lib/commands.js";
  import {ui, getEditor} from "../../lib/state.svelte.js";
  import {closeDialog} from "./dialog.js";

  let {context} = $props();
  const initial = ui.dialogProps;
  let modal;
  let href = $state(initial.href);
  let text = $state(initial.text);

  onMount(() => modal.open());

  /** Pure function. An address with a scheme: "example.org" becomes "https://example.org"; mail and tel links stay. */
  const withScheme = address => /^[a-z][a-z0-9+.-]*:/i.test(address) || address.startsWith("#") ? address : `https://${address}`;

  /** Command. Applies the link to the selection, or inserts the text as a link when nothing is selected. */
  function apply() {
    const address = withScheme(href.trim());
    const chain = getEditor().chain().focus();
    if (initial.text) chain.extendMarkRange("link").setLink({href: address}).run();
    else chain.insertContent({type: "text", text: text.trim() || address, marks: [{type: "link", attrs: {href: address}}]}).run();
    modal.close();
  }
</script>

<Modal bind:this={modal} title="Link" class="fit" onclose={closeDialog}>
  <div class="theme-toolbar framed"><span class="bar-label joined-control sq-3">Text</span><label class="bar-field"><input bind:value={text} aria-label="Link text" placeholder="Text to show" disabled={Boolean(initial.text)} /></label></div>
  <div class="theme-toolbar framed"><span class="bar-label joined-control sq-3">Address</span><label class="bar-field"><input bind:value={href} aria-label="Link address" placeholder="https://" spellcheck="false"
    onkeydown={event => { if (event.key === "Enter" && href.trim()) { event.preventDefault(); apply(); } }} /></label></div>
  {#snippet start()}{#if initial.existing}<button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => { commands.run("insert.unlink", context); modal.close(); }}>Remove</button>{/if}{/snippet}
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 2}} disabled={!href.trim()} onclick={apply}>Apply</button>{/snippet}
</Modal>
