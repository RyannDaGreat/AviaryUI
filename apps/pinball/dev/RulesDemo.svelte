<!-- Dev host for RuleEditor: a resizable box, the rules in local state, a log of every onrules call. -->
<script>
  import RuleEditor from "../src/ui/RuleEditor.svelte";
  import {normalizeTable, clone} from "../src/game/table.js";
  import {firstFlip} from "../src/game/tables/firstflip.js";

  const params = new URLSearchParams(location.search);
  const width = params.get("w") ?? "940", height = params.get("h") ?? "700";
  const base = normalizeTable(firstFlip);
  const empty = {vars: {}, ballVars: {}, modes: [], rules: []};

  // ?rules=empty: no rules. ?rules=a|b|c|d|e: a few varied rules for the style checks, each set short enough to show whole. Default: all of First Flip.
  const withRules = list => ({...clone(base.rules), rules: list});
  const pick = (...indices) => indices.map(i => clone(base.rules.rules[i]));
  const SETS = {
    a: withRules(pick(0)),
    b: withRules([...pick(13), {on: "bumper:*", mode: "frenzy", if: "nope >", do: ["score 1", "fly high"]}]),
    c: withRules([{on: "tilt:x", do: ["extraBall"]}, ...pick(12, 3)]),
    d: withRules([{on: "timer:t1", do: ["magnet m1, on", "timer t1, 5", "sound launch", "mood danger", "stinger jackpot", "hold saucer1, 2", "kick saucer1"]}]),
    e: withRules(pick(8)),
  };
  const start = {empty, ...SETS, first: clone(base.rules)}[params.get("rules") ?? "first"];
  let rules = $state(start);
  let history = [];
  const table = $derived({...base, rules});

  window.__log = [];
  window.__rules = () => clone(rules);
  window.__undo = () => { rules = history.pop() ?? rules; };
  document.documentElement.dataset.theme = params.get("theme") ?? "dark";
  document.documentElement.dataset.family = params.get("family") ?? "nocturne";

  /** Command. Like a parent with undo: remembers the old rules, takes the new ones, logs them. */
  function onrules(next) {
    history.push(clone(rules));
    rules = next;
    window.__log.push(clone(next));
  }
</script>

<div class="stage"><div class="box" style:width={`${width}px`} style:height={`${height}px`}><RuleEditor {table} {onrules} /></div></div>

<style>
  .stage { padding: var(--space-large); }
  .box { border: var(--line-width) solid var(--line); background: var(--background); overflow: hidden; }
</style>
