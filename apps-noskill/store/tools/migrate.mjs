// One-off helper: rewrites deprecated `class:` directives and `{@const}` tags in .svelte files.
import { parse } from 'svelte/compiler';
import fs from 'node:fs';

const files = process.argv.slice(2);
for (const file of files) {
  const src = fs.readFileSync(file, 'utf8');
  const ast = parse(src, { modern: true });
  const edits = [];
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) return n.forEach(walk);
    if (n.type === 'ConstTag') {
      const d = n.declaration.declarations[0];
      const id = src.slice(d.id.start, d.id.end);
      const init = src.slice(d.init.start, d.init.end);
      edits.push({ s: n.start, e: n.end, t: `{const ${id} = $derived(${init})}` });
    }
    if (n.attributes && (n.type === 'RegularElement' || n.type === 'Component' || n.type === 'SvelteElement' || n.type === 'SvelteComponent')) {
      const dirs = n.attributes.filter((a) => a.type === 'ClassDirective');
      if (dirs.length) {
        const cls = n.attributes.find((a) => a.type === 'Attribute' && a.name === 'class');
        const items = [];
        if (cls) {
          const v = cls.value;
          if (v === true) {
          } else if (Array.isArray(v)) {
            if (v.length === 1 && v[0].type === 'Text') items.push(JSON.stringify(v[0].data.trim()));
            else if (v.length === 1 && v[0].type === 'ExpressionTag') items.push(src.slice(v[0].expression.start, v[0].expression.end));
            else {
              // mixed text + expressions -> template literal
              const t = v.map((p) => (p.type === 'Text' ? p.data.replace(/`/g, '\\`') : '${' + src.slice(p.expression.start, p.expression.end) + '}')).join('');
              items.push('`' + t + '`');
            }
          } else if (v.type === 'ExpressionTag') items.push(src.slice(v.expression.start, v.expression.end));
        }
        const obj = dirs.map((d) => `${JSON.stringify(d.name)}: ${src.slice(d.expression.start, d.expression.end)}`).join(', ');
        items.push(`{ ${obj} }`);
        const text = `class={[${items.join(', ')}]}`;
        // remove directives (and preceding whitespace)
        for (const d of dirs) {
          let s = d.start;
          while (/\s/.test(src[s - 1])) s--;
          edits.push({ s, e: d.end, t: '' });
        }
        if (cls) edits.push({ s: cls.start, e: cls.end, t: text });
        else edits.push({ s: dirs[0].start, e: dirs[0].end, t: ' ' + text, keepLead: true });
      }
    }
    for (const k of Object.keys(n)) if (k !== 'parent') walk(n[k]);
  };
  walk(ast.fragment);
  // when no existing class attr, the first directive edit is replaced by the text edit: handle overlap
  const byStart = new Map();
  for (const ed of edits) {
    const k = ed.s + ':' + ed.e;
    if (ed.keepLead) byStart.set(k, ed);
    else if (!byStart.has(k)) byStart.set(k, ed);
  }
  // drop the removal edit of the first directive when it was replaced
  const final = [];
  for (const ed of edits) {
    if (ed.keepLead) continue;
    final.push(ed);
  }
  for (const ed of edits) if (ed.keepLead) {
    // find removal edit that covers this directive; replace its text
    const rem = final.find((x) => x.e === ed.e && x.s <= ed.s && x.t === '');
    if (rem) rem.t = ed.t;
  }
  final.sort((a, b) => b.s - a.s);
  let out = src;
  for (const ed of final) out = out.slice(0, ed.s) + ed.t + out.slice(ed.e);
  if (out !== src) {
    fs.writeFileSync(file, out);
    console.log('migrated', file, final.length, 'edits');
  }
}
