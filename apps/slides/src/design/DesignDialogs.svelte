<!--
  DesignDialogs — the Theme colours and Slide size dialogs, mounted once by App.svelte so the Design tab and the command
  palette both open them: set designDialogs.colors or designDialogs.size to true (design/dialogs.svelte.js).
-->
<script>
  import ThemeColorsDialog from "./ThemeColorsDialog.svelte";
  import SlideSizeDialog from "./SlideSizeDialog.svelte";
  import {designDialogs} from "./dialogs.svelte.js";

  let colors = $state(), size = $state();
  $effect(() => { if (designDialogs.colors) { designDialogs.colors = false; colors.open(); } });
  $effect(() => { if (designDialogs.size) { designDialogs.size = false; size.open(); } });
</script>

<ThemeColorsDialog bind:this={colors} />
<SlideSizeDialog bind:this={size} />
