/**
 * Demo deck: "Solstice", the launch of a fictional desk lamp that follows the sun. Keynote style: near-black stage,
 * amber light, a ring lamp drawn from shapes and gradients, morph and push transitions, staged entrances, a line chart,
 * a stacked column chart, a specs table, pricing tiers, a connector timeline and notes on every slide.
 */
import {demoDeck, slide, text, box, icon, anim, link, solid, linear, radial, stroke, shadow, para, run, table, chart, connector, W, H} from "./kit.js";
import {group} from "../model/deck.js";

const COLORS = {background: "#0b0b10", surface: "#17161f", text: "#f6f3ec", muted: "#8f8b9c",
  accent1: "#ffb547", accent2: "#ff6a3d", accent3: "#8b7bff", accent4: "#46d2c4", accent5: "#ff5c8a", accent6: "#a5e063"};
const FONTS = {heading: "Space Grotesk", body: "Inter"};
const M = 64;  // slide margin, slide units (matches the master layouts)
const SUN = linear(180, ["#fff0c8", "accent1", "accent2"]);  // the sun and the ring: white-hot to amber to sunset orange

/**
 * Near-pure function (new ids). The Solstice lamp: a glowing ring on a slim stem and a round base, with its light pool.
 * Parts are named so a morph transition carries each one to its place on the next slide.
 *
 * @param {number} cx - ring centre x
 * @param {number} cy - ring centre y
 * @param {number} r - ring radius
 * @param {number} floor - y of the desk the base stands on
 * @returns {object[]} back to front
 */
function lamp(cx, cy, r, floor) {
  const RING = 0.11;  // ring thickness as a share of its radius: slim, like a halo
  const baseW = r * 1.3, baseH = r * 0.15;
  return [
    box("ellipse", {x: cx - r * 1.5, y: cy - r * 1.5, w: r * 3, h: r * 3}, radial("accent1/40"), {name: "lamp-glow"}),  // three radii: the glow stays on the slide
    box("ellipse", {x: cx - r * 1.9, y: floor - r * 0.28, w: r * 3.8, h: r * 0.56}, radial("accent1/30"), {name: "lamp-pool"}),
    box("roundRect", {x: cx - r * 0.03, y: cy + r, w: r * 0.06, h: floor - cy - r - baseH / 2}, linear(90, ["#4a4757", "#1c1b23"]), {adj: 1, name: "lamp-stem"}),
    box("ellipse", {x: cx - baseW / 2, y: floor - baseH, w: baseW, h: baseH}, linear(180, ["#55515f", "#16151c"]), {name: "lamp-base", shadow: shadow(24, 10, "#000000/60")}),
    box("donut", {x: cx - r, y: cy - r, w: 2 * r, h: 2 * r}, SUN, {adj: RING, name: "lamp-ring", shadow: shadow(60, 0, "accent1/70")}),
  ];
}

/**
 * Near-pure function (new id). The small caps label above a slide title.
 *
 * @param {string} label
 * @returns {object}
 */
function eyebrow(label) {
  return text(label, {x: M, y: 44, w: 800, h: 24}, {font: "body", size: 14, color: "accent1", b: true, spacing: 4, caps: true});
}

/** Pure function. A slide title placeholder's content: one line, left, 44 units, below the eyebrow. @example title("Specs").y // 70 */
const title = line => ({paragraphs: line, x: M, y: 70, w: W - 2 * M, h: 76, text: {vAlign: "top", defaults: {size: 44}}});

/**
 * Near-pure function (new ids). A pricing card: name, price, features, button. The featured card is taller, outlined in
 * amber and carries a badge.
 *
 * @returns {object} a group
 */
