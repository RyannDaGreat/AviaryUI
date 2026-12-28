/**
 * Demo deck: "How the ocean breathes", a science explainer. Light editorial ocean palette; diagrams built from shapes
 * and connectors (a labelled cycle, a flowchart over the depth zones, a stratification sketch), an equation set with
 * subscripts, line / bar / donut charts with illustrative data, a comparison table, paragraph builds, emphasis and exit
 * effects, fade and wipe transitions, notes on every slide.
 */
import {demoDeck, slide, text, box, icon, anim, link, solid, linear, radial, stroke, shadow, para, run, table, chart, connector, W, H} from "./kit.js";

const COLORS = {background: "#f3f8fa", surface: "#ffffff", text: "#0f2a3a", muted: "#5b7483",
  accent1: "#0b7a9a", accent2: "#f0805a", accent3: "#2fa676", accent4: "#f2b93b", accent5: "#6a5acd", accent6: "#1d4a73"};
const FONTS = {heading: "DM Serif Display", body: "Inter"};
const M = 64;  // slide margin, slide units
const DEEP = linear(180, ["accent1", "accent6"]);  // the sunlit sea fading into the deep
const CARD = {adj: 0.14, stroke: stroke("accent1/18", 1.5), shadow: shadow(26, 8, "#0f2a3a/14")};  // the white cards of the diagrams

/** Pure function. A title placeholder's content with a smaller size. @example heading("Specs").text.defaults.size // 44 */
const heading = line => ({paragraphs: line, text: {defaults: {size: 44}}});

/**
 * Pure function. A run of chemistry: digits after a letter become subscripts ("CO2" -> CO + subscript 2), so formulas
 * stay editable text.
 *
 * @param {string} formula - e.g. "6 CO2"
 * @param {object} [style] - run style for every part
 * @returns {object[]} runs
 *
 * @example formula("CO2").map(r => [r.text, r.baseline ?? null]) // [["CO", null], ["2", "sub"]]
 * @example formula("6 H2O").map(r => r.text) // ["6 H", "2", "O"]
 */
export function formula(formulaText, style = {}) {
  return formulaText.split(/(?<=[A-Za-z])(\d+)/).filter(Boolean).map((part, i) => i % 2 ? run(part, {...style, baseline: "sub"}) : run(part, style));
}

/**
 * Near-pure function (new ids). Layered waves across the bottom of the slide (the title's sea).
 *
 * @param {number} top - y of the highest wave crest
 * @returns {object[]}
 */
function sea(top) {
  const layers = [[0, "accent1/22", false], [50, "accent1/40", true], [100, "accent1/70", false], [150, "accent6", true]];
  return layers.map(([dy, color, flip]) => box("wave", {x: -40, y: top + dy, w: W + 80, h: H - top - dy + 4}, linear(180, [color, "accent6"]), {flipH: flip}));
}

/**
 * Near-pure function (new ids). A diagram card: a white rounded box with an icon, a bold label and a short line.
 *
 * @returns {object} the card shape (holding its text) and its icon, as [card, icon]
 */
function card(x, y, w, h, iconName, color, label, line) {
  const body = box("roundRect", {x, y, w, h}, "surface", {...CARD, name: label,
    text: text([para([run(label, {b: true, size: 21})]), para([run(line, {size: 16, color: "muted"})], {lineHeight: 1.25})],
      {x: 0, y: 0, w: 1, h: 1}, {vAlign: "middle", padding: [6, 14, 6, 78]}).text});
  const mark = icon(iconName, {x: x + 22, y: y + h / 2 - 20, w: 40, h: 40}, color);
  return [body, mark];
}

/**
 * Pure function. The point where the line from a box's centre toward a target leaves the box (so an arrow between two
 * boxes starts and ends at their edges, with a small gap).
 *
 * @param {{x: number, y: number, w: number, h: number}} b
 * @param {{x: number, y: number}} target
 * @param {number} gap - extra distance beyond the edge
 * @returns {{x: number, y: number}}
 *
 * @example edgePoint({x: 0, y: 0, w: 100, h: 50}, {x: 300, y: 25}, 0) // {x: 100, y: 25}
 */
export function edgePoint(b, target, gap) {
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2, dx = target.x - cx, dy = target.y - cy;
  const t = Math.min(Math.abs((b.w / 2) / (dx || 1e-9)), Math.abs((b.h / 2) / (dy || 1e-9)));
  const len = Math.hypot(dx, dy);
  return {x: Math.round(cx + dx * t + dx / len * gap), y: Math.round(cy + dy * t + dy / len * gap)};
}

