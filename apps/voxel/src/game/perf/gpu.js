/**
 * GPU time per drawing step, from the browser's timer queries (EXT_disjoint_timer_query_webgl2). Safari and some drivers do not offer them:
 * `available` is then false and the panel says "GPU time not offered by this browser".
 *
 * A timer query cannot nest, so the steps are sequential: `begin` while another step is open is ignored and its time counts for the
 * step that is open (the shadow pass draws with gl.render, but it is "shadows", not "scene"). Results arrive a few frames late; each
 * query remembers its frame number and a frame's figures are published once all of its queries are back.
 */

/** Frames a query may stay unanswered before it is dropped (a lost context or a disjoint GPU event never answers some). */
const MAX_QUERY_AGE_FRAMES = 30;

export class GpuTimer {
  /** @param {WebGL2RenderingContext} gl */
  constructor(gl) {
    this.gl = gl;
    this.ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
    this.available = !!this.ext;
    /** @type {Array<{query: WebGLQuery, label: string, frame: number}>} queries sent, oldest first */
    this.pending = [];
    this.free = [];
    this.open = null;
    this.frame = 0;
    /** @type {Map<number, Record<string, number>>} ms per label of each frame that has answers */
    this.frames = new Map();
  }

  /** Command. Starts a new frame's figures. Call once per drawn frame. */
  nextFrame() { this.frame++; }

  /**
   * Command. Opens a step. Returns a token for `end`, or null when the browser has no timers or a step is already open.
   * @param {string} label - "shadows", "scene", "post" ...
   * @returns {object|null}
   */
  begin(label) {
    if (!this.available || this.open) return null;
    const query = this.free.pop() ?? this.gl.createQuery();
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, query);
    return this.open = {query, label, frame: this.frame};
  }

  /** Command. Closes the step `begin` opened (a null token does nothing). */
  end(token) {
    if (!token) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.open = null;
    this.pending.push(token);
  }

  /** Command. Collects every answered query into the frames. Call once per frame, after drawing. */
  collect() {
    if (!this.available) return;
    const gl = this.gl, disjoint = gl.getParameter(this.ext.GPU_DISJOINT_EXT);
    while (this.pending.length) {
      const q = this.pending[0], stale = this.frame - q.frame > MAX_QUERY_AGE_FRAMES;
      if (!stale && !gl.getQueryParameter(q.query, gl.QUERY_RESULT_AVAILABLE)) break;
      this.pending.shift();
      if (!stale && !disjoint) {
        const ms = gl.getQueryParameter(q.query, gl.QUERY_RESULT) / 1e6, f = this.frames.get(q.frame) ?? {};
        f[q.label] = (f[q.label] ?? 0) + ms; this.frames.set(q.frame, f);
      }
      this.free.push(q.query);
    }
  }

  /**
   * Command. Takes the figures of every frame whose queries have all come back, and forgets them.
   * @returns {Array<Record<string, number>>} ms per label, one entry per frame
   */
  take() {
    const oldestOpen = this.pending[0]?.frame ?? this.frame, done = [];
    for (const [frame, labels] of this.frames) if (frame < oldestOpen) { done.push(labels); this.frames.delete(frame); }
    return done;
  }

  /** Command. Gives the query objects back to the GPU. */
  dispose() {
    for (const q of [...this.free, ...this.pending.map(p => p.query)]) this.gl.deleteQuery(q);
    if (this.open) this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.free = []; this.pending = []; this.open = null; this.frames.clear();
  }
}