function priceCard(x, tier, price, note, features, featured) {
  const y = featured ? 196 : 220, h = featured ? 460 : 412, w = 340;
  const parts = [
    box("roundRect", {x, y, w, h}, featured ? linear(165, ["#2b2230", "surface"]) : solid("surface"), {adj: 0.07, stroke: featured ? stroke("accent1", 2) : stroke("text/10", 1),
      shadow: featured ? shadow(50, 18, "accent1/25") : null}),
    text(tier, {x: x + 32, y: y + 34, w: w - 64, h: 34}, {font: "heading", size: 24, b: true}),
    text([para([run(price, {size: 60, b: true, font: "heading"}), run(note, {size: 16, color: "muted"})])], {x: x + 32, y: y + 74, w: w - 64, h: 80}),
    box("rect", {x: x + 32, y: y + 164, w: w - 64, h: 1}, "text/15"),
    text(features.map(f => para([run(f)], {list: "bullet", bullet: "\u2713", bulletColor: "accent1", spaceAfter: 10})), {x: x + 32, y: y + 186, w: w - 64, h: 170}, {size: 18, color: "text/85"}),
    box("roundRect", {x: x + 32, y: y + h - 80, w: w - 64, h: 48}, featured ? solid("accent1") : {type: "none"}, {adj: 1, stroke: featured ? null : stroke("text/35", 1.5),
      text: {...text("Reserve", {x: 0, y: 0, w: 1, h: 1}, {size: 18, b: true, color: featured ? "background" : "text", align: "center", vAlign: "middle"}).text}}),
  ];
  if (featured) {
    parts.push(box("roundRect", {x: x + w / 2 - 80, y: y - 16, w: 160, h: 32}, "accent1", {adj: 1,
      text: text("MOST POPULAR", {x: 0, y: 0, w: 1, h: 1}, {size: 13, b: true, color: "background", align: "center", vAlign: "middle", spacing: 2}).text}));
  }
  return group(parts);
}

/**
 * Near-pure function (new ids). A feature card of the grid: icon on a tinted disc, a title and one line.
 *
 * @returns {object} a group
 */
function featureCard(x, y, w, h, iconName, color, heading, line) {
  return group([
    box("roundRect", {x, y, w, h}, "surface", {adj: 0.1, stroke: stroke("text/8", 1)}),
    box("ellipse", {x: x + 28, y: y + 28, w: 56, h: 56}, `${color}/16`),
    icon(iconName, {x: x + 42, y: y + 42, w: 28, h: 28}, color),
    text(heading, {x: x + 28, y: y + 100, w: w - 56, h: 30}, {font: "heading", size: 22, b: true}),
    text(line, {x: x + 28, y: y + 134, w: w - 56, h: 56}, {size: 16, color: "muted", lineHeight: 1.35}),
  ]);
}

/**
 * Near-pure function (new ids). One milestone of the timeline: a dot on the line, a stem and a label above or below.
 *
 * @returns {object} a group
 */
function milestone(x, lineY, date, heading, line, above, current) {
  const dot = box("ellipse", {x: x - 14, y: lineY - 14, w: 28, h: 28}, current ? "accent1" : "background", {stroke: stroke(current ? "accent1" : "text/60", 3),
    shadow: current ? shadow(30, 0, "accent1/90") : null});
  const labelY = above ? lineY - 190 : lineY + 70;
  const label = text([
    para([run(date, {color: current ? "accent1" : "muted", b: true, size: 14, spacing: 2, caps: true})], {spaceAfter: 6}),
    para([run(heading, {font: "heading", b: true, size: 22})], {spaceAfter: 4}),
    para([run(line, {color: "muted", size: 15})], {lineHeight: 1.3}),
  ], {x: x - 90, y: labelY, w: 180, h: 120}, {align: "center", vAlign: above ? "bottom" : "top"});
  const stem = link(dot, above ? 0 : 2, label, above ? 2 : 0, {stroke: stroke("text/30", 1.5), tailEnd: "none"});
  return group([stem, dot, label]);
}

/**
 * Query (builds new ids). The Solstice launch deck.
 *
 * @returns {Promise<object>}
 */
