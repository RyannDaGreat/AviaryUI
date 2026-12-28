// stub used in place of node-only modules pulled in by fengari's optional io/os support
export const setDefaultOptions = () => {};
export const platform = () => 'browser';
export const tmpdir = () => '/tmp';
export const homedir = () => '/';
export const resolve = (...a) => a.join('/');
export const existsSync = () => false;
export const readFileSync = () => '';
export const execSync = () => '';
export const sep = '/';
export const EOL = '\n';
export default { setDefaultOptions, platform, tmpdir, homedir, resolve, existsSync, readFileSync, execSync, sep, EOL };
