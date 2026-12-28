// Words for magazine.pdf, the fictional quarterly FIRN. Every person, place and organisation in it is invented.

export const MAGAZINE = {
  name: 'FIRN',
  tagline: 'A quarterly about ice, weather and the people who live with them',
  issue: 'Issue 9  ·  Winter 2026',
};

export const COVER_LINES = [
  { kicker: 'FEATURE', title: 'The Long Light', deck: 'Five weeks at a hut where the sun never sets' },
  { kicker: 'FIELD NOTES', title: 'Counting Snow', deck: 'Four hundred volunteers and one cheap ruler' },
  { kicker: 'NEXT ISSUE', title: 'The Quiet Season', deck: 'Twelve people, no sunrise, one stove' },
];

export const CONTENTS = [
  { title: 'The Long Light', deck: 'Five weeks at a hut where the sun never sets, and the two people who stay awake for all of it.', page: 3 },
  { title: 'Hut notes', deck: 'Seven facts about a tin-roofed hut on a gravel spit.', page: 5 },
  { title: 'Counting Snow', deck: 'Four hundred volunteers, a ruler each, and a forecast that got better.', page: 6 },
  { title: 'Next issue', deck: 'The Quiet Season, and how to get every issue.', page: 7 },
];

export const EDITORS_LETTER = {
  heading: 'From the editors',
  paragraphs: [
    'Every issue we start from one plain question. This time it was: what happens to a person when the sun refuses to set? We sent Nell Brannigan to a hut on a gravel spit to find out, and she came back with a notebook, a sunburn in December and a lot of respect for a woman who ties her hair back with orange cord.',
    'Also in this issue, we meet four hundred people with rulers, and find out why the weather office loves them. Thank you for reading, and thank you for the letters about the last issue. We read every one.',
  ],
  signature: 'The editors',
};

export const CONTRIBUTORS = [
  { name: 'Nell Brannigan', bio: 'Writes about people who live at the edges of maps. She spent five weeks in December at a hut she is still not allowed to name.' },
  { name: 'Marguerite Ashby', bio: 'Retired schoolteacher and founder of the snow network. Her garden ruler is eleven years old and has never been wrong.' },
];

export const FEATURE = {
  title: 'The Long Light',
  kicker: 'FEATURE',
  deck: 'Five weeks at a hut where the sun never sets, and the two people who stay awake for all of it.',
  byline: 'Words by Nell Brannigan',
  firstPage: [
    'The hut stands on a gravel spit at the end of a long coast, and from the air it looks like something dropped by accident. It has a tin roof, a stove pipe, a radio mast held up by six steel cables and a door that faces away from the wind. On the first of December two people arrive by boat with eleven crates, a sled and a list of jobs. They will not see real darkness again until the middle of January, and neither of them is sure they will miss it.',
    'Ruth Calloway is the keeper. She is fifty-three, has spent nineteen summers on the ice, and ties her hair back with a length of orange cord that she says is older than the hut. Her partner this season is Davit Orlov, a surveyor on his first posting, who has brought four books, a tin whistle and a firm belief that he will sleep well. Ruth gives him a week.',
    'The problem with the long light is that nothing tells you when to stop. At home the sun sets, the street goes quiet and the body follows. Here the sun swings round the horizon in a slow circle, never quite touching it, and the snow throws the glare back up from below. Ruth hangs a blanket over the bunk window and sets an alarm for every meal. If you wait until you are tired, she says, you will be awake for two days.',
    'Their work does not care about the hour either. Every morning, by whichever clock they have agreed on, one of them walks the line of twelve poles that runs across the spit and reads the snow depth marked on each. Every evening the other reads the thermometer, checks the radio schedule and writes three lines in the logbook. The readings go to a weather office two thousand kilometres away, where a forecaster who has never seen the hut uses them to draw the edge of a storm.',
    'On the ninth day the wind turned south and the sea ice began to move. Ruth heard it first: a low groaning from the bay, like furniture being dragged across a floor in an empty house. By dinner there was a lane of open water a kilometre wide and a line of grey floes drifting along it, each with a seal asleep on top as if nothing in the world could be wrong.',
    'Davit went out with the camera and came back an hour later with nothing useful and the biggest grin she had seen on him. They are all just lying there, he said. Hundreds of them. Ruth made tea and let him have the moment. She had stopped photographing the seals in her fourth summer, and had started again in her eleventh.',
  ],
  quote: { text: 'If you wait until you are tired, you will be awake for two days.', by: 'Ruth Calloway, hut keeper' },
  secondPage: [
    'Sleep, it turns out, is a skill. By the third week Davit had learned to build a night out of small things: a closed curtain, a hot drink, a page of his book, the sound of the stove ticking as it cooled. Ruth had a rule that nobody talked after the evening radio call, and in that silence the hut felt less like a shelter and more like a ship, creaking quietly toward morning.',
    'There were bad days. On the sixteenth the fog came in and stayed for three of them, so thick that the poles at the far end of the line disappeared. They walked the line with a rope tied between them, counting steps, and found the last pole by walking into it. The readings that day were the worst Davit had ever taken, and also the ones he was proudest of, because they were there at all.',
    'What nobody warns you about is the colour. In the long light the sun is never high, so every surface is lit from the side, and the snow takes on a different shade for each hour of a clock that nobody is keeping: pink at one, gold at four, a cold blue-grey at what would be midnight. Davit started painting small squares of it in the back of the logbook. Ruth pretended not to notice and then asked to see them.',
    'On the last day of December a ship appeared on the horizon, small and white and entirely unexpected. It was not for them. It was a tourist vessel, passing at a cautious distance, and its passengers lined the rail to look at the hut. Ruth and Davit stood on the spit and waved with both arms, like people on a desert island, and felt faintly ridiculous and very happy.',
    'They left on the fourteenth of January, three days before the first real night. The boat took the crates, the logbook and Davit\u2019s paintings. Ruth stayed on the spit until the engine was too faint to hear. Then she went back inside, banked the stove, hung the orange cord on its nail and closed the door that faces away from the wind.',
  ],
  captions: {
    aurora: 'Green light over the bay at 1:30 a.m. Winter nights return in late January; in December the sky never gets this dark.',
    iceberg: 'Grounded icebergs a few kilometres from the hut. In calm weather they stay put for weeks.',
  },
  sidebar: {
    title: 'Hut notes',
    items: [
      ['Built', '1974, and rebuilt twice after storms.'],
      ['Sleeps', 'Four bunks. Two were used this season.'],
      ['Heat', 'One stove, burning forty litres of fuel a week.'],
      ['Water', 'Snow, melted on the stove.'],
      ['Radio', 'Two calls a day, at 08:00 and 20:00.'],
      ['Nearest neighbour', 'A weather station 38 km along the coast.'],
      ['Mail', 'None. The boat brings it in January.'],
    ],
  },
};

