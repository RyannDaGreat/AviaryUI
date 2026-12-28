/**
 * The built-in demo songs. Each `build()` returns a fresh project (new ids) made only from the built-in instruments.
 */
import * as house from "./house.js";
import * as lofi from "./lofi.js";
import * as dnb from "./dnb.js";
import * as synthwave from "./synthwave.js";
import * as trap from "./trap.js";
import * as chiptune from "./chiptune.js";
import * as electro from "./electro.js";
import * as futurebass from "./futurebass.js";
import * as disco from "./disco.js";
import * as jpop from "./jpop.js";
import * as rock from "./rock.js";
import * as techno from "./techno.js";
import * as dub from "./dub.js";
import * as orchestra from "./orchestra.js";
import * as ambient from "./ambient.js";
import * as waltz from "./waltz.js";
import * as vocal from "./vocal.js";
import * as flight from "./flight.js";
import * as neontide from "./neon-tide.js";
import * as staticbloom from "./static-bloom.js";
import * as glassharbor from "./glass-harbor.js";
import * as deepcurrent from "./deep-current.js";
import * as maydaysignal from "./mayday-signal.js";

export const DEMOS = [
  {id: "floe-motion", name: "Floe Motion", genre: "House", bpm: house.BPM, build: house.build,
    description: "Deep house in A minor: four-on-the-floor, offbeat hats, sidechained bass and minor-7th stabs, filter-swept builds."},
  {id: "snowfall-tapes", name: "Snowfall Tapes", genre: "Lo-fi hip hop", bpm: lofi.BPM, build: lofi.build,
    description: "Lazy-swing boom-bap, vinyl crackle, a wobbly electric piano on 9th chords and a round walking bass."},
  {id: "aurora-drive", name: "Aurora Drive", genre: "Synthwave", bpm: synthwave.BPM, build: synthwave.build,
    description: "Gated big snare, driving saw bass, a sixteenth arpeggio through a dotted echo and a gliding lead."},
  {id: "glacier-breaks", name: "Glacier Breaks", genre: "Drum and bass", bpm: dnb.BPM, build: dnb.build,
    description: "Two-step breaks at 174, a reese bass with a filter that opens on each build, wide pads and an FM pluck tune."},
  {id: "emperor-drift", name: "Emperor Drift", genre: "Trap", bpm: trap.BPM, build: trap.build,
    description: "Half-time trap in C minor: hi-hat rolls, a gliding 808 and an FM bell hook."},
  {id: "pixel-floe", name: "Pixel Floe", genre: "Chiptune", bpm: chiptune.BPM, build: chiptune.build,
    description: "An upbeat 8-bit tune: square leads, a bouncing triangle bass, fast arpeggios and crushed drums."},
  {id: "iceberg-alley", name: "Iceberg Alley", genre: "Electro house", bpm: electro.BPM, build: electro.build,
    description: "Melodic electro house in E minor: a plucked arpeggio intro, a snare-roll build, a detuned-saw lead over rolling bass that ducks under the kick, and a bell-and-piano breakdown."},
  {id: "slush-light", name: "Slush Light", genre: "Future bass", bpm: futurebass.BPM, build: futurebass.build,
    description: "Future bass in E-flat major: wide pumping saw chords, a gliding 808 sub, a glassy lead and a chopped bandpass motif in ping-pong delay. The second drop wobbles the chords with a synced filter."},
  {id: "rink-boogie", name: "Rink Boogie", genre: "Disco funk", bpm: disco.BPM, build: disco.build,
    description: "Funk and disco in C major: wah clav in sixteenths, a popping bass that jumps octaves in the chorus, electric piano, string runs, brass stabs and a percussion break. The chorus is sung, with a third above it in the last one."},
  {id: "snow-day-sprint", name: "Snow Day Sprint", genre: "J-pop", bpm: jpop.BPM, build: jpop.build,
    description: "Uptempo electronic pop in A major at 168: a rolling piano, a plucked arpeggio, a sung verse, pre-chorus and chorus with a harmony part, and a last chorus that jumps up a whole step."},
  {id: "blizzard-highway", name: "Blizzard Highway", genre: "Rock", bpm: rock.BPM, build: rock.build,
    description: "Rock in E minor played on synths through distortion: double-tracked rhythm guitars, a lead with dotted echo, organ, a sixteen-bar solo and a half-time breakdown where the drive winds up."},
  {id: "black-ice", name: "Black Ice", genre: "Techno", bpm: techno.BPM, build: techno.build,
    description: "Dark techno in A minor: a bass that rolls between the kicks through a filter wobble, an acid line swept by cutoff and resonance automation, stabs in a long echo and a kick-free breakdown."},
  {id: "thin-ice-dub", name: "Thin Ice Dub", genre: "Dub reggae", bpm: dub.BPM, build: dub.build,
    description: "Reggae turning into dub in G minor: a one-drop beat, a deep bass, offbeat chops and organ bubble, a melodica tune, then echo throws and a sweeping band filter while instruments drop in and out."},
  {id: "last-stand", name: "Last Stand", genre: "Orchestral", bpm: orchestra.BPM, build: orchestra.build,
    description: "Trailer-style orchestra in D minor: a quiet piano opening, a staccato string ostinato, brass swells, taiko-style toms, risers and impacts, and a final section that lifts to E."},
  {id: "still-water", name: "Still Water", genre: "Ambient", bpm: ambient.BPM, build: ambient.build,
    description: "Slow ambient downtempo in F lydian: three layers of pads, an electric piano, a glass bell tune in long echoes, a soft beat and a deep sub, with slow filter and volume movement."},
  {id: "ferry-waltz", name: "Ferry Waltz", genre: "Waltz", bpm: waltz.BPM, build: waltz.build,
    description: "A waltz in 3/4, A minor turning to A major: piano oom-pah-pah, harp arpeggios, strings, a cello and violin line, a quiet breakdown and a slowing ending."},
  {id: "ice-song", name: "Ice Song", genre: "Vocal pop", bpm: vocal.BPM, build: vocal.build,
    description: "A short song for Penguin Voice in C major: a sung verse and chorus about a penguin on the ice over electric piano, bass and a light beat, with a hummed ooh part under the chorus."},
  {id: "flight-under-ice", name: "Flight Under Ice", genre: "Electro, sung", bpm: flight.BPM, build: flight.build,
    description: "High-energy electro at 172 BPM with a half-time beat, in A minor: a sung verse, a rising pre-chorus, a soaring sung chorus with a harmony part, big supersaw drops, and a last chorus and drop that jump up a whole step."},
  {id: "neon-tide", name: "Neon Tide", genre: "Dance pop, sung", bpm: neontide.BPM, build: neontide.build,
    description: "Sung dance pop about swimming at night under the city lights: WebSurge supersaw chords, a plucked arpeggio, a rolling bass and a harmony voice in the chorus."},
  {id: "static-bloom", name: "Static Bloom", genre: "Bass music", bpm: staticbloom.BPM, build: staticbloom.build,
    description: "Instrumental bass music with half-time drops: seven different WebSurge basses, gritty leads, a robot-voice melody and risers."},
  {id: "glass-harbor", name: "Glass Harbor", genre: "Dream pop, sung", bpm: glassharbor.BPM, build: glassharbor.build,
    description: "A dawn-lit dream-pop anthem about a frozen harbor, with lead and harmony vocals over glassy WebSurge pads, bells and a warm bass."},
  {id: "deep-current", name: "Deep Current", genre: "Downtempo", bpm: deepcurrent.BPM, build: deepcurrent.build,
    description: "Slow-moving downtempo electronica in G minor, with evolving WebSurge pads, a deep sub and one expressive violin lead over soft drums."},
  {id: "mayday-signal", name: "Mayday Signal", genre: "Melodic electro, sung", bpm: maydaysignal.BPM, build: maydaysignal.build,
    description: "An original song at 140 BPM in D minor about a distress call in a storm. The word MAYDAY keyed in Morse code is the hook, on a radio beep and then a supersaw lead. Sung verse, rising pre-chorus and chorus with a harmony part, two drops, and a last chorus and drop a whole step up."},
];
