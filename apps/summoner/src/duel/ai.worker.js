/**
 * Web worker: runs AI decisions off the main thread. Messages in: {id, key, level, seed, thinkMs, state} or {reset: key}.
 * Messages out: {id, answer, why} or {id, error}.
 */
import '../cards/index.js';
import {Game} from '../engine/index.js';
import {createAgent} from '../ai/index.js';

const agents = new Map();

self.onmessage = ({data}) => {
  if (data.reset) { agents.delete(data.reset); return; }
  const {id, key, level, seed, thinkMs, state} = data;
  try {
    let agent = agents.get(key);
    if (!agent || agent.level !== level) { agent = createAgent(level, seed, {thinkMs}); agents.set(key, agent); }
    const {answer, why} = agent.decide(new Game(state));
    self.postMessage({id, answer, why});
  } catch (error) {
    self.postMessage({id, error: error.stack ?? String(error)});
  }
};
