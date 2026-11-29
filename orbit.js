// orbit.js -- the Kepler machinery shared by index.html and moon.html.
// One copy on purpose: the Moon experiment measures THIS code against JPL, so the page
// that draws the sky and the page that tests it must run the same functions.
// Fixed mean elements, two-body only: no precession, no perturbations (by design; the
// labels say so). el.M0 (radians) is the mean anomaly at simDays 0 = J2000.0; makeOrbit reads it
// from the data (mean_anomaly_at_j2000_deg), so simDays is a real date: days since 2000-01-01 12:00 TDB.
// Rung 9: a body whose data declares a precession block turns its apse line (wRate, wAt).
export const DEG = Math.PI / 180;

export function makeOrbit(o) {
  // wRate (rung 9): apsidal precession, radians per DAY. Zero unless the body's
  // data declares it — so every other body keeps rung-2 behaviour exactly.
  const pr = o.precession;
  return {
    a: o.semi_major_axis_km, e: o.eccentricity,
    i: o.inclination_deg * DEG, Om: o.ascending_node_deg * DEG,
    w: o.arg_periapsis_deg * DEG, T: o.sidereal_period_days,
    parent: o.parent,
    // the dated sky: where on its ellipse the body is at J2000 (simDays 0 = 2000-01-01 12:00 TDB).
    // Fitted to JPL per body (see mean_anomaly_provenance). Absent = periapsis at J2000.
    M0: o.mean_anomaly_at_j2000_deg != null ? o.mean_anomaly_at_j2000_deg * DEG : 0,
    wRate: pr ? (pr.arg_periapsis_arcsec_per_century / 3600) * DEG / 36525 : 0
  };
}
// The argument of periapsis at sim time t. Apsidal precession rotates the
// ellipse WITHIN its own plane: a, e and i are untouched, only the apse line
// turns — which is why the load-time peri/apo self-check still holds unchanged.
export function wAt(el, simDays) { return el.w + el.wRate * simDays; }
export function solveKepler(M, e) {
  // Safeguarded Newton: the root of E - e*sinE = M lies within e of M
  // (since E = M + e*sinE), so [M-e, M+e] is a guaranteed bracket. Plain
  // undamped Newton from E=M diverges as e->1 (the derivative 1-e*cosE
  // collapses near perihelion); bisection fallback keeps every step inside
  // the bracket so near-parabolic orbits (Hale-Bopp, e=0.995) converge.
  let lo = M - e, hi = M + e;
  let E = M + e * Math.sin(M);
  for (let k = 0; k < 100; k++) {
    const f = E - e * Math.sin(E) - M;
    if (f > 0) hi = E; else lo = E;
    const fp = 1 - e * Math.cos(E);
    let En = E - f / fp;
    if (!(En > lo && En < hi)) En = 0.5 * (lo + hi);
    if (Math.abs(En - E) < 1e-14) return En;
    E = En;
  }
  return E;
}
export function keplerPos(el, E, wOverride) {
  const { a, e, i, Om } = el;
  const w = wOverride === undefined ? el.w : wOverride;
  const r = a * (1 - e * Math.cos(E));
  const nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2),
                            Math.sqrt(1 - e) * Math.cos(E / 2));
  const wv = w + nu;
  const X = r * (Math.cos(Om) * Math.cos(wv) - Math.sin(Om) * Math.sin(wv) * Math.cos(i));
  const Y = r * (Math.sin(Om) * Math.cos(wv) + Math.cos(Om) * Math.sin(wv) * Math.cos(i));
  const Z = r * Math.sin(wv) * Math.sin(i);
  return { x: X, y: Z, z: Y, r }; // ecliptic → scene: x-z is the ecliptic, y is north
}
export function orbitAt(el, simDays) {
  const M = ((simDays / el.T) % 1) * Math.PI * 2 + (el.M0 || 0);
  return keplerPos(el, solveKepler(M, el.e), wAt(el, simDays));
}
