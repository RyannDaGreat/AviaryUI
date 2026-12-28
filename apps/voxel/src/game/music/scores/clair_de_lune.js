/**
 * Clair de lune (Suite bergamasque, No. 3), Claude Debussy, 1905. Public domain.
 *
 * The notes are those of the Mutopia Project edition (typeset by Keith OHara from the E. Fromont first edition, plate E. 1404 F., public
 * domain): `clair_notes.js`, made by tools/score_from_midi.mjs. 72 bars of 9/8 in D flat major (the score has no other time signature; the
 * flowing middle part is eighteen sixteenths a bar, in groups of six). The performance below is read off the markings of the same edition:
 *
 *   bar  1  Andante tres expressif, pp, con sordina (the soft pedal; played here as the quiet level, the voice has no soft pedal)
 *   bar 15  Tempo rubato, pp; bar 19 "peu a peu, cresc. et anime"; bars 25-26 "diminuendo molto"
 *   bar 27  Un poco mosso, pp (the flowing arpeggios); bar 31 p; bar 35 cresc.
 *   bar 37  En animant, in C sharp minor, "piu cresc." to f in bar 41, dim. in bar 42
 *   bar 43  Calmato, pp, back in D flat major
 *   bar 51  a Tempo 1, ppp (the theme returns, an octave higher); bar 59 the theme once more in the middle register
 *   bar 66  morendo jusqu'a la fin, ppp
 *
 * The tempo is a dotted quarter (a "pulse": three to the bar) at about 66 a minute, as asked, and moves with the phrases: each phrase
 * widens into its cadence and starts again, the breath before Tempo rubato is the longest, and the end slows to a stop. Positions are
 * bar numbers (1 is the start of the first bar; 4.75 is three quarters into bar 4).
 */
import notes from "./clair_notes.js";

export default {
  id: "clair",
  title: "Clair de Lune",
  composer: "Claude Debussy",
  credit: "Claude Debussy, Clair de lune (Suite bergamasque), 1905, public domain. Notes from the Mutopia Project edition by Keith OHara (public domain).",
  key: {tonic: 1, mode: "major"},
  beatsPerBar: 4.5,
  beatsPerPulse: 1.5,
  preroll: 3,
  notes,
  tempo: [
    [1, 58], [1.7, 64], [3.4, 66], [4.75, 56], [5, 62], [6, 66], [7.4, 66], [8.7, 54],
    [9, 62], [10, 66], [13, 66], [13.8, 60], [14.8, 46],
    [15, 60], [16, 64], [18.9, 64], [24, 80], [24.7, 76], [25, 70], [26, 58], [26.85, 44],
    [27, 72], [32.7, 70], [33, 72], [36.7, 76], [37, 78], [41, 88], [42, 82], [42.8, 68],
    [43, 54], [46.7, 54], [47, 56], [50, 52], [50.8, 44],
    [51, 62], [52, 66], [54.4, 66], [54.8, 56], [55, 62], [56, 66], [57.5, 66], [58.8, 54],
    [59, 62], [60, 66], [63, 64], [64, 58], [65, 52], [65.9, 44],
    [66, 50], [69, 44], [71, 36], [72, 28],
  ],
  dynamics: [
    [1, "pp"], [13, "pp"], [13.6, "p"], [14.8, "pp"],
    [15, "pp"], [19, "pp"], [22, "mp"], [24, "mf"], [25, "f"], [27, "pp"],
    [31, "pp"], [31.1, "p"], [35, "p"], [37, "mp"], [41, "f"], [42, "f"], [42.9, "p"], [43, "pp"],
    [48, "pp"], [49.5, "p"], [50.9, "pp"],
    [51, "ppp"], [55, 0.24], [57, 0.28], [59, 0.22], [65, "ppp"],
    [66, "ppp"], [72, 0.12],
  ],
};
