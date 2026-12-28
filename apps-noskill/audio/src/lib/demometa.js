// Light-weight demo catalogue (the audio itself is synthesized on demand by ./demos/index.js).
export const DEMOS_META = [
  {
    id: 'podcast',
    title: 'Podcast Intro',
    tagline: 'Voice over a music bed with automatic-style ducking',
    description: 'A synthesized host voice, a produced music bed whose volume envelope ducks under the speech, a jingle stinger and a riser. Edit the envelope, fades and labels.',
    icon: 'mic',
    tags: ['multitrack', 'envelope ducking', 'labels'],
  },
  {
    id: 'sounddesign',
    title: 'Sound Design Lab',
    tagline: 'Lasers, a boom, a drone and glitch bells in spectrogram view',
    description: 'Layered sci-fi effects across five tracks with spectrogram and multi-view lanes. Try pitch shift, reverb, time-shifting clips and zooming into sample level.',
    icon: 'wave',
    tags: ['spectrogram', 'time-shift', 'effects'],
  },
  {
    id: 'noisy',
    title: 'Noisy Recording Rescue',
    tagline: 'Hiss, hum, clicks and rumble to clean up',
    description: 'A voice recording ruined by hiss, 60 Hz hum, pops and rumble. Grab a noise profile from the room-tone label, run noise reduction, notch the hum with EQ and compare with the clean reference.',
    icon: 'broom',
    tags: ['noise reduction', 'EQ', 'A/B compare'],
  },
  {
    id: 'beat',
    title: 'Beat Sketch',
    tagline: 'A loop-based arrangement made of small clips',
    description: 'Drums, bass and a lead made of short clips: split, duplicate, join and rearrange them, then mix down to MP3 or WAV.',
    icon: 'beat',
    tags: ['clips', 'arrangement', 'export'],
  },
];
