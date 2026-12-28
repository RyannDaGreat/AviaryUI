/**
 * Demo deck: "Seven days on a northern coast", a photo story. Full-bleed original photographs (painted by
 * scripts/gen_photos.py) with captions on gradient scrims, a route map drawn from shapes and curved connectors, a picture
 * with caption, a split layout, a photo grid, a letterboxed frame and a polaroid stack (crop, rounded corners, frames,
 * shadows), slow Ken-Burns grows, zoom / fade / push transitions and notes on every slide.
 */
import {scatter} from "../model/masters.js";
import {demoDeck, slide, text, box, anim, link, photo, loadAssets, linear, radial, stroke, shadow, para, run, W, H} from "./kit.js";
import dawnUrl from "./assets/dawn-fjord.jpg";
import lighthouseUrl from "./assets/lighthouse.jpg";
import fogUrl from "./assets/fog-forest.jpg";
import auroraUrl from "./assets/aurora.jpg";
import beachUrl from "./assets/beach.jpg";
import harbourUrl from "./assets/harbour.jpg";
import moonUrl from "./assets/moon-sea.jpg";
import passUrl from "./assets/high-pass.jpg";
import stacksUrl from "./assets/sea-stacks.jpg";

const COLORS = {background: "#0f1215", surface: "#1b2026", text: "#f4f1ea", muted: "#a3a9ad",
  accent1: "#e9b872", accent2: "#7fb6c8", accent3: "#d98b6f", accent4: "#9cc39a", accent5: "#b7a3d6", accent6: "#5d7a8c"};
const FONTS = {heading: "Playfair Display", body: "Inter"};
const M = 64;  // slide margin, slide units
const FULL = {x: 0, y: 0, w: W, h: H};
const KEN_BURNS = 28;  // seconds a full-bleed photo takes to grow: slow enough to read as drift, not zoom

/** The photographs, by asset id. */
const PHOTOS = {dawn: dawnUrl, lighthouse: lighthouseUrl, fog: fogUrl, aurora: auroraUrl, beach: beachUrl, harbour: harbourUrl, moon: moonUrl, pass: passUrl, stacks: stacksUrl};

/**
 * Near-pure function (new id). A gradient scrim that darkens one edge of a photo so white text reads on it.
 *
 * @param {"bottom"|"top"|"left"} edge
 * @param {number} reach - how far into the slide it reaches, slide units
 * @param {number} [strength] - opacity percent at the edge
 * @returns {object}
 */
function scrim(edge, reach, strength = 78) {
  const ink = [`#000000/${strength}`, `#000000/${Math.round(strength * 0.45)}`, "#000000/0"];
  if (edge === "bottom") return box("rect", {x: 0, y: H - reach, w: W, h: reach}, linear(0, ink), {name: "Scrim"});
  if (edge === "top") return box("rect", {x: 0, y: 0, w: W, h: reach}, linear(180, ink), {name: "Scrim"});
  return box("rect", {x: 0, y: 0, w: reach, h: H}, linear(90, ink), {name: "Scrim"});
}

/**
 * Near-pure function (new id). The small caps day label above a caption title.
 *
 * @returns {object}
 */
function dayLabel(label, rect, color = "accent1", align = "left") {
  return text(label, rect, {size: 15, b: true, color, spacing: 4, caps: true, align});
}

/** Pure function. A caption title placeholder's content at a box, white, in the heading face. @example captionTitle("A", {x: 0, y: 0, w: 1, h: 1}).x // 0 */
const captionTitle = (line, rect, size = 54, color = "text", align = "left") => ({paragraphs: [para(line, align === "left" ? {} : {align})], ...rect,
  text: {vAlign: "bottom", autofit: "none", padding: [0, 0, 0, 0], defaults: {size, color}}});

