// Words and numbers for report.pdf. All people, places and organisations are fictional.

export const REPORT = {
  org: 'Southern Ice Research Consortium',
  station: 'Halvorsen Ridge Station',
  title: 'Antarctic Field Report',
  year: '2026',
  subtitle: 'Season 14 at Halvorsen Ridge: penguins, sea ice and the people who count them',
};

export const FOREWORD = 'Every summer the ridge wakes up. The sun stops setting, the sea ice loosens its grip on Kestrel Sound, and forty thousand Adélie penguins return to the same stony terraces they have used for at least six thousand years. This report is our record of that return: what we counted, what we measured, what surprised us, and what we think it means for a coastline that is changing faster than any of us expected when the station first opened.';

export const GLANCE = [
  { value: '38,920', label: 'breeding pairs counted' },
  { value: '1,146', label: 'GPS foraging tracks' },
  { value: '+1.1 °C', label: 'above the 30-year mean' },
  { value: '212', label: 'days of fieldwork' },
];

const FIGS = {
  map: { kind: 'figure', fig: 'map', height: 232, caption: 'The Kestrel Coast field area. Foraging transects T1 to T3 radiate from the station toward the summer ice edge; shaded rings show the continental shelf.' },
  census: { kind: 'figure', fig: 'census', height: 190, caption: 'Breeding pairs at Cape Marrow, 2017 to 2026, from drone mosaics counted in the first week of December. The 2026 count is highlighted.' },
  foraging: { kind: 'figure', fig: 'foraging', height: 200, caption: 'Distance from the colony to the sea-ice edge (left axis) against the mean duration of a foraging trip (right axis), by week of the season.' },
  diet: { kind: 'figure', fig: 'diet', height: 150, caption: 'Diet composition by mass from 214 stomach-flush samples, December to January.' },
  iceberg: { kind: 'figure', fig: 'iceberg', height: 210, caption: 'Tabular icebergs grounded on the outer shelf in late January. Their meltwater plumes attract the krill swarms the birds depend on.' },
  temperature: { kind: 'figure', fig: 'temperature', height: 210, caption: 'Monthly air temperature at the station mast. The shaded band spans the mean daily minimum and maximum; the dashed line is the 1991 to 2020 average.' },
  energy: { kind: 'figure', fig: 'energy', height: 112, caption: 'Where the station’s energy came from this season. Wind overtook diesel for the first time in 2023.' },
  sunset: { kind: 'figure', fig: 'sunset', height: 230, caption: 'Pack ice in Kestrel Sound at 1:40 a.m. on the first night the sun dipped below the horizon, 14 February.' },
};

