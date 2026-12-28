// fengari is written for Node and touches `process` at load time. Provide a tiny browser stand-in.
globalThis.global = globalThis;
if (typeof globalThis.process === 'undefined') {
  const noop = { write() {}, fd: 0 };
  globalThis.process = {
    env: {},
    versions: { node: '0' },
    stdin: noop,
    stdout: noop,
    stderr: noop,
    uptime: () => performance.now() / 1000,
    cwd: () => '/',
    exit() {},
  };
}
