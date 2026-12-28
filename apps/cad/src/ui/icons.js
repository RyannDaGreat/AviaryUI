/**
 * Icons the mdi set lacks: sketch tools and constraint glyphs, drawn as 24-unit stroke icons (the same optical weight as
 * mdi). Registered in main.js as the "cad" collection (`<iconify-icon icon="cad:tangent">`). Bundled: no network.
 */
const STROKE = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
const DOT = 'fill="currentColor" stroke="none"';

export const CAD_ICONS = {
  prefix: "cad",
  width: 24,
  height: 24,
  icons: {
    horizontal: {body: `<path ${STROKE} d="M4 12h16M4 8v8M20 8v8"/>`},
    vertical: {body: `<path ${STROKE} d="M12 4v16M8 4h8M8 20h8"/>`},
    parallel: {body: `<path ${STROKE} d="M8 20 14 4M14 20 20 4"/>`},
    perpendicular: {body: `<path ${STROKE} d="M4 20h16M10 20V5M10 14h4v6"/>`},
    tangent: {body: `<circle ${STROKE} cx="12" cy="15" r="6"/><path ${STROKE} d="M3 9h18"/>`},
    coincident: {body: `<circle ${STROKE} cx="12" cy="12" r="7"/><circle ${DOT} cx="12" cy="12" r="3"/>`},
    midpoint: {body: `<path ${STROKE} d="M3 17h18M3 14v6M21 14v6"/><circle ${DOT} cx="12" cy="9" r="3"/><path ${STROKE} d="M12 12v5"/>`},
    symmetric: {body: `<path ${STROKE} stroke-dasharray="3 3" d="M12 3v18"/><circle ${DOT} cx="6" cy="12" r="2.5"/><circle ${DOT} cx="18" cy="12" r="2.5"/>`},
    "arc-three": {body: `<path ${STROKE} d="M4 18A10 10 0 0 1 20 18"/><circle ${DOT} cx="4" cy="18" r="2"/><circle ${DOT} cx="20" cy="18" r="2"/><circle ${DOT} cx="12" cy="6.5" r="2"/>`},
    "arc-centre": {body: `<path ${STROKE} d="M6 18A12 12 0 0 1 18 6"/><circle ${DOT} cx="6" cy="6" r="2"/><circle ${DOT} cx="6" cy="18" r="2"/><circle ${DOT} cx="18" cy="6" r="2"/>`},
    "rect-centre": {body: `<rect ${STROKE} x="4" y="6" width="16" height="12" rx="0"/><circle ${DOT} cx="12" cy="12" r="2.5"/>`},
    "point": {body: `<path ${STROKE} d="M12 5v14M5 12h14"/>`},
    construction: {body: `<path ${STROKE} stroke-dasharray="3 3" d="M3 18 21 6"/>`},
  },
};
