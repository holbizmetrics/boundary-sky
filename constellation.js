// constellation.js -- which of the 88 IAU constellations a direction lies in.
//
// The constellations are areas on Earth's star map, with official boundaries (Delporte 1930) drawn along
// lines of RA and Dec of the B1875.0 equator. Roman (1987, PASP 99, 695; CDS VI/42) turned them into 357
// strips; data/constellations.json holds them (tools/build-constellations.py). This class OWNS the lookup
// and enforces its two rules:
//   1. a J2000 position is first PRECESSED to B1875.0 (IAU 1976 angles, Lieske et al. 1977): over the
//      125 years the equator has turned ~1.7 degrees, enough to put a star near a boundary on the wrong side;
//   2. the answer is the FIRST strip in table order whose Dec floor the position is above and whose RA range
//      holds it -- the table's own rule, so the order of the strips is part of the data.
// Tier: the boundaries are a DEFINITION (IAU), the precession DERIVED. Checked against astropy's
// get_constellation (ERFA precession, an independent implementation) in tests/t-constellation.mjs.
import { DEG } from './orbit.js';
import { OBLIQUITY } from './sky-geometry.js';

const JD_J2000 = 2451545.0, JD_B1875 = 2405889.258550475;   // B1875.0 = Besselian year 1875.0

export class Constellations {
  // data: the parsed data/constellations.json
  constructor(data) {
    if (!data || !Array.isArray(data.strips) || data.strips.length !== 357 || Object.keys(data.names || {}).length !== 88)
      throw new Error(`constellations data: need 357 strips and 88 names, got ${data && data.strips && data.strips.length} and ${data && Object.keys(data.names || {}).length}`);
    this.strips = data.strips;
    this.names = data.names;
  }

  // J2000 RA/Dec (degrees) -> B1875.0 RA/Dec (degrees), IAU 1976 precession, no nutation (a mean equator)
  static toB1875(raDeg, decDeg) {
    const T = (JD_B1875 - JD_J2000) / 36525, as = DEG / 3600;
    const zeta = (2306.2181 * T + 0.30188 * T * T + 0.017998 * T ** 3) * as;
    const z = (2306.2181 * T + 1.09468 * T * T + 0.018203 * T ** 3) * as;
    const th = (2004.3109 * T - 0.42665 * T * T - 0.041833 * T ** 3) * as;
    const a0 = raDeg * DEG + zeta, d0 = decDeg * DEG;
    const A = Math.cos(d0) * Math.sin(a0);
    const B = Math.cos(th) * Math.cos(d0) * Math.cos(a0) - Math.sin(th) * Math.sin(d0);
    const C = Math.sin(th) * Math.cos(d0) * Math.cos(a0) + Math.cos(th) * Math.sin(d0);
    const ra = ((Math.atan2(A, B) + z) / DEG % 360 + 360) % 360;
    return { ra, dec: Math.asin(Math.max(-1, Math.min(1, C))) / DEG };
  }

  // a scene-frame direction (x = equatorial x, y = ecliptic north; see sky-geometry.js) -> J2000 RA/Dec
  static fromScene(v) {
    const n = Math.hypot(v.x, v.y, v.z);
    if (!(n > 0)) throw new RangeError('direction of length 0 has no constellation');
    const ex = v.x / n, eclz = v.y / n, ecly = v.z / n, c = Math.cos(OBLIQUITY), s = Math.sin(OBLIQUITY);
    const ey = ecly * c - eclz * s, ez = ecly * s + eclz * c;
    return { ra: ((Math.atan2(ey, ex) / DEG) + 360) % 360, dec: Math.asin(Math.max(-1, Math.min(1, ez))) / DEG };
  }

  // J2000 RA/Dec (degrees) -> the three-letter IAU abbreviation
  at(raDeg, decDeg) {
    const p = Constellations.toB1875(raDeg, decDeg), h = p.ra / 15;
    for (const [lo, hi, dmin, ab] of this.strips) if (p.dec >= dmin && h >= lo && h < hi) return ab;
    throw new Error(`no strip holds RA ${raDeg} Dec ${decDeg}: the table is incomplete`);   // the -90 strip holds everything left
  }

  name(ab) { return this.names[ab]; }
  nameAt(raDeg, decDeg) { return this.name(this.at(raDeg, decDeg)); }
}