export async function build() {
  const footer = [
    text("SOLSTICE", {x: M, y: 668, w: 240, h: 22}, {size: 12, b: true, color: "muted", spacing: 4}),
    box("donut", {x: W - M - 16, y: 671, w: 16, h: 16}, SUN, {adj: 0.3}),
  ];
  const {deck, layout} = demoDeck({title: "Solstice — launch keynote", themeId: "aurora", name: "Solstice", colors: COLORS, fonts: FONTS, masterArt: footer,
    layoutArt: {"Title": {hideMaster: true}, "Blank": {hideMaster: true}, "Quote": {art: [
      text("\u201C", {x: M + 40, y: 30, w: 240, h: 260}, {font: "heading", size: 320, color: "accent1/30", b: true}),
      box("rect", {x: W - 560, y: 0, w: 560, h: 420}, radial("accent2/22", "accent2/0", 100, 0)),
    ]}}});
  const slides = [];

  // 1 — title: the sun rises behind the name
  {
    const glow = box("rect", {x: 0, y: 300, w: W, h: H - 300}, radial("accent2/40", "accent2/0", 50, 100), {name: "Glow"});
    const sun = box("blockArc", {x: 440, y: 468, w: 400, h: 400}, SUN, {adj: 1, name: "sun", shadow: shadow(80, 0, "accent1/80")});
    const horizon = box("rect", {x: 0, y: 667, w: W, h: 2}, linear(90, ["accent2/0", "accent1", "accent2/0"]));
    const kicker = text("INTRODUCING", {x: 0, y: 150, w: W, h: 28}, {size: 16, b: true, color: "accent1", spacing: 8, align: "center"});
    const s = slide(layout("Title"), {
      under: [glow, sun, horizon],
      fill: {title: {paragraphs: "Solstice", x: 140, y: 180, w: 1000, h: 170, text: {defaults: {size: 150}}},
        subtitle: {paragraphs: "The desk lamp that follows the sun.", x: 140, y: 356, w: 1000, h: 56, text: {defaults: {size: 30}}}},
      elements: [kicker],
      notes: "Good evening. Tonight is about light — the kind we sit under for eight hours a day and never think about.\n\nLet the sun finish rising before you speak.",
      transition: {effect: "fade", duration: 1.2},
    });
    const [t, sub] = s.elements.filter(el => el.placeholder);
    s.animations = [anim(sun, "entrance", "fly-in", {trigger: "with", direction: "down", duration: 1.8}), anim(glow, "entrance", "fade", {trigger: "with", duration: 2}),
      anim(kicker, "entrance", "fade", {trigger: "after", duration: 0.6}), anim(t, "entrance", "zoom", {trigger: "with", duration: 0.9}),
      anim(sub, "entrance", "float-in", {trigger: "after", direction: "down", duration: 0.7})];
    slides.push(s);
  }

  // 2 — the problem in one number
  {
    const rule = box("rect", {x: W / 2 - 40, y: 432, w: 80, h: 3}, linear(90, ["accent1", "accent2"]));
    const note = text("Illustrative figure for a typical office worker.", {x: 0, y: 610, w: W, h: 24}, {size: 14, color: "muted/70", align: "center"});
    const s = slide(layout("Big Number"), {
      fill: {number: {paragraphs: "90%", text: {defaults: {size: 220}}}, caption: "of our waking hours are spent indoors —\nunder light that never changes."},
      elements: [rule, note],
      notes: "Ninety percent. We evolved under a sky that goes from orange to blue-white and back every day. Our desks give us one flat colour from nine to nine.",
      transition: {effect: "push", duration: 0.8, direction: "right"},
    });
    const [num, cap] = s.elements.filter(el => el.placeholder);
    s.animations = [anim(num, "entrance", "zoom", {trigger: "with", duration: 0.8}), anim(rule, "entrance", "wipe", {trigger: "after", direction: "left", duration: 0.5}),
      anim(cap, "entrance", "fade", {trigger: "after", duration: 0.7})];
    slides.push(s);
  }

  // 3 — daylight vs the desk: line chart
  {
    const hours = ["6am", "8am", "10am", "noon", "2pm", "4pm", "6pm", "8pm", "10pm"];
    const curve = chart("line", {categories: hours, series: [
      {name: "Daylight", values: [2500, 4500, 5600, 6200, 6000, 5200, 3400, 2300, 1900], color: "accent1"},
      {name: "Typical desk lamp", values: [4000, 4000, 4000, 4000, 4000, 4000, 4000, 4000, 4000], color: "muted"},
      {name: "Solstice", values: [2700, 4300, 5200, 5600, 5500, 4800, 3300, 2400, 2000], color: "accent2"},
    ]}, {x: M - 10, y: 170, w: 800, h: 470, name: "Colour temperature chart",
      options: {title: "", legend: "bottom", labels: false, gridlines: true, stacked: false, smooth: true, axisMin: 1500, axisMax: 7000, numberFormat: "0", fontSize: 16}});
    const facts = text([
      para([run("6,200 K", {font: "heading", size: 44, b: true, color: "accent1"})]), para([run("midday daylight", {size: 18, color: "muted"})], {spaceAfter: 26}),
      para([run("4,000 K", {font: "heading", size: 44, b: true, color: "muted"})]), para([run("your lamp, all day long", {size: 18, color: "muted"})], {spaceAfter: 26}),
      para([run("1,900 K", {font: "heading", size: 44, b: true, color: "accent2"})]), para([run("candle-warm evening sky", {size: 18, color: "muted"})]),
    ], {x: 900, y: 196, w: 320, h: 420});
    const s = slide(layout("Title Only"), {
      fill: {title: title("Daylight changes all day. Your desk doesn\u2019t.")},
      elements: [eyebrow("The problem"), curve, facts],
      notes: "Colour temperature through a clear spring day. Daylight swings from 2,500 kelvin at dawn to over 6,000 at noon and back down. The typical desk lamp sits at 4,000 all day.\n\nThe orange line is Solstice. Hold that thought.",
      transition: {effect: "push", duration: 0.8, direction: "right"},
    });
    s.animations = [anim(curve, "entrance", "wipe", {trigger: "with", direction: "left", duration: 1.4}), anim(facts, "entrance", "fade", {trigger: "after", byParagraph: true, duration: 0.4})];
    slides.push(s);
  }

  // 4 — the reveal
  {
    const parts = lamp(640, 262, 172, 612);
    const caption = text("A ring of light that rises, peaks and sets with your day.", {x: 0, y: 650, w: W, h: 36}, {size: 22, color: "muted", align: "center"});
    const s = slide(layout("Blank"), {
      background: {type: "radial", cx: 50, cy: 40, stops: [{pos: 0, color: "#1d1a22"}, {pos: 1, color: "background"}]},
      elements: [...parts, caption],
      notes: "Meet Solstice. [pause]\n\nA 34-centimetre ring of 312 LEDs in two whites, on a stem you can raise or lower. No screen. No buttons. It reads the sky for your city and follows it.",
      transition: {effect: "zoom", duration: 1.0},
    });
    const [glow, pool, stem, base, ring] = parts;
    s.animations = [anim(ring, "entrance", "zoom", {trigger: "with", duration: 1.2}), anim(glow, "entrance", "fade", {trigger: "with", duration: 1.6, delay: 0.3}),
      anim(stem, "entrance", "fade", {trigger: "with", duration: 0.8, delay: 0.4}), anim(base, "entrance", "fade", {trigger: "with", duration: 0.8, delay: 0.4}),
      anim(pool, "entrance", "fade", {trigger: "with", duration: 1.2, delay: 0.8}), anim(caption, "entrance", "fade", {trigger: "after", duration: 0.8}),
      anim(ring, "emphasis", "pulse", {trigger: "click", duration: 1.0})];
    slides.push(s);
  }

  // 5 — morph: the lamp steps aside for its three moods
  {
    const parts = lamp(330, 290, 140, 612);
    const heading = text("Light that keeps time.", {x: 640, y: 112, w: 600, h: 64}, {font: "heading", size: 46, b: true});
    const moods = [["weather-sunset-up", "accent1", "Sunrise warm-up", "Wakes at 2,700 K and brightens with the morning."],
      ["white-balance-sunny", "accent4", "Midday clarity", "Up to 6,500 K and 1,200 lux for focused work."],
      ["weather-night", "accent3", "Evening wind-down", "Drops below 2,000 K after sunset, like a candle."]];
    const rows = moods.map(([iconName, color, head, line], i) => {
      const y = 226 + i * 128;
      return group([box("ellipse", {x: 640, y, w: 64, h: 64}, `${color}/16`), icon(iconName, {x: 656, y: y + 16, w: 32, h: 32}, color),
        text(head, {x: 732, y: y + 2, w: 480, h: 32}, {font: "heading", size: 24, b: true}),
        text(line, {x: 732, y: y + 36, w: 480, h: 30}, {size: 18, color: "muted"})]);
    });
    const s = slide(layout("Blank"), {
      background: {type: "radial", cx: 25, cy: 40, stops: [{pos: 0, color: "#1d1a22"}, {pos: 1, color: "background"}]},
      elements: [...parts, heading, ...rows],
      notes: "Three moods, one schedule. It warms up with your sunrise, gives you crisp daylight at midday, and winds down after sunset so your evening feels like an evening.",
      transition: {effect: "morph", duration: 1.3},
    });
    s.animations = [anim(heading, "entrance", "fade", {trigger: "after", delay: 0.2, duration: 0.6}),
      ...rows.map(row => anim(row, "entrance", "float-in", {trigger: "after", direction: "down", duration: 0.5}))];
    slides.push(s);
  }

  // 6 — feature grid
  {
    const features = [["gesture-tap", "accent1", "Touch ring", "Slide a finger along the ring to dim. Tap to pause the schedule."],
      ["map-marker-radius", "accent4", "Knows your sky", "Sunrise and sunset for your city, updated daily. No account."],
      ["eye-outline", "accent3", "Flicker-free", "Constant-current drive. No shimmer on camera or in your eyes."],
      ["battery-charging-high", "accent2", "Unplugged hours", "A 10-hour battery in the base for the balcony or the train."],
      ["leaf", "accent6", "Repairable", "Five screws. Every part sold separately for ten years."],
      ["volume-off", "accent5", "Silent", "No fan, no hum, and no app asking for your attention."]];
    const cw = 362, ch = 204, gap = 33;  // three cards and two gaps span the 1152-unit content width
    const cards = features.map(([iconName, color, head, line], i) => featureCard(M + (i % 3) * (cw + gap), 186 + Math.floor(i / 3) * (ch + 28), cw, ch, iconName, color, head, line));
    const s = slide(layout("Title Only"), {
      fill: {title: title("Everything else, it does quietly.")},
      elements: [eyebrow("Features"), ...cards],
      notes: "Six things we obsessed over so you never have to think about them. The one people mention most in beta: the touch ring. Slide along it to dim — it feels like turning a dial.",
      transition: {effect: "push", duration: 0.8, direction: "right"},
    });
    s.animations = cards.map((card, i) => anim(card, "entrance", "float-in", {trigger: i === 0 ? "with" : "after", direction: "down", duration: 0.45}));
    slides.push(s);
  }

  // 7 — specs table and a dimension drawing
  {
    const specs = table([["Specification", "Solstice"], ["Colour temperature", "1,800 – 6,500 K"], ["Brightness", "up to 1,200 lux at 40 cm"], ["Colour rendering", "CRI 97, R9 above 90"],
      ["Ring diameter", "34 cm"], ["Height", "42 – 58 cm, telescopic"], ["Battery", "10 h at 500 lux"], ["Weight", "1.6 kg"], ["Power", "USB-C, 30 W"]],
    {x: M, y: 178, w: 660, h: 450, name: "Specs table", style: {preset: "lined", header: true, banded: false, firstCol: true, accent: "accent1", border: "text/15"}});
    specs.cols = [280, 380];
    for (const row of specs.rows) for (const cell of row.cells) cell.text.defaults.size = 19;
    const line = stroke("text/70", 2.5);
    const ring = box("ellipse", {x: 860, y: 196, w: 270, h: 270}, {type: "none"}, {stroke: line});
    const inner = box("ellipse", {x: 878, y: 214, w: 234, h: 234}, {type: "none"}, {stroke: stroke("text/30", 1.5)});
    const stem = box("rect", {x: 991, y: 466, w: 8, h: 132}, {type: "none"}, {stroke: line});
    const base = box("ellipse", {x: 915, y: 596, w: 160, h: 24}, {type: "none"}, {stroke: line});
    const dimension = {stroke: stroke("accent1", 1.5), headEnd: "arrow", tailEnd: "arrow"};
    const across = connector({x: 860, y: 166}, {x: 1130, y: 166}, dimension);
    const tall = connector({x: 1180, y: 196}, {x: 1180, y: 620}, dimension);
    const acrossLabel = text("34 cm", {x: 935, y: 134, w: 120, h: 24}, {size: 16, color: "accent1", align: "center", b: true});
    const tallLabel = text("42 – 58 cm", {x: 1108, y: 396, w: 200, h: 24}, {size: 16, color: "accent1", align: "center", b: true, name: "Height label"});
    tallLabel.rot = -90;
    const drawing = group([ring, inner, stem, base, across, tall, acrossLabel, tallLabel]);
    const s = slide(layout("Title Only"), {
      fill: {title: title("The numbers.")},
      elements: [eyebrow("Specs"), specs, drawing],
      notes: "For the spec-sheet readers. Colour rendering of 97 means skin, wood and paper look like themselves. The height is telescopic, so it works on a desk and next to a reading chair.",
      transition: {effect: "push", duration: 0.8, direction: "right"},
    });
    s.animations = [anim(specs, "entrance", "fade", {trigger: "with", duration: 0.6}), anim(drawing, "entrance", "wipe", {trigger: "after", direction: "up", duration: 1.0})];
    slides.push(s);
  }

  // 8 — pricing tiers
  {
    const cards = [priceCard(82, "Solstice Mini", "$129", "  one-time", ["24 cm ring", "Daylight schedule", "USB-C power", "2-year warranty"], false),
      priceCard(470, "Solstice", "$189", "  one-time", ["34 cm ring, touch dimming", "Daylight schedule", "10-hour battery", "5-year warranty"], true),
      priceCard(858, "Solstice Studio", "$279", "  one-time", ["44 cm ring, CRI 98", "Camera-true white mode", "Clamp and floor stand", "10-year warranty"], false)];
    const s = slide(layout("Title Only"), {
      fill: {title: title("Three ways to bring the sun indoors.")},
      elements: [eyebrow("Pricing"), ...cards],
      notes: "Three sizes. Most people pick the middle one — the full 34-centimetre ring with the battery. Studio is for people on camera all day: it adds a colour-true white mode and a floor stand.",
      transition: {effect: "push", duration: 0.8, direction: "right"},
    });
    s.animations = [anim(cards[0], "entrance", "rise", {trigger: "with", duration: 0.6}), anim(cards[1], "entrance", "rise", {trigger: "after", duration: 0.6}),
      anim(cards[2], "entrance", "rise", {trigger: "after", duration: 0.6}), anim(cards[1], "emphasis", "pulse", {trigger: "click", duration: 0.8})];
    slides.push(s);
  }

  // 9 — pre-orders: stacked columns and three numbers
  {
    const weeks = ["W1", "W2", "W3", "W4", "W5", "W6", "W7", "W8"];
    const orders = chart("column", {categories: weeks, series: [
      {name: "Solstice", values: [820, 1940, 2210, 2630, 3480, 3720, 4810, 5920], color: "accent1"},
      {name: "Mini", values: [310, 720, 830, 1010, 1390, 1480, 1890, 2240], color: "accent2"},
      {name: "Studio", values: [120, 290, 380, 470, 690, 800, 1080, 1290], color: "accent3"},
    ]}, {x: M - 10, y: 168, w: 800, h: 480, name: "Pre-orders chart",
      options: {title: "", legend: "top", labels: false, gridlines: true, stacked: true, smooth: false, axisMin: null, axisMax: null, numberFormat: "k", fontSize: 16}});
    const kpi = (y, value, label, color) => group([box("rect", {x: 900, y, w: 316, h: 1}, "text/15"),
      text(value, {x: 900, y: y + 20, w: 316, h: 60}, {font: "heading", size: 50, b: true, color}),
      text(label, {x: 900, y: y + 84, w: 316, h: 28}, {size: 17, color: "muted"})]);
    const kpis = [kpi(190, "38,400", "pre-orders in eight weeks", "accent1"), kpi(340, "9 days", "to sell out batch one", "text"), kpi(490, "61%", "chose the middle tier", "accent2")];
    const s = slide(layout("Title Only"), {
      fill: {title: title("Pre-orders, first eight weeks.")},
      elements: [eyebrow("Traction"), orders, ...kpis],
      notes: "Weekly pre-orders since we opened in November, stacked by model. Thirty-eight thousand four hundred in eight weeks, and the first batch was gone in nine days. Note how the middle tier carries the curve.",
      transition: {effect: "wipe", duration: 0.8, direction: "right"},
    });
    s.animations = [anim(orders, "entrance", "wipe", {trigger: "with", direction: "down", duration: 1.2}),
      ...kpis.map(k => anim(k, "entrance", "fade", {trigger: "after", duration: 0.5}))];
    slides.push(s);
  }

  // 10 — timeline with connectors
  {
    const lineY = 404;
    const rail = box("rect", {x: 110, y: lineY - 2, w: 1060, h: 4}, linear(90, ["accent3", "accent1", "accent2"]), {adj: 1, name: "Timeline rail"});
    const stops = [["Mar 2025", "First sketch", "A ring of LEDs taped to a bike wheel."], ["Aug 2025", "Prototype 7", "The ring we kept: 312 LEDs, two whites."],
      ["Jan 2026", "Beta", "120 desks in 14 countries for 90 days."], ["Nov 2026", "Pre-orders", "Batch one gone in nine days."],
      ["Mar 2027", "First shipments", "Solstice and Mini leave the factory."], ["Jun 2027", "Studio edition", "Camera-true white for creators."]];
    const marks = stops.map(([date, head, line], i) => milestone(150 + i * 196, lineY, date, head, line, i % 2 === 0, i === 3));
    const s = slide(layout("Title Only"), {
      fill: {title: title("From a bike wheel to your desk.")},
      elements: [eyebrow("Roadmap"), rail, ...marks],
      notes: "Two years from a ring of LEDs taped to a bicycle wheel to shipping lamps. We are here — pre-orders. First lamps leave the factory in March, and the Studio edition follows in June.",
      transition: {effect: "push", duration: 0.8, direction: "right"},
    });
    s.animations = [anim(rail, "entrance", "wipe", {trigger: "with", direction: "left", duration: 1.2}),
      ...marks.map(mark => anim(mark, "entrance", "fade", {trigger: "after", duration: 0.35}))];
    slides.push(s);
  }

  // 11 — a beta tester's words
  {
    const s = slide(layout("Quote"), {
      fill: {quote: {paragraphs: "It\u2019s the first lamp I notice by how little I notice it. Around four o\u2019clock my desk just\u2026 softens.", text: {defaults: {size: 44}}},
        caption: "Mara Lindqvist \u00B7 architect and beta tester"},
      notes: "We asked 120 beta testers what changed. This is the answer we heard most, in one form or another. Nobody talked about features; they talked about four o'clock.",
      transition: {effect: "fade", duration: 1.0},
    });
    const [quote, who] = s.elements.filter(el => el.placeholder);
    s.animations = [anim(quote, "entrance", "fade", {trigger: "with", duration: 1.0}), anim(who, "entrance", "float-in", {trigger: "after", direction: "down", duration: 0.6})];
    slides.push(s);
  }

  // 12 — call to action
  {
    const glow = box("rect", {x: 0, y: 360, w: W, h: H - 360}, radial("accent2/32", "accent2/0", 50, 100), {name: "Glow"});
    const sun = box("blockArc", {x: 490, y: 520, w: 300, h: 300}, SUN, {adj: 1, name: "sun", shadow: shadow(70, 0, "accent1/80")});
    const horizon = box("rect", {x: 0, y: 669, w: W, h: 2}, linear(90, ["accent2/0", "accent1", "accent2/0"]));
    const head = text("Reserve yours today.", {x: 0, y: 150, w: W, h: 100}, {font: "heading", size: 76, b: true, align: "center"});
    const sub = text("Ships March 2027  \u00B7  Free returns for 60 days  \u00B7  Batch two: 4,000 lamps", {x: 0, y: 262, w: W, h: 36}, {size: 22, color: "muted", align: "center"});
    const button = box("roundRect", {x: W / 2 - 200, y: 340, w: 400, h: 64}, "accent1", {adj: 1, shadow: shadow(40, 10, "accent1/40"), name: "Reserve button",
      text: text("solstice.example/reserve", {x: 0, y: 0, w: 1, h: 1}, {size: 22, b: true, color: "background", align: "center", vAlign: "middle"}).text});
    const s = slide(layout("Blank"), {
      elements: [glow, sun, horizon, head, sub, button],
      notes: "Batch two is 4,000 lamps and ships in March. Reserve one tonight and you will have your own sunrise on your desk by spring. Thank you.",
      transition: {effect: "fade", duration: 1.2},
    });
    s.animations = [anim(sun, "entrance", "fly-in", {trigger: "with", direction: "down", duration: 1.4}), anim(head, "entrance", "fade", {trigger: "with", duration: 0.8, delay: 0.4}),
      anim(sub, "entrance", "fade", {trigger: "after", duration: 0.6}), anim(button, "entrance", "zoom", {trigger: "after", duration: 0.5}),
      anim(button, "emphasis", "pulse", {trigger: "after", duration: 0.9, repeat: 2})];
    slides.push(s);
  }

  deck.slides = slides;
  return deck;
}

