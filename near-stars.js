// near-stars.js -- the nearest real stars: catalogue in, drawn positions out.
//
// The data (data/near-stars.json) is built by tools/build-near-stars.py: Gaia DR3 plus the bright stars
// Gaia does not measure, from SIMBAD. This class OWNS the stars and their point cloud and enforces two
// rules on every frame:
//   1. every star is drawn in its TRUE direction from the observer (catalogue direction x distance from
//      parallax), or, on board a ship near light speed, where the crew SEES it (the boost);
//   2. its colour is its catalogue colour whenever it is not Doppler-tinted (a tint never sticks);
//   3. far from home its brightness is what its light has left at THAT distance (inverse-square law):
//      fly to a star and it becomes the brightest in the sky. Back home it is the catalogue's again.
// The page (index.html) keeps everything that touches the page itself: loading the file, the switch,
// labels, the ship's destination list, and the test hooks. Moved out of index.html on 2026-12-01 as one
// slice (no behaviour change); the tests that held before hold unchanged.
export const PC_KM = 3.0856775814913673e13;

export class NearStars {
  // env: { THREE, scene, starDir, skyDir, u, shell } -- the page's own geometry, passed in once
  constructor(data, env, { exclude = [] } = {}) {
    this.data = data;
    this.env = env;
    this.stars = [];
    for (const st of data.stars) {
      if (exclude.includes(st.id)) continue;
      const d = env.starDir(st), rKm = 1000 / st.parallax_mas * PC_KM;
      this.stars.push({ ...st, rKm, km: { x: d.x * rKm, y: d.y * rKm, z: d.z * rKm }, pos: new env.THREE.Vector3(),
        baseCol: NearStars.colourOf(st), tinted: false,
        label: st.common_name && st.catalog_id && st.catalog_id !== st.name && /^[α-ω]/.test(st.catalog_id) ? `${st.name} (${st.catalog_id})` : st.name });
    }
    // named stars, brightest first: where two crowd one spot, Fomalhaut wins over its faint companion
    this.named = this.stars.filter(st => st.common_name).sort((a, b) => (a.mag ?? 99) - (b.mag ?? 99));
    const { THREE } = env, n = this.stars.length;
    const col = new Float32Array(n * 3);
    this.stars.forEach((st, i) => col.set(st.baseCol, i * 3));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.cloud = new THREE.Points(g, new THREE.PointsMaterial({ size: 3, sizeAttenuation: false, vertexColors: true }));
    this.cloud.frustumCulled = false;
    env.scene.add(this.cloud);
  }

  // colour from the measured BP-RP colour (blue-white ... red); brightness from the magnitude
  // mag: the magnitude to draw it at (default: the catalogue's, as seen from home)
  static colourOf(st, mag = st.mag) {
    const c = st.bp_rp == null ? 0.6 : Math.min(Math.max(st.bp_rp, 0), 4) / 4;
    const b = Math.min(Math.max(1.15 - (mag ?? 10) / 16, 0.35), 1);
    return [b * (0.75 + 0.25 * c), b * (0.85 - 0.25 * c), b * (1.0 - 0.55 * c)];
  }

  get visible() { return this.cloud.visible; }

  // observerKm: where the sky is seen from (null = the Sun). ladderRadius: a function when the
  // distance-ladder view is on, else null. boost: { n, beta } on board near light speed, else null;
  // seen(d, boost) bends a direction, doppler(cos, beta) gives the Doppler factor.
  // brightFromKm: where the stars' BRIGHTNESS is judged from (a far station or ship), else null = home.
  // magnitude there = catalogue magnitude + 5 log10(distance from there / distance from the Sun)
  magFrom(st, fromKm) {
    if (st.mag == null) return null;
    return st.mag + 5 * Math.log10(Math.hypot(st.km.x - fromKm.x, st.km.y - fromKm.y, st.km.z - fromKm.z) / st.rKm);
  }
  frame({ visible, observerKm, ladderRadius, boost, seen, doppler, brightFromKm = null }) {
    this.cloud.visible = visible;
    if (!visible) return;
    const { skyDir, u, shell } = this.env;
    const a = this.cloud.geometry.attributes.position, col = this.cloud.geometry.attributes.color;
    const O = observerKm || { x: 0, y: 0, z: 0 }, ou = { x: u(O.x), y: u(O.y), z: u(O.z) };
    this.stars.forEach((st, i) => {
      let x, y, z;
      if (ladderRadius) { const r = ladderRadius(st.rKm), d = skyDir({ x: 0, y: 0, z: 0 }, st.km); x = d.x * r; y = d.y * r; z = d.z * r; }
      else {
        const d0 = skyDir(O, st.km), d = seen(d0, boost);
        x = ou.x + d.x * shell; y = ou.y + d.y * shell; z = ou.z + d.z * shell;
        if (boost) {                    // qualitative: brightness and tint from the Doppler factor
          const D = doppler(d0.x * boost.n.x + d0.y * boost.n.y + d0.z * boost.n.z, boost.beta);
          const I = Math.min(Math.max(D, 0.12), 2.2), f = Math.min(Math.max(Math.log2(D) / 3, -1), 1);
          const b = brightFromKm ? NearStars.colourOf(st, this.magFrom(st, brightFromKm)) : st.baseCol;
          const tint = f > 0 ? [0.55, 0.72, 1] : [1, 0.42, 0.25], k = Math.abs(f);
          col.setXYZ(i, ...[0, 1, 2].map(j => Math.min(1, I * (b[j] * (1 - k) + tint[j] * k))));
          st.tinted = true;
        } else if (brightFromKm) { col.setXYZ(i, ...NearStars.colourOf(st, this.magFrom(st, brightFromKm))); st.tinted = true; }
        else if (st.tinted) { col.setXYZ(i, ...st.baseCol); st.tinted = false; }
      }
      a.setXYZ(i, x, y, z); st.pos.set(x, y, z);
    });
    a.needsUpdate = true; col.needsUpdate = true;
  }

