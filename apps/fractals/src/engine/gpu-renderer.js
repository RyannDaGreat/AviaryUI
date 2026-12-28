/**
 * WebGPU backend. Same interface and same picture as gl-renderer.js: one ray-marched sample per pass into a float
 * accumulation texture (a running average, two textures swapped each pass), presented tone-mapped on the canvas.
 *
 * Interface shared by both backends:
 *   kind, ready (Promise), setSize(w, h), renderSample(uniforms, {width, height, accumulate}),
 *   present(uniforms, {width, height}), probe(uniforms) -> {hitT, surfaceD}, readPixels(uniforms) -> Uint8ClampedArray, sync(), destroy()
 * Extra here: finish() (a Promise that resolves when the GPU has run everything submitted so far).
 *
 * Ordering: every call writes its uniforms and submits its own command buffer at once, and the queue runs them in call
 * order. So probe() and readPixels() called right after renderSample() see that sample without any waiting.
 *
 * Formats: rgba32float is a core render target in WebGPU, so no fallback format is needed. It is not filterable without
 * the optional `float32-filterable` feature, so the shaders read it with textureLoad and blend by hand.
 */
import {marchWgslSource, displayWgslSource} from "./shader-wgsl.js";
import {SLOT_COUNT} from "./layout.js";

const ACCUM_FORMAT = "rgba32float";
const READBACK_FORMAT = "rgba8unorm";     // read-back is RGBA byte order; the canvas format may be BGRA
const FLOAT_PIXEL_BYTES = 16;             // RGBA32F
const PROBE_FLOATS = 4;
const ROW_ALIGNMENT = 256;                // WebGPU rule: bytesPerRow of a texture-to-buffer copy is a multiple of 256
const DISPLAY_PARAM_FLOATS = 6;           // scale (2), canvas size (2), texture size (2): struct DisplayParams in shader-wgsl.js
const UNIFORM_BYTES = SLOT_COUNT * 16;
const CLEAR = {r: 0, g: 0, b: 0, a: 0};

/**
 * Pure function. Rounds a byte count up to a multiple of an alignment.
 *
 * @param {number} bytes - Byte count
 * @param {number} alignment - Alignment in bytes
 * @returns {number}
 *
 * @example alignUp(1280, 256) // 1280
 * @example alignUp(1284, 256) // 1536
 */
export function alignUp(bytes, alignment) {
  return Math.ceil(bytes / alignment) * alignment;
}

export class GPURenderer {
  /**
   * Command. Takes a WebGPU context on the canvas and starts opening the device and compiling the shaders.
   * Await `ready` before drawing.
   *
   * @param {HTMLCanvasElement|OffscreenCanvas} canvas - Target canvas (it keeps this context type for good)
   */
  constructor(canvas) {
    this.kind = "webgpu";
    this.canvas = canvas;
    this.onLost = () => {};
    this.lost = false;
    this.destroyed = false;
    this.released = false;
    this.built = false;
    this.width = 0; this.height = 0;
    this.maxTextureSize = 0;                // filled in when the device is open
    if (typeof navigator === "undefined" || !navigator.gpu) throw new Error("This browser has no WebGPU, so the fractals cannot be drawn with it.");
    this.context = canvas.getContext("webgpu");
    if (!this.context) throw new Error("This canvas could not be given a WebGPU context (it may already have a WebGL one).");
    this.ready = this.#build();
  }

  /** Command. Opens the device, compiles both shaders into pipelines and makes the fixed buffers and textures. */
  async #build() {
    const adapter = await navigator.gpu.requestAdapter({powerPreference: "high-performance"});
    if (!adapter) throw new Error("No WebGPU adapter was found.");
    let device;
    try {
      device = await adapter.requestDevice({requiredLimits: {maxTextureDimension2D: adapter.limits.maxTextureDimension2D}});
    } catch (error) {
      throw new Error(`The graphics card refused to open a WebGPU device: ${error.message}`);
    }
    this.device = device;
    this.maxTextureSize = device.limits.maxTextureDimension2D;
    device.lost.then(info => {
      if (this.destroyed) return;
      this.lost = true;
      console.error(`The WebGPU device was lost (${info.reason}): ${info.message}`);
      this.onLost("lost");
    });
    device.addEventListener("uncapturederror", event => console.error(`WebGPU error: ${event.error.message}`));

