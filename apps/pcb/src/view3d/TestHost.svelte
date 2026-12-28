<script>
  /** Dev-only wrapper (view3d-test.html?host=svelte): holds the props of Board3D as state so the page can change them and see the component react. */
  import Board3D from "./Board3D.svelte";

  let {initial, onhover} = $props();
  // svelte-ignore state_referenced_locally (the starting props are read once on purpose; later changes come through set())
  let state = $state({...initial});
  let board3d = $state(null);

  export const set = patch => { Object.assign(state, patch); };
  export const component = () => board3d;
</script>

<Board3D bind:this={board3d} {...state} {onhover} />
