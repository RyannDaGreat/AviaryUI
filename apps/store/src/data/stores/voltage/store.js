/**
 * Voltage Garden Instruments: a small fictional synthesizer shop (keyboards, desktop synths, drum machines,
 * Eurorack, sequencers, accessories). Plain JSON-compatible catalogue; the helpers below only build it.
 * Art and 3D kinds live in art.js / models.js (same kind names and params).
 */

/** Panel finishes shared by many products: id -> [label, swatch hex]. */
const FINISHES = {
  moonlight: ["Moonlight", "#cfd6e4"],
  sunburst: ["Sunburst orange", "#e0773a"],
  mint: ["Mint", "#8fd3b6"],
  graphite: ["Graphite", "#3b4049"],
  coral: ["Coral", "#ef7f6c"],
  indigo: ["Indigo", "#3a3f7a"],
};

/** Store accent colours used in art params. */
const AMBER = "#ffb347", MINT = "#8fd3b6", CORAL = "#ef7f6c", SKY = "#7aa7ff", MOON = "#cfd6e4", INK = "#1e2147";

/**
 * Pure function. The "Colour" option from finish ids.
 *
 * Examples:
 *     colourOption("mint")  // {name: "Colour", values: [{id: "mint", label: "Mint", swatch: "#8fd3b6"}]}
 */
function colourOption(...ids) {
  return {name: "Colour", values: ids.map(id => ({id, label: FINISHES[id][0], swatch: FINISHES[id][1]}))};
}

/**
 * Pure function. A review record.
 *
 * Examples:
 *     review("Ines K.", 5, "Lovely", "Warm and quick.", "2026-05-02")
 *     // {author: "Ines K.", rating: 5, title: "Lovely", body: "Warm and quick.", date: "2026-05-02"}
 */
function review(author, rating, title, body, date) {
  return {author, rating, title, body, date};
}

/**
 * Pure function. A full product from its distinct fields: fills the shared defaults and uses one look
 * ({kind, params}) for both the 2D art and the 3D model.
 *
 * Examples:
 *     product({id: "x", look: {kind: "case", params: {}}}).model  // {kind: "case", params: {}}
 */
function product({look, compareAt = null, badges = [], options = [], ...fields}) {
  return {compareAt, badges, options, ...fields, art: {kind: look.kind, params: {...look.params}}, model: {kind: look.kind, params: {...look.params}}, images: []};
}

