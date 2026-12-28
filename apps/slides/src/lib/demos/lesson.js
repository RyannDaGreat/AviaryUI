/**
 * Demo deck: "Reading the night sky", a lesson with a quiz, in a chalkboard style (handwritten headings, chalk colours,
 * a wooden frame on the master). Moon phases drawn from discs, half discs and ellipses, an orbit diagram, a star map
 * with connectors, a table and a column chart, three quiz slides whose answers are revealed by click animations, cube
 * and push transitions, notes on every slide.
 */
import {demoDeck, slide, text, box, icon, anim, radial, stroke, para, run, table, chart, connector, W, H} from "./kit.js";
import {scatter} from "../model/masters.js";

const COLORS = {background: "#1f3a33", surface: "#28473f", text: "#f2f0e6", muted: "#b5c2b6",
  accent1: "#ffd166", accent2: "#ef8fa0", accent3: "#8fd3f4", accent4: "#a8e6a1", accent5: "#c8a2ff", accent6: "#ffad7a"};
const FONTS = {heading: "Caveat", body: "Poppins"};
const M = 64;  // slide margin, slide units
const NIGHT = "#10221d";  // the unlit part of the Moon: darker than the board
const CHALK = stroke("text/80", 2.5);  // a chalk line
const WOOD = "#7a5534";  // the board's frame and tray

/** Pure function. A title placeholder's content in the handwritten face. @example heading("Hi").text.defaults.size // 60 */
const heading = line => ({paragraphs: line, text: {defaults: {size: 60, b: true}}});

/**
 * Near-pure function (new ids). The Moon at a phase, as seen from the northern hemisphere: a dark disc, the lit half
 * (right while waxing, left while waning) and a middle ellipse that is dark for a crescent and lit for a gibbous moon.
 *
 * @param {number} cx - centre x
 * @param {number} cy - centre y
 * @param {number} r - radius
 * @param {number} phase - 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter
 * @returns {object[]} shapes, back to front
 */
function moon(cx, cy, r, phase) {
  const disc = box("ellipse", {x: cx - r, y: cy - r, w: 2 * r, h: 2 * r}, NIGHT, {stroke: stroke("text/50", 2), name: "Moon"});
  const lit = "text";
  if (phase === 0) return [disc];
  if (phase === 0.5) return [disc, box("ellipse", {x: cx - r, y: cy - r, w: 2 * r, h: 2 * r}, lit, {name: "Full moon"})];
  const waxing = phase < 0.5;
  const half = box("pie", {x: cx - r, y: cy - r, w: 2 * r, h: 2 * r}, lit, {adj: 0.5, rot: waxing ? -90 : 90, name: "Lit half"});
  const bulge = Math.abs(Math.cos(2 * Math.PI * phase)) * r;  // half-width of the terminator ellipse
  const gibbous = Math.abs(phase - 0.5) < 0.25;
  const middle = box("ellipse", {x: cx - bulge, y: cy - r, w: 2 * bulge, h: 2 * r}, gibbous ? lit : NIGHT, {name: gibbous ? "Gibbous" : "Crescent"});
  return [disc, half, middle];
}

const PHASES = [["New moon", 0], ["Waxing crescent", 0.125], ["First quarter", 0.25], ["Waxing gibbous", 0.375], ["Full moon", 0.5], ["Waning gibbous", 0.625], ["Last quarter", 0.75], ["Waning crescent", 0.875]];

/**
 * Near-pure function (new ids). A quiz slide: the question as the title, four answer cards in a grid, and on click a
 * tick on the right answer, crosses on the others and a one-line explanation.
 *
 * @param {object} layout - the Title Only layout
 * @param {number} n - question number
 * @param {string} question
 * @param {string[]} options - four answers
 * @param {number} right - index of the right answer
 * @param {string} why - the explanation shown with the answer
 * @param {string} notes
 * @param {object[]} [art] - a picture beside the question
 * @returns {object}
 */
