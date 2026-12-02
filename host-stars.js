// host-stars.js -- a star you have travelled to is a sun, not a dot.
//
// From home, no star is brighter than magnitude -1.5 (Sirius). Park a station or a ship near a star and
// its light is millions of times stronger: it is the sun of that place. This class OWNS the few glowing
// points that show it and enforces three rules:
//   1. a star gets a glow only when, FROM THE OBSERVER, it is brighter than THRESHOLD_MAG (-5: brighter
//      than Venus ever is from Earth, so no star in a sky seen from home qualifies);
//   2. at most MAX stars glow, the brightest first (a double star gives two suns);
//   3. no observer, no glow: near home the Sun is a real sphere and the stars are the catalogue's.
// Tiers: the magnitude from the observer is DERIVED (measured magnitude + measured distance, inverse-square
// law). The comparison with sunlight on Earth is DERIVED, in the star's own band (Gaia G or V) against the
// Sun in that band. The SIZE of the glow is DECORATIVE: it grows with brightness so the eye can read it.
// The DISC is not decorative (added 2026-12-02): when the star's radius is known (data/star-radii.json,
// Gaia DR3 or interferometry), a solid disc is drawn at the star's TRUE angular size from where you are,
// 2 atan(R / d), on top of the glow. From 1 AU, alpha Cen A's disc is 0.65 deg; the Sun from Earth is 0.53.
export class HostStars {
  static THRESHOLD_MAG = -5;
  static MAX = 3;
  static SIZE = { minPx: 10, pxPerMag: 1.5, maxPx: 44 };
  // Below this share of the Sun's light on Earth the comparison is left out of the label: a star at
  // magnitude -6 is a brilliant star, not a sun, and "1/130,216,335 of the Sun's light" helps nobody.
  static SUNLIKE_RATIO = 1e-5;
  static R_SUN_KM = 695700;                    // IAU 2015 nominal solar radius
  static AU_KM = 149597870.7;

  // true angular diameter, in degrees, of a ball of radius rKm seen from dKm (centre to centre)
  static discDeg(rKm, dKm) {
    if (!(rKm > 0 && dKm > rKm)) throw new RangeError(`radius ${rKm} km seen from ${dKm} km: need 0 < radius < distance`);
    return 2 * Math.asin(rKm / dKm) * 180 / Math.PI;
  }
  static angleText(deg) {
    if (deg >= 0.1) return `${deg.toFixed(2)}°`;
    if (deg >= 1 / 60) return `${(deg * 60).toFixed(1)}′`;
    return `${(deg * 3600).toFixed(1)}″`;
  }

  // magnitude seen from dKm away, for a star of catalogue magnitude `mag` that is rKm from the Sun
  static magHere(mag, rKm, dKm) {
    if (!(rKm > 0 && dKm > 0)) throw new RangeError(`distances must be above 0 (got ${rKm} km and ${dKm} km)`);
    return mag + 5 * Math.log10(dKm / rKm);
  }
  static sizePx(m) {
    const s = HostStars.SIZE;
    return Math.min(Math.max(s.minPx + s.pxPerMag * (HostStars.THRESHOLD_MAG - m), s.minPx), s.maxPx);
  }
  // how much light arrives, compared with the Sun's on Earth (same band): 5 magnitudes = a factor 100
  static lightRatio(m, sunMagAt1AU) { return 10 ** (-0.4 * (m - sunMagAt1AU)); }
  static ratioText(r) {
    if (r >= 10) return `${Math.round(r).toLocaleString('en')} times the Sun's light on Earth`;
    if (r >= 0.95) return `${r.toFixed(1)} times the Sun's light on Earth`;
    return `1/${Math.round(1 / r).toLocaleString('en')} of the Sun's light on Earth`;
  }

