/**
 * The words of the sung demo songs, one text per bar of melody, every syllable one note ("_" holds the vowel of the note
 * before). Original lyrics. A hyphen inside a word marks the syllable breaks the singer follows.
 *
 * `agents/.scratchpad/beats2/bake_lyrics.mjs` reads these texts, looks every word up in the pronunciation dictionary and
 * writes the phonemes to `lyricTokens.js`, so the demos sing the same way before the dictionary has loaded in the browser.
 * Run it again after changing any text here.
 */

/** "Snow Day Sprint" (jpop.js): sets of eight bars for the verses, the pre-chorus, the chorus and the bridge. */
export const SNOW_DAY = {
  verseOne: [
    "The win-dow's all white", "and the bus won't come", "so I'm run-ning out", "no map, no plan",
    "[EH V] [R IY] step is new", "the whole sky's wait-ing", "my heart is run-ning too", "come with me",
  ],
  verseTwo: [
    "The snow is knee deep", "and the world is slow", "but I won't be slow", "I feel it now",
    "[EH V] [R IY] flake's a spark", "light-ing up the street", "tell me you see it too", "hold my hand",
  ],
  verseThree: [
    "All the trains have stopped", "so we walk a-long", "past the lamp-lit shops", "sing-ing out loud",
    "one more street to cross", "and one more cor-ner", "then the whole town is [AA R Z]", "stay with me",
  ],
  pre: [
    "Can you feel it", "some-thing's start-ing", "[AA R] hearts go fast", "here we go",
    "count down with me", "three two one now", "let the snow fly", "oh go",
  ],
  chorus: [
    "Snow day, snow day, let's go", "the sun is on the ice", "noth-ing's gon-na stop us", "so we're fly-ing, fly-ing",
    "Snow day, snow day, hold on", "oh this is where we shine", "the whole wide white world", "[AA R Z]",
  ],
  bridge: [
    "stand-ing still", "I hear you", "snow falls down", "one more breath",
    "we run a-gain", "up where it's bright", "wait for me", "now",
  ],
};

/** "Rink Boogie" (disco.js): the chorus, eight bars. */
export const RINK_BOOGIE = {
  chorus: [
    "Spin me round the rink, oh", "move your feet to the beat", "glit-ter on the ice floor", "[EH V] [R IY] [B AA] [D IY] go",
    "skate, skate, skate, don't be late", "dance un-til the morn-ing", "feel the groove in your soul", "come on, come on, go",
  ],
};

/** "Flight Under Ice" (flight.js): the verses (8 bars each), the pre-chorus and the breakdown (two groups of 4 bars) and the chorus (16 bars). */
export const FLIGHT_UNDER_ICE = {
  verseOne: [
    "The cold has a voice", "it hums through the thick ice", "I've heard it since I hatched", "a drum in my chest",
    "To-night the whole flock walks on", "to the edge where the ice breaks", "and the black wa-ter be-gins", "count with me",
  ],
  verseTwo: [
    "The ice is a door", "and the sea is the light", "I fold my fli-pers back", "and slide in-to blue",
    "[EH V] [R IY] breath is a bub-ble", "ris-ing past the sleep-ing seals", "I can see the whole world shine", "hold on tight",
  ],
  pre: [
    "Feel it shake", "feel it climb", "[EH V] [R IY] crack lets in light", "no more wait-ing now",
    "hear it break", "hear it sing", "[EH V] [R IY] wave is a wing", "hold your breath, and go",
  ],
  breakdown: [
    "hold me tight", "close your eyes", "this is [AW R] sky", "one more breath",
    "we will rise", "we will fly", "up to the stars", "now we go",
  ],
  chorus: [
    "Down in the blue we fly", "no one can bring us down", "light on the ice a-bove", "we're ris-ing up, up, up",
    "Fly, fly, fly un-der ice", "ten thou-sand wings as one", "the dark is just the door", "come fly with me",
    "Hear the sea sing out loud", "up through the white and gold", "[EH V] [R IY] spark is a-live", "we're fly-ing, fly-ing, free",
    "Rise, rise, rise to the light", "side by side we glide on", "the cold will nev-er win", "so fly with me",
  ],
};