/**
 * Pure function. A point on the coastline (a straight line from the south-west corner to the north-east) at parameter t,
 * moved `inland` slide units toward the land side.
 *
 * @param {number} t - 0 (south-west end) to 1 (north-east end)
 * @param {number} inland - distance from the coast, negative for out at sea
 * @returns {{x: number, y: number}}
 *
 * @example coastPoint(0, 0) // {x: 300, y: 800}
 */
export function coastPoint(t, inland) {
  const A = {x: 300, y: 800}, B = {x: 1180, y: -80};  // the coast runs off the slide at both ends
  const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy);
  const nx = -dy / len, ny = dx / len;  // the land side's normal (to the south-east)
  return {x: Math.round(A.x + dx * t + nx * inland), y: Math.round(A.y + dy * t + ny * inland)};
}

/**
 * Near-pure function (new ids). The route map: sea, land with an irregular coast (a large block plus headlands and bays
 * of overlapping ellipses along the coastline, all on a pale shallow-water halo), islands, the stops joined by dashed
 * curved connectors.
 *
 * @returns {{art: object[], stops: object[], legs: object[], labels: object[]}}
 */
function routeMap() {
  const LAND = "#2b3338", SHELF = "accent2/12";  // land a step above the sea; the shallow shelf a faint sea-blue halo
  const angle = Math.atan2(-80 - 800, 1180 - 300) * 180 / Math.PI;
  const foot = coastPoint((800 - H) / 880, 0), head = coastPoint(800 / 880, 0);  // where the coast crosses the slide's bottom and top edges
  const block = (grow, fill) => [  // the land inside the slide: a right triangle under the coast and a strip right of it (grow pushes the coast seaward)
    box("rightTriangle", {x: foot.x - grow, y: 0, w: head.x - foot.x, h: H}, fill, {flipH: true, name: "Land"}),
    box("rect", {x: head.x - grow, y: 0, w: W - head.x + grow, h: H}, fill, {name: "Land"})];
  const LOBES = 22;  // headlands along the coast: enough that no single ellipse reads as a shape of its own
  const headlands = scatter(LOBES, 17, {x: 0, y: 0, w: 1, h: 1}).map((r, i) => ({...coastPoint(0.15 + 0.7 * i / (LOBES - 1), -8 - 30 * r.x), r: 40 + 50 * r.y, k: 0.3 + 0.3 * r.t}));
  const islands = [[coastPoint(0.24, -150), 44, 0.4], [coastPoint(0.36, -210), 26, 0.5], [coastPoint(0.5, -170), 52, 0.35], [coastPoint(0.55, -240), 20, 0.6],
    [coastPoint(0.7, -180), 38, 0.45], [coastPoint(0.42, -120), 16, 0.7]];
  const oval = ({x, y}, r, k, fill, grow = 0) => box("ellipse", {x: x - r - grow, y: y - r * k - grow, w: 2 * (r + grow), h: 2 * (r * k + grow)}, fill, {rot: angle});
  const lake = coastPoint(0.6, 200);
  const art = [
    box("rect", FULL, radial("#172630", "#0b1115", 30, 40), {name: "Sea"}),
    ...block(18, SHELF), ...headlands.map(h => oval(h, h.r, h.k, SHELF, 14)), ...islands.map(([c, r, k]) => oval(c, r, k, SHELF, 10)),
    ...block(0, LAND), ...headlands.map(h => oval(h, h.r, h.k, LAND)), ...islands.map(([c, r, k]) => oval(c, r, k, LAND)),
    box("ellipse", {x: lake.x - 50, y: lake.y - 20, w: 100, h: 40}, "#1d3440", {rot: angle, name: "Lake Varra"}),
    box("rect", FULL, {type: "pattern", pattern: "grid", color: "text/6", spacing: 120}, {name: "Graticule"}),
    text("T H E   O U T E R   S O U N D", {x: 150, y: 420, w: 420, h: 30}, {font: "heading", size: 20, i: true, color: "accent2/60", name: "Sea name"}),
  ];
  const places = [[1, "Ravensund", 0.2, 30], [2, "Lantern Head", 0.3, 10], [3, "Mistwood", 0.38, 110], [4, "Hollow Pass", 0.48, 170],
    [5, "Lake Varra", 0.6, 150], [6, "Saltstrand", 0.7, 20], [7, "Port Ellery", 0.8, 50]];
  const stops = places.map(([day, , t, inland]) => {
    const {x, y} = coastPoint(t, inland);
    return box("ellipse", {x: x - 17, y: y - 17, w: 34, h: 34}, day === 7 ? "accent1" : "background", {stroke: stroke("accent1", 3), name: `Day ${day}`,
      text: text(String(day), {x: 0, y: 0, w: 1, h: 1}, {size: 15, b: true, color: day === 7 ? "background" : "accent1", align: "center", vAlign: "middle"}).text});
  });
  const labels = places.map(([, name], i) => text(name, {x: stops[i].x + 44, y: stops[i].y + 4, w: 200, h: 26}, {size: 17, b: true, color: "text"}));
  const legs = stops.slice(1).map((stop, i) => link(stops[i], 1, stop, 3, {route: "curved", stroke: stroke("accent1/85", 2.5, "dash"), tailEnd: "none"}));
  return {art, stops, legs, labels};
}