  // decidable self-check: the data says what it should, and parallax comes out as adopted
  // (measured for single stars; the brightest member's for system members).
  // proxima: { id, starPosition } -- the app's own Proxima (bodies.json) against its Gaia row.
  selfCheck({ proxima, angleRad, auKm }) {
    const { starDir, skyDir } = this.env;
    const MAS = 180 / Math.PI * 3600 * 1000, O = { x: 0, y: 0, z: 0 }, src = this.data._source, all = this.data.stars;
    const nG = all.filter(s => s.source === 'Gaia DR3').length, nS = all.length - nG;
    const countOK = nG === src.gaia_count && nS === src.bright_added_from_simbad.length && new Set(all.map(s => s.id)).size === all.length;
    const rangeOK = all.every(s => s.parallax_mas > 100);
    // Proxima: two sources, one star
    const g = all.find(s => s.id === proxima.id), sp = proxima.starPosition;
    const appPlx = 1000 / (sp.distance_km / PC_KM);
    const plxGap = Math.abs(appPlx - g.parallax_mas) / g.parallax_mas, dirGap = angleRad(starDir(sp), starDir(g)) * 180 / Math.PI * 60;
    const proxOK = plxGap < 1e-4 && dirGap < 2;            // < 2 arcmin: Gaia is epoch 2016, the app 2000
    const plantedCaught = !(Math.abs(appPlx - 2 * g.parallax_mas) / g.parallax_mas < 1e-4);   // a parallax x2 must fail
    // move the observer 1 AU at right angles; each star must shift by the parallax the app ADOPTED for it.
    // For a multiple-system member that is the brightest member's parallax, not its own measurement
    // (its own stays in parallax_own_mas), so this checks the geometry, not the measurement.
    const own = all.filter(s => s.parallax_own_mas !== undefined && s.parallax_own_mas !== s.parallax_mas);
    let ownWorst = 0, ownWorstName = '';
    for (const s of own) { const r = Math.abs(s.parallax_mas - s.parallax_own_mas) / s.parallax_own_mas; if (r > ownWorst) { ownWorst = r; ownWorstName = s.name; } }
    let worst = 0, worstName = '';
    for (const st of this.stars) {
      const c = starDir(st), up = Math.abs(c.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
      const px = c.y * up.z - c.z * up.y, py = c.z * up.x - c.x * up.z, pz = c.x * up.y - c.y * up.x, pn = Math.hypot(px, py, pz);
      const sh = angleRad(skyDir(O, st.km), skyDir({ x: px / pn * auKm, y: py / pn * auKm, z: pz / pn * auKm }, st.km)) * MAS;
      const rel = Math.abs(sh - st.parallax_mas) / st.parallax_mas; if (rel > worst) { worst = rel; worstName = st.name; }
    }
    const parOK = worst < 0.005;
    const ex = all.find(s => s.name === "Barnard's star");
    return {
      pass: countOK && rangeOK && proxOK && plantedCaught && parOK,
      lines: [
        `${all.length} stars (Gaia DR3 ${nG} + SIMBAD ${nS}, e.g. ${ex ? ex.name + ' at ' + (1000 / ex.parallax_mas * 3.26156).toFixed(2) + ' ly' : '?'}; ids unique, all within 10 pc) (${countOK && rangeOK ? 'OK' : 'FAIL'})`,
        `Proxima: app ${appPlx.toFixed(2)} vs Gaia ${g.parallax_mas.toFixed(2)} mas, direction ${dirGap.toFixed(2)}' apart (${proxOK ? 'OK' : 'FAIL'}); planted x2 parallax caught (${plantedCaught ? 'OK' : 'FAIL'})`,
        `1 AU sideways shifts every star by its adopted parallax, worst ${(worst * 100).toFixed(3)}% (${worstName}) (${parOK ? 'OK' : 'FAIL'})`,
        `not its own measurement for ${own.length} system members: adopted differs from own by up to ${(ownWorst * 100).toFixed(1)}% (${ownWorstName}); one distance per system, by design (README)`],
    };
  }
}
