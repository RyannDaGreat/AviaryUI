// A command that names a person who is gone (dead, or in another town) when the sim runs it. The sim and the near side both know this class: the sim throws it, the
// worker sends its `gone` ids with the error text (simworker.js), the client rejects with it again (simclient.js), and the near desks end that one step and say so.
// Why: a command waits for the worker (a day step may run first), so a person alive when it was posted can be dead when it runs. That is not a bug of the caller.

/**
 * A command was dropped because a person it names is gone. `gone`: their ids.
 * @example new PersonGone([639], "shop_open dropped: person 639 is not alive in town 1").gone // [639]
 */
export class PersonGone extends Error {
  constructor(gone, text) { super(text); this.name = "PersonGone"; this.gone = gone; }
}

/**
 * Command. What a near desk (stallsale.js, stallbuy.js) does when one of its jobs for person `id` fails. A PersonGone ends that step and its words go to `desk.goneWords` (nothing is thrown); the
 * person is not tried again only when he is the one who is gone. Any other error marks him failed and goes up (nothing is swallowed). Mutates desk.failed and desk.goneWords.
 * @param {{failed: Set<number>, goneWords: string[]}} desk @param {number} id @param {Error} error
 * @example endFailedJob(desk, 5, new PersonGone([5], "shop_close dropped: person 5 is not alive")) // desk.failed has 5, desk.goneWords has the words; returns
 */
export function endFailedJob(desk, id, error) {
  if (!(error instanceof PersonGone)) { desk.failed.add(id); throw error; }
  if (error.gone.includes(id)) desk.failed.add(id);
  desk.goneWords.push(error.message);
}
