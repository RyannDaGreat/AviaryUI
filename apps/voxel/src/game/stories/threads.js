/**
 * The story threads. A thread is a chain of notes spread over a few hundred blocks, each telling you which way the next one is, ending at a
 * person (or a place). The world plans one thread per story cell (plan.js); a note's `{next}` is replaced with a compass direction and a
 * distance to the next stop ("north-east, about 120 steps").
 *
 * Thread shape:
 *   id, title      key and name (the name shows in the Places menu)
 *   weight         how often a cell picks it
 *   notes[]        {site, post, title, text}: where it stands ("land", "hill", "shore", "woods"), what holds the note, the words
 *   end            {site, who, look, pose, style}: the last stop, where the person waits; `who` is the key of their dialogue tree
 *
 * All text is original. Plain, warm, specific; no stock phrases (see agents/ai_words.txt).
 */
export const THREADS = [
  {
    id: "wren", title: "The jar of light", weight: 4,
    notes: [
      {site: "land", post: "post", title: "A card on a fence post", text: "HELLO. I am hiding and you are the seeker. This is allowed, I checked.\nWalk {next}. Do not run. The hill gets angry if you run."},
      {site: "land", post: "cairn", title: "Under three stones", text: "Good. You are good at this.\nI hid the second note under stones, because stones keep secrets better than trees do.\nNow go {next}. Look for the big flat rock. It is my friend."},
      {site: "hill", post: "jar", title: "A jar on a stump", text: "This is where I catch the light. You put a jar out when the sun gets low, and the light comes in by itself. Then you carry it home like soup.\nI am nearly at the top. {next}."},
    ],
    end: {site: "hill", who: "wren", look: "girl", pose: "sit", style: "log_seat"},
  },
  {
    id: "harl", title: "The keeper of the lamp", weight: 3,
    notes: [
      {site: "shore", post: "post", title: "A board on a driftwood post", text: "To whoever walks the shore.\nThe lamp has been lit every night for forty-one years, and I have not been to the far end of this beach in thirty.\nIf you are tired of walking, go {next}. There is tea. It is not very good tea."},
      {site: "shore", post: "stump", title: "Scratched into a driftwood log", text: "The tide table is wrong again, so I stopped trusting it. Trust the gulls. When they all face the water, something is coming in.\nKeep going, {next}."},
      {site: "shore", post: "cairn", title: "Tied to a pile of beach stones", text: "I used to carve boats from driftwood and push them off the rocks. One came back with a sock in it. I have thought about that sock for years.\n{next}. You are nearly there."},
    ],
    end: {site: "shore", who: "harl", look: "keeper", pose: "stand", style: "lighthouse"},
  },
  {
    id: "odile", title: "The painter's afternoons", weight: 3,
    notes: [
      {site: "hill", post: "post", title: "A small painting, nailed up", text: "Stand here at the end of the afternoon and hold your thumb out at arm's length. The sun is about a thumb wide when it sits on the hills. I have ruined a good many paintings by being sure of that.\nMy next favourite place is {next}."},
      {site: "land", post: "stump", title: "A painting on a plank", text: "Green is never one green. Look at the grass here: yellow where the sun hits it, blue where it hides, nearly black under the fence.\nPaint what you see, not what you know. {next}."},
      {site: "hill", post: "cairn", title: "A rag held down by a stone", text: "I left a rag here with a little of every colour on it. It was an accident, and it is the best thing I have made.\nI am setting up at the last place, {next}."},
    ],
    end: {site: "hill", who: "odile", look: "painter", pose: "paint", style: "easel"},
  },
  {
    id: "tomas", title: "The boy who went exploring", weight: 3,
    notes: [
      {site: "land", post: "post", title: "A page torn from a notebook", text: "Ilse. I am not lost. I am exploring in a direction.\nIf you are reading this you are as stubborn as I thought. Walk {next}, and look for the next one. Bring the good socks."},
      {site: "woods", post: "stump", title: "Pinned to a stump", text: "I got as far as this tree and had a long think. I think I am a little lost.\nThe plan is to keep going, {next}. Turning around is for people with better memories."},
      {site: "land", post: "cairn", title: "Under a flat stone", text: "A fox looked at me here for a whole minute. I am telling you because nobody else will believe me.\n{next}."},
      {site: "land", post: "post", title: "A note in a sock", text: "I am sorry I ate the last of the bread. Come {next}. I made a fire."},
    ],
    end: {site: "land", who: "tomas", look: "brother", pose: "sit", style: "campfire"},
  },
  {
    id: "ilse", title: "The sister who followed", weight: 3,
    notes: [
      {site: "land", post: "post", title: "A note in a green mitten", text: "Tomas, if you come back this way. I followed your trail as far as the stream and the stream won.\nI went {next}, where it is flatter. Please wear a hat."},
      {site: "land", post: "stump", title: "A card tucked in a stump", text: "I am heading for the water. It is a good place to wait, because everything that is lost ends up there sooner or later, including socks.\n{next}."},
    ],
    end: {site: "shore", who: "ilse", look: "sister", pose: "sit", style: "lakeside"},
  },
  {
    id: "marit", title: "The beekeeper's hives", weight: 3,
    notes: [
      {site: "land", post: "post", title: "A tag on a hive box", text: "The bees are in a mood today. If you come near, walk slowly and think of nothing. Bees hate a plan.\nThe other hives are {next}."},
      {site: "woods", post: "stump", title: "Chalked on a stump", text: "I talk to the bees about everything. A death in the family, a good harvest, the weather. They are terrible at advice and wonderful at listening.\n{next}."},
      {site: "land", post: "cairn", title: "On a slate under a stone", text: "Clover honey is pale and tastes like early summer. Heather honey is dark and tastes like a long evening.\nI am at the last hive, {next}, with a kettle on."},
    ],
    end: {site: "land", who: "marit", look: "beekeeper", pose: "stand", style: "hives"},
  },
  {
    id: "joss", title: "The postman who could not find you", weight: 3,
    notes: [
      {site: "land", post: "post", title: "A printed notice", text: "NOTICE. A letter is waiting for the person at the end of this road. I have tried the end of this road. It has more road.\nI am trying {next}."},
      {site: "woods", post: "bench", title: "A card on a bench", text: "Second attempt. Delivered nothing. Ate a sandwich. The sandwich was a success.\nTrying {next}."},
      {site: "hill", post: "post", title: "A notice, a little tired", text: "I begin to think the road ends in a different place for every person.\nI am going {next} to check."},
    ],
    end: {site: "land", who: "joss", look: "postman", pose: "sit", style: "bench"},
  },
  {
    id: "dorrit", title: "The mapmaker's benches", weight: 3,
    notes: [
      {site: "hill", post: "post", title: "A scrap of map", text: "A map is a polite lie. This one is drawn from this spot. Up the hill, {next}, there is a better lie waiting."},
      {site: "land", post: "stump", title: "A sketch on a bark slab", text: "Rivers on maps are always straighter than rivers. I fixed this one by going to look at it.\n{next}."},
      {site: "hill", post: "bench", title: "A small x on a bench", text: "I mark every bench I sit on with a small x. There are a great many x.\n{next} is the last one for today."},
    ],
    end: {site: "hill", who: "dorrit", look: "mapmaker", pose: "sit", style: "map_table"},
  },
  {
    id: "lucan", title: "The astronomer's hilltops", weight: 3,
    notes: [
      {site: "hill", post: "post", title: "A card with a drawing of the moon", text: "The stars did not move. We did. Or they did. Come {next} and I will explain it badly."},
      {site: "hill", post: "cairn", title: "A page under a stone", text: "A lens is a piece of glass that has changed its mind about where light goes. Every telescope is an argument that light can be persuaded.\n{next}."},
      {site: "hill", post: "stump", title: "A star chart on a plank", text: "Venus rose before the sun this morning, as it does, and nobody clapped. I clapped.\nHigher, {next}."},
    ],
    end: {site: "hill", who: "lucan", look: "astronomer", pose: "stand", style: "telescope"},
  },
];