function quiz(layout, n, question, options, right, why, notes, art = []) {
  const cw = 560, ch = 104, gap = 32, x0 = M, y0 = 300;
  const cards = options.map((option, i) => {
    const x = x0 + (i % 2) * (cw + gap), y = y0 + Math.floor(i / 2) * (ch + gap);
    const cardBox = box("roundRect", {x, y, w: cw, h: ch}, "surface", {adj: 0.2, stroke: stroke("text/35", 2, "dash"), name: `Answer ${"ABCD"[i]}`,
      text: text([para([run(`${"ABCD"[i]}   `, {font: "heading", size: 40, b: true, color: "accent1"}), run(option, {size: 24})])], {x: 0, y: 0, w: 1, h: 1}, {vAlign: "middle", padding: [0, 80, 0, 28]}).text});
    const mark = icon(i === right ? "check-bold" : "close-thick", {x: x + cw - 72, y: y + ch / 2 - 24, w: 48, h: 48}, i === right ? "accent4" : "accent2");
    return {cardBox, mark};
  });
  const tag = text(`Quiz \u00B7 question ${n} of 3`, {x: M, y: 64, w: 400, h: 28}, {size: 16, b: true, color: "accent1", spacing: 3, caps: true});
  const answer = text([para([run("Why: ", {b: true, color: "accent4"}), run(why)])], {x: M, y: 590, w: W - 2 * M, h: 70}, {size: 21, lineHeight: 1.35});
  const s = slide(layout, {
    fill: {title: {paragraphs: question, x: M, y: 96, w: art.length ? 780 : W - 2 * M, h: 180, text: {vAlign: "top", defaults: {size: 52, b: true}}}},
    elements: [tag, ...art, ...cards.flatMap(c => [c.cardBox, c.mark]), answer],
    notes,
    transition: {effect: "cube", duration: 1.0, direction: "right"},
  });
  s.animations = [
    ...cards.map((c, i) => anim(c.cardBox, "entrance", "float-in", {trigger: i === 0 ? "with" : "after", direction: "down", duration: 0.35})),
    ...cards.map((c, i) => anim(c.mark, "entrance", "zoom", {trigger: i === 0 ? "click" : "with", duration: 0.4})),
    anim(cards[right].cardBox, "emphasis", "pulse", {trigger: "with", duration: 0.8, repeat: 2}),
    anim(answer, "entrance", "fade", {trigger: "after", duration: 0.6}),
  ];
  return s;
}

/**
 * Query (builds new ids). The night sky lesson deck.
 *
 * @returns {Promise<object>}
 */
