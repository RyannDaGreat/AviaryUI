<!--
  Dialogs — shows the dialog named by ui.dialog. Each dialog is the shared Modal (no title bar, Cancel at the far left,
  the main action last, fields as framed bars with a label square) in its own file; it opens when it mounts and clears
  ui.dialog when it closes.
-->
<script>
  import {ui} from "../lib/state.svelte.js";
  import LinkDialog from "./dialogs/LinkDialog.svelte";
  import TableDialog from "./dialogs/TableDialog.svelte";
  import CommentDialog from "./dialogs/CommentDialog.svelte";
  import ImageAltDialog from "./dialogs/ImageAltDialog.svelte";
  import PageSetupDialog from "./dialogs/PageSetupDialog.svelte";
  import StatsDialog from "./dialogs/StatsDialog.svelte";
  import ShortcutsDialog from "./dialogs/ShortcutsDialog.svelte";

  let {context} = $props();
</script>

{#if ui.dialog === "link"}<LinkDialog {context} />
{:else if ui.dialog === "table"}<TableDialog />
{:else if ui.dialog === "comment"}<CommentDialog />
{:else if ui.dialog === "imagealt"}<ImageAltDialog />
{:else if ui.dialog === "pagesetup"}<PageSetupDialog />
{:else if ui.dialog === "stats"}<StatsDialog />
{:else if ui.dialog === "shortcuts"}<ShortcutsDialog {context} />
{/if}
