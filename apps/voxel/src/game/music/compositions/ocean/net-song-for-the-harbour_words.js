/**
 * The words of "Net Song for the Harbour" (net-song-for-the-harbour.js), one text per bar of melody, one note per syllable. Original lyrics.
 * The leader sings two bars, the crowd answers two bars, twice in every verse. `node apps/voxel/tools/music/bake_words.mjs ocean/net-song-for-the-harbour` writes the phonemes.
 */
export const WORDS = {
  leaderOne: ["The tide is high", "the dawn is grey", "the nets lie sil-ver", "out in the bay"],
  leaderTwo: ["The rope is wet", "the wind is cold", "the gulls cry a-bove", "the mast-head high"],
  leaderThree: ["The sun is low", "the catch is in", "this day's work is done", "the sup-per waits"],
  crowdA: ["Heave ho haul ho", "all to-geth-er now"],
  crowdB: ["Heave ho haul ho", "bring her home to-day"],
};
