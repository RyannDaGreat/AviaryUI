const e=setTimeout,t=`/workspace`,n=function(t){let n=[],r=0,i=!1,a=()=>{i=!1,n.length&&(t({type:`out`,segments:n}),n=[],r=performance.now())};return{write:(t,o)=>{if(!o)return;let s=n.at(-1);s&&s[0]===t?s[1]+=o:n.push([t,o]),performance.now()-r>=16?a():i||(i=!0,e(a,16))},flush:a}}(e=>postMessage(e));let r=null,i={files:/* @__PURE__ */ new Map,dirs:/* @__PURE__ */ new Set};const a=String.raw`
import sys, os, builtins, traceback, code, re

WORKSPACE = "/workspace"
STDLIB_ONLY = "only the Python standard library is available in this terminal; packages such as numpy cannot be installed"

def _no_input(prompt=""):
    raise RuntimeError("input() is not supported in this terminal; pass values with sys.argv")
builtins.input = _no_input
for _name in ("exit", "quit"):
    if not hasattr(builtins, _name):
        setattr(builtins, _name, lambda code=None: (_ for _ in ()).throw(SystemExit(code)))

def _show(text):
    """Workspace paths as the user knows them, and Pyodide's package hint replaced by a plain one."""
    text = text.replace(WORKSPACE + "/", "/")
    return re.sub(r"The module '([\w.]+)' is included in the Pyodide distribution, but it is not installed\.[^\n]*(\n[^\n]*micropip[^\n]*)*",
                  lambda m: "No module named '" + m.group(1) + "' (" + STDLIB_ONLY + ")", text)

def _format(exc, skip):
    tb = exc.__traceback__
    for _ in range(skip):
        tb = tb.tb_next if tb else None
    if isinstance(exc, ModuleNotFoundError) and exc.name and exc.name.split(".")[0] not in sys.stdlib_module_names:
        exc = ModuleNotFoundError("No module named '" + exc.name + "' (" + STDLIB_ONLY + ")", name=exc.name)
    return _show("".join(traceback.format_exception(type(exc), exc, tb)))

def _exit_code(exc):
    if exc.code is None:
        return 0
    if isinstance(exc.code, int):
        return exc.code
    print(exc.code, file=sys.stderr)
    return 1

def _forget_workspace_modules(before):
    for name in set(sys.modules) - before:
        if (getattr(sys.modules[name], "__file__", None) or "").startswith(WORKSPACE + "/"):
            del sys.modules[name]

def _run_file(path, argv, cwd):
    before = set(sys.modules)
    folder = os.path.dirname(path)
    sys.argv = [path] + list(argv)
    sys.path.insert(0, folder)
    os.chdir(WORKSPACE + cwd)
    status = 0
    try:
        with open(path, encoding="utf-8") as handle:
            source = handle.read()
        exec(compile(source, path, "exec"), {"__name__": "__main__", "__file__": path, "__builtins__": builtins})
    except SystemExit as exc:
        status = _exit_code(exc)
    except BaseException as exc:
        sys.stderr.write(_format(exc, 1))
        status = 1
    finally:
        sys.stdout.flush()
        sys.stderr.flush()
        sys.path.remove(folder)
        _forget_workspace_modules(before)
        os.chdir(WORKSPACE)
    return status

class _Console(code.InteractiveConsole):
    def write(self, data):
        sys.stderr.write(_show(data))

_repl = None
_repl_cwd = WORKSPACE

def _repl_start(cwd):
    global _repl, _repl_cwd
    _repl = _Console({"__name__": "__main__", "__builtins__": builtins}, filename="<stdin>")
    _repl_cwd = WORKSPACE + cwd
    if _repl_cwd not in sys.path:
        sys.path.insert(0, _repl_cwd)

def _repl_push(line):
    os.chdir(_repl_cwd)
    try:
        return [bool(_repl.push(line)), None]
    except SystemExit as exc:
        return [False, _exit_code(exc)]
    finally:
        sys.stdout.flush()
        sys.stderr.flush()
`;async function o(e){let i=performance.now(),{loadPyodide:o}=await import(
/* @vite-ignore */
`${e}pyodide.mjs`);r=await o({indexURL:e,stdout:e=>n.write(`stdout`,e+`
`),stderr:e=>n.write(`stderr`,e+`
`)});for(let[e,t]of[[`stdout`,`setStdout`],[`stderr`,`setStderr`]]){let i=new TextDecoder;r[t]({isatty:!0,write:t=>(n.write(e,i.decode(t,{stream:!0})),t.length)})}r.setStdin({error:!0}),r.runPython(a),r.FS.mkdirTree(t);let s=r.runPython(`import sys; sys.version.split()[0]`);postMessage({type:`ready`,ms:performance.now()-i,version:s})}function s(e){let{FS:t}=r;for(let n of t.readdir(e)){if(n===`.`||n===`..`)continue;let r=`${e}/${n}`;t.isDir(t.stat(r).mode)?s(r):t.unlink(r)}t.rmdir(e)}function c(e,n){let{FS:a}=r;a.chdir(`/`),a.analyzePath(t).exists&&s(t),a.mkdirTree(t);let o=new TextEncoder;i={files:/* @__PURE__ */ new Map,dirs:/* @__PURE__ */ new Set};for(let e of n)a.mkdirTree(t+e),i.dirs.add(e);for(let[n,r]of Object.entries(e)){let e=typeof r==`string`?o.encode(r):r,s=n.slice(0,n.lastIndexOf(`/`));if(s){a.mkdirTree(t+s);for(let e=s;e;e=e.slice(0,e.lastIndexOf(`/`)))i.dirs.add(e)}a.writeFile(t+n,e),i.files.set(n,e)}}function l(){let{FS:e}=r,n=/* @__PURE__ */ new Map,i=/* @__PURE__ */ new Set,a=r=>{for(let o of e.readdir(t+r)){if(o===`.`||o===`..`)continue;let s=`${r}/${o}`;e.isDir(e.stat(t+s).mode)?(i.add(s),a(s)):n.set(s,e.readFile(t+s))}};return a(``),{files:n,dirs:i}}function u(e,t){return e.length===t.length&&e.every((e,n)=>e===t[n])}function d(){let e=l(),t=(e,t)=>[...t].some(t=>e.startsWith(t+`/`)),n=new Set([...i.dirs].filter(t=>!e.dirs.has(t))),r=new Set([...n].filter(e=>!t(e,n)));for(let t of e.dirs)i.dirs.has(t)||postMessage({type:`fs`,op:{op:`mkdir`,path:t}});for(let[t,n]of e.files)i.files.has(t)&&u(n,i.files.get(t))||postMessage({type:`fs`,op:{op:`write`,path:t,data:n}});for(let n of i.files.keys())!e.files.has(n)&&!t(n,r)&&postMessage({type:`fs`,op:{op:`remove`,path:n}});for(let e of r)postMessage({type:`fs`,op:{op:`remove`,path:e}});i=e}function f({path:e,args:i,cwd:a,files:o,dirs:s}){c(o,s);let l=r.globals.get(`_run_file`),u=r.toPy(i),f=l(t+e,u,a);u.destroy(),l.destroy(),n.flush(),d(),postMessage({type:`done`,code:f})}function p(e){let t=r.globals.get(`_repl_push`),i=t(e),[a,o]=i.toJs();i.destroy(),t.destroy(),n.flush(),d(),postMessage({type:`repl`,more:a,exit:o??null})}self.onmessage=async({data:e})=>{try{if(e.type===`init`)return await o(e.indexURL);if(e.type===`run`)return f(e);if(e.type===`repl-start`)return c(e.files,e.dirs),r.globals.get(`_repl_start`)(e.cwd),postMessage({type:`repl`,more:!1,exit:null});if(e.type===`repl-push`)return p(e.line);if(e.type===`repl-reset`)return r.runPython(`_repl.resetbuffer()`),postMessage({type:`repl`,more:!1,exit:null});throw Error(`py-worker: unknown message type ${e.type}`)}catch(e){n.flush(),postMessage({type:`crash`,message:String(e?.stack??e)})}};