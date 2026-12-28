<!-- Every dialog of the app, mounted once. Each registers itself in refs.dialogs under its name (see lib/app.svelte.js). -->
<script>
  import NewDialog from "./NewDialog.svelte";
  import CanvasDialog from "./CanvasDialog.svelte";
  import ColorDialog from "./ColorDialog.svelte";
  import ExportDialog from "./ExportDialog.svelte";
  import PaletteDialog from "./PaletteDialog.svelte";
  import RampDialog from "./RampDialog.svelte";
  import ShortcutsDialog from "./ShortcutsDialog.svelte";
  import TagDialog from "./TagDialog.svelte";
  import TilesetDialog from "./TilesetDialog.svelte";
</script>

<NewDialog />
<CanvasDialog />
<ColorDialog />
<ExportDialog />
<PaletteDialog />
<RampDialog />
<ShortcutsDialog />
<TagDialog />
<TilesetDialog />