/** Ordered blocks of the report body. kind: chapter | section | p | figure | quote | table | callout | stats | list */
export const BODY = [
  { kind: 'chapter', number: 1, title: 'A Season on the Ridge', kicker: 'Station overview',
    intro: 'Season 14 opened under clear skies and closed in a blizzard, and between those two days the station hosted twenty-six researchers, four support staff, one very persistent skua and the largest Adélie census in a decade.' },
  { kind: 'section', title: 'The station' },
  { kind: 'p', text: 'Halvorsen Ridge Station sits on a low spine of granite between the Halvorsen Ice Piedmont and the open water of Kestrel Sound. It is a small place by Antarctic standards: six modules raised on steel legs so the wind can scour the snow from beneath them, a garage, a boat shed, a laboratory that doubles as a cinema on Saturdays, and a covered walkway that every new arrival learns to love in their first storm.' },
  { kind: 'p', text: 'The station was built to answer one question well rather than many questions badly. That question is how the penguins of the Kestrel Coast respond to changes in sea ice, and fourteen seasons in, the answer is becoming clearer. The birds are adaptable, but their flexibility has limits, and those limits are set by how far they must travel to find food for their chicks.' },
  { kind: 'table', caption: 'Station facts.', columns: [{ title: 'Item', width: 0.42 }, { title: 'Detail', width: 0.58 }],
    rows: [['Established', 'January 2012'], ['Elevation', '41 m above sea level'], ['Summer capacity', '38 people'], ['Winter crew', '12 people'], ['Runway', '1.8 km blue-ice strip, 9 km inland'], ['Nearest neighbour', '410 km along the coast']] },
  { kind: 'section', title: 'This season in numbers' },
  { kind: 'p', text: 'The first aircraft landed on the blue-ice runway on 3 November, a week earlier than planned, after an unusually calm spell let the ground team groom the strip ahead of schedule. Within ten days the summer crew was complete and the field programme was running at full strength. Fieldwork continued until 31 March, when the last boat returned from Gannet Islands with the final batch of recovered tags.' },
  { kind: 'stats', items: [{ value: '26', label: 'researchers' }, { value: '212', label: 'field days' }, { value: '1,146', label: 'GPS tracks' }, { value: '3', label: 'colonies' }] },
  { kind: 'p', text: 'In total the team logged 212 field days, deployed 1,280 miniature GPS loggers and recovered 1,146 complete tracks, a recovery rate of nearly ninety per cent. Drone surveys covered every sub-colony twice, and the weather mast recorded continuously through the season apart from a six-hour outage during the February storm, when a gust of 132 km/h tore the anemometer from its arm.' },
  { kind: 'section', title: 'Where we worked' },
  { kind: 'p', text: 'Our work is concentrated on three colonies. Cape Marrow, the largest, lies four kilometres north-east of the station and is reached on foot along the shore. Skua Point is a smaller colony on the southern edge of the piedmont, and the Gannet Islands are a scatter of rocky islets in the outer sound that we visit by boat when the ice allows.' },
  FIGS.map,
  { kind: 'p', text: 'The three foraging transects shown on the map are the routes our tracked birds use most often. They are not fixed paths, of course, but corridors that shift with the ice edge as the season progresses. By late January most birds were travelling along T2, straight out into the open water that appears when the fast ice in the sound finally breaks up.' },

  { kind: 'chapter', number: 2, title: 'Counting the Colony', kicker: 'The census',
    intro: 'Counting forty thousand nearly identical birds is harder than it sounds. This year, for the first time, we did it twice: once by hand on the ground and once by machine from the air, and the two counts agreed to within one per cent.' },
  { kind: 'section', title: 'Methods' },
  { kind: 'p', text: 'The census follows the same protocol every year. In the first week of December, when most pairs are incubating and few birds are away at sea, a fixed-wing drone flies a lawnmower pattern over each sub-colony at sixty metres. The resulting images are stitched into a single mosaic with a ground resolution of about two centimetres, enough to see the white eye-ring of every sitting bird.' },
  { kind: 'p', text: 'Until this season the mosaics were counted by hand, a task that took two people most of the winter. This year a small neural network trained on eleven years of hand counts did the same job overnight. We still counted three sub-colonies by hand as a check, and the machine count fell within one per cent of the human count on all three.', highlight: { phrase: 'the machine count fell within one per cent of the human count on all three', note: 'Worth repeating next season with a different team doing the hand count, so we are not just testing the network against the people who trained it.' } },
  { kind: 'section', title: 'Results' },
  { kind: 'p', text: 'We counted 38,920 breeding pairs at Cape Marrow, up 6.2 per cent on last season and the highest figure since 2019. After four difficult years, the colony appears to be recovering, although it remains well below the peak of 42,600 pairs recorded in the same year.' },
  FIGS.census,
  { kind: 'p', text: 'The recovery is welcome, but we are cautious about reading too much into a single season. Adélie populations fluctuate naturally, and two good years in a row would tell us much more than one. What we can say is that the conditions this season were close to ideal: the ice broke up early, the krill arrived on time and there were no late-season storms during the critical weeks of chick-rearing.' },
  { kind: 'quote', text: 'You stand at the top of the terrace and the noise hits you first, then the smell, and only then do you see them: thousands of small black backs, every one of them exactly where it was last year.', by: 'Tomás Reyes, field coordinator' },
  { kind: 'section', title: 'Sub-colony trends' },
  { kind: 'p', text: 'Every sub-colony grew this season, but not equally. South Moraine, which lost almost a quarter of its pairs between 2019 and 2023, grew fastest for the second year running. North Terrace and Long Shingle remain the largest groups, together holding more than half of the colony.' },
  { kind: 'table', caption: 'Breeding pairs by sub-colony, Cape Marrow.', columns: [{ title: 'Sub-colony', width: 0.34 }, { title: '2024', width: 0.16, align: 'right' }, { title: '2025', width: 0.16, align: 'right' }, { title: '2026', width: 0.16, align: 'right' }, { title: 'Change', width: 0.18, align: 'right' }],
    rows: [['North Terrace', '9,840', '10,210', '10,960', '+7.3%'], ['Lighthouse Rocks', '7,120', '7,380', '7,710', '+4.5%'], ['Long Shingle', '11,460', '11,050', '11,620', '+5.2%'], ['South Moraine', '6,780', '8,010', '8,630', '+7.7%']],
    total: ['Total', '35,200', '36,650', '38,920', '+6.2%'] },
  { kind: 'p', text: 'One explanation for the recovery at South Moraine is simple geography. The sub-colony sits closest to the meltwater stream that drains the piedmont, and in warm years the stream floods the lowest nests. This season the floods came late, after most chicks had moved to higher ground, and breeding success there was the best we have recorded.' },

  { kind: 'chapter', number: 3, title: 'Following the Foragers', kicker: 'Foraging and sea ice',
    intro: 'A penguin parent with a hungry chick is on a clock. Every hour it spends travelling to the ice edge is an hour its partner spends fasting on the nest, and every extra kilometre makes the next meal a little smaller.' },
  { kind: 'section', title: 'Tagging' },
  { kind: 'p', text: 'Our loggers weigh eleven grams, about a third of one per cent of an adult Adélie, and are attached to the feathers of the lower back with waterproof tape that falls away at the next moult. Each logger records position every two minutes and depth every second, which lets us reconstruct not only where a bird went but how deep it dived and how often it caught something.' },
  { kind: 'p', text: 'Birds were tagged at the nest after a change-over, when the returning partner had just taken up incubation duty. Handling took less than four minutes per bird, and in almost every case the tagged bird walked calmly to the shore and set off as if nothing had happened.' },
  { kind: 'section', title: 'Trip length and sea ice' },
  { kind: 'p', text: 'The clearest pattern in this season’s tracks is the close link between foraging trip length and the distance to the sea-ice edge. In early November the edge lay more than sixty kilometres offshore and an average trip lasted forty-one hours. By mid-January the edge had retreated to within ten kilometres of the colony and trips had shortened to around twelve hours.' },
  FIGS.foraging,
  { kind: 'p', text: 'Shorter trips mean more meals per chick per day, and the timing matters enormously. In seasons when the ice stays late, the shortest trips arrive after the chicks have already passed their period of fastest growth. This year the ice cleared about a week ahead of the long-term average, which is almost certainly the main reason for the colony’s strong breeding success.' },
  FIGS.iceberg,
  { kind: 'section', title: 'What the birds ate' },
  { kind: 'p', text: 'Antarctic krill made up nearly three-quarters of the diet by mass, a little higher than in recent years. Crystal krill, a smaller species that lives under the fast ice, was important early in the season, while silverfish became more common in late January as the birds began to range further along the coast.' },
  FIGS.diet,
  { kind: 'callout', title: 'Why krill matters', text: 'Krill are small, shrimp-like crustaceans that graze on the algae growing beneath the sea ice. Fewer months of ice mean less algae, and less algae means fewer krill the following summer. That chain links the penguins on the shore to the winter sea ice they never see.' },

  { kind: 'chapter', number: 4, title: 'Weather and the Changing Ice', kicker: 'Climate record',
    intro: 'The station’s weather mast has recorded temperature, wind and humidity every ten minutes since 2012. Taken one season at a time, the record is a story of storms and calms. Taken as a whole, it shows a coast that is steadily warming.' },
  { kind: 'section', title: 'A warm year' },
  { kind: 'p', text: 'The mean air temperature for the twelve months to November was 1.1 °C above the 1991 to 2020 average, making this the third warmest year in the station record. The warmth was concentrated in summer and early autumn. January was the warmest month we have ever recorded, with a mean of 1.6 °C and eleven days above freezing at midnight.' },
  FIGS.temperature,
  { kind: 'p', text: 'Winter, by contrast, was close to average, and the coldest night of the year, minus 34.2 °C on 18 August, was only a little warmer than the long-term norm. This pattern of warm summers and ordinary winters matches what we see along much of the coast, and it is the summers that matter most for the penguins.' },
  { kind: 'callout', title: 'Record warmth, 9 February', text: 'At 3:10 p.m. on 9 February the mast recorded 11.4 °C, the highest temperature in the station’s history. A warm, dry wind descending from the ice sheet pushed the temperature up by fourteen degrees in four hours. Meltwater ran across the terraces at Cape Marrow until late in the evening.' },
  { kind: 'section', title: 'The season month by month' },
  { kind: 'table', caption: 'Monthly weather summary at the station mast.', columns: [{ title: 'Month', width: 0.22 }, { title: 'Mean °C', width: 0.15, align: 'right' }, { title: 'Max gust km/h', width: 0.2, align: 'right' }, { title: 'Snow cm', width: 0.14, align: 'right' }, { title: 'Sun hours', width: 0.15, align: 'right' }, { title: 'Calm days', width: 0.14, align: 'right' }],
    rows: [['November', '−2.4', '118', '21', '312', '6'], ['December', '0.8', '96', '9', '401', '11'], ['January', '1.6', '87', '4', '428', '14'], ['February', '−0.4', '132', '17', '296', '8'], ['March', '−5.9', '154', '38', '158', '3']] },
  { kind: 'p', text: 'February brought the season’s two most memorable days: the record warmth on the 9th, and the storm of the 22nd, when winds gusted to 132 km/h for six hours and the station was locked down for most of a day. March was colder and windier still, with the strongest gust of the season, 154 km/h, arriving on the night the last field team was due to leave Gannet Islands.' },
  { kind: 'section', title: 'Sea ice' },
  { kind: 'p', text: 'Fast ice in Kestrel Sound broke up on 6 January, nine days earlier than the long-term average and the second earliest date on record. Satellite images show that the pack ice beyond the sound was also thinner than usual, with large areas of open water appearing by late December. For the penguins this was mostly good news, bringing the feeding grounds within easy reach during chick-rearing.' },
  { kind: 'p', text: 'The longer view is less comfortable. Earlier break-up and shorter ice seasons help the birds in the short term but threaten the krill that depend on winter ice. If that trend continues, the generous summers of recent years may give way to leaner ones, and the colony’s recovery could prove to be a pause rather than a turning point.' },

  { kind: 'chapter', number: 5, title: 'Life at Halvorsen Ridge', kicker: 'People and logistics',
    intro: 'Science at the edge of the world runs on diesel, sunlight, wind, bread and patience, in roughly that order. This chapter is about the people and machines that keep the station running so the research can happen.' },
  { kind: 'section', title: 'The team' },
  { kind: 'p', text: 'Thirty people lived at the station at the height of the season: twenty-six researchers from nine countries, a station manager, a mechanic, an electrician and a cook. Twelve of them stayed on for the winter, keeping the weather mast and the long-term instruments running through four months of darkness.' },
  { kind: 'p', text: 'Most researchers spent between six weeks and four months on the ridge. Daily life follows a simple rhythm: breakfast at seven, fieldwork whenever the weather allows, a shared dinner at six and a briefing for the next day at eight. On stormy days the laboratory fills up, and the backlog of data entry finally gets done.' },
  FIGS.sunset,
  { kind: 'quote', text: 'People ask what we eat. The honest answer is bread. I bake nine loaves a day, and on storm days, when nobody can go outside, it is twelve.', by: 'Priya Valdivia, station cook' },
  { kind: 'section', title: 'Power and supplies' },
  { kind: 'p', text: 'Two wind turbines and a solar array on the garage roof supplied nearly three-quarters of the station’s energy this season. Diesel generators cover the rest, mostly during calm spells and the long winter night. Waste heat from the generators warms the water supply and the laboratory, so very little of the fuel’s energy goes to waste.' },
  FIGS.energy,
  { kind: 'p', text: 'Supplies arrive once a year by ship, usually in late December, and by air throughout the summer. This season the ship delivered 240 tonnes of cargo, including 180,000 litres of fuel, a replacement turbine blade and, to the delight of the winter crew, a new espresso machine.' },
  { kind: 'section', title: 'Safety' },
  { kind: 'p', text: 'There were no serious injuries this season. Field teams carried satellite messengers and checked in twice a day, and every sea-ice crossing was preceded by a drill survey of ice thickness. The station doctor treated thirty-one minor complaints, most of them blisters, sunburn and the occasional penguin peck.' },

  { kind: 'chapter', number: 6, title: 'Looking Ahead', kicker: 'Outlook',
    intro: 'One good season does not make a trend, but it does give us room to plan. Next season we will extend the tracking programme into winter and begin a new study of how meltwater floods affect breeding success.' },
  { kind: 'section', title: 'Recommendations' },
  { kind: 'list', items: [
    'Continue the drone census every December and keep hand counts for at least three sub-colonies each year as an independent check on the counting network.',
    'Deploy twenty long-life loggers in March to follow birds through the winter and learn where they find the edge of the pack ice.',
    'Install two additional weather stations on the piedmont to measure the warm, dry winds that caused this season’s record temperature.',
    'Survey the meltwater channels at South Moraine and test simple stone barriers that could protect the lowest nests during floods.',
    'Share the census and tracking data openly within six months of each season, so that other teams along the coast can compare their colonies with ours.',
  ] },
  { kind: 'section', title: 'Acknowledgements' },
  { kind: 'p', text: 'This work would not be possible without the logistics staff, pilots and ship’s crew who carried us, fed us and brought us home. We thank the winter crew for keeping the long-term instruments running through the dark months, and the volunteers who spent the austral winter checking the counting network’s work by hand.' },
  { kind: 'p', text: 'Most of all we thank the penguins of Cape Marrow, who tolerate our presence with remarkable patience and who, every November, remind us why we come back.' },
];