export const SNOW = {
  title: 'Counting Snow',
  kicker: 'FIELD NOTES',
  deck: 'Four hundred volunteers, a ruler each, and a forecast that got better.',
  paragraphs: [
    'Every winter, on the first of each month, several hundred people stand in a garden, a car park or a field and push a ruler into the snow. They write down the number, send it in by text message or web form and go back indoors. It is the simplest measurement in science, and it is the reason the forecasters of the Kestrel Coast know how much water is sitting on the hills before the thaw.',
    'The network began with eleven households in 2016. A retired schoolteacher, Marguerite Ashby, had grown tired of the official gauge in her valley, which sat in a sheltered hollow and read about a third lower than her own garden. She asked her neighbours to measure too. Within a year the neighbours had told their neighbours, and the hollow gauge turned out to be wrong in a way nobody had noticed.',
    'Single readings are noisy. A drift against a fence post looks like a blizzard; a bare patch under a tree looks like a drought. The trick is volume. With four hundred readings a month the errors point in every direction and cancel out, and what is left is the shape of the winter. The forecasters say an ordinary volunteer reading is worth more than a perfect one from a single instrument, because it comes with a place attached.',
    'The rules for volunteers are short. Use the same spot every time. Push the ruler down to the ground, not to the crust. Measure three times and write down the middle number. Add a photograph if you can. Most people stop worrying after the second month, and the ones who miss a month tend to apologise at length, which is the part the organisers like best.',
  ],
  stats: [
    { value: '412', label: 'volunteers this winter' },
    { value: '9,800', label: 'readings sent in' },
    { value: '31%', label: 'smaller error in the spring forecast' },
  ],
  table: {
    caption: 'Average snow depth in centimetres at three volunteer sites.',
    columns: [{ title: 'Month', width: 0.34 }, { title: 'Valley garden', width: 0.22, align: 'right' }, { title: 'Hill farm', width: 0.22, align: 'right' }, { title: 'Coast road', width: 0.22, align: 'right' }],
    rows: [['December', '12', '31', '6'], ['January', '24', '58', '11'], ['February', '31', '74', '15'], ['March', '19', '52', '8']],
  },
};

export const BACK = {
  kicker: 'NEXT ISSUE',
  title: 'The Quiet Season',
  deck: 'What twelve people do when the sun leaves, the supply plane stops coming and the only fresh thing on the menu is bread.',
  subscribe: { title: 'Get every issue', text: 'FIRN comes out four times a year. Read it on paper or on screen.', address: 'firn.example/subscribe' },
  colophon: 'FIRN is set in Playfair Display, Source Serif 4 and Inter. All people, places and organisations in this issue are invented.',
};
