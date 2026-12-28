<!-- Help: the goal, the controls and the keys. Keys come from the same registry as the shortcut bar. -->
<script>
  import {onMount} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import KeyCombo from "../aviary/svelte/KeyCombo.svelte";

  let {ctl} = $props();
  let modal;
  const KEYS = [
    [["ArrowLeft"], "Turn the barrel left; Shift for bigger steps"],
    [["ArrowRight"], "Turn the barrel right"],
    [["ArrowUp"], "More power; Shift for bigger steps"],
    [["ArrowDown"], "Less power"],
    [["A"], "Drive left (hold); D drives right"],
    [["ArrowLeft"], "While a Kite flies: steer it (arrow keys or W, A, S, D)"],
    [["Q"], "Previous weapon; E is next; 1 to 9 pick a slot"],
    [["Space"], "Fire"],
    [["P"], "Pass the turn"],
    [["T"], "Trajectory hint on or off"],
    [["R"], "Replay the last shot"],
    [["Mod", "Z"], "Undo a shot (sandbox and puzzles); Shift+Z redoes"],
    [["0"], "Reset the view; the wheel zooms, a right-drag pans"],
    [["Mod", "K"], "Command palette"],
  ];
  onMount(() => modal.open());
</script>

<Modal bind:this={modal} title="Help" class="wide tall" cancel="Close" onclose={() => { if (ctl.dialog === "help") ctl.closeDialog(); }}>
  <div class="help">
    <h4>The goal</h4>
    <p>Hit the other penguins. Every point of damage you deal is a point for you. Hitting yourself costs half as many points. Destroying a tank gives a bonus, and the last tank standing wins the round. When a round ends the terrain is made again, and after the last round the highest score wins.</p>
    <h4>A turn</h4>
    <ul>
      <li>Set the angle and the power, pick a weapon from your arsenal, and fire. You can also drag on the field: the pointer sets the aim, and a longer drag means more power.</li>
      <li>The wind pushes shells sideways. The dotted hint shows where your shot will land with today's wind.</li>
      <li>You can drive a short way each turn. The fuel gauge shows how far.</li>
      <li>Each weapon can be used once per round. The turn timer ends your turn if it runs out.</li>
      <li>Blasts dig into the ground. Ground that loses its support falls. A tank that falls far takes damage.</li>
      <li>Some weapons change a tank, not its hit points. Frozen tanks cannot drive and have less power. Glued tanks cannot drive. Tanks with cream on them have less power. They recover after one turn.</li>
      <li>Pink rubber ground bounces shells. Ice shells break when a blast hits them, and fire melts them. Lava cools into rock.</li>
    </ul>
    <h4>Keys</h4>
    <div class="keys">{#each KEYS as [keys, text]}<KeyCombo {keys} /><span>{text}</span>{/each}</div>
    <h4>Modes</h4>
    <p>Match: two or more players on one computer, with computer opponents at five levels, a weapon draft, and a set number of rounds. Sandbox: fire any weapon as often as you like at target dummies. Puzzles: a few shots, a fixed ground and wind, destroy every target.</p>
    <h4>Files</h4>
    <p>Match saves the whole match, with the ground as it is now. Setups (players and rules) save from the New match dialog. Where the browser has a save dialog it opens one; elsewhere the file downloads and you load it with the file picker.</p>
    <h4>Sound</h4>
    <p>All sounds are made in the browser. Browsers only play sound after you click or press a key once.</p>
  </div>
</Modal>
