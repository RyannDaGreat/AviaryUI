/*
  The sound names the game can ask for. audio.js (the synthesiser) exports the same list as SFX_NAMES;
  tests/rules.mjs checks the two agree. This file has no imports so the rules engine can run in Node.
*/
export const SOUND_NAMES = [
  "flipperUp", "flipperDown", "bumper", "sling", "target", "dropTarget", "dropReset", "spinner", "rollover", "saucerEnter", "saucerKick",
  "plungerPull", "launch", "wall", "rubber", "rampEnter", "rampExit", "magnet", "gate", "ballLost", "ballSave", "extraBall", "jackpot",
  "multiball", "modeStart", "modeEnd", "missionComplete", "combo", "tilt", "warning", "nudge", "gameOver", "highScore", "lightOn", "countdown",
];
