/*
  A tiny expression language for table rules: numbers, "strings", true/false, names, function calls, and the operators
  ! - * / % + - < <= > >= == != && || ? : (in that order of binding, ternary last). No eval, no access to JavaScript: a name
  is looked up in the scope you pass, a call runs a function from the scope. Parse once with compileExpr, run with runExpr.
*/

const TOKEN = /\s*(?:(\d+(?:\.\d+)?)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|([A-Za-z_][A-Za-z0-9_]*)|(<=|>=|==|!=|&&|\|\||[-+*/%<>!?:(),]))/y;
const BINARY = [["||"], ["&&"], ["==", "!="], ["<", "<=", ">", ">="], ["+", "-"], ["*", "/", "%"]];

export class ExprError extends Error {}

/** Functions whose bare-word arguments are names of parts, modes or groups, not variables: lit(laneLight1), active(fever), drops(A). */
export const WORD_FUNCTIONS = new Set(["lit", "active", "drops"]);

/**
 * Pure function. Splits source text into tokens.
 * @param {string} text
 * @returns {{kind: string, value: any, at: number}[]}
 * @example tokenize("a >= 2").map(t => t.value) // ["a", ">=", 2]
 */
export function tokenize(text) {
  const tokens = [];
  TOKEN.lastIndex = 0;
  let at = 0;
  while (at < text.length) {
    if (/^\s*$/.test(text.slice(at))) break;
    TOKEN.lastIndex = at;
    const match = TOKEN.exec(text);
    if (!match) throw new ExprError(`Unexpected "${text[at]}" at position ${at + 1} in: ${text}`);
    const [, number, string, name, op] = match;
    if (number !== undefined) tokens.push({kind: "num", value: Number(number), at});
    else if (string !== undefined) tokens.push({kind: "str", value: string.slice(1, -1).replace(/\\(.)/g, "$1"), at});
    else if (name !== undefined) tokens.push({kind: "name", value: name, at});
    else tokens.push({kind: "op", value: op, at});
    at = TOKEN.lastIndex;
  }
  return tokens;
}

/**
 * Pure function. Parses an expression into a tree plus the names and functions it mentions.
 * @param {string} text
 * @returns {{ast: object, names: Set<string>, calls: Set<string>, text: string}}
 * @example [...compileExpr('bumps >= 10 && mode == "fever"').names] // ["bumps", "mode"]
 * @example [...compileExpr("lit(a1) + 2").calls] // ["lit"] (a1 is a part id here, not a variable)
 * @example [...compileExpr("lit(a1) + n").names] // ["n"]
 */
export function compileExpr(text) {
  const tokens = tokenize(text);
  const names = new Set(), calls = new Set();
  let index = 0;
  const peek = () => tokens[index];
  const take = () => tokens[index++];
  const isOp = (op) => peek()?.kind === "op" && peek().value === op;
  const expect = op => { if (!isOp(op)) throw new ExprError(`Expected "${op}" ${peek() ? `at position ${peek().at + 1}` : "at the end"} in: ${text}`); take(); };

  function ternary() {
    const test = binary(0);
    if (!isOp("?")) return test;
    take();
    const yes = ternary();
    expect(":");
    return {op: "?", test, yes, no: ternary()};
  }
  function binary(level) {
    if (level === BINARY.length) return unary();
    let left = binary(level + 1);
    while (peek()?.kind === "op" && BINARY[level].includes(peek().value)) {
      const op = take().value;
      left = {op, left, right: binary(level + 1)};
    }
    return left;
  }
  function unary() {
    if (isOp("!") || isOp("-")) { const op = take().value; return {op: `u${op}`, arg: unary()}; }
    return primary();
  }
  function primary() {
    const token = take();
    if (!token) throw new ExprError(`The expression ends too early: ${text}`);
    if (token.kind === "num" || token.kind === "str") return {op: "lit", value: token.value};
    if (token.kind === "name") {
      if (token.value === "true" || token.value === "false") return {op: "lit", value: token.value === "true"};
      if (isOp("(")) {
        take();
        const args = [];
        const wordArgs = WORD_FUNCTIONS.has(token.value);
        while (!isOp(")")) {
          const bare = wordArgs && peek()?.kind === "name" && tokens[index + 1]?.kind === "op" && [")", ","].includes(tokens[index + 1].value);
          args.push(bare ? {op: "lit", value: take().value} : ternary());
          if (isOp(",")) take(); else break;
        }
        expect(")");
        calls.add(token.value);
        return {op: "call", name: token.value, args};
      }
      names.add(token.value);
      return {op: "name", name: token.value};
    }
    if (token.value === "(") { const inner = ternary(); expect(")"); return inner; }
    throw new ExprError(`Unexpected "${token.value}" at position ${token.at + 1} in: ${text}`);
  }

  const ast = ternary();
  if (index < tokens.length) throw new ExprError(`Unexpected "${peek().value}" at position ${peek().at + 1} in: ${text}`);
  return {ast, names, calls, text};
}

const OPERATORS = {
  "+": (a, b) => (typeof a === "string" || typeof b === "string" ? `${a}${b}` : a + b), "-": (a, b) => a - b, "*": (a, b) => a * b, "/": (a, b) => a / b, "%": (a, b) => a % b,
  "<": (a, b) => a < b, "<=": (a, b) => a <= b, ">": (a, b) => a > b, ">=": (a, b) => a >= b, "==": (a, b) => a === b, "!=": (a, b) => a !== b,
};

/**
 * Query. Runs a compiled expression. The scope decides what names and calls mean.
 * @param {{ast: object}} compiled
 * @param {{get: (name: string) => any, call: (name: string, args: any[]) => any}} scope
 * @returns {any}
 * @example runExpr(compileExpr("1 + 2 * 3"), {get: () => 0, call: () => 0}) // 7
 * @example runExpr(compileExpr("n > 2 ? \"big\" : \"small\""), {get: () => 5, call: () => 0}) // "big"
 */
export function runExpr(compiled, scope) {
  const go = node => {
    switch (node.op) {
      case "lit": return node.value;
      case "name": return scope.get(node.name);
      case "call": return scope.call(node.name, node.args.map(go));
      case "u!": return !go(node.arg);
      case "u-": return -go(node.arg);
      case "&&": return go(node.left) && go(node.right);
      case "||": return go(node.left) || go(node.right);
      case "?": return go(node.test) ? go(node.yes) : go(node.no);
      default: return OPERATORS[node.op](go(node.left), go(node.right));
    }
  };
  return go(compiled.ast);
}

const cache = new Map();

/**
 * Pure function (memoised). compileExpr with a cache, since rules run many times a second.
 * @example compileExprCached("1 + 1") === compileExprCached("1 + 1") // true
 */
export function compileExprCached(text) {
  let compiled = cache.get(text);
  if (!compiled) { compiled = compileExpr(text); cache.set(text, compiled); }
  return compiled;
}