    this.canvasFormat = navigator.gpu.getPreferredCanvasFormat();
    this.context.configure({device, format: this.canvasFormat, alphaMode: "opaque"});

    const stage = GPUShaderStage.FRAGMENT;
    const uniformEntry = binding => ({binding, visibility: stage, buffer: {type: "uniform"}});
    const textureEntry = {binding: 1, visibility: stage, texture: {sampleType: "unfilterable-float"}};
    this.marchLayout = device.createBindGroupLayout({label: "march layout", entries: [uniformEntry(0), textureEntry]});
    this.displayLayout = device.createBindGroupLayout({label: "display layout", entries: [uniformEntry(0), textureEntry, uniformEntry(2)]});

    this.uniformBuffer = device.createBuffer({label: "uniforms", size: UNIFORM_BYTES, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST});
    this.displayBuffer = device.createBuffer({label: "display params", size: DISPLAY_PARAM_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST});

    const [marchModule, displayModule] = await Promise.all([
      this.#module(marchWgslSource(), "ray marcher"),
      this.#module(displayWgslSource(), "display"),
    ]);
    const pipelines = await Promise.all([
      this.#pipeline(marchModule, this.marchLayout, ACCUM_FORMAT, "ray marcher"),
      this.#pipeline(displayModule, this.displayLayout, this.canvasFormat, "display (canvas)"),
      this.canvasFormat === READBACK_FORMAT ? null : this.#pipeline(displayModule, this.displayLayout, READBACK_FORMAT, "display (read-back)"),
    ]);
    [this.marchPipeline, this.canvasPipeline] = pipelines;
    this.readbackPipeline = pipelines[2] ?? this.canvasPipeline;