const products = [
  // ---------------------------------------------------------------- Keyboards
  product({
    id: "nightjar-37", name: "Nightjar 37", brand: "Fernwire", category: "Keyboards",
    tags: ["analog", "paraphonic", "wood cheeks", "beginner friendly"], price: 899, badges: ["Staff pick"],
    summary: "A 37-key paraphonic analog with two fat oscillators, a ladder filter and walnut end cheeks.",
    description: "Nightjar is the keyboard we reach for when the studio lamps go low. Two analog oscillators and a noise source run into a four-pole ladder filter that growls when you push the resonance, and the paraphonic mode lets you play simple two-note chords.\n\nEvery control has its own knob — no menus, no shift functions. The semi-weighted keys feel solid, the walnut cheeks are oiled by hand, and the amber LED row shows the arpeggiator step and LFO rate at a glance.",
    features: ["Two analog VCOs plus noise, paraphonic mode", "24 dB ladder filter with drive", "Arpeggiator and 64-step sequencer", "Semi-weighted 37-key bed with aftertouch", "Hand-oiled walnut end cheeks", "MIDI, CV/gate and clock in and out"],
    specs: [["Oscillators", "2 analog VCOs + noise"], ["Filter", "24 dB/oct ladder low-pass"], ["Envelopes", "2 × ADSR"], ["Keys", "37, semi-weighted, aftertouch"], ["I/O", "MIDI in/out, USB-C, CV/gate out, clock in/out"], ["Power", "12 V DC, 1.5 A"], ["Size", "61 × 30 × 9 cm"], ["Weight", "5.8 kg"]],
    attrs: {Format: "Keyboard", Synthesis: "Analog subtractive", Polyphony: "Paraphonic"},
    options: [colourOption("moonlight", "sunburst", "graphite")],
    stock: {moonlight: 7, sunburst: 2, graphite: 5}, weight: 6.9, added: "2026-03-14",
    look: {kind: "keyboard-synth", params: {accent: CORAL, led: AMBER, keys: 37, knobRows: 2, knobsPerRow: 7, cheeks: 1, screen: "leds", wheels: 1}},
    reviews: [
      review("Maren T.", 5, "The filter alone is worth it", "I bought it for basslines and stayed for the filter. Push the drive and it purrs like an old tube amp.", "2026-04-20"),
      review("Otis B.", 5, "No menus, ever", "Every knob does one thing. I patched my first lead in five minutes and didn't open the manual until week three.", "2026-05-11"),
      review("Priya S.", 4, "Paraphonic is fun, not magic", "Two-note chords sound lovely but share one filter, so don't expect pads. For leads and bass it's perfect.", "2026-07-02"),
      review("Leon W.", 4, "Sunburst is louder in person", "The orange panel is bright under studio lights. I love it, my partner calls it the traffic cone.", "2026-09-15"),
    ],
  }),
  product({
    id: "aurora-polyform-61", name: "Aurora Polyform 61", brand: "Night Orchard", category: "Keyboards",
    tags: ["analog", "polyphonic", "flagship", "wood cheeks"], price: 2899, compareAt: 3199,
    summary: "Our flagship: an 8-voice analog poly with 61 keys, three knob rows and a glowing OLED patch screen.",
    description: "Aurora Polyform is eight complete analog voices — two oscillators, a filter and two envelopes each — under one generous 61-key bed. Patches are stored and named on the OLED, but the sound itself is made by real discrete circuits that drift just enough to feel alive.\n\nThe three rows of knobs follow the signal from left to right: oscillators, mixer, filter, envelopes, effects. Bi-timbral split and layer, a poly sequencer and a warm stereo chorus make it a whole studio in one instrument.",
    features: ["8 analog voices, 2 VCOs per voice", "Switchable 12/24 dB filter per voice", "Bi-timbral split and layer", "Poly step sequencer and arpeggiator", "512 patch slots with OLED naming", "Analog stereo chorus"],
    specs: [["Polyphony", "8 voices, bi-timbral"], ["Oscillators", "16 analog VCOs (2 per voice)"], ["Filter", "12/24 dB/oct low-pass per voice"], ["Keys", "61, semi-weighted, velocity and aftertouch"], ["I/O", "Stereo out, headphones, MIDI in/out/thru, USB-C, 2 pedals"], ["Power", "Internal PSU, 100–240 V, 60 W"], ["Size", "101 × 38 × 12 cm"], ["Weight", "14.2 kg"]],
    attrs: {Format: "Keyboard", Synthesis: "Analog subtractive", Polyphony: "8-voice"},
    options: [colourOption("moonlight", "graphite")],
    stock: {moonlight: 6, graphite: 1}, weight: 17.5, added: "2026-01-22",
    look: {kind: "keyboard-synth", params: {accent: AMBER, led: AMBER, keys: 61, knobRows: 3, knobsPerRow: 10, cheeks: 1, screen: "oled", wheels: 1}},
    reviews: [
      review("Hana R.", 5, "Worth every late night", "The pads on this thing are enormous. I pressed one chord with the chorus on and forgot what I was doing for an hour.", "2026-02-28"),
      review("Felix G.", 5, "Feels like furniture", "Heavy, solid, beautiful. The wood cheeks match my desk and the keybed is the best I've played on an analog.", "2026-04-06"),
      review("Dmitri V.", 4, "Tune it after warming up", "Give it ten minutes and press the tune button; cold, the voices wander a little. After that it's rock steady.", "2026-06-19"),
      review("Aiko N.", 5, "Split mode is the secret", "Bass on the left, pad on the right, sequencer running. My whole live set is this one keyboard now.", "2026-08-30"),
      review("Ruth C.", 3, "Lovely but huge", "Sounds incredible, but it barely fit my desk and needs two people to move. Measure twice before you order.", "2026-10-12"),
    ],
  }),
  product({
    id: "mothlight-fm", name: "Mothlight FM", brand: "Glasshouse Audio", category: "Keyboards",
    tags: ["fm", "digital", "polyphonic", "bells"], price: 1049,
    summary: "A 16-voice, six-operator FM keyboard with a friendly four-knob interface and three key sizes.",
    description: "FM synthesis has a reputation for being hard. Mothlight hides the maths behind four big knobs — Brightness, Bite, Shimmer and Space — and a small OLED that draws each operator as a little moth circling a lamp. Turn a knob and you hear what it does.\n\nUnder the hood are six operators, 32 algorithms and a lush reverb. Choose 37, 49 or 61 keys; the sound engine is the same in all three.",
    features: ["6-operator FM, 32 algorithms, 16 voices", "Four macro knobs map to many parameters", "OLED operator view that shows the modulation live", "Imports classic FM patch banks", "Built-in plate reverb and stereo delay", "Choose 37, 49 or 61 keys"],
    specs: [["Synthesis", "6-op FM, 32 algorithms"], ["Polyphony", "16 voices"], ["Effects", "Plate reverb, stereo delay, chorus"], ["Keys", "37, 49 or 61, velocity"], ["I/O", "Stereo out, headphones, MIDI in/out, USB-C, sustain"], ["Power", "USB-C PD or 12 V DC, 10 W"], ["Weight", "5.1 / 7.4 / 9.0 kg (37/49/61)"]],
    attrs: {Format: "Keyboard", Synthesis: "FM", Polyphony: "16-voice"},
    options: [colourOption("indigo", "moonlight"), {name: "Keys", values: [{id: "k37", label: "37 keys", priceDelta: 0}, {id: "k49", label: "49 keys", priceDelta: 150}, {id: "k61", label: "61 keys", priceDelta: 320}]}],
    stock: {"indigo/k37": 4, "indigo/k49": 6, "indigo/k61": 2, "moonlight/k37": 5, "moonlight/k49": 8, "moonlight/k61": 1}, weight: 8.6, added: "2026-06-03",
    look: {kind: "keyboard-synth", params: {accent: MINT, led: MINT, keys: 49, knobRows: 1, knobsPerRow: 4, cheeks: 0, screen: "oled", wheels: 1}},
    reviews: [
      review("Jonas P.", 5, "FM finally clicked", "I've owned three FM synths and never understood one. Twenty minutes with the moth screen and I was designing my own bells.", "2026-07-14"),
      review("Selin A.", 4, "Bells, glass, and electric pianos", "It does the shiny sounds better than anything I own. Basses are fine but not its strength.", "2026-08-22"),
      review("Wes H.", 5, "The 49 is the sweet spot", "Fits on a desk, still enough keys for two-handed playing. The indigo looks gorgeous under a lamp.", "2026-10-03"),
      review("Carmen L.", 2, "Macros hide too much for me", "If you like editing every operator by hand, the deep menu is slow. Great for beginners, frustrating for FM nerds.", "2026-11-09"),
    ],
  }),
  product({
    id: "pocket-sprout-25", name: "Pocket Sprout 25", brand: "Voltage Garden", category: "Keyboards",
    tags: ["wavetable", "portable", "battery", "beginner friendly"], price: 349, compareAt: 399, badges: ["New"],
    summary: "A tiny 25-key wavetable mono synth that runs on batteries and fits in a backpack pocket.",
    description: "Pocket Sprout is our own little synth: 25 mini keys, a wavetable oscillator with 64 tables we drew ourselves, a multimode filter and a built-in speaker. Six AA batteries give about eight hours of noodling on the train.\n\nIt's small but serious — MIDI over USB, a clock input to follow your drum machine, and a step sequencer that remembers 16 patterns.",
    features: ["Wavetable oscillator, 64 hand-drawn tables", "Multimode filter (LP/BP/HP)", "Built-in speaker and headphone out", "Runs 8 hours on 6 × AA or USB-C", "16-pattern step sequencer", "Sync in/out for drum machines"],
    specs: [["Oscillators", "1 wavetable + sub"], ["Filter", "12 dB multimode"], ["Keys", "25 mini keys, velocity"], ["I/O", "Headphones, line out, sync in/out, USB-C MIDI"], ["Power", "6 × AA or USB-C, 2.5 W"], ["Size", "36 × 15 × 4.5 cm"], ["Weight", "1.4 kg"]],
    attrs: {Format: "Keyboard", Synthesis: "Wavetable", Polyphony: "Mono"},
    options: [colourOption("mint", "coral", "graphite")],
    stock: {mint: 12, coral: 0, graphite: 9}, weight: 1.9, added: "2026-10-02",
    look: {kind: "keyboard-synth", params: {accent: AMBER, led: AMBER, keys: 25, knobRows: 1, knobsPerRow: 4, cheeks: 0, screen: "oled", wheels: 0}},
    reviews: [
      review("Tomasz K.", 5, "Lives in my backpack", "I play it on the bus every morning. The speaker is tiny but honest, and the wavetables are full of character.", "2026-10-21"),
      review("Bea M.", 4, "Mint is adorable", "Ordered the mint for my daughter and keep stealing it. Mini keys take some getting used to.", "2026-11-04"),
      review("Rafael D.", 5, "Better than it has any right to be", "Synced it to my drum machine and made a whole track on a picnic blanket. Bass sounds are surprisingly fat.", "2026-11-28"),
      review("Lou F.", 3, "Wanted coral, got waitlisted", "The synth is great, but the coral sold out the day I ordered. Graphite is fine, just less fun.", "2026-12-06"),
    ],
  }),

  // ---------------------------------------------------------------- Desktop Synths
  product({
    id: "glowworm-mono", name: "Glowworm Mono", brand: "Fernwire", category: "Desktop Synths",
    tags: ["analog", "mono", "bass", "compact"], price: 499,
    summary: "A compact analog bass and lead box with eight big knobs and a filter that glows when it self-oscillates.",
    description: "Glowworm is a single analog voice built for bass: one oscillator with a sub, a resonant low-pass filter and a punchy envelope. Eight knobs, no screen, nothing to learn. When the filter starts to sing, an amber LED under the cutoff knob glows brighter.\n\nPlay it from any MIDI keyboard or sequencer, or patch it with the CV inputs on the back.",
    features: ["Analog VCO with sub-oscillator", "Resonant 24 dB low-pass filter", "Amber glow LED follows filter resonance", "Eight knobs, no menus", "MIDI and CV/gate inputs", "Steel case, rubber feet"],
    specs: [["Oscillators", "1 analog VCO + sub"], ["Filter", "24 dB/oct low-pass"], ["Envelope", "AD with sustain switch"], ["I/O", "Line out, headphones, MIDI in, CV/gate in"], ["Power", "12 V DC, 400 mA"], ["Size", "22 × 14 × 5 cm"], ["Weight", "1.2 kg"]],
    attrs: {Format: "Desktop", Synthesis: "Analog subtractive", Polyphony: "Mono"},
    options: [colourOption("graphite", "sunburst", "mint")],
    stock: {graphite: 10, sunburst: 4, mint: 2}, weight: 1.6, added: "2026-02-10",
    look: {kind: "desktop-synth", params: {accent: AMBER, led: AMBER, knobCols: 4, knobRows: 2, sliders: 0, screen: "none", wedge: 0, cheeks: 0}},
    reviews: [
      review("Kwame O.", 5, "Bass for days", "Plugged it into my sequencer and the low end shook the windows. Eight knobs, zero regrets.", "2026-03-09"),
      review("Ilse J.", 5, "The glow is not a gimmick", "Watching the LED brighten as the filter screams is weirdly helpful. I can see when I'm about to go too far.", "2026-05-17"),
      review("Nate R.", 4, "Wish it had a second oscillator", "It's one voice, one oscillator. Perfect at what it does, but leads can sound a bit thin.", "2026-08-01"),
    ],
  }),
  product({
    id: "tidepool-wavetable", name: "Tidepool", brand: "Glasshouse Audio", category: "Desktop Synths",
    tags: ["wavetable", "polyphonic", "oled", "wood cheeks"], price: 1149, compareAt: 1299, badges: ["Staff pick"],
    summary: "An 8-voice wavetable desktop synth in an angled wedge with a bright OLED that shows the waves morphing.",
    description: "Tidepool scans through wavetables the way light moves through water — slowly, with surprising colours. Three rows of knobs cover two wavetable oscillators, an analog-modelled filter, three envelopes and four LFOs, while the OLED draws the current wave in 3D as you sweep it.\n\nThe wedge case tilts the panel towards you, and the oak side cheeks keep it from sliding around the desk. Import your own wavetables over USB.",
    features: ["8 voices, 2 wavetable oscillators each", "OLED shows the wavetable in 3D as it morphs", "Analog-modelled filter with 6 modes", "4 LFOs, 3 envelopes, 16-slot mod matrix", "Import custom wavetables over USB", "Angled wedge case with oak cheeks"],
    specs: [["Synthesis", "Wavetable, 2 osc per voice"], ["Polyphony", "8 voices"], ["Filter", "6-mode modelled filter"], ["Modulation", "4 LFO, 3 ENV, 16-slot matrix"], ["I/O", "Stereo out, headphones, MIDI in/out, USB-C, CV in × 2"], ["Power", "12 V DC, 1 A"], ["Size", "42 × 24 × 9 cm"], ["Weight", "2.6 kg"]],
    attrs: {Format: "Desktop", Synthesis: "Wavetable", Polyphony: "8-voice"},
    options: [colourOption("indigo", "moonlight")],
    stock: {indigo: 5, moonlight: 7}, weight: 3.1, added: "2026-04-18",
    look: {kind: "desktop-synth", params: {accent: MINT, led: MINT, knobCols: 6, knobRows: 3, sliders: 0, screen: "oled", wedge: 1, cheeks: 1}},
    reviews: [
      review("Sofia E.", 5, "The screen is hypnotic", "I've spent more time watching the waves fold than making music. When I do make music, it sounds huge.", "2026-05-24"),
      review("Arjun M.", 5, "Pads like weather", "Slow LFOs on the wave position give pads that never repeat. Perfect for film score sketches.", "2026-07-30"),
      review("Greta H.", 4, "Mod matrix needs a manual", "Everything on the panel is obvious; the mod matrix less so. Once learned, it's deep.", "2026-09-08"),
      review("Malik T.", 4, "Great at the sale price", "Full price felt steep, on sale it's a steal. The oak cheeks look much nicer than the photos.", "2026-11-20"),
    ],
  }),
  product({
    id: "firefly-granular", name: "Firefly Granular", brand: "Night Orchard", category: "Desktop Synths",
    tags: ["granular", "sampler", "ambient", "sliders"], price: 749, badges: ["New"],
    summary: "A granular sampler with six sliders that scatter any recording into a swarm of glowing sparks.",
    description: "Record a voice, a kettle, a guitar chord — Firefly chops it into hundreds of tiny grains and lets you fling them around with six sliders: position, size, density, pitch, spray and stereo width. The OLED draws each grain as a little firefly over the waveform.\n\nFour voices let you play the cloud from a keyboard, and the freeze button holds the current moment forever.",
    features: ["Granular engine, up to 128 grains per voice", "Six sliders for hands-on grain control", "Built-in mic and line input for sampling", "Freeze button holds the current cloud", "OLED draws each grain over the waveform", "4-voice playback from MIDI"],
    specs: [["Synthesis", "Granular sampling"], ["Polyphony", "4 voices"], ["Sample memory", "4 minutes stereo, 32 slots"], ["I/O", "Stereo in/out, mic, headphones, MIDI in, USB-C"], ["Power", "USB-C PD, 9 W"], ["Size", "30 × 17 × 4 cm"], ["Weight", "1.1 kg"]],
    attrs: {Format: "Desktop", Synthesis: "Granular", Polyphony: "4-voice"},
    options: [colourOption("coral", "graphite")],
    stock: {coral: 6, graphite: 8}, weight: 1.4, added: "2026-11-12",
    look: {kind: "desktop-synth", params: {accent: MINT, led: AMBER, knobCols: 5, knobRows: 1, sliders: 6, screen: "oled", wedge: 0, cheeks: 0}},
    reviews: [
      review("Elif Y.", 5, "My kettle is now a choir", "Sampled the kettle boiling, froze it, played it as a pad. I can't stop sampling things in the kitchen.", "2026-11-25"),
      review("Bram V.", 4, "Sliders are perfect for this", "Moving three grain sliders at once is the most expressive thing I own. The mic is a bit noisy.", "2026-12-04"),
      review("June K.", 5, "Ambient heaven", "Everything I feed it comes out sounding like a misty forest at night. Coral finish is lovely.", "2026-12-15"),
    ],
  }),
  product({
    id: "lanternfish-duo", name: "Lanternfish Duo", brand: "Lantern Circuits", category: "Desktop Synths",
    tags: ["analog", "paraphonic", "limited edition", "wood cheeks"], price: 1290, badges: ["Limited"],
    summary: "A limited run of 200: a two-voice paraphonic analog wedge with sixteen knobs and two glide sliders.",
    description: "Lanternfish Duo is two independent analog voices that can play as one fat unison mono or split into a two-note paraphonic synth. Sixteen knobs and two glide sliders sit on a wedge panel with mahogany cheeks, each unit numbered by hand on the back.\n\nThe run of 200 sold out quickly. We may make one more batch next year — leave your email in the shop and we'll let you know.",
    features: ["Two analog voices, unison or paraphonic", "Dual state-variable filters", "Two glide sliders, one per voice", "Hand-numbered limited run of 200", "Mahogany cheeks, wedge panel", "MIDI and CV/gate for each voice"],
    specs: [["Oscillators", "4 analog VCOs (2 per voice)"], ["Filter", "2 × 12 dB state-variable"], ["Polyphony", "Paraphonic, 2 voices"], ["I/O", "2 × line out, headphones, MIDI in, 2 × CV/gate in"], ["Power", "12 V DC, 1 A"], ["Size", "44 × 22 × 10 cm"], ["Weight", "3.2 kg"]],
    attrs: {Format: "Desktop", Synthesis: "Analog subtractive", Polyphony: "Paraphonic"},
    options: [colourOption("moonlight", "sunburst")],
    stock: {moonlight: 0, sunburst: 0}, weight: 3.6, added: "2026-05-27",
    look: {kind: "desktop-synth", params: {accent: CORAL, led: AMBER, knobCols: 8, knobRows: 2, sliders: 2, screen: "none", wedge: 1, cheeks: 1}},
    reviews: [
      review("Pavel S.", 5, "Got number 117", "Unison mode is the fattest sound in my studio. The hand-written serial on the back is a lovely touch.", "2026-06-14"),
      review("Anouk B.", 5, "Glide sliders are genius", "Different glide on each voice makes the two notes chase each other. Nothing else does that.", "2026-07-21"),
      review("Teo R.", 4, "Wish I'd ordered two", "Sold out before my friend could get one. Sounds superb; the power supply is a bit flimsy.", "2026-09-02"),
    ],
  }),

  // ---------------------------------------------------------------- Drum Machines
  product({
    id: "beetle-kit-16", name: "Beetle Kit 16", brand: "Lantern Circuits", category: "Drum Machines",
    tags: ["drums", "hybrid", "pads", "sequencer"], price: 649,
    summary: "A hybrid drum machine with eight analog and sample voices, sixteen colour-coded pads and a swing knob that grooves.",
    description: "Beetle Kit pairs an analog kick, snare and tom with five sample voices you can load from USB. Sixteen pressure-sensitive pads light up in four colours — one per row of voices — so you always know what you're hitting.\n\nThe sequencer records live or by step, with per-step probability, ratchets and a swing knob tuned to feel human rather than mathematical.",
    features: ["3 analog + 5 sample drum voices", "16 velocity and pressure pads in four colours", "Per-step probability, ratchets and parameter locks", "Swing knob tuned by ear", "Load your own samples over USB", "Individual outs for kick and snare"],
    specs: [["Voices", "3 analog + 5 sample-based"], ["Pads", "16, velocity and pressure, RGB"], ["Sequencer", "64 steps, 128 patterns"], ["I/O", "Stereo out, 2 individual outs, headphones, MIDI in/out, sync in/out, USB-C"], ["Power", "12 V DC, 1.2 A"], ["Size", "32 × 26 × 6 cm"], ["Weight", "1.9 kg"]],
    attrs: {Format: "Desktop", Synthesis: "Hybrid", Polyphony: "8-voice"},
    options: [colourOption("graphite", "indigo")],
    stock: {graphite: 7, indigo: 9}, weight: 2.4, added: "2026-03-30",
    look: {kind: "drum-machine", params: {accent: AMBER, led: AMBER, padRows: 4, padColours: [CORAL, AMBER, MINT, SKY], knobs: 8, screen: "oled"}},
    reviews: [
      review("Dario F.", 5, "The kick is huge", "That analog kick sits under everything. Five sample voices is plenty when the analog ones sound this good.", "2026-04-27"),
      review("Yuki S.", 5, "Probability changed my beats", "Set the hi-hat to 70% and suddenly the loop breathes. It never sounds like a robot.", "2026-06-08"),
      review("Morgan A.", 4, "Pads could be firmer", "Pressure sensitivity is great, but the pads feel a bit squishy for finger drumming fast rolls.", "2026-08-16"),
      review("Lina Z.", 5, "Colours really help", "Coral for kicks, amber for snares, mint for hats. I can play it in the dark at gigs.", "2026-10-25"),
    ],
  }),
  product({
    id: "cricket-pocket-drums", name: "Cricket Pocket Drums", brand: "Voltage Garden", category: "Drum Machines",
    tags: ["drums", "samples", "portable", "battery"], price: 279, compareAt: 319,
    summary: "A pocket sample drum machine with eight pads, four knobs and a speaker — beats anywhere, on two AA batteries.",
    description: "Cricket fits in a jacket pocket and still makes real beats: four sample voices, 120 built-in kits and eight pads in amber and mint. Record a pattern, tweak tune and decay with the four knobs, and chain patterns into a song.\n\nSync it to Pocket Sprout or any gear with a sync jack, and it becomes the heart of a tiny battery-powered studio.",
    features: ["4 sample voices, 120 kits built in", "8 pads in two colour rows", "16-step sequencer with song chaining", "Built-in speaker", "Runs on 2 × AA or USB-C", "Sync in/out"],
    specs: [["Voices", "4 sample-based"], ["Pads", "8, velocity"], ["Sequencer", "16 steps, 64 patterns"], ["I/O", "Headphones/line out, sync in/out, USB-C"], ["Power", "2 × AA or USB-C, 1 W"], ["Size", "17 × 11 × 3 cm"], ["Weight", "0.4 kg"]],
    attrs: {Format: "Desktop", Synthesis: "Sample-based", Polyphony: "4-voice"},
    options: [colourOption("coral", "mint", "moonlight")],
    stock: {coral: 14, mint: 3, moonlight: 5}, weight: 0.7, added: "2026-08-08",
    look: {kind: "drum-machine", params: {accent: MINT, led: AMBER, padRows: 2, padColours: [AMBER, MINT], knobs: 4, screen: "leds"}},
    reviews: [
      review("Sam W.", 5, "Beats in the park", "Paired it with a Pocket Sprout and jammed under a tree all afternoon. Battery life is excellent.", "2026-08-29"),
      review("Iris P.", 4, "Kits are better than expected", "The lo-fi kits are full of crunch. Eight pads means some shuffling, but it keeps things simple.", "2026-10-07"),
      review("Hugo L.", 3, "Speaker is just for fun", "Great little sequencer, but the speaker has no bass at all. Use headphones and it's a different machine.", "2026-11-14"),
      review("Noor A.", 5, "Gift that got me hooked", "Bought it as a toy for my nephew, ended up buying a second one for me. The coral is so cheerful.", "2026-12-01"),
    ],
  }),

  // ---------------------------------------------------------------- Eurorack
  product({
    id: "root-vco", name: "Root VCO", brand: "Fernwire", category: "Eurorack",
    tags: ["eurorack", "oscillator", "analog", "through-zero fm"], price: 229,
    summary: "A 10 HP analog oscillator with through-zero FM, sync and a wave knob that morphs sine to saw to square.",
    description: "Every patch needs a root. This analog VCO tracks five octaves cleanly, morphs smoothly from sine through triangle and saw to square, and does through-zero FM for bell tones that stay in tune.\n\nThe panel has room to breathe: three big knobs, two small trims and seven jacks with clear legends you can read in a dark room.",
    features: ["Analog core, 5-octave V/oct tracking", "Wave morph: sine → triangle → saw → square", "Linear through-zero FM", "Hard and soft sync", "Pulse width with CV", "Reverse-power protected"],
    specs: [["Width", "10 HP"], ["Depth", "28 mm (skiff friendly)"], ["Oscillators", "1 analog VCO, morphing"], ["Inputs", "V/oct, FM, PW, sync"], ["Outputs", "Morph out, sub out, sine out"], ["Power", "+12 V 55 mA, −12 V 45 mA"]],
    attrs: {Format: "Eurorack", Synthesis: "Analog subtractive", Polyphony: "Mono"},
    stock: {"": 11}, weight: 0.25, added: "2026-02-25",
    look: {kind: "eurorack-module", params: {colour: "#1d1f26", accent: MOON, legend: "#f3efe6", hp: 10, knobs: 3, smallKnobs: 2, sliders: 0, jacks: 7, labels: ["TUNE", "FM", "WAVE", "FINE", "PW", "V/OCT", "SYNC", "OUT"], title: "ROOT"}},
    reviews: [
      review("Aaron N.", 5, "Tracks like a dream", "Five octaves dead on after warm-up. The morph knob is the smoothest I've used.", "2026-03-18"),
      review("Clara M.", 5, "Through-zero bells", "Two of these, one FM-ing the other, and I get clean FM bells in an analog rack. Brilliant.", "2026-05-29"),
      review("Viktor H.", 4, "Clear panel, nice knobs", "Legends are easy to read under low light. Would love a dedicated triangle output.", "2026-09-27"),
    ],
  }),
  product({
    id: "canopy-dual-filter", name: "Canopy Dual Filter", brand: "Night Orchard", category: "Eurorack",
    tags: ["eurorack", "filter", "stereo", "drive"], price: 259,
    summary: "Two analog filters in 12 HP — run them in series, parallel or stereo, with a drive knob that adds warmth.",
    description: "Canopy is two state-variable filters that can work alone, in series for steep slopes, or in parallel for vowel-like formants. A single Span knob spreads their cutoffs apart, so one gesture opens a whole forest of tone.\n\nThe silver panel with deep indigo legends is easy to spot in a crowded rack.",
    features: ["Two analog state-variable filters", "Series, parallel and stereo modes", "Span knob spreads both cutoffs", "Low-pass and band-pass outputs", "Drive stage before the filters", "Self-oscillates cleanly"],
    specs: [["Width", "12 HP"], ["Depth", "32 mm"], ["Filter", "2 × 12 dB SVF, LP/BP"], ["Inputs", "2 audio, 2 cutoff CV, span CV"], ["Outputs", "2 × LP, 2 × BP"], ["Power", "+12 V 60 mA, −12 V 60 mA"]],
    attrs: {Format: "Eurorack", Synthesis: "Analog subtractive", Polyphony: "Mono"},
    stock: {"": 2}, weight: 0.3, added: "2026-07-09",
    look: {kind: "eurorack-module", params: {colour: MOON, accent: "#2c3166", legend: INK, hp: 12, knobs: 4, smallKnobs: 2, sliders: 0, jacks: 8, labels: ["CUTOFF", "RES", "SPAN", "DRIVE", "CV", "MODE", "IN", "LP", "BP"], title: "CANOPY"}},
    reviews: [
      review("Bettina O.", 5, "Span knob is magic", "One knob takes it from mellow to vocal to screaming. Parallel mode makes drums sound like they're talking.", "2026-08-04"),
      review("Ravi C.", 4, "Bright panel, bright sound", "Very musical resonance. The silver panel picks up fingerprints though.", "2026-10-18"),
      review("Odile F.", 5, "Stereo mode on pads", "Running a stereo pad through it with the span slowly moving is gorgeous. Only two left — grab one.", "2026-12-09"),
    ],
  }),
  product({
    id: "mycelium-grain-cloud", name: "Mycelium Grain Cloud", brand: "Glasshouse Audio", category: "Eurorack",
    tags: ["eurorack", "granular", "texture", "stereo"], price: 389, badges: ["Staff pick"],
    summary: "A 16 HP granular texture module: freeze, smear and scatter anything you feed it into a stereo cloud.",
    description: "Mycelium listens to whatever you patch into it and spreads it out like roots through soil — tiny grains of sound, pitched, reversed and scattered across the stereo field. Two sliders set size and density; four big knobs shape pitch, spray, position and mix.\n\nClock it from your sequencer and the grains lock to the beat. Hit Freeze and the cloud hangs in the air while you play over it.",
    features: ["Stereo granular processor, 8 s buffer", "Freeze, reverse and pitch per grain", "Size and density sliders", "Clock input locks grains to tempo", "CV over every main parameter", "Dry/wet mix knob"],
    specs: [["Width", "16 HP"], ["Depth", "24 mm"], ["Processing", "Granular, 8 s stereo buffer, 48 kHz"], ["Inputs", "Stereo in, clock, freeze gate, 6 CV"], ["Outputs", "Stereo out"], ["Power", "+12 V 120 mA, −12 V 20 mA"]],
    attrs: {Format: "Eurorack", Synthesis: "Granular", Polyphony: "Mono"},
    stock: {"": 1}, weight: 0.35, added: "2026-09-19",
    look: {kind: "eurorack-module", params: {colour: "#2c3166", accent: MINT, legend: "#ffd59a", hp: 16, knobs: 4, smallKnobs: 4, sliders: 2, jacks: 10, labels: ["GRAIN", "PITCH", "SPRAY", "MIX", "SIZE", "DENS", "CLK", "FRZ", "IN", "OUT"], title: "MYCELIUM"}},
    reviews: [
      review("Esme G.", 5, "Turns anything into weather", "I patched a plucky sequence in and got a slow-moving storm out. The freeze gate is pure joy.", "2026-10-05"),
      review("Lukas W.", 5, "Best module in my case", "Clocked grains make rhythmic glitches; free grains make ambient fog. Both are wonderful.", "2026-11-11"),
      review("Mira D.", 4, "Takes some learning", "The interplay between size and density takes a while to understand. Worth the effort.", "2026-12-12"),
    ],
  }),
  product({
    id: "greenhouse-84-case", name: "Greenhouse 84 Case", brand: "Voltage Garden", category: "Eurorack",
    tags: ["eurorack", "case", "powered", "wood cheeks"], price: 549,
    summary: "A powered two-row 84 HP Eurorack case with oak sides, a quiet linear-feel supply and room to grow.",
    description: "Greenhouse is where a modular system takes root. Two rows of 84 HP with threaded rails, a low-noise power supply with 2 A on the +12 V rail, and oak side cheeks that match our keyboards.\n\nIt ships empty — our photos show it filled with a sample garden of modules for scale.",
    features: ["2 rows × 84 HP, threaded sliding nuts", "Low-noise supply: +12 V 2 A, −12 V 1 A, +5 V 1 A", "20 flying power headers", "Solid oak side cheeks", "Detachable lid for travel", "Ships empty; modules not included"],
    specs: [["Capacity", "2 × 84 HP (168 HP)"], ["Depth", "65 mm usable"], ["Power", "+12 V 2 A, −12 V 1 A, +5 V 1 A"], ["Headers", "20 × 16-pin"], ["Size", "48 × 30 × 13 cm"], ["Weight", "5.4 kg"]],
    attrs: {Format: "Eurorack"},
    options: [colourOption("graphite", "indigo")],
    stock: {graphite: 4, indigo: 0}, weight: 6.5, added: "2026-05-05",
    look: {kind: "case", params: {accent: AMBER, hp: 84, rows: 2, cheeks: 1, fill: 0.85}},
    reviews: [
      review("Henrik J.", 5, "Silent and solid", "No hum at all, even with my noisiest oscillators. The oak sides look lovely next to my Nightjar.", "2026-06-11"),
      review("Paula T.", 4, "Indigo please come back", "Wanted indigo, settled for graphite. Build quality is excellent and the rails are easy to work with.", "2026-08-19"),
      review("Chidi E.", 5, "Room to grow", "Started with four modules, now it's almost full. Two rows is the right size for a first case.", "2026-10-30"),
      review("Marta S.", 3, "Lid is fiddly", "The case is great, but the travel lid takes a while to latch on. Fine for home use.", "2026-11-23"),
    ],
  }),

  // ---------------------------------------------------------------- Sequencers
  product({
    id: "trellis-16", name: "Trellis 16", brand: "Lantern Circuits", category: "Sequencers",
    tags: ["sequencer", "step", "cv", "midi"], price: 449,
    summary: "A 16-step sequencer with a knob over every step, amber step lights and CV and MIDI out.",
    description: "Trellis is the classic analog-style step sequencer: sixteen steps in a row, a knob above each one to set its pitch, and an amber light that walks across as it plays. Turn a knob while it runs and the melody changes under your fingers.\n\nIt speaks MIDI and CV, so it can drive a keyboard, a desktop synth and your Eurorack all at once.",
    features: ["16 steps, one knob and button per step", "Amber running-light step display", "Per-step gate, glide and ratchet", "Scale quantiser with 12 scales", "CV/gate and MIDI out", "Clock in/out and reset"],
    specs: [["Steps", "16 (chain to 64)"], ["Outputs", "CV, gate, MIDI out, USB-C MIDI"], ["Clock", "Internal 20–300 BPM, clock in/out, reset"], ["Patterns", "32"], ["Power", "12 V DC, 500 mA"], ["Size", "44 × 14 × 5 cm"], ["Weight", "1.3 kg"]],
    attrs: {Format: "Desktop"},
    options: [colourOption("indigo", "moonlight")],
    stock: {indigo: 8, moonlight: 5}, weight: 1.8, added: "2026-06-21",
    look: {kind: "sequencer", params: {accent: MINT, led: AMBER, steps: 16, rows: 1, stepKnobs: 1}},
    reviews: [
      review("Oskar L.", 5, "Melodies by accident", "I twist random knobs while it plays and keep stumbling into hooks. The scale quantiser keeps it musical.", "2026-07-26"),
      review("Freya N.", 5, "Drives everything", "MIDI to the Mothlight, CV to my rack, same pattern. It's become the conductor of my studio.", "2026-09-21"),
      review("Basil P.", 4, "Knobs a bit close together", "With big fingers it's easy to nudge a neighbour. Otherwise a lovely, immediate sequencer.", "2026-11-17"),
    ],
  }),
  product({
    id: "vine-pattern-grid", name: "Vine Pattern Grid", brand: "Fernwire", category: "Sequencers",
    tags: ["sequencer", "grid", "polyrhythm", "midi"], price: 599, compareAt: 679,
    summary: "An 8 × 4 grid sequencer for four tracks that grow at different lengths, like vines around a trellis.",
    description: "Vine gives four tracks their own row of eight light-up buttons, and each track can run at its own length and speed. Set one to 5 steps, another to 7, and the patterns twist around each other for hours before they repeat.\n\nUse it for drums, melodies or modulation; every track outputs MIDI, and two have CV and gate.",
    features: ["4 tracks × 8 buttons, page up to 64 steps", "Independent length and clock divide per track", "Euclidean fill on any track", "Mutate button for gentle variations", "MIDI out on all tracks, CV/gate on two", "Coral step LEDs readable in daylight"],
    specs: [["Tracks", "4"], ["Steps", "8 per page, up to 64"], ["Outputs", "MIDI out, USB-C MIDI, 2 × CV/gate"], ["Clock", "Internal, clock in/out, reset"], ["Power", "12 V DC, 600 mA"], ["Size", "30 × 22 × 5 cm"], ["Weight", "1.1 kg"]],
    attrs: {Format: "Desktop"},
    options: [colourOption("graphite", "mint")],
    stock: {graphite: 6, mint: 2}, weight: 1.5, added: "2026-10-28",
    look: {kind: "sequencer", params: {accent: CORAL, led: CORAL, steps: 8, rows: 4, stepKnobs: 0}},
    reviews: [
      review("Zara H.", 5, "Polyrhythms without maths", "5 against 7 against 4, and it just grooves. The mutate button is my favourite button in the studio.", "2026-11-08"),
      review("Emil K.", 4, "Wants more CV outs", "Brilliant for MIDI. With only two CV tracks my rack gets a bit jealous.", "2026-11-30"),
      review("Adele R.", 5, "Euclidean fill is addictive", "Turn one knob, get a perfect African bell pattern. I've written more drum parts this month than all year.", "2026-12-14"),
    ],
  }),

  // ---------------------------------------------------------------- Accessories
  product({
    id: "tendril-patch-cables", name: "Tendril Patch Cables (8-pack)", brand: "Voltage Garden", category: "Accessories",
    tags: ["cables", "eurorack", "3.5 mm", "colourful"], price: 22,
    summary: "Eight soft, tangle-resistant 3.5 mm patch cables in a colour-mixed bundle, in three lengths.",
    description: "Tendril cables are thin, flexible and covered in a matte silicone jacket that never kinks or curls. The nickel jacks grip firmly without wearing out your module sockets.\n\nEach pack mixes eight colours around one lead shade, so you can colour-code audio, CV and gates at a glance.",
    features: ["8 cables per pack, mixed colours", "Soft silicone jacket, no memory curl", "Nickel-plated 3.5 mm mono jacks", "Strain-relieved moulded ends", "15, 30 or 60 cm lengths", "Lifetime replacement on broken ends"],
    specs: [["Connector", "3.5 mm TS (mono)"], ["Cable", "Silicone jacket, 3 mm"], ["Lengths", "15 / 30 / 60 cm"], ["Count", "8 per pack"], ["Weight", "90–180 g per pack"]],
    attrs: {Format: "Accessory"},
    options: [
      {name: "Colour", values: [{id: "coral-mix", label: "Coral mix", swatch: CORAL}, {id: "mint-mix", label: "Mint mix", swatch: MINT}, {id: "moonlight-mix", label: "Moonlight mix", swatch: MOON}]},
      {name: "Length", values: [{id: "15cm", label: "15 cm", priceDelta: 0}, {id: "30cm", label: "30 cm", priceDelta: 4}, {id: "60cm", label: "60 cm", priceDelta: 9}]},
    ],
    stock: {"coral-mix/15cm": 40, "coral-mix/30cm": 55, "coral-mix/60cm": 18, "mint-mix/15cm": 22, "mint-mix/30cm": 3, "mint-mix/60cm": 12, "moonlight-mix/15cm": 30, "moonlight-mix/30cm": 26, "moonlight-mix/60cm": 14},
    weight: 0.2, added: "2026-04-04",
    look: {kind: "patch-cables", params: {colours: [MINT, AMBER, SKY, MOON], count: 8}},
    reviews: [
      review("Gus T.", 5, "Like cooked spaghetti, in a good way", "So floppy they drape instead of springing out of the case. My patches finally look tidy.", "2026-05-08"),
      review("Leila F.", 5, "Colour coding works", "Coral for audio, mint for CV. I can follow a patch from across the room now.", "2026-07-17"),
      review("Rory B.", 4, "Get the 30 cm", "The 15 cm ones are too short to cross a 104 HP row. Quality is excellent.", "2026-09-05"),
      review("Ines K.", 2, "Jacks are tight at first", "On some cheap modules the jacks were very stiff to pull out for the first week. They loosened up, but be gentle.", "2026-10-22"),
    ],
  }),
  product({
    id: "night-shift-headphones", name: "Night Shift Studio Headphones", brand: "Glasshouse Audio", category: "Accessories",
    tags: ["headphones", "studio", "closed-back", "coiled cable"], price: 189,
    summary: "Closed-back studio headphones with soft protein-leather cushions and a coiled cable, tuned flat for late-night mixing.",
    description: "When the house is asleep, Night Shift lets you keep working. Closed-back cups block the room, 45 mm drivers stay flat from deep sub-bass to crisp highs, and memory-foam cushions are comfortable for a four-hour session.\n\nThe coiled cable detaches, and the amber trim ring is easy to find on a dark desk.",
    features: ["Closed-back, 45 mm drivers", "Flat studio tuning, 10 Hz–28 kHz", "Memory-foam protein-leather cushions", "Detachable coiled cable, 3.5 mm with 6.35 mm adapter", "Folding hinges and soft case", "Replaceable cushions and headband pad"],
    specs: [["Type", "Closed-back, over-ear"], ["Driver", "45 mm dynamic"], ["Response", "10 Hz – 28 kHz"], ["Impedance", "38 Ω"], ["Cable", "Coiled 1.2–3 m, detachable"], ["Weight", "290 g"]],
    attrs: {Format: "Accessory"},
    options: [colourOption("graphite", "moonlight", "coral")],
    stock: {graphite: 15, moonlight: 6, coral: 3}, weight: 0.45, added: "2026-08-26",
    look: {kind: "headphones", params: {accent: AMBER, cushion: "#1c1d22", cable: 1}},
    reviews: [
      review("Theo M.", 5, "Mixes translate", "My bass levels finally sound the same on the car stereo. Flat but never boring.", "2026-09-12"),
      review("Nadia V.", 4, "Comfy for hours", "Wore them through a six-hour session. They get a little warm, as closed-backs do.", "2026-10-15"),
      review("Kai O.", 5, "Coral is a vibe", "Matches my Cricket perfectly. Sound is clean and the coiled cable doesn't tangle.", "2026-11-26"),
    ],
  }),
];

