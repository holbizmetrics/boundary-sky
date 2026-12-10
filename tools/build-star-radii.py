#!/usr/bin/env python3
"""build-star-radii.py -- how big, how bright and how heavy each nearest star is.

The radius draws the disc of a star you arrive at. The brightness and mass are what a braking sail
needs (ship.js BrakingSail): the star's light stops the sail, its gravity speeds it up again.

Writes data/star-radii.json, keyed by the ids in data/near-stars.json. Two sources, each kept as itself:

  Gaia DR3 (the 315 Gaia stars): table gaiadr3.astrophysical_parameters, column radius_flame (the FLAME
    module: radius from Gaia's own brightness, distance and temperature), with radius_gspphot when FLAME
    has none. DERIVED from photometry and parallax, not a measured disc. Gaia gives a radius for about
    half of these stars; the rest get none, and no disc is drawn for them.
    Brightness: lum_flame (solar luminosities), and mass: mass_flame (solar masses), both FLAME, both
    DERIVED. Gaia gives mass for far fewer stars than brightness; a star without a mass cannot be
    braked at, because the pull of its gravity cannot be subtracted.
  Interferometry (5 of the 11 bright stars Gaia does not measure): measured discs from papers, listed
    below with their source. Brightness and mass for three of them (and the
    mass of Proxima, which Gaia does not give) from the papers named. Vega and Altair are left out on purpose: they spin fast and are not round,
    so one radius would misdescribe them.

Run:  python3 tools/build-star-radii.py     (needs the network; writes the file, prints a record line)
"""
import csv, io, json, sys, urllib.parse, urllib.request
from datetime import datetime, timezone

# ESA's archive. Heidelberg's mirror (gaia.ari.uni-heidelberg.de) gave the first radii; on 2026-12-10 it
# answered every query with a server error, and ESA's archive returned the same 147 radii to 4 decimals.
GAIA = 'https://gea.esac.esa.int/tap-server/tap/sync'

# measured with an interferometer; radius in solar radii, its stated error, and where it is published
BRIGHT = {
    'Sirius A':        (1.711, 0.013, 'Kervella et al. 2004 (VINCI/VLTI), arXiv:astro-ph/0309784'),
    'Procyon A':       (2.048, 0.025, 'Kervella et al. 2004 (VINCI/VLTI), arXiv:astro-ph/0309784'),
    'Fomalhaut':       (1.870, 0.032, 'Kervella et al. 2004 (VINCI/VLTI), arXiv:astro-ph/0309784'),
    'Rigel Kentaurus': (1.224, 0.003, 'Kervella et al. (VINCI/VLTI), arXiv:astro-ph/0312068; confirmed by PIONIER 2017'),
    'Toliman':         (0.863, 0.005, 'Kervella et al. (VINCI/VLTI), arXiv:astro-ph/0312068; confirmed by PIONIER 2017'),
}

# brightness (solar luminosities) and mass (solar masses), each with its stated error and source
LUM_MASS = {
    'Sirius A': ((25.4, 1.3, 'Liebert et al. 2005, arXiv:astro-ph/0507523 (from the 1.711 radius above)'),
                 (2.063, 0.023, 'Bond et al. 2017 (HST orbit), arXiv:1703.10625')),
    'Rigel Kentaurus': ((1.521, 0.015, 'Kervella et al. 2017 (A&A 597, A137), Table 5, arXiv:1610.06185'),
                        (1.1055, 0.0039, 'Kervella et al. 2017 (A&A 597, A137), Table 5, arXiv:1610.06185')),
    'Toliman': ((0.503, 0.007, 'Kervella et al. 2017 (A&A 597, A137), Table 5, arXiv:1610.06185'),
                (0.9373, 0.0033, 'Kervella et al. 2017 (A&A 597, A137), Table 5, arXiv:1610.06185')),
}
# a mass for a Gaia star that Gaia gives none for; its brightness and radius stay Gaia's
MASS_ONLY = {
    'Proxima Centauri': (0.1221, 0.0022, 'Mann et al. 2015 mass-luminosity relation, as used by Kervella et al. 2020, arXiv:2003.13106'),
}


def tap(url, query):
    data = urllib.parse.urlencode({'REQUEST': 'doQuery', 'LANG': 'ADQL', 'FORMAT': 'csv', 'QUERY': query}).encode()
    with urllib.request.urlopen(url, data, timeout=180) as r:
        body = r.read().decode('utf-8')
    if body.lstrip().lower().startswith(('<!doctype', '<html')):
        sys.exit(f'{url} answered with a web page, not data -- refusing to build from it')
    return body


