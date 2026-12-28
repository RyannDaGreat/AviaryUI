/*
  Original tunes for the Tune Player, in the .tune text format (apps/player/tune.js). They go into /Music on every
  system's factory disk; open one in Jotter to read or change the score.
*/

export const TUNES = {
  "Iceberg Waltz.tune": `# Iceberg Waltz — a slow dance on the ice. Three beats a bar, eighth-note steps.
title: Iceberg Waltz
tempo: 168
steps: 2
lead: pulse 0.45 | E5 - - - G5 - | A5 - - - G5 E5 | F5 - - - A5 - | G5 - - - . . |
lead:            | E5 - G5 - C6 - | B5 - A5 - E5 - | F5 - E5 - D5 - | C5 - - - . . |
lead:            | A5 - - - C6 - | G5 - - - E5 - | F5 - A5 - D6 - | B5 - - - G5 - |
lead:            | C6 - B5 - A5 - | A5 - G5 - F5 - | D5 - E5 - F5 - | E5 - - - C5 - |
alto: organ 0.16 | . . E4 . E4 . | . . E4 . E4 . | . . F4 . F4 . | . . D4 . D4 . |
alto:            | . . E4 . E4 . | . . E4 . E4 . | . . F4 . F4 . | . . E4 . E4 . |
alto:            | . . F4 . F4 . | . . E4 . E4 . | . . F4 . F4 . | . . D4 . D4 . |
alto:            | . . E4 . E4 . | . . F4 . F4 . | . . F4 . F4 . | . . E4 . . . |
tenor: organ 0.16 | . . G4 . G4 . | . . A4 . A4 . | . . A4 . A4 . | . . G4 . G4 . |
tenor:            | . . G4 . G4 . | . . A4 . A4 . | . . A4 . A4 . | . . G4 . G4 . |
tenor:            | . . A4 . A4 . | . . G4 . G4 . | . . A4 . A4 . | . . G4 . G4 . |
tenor:            | . . A4 . A4 . | . . A4 . A4 . | . . B4 . B4 . | . . G4 . . . |
bass: triangle 0.7 | C3 - . . G2 . | A2 - . . E3 . | F2 - . . C3 . | G2 - . . D3 . |
bass:              | C3 - . . G2 . | A2 - . . E3 . | D3 - . . G2 . | C3 - . . G2 . |
bass:              | F2 - . . C3 . | C3 - . . G2 . | D3 - . . A2 . | G2 - . . D3 . |
bass:              | A2 - . . E3 . | F2 - . . C3 . | G2 - . . G2 . | C3 - - - . . |
`,

  "Penguin Parade.tune": `# Penguin Parade — a brisk march across the rookery. Sixteenth-note steps, played twice.
title: Penguin Parade
tempo: 120
steps: 4
lead: square 0.4 | [ G4 - B4 - D5 - - - B4 - D5 - G5 - - - | E5 - - - C5 - E5 - G5 - - - E5 - C5 - |
lead:              F#5 - - - D5 - F#5 - A5 - - - F#5 - D5 - | G5 - - - D5 - B4 - G4 - - - . . . . |
lead:              B4 - B4 - C5 - D5 - D5 - C5 - B4 - A4 - | G4 - G4 - A4 - B4 - B4 - - - A4 - - - |
lead:              E5 - - - D5 - C5 - B4 - - - A4 - - - | G4 - - - - - - - . . . . . . . . ]x2
bass: triangle 0.8 | [ G2 - . . D3 - . . G2 - . . D3 - . . | C3 - . . G2 - . . C3 - . . G2 - . . |
bass:                D3 - . . A2 - . . D3 - . . A2 - . . | G2 - . . D3 - . . G2 - . . D3 - . . |
bass:                G2 - . . D3 - . . G2 - . . D3 - . . | E2 - . . B2 - . . E2 - . . B2 - . . |
bass:                C3 - . . C3 - . . D3 - . . D3 - . . | G2 - . . D3 - . . G2 - - - . . . . ]x2
drums: noise 0.5 | [ [ k . h . s . h . k . h . s . h h ]x7 | k . . . s . s . k . k . c . . . ]x2
`,

  "Aurora.tune": `# Aurora — slow arpeggios under the polar lights.
title: Aurora
tempo: 76
steps: 4
arp: sine 0.35 | [ A4 C5 E5 A5 E5 C5 A4 C5 E5 A5 C6 A5 E5 C5 A4 E4 | F4 A4 C5 F5 C5 A4 F4 A4 C5 F5 A5 F5 C5 A4 F4 C4 |
arp:              C4 E4 G4 C5 G4 E4 C4 E4 G4 C5 E5 C5 G4 E4 C4 G3 | G3 B3 D4 G4 D4 B3 G3 B3 D4 G4 B4 G4 D4 B3 G3 D3 ]x2
pad1: organ 0.12 | [ A3 - - - - - - - - - - - - - - - | F3 - - - - - - - - - - - - - - - | C4 - - - - - - - - - - - - - - - | G3 - - - - - - - - - - - - - - - ]x2
pad2: organ 0.12 | [ C4 - - - - - - - - - - - - - - - | A3 - - - - - - - - - - - - - - - | E4 - - - - - - - - - - - - - - - | B3 - - - - - - - - - - - - - - - ]x2
pad3: organ 0.10 | [ E4 - - - - - - - - - - - - - - - | C4 - - - - - - - - - - - - - - - | G4 - - - - - - - - - - - - - - - | D4 - - - - - - - - - - - - - - - ]x2
melody: triangle 0.5 | E5 - - - - - - - D5 - - - C5 - - - | A4 - - - - - - - C5 - - - - - - - | G5 - - - - - - - E5 - - - D5 - - - | D5 - - - - - - - . . . . . . . . |
melody:              | A5 - - - - - - - G5 - - - E5 - - - | F5 - - - - - - - E5 - - - C5 - - - | E5 - - - G5 - - - C6 - - - - - - - | B5 - - - - - - - - - - - . . . . |
`,

  "Krill Funk.tune": `# Krill Funk — a syncopated groove from the deep.
title: Krill Funk
tempo: 104
steps: 4
bass: sawtooth 0.55 | [ E2 - . E2 . . G2 . A2 - . A2 B2 . D3 E3 | E2 - . E2 . . G2 . A2 - . G2 . E2 D2 . ]x5
drums: noise 0.55   | [ k . h . s . h k . k h . s . h o ]x10
stab: pulse 0.2     | [ . . . . B4 . . . . . . . B4 . . . | . . . . B4 . . . . . A4 . . . G4 . ]x5
lead: square 0.32   | [ . . . . . . . . . . . . . . . . ]x2 |
lead:               | [ E5 . G5 . A5 - G5 . E5 . D5 . E5 - - - | . . . . G5 . A5 . B5 - A5 . G5 . E5 . |
lead:                 D5 - E5 . G5 . E5 . D5 . B4 . D5 - - - | E5 - - - . . . . . . B4 . D5 . E5 . ]x2
`,

  "Snowfall Lullaby.tune": `# Snowfall Lullaby — a music box for long winter nights.
title: Snowfall Lullaby
tempo: 90
steps: 2
bell: sine 0.5 | A5 - C6 - A5 - | F5 - - - D5 - | C5 - F5 - A5 - | G5 - - - . . |
bell:          | A5 - C6 - A5 - | Bb5 - A5 - G5 - | E5 - G5 - Bb5 - | A5 - - - F5 - |
bell:          | D6 - C6 - A5 - | Bb5 - A5 - F5 - | G5 - A5 - Bb5 - | A5 - - - - - |
chime: triangle 0.25 | F4 A4 C5 A4 F4 A4 | D4 F4 Bb4 F4 D4 F4 | F4 A4 C5 A4 F4 A4 | E4 G4 C5 G4 E4 G4 |
chime:               | F4 A4 C5 A4 F4 A4 | D4 F4 Bb4 F4 D4 F4 | E4 G4 C5 G4 E4 G4 | F4 A4 C5 A4 F4 A4 |
chime:               | D4 F4 A4 F4 D4 F4 | D4 F4 Bb4 F4 D4 F4 | D4 G4 Bb4 G4 D4 G4 | F4 A4 C5 - - - |
bass: triangle 0.55 | F3 - - - C4 - | Bb2 - - - F3 - | F3 - - - C4 - | C3 - - - G3 - |
bass:               | F3 - - - C4 - | Bb2 - - - F3 - | C3 - - - G3 - | F3 - - - C4 - |
bass:               | D3 - - - A3 - | Bb2 - - - F3 - | G2 - - - D3 - | F2 - - - - - |
`,

  "Floe Rider.tune": `# Floe Rider — full speed across the pack ice.
title: Floe Rider
tempo: 150
steps: 4
lead: square 0.35 | A4 - C5 - E5 - A5 - G5 - E5 - C5 - E5 - | F5 - - - E5 - C5 - A4 - - - C5 - - - |
lead:             | G4 - C5 - E5 - G5 - F5 - E5 - D5 - E5 - | D5 - - - B4 - G4 - B4 - D5 - G5 - - - |
lead:             | A5 - - - G5 - A5 - C6 - B5 - A5 - G5 - | F5 - E5 - F5 - A5 - G5 - F5 - E5 - C5 - |
lead:             | E5 - G5 - C6 - G5 - E5 - G5 - C6 - E6 - | D6 - - - B5 - - - G5 - - - . . . . |
bass: sawtooth 0.5 | [ [ A2 . A3 . ]x4 | [ F2 . F3 . ]x4 | [ C3 . C4 . ]x4 | [ G2 . G3 . ]x4 ]x2
drums: noise 0.55  | c . h . s . h . k k h . s . h . | [ k . h . s . h . k k h . s . h . ]x6 | k . k . s . s . k k s s c . . . |
`,
};
