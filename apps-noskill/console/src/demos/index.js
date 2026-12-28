// Registry of built-in demo cartridges.  Each entry: { id, title, kind, blurb, build() -> cart }
import { buildHello } from './hello.js';
import { buildShmup } from './shmup.js';
import { buildPuzzle } from './puzzle.js';
import { buildPlatformer } from './platformer.js';
import { buildRacer } from './racer.js';
import { buildToy } from './toy.js';

export const DEMOS = [
  { id: 'shmup', title: 'Aurora Raid', kind: 'Shoot-em-up', blurb: 'Pilot a sled-ship through an aurora storm. Waves, bosses, power-ups.', build: buildShmup },
  { id: 'platformer', title: 'Floe Hopper', kind: 'Platformer', blurb: 'Hop, slide and flap across a scrolling arctic world.', build: buildPlatformer },
  { id: 'puzzle', title: 'Glacier Glide', kind: 'Puzzle', blurb: 'Slide across ice, fish in flipper. Plan every stop.', build: buildPuzzle },
  { id: 'racer', title: 'Snowdrift GP', kind: 'Racing', blurb: 'Pseudo-3D sled racing over hills and curves.', build: buildRacer },
  { id: 'toy', title: 'Aurora Synth', kind: 'Music toy', blurb: 'Play the sky: a generative music and light show.', build: buildToy },
  { id: 'hello', title: 'Hello Ice', kind: 'Starter', blurb: 'The tiniest working cart.', build: buildHello },
];
