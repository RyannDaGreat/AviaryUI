<!-- HelpDialog: how to play, in a few short blocks. -->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  let modal;
  export const open = () => modal.open();
</script>

<Modal bind:this={modal} title="How to play" class="wide" cancel="Close">
  <div class="help">
    <h3>Move and dig</h3>
    <p>A and D walk, Space or W jumps, S drops through platforms. Left click uses the item in your hand: swing the pickaxe at the ground to dig, the axe on trees, the sword at creatures. Right click opens chests and doors, talks to townsfolk, and sets your spawn at a bed.</p>
    <h3>Build and craft</h3>
    <p>Blocks go where you aim. Press C to see what you can make from what you have found. Many things need a station nearby: a workbench first, then a furnace, an anvil and better. The hammer reshapes blocks into half blocks and slopes.</p>
    <h3>Grow stronger</h3>
    <p>Each tier of ore needs a better pick. Seven bosses guard the way down and up. Each one is called with its own lure, and each win opens the next tier of gear, shops and townsfolk.</p>
    <h3>Town</h3>
    <p>Build a room at least 6 by 4 with a door, a light, a table, a chair and walls behind. Townsfolk move in when their conditions are met and sell what they carry.</p>
    <h3>Keys</h3>
    <p>I inventory, C crafting, M map, B item browser (creative games), 1 to 0 hotbar, Q quick heal, R quick mana, G grappling hook, Esc menu, Ctrl+K commands. Rebind keys in Settings.</p>
  </div>
</Modal>

<style>
  .help h3 { margin: var(--space-large) var(--zero) var(--space-small); font-size: var(--font-size-normal); font-weight: var(--weight-bold); }
  .help h3:first-child { margin-top: var(--zero); }
  .help p { margin: var(--zero); color: var(--muted); font-size: var(--font-size-small); }
</style>
