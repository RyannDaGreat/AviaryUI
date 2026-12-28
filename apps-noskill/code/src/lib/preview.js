// Builds a single self-contained HTML document from the project files.

const INSTRUMENT = `(function(){
  var P = window.parent;
  function fmt(v, depth){
    depth = depth || 0;
    try {
      if (v === null) return 'null';
      if (v === undefined) return 'undefined';
      var t = typeof v;
      if (t === 'string') return depth ? JSON.stringify(v) : v;
      if (t === 'function') return 'ƒ ' + (v.name || 'anonymous') + '()';
      if (t === 'symbol' || t === 'bigint') return String(v) + (t === 'bigint' ? 'n' : '');
      if (t !== 'object') return String(v);
      if (v instanceof Error) return (v.stack || (v.name + ': ' + v.message));
      if (typeof Node !== 'undefined' && v instanceof Node) return '<' + (v.nodeName || 'node').toLowerCase() + (v.id ? '#' + v.id : '') + '>';
      if (depth > 2) return Array.isArray(v) ? '[…]' : '{…}';
      if (Array.isArray(v)) {
        var a = v.slice(0, 40).map(function(x){ return fmt(x, depth + 1); });
        if (v.length > 40) a.push('… ' + (v.length - 40) + ' more');
        return '[' + a.join(', ') + ']';
      }
      var keys = Object.keys(v).slice(0, 30);
      var ctor = v.constructor && v.constructor.name && v.constructor.name !== 'Object' ? v.constructor.name + ' ' : '';
      return ctor + '{' + keys.map(function(k){ return k + ': ' + fmt(v[k], depth + 1); }).join(', ') + '}';
    } catch (e) { return '[unprintable]'; }
  }
  function send(level, args){
    try { P.postMessage({ __pc: true, type: 'log', level: level, text: Array.prototype.map.call(args, function(x){ return fmt(x, 0); }).join(' ') }, '*'); } catch (e) {}
  }
  ['log','info','warn','error','debug'].forEach(function(l){
    var orig = console[l];
    console[l] = function(){ send(l, arguments); try { orig.apply(console, arguments); } catch (e) {} };
  });
  window.addEventListener('error', function(e){
    var where = e.filename ? ' (' + String(e.filename).replace(/^.*\\//, '') + (e.lineno ? ':' + e.lineno : '') + ')' : '';
    send('error', [(e.message || 'Script error') + where]);
  });
  window.addEventListener('unhandledrejection', function(e){
    send('error', ['Unhandled promise rejection: ' + fmt(e.reason, 1)]);
  });
  window.addEventListener('message', function(e){
    var d = e.data;
    if (!d || !d.__pc || d.type !== 'eval') return;
    try {
      var r = (0, eval)(d.code);
      P.postMessage({ __pc: true, type: 'log', level: 'result', text: fmt(r, 1) }, '*');
    } catch (err) { send('error', [err && err.message ? err.message : String(err)]); }
  });
  P.postMessage({ __pc: true, type: 'ready' }, '*');
})();`;

function escScript(s) {
  return s.replace(/<\/(script)/gi, '<\\/$1');
}
function escStyle(s) {
  return s.replace(/<\/(style)/gi, '<\\/$1');
}

export function mainHtmlName(files) {
  const idx = files.find((f) => f.name.toLowerCase() === 'index.html');
  if (idx) return idx.name;
  const any = files.find((f) => /\.html?$/i.test(f.name));
  return any ? any.name : null;
}

export function buildDocument(files, { instrument = true } = {}) {
  const mainName = mainHtmlName(files);
  const byName = new Map(files.map((f) => [f.name, f]));
  const lookup = (href) => {
    const clean = href.split(/[?#]/)[0].replace(/^\.\//, '').replace(/^\//, '');
    return byName.get(clean);
  };
  let html;
  if (!mainName) {
    html =
      '<!doctype html><meta charset="utf-8"><body style="font:16px system-ui;padding:2rem;color:#456"><h3>No HTML file</h3><p>Add an <code>index.html</code> file to see a preview.</p></body>';
  } else {
    html = byName.get(mainName).content;
  }
  // stylesheets
  html = html.replace(/<link\b[^>]*>/gi, (tag) => {
    if (!/rel\s*=\s*["']?stylesheet/i.test(tag)) return tag;
    const m = /href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
    if (!m) return tag;
    const href = m[1] ?? m[2] ?? m[3];
    if (/^(https?:)?\/\//i.test(href) || /^data:/i.test(href)) return tag;
    const f = lookup(href);
    if (!f) return `<script>console.warn(${JSON.stringify('Penguin Code: stylesheet not found: ' + href)})<\/script>`;
    return `<style data-file="${f.name}">\n${escStyle(f.content)}\n</style>`;
  });
  // scripts
  html = html.replace(/<script\b([^>]*)>\s*<\/script\s*>/gi, (tag, attrs) => {
    const m = /\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
    if (!m) return tag;
    const src = m[1] ?? m[2] ?? m[3];
    if (/^(https?:)?\/\//i.test(src) || /^data:/i.test(src)) return tag;
    const f = lookup(src);
    if (!f) return `<script>console.warn(${JSON.stringify('Penguin Code: script not found: ' + src)})<\/script>`;
    const rest = attrs.replace(m[0], '').replace(/\s+/g, ' ');
    return `<script${rest} data-file="${f.name}">\n${escScript(f.content)}\n//# sourceURL=${f.name}\n<\/script>`;
  });
  if (instrument) {
    const inj = `<script>${INSTRUMENT}<\/script>`;
    if (/<head[^>]*>/i.test(html)) html = html.replace(/<head[^>]*>/i, (m) => m + inj);
    else if (/<html[^>]*>/i.test(html)) html = html.replace(/<html[^>]*>/i, (m) => m + '<head>' + inj + '</head>');
    else html = inj + html;
  }
  return html;
}
