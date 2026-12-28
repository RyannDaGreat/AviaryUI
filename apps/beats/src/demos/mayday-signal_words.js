/**
 * The words of "Mayday Signal" (mayday-signal.js), one text per bar of melody, every syllable one note. Original lyrics:
 * a lighthouse keeper's radio call in a storm. A hyphen inside a word marks the syllable breaks the singer follows.
 *
 * `agents/.scratchpad/websurge/bake_words.mjs mayday-signal` reads these texts and writes the phonemes to
 * mayday-signal_tokens.js. Run it again after changing any text here.
 */
export const WORDS = {
  verseOne: [
    "Salt on the glass", "and the lamp burns low", "I count the waves", "as they come and go",
    "The static hums", "with a voice of snow", "is a-ny-one out there", "can you hear me now",
  ],
  verseTwo: [
    "Cold in the dark", "and the hull groans loud", "the stars are gone", "and the sky comes down",
    "I key the switch", "and I send it out", "[EH V] [R IY] one's far a-way", "will you an-swer me",
  ],
  pre: [
    "Wa-ter's ris-ing", "wind is wild", "the beam is dim", "but I'm not gone",
    "one more shot", "one more call", "all I have", "may-day",
  ],
  chorus: [
    "may-day may-day", "I'm call-ing out", "send me a light", "to find my way",
    "may-day may-day", "I'm not a-lone", "hold the line", "till dawn",
    "may-day may-day", "the wa-ter's cold", "but my light's on", "some-one will see",
    "may-day may-day", "I will not sink", "hold the line", "till dawn",
  ],
  breakdown: [
    "no one's there", "on the line", "just the sea", "and the dark",
    "but I know", "some-one's near", "I can feel", "first light",
  ],
};
