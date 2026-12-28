<script>
  /**
   * Reviews of a product: average, star histogram (click a row to filter), sort, the list, and a dialog to write one.
   * The built-in reviews are fictional sample content and are labelled so; the shopper's own reviews are kept in this browser.
   */
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import Stars from "./Stars.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {ratingOf} from "../lib/model.js";
  import {app, commit, notify} from "../lib/state.svelte.js";
  let {product} = $props();

  const SORTS = [{value: "newest", label: "Newest"}, {value: "high", label: "Highest rated"}, {value: "low", label: "Lowest rated"}];
  let sort = $state("newest"), only = $state(0), modal, draft = $state({rating: 0, title: "", body: "", author: ""}), tried = $state(false);
  const rating = $derived(ratingOf(product));
  const counts = $derived([5, 4, 3, 2, 1].map(stars => ({stars, count: product.reviews.filter(r => r.rating === stars).length})));
  const shown = $derived(product.reviews.map((review, index) => ({review, index})).filter(({review}) => !only || review.rating === only)
    .sort((a, b) => sort === "high" ? b.review.rating - a.review.rating : sort === "low" ? a.review.rating - b.review.rating : b.review.date.localeCompare(a.review.date)));
  const problems = $derived({rating: draft.rating ? "" : "Pick a star rating", title: draft.title.trim() ? "" : "Give it a title", body: draft.body.trim() ? "" : "Say a little about it"});
  const valid = $derived(!problems.rating && !problems.title && !problems.body);

  /** Command. Open the review dialog with an empty form. */
  function write() { draft = {rating: 0, title: "", body: "", author: ""}; tried = false; modal.open(); }
  /** Command. Save the draft as the shopper's review (undoable), or show what is missing. */
  function submit() {
    tried = true;
    if (!valid) return;
    const storeId = app.storeId, review = {author: draft.author.trim() || "You", rating: draft.rating, title: draft.title.trim(), body: draft.body.trim(), date: new Date().toISOString().slice(0, 10), mine: true};
    commit("Write review", [["stores", storeId]], () => { app.stores[storeId].products.find(p => p.id === product.id).reviews.push(review); });
    modal.close();
    notify("Review added (kept in this browser)");
  }
  /** Command. Delete one of the shopper's own reviews (undoable). */
  function remove(index) {
    const storeId = app.storeId;
    commit("Delete review", [["stores", storeId]], () => { app.stores[storeId].products.find(p => p.id === product.id).reviews.splice(index, 1); });
  }
  /** Pure function. "14 Sep 2026" from an ISO date. Examples: niceDate("2026-09-14") // "14 Sep 2026" */
  const niceDate = iso => new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", {day: "numeric", month: "short", year: "numeric"});
</script>

