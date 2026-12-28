// Words for review.pdf: a short newsletter article in draft, and the markup a reviewer left on it.
// All people, places and organisations are fictional. Each paragraph can carry marks; a mark's `phrase` must appear in the text exactly.
// Mark kinds: highlight (colour), underline, strike, note (sticky note), circle (ink loop), box (rectangle; `callout` adds a text box and an arrow).

export const ARTICLE = {
  title: 'The Edge of the Ice',
  subtitle: 'Why the line on the map keeps moving',
  byline: 'by A. Strand',
  running: 'Strand / The Edge of the Ice',
  status: 'For the station newsletter, second draft',
  paragraphs: [
    {
      text: 'Every autumn the sea freezes, and every spring it lets go. The line where the ice ends and open water begins looks fixed on a satellite map, but anyone who has stood on the shore at Halvorsen Ridge knows it behaves more like a slow tide, moving a few kilometres every week. This article explains what pushes that edge back and forth, and why the penguins, the supply ship and the weather forecasters all care where it sits.',
      marks: [
        { kind: 'note', phrase: 'The line where the ice ends', author: 'M. Lindqvist', note: 'Good opening. Can we find a shorter title? The current one sounds like a thriller.' },
      ],
    },
    {
      text: 'Three things move the edge. The first is wind. A steady offshore wind pushes loose ice away from the coast and opens a lane of dark water that can reach thirty kilometres in a single weekend. The second is the temperature of the water itself. Even a degree of warming in the upper layer thins the ice from below, and thin ice breaks up much faster than thick ice. The third is the swell, which travels thousands of kilometres from distant storms and flexes the floes until they crack.',
      marks: [
        { kind: 'circle', phrase: 'thirty kilometres', author: 'J. Okafor', note: 'Is this the fastest lane we have recorded, or a typical one? Please say which.' },
      ],
    },
    {
      text: 'Wind is the easiest of the three to see. On the ridge we keep a mast that records wind speed every ten minutes, and in a typical December there are about eleven days when the wind blows from the south-east at more than forty kilometres an hour. Those are the days the ice moves most. Basically, if you want to know where the edge will be on Friday, look at the wind on Wednesday.',
      marks: [
        { kind: 'strike', phrase: 'Basically, ', author: 'S. Park', note: 'Cut. The sentence works without it.' },
        { kind: 'underline', phrase: 'Those are the days the ice moves most', author: 'S. Park', note: 'Key claim. Keep it, and give the number of days in the next paragraph too.' },
      ],
    },
    {
      text: 'The ocean is harder to watch. Our nearest temperature buoy sits forty kilometres from the colony, and in January it reported a surface layer that was 0.4 degrees warmer than the ten-year average. That sounds small, but it was enough to take roughly a quarter of the remaining fast ice in the sound within two weeks. We checked the figure against two other instruments before trusting it.',
      marks: [
        { kind: 'note', phrase: 'Our nearest temperature buoy', author: 'J. Okafor', note: 'Please confirm the distance. I remember the buoy being closer to the colony.' },
        { kind: 'highlight', colour: 'pink', phrase: '0.4 degrees warmer than the ten-year average', author: 'J. Okafor', note: 'Needs a source line: which buoy, and which ten years?' },
      ],
    },
    {
      text: 'For the penguins the position of the edge sets the length of every foraging trip. When the edge is far away, a parent may walk for a full day before it reaches water, and the chick waits hungry. When the edge is close, the same parent can make two or three short trips in the time one long trip would take. The colony at Cape Marrow raised its best crop of chicks in a decade when the ice cleared early this year.',
      marks: [
        { kind: 'highlight', colour: 'yellow', phrase: 'raised its best crop of chicks in a decade', author: 'M. Lindqvist', note: 'Check against the census report before this goes out.' },
      ],
    },
    {
      text: 'The supply ship cares about the edge for the opposite reason. A captain wants the ice to be thin enough to cut through, but not so loose that it grinds against the hull in a swell. Last season the ship waited nine days off the coast for a lane to open, and the delay cost the station two flights and a good deal of patience.',
      marks: [
        { kind: 'note', phrase: 'Last season', author: 'S. Park', note: 'Which season? Give the year so readers can look it up.' },
        { kind: 'highlight', colour: 'blue', phrase: 'waited nine days off the coast', author: 'S. Park', note: 'Nine or ten? Ask the logistics office.' },
      ],
    },
    {
      text: 'Forecasters use all of this to predict the edge a week ahead, and they are right more often than not. The hard part is the last few kilometres. A forecast that misses by ten kilometres can send a field team out onto ice that is not there, which is why we still drill a test hole before every crossing, however good the satellite picture looks.',
      marks: [
        { kind: 'highlight', colour: 'green', phrase: 'we still drill a test hole before every crossing', author: 'M. Lindqvist', note: 'Nice detail. Keep.' },
      ],
    },
    {
      text: 'Why does a week matter? For a penguin colony, a week is the difference between a chick that is ready for the sea and one that is still downy when the ice leaves. Parents time their egg-laying to the ice, and they have kept the same calendar for thousands of years. If the ice moves faster than the calendar, some pairs will always arrive early or late, and the late ones lose their chicks.',
      marks: [],
    },
    {
      text: 'There is a quieter effect on the people. Our field teams plan their work around the ice, and every shift in the edge shifts the plan. The boat crew now makes its first trip to the Gannet Islands a fortnight earlier than it did when the station opened, and the long walks along the shore are over before the lanes open. Nobody complains, though a few of us miss the walks.',
      marks: [],
    },
    {
      text: 'None of this means the edge is simply retreating. Some years it stays late, some years it leaves early, and one cold spring in 2021 it never left the sound at all. What we can say is that the pattern is changing: the average date of break-up has moved about a week earlier over fourteen seasons. In the next article we will look at what that means for the krill.',
      marks: [
        { kind: 'box', phrase: 'what that means for the krill', author: 'J. Okafor', note: 'Say which issue the krill article is in.', callout: 'Say which issue carries the krill article, and the month it comes out.' },
      ],
    },
  ],
};
