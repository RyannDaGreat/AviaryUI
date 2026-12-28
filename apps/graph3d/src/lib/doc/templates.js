/**
 * Starter expressions for the Templates menu: one of each kind, so a new user sees the syntax.
 */
export const TEMPLATES = [
  {id: "explicit", name: "Surface  z = f(x, y)", text: "z = sin(x) cos(y)"},
  {id: "parametric", name: "Parametric surface", text: "(cos u sin v, sin u sin v, cos v)"},
  {id: "implicit", name: "Implicit surface", text: "x^2 + y^2 - z^2 = 1"},
  {id: "curve", name: "Parametric curve", text: "(cos(3t), sin(2t), t/2 - 1.5)"},
  {id: "polar", name: "Polar  z = f(r, θ)", text: "z = sin(2r)/r"},
  {id: "cylindrical", name: "Cylindrical  r = f(θ, z)", text: "r = 2 + cos(z) sin(3θ)/2"},
  {id: "spherical", name: "Spherical  ρ = f(θ, φ)", text: "ρ = 2 + sin(3θ) sin(2φ)/2"},
  {id: "field", name: "Vector field", text: "(-y, x, z/3)"},
  {id: "ode", name: "Trajectory (ODE)", text: "(x, y, z)' = (-y, x, -z/5)"},
  {id: "point", name: "Point", text: "(1, 2, 3)"},
  {id: "points", name: "Point list", text: "[(0, 0, 0), (2, 1, 1), (1, 3, 2), (-1, 2, 3)]"},
  {id: "slider", name: "Slider", text: "a = 1"},
  {id: "function", name: "Function", text: "f(x, y) = x^2 - y^2"},
];