  // env: { THREE, scene, shell, glow (a texture, or null), sunMagAt1AU: { G, V } }
  // candidates: [{ id, name, km: {x,y,z}, rKm, band: 'G'|'V', mag: number | () => number, colour: [r,g,b],
  //               radiusKm?: number (its physical radius; no disc without it) }]
  constructor(env, candidates) {
    this.env = env;
    this.candidates = candidates;
    this.shown = [];
    const { THREE } = env;
    this.points = Array.from({ length: HostStars.MAX }, () => {
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0]), 3));
      const p = new THREE.Points(g, new THREE.PointsMaterial({ size: HostStars.SIZE.minPx, sizeAttenuation: false, map: env.glow || null,
        transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
      p.visible = false; p.frustumCulled = false; p.renderOrder = 5;
      env.scene.add(p);
      return p;
    });
    // one disc per point: a unit sphere scaled to the star's true angular size, drawn over its glow
    this.discs = this.points.map(() => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false }));
      m.visible = false; m.frustumCulled = false; m.renderOrder = 6;
      env.scene.add(m);
      return m;
    });
  }

  // observerKm: the station or ship the sky belongs to, or null (home). cameraKm: where the sky is drawn
  // around. centre: the same point in scene units. seen(d): where a direction is SEEN (aberration on board).
  frame({ observerKm, cameraKm, centre, seen }) {
    const found = [];
    if (observerKm) for (const c of this.candidates) {
      const mag = typeof c.mag === 'function' ? c.mag() : c.mag;
      if (mag == null) continue;
      const dKm = Math.hypot(c.km.x - observerKm.x, c.km.y - observerKm.y, c.km.z - observerKm.z);
      if (!(dKm > 0)) continue;
      const m = HostStars.magHere(mag, c.rKm, dKm);
      if (m < HostStars.THRESHOLD_MAG) found.push({ c, m, dKm });
    }
    found.sort((a, b) => a.m - b.m);
    this.shown = found.slice(0, HostStars.MAX).map(({ c, m, dKm }, i) => {
      const p = this.points[i], s = this.env.shell;
      const x = c.km.x - cameraKm.x, y = c.km.y - cameraKm.y, z = c.km.z - cameraKm.z, n = Math.hypot(x, y, z);
      const d = seen({ x: x / n, y: y / n, z: z / n });
      p.position.set(centre.x + d.x * s, centre.y + d.y * s, centre.z + d.z * s);
      p.material.size = HostStars.sizePx(m);
      p.material.color.setRGB(c.colour[0], c.colour[1], c.colour[2]);
      p.visible = true;
      const ratio = HostStars.lightRatio(m, this.env.sunMagAt1AU[c.band] ?? this.env.sunMagAt1AU.V);
      const disc = this.discs[i], deg = c.radiusKm > 0 && dKm > c.radiusKm ? HostStars.discDeg(c.radiusKm, dKm) : null;
      disc.visible = deg !== null;
      if (disc.visible) {
        disc.position.copy(p.position);
        disc.scale.setScalar(s * Math.tan(deg * Math.PI / 360));        // radius on the sky sphere = true half-angle
        disc.material.color.setRGB(c.colour[0], c.colour[1], c.colour[2]);
      }
      const sunlike = ratio >= HostStars.SUNLIKE_RATIO;
      const size = !sunlike ? '' : deg !== null ? `, disc ${HostStars.angleText(deg)} (the Sun from Earth: ${HostStars.angleText(HostStars.discDeg(HostStars.R_SUN_KM, HostStars.AU_KM))})` : ', its size is not known';
      return { id: c.id, name: c.name, mag: m, dKm, sizePx: p.material.size, ratio, point: p, discDeg: deg, disc,
        label: `${c.name}: magnitude ${m.toFixed(1)} from here` + (sunlike ? `, ${HostStars.ratioText(ratio)}` : '') + size };
    });
    for (let i = this.shown.length; i < this.points.length; i++) { this.points[i].visible = false; this.discs[i].visible = false; }
    return this.shown;
  }

  // decidable self-check; every arm can fail
  static selfCheck({ sunMagAt1AU }) {
    const H = HostStars, T = H.THRESHOLD_MAG;
    const same = Math.abs(H.magHere(3, 1e14, 1e14) - 3) < 1e-12;                      // not moved: unchanged
    const tenth = Math.abs(H.magHere(3, 1e14, 1e13) - (3 - 5)) < 1e-12;               // ten times nearer: 5 mag brighter
    const sunIsOne = Math.abs(H.lightRatio(sunMagAt1AU.V, sunMagAt1AU.V) - 1) < 1e-12;  // the Sun from Earth: exactly 1
    const hundred = Math.abs(H.lightRatio(sunMagAt1AU.V + 5, sunMagAt1AU.V) - 0.01) < 1e-12;
    const sizes = H.sizePx(T) === H.SIZE.minPx && H.sizePx(T - 4) > H.sizePx(T - 2) && H.sizePx(-60) === H.SIZE.maxPx && H.sizePx(5) === H.SIZE.minPx;
    let refused = false; try { H.magHere(1, 1e14, 0); } catch (e) { refused = e instanceof RangeError; }
    try { H.discDeg(10, 5); refused = false; } catch (e) { refused = refused && e instanceof RangeError; }   // inside the star: refused
    const sunDisc = H.discDeg(H.R_SUN_KM, H.AU_KM), sunOK = Math.abs(sunDisc - 0.5330) < 0.0005;         // the Sun from Earth: 0.533 deg
    const smallAngle = Math.abs(H.discDeg(1, 1e6) - 2e-6 * 180 / Math.PI) < 1e-12;
    const texts = H.ratioText(22.7) === "23 times the Sun's light on Earth" && H.ratioText(1) === "1.0 times the Sun's light on Earth" &&
      H.ratioText(1 / 1254) === "1/1,254 of the Sun's light on Earth";
    return { pass: same && tenth && sunIsOne && hundred && sizes && refused && texts && sunOK && smallAngle,
      lines: [`ten times nearer is 5 magnitudes brighter (${same && tenth ? 'OK' : 'FAIL'}); the Sun from Earth is 1.0 of itself and 5 magnitudes fainter is 1/100 (${sunIsOne && hundred ? 'OK' : 'FAIL'})`,
        `glow size: ${H.SIZE.minPx} px at the threshold (magnitude ${T}), grows with brightness, capped at ${H.SIZE.maxPx} px (${sizes ? 'OK' : 'FAIL'}); distances 0 and inside the star refused (${refused ? 'OK' : 'FAIL'}); wording (${texts ? 'OK' : 'FAIL'})`,
        `the Sun's disc from Earth ${sunDisc.toFixed(4)}° (${sunOK ? 'OK' : 'FAIL'}); far away the disc is 2R/d (${smallAngle ? 'OK' : 'FAIL'})`] };
  }
}
