function r(n,o){const i=n.towns.find(t=>t?.id===o);if(!i)throw new Error(`frontier: town ${o} is not in the snapshot (it lists towns ${n.towns.map(t=>t?.id).join(", ")})`);return i}export{r as t};