/**
 * Query (fetches the bundled photos; builds new ids). The photo story deck.
 *
 * @returns {Promise<object>}
 */
export async function build() {
  const {deck, layout} = demoDeck({title: "Seven days on a northern coast", themeId: "paper", name: "Northern light", colors: COLORS, fonts: FONTS,
    layoutArt: {"Title": {hideMaster: true}}});
  deck.assets = await loadAssets(Object.fromEntries(Object.entries(PHOTOS).map(([id, url]) => [`photo-${id}`, url])));
  const id = name => `photo-${name}`;
  const slides = [];

  // 1 — cover
  {
    const pic = photo(id("aurora"), FULL, {focus: {x: 0.5, y: 0.35, zoom: 1.15}, name: "Cover photo"});
    const kicker = dayLabel("A photo journal \u00B7 September", {x: 0, y: 432, w: W, h: 24}, "accent1", "center");
    const s = slide(layout("Title"), {
      under: [pic, scrim("bottom", 420, 85)],
      fill: {title: captionTitle("Seven days on a northern coast", {x: M, y: 462, w: W - 2 * M, h: 110}, 76, "text", "center"),
        subtitle: {paragraphs: "Fjords, a lighthouse, fog, the aurora and a lot of rain \u2014 on foot, by ferry and by bus.", x: M * 2, y: 584, w: W - M * 4, h: 40,
          text: {defaults: {size: 22, color: "text/80"}}}},
      elements: [kicker],
      notes: "A week along a northern coast last September. Every photograph in this deck is original. I'll tell it day by day, with the route first.",
      transition: {effect: "fade", duration: 1.4},
    });
    const [t, sub] = s.elements.filter(el => el.placeholder);
    s.animations = [anim(pic, "emphasis", "grow", {trigger: "with", duration: KEN_BURNS}), anim(kicker, "entrance", "fade", {trigger: "with", delay: 0.4, duration: 1.0}),
      anim(t, "entrance", "float-in", {trigger: "with", delay: 0.6, direction: "down", duration: 1.2}), anim(sub, "entrance", "fade", {trigger: "with", delay: 1.4, duration: 1.0})];
    slides.push(s);
  }

  // 2 — the route
  {
    const {art, stops, legs, labels} = routeMap();
    const compass = [box("star4", {x: W - 132, y: 520, w: 64, h: 64}, "text/80", {adj: 0.2}), text("N", {x: W - 120, y: 486, w: 40, h: 28}, {size: 18, b: true, color: "text/80", align: "center"})];
    const scale = [box("rect", {x: W - 236, y: 640, w: 160, h: 4}, "text/80"), box("rect", {x: W - 236, y: 632, w: 2, h: 20}, "text/80"), box("rect", {x: W - 78, y: 632, w: 2, h: 20}, "text/80"),
      text("20 km", {x: W - 236, y: 654, w: 160, h: 22}, {size: 14, color: "text/80", align: "center"})];
    const titleBox = text([para([run("The route", {font: "heading", size: 56, b: true})]), para([run("Seven days \u00B7 214 km on foot, by ferry and by bus", {size: 20, color: "muted"})], {spaceBefore: 6})],
      {x: M, y: M, w: 520, h: 140});
    const s = slide(layout("Blank"), {
      under: art,
      elements: [titleBox, ...legs, ...stops, ...labels, ...compass, ...scale],
      notes: "We started in the south at Ravensund, walked the coast path to the lighthouse, crossed the hills by Hollow Pass, waited two nights at Lake Varra for the aurora, and finished at Port Ellery. The dashed line is the route; each circle is a night.",
      transition: {effect: "fade", duration: 1.0},
    });
    s.animations = [anim(titleBox, "entrance", "fade", {trigger: "with", duration: 0.8})];
    stops.forEach((stop, i) => {
      if (i > 0) s.animations.push(anim(legs[i - 1], "entrance", "fade", {trigger: "after", duration: 0.35}));
      s.animations.push(anim(stop, "entrance", "zoom", {trigger: "after", duration: 0.3}), anim(labels[i], "entrance", "fade", {trigger: "with", duration: 0.3}));
    });
    slides.push(s);
  }

  // 3 — day 1: full bleed, caption bottom left
  {
    const pic = photo(id("dawn"), FULL, {name: "Dawn on the fjord"});
    const label = dayLabel("Day 1 \u00B7 Ravensund", {x: M, y: 520, w: 600, h: 24});
    const caption = text("The night ferry left us on the quay at five. The fjord was so still the mountains seemed to stand on themselves.", {x: M, y: 628, w: 700, h: 60}, {size: 19, color: "text/85", lineHeight: 1.4});
    const s = slide(layout("Title Only"), {
      under: [pic, scrim("bottom", 330)],
      fill: {title: captionTitle("Arrival at first light", {x: M, y: 548, w: 900, h: 72})},
      elements: [label, caption],
      notes: "Day one. We arrived before sunrise on the night ferry. No wind at all — the reflection was perfect for about twenty minutes, then the first fishing boat went out.",
      transition: {effect: "zoom", duration: 1.0},
    });
    s.animations = [anim(pic, "emphasis", "grow", {trigger: "with", duration: KEN_BURNS}), anim(caption, "entrance", "fade", {trigger: "with", delay: 0.6, duration: 1.0})];
    slides.push(s);
  }

  // 4 — day 2: picture with caption
  {
    const pic = photo(id("lighthouse"), {x: M, y: M, w: 700, h: H - 2 * M}, {focus: {x: 0.78, y: 0.45}, radius: 14, shadow: shadow(50, 20, "#000000/60"), name: "Lighthouse"});
    const label = dayLabel("Day 2", {x: 834, y: 214, w: 380, h: 24});
    const s = slide(layout("Picture with Caption"), {
      under: [pic],
      fill: {title: {paragraphs: "Lantern Head", x: 834, y: 240, w: 382, h: 80, text: {defaults: {size: 46}}},
        caption: {paragraphs: [para("Fourteen kilometres of coast path to the lighthouse, which has been automatic since 1987.", {spaceAfter: 14}),
          para("The keeper\u2019s cottage is a hostel now. At blue hour the beam starts its sweep, every twelve seconds, out over the sea.")],
        x: 834, y: 334, w: 382, h: 300, text: {defaults: {size: 19, color: "muted"}}}},
      elements: [label],
      notes: "Day two. A long walk on the coast path to Lantern Head. We slept in the old keeper's cottage and watched the light come on at blue hour.",
      transition: {effect: "fade", duration: 1.0},
    });
    const [t, cap] = s.elements.filter(el => el.placeholder);
    s.animations = [anim(pic, "entrance", "fade", {trigger: "with", duration: 1.0}), anim(label, "entrance", "fade", {trigger: "after", duration: 0.4}),
      anim(t, "entrance", "float-in", {trigger: "with", direction: "down", duration: 0.6}), anim(cap, "entrance", "fade", {trigger: "after", byParagraph: true, duration: 0.6})];
    slides.push(s);
  }

  // 5 — day 3: full bleed with a quote on the fog
  {
    const pic = photo(id("fog"), FULL, {name: "Fog forest"});
    const label = dayLabel("Day 3 \u00B7 Mistwood", {x: 0, y: 84, w: W, h: 24}, "#2c4a44", "center");
    const s = slide(layout("Title Only"), {
      under: [pic],
      fill: {title: captionTitle("\u201CThe forest didn\u2019t end. It faded, row by row, into white.\u201D", {x: 160, y: 120, w: W - 320, h: 150}, 44, "#1d2b2a", "center")},
      elements: [label],
      notes: "Day three was fog from morning to night. We walked through Mistwood without seeing more than fifty metres. It was the quietest day of the trip.",
      transition: {effect: "fade", duration: 1.6},
    });
    const t = s.elements.find(el => el.placeholder);
    t.text.paragraphs[0].runs[0].i = true;
    s.animations = [anim(t, "entrance", "fade", {trigger: "with", delay: 0.8, duration: 1.6})];
    slides.push(s);
  }

  // 6 — day 4: split layout with stats
  {
    const pic = photo(id("pass"), {x: 560, y: 0, w: W - 560, h: H}, {focus: {x: 0.62, y: 0.45}, name: "High pass"});
    const label = dayLabel("Day 4 \u00B7 Hollow Pass", {x: M, y: 156, w: 440, h: 24});
    const body = text("A clear day at last. We climbed out of the forest at ten and walked on rock and old snow until the far side of the pass, where the whole range opened up.",
      {x: M, y: 290, w: 430, h: 150}, {size: 19, color: "muted", lineHeight: 1.45});
    const stats = [["1,140 m", "high point"], ["19 km", "walked"], ["6 h 40", "on the trail"]].map(([value, what], i) => text([para([run(value, {font: "heading", size: 32, b: true, color: "accent1"})]),
      para([run(what, {size: 15, color: "muted"})])], {x: M + i * 148, y: 488, w: 140, h: 80}));
    const rule = box("rect", {x: M, y: 470, w: 430, h: 1}, "text/20");
    const s = slide(layout("Title Only"), {
      under: [pic],
      fill: {title: captionTitle("Above the treeline", {x: M, y: 184, w: 440, h: 92}, 50)},
      elements: [label, body, rule, ...stats],
      notes: "Day four: the high pass. The only properly sunny day of the week. The numbers: 1,140 metres at the top, nineteen kilometres, almost seven hours.",
      transition: {effect: "push", duration: 0.9, direction: "right"},
    });
    s.animations = [anim(pic, "entrance", "wipe", {trigger: "with", direction: "right", duration: 1.0}), anim(body, "entrance", "fade", {trigger: "after", duration: 0.6}),
      ...stats.map(st => anim(st, "entrance", "rise", {trigger: "after", duration: 0.4}))];
    slides.push(s);
  }

  // 7 — photo grid
  {
    const top = 140, gap = 12, big = 560, cellW = (W - 2 * M - big - gap - gap) / 2, cellH = (H - top - M - gap) / 2;
    const cells = [["stacks", {x: M, y: top, w: big, h: H - top - M}, {x: 0.55, y: 0.5}],
      ["harbour", {x: M + big + gap, y: top, w: cellW, h: cellH}, {x: 0.45, y: 0.45, zoom: 1.3}], ["beach", {x: M + big + gap * 2 + cellW, y: top, w: cellW, h: cellH}, {x: 0.35, y: 0.5, zoom: 1.2}],
      ["moon", {x: M + big + gap, y: top + cellH + gap, w: cellW, h: cellH}, {x: 0.51, y: 0.45, zoom: 1.5}], ["dawn", {x: M + big + gap * 2 + cellW, y: top + cellH + gap, w: cellW, h: cellH}, {x: 0.6, y: 0.62, zoom: 1.6}]];
    const pics = cells.map(([name, rect, focus]) => photo(id(name), rect, {focus, radius: 10, name}));
    const heading = text([para([run("Along the way", {font: "heading", size: 46, b: true})])], {x: M, y: 50, w: 600, h: 64});
    const aside = text("Sea stacks, a harbour, the skerries at sunset, moonlight and still water.", {x: 640, y: 66, w: W - 640 - M, h: 50}, {size: 17, color: "muted", align: "right", vAlign: "bottom"});
    const s = slide(layout("Blank"), {
      elements: [heading, aside, ...pics],
      notes: "A few of the in-between moments. The sea stacks were on day two; the harbour, the skerries and the moon came at the end of the week.",
      transition: {effect: "fade", duration: 1.0},
    });
    s.animations = [anim(heading, "entrance", "fade", {trigger: "with", duration: 0.6}), ...pics.map((pic, i) => anim(pic, "entrance", "zoom", {trigger: i === 0 ? "with" : "after", duration: 0.45}))];
    slides.push(s);
  }

  // 8 — day 5: the aurora, text at the top
  {
    const pic = photo(id("aurora"), FULL, {name: "Aurora"});
    const label = dayLabel("Day 5 \u00B7 Lake Varra", {x: M, y: 56, w: 600, h: 24}, "#8affd5");
    const caption = text("Two nights of cloud, then at one in the morning the sky turned green from end to end. We stood on the jetty until our hands stopped working.",
      {x: M, y: 164, w: 640, h: 70}, {size: 19, color: "text/85", lineHeight: 1.4});
    const s = slide(layout("Title Only"), {
      under: [pic, scrim("top", 300, 70)],
      fill: {title: captionTitle("The sky caught fire at 1 a.m.", {x: M, y: 84, w: 900, h: 72})},
      elements: [label, caption],
      notes: "Day five — the reason for the trip. We had waited two cloudy nights. At one in the morning it started, and it lasted almost an hour. The lake doubled everything.",
      transition: {effect: "zoom", duration: 1.2},
    });
    s.animations = [anim(pic, "emphasis", "grow", {trigger: "with", duration: KEN_BURNS}), anim(caption, "entrance", "fade", {trigger: "with", delay: 0.8, duration: 1.0})];
    slides.push(s);
  }

  // 9 — day 6: the skerries at sunset
  {
    const pic = photo(id("beach"), FULL, {name: "Skerries at sunset"});
    const label = dayLabel("Day 6 \u00B7 Saltstrand", {x: M, y: 512, w: 600, h: 24});
    const caption = text("The bus dropped us at the dunes an hour before sunset. We had the beach, the skerries and the long gold light to ourselves.", {x: M, y: 620, w: 640, h: 60}, {size: 19, color: "text/85", lineHeight: 1.4});
    const s = slide(layout("Title Only"), {
      under: [pic, scrim("left", 820, 72), scrim("bottom", 260, 50)],
      fill: {title: captionTitle("Gold on the skerries", {x: M, y: 540, w: 900, h: 72})},
      elements: [label, caption],
      notes: "Day six. After the cold nights inland, a warm evening by the sea at Saltstrand. Low tide, wet sand, and the sun setting behind the skerries.",
      transition: {effect: "fade", duration: 1.2},
    });
    s.animations = [anim(caption, "entrance", "fade", {trigger: "with", delay: 0.6, duration: 1.0})];
    slides.push(s);
  }

  // 10 — day 6, evening: letterboxed harbour
  {
    const band = {x: 0, y: 150, w: W, h: 420};
    const pic = photo(id("harbour"), band, {focus: {x: 0.5, y: 0.5}, name: "Harbour at dusk"});
    const label = dayLabel("Day 6 \u00B7 Port Ellery, 9:40 p.m.", {x: 0, y: 92, w: W, h: 24}, "accent1", "center");
    const caption = text("Every window in the harbour lit, and the whole town upside down in the water.", {x: 0, y: 600, w: W, h: 36}, {font: "heading", size: 26, i: true, color: "text/90", align: "center"});
    const s = slide(layout("Blank"), {
      background: {type: "solid", color: "#000000"},
      elements: [pic, label, caption],
      notes: "The same evening, the last bus took us on to Port Ellery. Dinner by the harbour as the windows came on.",
      transition: {effect: "uncover", duration: 1.0, direction: "left"},
    });
    s.animations = [anim(pic, "entrance", "split", {trigger: "with", direction: "up", duration: 1.2}), anim(label, "entrance", "fade", {trigger: "after", duration: 0.5}),
      anim(caption, "entrance", "fade", {trigger: "with", duration: 0.8})];
    slides.push(s);
  }

  // 11 — day 7: the last night
  {
    const pic = photo(id("moon"), FULL, {name: "Moon over the sea"});
    const label = dayLabel("Day 7 \u00B7 Moon Point", {x: 0, y: 560, w: W, h: 24}, "accent2", "center");
    const s = slide(layout("Title Only"), {
      under: [pic, scrim("bottom", 240, 60)],
      fill: {title: captionTitle("The last night", {x: M, y: 588, w: W - 2 * M, h: 72}, 54, "text", "center")},
      elements: [label],
      notes: "Day seven. The moon rose over open water on our last night. A good way to end it.",
      transition: {effect: "fade", duration: 1.6},
    });
    const t = s.elements.find(el => el.placeholder);
    s.animations = [anim(t, "entrance", "fade", {trigger: "with", delay: 1.0, duration: 1.4})];
    slides.push(s);
  }

  // 12 — closing: a polaroid stack
  {
    const frame = (name, x, y, rot, focus) => photo(id(name), {x, y, w: 380, h: 300}, {focus, rot, stroke: stroke("#f7f4ee", 14), shadow: shadow(40, 18, "#000000/70"), name: `${name} print`});
    const prints = [frame("lighthouse", 90, 96, -9, {x: 0.78, y: 0.4}), frame("dawn", 310, 236, 6, {x: 0.6, y: 0.5}), frame("aurora", 150, 330, -3, {x: 0.5, y: 0.35})];
    const glow = box("rect", FULL, radial("accent1/10", "accent1/0", 25, 55), {name: "Glow"});
    const words = text([para([run("Until next summer.", {font: "heading", size: 56, b: true})], {spaceAfter: 18}),
      para([run("Seven days, 214 kilometres, 1,312 photographs and one very good pair of boots.", {size: 21, color: "muted"})], {lineHeight: 1.45, spaceAfter: 28}),
      para([run("Thank you", {size: 16, b: true, color: "accent1", spacing: 4, caps: true})])], {x: 760, y: 240, w: 456, h: 300});
    const s = slide(layout("Blank"), {
      elements: [glow, ...prints, words],
      notes: "That's the trip. Thank you — I'm happy to share the route file and the list of huts if you want to do it yourselves.",
      transition: {effect: "fade", duration: 1.2},
    });
    s.animations = [...prints.map((p, i) => anim(p, "entrance", "fly-in", {trigger: i === 0 ? "with" : "after", direction: "down", duration: 0.7})),
      anim(words, "entrance", "fade", {trigger: "after", duration: 0.8})];
    slides.push(s);
  }

  deck.slides = slides;
  return deck;
}
