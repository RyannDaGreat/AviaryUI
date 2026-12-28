<!--
  The result dialog: the scores after a round or the match, or the outcome of a puzzle. Closing it by Escape does the main action,
  so the game never stalls behind it.
-->
<script>
  import {onMount} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";

  let {ctl} = $props();
  let modal;
  let result = $derived(ctl.hud.result), puzzle = $derived(ctl.hud.puzzle);
  let last = $derived(result?.last), solved = $derived(result?.solved);
  let hasNext = $derived(puzzle && puzzle.index + 1 < puzzle.total);
  onMount(() => modal.open());

  /** Command. The main action: next round, next puzzle, retry, or a rematch after the last round. */
  function main() {
    if (puzzle) { if (solved && hasNext) ctl.startPuzzle(puzzle.index + 1); else ctl.startPuzzle(puzzle.index); return; }
    if (last) { ctl.restart(); return; }
    ctl.closeDialog(); ctl.game.nextRound();
  }
  const sentence = $derived.by(() => {
    if (puzzle) return solved ? `Solved with ${result.shots} ${result.shots === 1 ? "shot" : "shots"}.` : "Out of shots.";
    if (!result) return "";
    const name = result.winner >= 0 ? ctl.hud.players[result.winner].name : null;
    if (last) { const top = [...result.scores].sort((a, b) => b.total - a.total); return top[0].total === top[1]?.total ? "The match is a tie." : `${top[0].name} wins the match.`; }
    return name ? `${name} wins round ${result.round}.` : `Round ${result.round} is over.`;
  });
</script>

<Modal bind:this={modal} title={puzzle ? "Puzzle result" : last ? "Match result" : "Round result"} class="fit" cancel={null} onclose={() => { if (ctl.dialog === "results") { if (last && !puzzle) ctl.toStart(); else main(); } }}>
  <p class="dialog-lead">{sentence}</p>
  {#if result && !puzzle}
    <table class="score-table">
      <thead><tr><th>Player</th><th class="num">This round</th><th class="num">Total</th></tr></thead>
      <tbody>{#each result.scores as s, i}<tr class:win={i === result.winner}><td>{s.name}</td><td class="num">{s.round}</td><td class="num">{s.total}</td></tr>{/each}</tbody>
    </table>
  {/if}
  {#snippet start()}
    {#if !puzzle && last}<button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => ctl.toStart()}>Start screen</button>{/if}
    {#if puzzle}<button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => ctl.openDialog("puzzles")}>All puzzles</button>{/if}
    {#if !puzzle && !last}<button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => ctl.saveMatch()}>Save match</button>{/if}
  {/snippet}
  {#snippet actions()}
    {#if !puzzle && last}<button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => ctl.openDialog("setup")}>New match</button>{/if}
    {#if puzzle && !solved}<button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => { ctl.startPuzzle(puzzle.index); ctl.showSolution(); }}>Show answer</button>{/if}
    <button class="theme-control primary" type="button" use:squares={{min: 3}} onclick={main}>{puzzle ? (solved && hasNext ? "Next puzzle" : "Retry") : last ? "Rematch" : "Next round"}</button>
  {/snippet}
</Modal>