    const renderable = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC;
    this.probeTexture = device.createTexture({label: "probe", size: [1, 1], format: ACCUM_FORMAT, usage: renderable});
    this.blank = device.createTexture({label: "blank", size: [1, 1], format: ACCUM_FORMAT, usage: GPUTextureUsage.TEXTURE_BINDING});
    this.blankGroup = device.createBindGroup({layout: this.marchLayout, entries: [{binding: 0, resource: {buffer: this.uniformBuffer}}, {binding: 1, resource: this.blank.createView()}]});
    this.built = true;
    if (this.destroyed) this.#release();
  }

  /** Command. Compiles WGSL; throws a plain message with the compiler's lines when it has errors. */
  async #module(code, label) {
    const module = this.device.createShaderModule({label, code});
    const {messages} = await module.getCompilationInfo();
    for (const message of messages.filter(m => m.type !== "error")) console.warn(`The ${label} shader: line ${message.lineNum}: ${message.message}`);
    const errors = messages.filter(m => m.type === "error");
    if (errors.length) throw new Error(`The ${label} shader did not compile:\n${errors.map(m => `line ${m.lineNum}: ${m.message}`).join("\n")}`);
    return module;
  }

  /** Command. Builds one full-screen-triangle pipeline that draws into `format`. */
  async #pipeline(module, layout, format, label) {
    try {
      return await this.device.createRenderPipelineAsync({
        label,
        layout: this.device.createPipelineLayout({bindGroupLayouts: [layout]}),
        vertex: {module, entryPoint: "vs"},
        fragment: {module, entryPoint: "fs", targets: [{format}]},
        primitive: {topology: "triangle-list"},
      });
    } catch (error) {
      throw new Error(`The ${label} shader pipeline could not be built: ${error.message}`);
    }
  }

  /** Command. One accumulation texture with the two bind groups that read it (for the marcher and for the display pass). */
  #makeAccum(width, height) {
    const {device} = this;
    const texture = device.createTexture({label: "accumulation", size: [width, height], format: ACCUM_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING});
    const view = texture.createView();
    const uniform = {binding: 0, resource: {buffer: this.uniformBuffer}}, source = {binding: 1, resource: view};
    return {
      texture, view,
      readByMarch: device.createBindGroup({layout: this.marchLayout, entries: [uniform, source]}),
      readByDisplay: device.createBindGroup({layout: this.displayLayout, entries: [uniform, source, {binding: 2, resource: {buffer: this.displayBuffer}}]}),
    };
  }

  /** Command. Throws a plain message when the device is not open yet or has no size. */
  #needSize() {
    if (!this.device) throw new Error("The WebGPU renderer was used before its `ready` promise resolved.");
    if (!this.accum) throw new Error("setSize() must be called before drawing with the WebGPU renderer.");
  }

  /**
   * Command. Sets the size of the accumulation buffers (two float textures) and the canvas. Drops the old image.
   *
   * @param {number} width - Pixels
   * @param {number} height - Pixels
   */
  setSize(width, height) {
    if (!this.device) throw new Error("The WebGPU renderer was used before its `ready` promise resolved.");
    if (width > this.maxTextureSize || height > this.maxTextureSize) {
      throw new Error(`The graphics card cannot make a ${width} x ${height} texture (the limit is ${this.maxTextureSize}).`);
    }
    for (const target of this.accum ?? []) target.texture.destroy();
    this.width = width; this.height = height;
    this.canvas.width = width; this.canvas.height = height;
    this.accum = [this.#makeAccum(width, height), this.#makeAccum(width, height)];
    this.write = 0;
    this.bytes = 2 * width * height * FLOAT_PIXEL_BYTES;
  }

  /** Command. Copies the packed uniforms into the uniform buffer (ordered with the submits around it on the queue). */
  #writeUniforms(uniforms) {
    this.device.queue.writeBuffer(this.uniformBuffer, 0, uniforms, 0, SLOT_COUNT * 4);
  }

  /** Command. Records one full-screen pass into a view, drawing only the top-left width x height pixels. */
  #draw(encoder, view, width, height, pipeline, group) {
    const pass = encoder.beginRenderPass({colorAttachments: [{view, loadOp: "clear", storeOp: "store", clearValue: CLEAR}]});
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, group);
    pass.setViewport(0, 0, width, height, 0, 1);
    pass.draw(3);
    pass.end();
  }

  /**
   * Command. Draws one sample into the write texture (reading the other one when accumulating), then swaps them.
   *
   * @param {Float32Array} uniforms - Packed uniform buffer (layout.js)
   * @param {{width: number, height: number, accumulate: boolean}} options - Pixels to draw (at most the buffer size)
   */
  renderSample(uniforms, {width, height, accumulate}) {
    this.#needSize();
    const target = this.accum[this.write], previous = this.accum[1 - this.write];
    this.#writeUniforms(uniforms);
    const encoder = this.device.createCommandEncoder({label: "sample"});
    this.#draw(encoder, target.view, width, height, this.marchPipeline, accumulate ? previous.readByMarch : this.blankGroup);
    this.device.queue.submit([encoder.finish()]);
    this.write = 1 - this.write;
  }

  /** Command. Records the tone-mapped newest accumulation into a target view of the given size. */
  #resolve(encoder, uniforms, width, height, view, targetWidth, targetHeight, pipeline) {
    this.#writeUniforms(uniforms);
    const params = new Float32Array([width / this.width, height / this.height, targetWidth, targetHeight, this.width, this.height]);
    this.device.queue.writeBuffer(this.displayBuffer, 0, params);
    this.#draw(encoder, view, targetWidth, targetHeight, pipeline, this.accum[1 - this.write].readByDisplay);
  }

  /**
   * Command. Shows the newest accumulation on the canvas.
   *
   * @param {Float32Array} uniforms - Packed uniforms (tone settings are read from them)
   * @param {{width: number, height: number}} options - Size of the rendered part of the buffer, in pixels
   */
  present(uniforms, {width, height}) {
    this.#needSize();
    const encoder = this.device.createCommandEncoder({label: "present"});
    this.#resolve(encoder, uniforms, width, height, this.context.getCurrentTexture().createView(), this.width, this.height, this.canvasPipeline);
    this.device.queue.submit([encoder.finish()]);
  }

  /**
   * Query. Casts the centre ray (or the probe pixel) and asks the surface distance at the camera.
   * Draws one pixel and reads it back; the queue order makes it see any sample submitted before it.
   *
   * @param {Float32Array} uniforms - Packed uniforms with mode 1 and the probe pixel set
   * @returns {Promise<{hitT: number, surfaceD: number}>} hitT is -1 for a miss
   */
  async probe(uniforms) {
    if (!this.device) throw new Error("The WebGPU renderer was used before its `ready` promise resolved.");
    const {device} = this;
    this.#writeUniforms(uniforms);
    const buffer = device.createBuffer({label: "probe read-back", size: ROW_ALIGNMENT, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ});
    const encoder = device.createCommandEncoder({label: "probe"});
    this.#draw(encoder, this.probeTexture.createView(), 1, 1, this.marchPipeline, this.blankGroup);
    encoder.copyTextureToBuffer({texture: this.probeTexture}, {buffer, bytesPerRow: ROW_ALIGNMENT}, [1, 1]);
    device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const out = new Float32Array(buffer.getMappedRange(0, PROBE_FLOATS * 4).slice(0));
    buffer.destroy();
    return {hitT: out[0], surfaceD: out[1]};
  }

  /**
   * Query. Tone-maps the whole buffer into 8-bit RGBA and reads it back, top row first.
   *
   * @param {Float32Array} uniforms - Packed uniforms
   * @returns {Promise<Uint8ClampedArray>} width * height * 4 bytes
   */
  async readPixels(uniforms) {
    this.#needSize();
    const {device, width, height} = this;
    const rowBytes = width * 4, paddedRow = alignUp(rowBytes, ROW_ALIGNMENT);
    const texture = device.createTexture({label: "read-back image", size: [width, height], format: READBACK_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC});
    const buffer = device.createBuffer({label: "image read-back", size: paddedRow * height, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ});
    const encoder = device.createCommandEncoder({label: "read pixels"});
    this.#resolve(encoder, uniforms, width, height, texture.createView(), width, height, this.readbackPipeline);
    encoder.copyTextureToBuffer({texture}, {buffer, bytesPerRow: paddedRow}, [width, height]);
    device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const padded = new Uint8Array(buffer.getMappedRange());
    const out = new Uint8ClampedArray(rowBytes * height);
    for (let y = 0; y < height; y++) out.set(padded.subarray(y * paddedRow, y * paddedRow + rowBytes), y * rowBytes);
    buffer.destroy();
    texture.destroy();
    return out;
  }

  /**
   * Query. A Promise that resolves when the GPU has run everything submitted so far. Await it to pace a long job
   * (an export) or to time frames. Nothing else in this class needs it.
   *
   * @returns {Promise<void>}
   */
  finish() {
    if (!this.device) throw new Error("The WebGPU renderer was used before its `ready` promise resolved.");
    return this.device.queue.onSubmittedWorkDone();
  }

  /**
   * Query. The shared-interface name for finish(). WebGL2's sync() blocks until the GPU is done; WebGPU cannot block, so
   * this returns the Promise from finish(). A caller that ignores the return value (export.js does) is not paced by
   * the GPU: every sample is queued at once. Such a caller should `await renderer.sync()`.
   *
   * @returns {Promise<void>}
   */
  sync() {
    return this.finish();
  }

  /** Command. Frees the GPU objects. Safe to call before `ready` resolves (the device is then freed when it opens). */
  destroy() {
    this.destroyed = true;
    if (this.built) this.#release();
  }

  /** Command. Destroys the textures, buffers and the device once. */
  #release() {
    if (this.released) return;
    this.released = true;
    for (const target of this.accum ?? []) target.texture.destroy();
    for (const resource of [this.probeTexture, this.blank, this.uniformBuffer, this.displayBuffer]) resource?.destroy();
    this.context.unconfigure();
    this.device.destroy();
  }
}
