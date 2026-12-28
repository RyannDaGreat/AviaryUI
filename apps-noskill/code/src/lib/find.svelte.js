export const findState = $state({
  query: '',
  replacement: '',
  caseSensitive: false,
  regex: false,
  index: 0,
});

/** Returns {matches:[{start,end}], error:string} for the given text. */
export function computeMatches(text, st = findState) {
  const q = st.query;
  if (!q) return { matches: [], error: '' };
  const matches = [];
  try {
    const flags = 'g' + (st.caseSensitive ? '' : 'i');
    const re = new RegExp(st.regex ? q : q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags);
    let m;
    while ((m = re.exec(text)) && matches.length < 5000) {
      if (m[0].length === 0) {
        re.lastIndex++;
        continue;
      }
      matches.push({ start: m.index, end: m.index + m[0].length });
    }
  } catch (e) {
    return { matches: [], error: 'Invalid regular expression' };
  }
  return { matches, error: '' };
}

export function replaceAllText(text, st = findState) {
  const flags = 'g' + (st.caseSensitive ? '' : 'i');
  const src = st.regex ? st.query : st.query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(src, flags);
  const count = computeMatches(text, st).matches.length;
  // in regex mode the replacement string supports $1, $& and $$ natively
  const out = st.regex ? text.replace(re, st.replacement) : text.replace(re, () => st.replacement);
  return { out, count };
}
