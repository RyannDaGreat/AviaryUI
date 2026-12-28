// The built-in demo carts: every src/carts/*.floe file, ordered by the "order" field of its meta (then by name).
import {parseCart} from "../machine/cart.js";

const files = import.meta.glob("./*.floe", {query: "?raw", import: "default", eager: true});

export const DEMOS = Object.entries(files).map(([path, text]) => {
  const {meta} = parseCart(text);
  return {id: path.slice(2, -".floe".length), title: meta.title, description: meta.description ?? "", order: meta.order ?? 99, text};
}).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
