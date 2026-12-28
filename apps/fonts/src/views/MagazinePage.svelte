<!--
  MagazinePage: a magazine spread set in a heading font and a body font. Everything scales with the page width (container query units),
  so the layout is the same at any pane size. Props: heading, body (catalogue entries), palette ("paper" | "night" | "sea").
-->
<script>
  import {cssStack, ensureBest} from "../lib/fontload.js";

  let {heading, body, palette = "paper"} = $props();
  $effect(() => { ensureBest(heading, 400, false); ensureBest(heading, 700, false); ensureBest(body, 400, false); ensureBest(body, 700, false); ensureBest(body, 400, true); });
  const BODY_TEXT = [
    "Each winter the colony leaves the sea behind and walks inland, single file, over ice that has not melted in ten thousand years. The march is slow on purpose. A bird that hurries burns fuel it cannot replace, and there is no shop between here and the shore.",
    "By midwinter the males stand in tight circles, taking turns at the windward edge so that no one stays cold for long. The circle moves a few steps every hour. Seen from the air it looks like a slow wheel turning on the white.",
    "When the chicks hatch, the parents swap places. The ones who fasted all season finally walk back toward the water, thin and unbothered, and the ones who fed come up to take over. Nobody gives a speech about it.",
  ];
</script>

<article class="page" data-palette={palette}>
  <header class="masthead" style:font-family={cssStack(heading)}><span>Field Notes</span><span class="issue">Issue 14 · Winter</span></header>
  <p class="kicker" style:font-family={cssStack(body)}>Antarctica · Photo essay</p>
  <h1 style:font-family={cssStack(heading)}>The Long Walk to the Water</h1>
  <p class="deck" style:font-family={cssStack(body)}>Every winter, thousands of emperor penguins cross sixty miles of ice to reach the sea. The walk takes weeks, and nobody hurries.</p>
  <p class="byline" style:font-family={cssStack(body)}>Words by Mara Ellison · Photographs by Tobias Quinn</p>
  <div class="spread">
    <div class="text" style:font-family={cssStack(body)}>
      {#each BODY_TEXT as paragraph, index}<p class:first={index === 0}>{paragraph}</p>{/each}
    </div>
    <aside class="side">
      <blockquote style:font-family={cssStack(heading)}>Nobody hurries on the ice.</blockquote>
      <dl style:font-family={cssStack(body)}>
        <div><dt style:font-family={cssStack(heading)}>60</dt><dd>miles of ice between colony and sea</dd></div>
        <div><dt style:font-family={cssStack(heading)}>9</dt><dd>weeks for the longest marches</dd></div>
        <div><dt style:font-family={cssStack(heading)}>1</dt><dd>egg per pair, every year</dd></div>
      </dl>
    </aside>
  </div>
  <p class="caption" style:font-family={cssStack(body)}><b>Above.</b> The colony at first light, a few hours before the march resumes. <i>Photograph: Tobias Quinn</i></p>
  <footer class="foot" style:font-family={cssStack(body)}><span>{heading.name} for headings</span><span>{body.name} for text</span></footer>
</article>

<style>
  .page {
    /* palettes and the page's scale: every size is a share of the page width (cqw), so the spread looks the same at any pane size */
    --paper: #f4efe4; --ink: #1c1b18; --accent-ink: #b0332a; --rule: #1c1b184d;
    --masthead-size: 2.2cqw; --kicker-size: 1.2cqw; --headline-size: 7.4cqw; --deck-size: 2.3cqw; --byline-size: 1.15cqw;
    --text-size: 1.55cqw; --quote-size: 3.2cqw; --stat-size: 5cqw; --stat-label-size: 1.15cqw; --caption-size: 1.05cqw;
    --margin: 4cqw; --gap: 3cqw; --side-width: 26cqw; --rule-width: 0.12cqw;
    container-type: inline-size; box-sizing: border-box; background: var(--paper); color: var(--ink); padding: var(--margin); display: flex; flex-direction: column; gap: 1.4cqw; min-height: 100%;
  }
  .page[data-palette="night"] { --paper: #14161c; --ink: #ece7da; --accent-ink: #e8b04a; --rule: #ece7da4d; }
  .page[data-palette="sea"] { --paper: #d9e6e6; --ink: #0f2a33; --accent-ink: #c4452c; --rule: #0f2a334d; }
  .masthead { display: flex; justify-content: space-between; align-items: baseline; font-size: var(--masthead-size); border-bottom: var(--rule-width) solid var(--ink); padding-bottom: 0.8cqw; }
  .issue { font-size: var(--kicker-size); opacity: 0.7; }
  .kicker { margin: var(--zero); font-size: var(--kicker-size); letter-spacing: 0.18em; text-transform: uppercase; color: var(--accent-ink); font-weight: 700; }
  h1 { margin: var(--zero); font-size: var(--headline-size); line-height: 0.98; font-weight: 700; letter-spacing: -0.01em; }
  .deck { margin: var(--zero); font-size: var(--deck-size); line-height: 1.3; font-style: italic; max-width: 70%; }
  .byline { margin: var(--zero); font-size: var(--byline-size); letter-spacing: 0.06em; text-transform: uppercase; opacity: 0.75; padding-bottom: 1.2cqw; border-bottom: var(--rule-width) solid var(--rule); }
  .spread { display: grid; grid-template-columns: 1fr var(--side-width); gap: var(--gap); align-items: start; }
  .text { columns: 2; column-gap: var(--gap); column-rule: var(--rule-width) solid var(--rule); font-size: var(--text-size); line-height: 1.55; text-align: justify; hyphens: auto; }
  .text p { margin: var(--zero) var(--zero) 1em; }
  .text p.first::first-letter { float: left; font-size: 4.2em; line-height: 0.8; padding: 0.06em 0.08em 0 0; font-weight: 700; color: var(--accent-ink); }
  .side { border-left: var(--rule-width) solid var(--ink); padding-left: var(--gap); display: flex; flex-direction: column; gap: 2cqw; }
  blockquote { margin: var(--zero); font-size: var(--quote-size); line-height: 1.1; color: var(--accent-ink); }
  dl { margin: var(--zero); display: flex; flex-direction: column; gap: 1.2cqw; }
  dl div { border-top: var(--rule-width) solid var(--rule); padding-top: 0.8cqw; }
  dt { font-size: var(--stat-size); line-height: 1; font-weight: 700; }
  dd { margin: var(--zero); font-size: var(--stat-label-size); text-transform: uppercase; letter-spacing: 0.08em; opacity: 0.75; }
  .caption { margin: var(--zero); font-size: var(--caption-size); opacity: 0.8; border-top: var(--rule-width) solid var(--rule); padding-top: 0.8cqw; }
  .foot { margin-top: auto; display: flex; justify-content: space-between; font-size: var(--caption-size); opacity: 0.6; text-transform: uppercase; letter-spacing: 0.1em; }
</style>
