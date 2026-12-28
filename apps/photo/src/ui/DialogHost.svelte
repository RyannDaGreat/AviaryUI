<!-- DialogHost: shows the dialog named by app.dialog ({id, props}); each dialog component removes itself when it closes. -->
<script>
  import {app} from "../state/app.svelte.js";
  import NewDocumentDialog from "./dialogs/NewDocumentDialog.svelte";
  import CanvasSizeDialog from "./dialogs/CanvasSizeDialog.svelte";
  import ImageSizeDialog from "./dialogs/ImageSizeDialog.svelte";
  import ExportDialog from "./dialogs/ExportDialog.svelte";
  import FilterDialog from "./dialogs/FilterDialog.svelte";
  import AmountDialog from "./dialogs/AmountDialog.svelte";
  import ColorRangeDialog from "./dialogs/ColorRangeDialog.svelte";
  import SelectionChannelDialog from "./dialogs/SelectionChannelDialog.svelte";
  import ColorDialog from "./dialogs/ColorDialog.svelte";

  /** Dialog id → component and the props it always gets. */
  const DIALOGS = {
    newDocument: {component: NewDocumentDialog}, canvasSize: {component: CanvasSizeDialog}, imageSize: {component: ImageSizeDialog}, export: {component: ExportDialog},
    filter: {component: FilterDialog}, amount: {component: AmountDialog}, colorRange: {component: ColorRangeDialog}, color: {component: ColorDialog},
    saveSelection: {component: SelectionChannelDialog, props: {mode: "save"}}, loadSelection: {component: SelectionChannelDialog, props: {mode: "load"}},
  };
  let entry = $derived.by(() => {
    if (!app.dialog) return null;
    const found = DIALOGS[app.dialog.id];
    if (!found) throw new Error(`There is no dialog called “${app.dialog.id}”.`);
    return found;
  });
  let Body = $derived(entry?.component);
</script>

{#if entry}
  {#key app.dialog}<Body {...entry.props} {...app.dialog.props} />{/key}
{/if}
