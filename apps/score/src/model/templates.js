/**
 * Instruments to add and starting layouts for a new score. A part is {id, name, abbr, instrument, clefs}; a layout is a list
 * of part ids. The instrument ids match the synth's INSTRUMENTS.
 */
import {CLEFS} from './score.js';

export const PART_TEMPLATES = [
  {id: 'piano', name: 'Piano', abbr: 'Pno.', instrument: 'piano', clefs: ['treble', 'bass']},
  {id: 'organ', name: 'Organ', abbr: 'Org.', instrument: 'organ', clefs: ['treble', 'bass']},
  {id: 'harpsichord', name: 'Harpsichord', abbr: 'Hpschd.', instrument: 'harpsichord', clefs: ['treble', 'bass']},
  {id: 'soprano', name: 'Soprano', abbr: 'S.', instrument: 'choir', clefs: ['treble']},
  {id: 'alto', name: 'Alto', abbr: 'A.', instrument: 'choir', clefs: ['treble']},
  {id: 'tenor', name: 'Tenor', abbr: 'T.', instrument: 'choir', clefs: ['treble-8vb']},
  {id: 'bass-voice', name: 'Bass', abbr: 'B.', instrument: 'choir', clefs: ['bass']},
  {id: 'violin', name: 'Violin', abbr: 'Vln.', instrument: 'violin', clefs: ['treble']},
  {id: 'violin-2', name: 'Violin II', abbr: 'Vln. II', instrument: 'violin', clefs: ['treble']},
  {id: 'viola', name: 'Viola', abbr: 'Vla.', instrument: 'viola', clefs: ['alto']},
  {id: 'cello', name: 'Cello', abbr: 'Vc.', instrument: 'cello', clefs: ['bass']},
  {id: 'contrabass', name: 'Double bass', abbr: 'Cb.', instrument: 'contrabass', clefs: ['bass']},
  {id: 'flute', name: 'Flute', abbr: 'Fl.', instrument: 'flute', clefs: ['treble']},
  {id: 'oboe', name: 'Oboe', abbr: 'Ob.', instrument: 'oboe', clefs: ['treble']},
  {id: 'clarinet', name: 'Clarinet', abbr: 'Cl.', instrument: 'clarinet', clefs: ['treble']},
  {id: 'horn', name: 'Horn', abbr: 'Hn.', instrument: 'horn', clefs: ['bass']},
  {id: 'trumpet', name: 'Trumpet', abbr: 'Tpt.', instrument: 'trumpet', clefs: ['treble']},
  {id: 'guitar', name: 'Guitar', abbr: 'Gtr.', instrument: 'guitar', clefs: ['treble-8vb']},
  {id: 'harp', name: 'Harp', abbr: 'Hp.', instrument: 'harp', clefs: ['treble', 'bass']},
  {id: 'marimba', name: 'Marimba', abbr: 'Mba.', instrument: 'marimba', clefs: ['treble', 'bass']},
];

/** Starting layouts shown as tiles in the New score dialog. */
export const LAYOUTS = [
  {id: 'piano', label: 'Piano', icon: 'mdi:piano', parts: ['piano']},
  {id: 'lead', label: 'Lead sheet', icon: 'mdi:guitar-pick', parts: ['violin'], renameFirst: 'Melody'},
  {id: 'satb', label: 'Choir SATB', icon: 'mdi:account-group-outline', parts: ['soprano', 'alto', 'tenor', 'bass-voice']},
  {id: 'quartet', label: 'String quartet', icon: 'mdi:violin', parts: ['violin', 'violin-2', 'viola', 'cello']},
  {id: 'trio', label: 'Piano trio', icon: 'mdi:music-box-multiple-outline', parts: ['violin', 'cello', 'piano']},
  {id: 'solo', label: 'Solo staff', icon: 'mdi:music-clef-treble', parts: ['flute']},
];

/**
 * Pure function. Resolve a template's clef names to clef objects.
 * @param {string[]} clefNames
 * @returns {object[]}
 * @example resolveClefs(['treble', 'bass'])[1].sign // 'F'
 */
export const resolveClefs = clefNames => clefNames.map(name => CLEFS[name]);
