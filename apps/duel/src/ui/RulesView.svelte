<!--
  RulesView: the rules of the game (RULES.md) as a page, with a search-free table of contents on the left.
  Usage: <RulesView />
-->
<script>
  import {marked} from 'marked';
  import rulesText from '../../RULES.md?raw';

  /** Pure function. Heading id from its text. @example slug('Combat & blocking') // 'combat-blocking' */
  const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

  const tokens = marked.lexer(rulesText);
  const headings = tokens.filter((t) => t.type === 'heading' && t.depth <= 2).map((t) => ({text: t.text, depth: t.depth, id: slug(t.text)}));
  const renderer = new marked.Renderer();
  renderer.heading = ({tokens: inner, depth, text}) => `<h${depth} id="${slug(text)}">${marked.Parser.parseInline(inner)}</h${depth}>`;
  const html = marked.parser(tokens, {renderer});

  /** Command. Scrolls the page to a heading. */
  function jump(id) {
    document.getElementById(id).scrollIntoView({block: 'start'});
  }
</script>

<main class="rules" aria-label="Rules">
  <nav aria-label="Contents">
    {#each headings as h (h.id)}<button type="button" class="link d{h.depth}" onclick={() => jump(h.id)}>{h.text}</button>{/each}
  </nav>
  <article class="doc">{@html html}</article>
</main>

<style>
  .rules { flex: 1; min-height: var(--zero); display: flex; background: var(--background); margin-top: calc(-1 * var(--line-width)); }
  nav { flex: none; width: var(--side-w); overflow: auto; border-right: var(--line-width) solid var(--line); background: var(--panel); padding: var(--space-small) var(--zero); }
  .link { display: block; width: var(--full); text-align: left; padding: var(--space-small) var(--space-medium); border: var(--zero); background: transparent; color: var(--text); font-size: var(--font-size-small); cursor: pointer; }
  .link:hover, .link:focus { background: var(--hover); outline: none; }
  .d1 { font-weight: var(--weight-strong); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .d2 { padding-left: var(--space-large); color: var(--muted); }
  .doc { flex: 1; min-width: var(--zero); overflow: auto; padding: var(--space-large) calc(2 * var(--space-large)); font-size: var(--font-size-normal); line-height: var(--rules-line); }
  .doc :global(h1), .doc :global(h2), .doc :global(h3) { margin: calc(2 * var(--space-large)) var(--zero) var(--space-medium); }
  .doc :global(h1) { font-size: calc(1.6 * var(--font-size-normal)); }
  .doc :global(h2) { font-size: calc(1.25 * var(--font-size-normal)); border-bottom: var(--line-width) solid var(--line); padding-bottom: var(--space-small); }
  .doc :global(h3) { font-size: var(--font-size-normal); }
  .doc :global(table) { border-collapse: collapse; margin: var(--space-medium) var(--zero); font-size: var(--font-size-small); }
  .doc :global(th), .doc :global(td) { border: var(--line-width) solid var(--line); padding: var(--space-small) var(--space-medium); text-align: left; vertical-align: top; }
  .doc :global(th) { background: var(--panel); }
  .doc :global(code) { font-family: var(--font-code); background: var(--raised); padding: var(--zero) var(--space-small); }
  .doc :global(pre) { background: var(--panel); border: var(--line-width) solid var(--line); padding: var(--space-medium); overflow: auto; }
  .doc :global(pre code) { background: transparent; padding: var(--zero); }
  .doc :global(p), .doc :global(ul), .doc :global(ol) { max-width: calc(48 * var(--u)); }
</style>
