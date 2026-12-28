import {Fzf, extendedMatch} from 'fzf';

const GRAPHEMES = new Intl.Segmenter('en', {granularity: 'grapheme'});

/**
 * Pure function. Parse exact terms while keeping the fuzzy algorithm for apostrophe overrides.
 * The package's fuzzy:false also replaces that algorithm, breaking FZF's per-term override.
 * @param {string} query Extended FZF query. @returns {object[]} FZF matches.
 * @example searchItems([{label:'resize',value:'r'}],"'rsz",{exact:true})[0].value // 'r'
 */
function exactMatch(query) {
  return extendedMatch.call({...this, opts: {...this.opts, fuzzy: false}}, query);
}

/**
 * Pure function. Split original text into matched/unmatched runs without splitting graphemes.
 * FZF indexes UTF-16 positions in NFC-normalized labels; map those back to original text.
 * @param {string} label Original option label.
 * @param {Set<number>} positions FZF match offsets.
 * @returns {{text:string, matched:boolean}[]} Safe text runs, not HTML.
 * @example matchRuns('Axe',new Set([0,2])) // [{text:'A',matched:true},{text:'x',matched:false},{text:'e',matched:true}]
 */
export function matchRuns(label, positions) {
  const runs = [];
  let offset = 0;
  for (const {segment: grapheme} of GRAPHEMES.segment(label)) {
    const length = grapheme.normalize().length;
    const matched = Array.from({length}, (_, index) => offset + index).some(index => positions.has(index));
    const last = runs.at(-1);
    if (last?.matched === matched) last.text += grapheme;
    else runs.push({text: grapheme, matched});
    offset += length;
  }
  return runs;
}

/**
 * Pure function. Parse a search with ( ) groups into a tree whose leaves are single FZF terms.
 * As in FZF, | binds tighter than a space (AND): 'a | b c' is (a or b) and c. !( ) negates a group.
 * @param {string} query Search text; ( and ) are always group marks.
 * @returns {object} {and:[node...]}, {or:[node...]}, {not:node} or {term:string}.
 * @throws {SyntaxError} An unbalanced parenthesis, an empty group or a dangling | or !, naming the search.
 * @example parseSearchGroups('(cat | dog) !black') // {and:[{or:[{term:'cat'},{term:'dog'}]},{term:'!black'}]}
 * @example parseSearchGroups('!(a b)') // {not:{and:[{term:'a'},{term:'b'}]}}
 * @example parseSearchGroups('(cat |') // throws SyntaxError: Expected a term or ( before the end in search "(cat |"
 */
export function parseSearchGroups(query) {
  const tokens = query.match(/[()]|[^\s()]+/g) ?? [];
  let index = 0;
  const fail = problem => {
    throw new SyntaxError(`${problem} in search "${query}"`);
  };
  const unit = () => {
    const token = tokens[index++];
    if (token === '!' && tokens[index] === '(') return {not: unit()};
    if (token === '!') fail('Expected ( after !');
    if (token === undefined || token === ')' || token === '|') fail(`Expected a term or ( before ${token ?? 'the end'}`);
    if (token !== '(') return {term: token};
    const group = sequence();
    if (tokens[index++] !== ')') fail('Expected ) to close (');
    return group;
  };
  const either = () => {
    const options = [unit()];
    while (tokens[index] === '|') {
      index++;
      options.push(unit());
    }
    return options.length > 1 ? {or: options} : options[0];
  };
  const sequence = () => {
    const terms = [either()];
    while (index < tokens.length && tokens[index] !== ')') terms.push(either());
    return terms.length > 1 ? {and: terms} : terms[0];
  };
  const tree = sequence();
  if (index < tokens.length) fail('Unmatched )');
  return tree;
}

/**
 * Pure function. The SyntaxError message of a search's groups, or '' when it has none or they are valid.
 * @param {string} query User search text. @returns {string} What searchItems would throw, for a caller to show.
 * @example searchSyntaxError('(cat | dog) !black') // ''
 * @example searchSyntaxError('(cat') // 'Expected ) to close ( in search "(cat"'
 */