<section class="reviews" id="reviews" aria-label="Reviews">
  <div class="theme-toolbar framed" aria-label="Reviews bar">
    <span class="bar-label">Reviews</span>
    <span class="bar-text">Sample reviews are fictional, written for this demo</span>
    <div class="bar-fill"></div>
    <div class="bar-slot sq-4"><Dropdown items={SORTS} value={sort} ariaLabel="Sort reviews" onchange={value => { sort = value; }} /></div>
    <button class="theme-control sq-4" type="button" onclick={write}><iconify-icon icon="mdi:pencil-outline"></iconify-icon>Write</button>
  </div>
  <div class="body">
    <div class="summary">
      <div class="big mono">{rating.count ? rating.average.toFixed(1) : "–"}</div>
      <Stars value={rating.average} />
      <div class="muted">{rating.count} {rating.count === 1 ? "review" : "reviews"}</div>
      <ul class="bars" aria-label="Filter by stars">
        {#each counts as {stars, count}}
          <li><button type="button" class:on={only === stars} aria-pressed={only === stars} disabled={!count} onclick={() => { only = only === stars ? 0 : stars; }}>
            <span class="mono">{stars}★</span><span class="track"><span class="fill" style:width="{rating.count ? count / rating.count * 100 : 0}%"></span></span><span class="mono n">{count}</span>
          </button></li>
        {/each}
      </ul>
    </div>
    <ol class="list">
      {#each shown as {review, index} (index)}
        <li>
          <div class="meta"><Stars value={review.rating} size="var(--font-size-small)" /><b>{review.title}</b></div>
          <p>{review.body}</p>
          <div class="by muted">{review.author} · {niceDate(review.date)}{#if review.mine} · <span class="mine">your review</span> · <button class="link" type="button" onclick={() => remove(index)}>Delete</button>{:else} · <span class="sample">sample</span>{/if}</div>
        </li>
      {:else}
        <li class="muted">No reviews{only ? ` with ${only} stars` : ""} yet.</li>
      {/each}
    </ol>
  </div>
</section>

<Modal bind:this={modal} title="Write a review of {product.name}">
  <form class="form" onsubmit={event => { event.preventDefault(); submit(); }}>
    <p class="section-label">Your review of {product.name}</p>
    <div class="field">
      <span>Rating</span>
      <div class="pick joined-controls" role="radiogroup" aria-label="Rating">
        {#each [1, 2, 3, 4, 5] as stars}
          <button class="theme-control icon-button" type="button" role="radio" aria-checked={draft.rating === stars} aria-label="{stars} stars" onclick={() => { draft.rating = stars; }}>
            <iconify-icon icon={draft.rating >= stars ? "mdi:star" : "mdi:star-outline"}></iconify-icon>
          </button>
        {/each}
      </div>
      <span class="hint error">{tried ? problems.rating : ""}</span>
    </div>
    <label class="field"><span>Title</span><input bind:value={draft.title} aria-invalid={tried && Boolean(problems.title)} /><span class="hint error">{tried ? problems.title : ""}</span></label>
    <label class="field"><span>Review</span><textarea bind:value={draft.body} aria-invalid={tried && Boolean(problems.body)}></textarea><span class="hint error">{tried ? problems.body : ""}</span></label>
    <label class="field"><span>Name shown (optional)</span><input bind:value={draft.author} placeholder="You" /><span class="hint">Stays in this browser. Use any name; no account needed.</span></label>
  </form>
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 3}} onclick={submit}>Post review</button>{/snippet}
</Modal>

<style>
  .body { display: grid; grid-template-columns: calc(7 * var(--toolbar-step)) 1fr; margin-top: calc(-1 * var(--line-width)); border: var(--line-width) solid var(--line); background: var(--panel); }
  .summary { display: flex; flex-direction: column; gap: var(--space-small); padding: var(--pane-gutter); border-right: var(--line-width) solid var(--line); }
  .big { font-size: var(--hero-title-size); line-height: 1; }
  .bars { list-style: none; padding: var(--zero); margin: var(--space-medium) var(--zero) var(--zero); display: flex; flex-direction: column; gap: var(--star-gap); }
  .bars button { display: grid; grid-template-columns: calc(var(--toolbar-height) * 3 / 4) 1fr calc(var(--toolbar-height) * 3 / 4); align-items: center; gap: var(--space-small); width: var(--full); height: calc(var(--toolbar-height) / 2); padding: var(--zero); border: var(--zero); background: none; color: var(--text); cursor: pointer; }
  .bars button:disabled { cursor: default; color: var(--muted); }
  .bars button:hover:not(:disabled) .fill, .bars .on .fill { background: var(--accent); }
  .track { height: var(--space-small); background: var(--raised); position: relative; }
  .fill { position: absolute; inset: var(--zero) auto var(--zero) var(--zero); background: var(--warn); }
  .n { text-align: right; color: var(--muted); font-size: var(--font-size-small); }
  .list { list-style: none; margin: var(--zero); padding: var(--zero); }
  .list li { padding: var(--space-medium) var(--pane-gutter); }
  .list li + li { border-top: var(--line-width) solid var(--line); }
  .meta { display: flex; align-items: center; gap: var(--space-medium); }
  .meta b { font-weight: 400; font-family: var(--font-label); }
  p { margin: var(--space-small) var(--zero); line-height: 1.55; max-width: var(--reading-width); letter-spacing: normal; }
  .by { font-size: var(--font-size-small); }
  .sample { font-style: italic; }
  .mine { color: var(--accent); }
  .link { border: var(--zero); background: none; padding: var(--zero); color: var(--accent); cursor: pointer; text-decoration: underline; font-size: inherit; }
  .bar-text { flex: 0 1 auto; }
  .form { display: flex; flex-direction: column; gap: var(--space-medium); }
  .form > p { margin: var(--zero); }
  .pick { display: flex; height: var(--toolbar-height); }
  .pick :global(button) { height: var(--full); color: var(--warn); }
  .pick :global(button:first-child) { margin-left: var(--zero); }
  @media (max-width: 900px) { .body { grid-template-columns: 1fr; } .summary { border-right: var(--zero); border-bottom: var(--line-width) solid var(--line); } }
</style>
