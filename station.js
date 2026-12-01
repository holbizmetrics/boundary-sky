// station.js -- the station: a viewpoint you can place. Physics and rules only, no drawing.
//
// A VIEWPOINT, not a physical object: drawn as a dot (not to scale); placing it costs nothing.
// The class owns the station's state and enforces the rules for placing it:
//   - in orbit around a body: radius must be outside the body; period 2*pi*sqrt(r^3/GM) from the
//     body's GM (JPL Horizons, data/bodies.json); circular, in the ecliptic plane (a simplification);
//   - toward a star: strictly between the Sun (0) and the star itself;
//   - here: a fixed point in space.
// A rule that refuses returns its reason as text (the page shows it); success returns null.
// The page (index.html) keeps the panel, the dot and ring, the camera and the views. Moved out of
// index.html on 2026-12-01 as one slice (no behaviour change).
const LY_KM = 9460730472580.8, AU_KM = 149597870.7;
const VIEWS = { body: 'outside', outside: 'inside', inside: 'body' };

export class Station {
  // world: { GM(key) -> km^3/s^2, bodyPosKm(key, t), radiusOf(key) -> km, nameOf(key) }
  constructor(world) {
    this.world = world;
    Object.assign(this, { deployed: false, mode: null, parent: null, rKm: 0, periodDays: 0, t0: 0, fixedKm: null, view: 'body', star: null, ly: 0 });
  }

  // one orbit, in days, at radius rKm around parent, by Kepler's third law
  periodFor(parent, rKm) { return 2 * Math.PI * Math.sqrt(rKm ** 3 / this.world.GM(parent)) / 86400; }

  // where a station spec is at time t (a plain object works too, for the self-check)
  static positionOf(spec, t, bodyPosKm) {
    if (spec.mode === 'here' || spec.mode === 'toward') return spec.fixedKm;
    const p = bodyPosKm(spec.parent, t), a = 2 * Math.PI * (t - spec.t0) / spec.periodDays;
    return { x: p.x + spec.rKm * Math.cos(a), y: p.y, z: p.z + spec.rKm * Math.sin(a) };
  }
  positionKm(t) { return Station.positionOf(this, t, this.world.bodyPosKm); }

  deployOrbit(parent, rKm, t0) {
    const R = this.world.radiusOf(parent);
    if (!(rKm > R)) return `That is inside ${this.world.nameOf(parent)}: the radius must be more than ${R.toLocaleString('en')} km, its own radius.`;
    Object.assign(this, { mode: 'orbit', parent, rKm, periodDays: this.periodFor(parent, rKm), t0, star: null });
    return this._placed();
  }
  // target: { name, km, ly } (the page's starTarget); key remembers which star
  deployToward(key, target, ly) {
    const dLy = +target.ly.toFixed(4);
    if (!(ly > 0 && ly < dLy)) return `Choose more than 0 and less than ${dLy} light-years: ${target.name} itself is ${dLy} light-years away.`;
    const P = target.km, f = ly * LY_KM / Math.hypot(P.x, P.y, P.z);
    Object.assign(this, { mode: 'toward', parent: null, star: key, ly, fixedKm: { x: P.x * f, y: P.y * f, z: P.z * f } });
    return this._placed();
  }
  deployHere(km) {
    Object.assign(this, { mode: 'here', parent: null, star: null, fixedKm: { ...km } });
    return this._placed();
  }
  _placed() { this.deployed = true; if (this.view === 'body') this.view = 'outside'; return null; }
  remove() { this.deployed = false; this.view = 'body'; }
  cycleView() { this.view = VIEWS[this.view]; return this.view; }

  // one line for the panel; starTarget(key) -> { name, ly } for a station toward a star
  status(starTarget) {
    if (!this.deployed) return 'No station deployed.';
    if (this.mode === 'toward') {
      const t = starTarget(this.star), left = t.ly - this.ly;
      return `Station on the line from the Sun to ${t.name}, ${this.ly} light-years out (${+left.toFixed(4)} to go). ` +
        `The sky is drawn from here: the Sun is one more star.`;
    }
    if (this.mode === 'here') {
      const p = this.fixedKm, km = Math.hypot(p.x, p.y, p.z), au = km / AU_KM;
      return au < 6000 ? `Station fixed in space, ${au.toFixed(au < 10 ? 3 : 1)} AU from the Sun.`
                       : `Station fixed in space, ${(km / LY_KM).toFixed(3)} light-years from the Sun.`;
    }
    const name = this.world.nameOf(this.parent), R = this.world.radiusOf(this.parent), P = this.periodDays;
    const per = P < 1 ? `${(P * 24).toFixed(2)} hours` : `${P.toFixed(2)} days`;
    return `Station in orbit around ${name}, ${Math.round(this.rKm).toLocaleString('en')} km from its centre ` +
      `(${Math.round(this.rKm - R).toLocaleString('en')} km above the surface): one orbit every ${per}, from ${name}'s GM (JPL).`;
  }
}