export function searchSyntaxError(query) {
  try {
    searchItems([], query);
    return '';
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return error.message;
  }
}

/**
 * Pure function. Match a parseSearchGroups tree: each term runs once over all items, then AND, OR and NOT combine
 * item indices. An item's matched terms add their scores and unite their highlight positions.
 * @param {object} node parseSearchGroups tree. @param {(term:string)=>object[]} find FZF results of one term over indices.
 * @param {number} count Number of items, for NOT. @returns {Map<number,{score:number, positions:Set<number>}>} By index.
 * @example matchGroups({not:{term:'b'}}, term => [{item:1, score:9, positions:new Set([0])}], 2) // Map{0 => {score:0, ...}}
 */
function matchGroups(node, find, count) {
  if (node.term) return new Map(find(node.term).map(({item, score, positions}) => [item, {score, positions}]));
  if (node.not) {
    const excluded = matchGroups(node.not, find, count);
    const kept = Array.from({length: count}, (_, index) => index).filter(index => !excluded.has(index));
    return new Map(kept.map(index => [index, {score: 0, positions: new Set()}]));
  }
  const parts = (node.and ?? node.or).map(child => matchGroups(child, find, count));
  const kept = new Set(parts.flatMap(part => [...part.keys()]).filter(index => node.or || parts.every(part => part.has(index))));
  return new Map([...kept].map(index => {
    const found = parts.map(part => part.get(index)).filter(Boolean);
    const positions = new Set(found.flatMap(match => [...match.positions]));
    return [index, {score: found.reduce((total, match) => total + match.score, 0), positions}];
  }));
}

/**
 * Pure function. Rank items by a parseSearchGroups tree; ties keep source order.
 * @param {object[]} items Labeled options. @param {object} tree parseSearchGroups tree. @param {object} options Fzf options.
 * @returns {{item:object, positions:Set<number>}[]} Matched items, best first.
 * @example groupedResults([{label:'cat'},{label:'dog'}], {not:{term:'cat'}}, {selector: x => x.label})[0].item // {label:'dog'}
 */
function groupedResults(items, tree, options) {
  const indices = new Fzf(items.map((_, index) => index), {...options, selector: index => items[index].label});
  const matches = matchGroups(tree, term => indices.find(term), items.length);
  const ranked = [...matches.keys()].sort((a, b) => matches.get(b).score - matches.get(a).score || a - b);
  return ranked.map(index => ({item: items[index], positions: matches.get(index).positions}));
}

/**
 * Pure function. Rank labeled options and attach the exact match runs used by FZF.
 * Blank search preserves source order; space-separated terms can match in any order.
 * A search with ( ) is parsed once into groups (parseSearchGroups).
 * @param {object[]} items Options with label and value, plus any consumer metadata.
 * @param {string} query User search text.
 * @param {{exact?:boolean}} options Exact mode matches contiguous terms, retaining extended FZF syntax.
 * @returns {object[]} Copies with text runs; inputs remain untouched.
 * @throws {SyntaxError} Bad groups (see searchSyntaxError).
 * @example searchItems([{label:'resize',value:'r'}],'rsz',{exact:true}) // []
 * @example searchItems([{label:'clips.face_status',value:'face'}],'cfs')[0].value // 'face'
 * @example searchItems([{label:'black cat'},{label:'white dog'}],'(cat | dog) !black')[0].label // 'white dog'
 */
export function searchItems(items, query, {exact = false} = {}) {
  const text = query.trim();
  const options = {selector: item => item.label, casing: 'case-insensitive', match: exact ? exactMatch : extendedMatch};
  const results = /[()]/.test(text) ? groupedResults(items, parseSearchGroups(text), options)
    : text ? new Fzf(items, options).find(text) : items.map(item => ({item, positions: new Set()}));
  return results.map(({item, positions}) => ({...item, _searchRuns: matchRuns(item.label, positions)}));
}
