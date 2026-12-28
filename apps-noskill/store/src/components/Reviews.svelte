<script>
  import Stars from './Stars.svelte';
  import { allReviews, ratingOf, addReview, deleteReview, userReviewsFor, toastError } from '../lib/state.svelte.js';
  import { fmtDate } from '../lib/util.js';

  let { product, store } = $props();
  let sort = $state('new');
  let starFilter = $state(0);
  let showForm = $state(false);
  let name = $state('');
  let rating = $state(5);
  let title = $state('');
  let body = $state('');

  const stats = $derived(ratingOf(product, store.id));
  const list = $derived.by(() => {
    let l = allReviews(product.id).filter((r) => !starFilter || r.rating === starFilter);
    const cmp = { new: (a, b) => (a.date < b.date ? 1 : -1), high: (a, b) => b.rating - a.rating, low: (a, b) => a.rating - b.rating, helpful: (a, b) => b.helpful - a.helpful }[sort];
    return [...l].sort(cmp);
  });
  const mine = $derived(userReviewsFor(product.id));

  function submit(e) {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return toastError('Please add a title and some text to your review.');
    addReview(product.id, { name: name.trim() || 'You', rating, title: title.trim(), body: body.trim() });
    title = body = '';
    rating = 5;
    showForm = false;
  }
</script>

<div class="rv">
  <div class="notice info small" role="note">
    <b>Sample content:</b> the reviews below are fictional, generated for this demo. They are not from real customers. Reviews you write are stored only in this browser.
  </div>

  <div class="sum">
    <div class="big">
      <div class="num">{stats.avg.toFixed(1)}</div>
      <Stars value={stats.avg} size={20} />
      <small class="muted">{stats.count} sample reviews</small>
    </div>
    <div class="hist" aria-label="Rating breakdown">
      {#each [5, 4, 3, 2, 1] as s}
        <button class={["hrow", { "on": starFilter === s }]} onclick={() => (starFilter = starFilter === s ? 0 : s)} aria-pressed={starFilter === s} title="Show only {s}-star reviews">
          <span>{s}★</span>
          <span class="bar"><i style:width="{stats.count ? (stats.hist[s] / stats.count) * 100 : 0}%"></i></span>
          <span class="n">{stats.hist[s]}</span>
        </button>
      {/each}
    </div>
    <div class="act">
      <button class="btn" onclick={() => (showForm = !showForm)}>{showForm ? 'Cancel' : 'Write a review'}</button>
    </div>
  </div>

  {#if showForm}
    <form class="card pad form" onsubmit={submit}>
      <div class="two">
        <div class="field"><label for="rn">Your name (shown with your review)</label><input id="rn" type="text" bind:value={name} placeholder="e.g. Sam" maxlength="40" /></div>
        <div class="field"><span>Rating</span>
          <div class="pick" role="radiogroup" aria-label="Rating">
            {#each [1, 2, 3, 4, 5] as s}
              <button type="button" role="radio" aria-checked={rating === s} class={[{ "on": s <= rating }]} onclick={() => (rating = s)} aria-label="{s} stars">★</button>
            {/each}
          </div>
        </div>
      </div>
      <div class="field"><label for="rt">Title</label><input id="rt" type="text" bind:value={title} maxlength="80" /></div>
      <div class="field"><label for="rb">Review</label><textarea id="rb" bind:value={body} maxlength="800"></textarea></div>
      <p class="muted small">Please don’t include personal information; this is only saved in your browser.</p>
      <button class="btn primary" type="submit">Save my review</button>
    </form>
  {/if}

  <div class="row wrap lh">
    <b>{list.length} review{list.length === 1 ? '' : 's'}{starFilter ? ` with ${starFilter} stars` : ''}</b>
    {#if starFilter}<button class="btn sm ghost" onclick={() => (starFilter = 0)}>Show all</button>{/if}
    <span class="spacer"></span>
    <label class="small muted">Sort
      <select bind:value={sort} style="width:auto;padding:.3em .6em"><option value="new">Newest</option><option value="helpful">Most helpful</option><option value="high">Highest rated</option><option value="low">Lowest rated</option></select>
    </label>
  </div>

  <ul class="list">
    {#each list as r (r.id)}
      <li class="card pad">
        <div class="row wrap"><Stars value={r.rating} size={15} /><b>{r.title}</b></div>
        <p>{r.body}</p>
        <div class="meta muted small">
          {r.name} · {fmtDate(r.date)}
          {#if r.sample}<span class="badge">Sample review</span>{:else}<span class="badge new">Your review</span>{/if}
          {#if r.helpful}<span>· {r.helpful} found this helpful</span>{/if}
          {#if !r.sample}<button class="btn sm ghost" onclick={() => deleteReview(product.id, r.id)}>Delete</button>{/if}
        </div>
      </li>
    {/each}
  </ul>
</div>

<style>
  .sum {
    display: grid;
    grid-template-columns: auto 1fr auto;
    gap: 28px;
    align-items: center;
    margin: 16px 0;
  }
  .big {
    text-align: center;
  }
  .num {
    font-size: 3rem;
    font-weight: 800;
    line-height: 1;
    font-family: var(--font-display);
  }
  .hist {
    display: grid;
    gap: 3px;
    max-width: 420px;
  }
  .hrow {
    display: grid;
    grid-template-columns: 30px 1fr 28px;
    gap: 8px;
    align-items: center;
    background: none;
    border: 0;
    cursor: pointer;
    padding: 2px 4px;
    border-radius: 8px;
    font-size: 0.85rem;
  }
  .hrow:hover, .hrow.on {
    background: var(--soft);
  }
  .bar {
    height: 8px;
    border-radius: 4px;
    background: var(--line);
    overflow: hidden;
  }
  .bar i {
    display: block;
    height: 100%;
    background: #f5a623;
  }
  .n {
    color: var(--muted);
    text-align: right;
  }
  .form {
    margin: 12px 0 20px;
  }
  .two {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 14px;
  }
  .pick button {
    background: none;
    border: 0;
    font-size: 1.7rem;
    color: #c9d3da;
    cursor: pointer;
    padding: 0 2px;
  }
  .pick button.on {
    color: #f5a623;
  }
  .lh {
    margin: 8px 0 12px;
  }
  .list {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: 12px;
  }
  .list p {
    margin: 6px 0;
  }
  .meta {
    display: flex;
    gap: 8px;
    align-items: center;
    flex-wrap: wrap;
  }
  @media (max-width: 700px) {
    .sum {
      grid-template-columns: 1fr;
      justify-items: center;
    }
    .hist {
      width: 100%;
    }
    .two {
      grid-template-columns: 1fr;
    }
  }
</style>
