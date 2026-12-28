// Demo: the first chapter of an invented novel, set in standard manuscript format (Courier, double spaced, indented
// paragraphs, a centred "#" between scenes, chapter heading a third of the way down a fresh page).
import {doc, i, br, p, pa, ha, table} from '../doc/dsl.js';
import {DEFAULT_PAGE} from '../doc/page.js';

const AUTHOR = 'Nell Ashworth';
const SURNAME = 'Ashworth';
const NOVEL_TITLE = 'The Cray Island Piano';
const RUNNING_TITLE = 'PIANO';
const PARAGRAPH_INDENT_IN = 0.5;       // standard manuscript indent; "first" restates it for paragraphs the style set does not indent
const TITLE_PAGE_TOP_SPACE_PT = 170;   // pushes the title about a third of the way down the title page
const CHAPTER_DROP_LINE_HEIGHT = 9;    // an empty paragraph 9 lines of 12 pt tall (1.5 in) puts the chapter heading near a third of the way down
const WORD_COUNT_ROUNDING = 100;       // the title page gives an approximate count
const SCENE_BREAK = '#';
const CHAPTER_TITLE_GAP_PT = 24;       // air between the chapter title and the first line
const TEXT_WIDTH_PX = (DEFAULT_PAGE.width - DEFAULT_PAGE.margins.left - DEFAULT_PAGE.margins.right) * 96;  // 96 CSS px per inch
const WORD_COUNT_COLUMN_PX = 220;      // room for "About 3,100 words" on one line in Courier 12 pt

/**
 * Pure function. The number of words in some inline content or block nodes.
 *
 * @example wordCount([{type: 'text', text: 'one two three'}]) // 3
 */
const wordCount = nodes => nodes.reduce((sum, node) => sum + (node.text ? node.text.split(/\s+/).filter(Boolean).length : wordCount(node.content ?? [])), 0);

/**
 * Pure function. A number rounded to the nearest `step`, written with a thousands comma.
 *
 * @example roundedWords(3128, 100) // '3,100'
 */
const roundedWords = (count, step) => (Math.round(count / step) * step).toLocaleString('en-US');

/**
 * Pure function. Sets fixed column widths on every cell of a table made by dsl.js `table`.
 *
 * @example withColumnWidths(table([['a', 'b']], {header: false}), [100, 50]).content[0].content[1].attrs.colwidth // [50]
 */
const withColumnWidths = (tableNode, widths) => ({
  ...tableNode,
  content: tableNode.content.map(row => ({...row, content: row.content.map((cell, column) => ({...cell, attrs: {...cell.attrs, colwidth: [widths[column]]}}))})),
});

/** A paragraph that opens a chapter or a scene: indented explicitly, because the style set only indents a paragraph that follows another. */
const opening = (...children) => pa({first: PARAGRAPH_INDENT_IN}, ...children);

/** The centred mark between two scenes. */
const sceneBreak = () => pa({align: 'center', first: 0}, SCENE_BREAK);

/**
 * Near-pure function (document builder). Builds the manuscript: title page, then chapter one in three scenes.
 *
 * Returns:
 *   object: document JSON for the editor
 *
 * @example build().attrs.styleSet // 'manuscript'
 */
