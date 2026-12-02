// sky-geometry.js -- two pure mappings the whole page uses. No state, no drawing.
//
// starDir: a star's catalogue direction (RA/Dec, J2000 equatorial) turned into the scene's frame, where
//   scene y is ecliptic north. MEASURED input, exact rotation by the obliquity of the ecliptic.
// ladderRadius: the distance-ladder view's DISPLAY transform (tier: derived-simplification). The true-scale
//   sky cannot hold the Moon and Proxima in one frame (Proxima is ~9,000x Neptune's orbit and 67x beyond
//   the far clip plane), so radial distance goes onto a base-10 log axis: one decade of km = a fixed number
//   of scene units. Direction is preserved exactly; radius is deliberately distorted, so orbit SHAPES are
//   meaningless there (hidden). Off by default; the honest sky is linear.
// Moved out of index.html on 2026-12-02 as one slice (no behaviour change).
import { DEG } from './orbit.js';

export const OBLIQUITY = 23.4393 * DEG;
export function starDir(sp) { // RA/Dec (J2000 equatorial) -> scene unit vector (scene y = ecliptic north)
  const a = sp.ra_deg * DEG, d = sp.dec_deg * DEG;
  const ex = Math.cos(d) * Math.cos(a), ey = Math.cos(d) * Math.sin(a), ez = Math.sin(d);
  const ecly = ey * Math.cos(OBLIQUITY) + ez * Math.sin(OBLIQUITY); // rotate -obliquity about x
  const eclz = -ey * Math.sin(OBLIQUITY) + ez * Math.cos(OBLIQUITY);
  return { x: ex, y: eclz, z: ecly };
}

export const LADDER_FLOOR_KM = 1e5;          // 100,000 km -- inside the Moon's orbit; the axis origin
export const LADDER_UNITS_PER_DECADE = 600;  // scene units per factor-of-10 in km
export function ladderRadius(rKm) {
  if (rKm <= 0) return 0;
  const r = Math.max(rKm, LADDER_FLOOR_KM);
  return LADDER_UNITS_PER_DECADE * (Math.log10(r) - Math.log10(LADDER_FLOOR_KM));
}
export const LADDER_MARKER_UNITS = 60;       // every body drawn as one readable marker size
