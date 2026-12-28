/*
 * Chart Studio - a tiny dashboard drawn with hand-written inline SVG (no libraries).
 *
 *  - Datasets come from generateDataset() in data.js: deterministic per (dataset, seed, noise)
 *    thanks to a seeded PRNG, so "Randomize" just picks a new seed.
 *  - Three chart types: grouped bars, smooth line + area, donut (one slice per visible series).
 *  - Animated transitions: displayed values (`disp`) are tweened towards the target data with
 *    requestAnimationFrame and the SVG markup is rebuilt each frame. Switching chart type or dataset
 *    grows the chart in from zero; changing noise / seed morphs the current values.
 *  - Hover tooltips, legend chips that toggle series, summary stats (min / max / mean / total)
 *    and a sortable table that mirrors the data and highlights the hovered row.
 */
(function () {
  'use strict';

  var W = 900, H = 400;
  var M = { l: 58, r: 20, t: 16, b: 34 };
  var PW = W - M.l - M.r, PH = H - M.t - M.b;
  var TYPE_NAMES = { bar: 'bar chart', line: 'line chart', donut: 'donut chart' };

  var $ = function (id) { return document.getElementById(id); };
  var svg = $('chart'), tip = $('tooltip'), wrap = $('chart-wrap');

  var state = { key: 'sales', seed: 2024, noise: 0.3, type: 'bar', hidden: {}, sort: { col: 'label', dir: 1 }, data: null };
  var disp = { vals: [], vis: [] };   // currently displayed (animated) numbers
  var scale = { min: 0, max: 1, step: 0.2 };
  var hover = { i: -1, s: -1 };
  var anim = null;

  // ---------- helpers ----------
  function r1(n) { return Math.round(n * 10) / 10; }
  function ease(t) { return 1 - Math.pow(1 - t, 3); }
  function niceNum(x) {
    var e = Math.floor(Math.log(x) / Math.LN10), f = x / Math.pow(10, e);
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * Math.pow(10, e);
  }
  function fmt(v, extra) {
    var u = state.data.unit, d = u.decimals + (extra || 0);
    var s = Math.abs(v).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });
    return (v < 0 && Math.round(Math.abs(v) * Math.pow(10, d)) > 0 ? '\u2212' : '') + u.prefix + s + u.suffix;
  }
  function axisFmt(v) {
    var u = state.data.unit, a = Math.abs(v), s;
    s = a >= 1000 ? (Math.round(a / 100) / 10) + 'k' : String(parseFloat(a.toFixed(2)));
    return (v < 0 ? '\u2212' : '') + u.prefix + s + (a >= 1000 ? '' : u.suffix);
  }
  function visibleIdx() {
    var out = [];
    state.data.series.forEach(function (s, i) { if (!state.hidden[s.name]) out.push(i); });
    return out;
  }
  function X(i) { return M.l + PW * (i + 0.5) / state.data.labels.length; }
  function Y(v) { return M.t + PH * (1 - (v - scale.min) / (scale.max - scale.min)); }

  function computeScale() {
    var lo = 0, hi = 0;
    visibleIdx().forEach(function (s) {
      state.data.series[s].values.forEach(function (v) { lo = Math.min(lo, v); hi = Math.max(hi, v); });
    });
    if (hi === lo) hi = lo + 1;
    var step = niceNum((hi - lo) / 5);
    scale = { min: Math.floor(lo / step + 1e-9) * step, max: Math.ceil(hi / step - 1e-9) * step, step: step };
  }

  // ---------- animation ----------
  function startAnim(fromZero) {
    var d = state.data;
    var target = {
      vals: d.series.map(function (s) { return s.values.slice(); }),
      vis: d.series.map(function (s) { return state.hidden[s.name] ? 0 : 1; })
    };
    var same = disp.vals.length === target.vals.length && disp.vals[0] && disp.vals[0].length === d.labels.length;
    var from;
    if (fromZero || !same) {
      from = { vals: target.vals.map(function (r) { return r.map(function () { return 0; }); }), vis: target.vis.slice() };
    } else {
      from = { vals: disp.vals.map(function (r) { return r.slice(); }), vis: disp.vis.slice() };
    }
    computeScale();
    if (anim) cancelAnimationFrame(anim.raf);
    var reduce = false;
    try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* ignore */ }
    var dur = reduce ? 0 : (fromZero || !same ? 700 : 450), t0 = performance.now();
    anim = { raf: 0, target: target };
    (function step(now) {
      var t = dur ? Math.min(1, (now - t0) / dur) : 1, e = ease(t);
      disp = {
        vals: target.vals.map(function (row, s) { return row.map(function (v, i) { return from.vals[s][i] + (v - from.vals[s][i]) * e; }); }),
        vis: target.vis.map(function (v, s) { return from.vis[s] + (v - from.vis[s]) * e; })
      };
      render();
      if (t < 1) anim.raf = requestAnimationFrame(step); else anim = null;
    })(t0);
  }

  // ---------- chart rendering ----------
  function axes() {
    var out = '', n = Math.round((scale.max - scale.min) / scale.step), k, v;
    for (k = 0; k <= n; k++) {
      v = parseFloat((scale.min + k * scale.step).toFixed(6));
      var y = r1(Y(v));
      out += '<line x1="' + M.l + '" x2="' + (W - M.r) + '" y1="' + y + '" y2="' + y + '" stroke="' + (v === 0 ? '#9fb0c8' : '#e6ecf4') + '"/>';
      out += '<text x="' + (M.l - 8) + '" y="' + (y + 4) + '" text-anchor="end">' + axisFmt(v) + '</text>';
    }
    state.data.labels.forEach(function (l, i) {
      out += '<text x="' + r1(X(i)) + '" y="' + (H - 12) + '" text-anchor="middle">' + l + '</text>';
    });
    return out;
  }

  function renderBars() {
    var d = state.data, n = d.labels.length, gw = PW / n, vs = visibleIdx(), k = Math.max(vs.length, 1);
    var bw = Math.min(gw * 0.74 / k, 44), y0 = Y(0), out = axes();
    if (hover.i >= 0) out += '<rect x="' + r1(M.l + hover.i * gw) + '" y="' + M.t + '" width="' + r1(gw) + '" height="' + PH + '" fill="#2f80ed" opacity=".07" rx="6"/>';
    d.series.forEach(function (s, si) {
      if (disp.vis[si] < 0.01) return;
      var slot = Math.max(vs.indexOf(si), 0);
      for (var i = 0; i < n; i++) {
        var v = disp.vals[si][i] * disp.vis[si], yv = Y(v);
        var x = X(i) - bw * k / 2 + slot * bw;
        out += '<rect x="' + r1(x + 1) + '" y="' + r1(Math.min(y0, yv)) + '" width="' + r1(Math.max(bw - 2, 1)) + '" height="' + r1(Math.abs(y0 - yv)) +
          '" rx="3" fill="' + s.color + '" opacity="' + (hover.i < 0 || hover.i === i ? 1 : 0.55) + '"/>';
      }
    });
    return out;
  }

  function curve(p) {
    var d = 'M' + r1(p[0][0]) + ',' + r1(p[0][1]);
    for (var i = 0; i < p.length - 1; i++) {
      var p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2;
      d += 'C' + r1(p1[0] + (p2[0] - p0[0]) / 6) + ',' + r1(p1[1] + (p2[1] - p0[1]) / 6) + ' ' +
        r1(p2[0] - (p3[0] - p1[0]) / 6) + ',' + r1(p2[1] - (p3[1] - p1[1]) / 6) + ' ' + r1(p2[0]) + ',' + r1(p2[1]);
    }
    return d;
  }

  function renderLines() {
    var d = state.data, n = d.labels.length, y0 = Y(0), defs = '', areas = '', lines = '', dots = '';
    var out = axes();
    d.series.forEach(function (s, si) {
      var vis = disp.vis[si];
      if (vis < 0.01) return;
      var pts = disp.vals[si].map(function (v, i) { return [X(i), Y(v * vis)]; });
      var c = curve(pts);
      defs += '<linearGradient id="ag' + si + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + s.color + '" stop-opacity=".32"/><stop offset="1" stop-color="' + s.color + '" stop-opacity="0"/></linearGradient>';
      areas += '<path d="' + c + 'L' + r1(pts[n - 1][0]) + ',' + r1(y0) + 'L' + r1(pts[0][0]) + ',' + r1(y0) + 'Z" fill="url(#ag' + si + ')" opacity="' + vis + '"/>';
      lines += '<path d="' + c + '" fill="none" stroke="' + s.color + '" stroke-width="2.5" stroke-linecap="round" opacity="' + vis + '"/>';
      pts.forEach(function (p, i) {
        dots += '<circle cx="' + r1(p[0]) + '" cy="' + r1(p[1]) + '" r="' + (i === hover.i ? 6 : 3.5) + '" fill="#fff" stroke="' + s.color + '" stroke-width="2.2" opacity="' + vis + '"/>';
      });
    });
    var guide = hover.i >= 0 ? '<line x1="' + r1(X(hover.i)) + '" x2="' + r1(X(hover.i)) + '" y1="' + M.t + '" y2="' + (M.t + PH) + '" stroke="#9fb0c8" stroke-dasharray="4 4"/>' : '';
    return '<defs>' + defs + '</defs>' + out + guide + areas + lines + dots;
  }

  function arc(cx, cy, R, r, a0, a1) {
    if (a1 - a0 > Math.PI * 2 - 0.0001) a1 = a0 + Math.PI * 2 - 0.0001;
    var lg = a1 - a0 > Math.PI ? 1 : 0;
    function p(rad, a) { return r1(cx + rad * Math.cos(a)) + ',' + r1(cy + rad * Math.sin(a)); }
    return 'M' + p(R, a0) + 'A' + R + ',' + R + ' 0 ' + lg + ' 1 ' + p(R, a1) + 'L' + p(r, a1) + 'A' + r + ',' + r + ' 0 ' + lg + ' 0 ' + p(r, a0) + 'Z';
  }

  function seriesTotals(vals, vis) {
    return vals.map(function (row, s) { return Math.max(0, row.reduce(function (a, b) { return a + b; }, 0) * vis[s]); });
  }

  function renderDonut() {
    var d = state.data, cx = 300, cy = 200, R = 160, r = 100, out = '';
    var cur = seriesTotals(disp.vals, disp.vis);
    var tgt = anim ? seriesTotals(anim.target.vals, anim.target.vis) : cur;
    var sum = function (a) { return a.reduce(function (x, y) { return x + y; }, 0); };
    var denom = Math.max(sum(cur), sum(tgt));
    var full = seriesTotals(d.series.map(function (s) { return s.values; }), d.series.map(function (s) { return state.hidden[s.name] ? 0 : 1; }));
    var fullSum = sum(full), a = -Math.PI / 2;
    if (denom <= 0) return '<text x="' + cx + '" y="' + cy + '" text-anchor="middle">No series selected</text>';
    d.series.forEach(function (s, si) {
      if (cur[si] <= 0) return;
      var sweep = cur[si] / denom * Math.PI * 2, mid = a + sweep / 2, off = hover.s === si ? 8 : 0;
      out += '<path data-s="' + si + '" d="' + arc(cx, cy, R, r, a, a + sweep) + '" fill="' + s.color + '" stroke="#fff" stroke-width="2" transform="translate(' +
        r1(Math.cos(mid) * off) + ',' + r1(Math.sin(mid) * off) + ')" opacity="' + (hover.s < 0 || hover.s === si ? 1 : 0.5) + '"/>';
      a += sweep;
    });
    var hs = hover.s >= 0 && fullSum > 0 ? hover.s : -1;
    out += '<text class="center-v" x="' + cx + '" y="' + (cy + 4) + '" text-anchor="middle">' + (hs >= 0 ? Math.round(full[hs] / fullSum * 100) + '%' : fmt(fullSum)) + '</text>';
    out += '<text class="center-k" x="' + cx + '" y="' + (cy + 26) + '" text-anchor="middle">' + (hs >= 0 ? d.series[hs].name : 'total') + '</text>';
    d.series.forEach(function (s, si) {
      var y = 130 + si * 36, off = state.hidden[s.name];
      out += '<g opacity="' + (off ? 0.4 : 1) + '"><circle cx="560" cy="' + y + '" r="6" fill="' + (off ? '#cbd5e1' : s.color) + '"/>' +
        '<text class="ink" x="576" y="' + (y + 5) + '">' + s.name + '</text>' +
        '<text x="' + (W - 30) + '" y="' + (y + 5) + '" text-anchor="end">' + (off ? 'hidden' : fmt(full[si]) + '  \u00B7  ' + Math.round(full[si] / fullSum * 100) + '%') + '</text></g>';
    });
    return out;
  }

  function render() {
    svg.innerHTML = state.type === 'bar' ? renderBars() : state.type === 'line' ? renderLines() : renderDonut();
  }

  // ---------- tooltip & hover ----------
  function rowsFor(i) {
    var d = state.data;
    return visibleIdx().map(function (s) {
      return '<div><span class="l"><i style="background:' + d.series[s].color + '"></i>' + d.series[s].name + '</span><em>' + fmt(d.series[s].values[i]) + '</em></div>';
    }).join('');
  }
  function placeTip(e) {
    var wr = wrap.getBoundingClientRect(), x = e.clientX - wr.left, y = e.clientY - wr.top;
    tip.hidden = false;
    var tw = tip.offsetWidth, th = tip.offsetHeight;
    tip.style.left = Math.max(0, x + 16 + tw > wr.width ? x - tw - 16 : x + 16) + 'px';
    tip.style.top = Math.max(0, Math.min(y - th / 2, wr.height - th)) + 'px';
  }
  function setHover(i, s) {
    if (i === hover.i && s === hover.s) return;
    hover.i = i; hover.s = s;
    render();
    highlightRow();
  }
  svg.addEventListener('mousemove', function (e) {
    var d = state.data;
    if (state.type === 'donut') {
      var el = e.target.closest ? e.target.closest('[data-s]') : null;
      var s = el ? Number(el.dataset.s) : -1;
      setHover(-1, s);
      if (s < 0) { tip.hidden = true; return; }
      var total = seriesTotals(d.series.map(function (x) { return x.values; }), d.series.map(function (x) { return state.hidden[x.name] ? 0 : 1; }));
      var tsum = total.reduce(function (a, b) { return a + b; }, 0);
      tip.innerHTML = '<b>' + d.series[s].name + '</b><div><span class="l"><i style="background:' + d.series[s].color + '"></i>Total</span><em>' + fmt(total[s]) +
        '</em></div><div><span class="l">Share</span><em>' + Math.round(total[s] / tsum * 100) + '%</em></div>';
    } else {
      var rect = svg.getBoundingClientRect(), sx = (e.clientX - rect.left) * W / rect.width;
      var i = Math.floor((sx - M.l) / (PW / d.labels.length));
      if (i < 0 || i >= d.labels.length) { setHover(-1, -1); tip.hidden = true; return; }
      setHover(i, -1);
      tip.innerHTML = '<b>' + d.labels[i] + '</b>' + rowsFor(i);
    }
    placeTip(e);
  });
  svg.addEventListener('mouseleave', function () { tip.hidden = true; setHover(-1, -1); });

  // ---------- legend, stats, table ----------
  function renderLegend() {
    var box = $('legend');
    box.innerHTML = '';
    state.data.series.forEach(function (s) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (state.hidden[s.name] ? ' off' : '');
      b.style.setProperty('--c', s.color);
      b.setAttribute('aria-pressed', !state.hidden[s.name]);
      b.innerHTML = '<i></i>' + s.name;
      b.addEventListener('click', function () {
        if (!state.hidden[s.name] && visibleIdx().length === 1) return; // keep at least one series
        state.hidden[s.name] = !state.hidden[s.name];
        refresh(false);
      });
      box.appendChild(b);
    });
  }

  function renderStats() {
    var d = state.data, min = null, max = null, total = 0, count = 0;
    visibleIdx().forEach(function (s) {
      d.series[s].values.forEach(function (v, i) {
        var at = d.series[s].name + ', ' + d.labels[i];
        if (!min || v < min.v) min = { v: v, at: at };
        if (!max || v > max.v) max = { v: v, at: at };
        total += v; count++;
      });
    });
    function card(k, v, n) { return '<div class="stat"><div class="k">' + k + '</div><div class="v">' + v + '</div><div class="n">' + n + '</div></div>'; }
    $('stats').innerHTML =
      card('Minimum', fmt(min.v), min.at) + card('Maximum', fmt(max.v), max.at) +
      card('Mean', fmt(total / count, 1), count + ' values') + card('Total', fmt(total), visibleIdx().length + ' series');
  }

  function renderTable() {
    var d = state.data, srt = state.sort, idx = d.labels.map(function (_, i) { return i; });
    idx.sort(function (a, b) {
      var va = srt.col === 'label' ? a : d.series[srt.col].values[a];
      var vb = srt.col === 'label' ? b : d.series[srt.col].values[b];
      return (va - vb) * srt.dir || a - b;
    });
    function th(col, text, color, dim) {
      var on = srt.col === col;
      return '<th class="' + (dim ? 'dim' : '') + '" aria-sort="' + (on ? (srt.dir > 0 ? 'ascending' : 'descending') : 'none') + '"' + (color ? ' style="--c:' + color + '"' : '') + '>' +
        '<button type="button" class="th-btn" data-col="' + col + '">' + (color ? '<span class="sw"></span>' : '') + text +
        ' <span class="arrow">' + (on ? (srt.dir > 0 ? '\u25B2' : '\u25BC') : '') + '</span></button></th>';
    }
    var html = '<thead><tr>' + th('label', 'Period') + d.series.map(function (s, i) { return th(i, s.name, s.color, state.hidden[s.name]); }).join('') + '</tr></thead><tbody>';
    idx.forEach(function (i) {
      html += '<tr data-i="' + i + '"><td>' + d.labels[i] + '</td>' + d.series.map(function (s) {
        return '<td class="' + (state.hidden[s.name] ? 'dim' : '') + '">' + fmt(s.values[i]) + '</td>';
      }).join('') + '</tr>';
    });
    html += '</tbody><tfoot><tr><td>Mean</td>' + d.series.map(function (s) {
      var m = s.values.reduce(function (a, b) { return a + b; }, 0) / s.values.length;
      return '<td class="' + (state.hidden[s.name] ? 'dim' : '') + '">' + fmt(m, 1) + '</td>';
    }).join('') + '</tr></tfoot>';
    $('table').innerHTML = html;
    highlightRow();
  }
  $('table').addEventListener('click', function (e) {
    var b = e.target.closest('.th-btn');
    if (!b) return;
    var col = b.dataset.col === 'label' ? 'label' : Number(b.dataset.col);
    if (state.sort.col === col) state.sort.dir *= -1; else state.sort = { col: col, dir: col === 'label' ? 1 : -1 };
    renderTable();
  });
  function highlightRow() {
    var rows = $('table').querySelectorAll('tbody tr');
    for (var k = 0; k < rows.length; k++) rows[k].classList.toggle('hl', Number(rows[k].dataset.i) === hover.i);
  }
  $('table').addEventListener('mouseover', function (e) {
    var tr = e.target.closest('tbody tr');
    if (tr && state.type !== 'donut') setHover(Number(tr.dataset.i), -1);
  });
  $('table').addEventListener('mouseleave', function () { setHover(-1, -1); });

  // ---------- wiring ----------
  function regenerate() { state.data = generateDataset(state.key, state.seed, state.noise); }

  function refresh(fromZero) {
    $('subtitle').textContent = state.data.subtitle;
    $('chart-title').textContent = state.data.title + ' \u2013 ' + TYPE_NAMES[state.type];
    svg.setAttribute('aria-label', state.data.title + ' ' + TYPE_NAMES[state.type]);
    renderLegend();
    renderStats();
    renderTable();
    startAnim(fromZero);
  }

  var sel = $('dataset');
  Object.keys(DATASET_DEFS).forEach(function (k) {
    var o = document.createElement('option');
    o.value = k; o.textContent = DATASET_DEFS[k].title;
    sel.appendChild(o);
  });
  sel.addEventListener('change', function () {
    state.key = sel.value; state.hidden = {}; state.sort = { col: 'label', dir: 1 };
    regenerate(); setHover(-1, -1); tip.hidden = true; refresh(true);
  });
  var typeBtns = $('type').querySelectorAll('button');
  Array.prototype.forEach.call(typeBtns, function (b) {
    b.addEventListener('click', function () {
      state.type = b.dataset.type;
      Array.prototype.forEach.call(typeBtns, function (o) { o.classList.toggle('on', o === b); o.setAttribute('aria-pressed', o === b); });
      hover.i = -1; hover.s = -1; tip.hidden = true;
      refresh(true);
    });
  });
  $('noise').addEventListener('input', function (e) {
    state.noise = e.target.value / 100;
    $('noise-o').textContent = e.target.value + '%';
    regenerate(); refresh(false);
  });
  function setSeed(v) {
    state.seed = Math.max(1, Math.min(999999, Math.floor(v) || 1));
    $('seed').value = state.seed;
    regenerate(); refresh(false);
  }
  $('seed').addEventListener('change', function (e) { setSeed(Number(e.target.value)); });
  $('randomize').addEventListener('click', function () { setSeed(1 + Math.random() * 99998); });

  regenerate();
  Array.prototype.forEach.call(typeBtns, function (o) { o.setAttribute('aria-pressed', o.classList.contains('on')); });
  refresh(true);
})();
