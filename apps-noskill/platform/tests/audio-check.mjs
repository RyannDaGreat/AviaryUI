import * as A from '../src/lib/audio.js';
console.log(Object.keys(A).join(','));
const r=A.trackReport();
for (const [k,v] of Object.entries(r)) console.log(k, JSON.stringify(v));
console.log(A.jingleDuration('win_jingle'),A.jingleDuration('lose_jingle'),A.jingleDuration('start_jingle'),A.jingleDuration('coin'));
console.log(A.initAudio(), A.audioState()); A.sfx('coin'); A.playMusic('frost'); console.log(A.audioState()); A.stopMusic();
