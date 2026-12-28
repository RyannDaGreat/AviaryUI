/**
 * The demo scenes. Each demo is one file in this folder that default-exports
 *   {id, name, description, order, build() -> document}
 * and is picked up automatically. order sorts the Demos menu.
 */
const modules = import.meta.glob("./*.js", {eager: true});
export const DEMOS = Object.entries(modules).filter(([path]) => !path.endsWith("index.js")).map(([, module]) => module.default).sort((a, b) => a.order - b.order);