/** Numbers behind the charts. They agree with the prose and tables above. */
export const DATA = {
  census: {
    years: ['2017', '2018', '2019', '2020', '2021', '2022', '2023', '2024', '2025', '2026'],
    pairs: [41200, 39850, 42600, 38100, 36900, 37400, 37800, 35200, 36650, 38920],
  },
  foraging: {
    weeks: ['4 Nov', '11', '18', '25', '2 Dec', '9', '16', '23', '30', '6 Jan', '13', '20', '27', '3 Feb'],
    iceEdgeKm: [62, 58, 55, 49, 41, 33, 26, 18, 12, 9, 7, 8, 10, 14],
    tripHours: [41, 39, 38, 35, 31, 27, 22, 18, 15, 13, 12, 12.5, 14, 16],
  },
  diet: [
    { label: 'Antarctic krill', value: 71 },
    { label: 'Crystal krill', value: 12 },
    { label: 'Antarctic silverfish', value: 11 },
    { label: 'Lanternfish and other', value: 6 },
  ],
  temperature: {
    months: ['Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'],
    mean: [0.8, 1.6, -0.4, -5.9, -10.2, -12.8, -14.6, -15.1, -13.9, -10.4, -6.2, -2.1],
    max: [6.4, 8.9, 5.1, 0.6, -2.9, -4.4, -5.8, -6.0, -5.1, -2.6, 0.2, 3.9],
    min: [-4.1, -3.6, -6.8, -12.5, -18.7, -22.3, -25.6, -26.9, -24.8, -19.1, -13.0, -8.2],
    normal: [0.1, 0.6, -1.5, -6.9, -11.6, -14.1, -15.8, -16.4, -15.2, -11.3, -6.9, -2.8],
  },
  energy: [
    { label: 'Wind turbines', value: 46 },
    { label: 'Solar array', value: 27 },
    { label: 'Diesel generators', value: 21 },
    { label: 'Waste-heat recovery', value: 6 },
  ],
};

/** Markup that ships inside report.pdf. The first highlight is attached to the paragraph that carries `highlight` in BODY. */
export const ANNOTATIONS = {
  reviewer: 'Ines Falk',
  coordinator: 'Tomás Reyes',
  extra: [
    { kind: 'highlight', colour: 'green', phrase: 'two good years in a row would tell us much more than one', author: 'Tomás Reyes', note: 'Good line for the press summary.' },
    { kind: 'note', colour: 'yellow', phrase: 'the third warmest year in the station record', author: 'Ines Falk', note: 'Check this ranking against the 2025 mast calibration before the report goes out.' },
  ],
};
