/**
 * Build-time. The pieces to convert (Mutopia ids) and the tempo each is arranged at. `bpm` is quarter notes per minute in the game and
 * sets the length of the excerpt: at least 0.6 and at most 1.3 minutes of music (min and max in beats). Optional `from` (beats to skip),
 * `tonic` and `mode` override the key estimate. Titles and licences are in agents/.scratchpad/voxel2/music/sources.md.
 */
const MIN_MINUTES = 0.6, MAX_MINUTES = 1.3;

const LIST = [
  [218, 88, "La Pastorale (25 Etudes faciles, Op. 100 No. 3)", "Burgmuller"],
  [794, 84, "Waltz Op. 39 No. 15", "Brahms"],
  [354, 66, "Von fremden Laendern und Menschen (Kinderszenen Op. 15 No. 1)", "Schumann"],
  [504, 56, "Traeumerei (Kinderszenen Op. 15 No. 7)", "Schumann"],
  [2032, 56, "Morning Prayer (Album for the Young Op. 39 No. 1)", "Tchaikovsky"],
  [39, 54, "Gymnopedie No. 3", "Satie"],
  [37, 54, "Gymnopedie No. 1", "Satie"],
  [108, 72, "Rondo alla Turca (Piano Sonata K. 331, 3rd movement)", "Mozart", {tonic: 9, mode: "minor"}],
  [758, 66, "Ungarische Melodie D. 817", "Schubert"],
  [1679, 66, "Venetianisches Gondellied (Lieder ohne Worte Op. 19 No. 6)", "Mendelssohn"],
  [468, 50, "Prelude Op. 28 No. 4", "Chopin"],
  [469, 44, "Prelude Op. 28 No. 6", "Chopin"],
  [1777, 100, "Premiere Arabesque", "Debussy", {tonic: 4, mode: "major"}],
  [203, 96, "L'Arabesque (25 Etudes faciles, Op. 100 No. 2)", "Burgmuller"],
  [5, 66, "Prelude I in C major, BWV 846 (Well-Tempered Clavier I)", "Bach"],
  [2223, 76, "Prelude I in C major, BWV 870 (Well-Tempered Clavier II)", "Bach"],
  [535, 66, "Intermezzo Op. 118 No. 2", "Brahms"],
  [2080, 60, "Old French Song (Album for the Young Op. 39 No. 16)", "Tchaikovsky"],
  [472, 40, "Prelude Op. 28 No. 20", "Chopin"],
  [1622, 56, "Aria: Warum betruebst du dich, BWV 516", "Bach"],
  [1545, 104, "Trois Marches militaires D. 733 No. 1", "Schubert"],
  [299, 44, "Piano Sonata No. 8 Pathetique, 1st movement", "Beethoven"],
  [425, 84, "Fugue in G minor K. 154", "Mozart"],
  [1780, 72, "Toccata and Fugue in D minor, BWV 565", "Bach", {tonic: 2, mode: "minor"}],
  [2116, 44, "Air (Suite, BWV 1068)", "Bach"],
  [1744, 60, "Lieder ohne Worte Op. 85 No. 1", "Mendelssohn"],
  [777, 100, "Piano Sonata No. 20, 2nd movement (Tempo di Menuetto)", "Beethoven"],
  [372, 66, "Glueckes genug (Kinderszenen Op. 15 No. 5)", "Schumann"],
  [165, 84, "Air with variations (Aylesford pieces)", "Handel"],
  [1948, 72, "When Mother Taught Me (Romantic Pieces Op. 75)", "Dvorak"],
  [1193, 72, "Impromptu in G flat major D. 899 No. 3", "Schubert"],
  [1552, 60, "Impromptu in E flat major D. 899 No. 2", "Schubert"],
  [1628, 84, "Lualat (The Mountaineer's Song), Lyric Pieces Op. 73 No. 7", "Grieg"],
  [1023, 64, "Moments Musicaux No. 3 in F minor D. 780", "Schubert"],
  [281, 110, "In the Hall of the Mountain King (Peer Gynt Suite No. 1)", "Grieg"],
  [941, 120, "Symphony No. 5, 1st movement", "Beethoven"],
  [471, 70, "Prelude Op. 28 No. 15 (Raindrop)", "Chopin"],
  [743, 112, "Etude Op. 10 No. 12 (Revolutionary)", "Chopin"],
  [1864, 96, "La Rejouissance (Music for the Royal Fireworks)", "Handel", {tonic: 2, mode: "major"}],
  [1892, 108, "Night on Bald Mountain (piano)", "Mussorgsky"],
  [1814, 76, "Toccata in F sharp minor, BWV 910", "Bach", {tonic: 6, mode: "minor"}],
];

export const PIECES = LIST.map(([id, bpm, title, composer, key]) => ({id, bpm, title, composer, ...key, min: Math.round(bpm * MIN_MINUTES), max: Math.round(bpm * MAX_MINUTES)}));
