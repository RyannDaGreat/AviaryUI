/**
 * Main-thread side of the slicing worker. One job at a time: a new job or cancelJob() terminates the running worker,
 * and the cancelled job's promise rejects with an Error whose `cancelled` flag is true.
 */

let current = null;  // {job: Worker, reject}

/** Command. Stops the running job, if any; its promise rejects with a cancelled Error. */
export function cancelJob() {
  if (!current) return;
  const {job, reject} = current;
  current = null;
  job.terminate();
  reject(Object.assign(new Error("Slicing cancelled"), {cancelled: true}));
}

/**
 * Command. Runs one worker job and resolves with its result message.
 * @param {object} message {type: "slice", objects, settings} or {type: "parse", text}
 * @param {(fraction: number, stage: string) => void} onProgress
 * @returns {Promise<{gcode: string, warnings: string[], stats: object|null, parsed: object}>} rejects with an Error on failure or cancel
 */
export function runJob(message, onProgress = () => {}) {
  cancelJob();
  const job = new Worker(new URL("../worker/slice.worker.js", import.meta.url), {type: "module"});
  return new Promise((resolve, reject) => {
    current = {job, reject};
    const end = () => { job.terminate(); if (current?.job === job) current = null; };
    job.onmessage = ({data}) => {
      if (data.type === "progress") onProgress(data.fraction, data.stage);
      else if (data.type === "done") { end(); resolve(data); }
      else if (data.type === "error") { end(); reject(new Error(data.message)); }
    };
    job.onerror = event => { end(); reject(new Error(event.message || "The slicing worker crashed")); };
    job.postMessage(message, message.objects ? message.objects.map(object => object.triangles.buffer) : []);
  });
}