export async function build() {
  const dust = [[220, 160, 380], [900, 520, 460], [640, 120, 300]].map(([cx, cy, r]) => box("ellipse", {x: cx - r, y: cy - r * 0.5, w: 2 * r, h: r}, radial("#ffffff/5")));
  const frame = [box("rect", {x: 0, y: 0, w: W, h: H}, {type: "none"}, {stroke: stroke(WOOD, 28), name: "Frame"}),
    box("rect", {x: 14, y: 14, w: W - 28, h: H - 28}, {type: "none"}, {stroke: stroke("#000000/35", 2), name: "Frame edge"})];
  const tray = [box("rect", {x: 0, y: H - 22, w: W, h: 22}, WOOD, {name: "Chalk tray"}), box("roundRect", {x: 980, y: H - 34, w: 70, h: 14}, "text", {adj: 1, rot: -4}),
    box("roundRect", {x: 1070, y: H - 32, w: 46, h: 12}, "accent1", {adj: 1, rot: 3})];
  const {deck, layout} = demoDeck({title: "Reading the night sky", themeId: "nebula", name: "Chalkboard", colors: COLORS, fonts: FONTS,
    masterArt: [...dust, ...frame, ...tray]});
  const slides = [];

  // 1 — title
  {
    const sky = scatter(40, 5, {x: 60, y: 50, w: W - 120, h: 230}).map(p => box(p.t > 0.8 ? "star4" : "ellipse", {x: p.x, y: p.y, w: 4 + p.t * 12, h: 4 + p.t * 12}, `text/${Math.round(40 + p.t * 60)}`, {adj: 0.25}));
    const crescent = box("moon", {x: 1010, y: 90, w: 90, h: 150}, "accent1", {adj: 0.45, rot: 20, name: "Crescent"});
    const hills = [box("wave", {x: 28, y: 560, w: W - 56, h: 140}, "text/7", {flipH: true, name: "Far hills"}), box("wave", {x: 28, y: 610, w: W - 56, h: 90}, "text/12", {name: "Near hills"})];
    const scope = icon("telescope", {x: 170, y: 440, w: 150, h: 150}, "text/85");
    const s = slide(layout("Title"), {
      fill: {title: {paragraphs: "Reading the night sky", y: 230, h: 170, text: {defaults: {size: 120}}}, subtitle: "A first lesson for stargazers \u00B7 about 30 minutes"},
      under: hills,
      elements: [...sky, crescent, scope],
      notes: "Welcome! Tonight we learn three things you can use the very next clear night: why the Moon changes shape, how to find the North Star, and how far away the lights in the sky really are. There's a short quiz at the end.",
      transition: {effect: "fade", duration: 1.0},
    });
    const [t, sub] = s.elements.filter(el => el.placeholder);
    s.animations = [anim(crescent, "entrance", "fade", {trigger: "with", duration: 1.0}), anim(t, "entrance", "wipe", {trigger: "with", direction: "left", duration: 1.2}),
      anim(scope, "entrance", "rise", {trigger: "with", delay: 0.4, duration: 1.0}),
      anim(sub, "entrance", "fade", {trigger: "after", duration: 0.6}), anim(crescent, "emphasis", "teeter", {trigger: "after", duration: 1.0})];
    slides.push(s);
  }

  // 2 — objectives
  {
    const s = slide(layout("Title and Content"), {
      fill: {title: heading("Today you will learn to\u2026"),
        body: {paragraphs: [para("Explain why the Moon changes shape over a month", {list: "number", spaceAfter: 22}),
          para("Find the North Star from the Big Dipper", {list: "number", spaceAfter: 22}), para("Compare how long light takes to reach us", {list: "number", spaceAfter: 22}),
          para("Prove it in a three-question quiz", {list: "number"})], w: 760, text: {defaults: {size: 30}}}},
      elements: [icon("telescope", {x: 900, y: 250, w: 260, h: 260}, "text/80"), ...moon(1150, 230, 34, 0.25), box("star4", {x: 920, y: 210, w: 30, h: 30}, "accent1", {adj: 0.3}),
        box("star4", {x: 1040, y: 160, w: 20, h: 20}, "text/80", {adj: 0.3}), text("tonight!", {x: 930, y: 540, w: 220, h: 60}, {font: "heading", size: 48, b: true, color: "accent1", align: "center"})],
      notes: "Read the four goals aloud. Ask who has already seen the Moon in daytime — it is a good hook for the next slide.",
      transition: {effect: "push", duration: 0.8, direction: "right"},
    });
    s.animations = [anim(s.elements.find(el => el.placeholder === "body"), "entrance", "float-in", {trigger: "click", byParagraph: true, direction: "down", duration: 0.5})];
    slides.push(s);
  }

  // 3 — the orbit diagram
  {
    const sun = box("sun", {x: 50, y: 300, w: 130, h: 130}, "accent1", {name: "Sun"});
    const rays = [330, 365, 400].map(y => connector({x: 200, y}, {x: 330, y}, {stroke: stroke("accent1/70", 2.5, "dash"), tailEnd: "triangle"}));
    const rayLabel = text("sunlight", {x: 190, y: 418, w: 160, h: 30}, {font: "heading", size: 28, color: "accent1"});
    const ex = 800, ey = 385, orbitR = 160;
    const orbit = box("ellipse", {x: ex - orbitR, y: ey - orbitR, w: 2 * orbitR, h: 2 * orbitR}, {type: "none"}, {stroke: stroke("text/35", 2, "dash"), name: "Orbit"});
    const earth = icon("earth", {x: ex - 36, y: ey - 36, w: 72, h: 72}, "accent3");
    const positions = PHASES.map(([name, phase], i) => {
      const a = Math.PI + 2 * Math.PI * phase;  // new moon between the Earth and the Sun (left); the Moon goes round anticlockwise as seen from above the north pole
      const mx = ex + orbitR * Math.cos(a), my = ey - orbitR * Math.sin(a);
      const lit = moon(mx, my, 22, 0).concat(box("pie", {x: mx - 22, y: my - 22, w: 44, h: 44}, "text", {adj: 0.5, rot: 90, name: "Sunlit half"}));
      const seen = moon(ex + (orbitR + 82) * Math.cos(a), ey - (orbitR + 82) * Math.sin(a), 26, phase);
      return {lit, seen, name};
    });
    const legend = text([para([run("inner ring: ", {b: true}), run("the Moon from space, always half lit")]), para([run("outer ring: ", {b: true}), run("what we see from Earth")])],
      {x: M, y: 560, w: 420, h: 80}, {size: 17, color: "muted", lineHeight: 1.4});
    const s = slide(layout("Title Only"), {
      fill: {title: heading("Why the Moon changes shape")},
      elements: [sun, ...rays, rayLabel, orbit, earth, ...positions.flatMap(p => [...p.lit, ...p.seen]), legend],
      notes: "The Sun always lights half of the Moon. As the Moon goes round the Earth, we see more or less of that lit half. Between us and the Sun: new moon. Opposite the Sun: full moon. Click to add the view from Earth.",
      transition: {effect: "push", duration: 0.8, direction: "right"},
    });
    s.animations = [anim(orbit, "entrance", "zoom", {trigger: "with", duration: 0.6}),
      ...positions.flatMap(p => p.lit.map((el, k) => anim(el, "entrance", "fade", {trigger: k === 0 ? "after" : "with", duration: 0.25}))),
      ...positions.flatMap((p, i) => p.seen.map((el, k) => anim(el, "entrance", "zoom", {trigger: i === 0 && k === 0 ? "click" : k === 0 ? "after" : "with", duration: 0.25}))),
      anim(legend, "entrance", "fade", {trigger: "after", duration: 0.5})];
    slides.push(s);
  }

  // 4 — the phases in a row
  {
    const step = (W - 2 * M) / PHASES.length;
    const row = PHASES.map(([name, phase], i) => {
      const cx = M + step * (i + 0.5);
      return [...moon(cx, 330, 52, phase), text(name.replace(" ", "\n"), {x: cx - step / 2, y: 400, w: step, h: 70}, {font: "heading", size: 30, align: "center", lineHeight: 1})];
    });
    const arrow = connector({x: M + 40, y: 520}, {x: W - M - 40, y: 520}, {stroke: stroke("accent1/80", 3), tailEnd: "triangle"});
    const days = text("about 29\u00BD days from one new moon to the next", {x: 0, y: 536, w: W, h: 40}, {font: "heading", size: 34, color: "accent1", align: "center"});
    const s = slide(layout("Title Only"), {
      fill: {title: heading("The phases, in order")},
      elements: [...row.flat(), arrow, days],
      notes: "Waxing means growing, waning means shrinking. A trick: if the lit side is on the right, it is waxing — at least for us in the northern hemisphere.",
      transition: {effect: "push", duration: 0.8, direction: "right"},
    });
    s.animations = [...row.flatMap((parts, i) => parts.map((el, k) => anim(el, "entrance", "fade", {trigger: i === 0 && k === 0 ? "with" : k === 0 ? "after" : "with", duration: 0.3}))),
      anim(arrow, "entrance", "wipe", {trigger: "after", direction: "left", duration: 0.8}), anim(days, "entrance", "fade", {trigger: "with", duration: 0.8})];
    slides.push(s);
  }

  // 5 — find the North Star
  {
    const big = [["Alkaid", 150, 490, 7], ["Mizar", 240, 458, 8], ["Alioth", 320, 470, 8], ["Megrez", 410, 500, 6], ["Phecda", 390, 590, 7], ["Merak", 520, 618, 8], ["Dubhe", 570, 530, 9]];
    const star = ([name, x, y, r], color = "text") => box("star4", {x: x - r * 1.6, y: y - r * 1.6, w: r * 3.2, h: r * 3.2}, color, {adj: 0.3, name});
    const stars = big.map(s => star(s));
    const at = name => { const [, x, y] = big.find(s => s[0] === name); return {x, y}; };
    const line = (a, b) => connector(a, b, {stroke: stroke("text/55", 2), tailEnd: "none"});
    const lines = [["Alkaid", "Mizar"], ["Mizar", "Alioth"], ["Alioth", "Megrez"], ["Megrez", "Dubhe"], ["Dubhe", "Merak"], ["Merak", "Phecda"], ["Phecda", "Megrez"]].map(([a, b]) => line(at(a), at(b)));
    const merak = at("Merak"), dubhe = at("Dubhe");
    const POINTER_REACH = 4.4;  // Polaris lies about five pointer-gaps beyond Dubhe; 4.4 keeps it on the slide in this drawing
    const polaris = {x: dubhe.x + (dubhe.x - merak.x) * POINTER_REACH, y: dubhe.y + (dubhe.y - merak.y) * POINTER_REACH};
    const pointer = connector({x: dubhe.x + 14, y: dubhe.y - 20}, {x: polaris.x - 12, y: polaris.y + 18}, {stroke: stroke("accent1", 3, "dash"), tailEnd: "triangle", name: "Pointer line"});
    const north = star(["Polaris", polaris.x, polaris.y, 12], "accent1");
    const little = [[polaris.x + 60, polaris.y + 40], [polaris.x + 100, polaris.y + 100], [polaris.x + 160, polaris.y + 130], [polaris.x + 215, polaris.y + 115], [polaris.x + 240, polaris.y + 180], [polaris.x + 180, polaris.y + 195]];
    const littleStars = little.map(([x, y], i) => star([`Little Dipper ${i + 1}`, x, y, 5], "text/80"));
    const chain = [[polaris.x, polaris.y], ...little];
    const littleLines = chain.slice(1).map(([x, y], i) => line({x: chain[i][0], y: chain[i][1]}, {x, y}));
    littleLines.push(line({x: little[5][0], y: little[5][1]}, {x: little[2][0], y: little[2][1]}));
    const labels = [text("Big Dipper", {x: 150, y: 380, w: 260, h: 44}, {font: "heading", size: 36, color: "muted"}),
      text("the two pointer stars", {x: 600, y: 590, w: 260, h: 34}, {font: "heading", size: 28, color: "accent1"}),
      text([para([run("Polaris", {font: "heading", size: 44, b: true, color: "accent1"})]), para([run("the North Star", {size: 18, color: "muted"})])], {x: polaris.x - 250, y: polaris.y - 30, w: 220, h: 90}, {align: "right"})];
    const s = slide(layout("Title Only"), {
      fill: {title: heading("Find the North Star")},
      elements: [...lines, ...stars, ...littleLines, ...littleStars, pointer, north, ...labels],
      notes: "Find the Big Dipper first — seven bright stars shaped like a saucepan. The two stars at the end of the pan are the pointers. Follow them about five times their distance and you reach Polaris, which barely moves all night.",
      transition: {effect: "push", duration: 0.8, direction: "right"},
    });
    s.animations = [...stars.map((st, i) => anim(st, "entrance", "zoom", {trigger: i === 0 ? "with" : "after", duration: 0.2})),
      ...lines.map((l, i) => anim(l, "entrance", "fade", {trigger: i === 0 ? "after" : "with", duration: 0.5})), anim(labels[0], "entrance", "fade", {trigger: "with", duration: 0.5}),
      anim(labels[1], "entrance", "fade", {trigger: "click", duration: 0.4}), anim(pointer, "entrance", "wipe", {trigger: "after", direction: "left", duration: 1.0}),
      anim(north, "entrance", "zoom", {trigger: "after", duration: 0.4}), anim(labels[2], "entrance", "fade", {trigger: "with", duration: 0.5}),
      anim(north, "emphasis", "pulse", {trigger: "after", duration: 0.8, repeat: 3}),
      ...littleStars.map((st, i) => anim(st, "entrance", "fade", {trigger: i === 0 ? "click" : "with", duration: 0.6})),
      ...littleLines.map(l => anim(l, "entrance", "fade", {trigger: "with", duration: 0.6}))];
    slides.push(s);
  }

  // 6 — how far is far: a table
  {
    const far = table([["Object", "Light takes about\u2026", "So we see it as it was"], ["The Moon", "1.3 seconds", "a moment ago"], ["The Sun", "8.3 minutes", "before you made a cup of tea"],
      ["Polaris", "about 430 years", "when telescopes were new"], ["The Andromeda Galaxy", "2.5 million years", "before the first humans"]],
    {x: M, y: 190, w: W - 2 * M, h: 360, name: "Light travel table", style: {preset: "minimal", header: true, banded: false, firstCol: true, accent: "accent1", border: "text/30"}});
    far.cols = [360, 330, 462];
    for (const [r, row] of far.rows.entries()) for (const cell of row.cells) { cell.text.defaults.size = r === 0 ? 20 : 26; cell.text.padding = [8, 16, 8, 16]; }
    const note = text("Looking out into space is looking back in time.", {x: 0, y: 586, w: W, h: 50}, {font: "heading", size: 40, color: "accent1", align: "center"});
    const s = slide(layout("Title Only"), {
      fill: {title: heading("How far is far?")},
      elements: [far, note],
      notes: "Light is the fastest thing there is, and it still takes time. The light from Polaris you see tonight left it about 430 years ago. Andromeda is the most distant thing you can see without a telescope.",
      transition: {effect: "push", duration: 0.8, direction: "right"},
    });
    s.animations = [anim(far, "entrance", "wipe", {trigger: "with", direction: "up", duration: 1.0}), anim(note, "entrance", "zoom", {trigger: "click", duration: 0.6})];
    slides.push(s);
  }

  // 7 — dark skies: a column chart
  {
    const sky = chart("column", {categories: ["City centre", "Suburb", "Countryside", "Dark-sky park"], series: [{name: "Stars you can see on a clear night", values: [40, 300, 2000, 4500], color: "accent3"}]},
      {x: M, y: 180, w: 760, h: 450, name: "Visible stars chart",
        options: {title: "", legend: "bottom", labels: true, gridlines: false, stacked: false, smooth: false, axisMin: 0, axisMax: 5000, numberFormat: "0", fontSize: 18}});
    const tip = text([para([run("Stargazing tips", {font: "heading", size: 40, b: true, color: "accent1"})], {spaceAfter: 10}),
      para("Get away from streetlights", {list: "bullet", spaceAfter: 10}), para("Give your eyes 20 minutes to adapt", {list: "bullet", spaceAfter: 10}),
      para("Use a red torch, not a white one", {list: "bullet", spaceAfter: 10}), para("Pick a night with no Moon", {list: "bullet"})], {x: 870, y: 200, w: 350, h: 380}, {size: 21, lineHeight: 1.3});
    const s = slide(layout("Title Only"), {
      fill: {title: heading("Darker sky, more stars")},
      elements: [sky, tip],
      notes: "Rough numbers for a clear, moonless night. In a city centre you might see forty stars; in a dark-sky park, thousands, and the Milky Way. Light pollution is the biggest thing between us and the stars.",
      transition: {effect: "push", duration: 0.8, direction: "right"},
    });
    s.animations = [anim(sky, "entrance", "wipe", {trigger: "with", direction: "down", duration: 1.2}), anim(tip, "entrance", "fade", {trigger: "after", byParagraph: true, duration: 0.4})];
    slides.push(s);
  }

  // 8–10 — the quiz
  const phaseArt = [...moon(1040, 190, 54, 0.5), text("?", {x: 1110, y: 120, w: 100, h: 120}, {font: "heading", size: 110, b: true, color: "accent1"})];
  slides.push(quiz(layout("Title Only"), 1, "Which phase comes right after the full moon?", ["Waxing gibbous", "Waning gibbous", "New moon", "First quarter"], 1,
    "after full, the lit part shrinks \u2014 it wanes \u2014 while it is still more than half lit.",
    "Give the class ten seconds. Then click to reveal. Waning gibbous: after full the Moon starts shrinking, and it is still more than half lit.", phaseArt));
  slides.push(quiz(layout("Title Only"), 2, "Follow the two pointer stars of the Big Dipper. Which star do you reach?", ["Sirius", "Vega", "Polaris", "Betelgeuse"], 2,
    "the pointers, Merak and Dubhe, line up with Polaris, the North Star.",
    "The pointers lead to Polaris. Sirius is the brightest star in the night sky, but it is in a different part of the sky altogether."));
  slides.push(quiz(layout("Title Only"), 3, "About how long does sunlight take to reach the Earth?", ["8 seconds", "8 minutes", "8 hours", "8 days"], 1,
    "the Sun is about 150 million km away, and light covers 300,000 km every second.",
    "Eight minutes and about twenty seconds. If the Sun switched off, we would not know for eight minutes.", [box("sun", {x: 1060, y: 110, w: 140, h: 140}, "accent1", {name: "Sun"})]));

  // 11 — homework
  {
    const tasks = [["Find the Big Dipper", "Look north after dark."], ["Follow the pointers to Polaris", "Five pointer-gaps beyond Dubhe."], ["Sketch tonight\u2019s Moon", "Which phase is it? Waxing or waning?"]];
    const rows = tasks.map(([task, hint], i) => {
      const y = 210 + i * 120;
      return [box("roundRect", {x: M, y, w: 56, h: 56}, {type: "none"}, {adj: 0.25, stroke: CHALK}),
        text([para([run(task, {font: "heading", size: 42, b: true})]), para([run(hint, {size: 19, color: "muted"})])], {x: M + 88, y: y - 10, w: 700, h: 100})];
    });
    const sky = box("moon", {x: 1000, y: 230, w: 120, h: 200}, "accent1", {adj: 0.45, rot: 20, name: "Crescent"});
    const bye = text("Clear skies!", {x: 900, y: 470, w: 320, h: 80}, {font: "heading", size: 64, b: true, color: "accent1", align: "center"});
    const s = slide(layout("Title Only"), {
      fill: {title: heading("Homework for tonight")},
      elements: [...rows.flat(), sky, bye],
      notes: "Three small tasks for the next clear night. Bring your Moon sketches next time and we will put them in order on the board. Clear skies!",
      transition: {effect: "push", duration: 0.8, direction: "right"},
    });
    s.animations = [...rows.flatMap((parts, i) => parts.map((el, k) => anim(el, "entrance", "fade", {trigger: k === 0 ? (i === 0 ? "with" : "after") : "with", duration: 0.4}))),
      anim(sky, "entrance", "fade", {trigger: "after", duration: 0.8}), anim(bye, "entrance", "zoom", {trigger: "after", duration: 0.5})];
    slides.push(s);
  }

  deck.slides = slides;
  return deck;
}
