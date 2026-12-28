/**
 * The words of "Glass Harbor" (glass-harbor.js), one text per bar of melody, every syllable one note ("_" holds the vowel of the
 * note before). Original lyrics. A hyphen inside a word marks the syllable breaks the singer follows.
 * `agents/.scratchpad/websurge/bake_words.mjs glass-harbor` turns these into phonemes (glass-harbor_tokens.js): run it again after any change here.
 */
export const WORDS = {
  verseOne: [
    "The ice is still", "and the sky is pale", "Each small boat is sleep-ing", "on a sheet of glass",
    "a sil-ver light", "is climb-ing the mast", "and I am stand-ing here", "where the world is slow",
  ],
  verseTwo: [
    "The tide moves in", "with a whis-per low", "Each rope is white with frost", "and each post a star",
    "I wrote your name", "on the mist-y glass", "and the sun lift-ed it", "high a-bove the mast",
  ],
  pre: [
    "Lis-ten now", "the wa-ter hums", "a thou-sand crys-tals ring", "and the sun comes up",
  ],
  chorus: [
    "Glass Har-bor, hold me close", "the morn-ing's break-ing slow", "Glass Har-bor, shine for me", "all the world is gold",
    "melt-ing in the light", "we're drift-ing out so soft", "oh, the day is [AA R Z]", "come a-long",
  ],
  bridge: [
    "When the light gets through", "it all comes clear", "we were nev-er lost", "just wait-ing here",
  ],
};