function build() {
  const chapter = [
    // Scene one: the ferry
    opening('The ', i('Gannet'), ' left Port Teasel eleven minutes late, which the deckhand said was early for November.'),
    p('Marta Oyelaran stood at the stern rail with her feet on either side of her tool case so the swell could not walk it across the deck. It was a scuffed brown case with brass corners, about the size of a small suitcase, and inside it were a tuning lever, a roll of felt, a set of rubber mutes, a steel fork and a flask of tea that had already gone lukewarm. Behind the wake the mainland shrank to a grey line with a few lights in it. Ahead there was nothing but weather.'),
    p('\u201CYou\u2019ll want to come in out of that.\u201D The deckhand was a big, slow man in a knitted hat pulled down to his eyebrows. He had been polishing the same brass fitting since the harbour wall. \u201CThe wind comes round the point and takes your breath.\u201D'),
    p('\u201CI like the air.\u201D'),
    p('\u201CYou like it now.\u201D He gave the fitting one more turn with his cloth. \u201CDougal Peck.\u201D'),
    p('\u201CMarta.\u201D'),
    p('\u201CYou\u2019re not a walker. Walkers come in June, with poles. And you\u2019re not a birdwatcher, they carry the long lenses.\u201D He looked at the case. \u201CSelling something?\u201D'),
    p('\u201CI tune pianos.\u201D'),
    p('Dougal Peck considered this for the length of a wave. Then he looked at the case again, for longer, and Marta watched the thought arrive on his face before he said it.'),
    p('\u201CI know that case,\u201D he said. \u201CI\u2019ve carried that case up this gangway. Ada Oyelaran\u2019s.\u201D'),
    p('\u201CShe was my mother.\u201D'),
    p('\u201CWas.\u201D He took off his hat, which she had not expected, and put it back on. \u201CI heard. Six years ago, wasn\u2019t it? I\u2019m sorry. She was a good one. Fair weather or foul, she was on the nine o\u2019clock boat the first Tuesday in April, and I never saw her sick once.\u201D He studied her. \u201CYou\u2019ve got her chin.\u201D'),
    p('\u201CPeople say that.\u201D'),
    p('\u201CWho sent for you, then? It won\u2019t be the school. They\u2019ve got the electric piano.\u201D'),
    p('\u201CThe Vale estate. Fenwick House. The nephew wrote to me. He found my mother\u2019s name in his aunt\u2019s address book, and then he found mine.\u201D'),
    p('The cloth stopped.'),
    p('\u201CConstance Vale\u2019s piano,\u201D Dougal said.'),
    p('\u201CHe wants it put right before the house is sold.\u201D'),
    p('\u201CNobody has touched that piano since she died.\u201D'),
    p('\u201CThat\u2019s what he told me. Eight months in a cold room by the sea.\u201D Marta shrugged. It was the kind of job she liked best, the kind where the owner had already given up. \u201CI expect it\u2019s a ruin. I\u2019ll know when I lift the lid.\u201D'),
    p('That was what she had told herself in her kitchen, with the letter open on the table. It was not the whole truth. The letter had come the week her lease ended, and her mother\u2019s name had been in the first line of it, and Marta had found that she wanted very badly to see a piano her mother had known.'),
    p('Dougal looked past her at the island, which had begun to show itself off the bow as a long low shadow with one white tooth of lighthouse at the end. He said nothing for a while.'),
    p('\u201CThere\u2019s talk of a light in that house,\u201D he said at last. \u201CAt night. In the music room, up at the west end, where you can see it from the water.\u201D'),
    p('\u201CSomeone checking on the place?\u201D'),
    p('\u201CMrs. Pryce from the shop has a key. She goes in on the first of the month, in daylight, with her sister, because she won\u2019t go alone.\u201D He folded the cloth in four. \u201CKids, most likely.\u201D'),
    p('\u201CAre there kids?\u201D'),
    p('\u201CEleven on Cray, counting the Gordon twins twice.\u201D That got half a smile out of him. \u201CNone of them would go near Fenwick House for money. I wouldn\u2019t say it\u2019s haunted. I\u2019d say it\u2019s a house where people would rather not find out.\u201D'),
    p('\u201CI tune pianos,\u201D Marta said. \u201CI don\u2019t mind a ghost as long as it keeps its hands off the strings.\u201D'),
    p('Dougal did not laugh. He put the cloth in his pocket and watched the island come on for a while longer, and when he spoke again it was about the weather.'),
    p('\u201CThursday,\u201D he said. \u201CFour o\u2019clock, the boat back. If the wind lets us. If it doesn\u2019t, Friday. And if it doesn\u2019t then, you\u2019ll be learning to like the air.\u201D'),

    sceneBreak(),

    // Scene two: the house
    opening('The island\u2019s only slipway was a strip of wet concrete with a tin shed at the top. A mud-coloured pickup waited beside it with the engine running, and a man in a city coat too thin for the wind stood next to the pickup, holding his phone up at the sky as if it might yet produce a signal. When he saw Marta he put it away and came down to meet her.'),
    p('\u201CTobias Vale. You made it. I was afraid the boat would be cancelled and I would owe you for nothing.\u201D'),
    p('\u201CYou owe me for the day whether the boat runs or not. It\u2019s in my letter.\u201D'),
    p('\u201CIs it?\u201D He laughed, a quick, tired laugh. He was in his early forties, with the kind of face that had spent a long time in meetings. \u201CSo it is. I read it on a train.\u201D'),
    p('He took the case from her before she could object, grunted at its weight, and set it in the back of the pickup under a tarpaulin. Marta noticed how carefully he did it. People who did not know pianos usually threw things.'),
    p('The road climbed from the slipway between dry-stone walls and fields of wet sheep. Nobody had planted a tree on Cray in living memory, and the wind had seen to the rest. Tobias drove with both hands on the wheel and talked, the way people do when they are trying not to think about where they are going.'),
    p('They passed the village: a pub with its lamps unlit, a shop with a hand-painted sign that said PRYCE, nine houses and a church the size of a barn. A woman at a gate watched the pickup go by with her arms folded and did not wave.'),
    p('\u201CMrs. Pryce\u2019s sister,\u201D Tobias said. \u201CShe doesn\u2019t wave. She thinks it\u2019s forward.\u201D'),
    p('\u201CMy aunt hated change,\u201D he said. \u201CEverything\u2019s as she left it. I\u2019ve been over twice, once for the funeral and once to meet the agent. I haven\u2019t been in the music room at all.\u201D'),
    p('\u201CWhy not?\u201D'),
    p('\u201CI don\u2019t play.\u201D He seemed to hear how that sounded. \u201CShe tried to teach me when I was nine. I had the patience of a cat. She told my mother I had a good heart and no ear. I think that was the nicest thing she could find.\u201D'),
    p('Fenwick House stood alone on the west headland, three storeys of grey stone with a slate roof the colour of a wet seal. Most of the shutters were closed. The porch had a bench in it, and on the bench lay a single dry leaf that had blown from somewhere on the mainland, because there was nothing on the island for it to have fallen from.'),
    p('Inside, the cold was the cold of a cellar. It smelled of coal dust and damp plaster and, under those, faintly, of lavender. Dust sheets lay over the furniture in the hall like a row of patient ghosts, and Tobias walked between them without looking, keeping his hands in his pockets.'),
    p('The music room was at the end of the passage. He opened the door and stood aside.'),
    p('It was a long room with a bay window facing the sea, and the sea was the only thing in it that moved. In the bay, under a sheet, stood the piano. Marta put down her case, took hold of a corner of the sheet and drew it off in one pull, and a small grey cloud went up into the window light.'),
    p('An old upright, walnut, with a pair of brass candle brackets folded flat against the case. The wood had gone dull. The lid wore a fur of dust you could have written your name in. She ran a finger along the fallboard and left a clean line behind it.'),
    p('Inside the fallboard the maker\u2019s name was worn to a ghost of gilt, a firm from a city that had long since lost its piano trade. She smoothed the lettering with her thumb.'),
    p('Then she lifted the fallboard, and stopped.'),
    p('The keys were clean. Not new, not even close; the ivories had gone the colour of old teeth and two of the black keys had lost their shine. But there was no dust on them at all. They looked as though someone had gone over them with a cloth, and not long ago.'),
    p('\u201CMr. Vale. Who has been in this room?\u201D'),
    p('\u201CNo one. Mrs. Pryce, I suppose. She dusts.\u201D'),
    p('\u201CShe dusted the keys and not the lid?\u201D'),
    p('\u201CPerhaps she started at the wrong end.\u201D'),
    p('Marta did not answer. She took the steel fork from her coat pocket, struck it against her knee and set the stem against the wood of the case, and the note rose, thin and steady, from the piano\u2019s own body. A above middle C. Four hundred and forty cycles a second. She pressed the key.'),
    p('The two notes lay on top of each other like one note.'),
    p('She played it again. Then she played the A below it, and the E, and the octave above, and a slow chord that spread through the cold room like a hand opening. Nothing sour. Nothing sagging. Out in the bay the glass hummed faintly in its frame.'),
    p('\u201CIs that bad?\u201D Tobias asked from the doorway.'),
    p('\u201CIt isn\u2019t bad at all.\u201D'),
    p('\u201CThat sounds like good news.\u201D'),
    p('\u201CIt\u2019s the strangest news I\u2019ve had all year.\u201D She turned on the stool. \u201CA piano doesn\u2019t hold its pitch for eight months in a house like this. Not with the sea on the other side of the glass. It should be a quarter tone flat, and sour, and half the unisons should have gone. This one is as good as the day it was last done.\u201D'),
    p('\u201CSo it\u2019s a good piano.\u201D'),
    p('\u201CIt\u2019s a fair piano that somebody has been looking after.\u201D'),
    p('Tobias took out his phone, remembered, and put it away again. \u201CThen Mrs. Pryce has a hidden talent,\u201D he said. He did not sound as if he believed it.'),
    p('He left at five, with the light already going. There was a stove in the kitchen, he told her, and soup in a pan, and a bed made up in the blue room on the second landing. He was staying with the Pryces. He would come for her at eight. She should not go up to the attics, because the floor was bad.'),
    p('\u201CI won\u2019t.\u201D'),
    p('At the door he stopped with his hand on the frame. \u201CMiss Oyelaran. If you find anything in the piano, I mean. Papers. Letters. Music. People keep all sorts in them. I would like to see it before it goes anywhere.\u201D'),
    p('\u201CI\u2019ll tell you what I find.\u201D'),
    p('\u201CThank you.\u201D He looked at the piano, and for a moment he seemed about to say something else. Then the door shut, and the pickup\u2019s engine dwindled down the road toward the village until she could not tell it from the wind.'),

    sceneBreak(),

    // Scene three: the night
    opening('First she ate the soup, standing at the kitchen stove, because the kitchen was the only warm room in the house. It was leek and potato, and somebody had been generous with the pepper. The window looked east across the island to the lights of the village, six or seven of them, small and yellow and a long way off. When she had washed the pan and the spoon she saw a cup on the draining board, and in the bottom of it a brown ring of tea, dry but not old.'),
    p('She told herself Tobias had made a cup when he put the soup on. She told herself so twice, which was once more than she would have needed to if she had believed it.'),
    p('She went back to the music room and worked until the flask ran out.'),
    p('There was no need to rush, and she did not. She took off the top panel and the lower panel and laid them against the wall, and the inside of the piano looked back at her the way every piano did, a harp stood on end, a hundred and some strings in their bars and every one of them still. She slid the felt strip into the middle of the scale and began to check the unisons one at a time, a note, a note, a note, listening for the faint wobble that meant one string of three had slipped.'),
    p('Most had not. A handful in the bass had gone, the way a damp winter will do to any piano. Two in the treble were off by a hair. That was all. The rest were as true as a plumb line.'),
    p('She looked at the hammers next. A piano nobody has played for eight months has hammers like a pair of unworn shoes. These had grooves in the felt, shallow ones, sharp at the edges, cut by the strings in the last few weeks and not in the last few years. Someone had been playing this piano. Someone with a light hand, who liked the middle of the keyboard best.'),
    p('She set the lever on a pin and felt it turn. The pins were tight, the way a good piano\u2019s are. And on the pin of the A above middle C, at the edge of the lamp\u2019s light, she saw a small smear of something pale and waxy.'),
    p('Marta put her thumb to it. Beeswax.'),
    p('Her mother had done that. Whenever a pin slipped, a dab of beeswax on the coil, worked in with the thumb, no more than a grain. She had taught Marta at the kitchen table when Marta was twelve, using a piano with no strings that her father had bought for a pound. \u201CA little,\u201D her mother had said. \u201CIt isn\u2019t a cure. It\u2019s a promise to come back.\u201D'),
    p('Nobody did it that way now. Marta did it that way, and she knew of nobody else who did.'),
    p('The wind had risen. It worked at the shutters in the passage, and somewhere upstairs a door that no one had closed moved on its hinge and settled and moved again. Marta did not look up. She wiped her hands on her trousers and took the lid up on its stay and looked, as her mother always had, at the inside of the lid.'),
    p('Her mother had kept the tuning records in a flat tin pinned there. Every piano she had ever looked after had one. A small white card for each visit, the date, the pitch, anything odd, and her initials at the bottom. The cards went in the tin one on top of the other, so that the oldest was at the bottom and the newest at the top, and a tuner arriving after a long gap could read the history of an instrument like a river bed.'),
    p('The tin was there. Marta had half expected it not to be. She unhooked the little catch with her thumbnail and lifted the cover.'),
    p('The cards were stacked neatly, as her mother had always stacked them. At the bottom, brown at the edges, was a card dated April of a year when Marta had been at school. Then the next April, and the next. Twenty-one cards in all. The last of the old ones was dated April, six years ago, and she knew that handwriting better than she knew her own: the long forward slant, the sevens crossed in the middle the way her mother had learned them in another country. It was the last spring her mother had crossed on the boat. She had died in September.'),
    p('And on top of it lay another.'),
    p('She did not pick it up at once. She stood with her hand above the tin and the lamp throwing her shadow up the wall, and the wind pushed at the house, and she listened to the strings of the piano settling in the cold, a faint ticking, like a clock somewhere in another room.'),
    p('Then she took it out and turned it to the light. The ink was blue-black and so fresh that the downstroke of the last letter still had a shine on it.'),
    p('\u201CTuned 3 Nov. A = 440. Unisons settled, treble pins waxed. Soundboard sound. Will return in spring. A.O.\u201D'),
    p('Her mother had been dead for six years. The third of November was three weeks ago.'),
  ];

  const words = wordCount(chapter);
  const sized = withColumnWidths(table([[
    ['Nell Ashworth', br(), '14 Marlow Court', br(), 'Port Teasel PT3 8QD', br(), 'nell.ashworth@example.org', br(), '555-0191'],
    [`About ${roundedWords(words, WORD_COUNT_ROUNDING)} words`],
  ]], {header: false, tstyle: 'striped', align: [null, 'right']}), [TEXT_WIDTH_PX - WORD_COUNT_COLUMN_PX, WORD_COUNT_COLUMN_PX]);

  return doc(
    {
      title: NOVEL_TITLE, author: AUTHOR, styleSet: 'manuscript', page: DEFAULT_PAGE, differentFirst: true,
      header: {left: '', center: '', right: `${SURNAME} / ${RUNNING_TITLE} / {page}`},
      footer: {left: '', center: '', right: ''},
    },

    // Title page
    sized,
    pa({align: 'center', first: 0, before: TITLE_PAGE_TOP_SPACE_PT, after: 0}, NOVEL_TITLE.toUpperCase()),
    pa({align: 'center', first: 0, after: 0}, 'a novel'),
    pa({align: 'center', first: 0, after: 0}, `by ${AUTHOR}`),

    // Chapter one starts a new page, a third of the way down
    // A page's first block loses its top margin, so an empty, very tall line at the top of the new page makes the drop
    pa({pageBreak: true, line: CHAPTER_DROP_LINE_HEIGHT, after: 0}),
    ha(1, {align: 'center', before: 0, after: 0}, 'Chapter One'),
    pa({align: 'center', first: 0, after: CHAPTER_TITLE_GAP_PT}, 'The Last Ferry'),
    ...chapter,
  );
}

/** The manuscript demo: a novel chapter in standard manuscript format, with a title page and three scenes. */
export const manuscript = {
  id: 'manuscript',
  title: 'Novel manuscript',
  blurb: 'The first chapter of a novel in standard manuscript format: title page, Courier, double spacing and scene breaks.',
  build,
};