def main():
    stars = json.load(open('data/near-stars.json', encoding='utf-8'))['stars']
    gaia_ids = [s['id'].split(':', 1)[1] for s in stars if s['id'].startswith('gaia:')]
    q = ('SELECT source_id, radius_flame, radius_flame_lower, radius_flame_upper, radius_gspphot, radius_gspphot_lower, '
         f'radius_gspphot_upper, lum_flame, lum_flame_lower, lum_flame_upper, mass_flame, mass_flame_lower, mass_flame_upper FROM gaiadr3.astrophysical_parameters WHERE source_id IN ({",".join(gaia_ids)})')
    rows = list(csv.DictReader(io.StringIO(tap(GAIA, q))))
    radii = {}
    for r in rows:
        for col, label in (('radius_flame', 'Gaia DR3 FLAME'), ('radius_gspphot', 'Gaia DR3 GSP-Phot')):
            if r[col]:
                radii['gaia:' + r['source_id']] = {'r_rsun': round(float(r[col]), 4),
                    'lo': round(float(r[col + '_lower']), 4) if r[col + '_lower'] else None,
                    'hi': round(float(r[col + '_upper']), 4) if r[col + '_upper'] else None,
                    'source': label, 'tier': 'derived'}
                break
        k = 'gaia:' + r['source_id']
        if k in radii:
            for col, field in (('lum_flame', 'l_lsun'), ('mass_flame', 'm_msun')):
                if r[col]:
                    radii[k][field] = {'value': round(float(r[col]), 6),
                        'lo': round(float(r[col + '_lower']), 6) if r[col + '_lower'] else None,
                        'hi': round(float(r[col + '_upper']), 6) if r[col + '_upper'] else None,
                        'source': 'Gaia DR3 FLAME', 'tier': 'derived'}
    named = {s['name']: s['id'] for s in stars}
    for name, (rr, err, src) in BRIGHT.items():
        if name not in named: sys.exit(f'bright star {name!r} is not in near-stars.json -- refusing to guess its id')
        radii[named[name]] = {'r_rsun': rr, 'err': err, 'source': src, 'tier': 'measured'}
    for name, ((l, le, ls), (m, me, ms)) in LUM_MASS.items():
        e = radii[named[name]]
        e['l_lsun'] = {'value': l, 'err': le, 'source': ls, 'tier': 'measured'}
        e['m_msun'] = {'value': m, 'err': me, 'source': ms, 'tier': 'measured'}
    for name, (m, me, ms) in MASS_ONLY.items():
        if named.get(name) not in radii: sys.exit(f'{name!r} has no radius entry -- refusing to give it a mass alone')
        radii[named[name]]['m_msun'] = {'value': m, 'err': me, 'source': ms, 'tier': 'derived'}
    out = {'_source': {
        'what': 'Radius of each nearest star in solar radii (1 R_sun = 695,700 km, IAU 2015 nominal), keyed by the ids in near-stars.json; '
                'for some also l_lsun (luminosity, 1 L_sun = 3.828e26 W, IAU 2015 nominal) and m_msun (mass, solar masses).',
        'gaia': 'Gaia DR3 via ' + GAIA + '; table gaiadr3.astrophysical_parameters, radius_flame, else radius_gspphot (derived from photometry and parallax, not a measured disc)',
        'bright': 'interferometric radii from the papers named per star; Vega and Altair left out (fast rotators, not round)',
        'gaia_stars': len(gaia_ids), 'gaia_with_radius': sum(1 for k in radii if k.startswith('gaia:')),
        'bright_with_radius': len(BRIGHT),
        'with_luminosity': sum(1 for v in radii.values() if 'l_lsun' in v),
        'with_luminosity_and_mass': sum(1 for v in radii.values() if 'l_lsun' in v and 'm_msun' in v), 'stars_total': len(stars),
        'built': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), 'built_by': 'tools/build-star-radii.py'},
        'radii': radii}
    json.dump(out, open('data/star-radii.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    print(f"RECORD: stars={len(stars)} gaia_asked={len(gaia_ids)} gaia_rows={len(rows)} gaia_with_radius={out['_source']['gaia_with_radius']} "
          f"bright_with_radius={len(BRIGHT)} with_luminosity={out['_source']['with_luminosity']} "
          f"with_luminosity_and_mass={out['_source']['with_luminosity_and_mass']} written=data/star-radii.json")


if __name__ == '__main__':
    main()
