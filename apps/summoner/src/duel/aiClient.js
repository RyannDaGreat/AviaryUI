/**
 * Asks the AI for decisions. Uses a Web Worker; if a worker cannot be made, runs the AI on the main thread and says so.
 */
import {createAgent} from '../ai/index.js';

let worker = null, nextId = 1, workerFailed = null;
const waiting = new Map();
const mainThreadAgents = new Map();

function ensureWorker() {
  if (worker || workerFailed) return worker;
  try {
    worker = new Worker(new URL('./ai.worker.js', import.meta.url), {type: 'module'});
    worker.onmessage = ({data}) => {
      const job = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.error) job.reject(new Error(data.error)); else job.resolve({answer: data.answer, why: data.why});
    };
    worker.onerror = event => { for (const job of waiting.values()) job.reject(new Error(`AI worker failed: ${event.message}`)); waiting.clear(); };
  } catch (error) {
    workerFailed = `No Web Worker here (${error.message}); the AI thinks on the main thread and the page may pause.`;
    console.warn(workerFailed);
  }
  return worker;
}

/** Query. A message for the player when the AI runs without a worker, else null. */
export const aiNotice = () => { ensureWorker(); return workerFailed; };

/**
 * Command (reads the game). Asks the AI for the answer to the game's pending question.
 * @param {import('../engine/game.js').Game} game
 * @param {{key: string, level: string, seed: number, thinkMs: number}} options
 * @returns {Promise<{answer: any, why: string}>}
 */
export function decide(game, {key, level, seed, thinkMs}) {
  const w = ensureWorker();
  if (!w) {
    let agent = mainThreadAgents.get(key);
    if (!agent || agent.level !== level) { agent = createAgent(level, seed, {thinkMs}); mainThreadAgents.set(key, agent); }
    return new Promise(resolve => setTimeout(() => { const {answer, why} = agent.decide(game); resolve({answer, why}); }));
  }
  const id = nextId++;
  return new Promise((resolve, reject) => {
    waiting.set(id, {resolve, reject});
    w.postMessage({id, key, level, seed, thinkMs, state: {...game.s, log: []}});
  });
}

/** Command. Forgets a session's AI plans. */
export function resetAgents(key) {
  worker?.postMessage({reset: key});
  mainThreadAgents.delete(key);
}
