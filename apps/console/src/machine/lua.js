// The Lua VM (fengari, Lua 5.3) that runs a cart's code. Binds JS functions as Lua globals, runs callbacks under a time
// budget, and turns every Lua error into a CartError with a line number. No DOM.
import fengari from "fengari";

const {lua, lauxlib, lualib, to_luastring} = fengari;
const CHUNK = "cart";  // error messages read "cart:12: ..."
const HOOK_EVERY = 20000;  // VM instructions between budget checks: rare enough to cost nothing, often enough to stop within ms
const FRAME_BUDGET_MS = 3000;  // a callback running this long is stuck (an endless loop): stop it so the tab stays usable
const LUA_INT_LIMIT = 2 ** 31;  // fengari integers are 32-bit; larger whole numbers go to Lua as floats

// Lua-side helpers: functions easier to write in Lua (tables, varargs) than across the binding.
const PRELUDE = `
local _rnd, _rndi, _emit = rnd, rndi, _trace
function rnd(n)
  if type(n) == "table" then return n[_rndi(1, #n)] end
  return _rnd(n)
end
function trace(...)
  local parts = table.pack(...)
  for i = 1, parts.n do parts[i] = tostring(parts[i]) end
  _emit(table.concat(parts, "  ", 1, parts.n))
end
print = trace
_trace = nil
`;

/** A cart error with the cart's line number (null when unknown) and a Lua traceback. */
export class CartError extends Error {
  constructor(message, line = null, traceback = "") { super(message); this.name = "CartError"; this.line = line; this.traceback = traceback; }
}

/**
 * Pure function. The cart line number in a Lua error message, or null.
 *
 * @param {string} message
 * @returns {number|null}
 *
 * @example lineOf("cart:12: attempt to call a nil value") // 12
 * @example lineOf("frame took too long") // null
 */
export function lineOf(message) {
  const match = new RegExp(`${CHUNK}:(\\d+):`).exec(message);
  return match ? Number(match[1]) : null;
}

const utf8 = new TextDecoder("utf-8", {fatal: true});

/**
 * Pure function. Lua string bytes as a JS string: UTF-8 when valid (so "♥" typed in the editor works), else one code
 * point per byte, so "\136" in Lua reaches the font as symbol 136.
 *
 * @param {Uint8Array} bytes
 * @returns {string}
 *
 * @example luaBytesToString(Uint8Array.of(104, 105)) // "hi"
 * @example luaBytesToString(Uint8Array.of(136)).charCodeAt(0) // 136
 */
export function luaBytesToString(bytes) {
  if (bytes.every(byte => byte < 128)) return String.fromCharCode(...bytes);
  try { return utf8.decode(bytes); }
  catch { return String.fromCharCode(...bytes); }  // not UTF-8: the cart used byte escapes for font symbols, which is expected
}

/** Query. Reads the Lua value at a stack index as a JS value (tables as null: the API takes none). */
function toJs(L, index) {
  switch (lua.lua_type(L, index)) {
    case lua.LUA_TNUMBER: return lua.lua_tonumber(L, index);
    case lua.LUA_TBOOLEAN: return lua.lua_toboolean(L, index);
    case lua.LUA_TSTRING: return luaBytesToString(lua.lua_tolstring(L, index));
    case lua.LUA_TNIL: case lua.LUA_TNONE: return undefined;
    default: return null;
  }
}

/** Command. Pushes one JS value onto the Lua stack. */
function pushJs(L, value) {
  if (value === undefined || value === null) lua.lua_pushnil(L);
  else if (typeof value === "boolean") lua.lua_pushboolean(L, value);
  else if (typeof value === "number") {
    if (Number.isInteger(value) && Math.abs(value) < LUA_INT_LIMIT) lua.lua_pushinteger(L, value); else lua.lua_pushnumber(L, value);
  } else lua.lua_pushstring(L, to_luastring(String(value)));
}