export default {
  id: "voltage",
  name: "Voltage Garden Instruments",
  short: "Voltage Garden",
  tagline: "Synthesizers grown after dark.",
  about: "Voltage Garden Instruments is a small fictional synth shop above a greenhouse, open late. We stock keyboards, desktop synths, drum machines and Eurorack from a handful of independent makers, plus a few instruments of our own. Everything on the shelf has been patched, played and loved in our night studio before it ships, and we answer questions about filters and voltage at any hour.",
  family: "nocturne",
  hero: {
    title: "Instruments for the night shift",
    subtitle: "Analog keyboards, desktop synths and Eurorack — tested after dark in our studio, shipped with a patch cable or two.",
    cta: "Shop keyboards",
    category: "Keyboards",
  },
  categories: ["Keyboards", "Desktop Synths", "Drum Machines", "Eurorack", "Sequencers", "Accessories"],
  facets: [
    {key: "category", label: "Category"},
    {key: "attr:Format", label: "Format"},
    {key: "attr:Synthesis", label: "Synthesis"},
    {key: "attr:Polyphony", label: "Polyphony"},
    {key: "brand", label: "Maker"},
    {key: "option:Colour", label: "Finish"},
  ],
  promos: [
    {code: "NIGHTSHIFT10", type: "percent", value: 10, minSubtotal: 0, description: "10% off your order"},
    {code: "PATCHBAY25", type: "fixed", value: 25, minSubtotal: 250, description: "$25 off orders over $250"},
    {code: "FREEVOLTS", type: "shipping", value: 0, minSubtotal: 0, description: "Free standard shipping"},
  ],
  freeShippingOver: 199,
  products,
};