/**
 * Query (builds new ids). The ocean explainer deck.
 *
 * @returns {Promise<object>}
 */
export async function build() {
  const masterArt = [
    box("wave", {x: 0, y: H - 30, w: W, h: 30}, "accent1/10", {flipH: true}), box("wave", {x: 0, y: H - 18, w: W, h: 18}, "accent1/18"),
    text("HOW THE OCEAN BREATHES", {x: M, y: 16, w: 400, h: 20}, {size: 11, b: true, color: "muted/80", spacing: 3}),
  ];
  const panel = Math.round(W * 0.36);  // the Section Header's panel width (masters.js PANEL_SHARE)
  const bubbles = [[90, 520, 34], [170, 610, 18], [300, 470, 22], [360, 580, 44], [120, 300, 14], [380, 250, 26], [230, 150, 16]]
    .map(([x, y, d]) => box("ellipse", {x, y, w: d, h: d}, "background/8", {stroke: stroke("background/45", 2)}));
  const {deck, layout} = demoDeck({title: "How the ocean breathes", themeId: "fjord", name: "Tidewater", colors: COLORS, fonts: FONTS, masterArt,
    layoutArt: {
      "Title": {hideMaster: true, background: linear(180, ["#eaf5f8", "#cfe7ef"]), art: [
        box("ellipse", {x: W - 360, y: -120, w: 480, h: 480}, radial("accent4/45")), box("ellipse", {x: W - 230, y: 60, w: 110, h: 110}, "accent4"),
        ...sea(470)]},
      "Title Only": {art: [box("roundRect", {x: M, y: 146, w: 56, h: 5}, "accent2", {adj: 1})]},
      "Two Content": {art: [box("roundRect", {x: M, y: 146, w: 56, h: 5}, "accent2", {adj: 1})]},
      "Section Header": {hideMaster: true, art: [box("rect", {x: 0, y: 0, w: panel, h: H}, DEEP), ...bubbles,
        box("wave", {x: 0, y: -2, w: panel, h: 70}, "background/14", {flipV: true})]},
    }});
  const slides = [];

  // 1 — title
  {
    const kicker = text("A SCIENCE EXPLAINER", {x: 0, y: 160, w: W, h: 24}, {size: 15, b: true, color: "accent1", spacing: 6, align: "center"});
    const specks = [[180, 600, 10, "star6"], [420, 660, 8, "hexagon"], [760, 620, 12, "star6"], [1010, 680, 9, "hexagon"], [1150, 600, 7, "star6"], [600, 690, 7, "ellipse"]]
      .map(([x, y, s, geom]) => box(geom, {x, y, w: s * 2, h: s * 2}, "background/0", {stroke: stroke("background/70", 1.5)}));
    const s = slide(layout("Title"), {
      fill: {title: {paragraphs: "How the ocean breathes", y: 190, h: 150, text: {defaults: {size: 84, b: false}}},
        subtitle: {paragraphs: "Oxygen, carbon and the invisible forests of the sea", y: 346, h: 50, text: {defaults: {size: 26}}}},
      elements: [kicker, ...specks],
      notes: "Today: the ocean as a pair of lungs. It breathes in carbon dioxide, breathes out oxygen — and most of the work is done by living things too small to see.",
      transition: {effect: "fade", duration: 1.0},
    });
    const [t, sub] = s.elements.filter(el => el.placeholder);
    s.animations = [anim(kicker, "entrance", "fade", {trigger: "with", duration: 0.6}), anim(t, "entrance", "float-in", {trigger: "after", direction: "down", duration: 0.8}),
      anim(sub, "entrance", "fade", {trigger: "after", duration: 0.6}), ...specks.map((sp, i) => anim(sp, "entrance", "rise", {trigger: "with", delay: 0.2 * i, duration: 1.2}))];
    slides.push(s);
  }

  // 2 — every second breath
  {
    const lungs = icon("lungs", {x: W / 2 - 32, y: 70, w: 64, h: 64}, "accent1");
    const note = text("Estimates range from 50 to 80 percent. Figures in this deck are rounded and illustrative.", {x: 0, y: 640, w: W, h: 24}, {size: 14, color: "muted", align: "center"});
    const s = slide(layout("Big Number"), {
      fill: {number: {paragraphs: "1 in 2", y: 140, h: 270, text: {defaults: {size: 190, color: "accent1", b: false}}},
        caption: "breaths you take comes from the sea \u2014 oxygen made by drifting algae too small to see."},
      elements: [lungs, note],
      notes: "Roughly every second breath. Half or more of the oxygen in the air was released by phytoplankton — single-celled algae drifting in the sunlit top of the ocean.",
      transition: {effect: "wipe", duration: 0.8, direction: "right"},
    });
    const [num, cap] = s.elements.filter(el => el.placeholder);
    s.animations = [anim(lungs, "entrance", "zoom", {trigger: "with", duration: 0.5}), anim(num, "entrance", "zoom", {trigger: "after", duration: 0.7}),
      anim(cap, "entrance", "fade", {trigger: "after", duration: 0.6}), anim(lungs, "emphasis", "pulse", {trigger: "click", duration: 1.2, repeat: 2})];
    slides.push(s);
  }

  // 3 — section: the breath in
  slides.push(slide(layout("Section Header"), {
    fill: {title: "The breath in", subtitle: "How sunlight becomes oxygen in the top 200 metres"},
    elements: [text("01", {x: M, y: M, w: 300, h: 140}, {font: "heading", size: 120, color: "background/85"})],
    notes: "Part one: where the oxygen comes from. Everything here happens in the sunlit zone, the top two hundred metres where there is enough light for photosynthesis.",
    transition: {effect: "push", duration: 0.8, direction: "up"},
  }));

  // 4 — the equation
  {
    const panelBox = box("roundRect", {x: M, y: 214, w: W - 2 * M, h: 250}, "surface", {...CARD, adj: 0.08});
    const terms = [["6 CO2", 200, "carbon dioxide", "text"], ["+", 60, null, "muted"], ["6 H2O", 210, "water", "text"], ["\u2192", 150, null, "accent4"],
      ["C6H12O6", 280, "sugar", "text"], ["+", 60, null, "muted"], ["6 O2", 170, "oxygen", "accent1"]];
    const total = terms.reduce((sum, [, w]) => sum + w, 0);
    let x = (W - total) / 2;
    const parts = terms.map(([f, w, label, color]) => {
      const el = text([para(formula(f, {color}))], {x, y: 300, w, h: 100}, {font: "heading", size: 72, align: "center", vAlign: "middle", name: label ?? f});
      const caption = label ? text(label, {x, y: 404, w, h: 28}, {size: 17, color: "muted", align: "center"}) : null;
      x += w;
      return {el, caption};
    });
    const arrow = parts[3].el;
    const sunIcon = icon("white-balance-sunny", {x: arrow.x + arrow.w / 2 - 18, y: 252, w: 36, h: 36}, "accent4");
    const light = text("light + chlorophyll", {x: arrow.x - 40, y: 404, w: arrow.w + 80, h: 28}, {size: 17, color: "accent4", align: "center", b: true});
    const sentence = text([para([run("For every six molecules of carbon dioxide taken from the water, six molecules of "), run("oxygen", {b: true, color: "accent1"}), run(" are released.")])],
      {x: M + 120, y: 512, w: W - 2 * M - 240, h: 70}, {size: 24, align: "center", lineHeight: 1.35});
    const s = slide(layout("Title Only"), {
      fill: {title: heading("Photosynthesis in one line")},
      elements: [panelBox, ...parts.flatMap(p => [p.el, p.caption].filter(Boolean)), sunIcon, light, sentence],
      notes: "The same reaction as in a leaf. Carbon dioxide and water, powered by light and chlorophyll, become sugar and oxygen. The sugar feeds the plankton; the oxygen is a by-product — the one we breathe.",
      transition: {effect: "fade", duration: 0.8},
    });
    const oxygen = parts[6].el;
    s.animations = [
      ...parts.map((p, i) => anim(p.el, "entrance", "fade", {trigger: i === 0 ? "with" : "after", duration: 0.35})),
      anim(sunIcon, "entrance", "zoom", {trigger: "with", duration: 0.4}), anim(light, "entrance", "fade", {trigger: "with", duration: 0.4}),
      ...parts.filter(p => p.caption).map(p => anim(p.caption, "entrance", "fade", {trigger: "with", duration: 0.4})),
      anim(oxygen, "emphasis", "pulse", {trigger: "click", duration: 0.8, repeat: 2}), anim(oxygen, "emphasis", "color-pulse", {trigger: "with", duration: 1.6}),
      anim(sentence, "entrance", "float-in", {trigger: "after", direction: "down", duration: 0.6}),
    ];
    slides.push(s);
  }

  // 5 — the cycle diagram
  {
    const center = {x: 640, y: 424}, rx = 400, ry = 198, cw = 292, ch = 96;
    const nodes = [["white-balance-sunny", "accent4", "Sunlight", "Energy reaches the surface"], ["leaf", "accent3", "Phytoplankton", "Fix CO\u2082, release O\u2082"],
      ["weather-windy", "accent1", "Oxygen", "Dissolves, or escapes to air"], ["fish", "accent2", "Animals", "Breathe O\u2082, release CO\u2082"],
      ["cloud-outline", "muted", "Carbon dioxide", "Dissolves from the air"]];
    const boxes = nodes.map((node, i) => {
      const a = (-90 + i * 72) * Math.PI / 180;
      return card(Math.round(center.x + rx * Math.cos(a) - cw / 2), Math.round(center.y + ry * Math.sin(a) - ch / 2), cw, ch, ...node);
    });
    const arrows = boxes.map(([from], i) => {
      const [to] = boxes[(i + 1) % boxes.length];
      const fc = {x: from.x + from.w / 2, y: from.y + from.h / 2}, tc = {x: to.x + to.w / 2, y: to.y + to.h / 2};
      return connector(edgePoint(from, tc, 10), edgePoint(to, fc, 12), {stroke: stroke("accent1/70", 3), tailEnd: "triangle"});
    });
    const hub = box("ellipse", {x: center.x - 110, y: center.y - 70, w: 220, h: 140}, "accent1/8", {stroke: stroke("accent1/30", 1.5, "dash"),
      text: text("one loop,\nevery day", {x: 0, y: 0, w: 1, h: 1}, {font: "heading", size: 26, color: "accent1", align: "center", vAlign: "middle"}).text});
    const s = slide(layout("Title Only"), {
      fill: {title: heading("The ocean\u2019s oxygen cycle")},
      elements: [hub, ...arrows, ...boxes.flat()],
      notes: "Follow the loop clockwise. Sunlight powers phytoplankton; they take up carbon dioxide and release oxygen. Some oxygen escapes to the air, the rest is breathed by fish and krill, which release carbon dioxide — and the loop closes.\n\nClick once per step.",
      transition: {effect: "fade", duration: 0.8},
    });
    s.animations = [anim(hub, "entrance", "zoom", {trigger: "with", duration: 0.6})];
    boxes.forEach(([body, mark], i) => {
      s.animations.push(anim(body, "entrance", "zoom", {trigger: "click", duration: 0.45}), anim(mark, "entrance", "zoom", {trigger: "with", duration: 0.45}),
        anim(arrows[i], "entrance", "wipe", {trigger: "after", direction: "left", duration: 0.4}));
    });
    slides.push(s);
  }

  // 6 — the spring bloom (line chart)
  {
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const bloom = chart("line", {categories: months, series: [
      {name: "North Atlantic", values: [0.3, 0.35, 0.8, 2.1, 2.6, 1.4, 0.8, 0.7, 1.1, 0.9, 0.5, 0.35], color: "accent1"},
      {name: "Southern Ocean", values: [1.6, 1.3, 0.9, 0.6, 0.4, 0.3, 0.3, 0.4, 0.8, 1.5, 2.0, 1.9], color: "accent2"},
    ]}, {x: M - 8, y: 176, w: 760, h: 470, name: "Bloom chart",
      options: {title: "Chlorophyll at the surface, mg per m\u00B3", legend: "bottom", labels: false, gridlines: true, stacked: false, smooth: true, axisMin: 0, axisMax: 3, numberFormat: "0.0", fontSize: 16}});
    const notesBox = text([
      para([run("Spring", {font: "heading", size: 30, color: "accent1"})]),
      para([run("Longer days and winter-stirred nutrients set off a bloom that can be seen from space.", {size: 18})], {spaceAfter: 18, lineHeight: 1.35}),
      para([run("Summer", {font: "heading", size: 30, color: "accent1"})]),
      para([run("The bloom eats the nutrients and fades; a smaller one returns with autumn storms.", {size: 18})], {spaceAfter: 18, lineHeight: 1.35}),
      para([run("Opposite seasons", {font: "heading", size: 30, color: "accent2"})]),
      para([run("The Southern Ocean blooms while the north is in winter.", {size: 18})], {lineHeight: 1.35}),
    ], {x: 868, y: 186, w: 348, h: 460});
    const s = slide(layout("Title Only"), {
      fill: {title: heading("The ocean breathes in seasons")},
      elements: [bloom, notesBox],
      notes: "Chlorophyll is our proxy for how much phytoplankton is in the water. The North Atlantic spring bloom peaks in May; the Southern Ocean mirrors it six months later. Data are illustrative, shaped like satellite records.",
      transition: {effect: "fade", duration: 0.8},
    });
    s.animations = [anim(bloom, "entrance", "wipe", {trigger: "with", direction: "left", duration: 1.6}), anim(notesBox, "entrance", "fade", {trigger: "click", byParagraph: false, duration: 0.6})];
    slides.push(s);
  }

  // 7 — section: the breath out
  slides.push(slide(layout("Section Header"), {
    fill: {title: "The breath out", subtitle: "Where the carbon goes \u2014 and how long it stays there"},
    elements: [text("02", {x: M, y: M, w: 300, h: 140}, {font: "heading", size: 120, color: "background/85"})],
    notes: "Part two: the carbon side of the breath. Phytoplankton take up carbon; the question is whether it comes back within days or is locked away for thousands of years.",
    transition: {effect: "push", duration: 0.8, direction: "up"},
  }));

  // 8 — the biological carbon pump: a flowchart over the depth zones
  {
    const top = 170;
    const zones = [["Sunlit zone", "0 \u2013 200 m", 170, 290], ["Twilight zone", "200 \u2013 1,000 m", 290, 470], ["Midnight zone", "below 1,000 m", 470, 610], ["Seafloor", "", 610, H]];
    const water = box("rect", {x: 0, y: top, w: W, h: H - top}, linear(180, ["#cdeaf2", "#5aa3bf", "#1d4a73", "#0c2338"]), {name: "Depth"});
    const zoneLabels = zones.map(([name, depth, y0], i) => text([para([run(name, {b: true, size: 17, color: i === 0 ? "text" : "#ffffff"})]),
      para([run(depth, {size: 14, color: i === 0 ? "muted" : "#ffffff/70"})])], {x: M, y: y0 + 14, w: 220, h: 50}));
    const zoneLines = zones.slice(1).map(([, , y0]) => box("rect", {x: 0, y: y0, w: W, h: 1}, "#ffffff/25"));
    const node = (geom, x, y, w, h, label, props = {}) => box(geom, {x, y, w, h}, "surface", {stroke: stroke("accent1", 2), shadow: shadow(18, 6, "#000000/25"), name: label,
      text: text(label, {x: 0, y: 0, w: 1, h: 1}, {size: 17, b: true, align: "center", vAlign: "middle", padding: [4, 10, 4, 10]}).text, ...props});
    const cx = 640;
    const start = node("fcTerminator", cx - 150, 182, 300, 46, "CO\u2082 in surface water", {fill: solid("accent4"), stroke: null});
    const fix = node("fcProcess", cx - 150, 262, 300, 50, "Phytoplankton fix carbon");
    const eat = node("fcProcess", cx - 150, 346, 300, 50, "Zooplankton eat them");
    const sink = node("fcDecision", cx - 170, 432, 340, 108, "Broken down on the way?");
    const back = node("fcProcess", 930, 458, 240, 56, "Respired back to CO\u2082", {fill: solid("accent2"), stroke: null});
    const store = node("fcDatabase", cx - 150, 590, 300, 96, "Buried for millennia");
    const arrow = {stroke: stroke("#ffffff", 2.5), tailEnd: "triangle"};
    const shallow = {...arrow, stroke: stroke("accent6", 2.5)};  // the top of the water is light: dark arrows read there
    const links = [link(start, 2, fix, 0, shallow), link(fix, 2, eat, 0, shallow), link(eat, 2, sink, 0, arrow),
      link(sink, 1, back, 3, {...arrow, stroke: stroke("accent2", 2.5)}), link(back, 0, start, 1, {...arrow, route: "elbow", stroke: stroke("accent2", 2.5, "dash")}),
      link(sink, 2, store, 0, arrow)];
    const yes = text("yes, ~90%", {x: 818, y: 492, w: 110, h: 24}, {size: 14, b: true, color: "#ffffff", align: "center"});
    const no = text("no", {x: cx + 12, y: 552, w: 60, h: 24}, {size: 14, b: true, color: "#ffffff"});
    const snow = [[400, 330, 5], [382, 392, 4], [418, 450, 6], [392, 512, 4], [410, 580, 5], [385, 640, 3], [430, 372, 3], [370, 560, 3]]
      .map(([x, y, r]) => box("ellipse", {x, y, w: 2 * r, h: 2 * r}, "#ffffff/75"));
    const snowLabel = text("marine snow", {x: 236, y: 500, w: 130, h: 22}, {size: 14, i: true, color: "#ffffff/80", align: "right"});
    const s = slide(layout("Title Only"), {
      fill: {title: heading("The biological carbon pump")},
      elements: [water, ...zoneLines, ...zoneLabels, ...snow, snowLabel, ...links, start, fix, eat, sink, back, store, yes, no],
      notes: "Carbon fixed at the surface travels down the food chain and sinks as marine snow — dead cells, droppings, mucus. Most of it is eaten or broken down on the way and returns as CO2. A small fraction reaches the seafloor and is buried for thousands of years. That fraction is the ocean's long-term carbon store.",
      transition: {effect: "wipe", duration: 0.9, direction: "down"},
    });
    s.animations = [anim(start, "entrance", "fade", {trigger: "with", duration: 0.4}),
      anim(fix, "entrance", "fade", {trigger: "click", duration: 0.4}), anim(links[0], "entrance", "wipe", {trigger: "with", direction: "up", duration: 0.4}),
      anim(eat, "entrance", "fade", {trigger: "click", duration: 0.4}), anim(links[1], "entrance", "wipe", {trigger: "with", direction: "up", duration: 0.4}),
      ...snow.map((dot, i) => anim(dot, "entrance", "float-in", {trigger: i === 0 ? "click" : "with", direction: "up", delay: i * 0.12, duration: 0.8})),
      anim(snowLabel, "entrance", "fade", {trigger: "with", duration: 0.6}),
      anim(sink, "entrance", "zoom", {trigger: "after", duration: 0.45}), anim(links[2], "entrance", "wipe", {trigger: "with", direction: "up", duration: 0.4}),
      anim(back, "entrance", "fly-in", {trigger: "click", direction: "right", duration: 0.5}), anim(links[3], "entrance", "fade", {trigger: "with", duration: 0.4}),
      anim(yes, "entrance", "fade", {trigger: "with", duration: 0.4}), anim(links[4], "entrance", "fade", {trigger: "after", duration: 0.5}),
      anim(store, "entrance", "rise", {trigger: "click", duration: 0.6}), anim(links[5], "entrance", "wipe", {trigger: "with", direction: "up", duration: 0.4}),
      anim(no, "entrance", "fade", {trigger: "with", duration: 0.4})];
    slides.push(s);
  }

  // 9 — where the carbon goes (bar chart)
  {
    const budget = chart("bar", {categories: ["Stays in the air", "Taken up by land plants", "Absorbed by the ocean"], series: [
      {name: "Billion tonnes of carbon per year", values: [5.2, 3.3, 2.8], color: "accent1"}]},
    {x: M - 8, y: 190, w: 760, h: 400, name: "Carbon budget chart",
      options: {title: "", legend: "bottom", labels: true, gridlines: true, stacked: false, smooth: false, axisMin: 0, axisMax: 6, numberFormat: "0.0", fontSize: 17}});
    const big = text([para([run("\u2248 1/4", {font: "heading", size: 110, color: "accent1"})]),
      para([run("of the carbon we emit each year ends up in the sea.", {size: 24})], {lineHeight: 1.3, spaceAfter: 16}),
      para([run("Rounded figures for a recent decade, about 11 billion tonnes in all.", {size: 15, color: "muted"})], {lineHeight: 1.3})],
    {x: 870, y: 210, w: 346, h: 380});
    const s = slide(layout("Title Only"), {
      fill: {title: heading("Where our carbon goes each year")},
      elements: [budget, big],
      notes: "Of roughly eleven billion tonnes of carbon emitted each year, about half stays in the atmosphere. Land plants take up about three, and the ocean about three — roughly a quarter of the total.",
      transition: {effect: "fade", duration: 0.8},
    });
    s.animations = [anim(budget, "entrance", "wipe", {trigger: "with", direction: "left", duration: 1.2}), anim(big, "entrance", "zoom", {trigger: "click", duration: 0.6})];
    slides.push(s);
  }

  // 10 — who makes the oxygen (donut)
  {
    const makers = chart("donut", {categories: ["Diatoms", "Cyanobacteria", "Coccolithophores", "Dinoflagellates", "Others"],
      series: [{name: "Share of marine oxygen", values: [40, 30, 12, 10, 8]}]},
    {x: M, y: 172, w: 600, h: 480, name: "Oxygen makers chart",
      options: {title: "", legend: "right", labels: true, gridlines: false, stacked: false, smooth: false, axisMin: null, axisMax: null, numberFormat: "", fontSize: 17}});
    const hole = box("ellipse", {x: 282 - 96, y: 411 - 96, w: 192, h: 192}, "background", {name: "Donut label",
      text: text([para([run("O\u2082", {font: "heading", size: 40, color: "accent1"})]), para([run("by group", {size: 15, color: "muted"})])], {x: 0, y: 0, w: 1, h: 1}, {align: "center", vAlign: "middle"}).text});
    const facts = [["Diatoms", "accent1", "Single cells in shells of glass, the workhorses of cold, rich water."],
      ["Cyanobacteria", "accent2", "The smallest and most numerous; they rule warm, nutrient-poor seas."],
      ["Coccolithophores", "accent3", "Armoured in chalk plates; their blooms turn the sea milky turquoise."]];
    const factBoxes = facts.map(([name, color, line], i) => text([para([run(name, {font: "heading", size: 26, color})]), para([run(line, {size: 17, color: "muted"})], {lineHeight: 1.35})],
      {x: 760, y: 200 + i * 140, w: 456, h: 120}));
    const s = slide(layout("Title Only"), {
      fill: {title: heading("Who makes the ocean\u2019s oxygen")},
      elements: [makers, hole, ...factBoxes],
      notes: "Rough shares of marine oxygen production by group, illustrative. Diatoms lead in cold, nutrient-rich water; tiny cyanobacteria such as Prochlorococcus dominate the warm open ocean.",
      transition: {effect: "fade", duration: 0.8},
    });
    s.animations = [anim(makers, "entrance", "grow-turn", {trigger: "with", duration: 1.0}), anim(hole, "entrance", "fade", {trigger: "with", duration: 1.0}), ...factBoxes.map(f => anim(f, "entrance", "float-in", {trigger: "click", direction: "down", duration: 0.5}))];
    slides.push(s);
  }

  // 11 — comparison table
  {
    const compare = table([["", "Phytoplankton", "Land forests"],
      ["Share of plant biomass on Earth", "under 1%", "about 80%"],
      ["Share of global photosynthesis", "about 45%", "about 55%"],
      ["Typical lifespan", "a few days", "decades to centuries"],
      ["Where fixed carbon ends up", "deep water and sediment", "wood and soil"],
      ["How warming hurts", "less mixing, fewer nutrients", "drought, fire, pests"]],
    {x: M, y: 250, w: W - 2 * M, h: 390, name: "Comparison table", style: {preset: "soft", header: true, banded: true, firstCol: true, accent: "accent1", border: "accent1/20"}});
    compare.cols = [400, 376, 376];
    for (const row of compare.rows) for (const cell of row.cells) { cell.text.defaults.size = 20; cell.text.padding = [8, 18, 8, 18]; }
    const marks = [icon("bacteria-outline", {x: M + 400 + 376 / 2 - 22, y: 186, w: 44, h: 44}, "accent1"), icon("pine-tree", {x: M + 776 + 376 / 2 - 22, y: 186, w: 44, h: 44}, "accent3")];
    const s = slide(layout("Title Only"), {
      fill: {title: heading("Tiny lungs, giant lungs")},
      elements: [...marks, compare],
      notes: "The striking row is the first one: phytoplankton are less than one percent of the planet's plant biomass, yet do close to half of all photosynthesis. They live for days, so the ocean's forest regrows every week.",
      transition: {effect: "fade", duration: 0.8},
    });
    s.animations = [anim(compare, "entrance", "fade", {trigger: "with", duration: 0.6}), ...marks.map(m => anim(m, "entrance", "bounce", {trigger: "after", duration: 0.6}))];
    slides.push(s);
  }

  // 12 — warming: paragraph build on the left, a stratification sketch with an exit on the right
  {
    const dx = 700, dy = 186, dw = 516, dh = 460;
    const warm = box("rect", {x: dx, y: dy, w: dw, h: 150}, linear(180, ["accent2/70", "accent4/45"]), {name: "Warm layer"});
    const cold = box("rect", {x: dx, y: dy + 150, w: dw, h: dh - 150}, linear(180, ["accent1", "accent6"]), {name: "Cold layer"});
    const frame = box("rect", {x: dx, y: dy, w: dw, h: dh}, {type: "none"}, {stroke: stroke("accent6/30", 2)});
    const warmLabel = text("warm, light surface water", {x: dx + 24, y: dy + 20, w: 300, h: 26}, {size: 17, b: true, color: "text"});
    const coldLabel = text("cold, nutrient-rich deep water", {x: dx + 24, y: dy + dh - 50, w: 320, h: 26}, {size: 17, b: true, color: "#ffffff"});
    const thermo = icon("thermometer-high", {x: dx + dw - 70, y: dy + 20, w: 44, h: 44}, "accent2");
    const nutrients = box("arrowUp", {x: dx + 210, y: dy + 120, w: 96, h: 250}, linear(180, ["accent3/40", "accent3"]), {name: "Nutrients rising"});
    const nutrientLabel = text("nutrients mixing up", {x: dx + 320, y: dy + 250, w: 180, h: 24}, {size: 16, b: true, color: "#ffffff"});
    const barrier = box("rect", {x: dx, y: dy + 146, w: dw, h: 8}, "accent2", {name: "Thermocline"});
    const blocked = box("mathMultiply", {x: dx + 222, y: dy + 112, w: 72, h: 72}, "accent2", {name: "Blocked"});
    const s = slide(layout("Two Content"), {
      fill: {title: heading("A warmer ocean breathes shallower"),
        body: {paragraphs: [para("Warm water holds less dissolved oxygen.", {spaceAfter: 16}), para("A warm surface layer floats on the cold deep water, like oil on vinegar.", {spaceAfter: 16}),
          para("Less mixing lifts fewer nutrients into the sunlit zone.", {spaceAfter: 16}), para("Fewer nutrients, smaller blooms: less oxygen made and less carbon pumped down.")],
        w: 580, text: {defaults: {size: 26}}}},
      elements: [cold, warm, frame, nutrients, nutrientLabel, warmLabel, coldLabel, thermo, barrier, blocked],
      notes: "Climate change hits both halves of the breath. The surface warms and becomes a lid over the cold water below. Nutrients stay trapped at depth, blooms shrink — click to watch the mixing stop.",
      transition: {effect: "wipe", duration: 0.9, direction: "right"},
    });
    const body = s.elements.find(el => el.placeholder === "body");
    s.animations = [anim(body, "entrance", "fade", {trigger: "click", byParagraph: true, duration: 0.5}),
      anim(barrier, "entrance", "wipe", {trigger: "click", direction: "left", duration: 0.8}),
      anim(nutrients, "exit", "sink", {trigger: "after", duration: 0.9}), anim(nutrientLabel, "exit", "fade", {trigger: "with", duration: 0.6}),
      anim(blocked, "entrance", "zoom", {trigger: "after", duration: 0.4}), anim(blocked, "emphasis", "teeter", {trigger: "after", duration: 0.8})];
    slides.push(s);
  }

  // 13 — takeaways
  {
    const items = [["leaf", "accent3", "Tiny algae make about half the oxygen we breathe."], ["arrow-down-circle-outline", "accent1", "Sinking life carries carbon to the deep sea."],
      ["thermometer-alert", "accent2", "Warming weakens both halves of the breath."]];
    const cards = items.map(([iconName, color, line], i) => {
      const x = M + i * 392;
      return [box("roundRect", {x, y: 196, w: 360, h: 330}, "surface", {...CARD, adj: 0.08}), box("ellipse", {x: x + 32, y: 232, w: 80, h: 80}, `${color}/15`),
        icon(iconName, {x: x + 52, y: 252, w: 40, h: 40}, color), text(`0${i + 1}`, {x: x + 236, y: 226, w: 96, h: 60}, {font: "heading", size: 48, color: `${color}/40`, align: "right"}),
        text(line, {x: x + 32, y: 346, w: 296, h: 150}, {font: "heading", size: 31, lineHeight: 1.18})];
    });
    const closing = text("Next time you are at the shore, take a deep breath \u2014 and thank a diatom.", {x: M, y: 574, w: W - 2 * M, h: 40}, {size: 24, i: true, color: "accent1", align: "center"});
    const s = slide(layout("Title Only"), {
      fill: {title: heading("Three things to remember")},
      elements: [...cards.flat(), closing],
      notes: "Three takeaways. Half our oxygen comes from the sea. The ocean stores carbon by letting life sink. And warming makes the ocean breathe shallower. Thank you — questions welcome.",
      transition: {effect: "wipe", duration: 0.9, direction: "right"},
    });
    s.animations = cards.map((parts, i) => anim(parts[0], "entrance", "rise", {trigger: i === 0 ? "with" : "after", duration: 0.5}))
      .flatMap((a, i) => [a, ...cards[i].slice(1).map(p => anim(p, "entrance", "fade", {trigger: "with", duration: 0.5}))]);
    s.animations.push(anim(closing, "entrance", "fade", {trigger: "click", duration: 0.8}));
    slides.push(s);
  }

  deck.slides = slides;
  return deck;
}