export class LuaVM {
  /**
   * Command. A fresh Lua state with the safe standard libraries and the given functions as globals.
   *
   * @param {Object<string, Function>} bindings - name -> JS function(...args) returning a value, an array (several results) or nothing
   */
  constructor(bindings) {
    const L = this.L = lauxlib.luaL_newstate();
    for (const [name, open] of [["_G", lualib.luaopen_base], ["string", lualib.luaopen_string], ["table", lualib.luaopen_table],
      ["math", lualib.luaopen_math], ["utf8", lualib.luaopen_utf8], ["coroutine", lualib.luaopen_coroutine]]) {
      lauxlib.luaL_requiref(L, to_luastring(name), open, 1);
      lua.lua_pop(L, 1);
    }
    for (const name of ["dofile", "loadfile"]) { lua.lua_pushnil(L); lua.lua_setglobal(L, to_luastring(name)); }  // no file system in a cart
    for (const [name, fn] of Object.entries(bindings)) this.bind(name, fn);
    this.deadline = Infinity;
    lua.lua_sethook(L, () => {
      if (performance.now() > this.deadline) lauxlib.luaL_error(L, to_luastring(`stopped: one call ran over ${FRAME_BUDGET_MS / 1000} s (an endless loop?)`));
    }, lua.LUA_MASKCOUNT, HOOK_EVERY);
    this.run(PRELUDE, "=prelude");
  }

  /** Command. Binds a JS function as a Lua global. A JS error inside it becomes a Lua error at the calling line. */
  bind(name, fn) {
    const L = this.L;
    lua.lua_pushjsfunction(L, () => {
      const count = lua.lua_gettop(L);
      const args = new Array(count);
      for (let i = 0; i < count; i++) args[i] = toJs(L, i + 1);
      let result;
      try { result = fn(...args); }
      catch (error) { return lauxlib.luaL_error(L, to_luastring(`${name}: ${error.message}`)); }  // reported to the cart with its line
      if (result === undefined) return 0;
      if (Array.isArray(result)) { result.forEach(value => pushJs(L, value)); return result.length; }
      pushJs(L, result);
      return 1;
    });
    lua.lua_setglobal(L, to_luastring(name));
  }

  /** Command. Pops the error on the stack top and throws it as a CartError. */
  raise() {
    const L = this.L;
    const text = lua.lua_type(L, -1) === lua.LUA_TSTRING ? lua.lua_tojsstring(L, -1) : "error (not a string)";
    lua.lua_pop(L, 1);
    const [message, ...trace] = text.split("\nstack traceback:");
    throw new CartError(message, lineOf(message), trace.join(""));
  }

  /** Command. Calls the function on the stack top under the time budget, with a traceback handler. */
  protectedCall() {
    const L = this.L;
    lua.lua_pushjsfunction(L, () => {
      const message = lua.lua_type(L, 1) === lua.LUA_TSTRING ? lua.lua_tostring(L, 1) : to_luastring("error object is not a string");
      lauxlib.luaL_traceback(L, L, message, 1);
      return 1;
    });
    lua.lua_insert(L, -2);
    const base = lua.lua_gettop(L) - 1;
    this.deadline = performance.now() + FRAME_BUDGET_MS;
    const status = lua.lua_pcall(L, 0, 0, base);
    this.deadline = Infinity;
    lua.lua_remove(L, base);
    if (status !== lua.LUA_OK) this.raise();
  }

  /**
   * Command. Compiles and runs a chunk of Lua (the cart's code defines its callbacks).
   *
   * @param {string} code
   * @param {string} [chunkName] - "=cart" makes errors read "cart:LINE:"
   */
  run(code, chunkName = "=" + CHUNK) {
    const L = this.L;
    if (lauxlib.luaL_loadbuffer(L, to_luastring(code), null, to_luastring(chunkName)) !== lua.LUA_OK) this.raise();
    this.protectedCall();
  }

  /** Query. Is a global a function (a callback the cart defined)? */
  hasFunction(name) {
    const L = this.L;
    const type = lua.lua_getglobal(L, to_luastring(name));
    lua.lua_pop(L, 1);
    return type === lua.LUA_TFUNCTION;
  }

  /** Command. Calls a global function with no arguments, if it exists. Returns whether it existed. */
  call(name) {
    const L = this.L;
    if (lua.lua_getglobal(L, to_luastring(name)) !== lua.LUA_TFUNCTION) { lua.lua_pop(L, 1); return false; }
    this.protectedCall();
    return true;
  }

  /** Command. Frees the Lua state (fengari is garbage collected: drop the reference). */
  close() { this.L = null; }
}
