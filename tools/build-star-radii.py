#!/usr/bin/env python3
"""build-star-radii.py -- how big each nearest star is, for drawing its disc when you arrive.

Writes data/star-radii.json, keyed by the ids in data/near-stars.json. Two sources, each kept as itself:

  Gaia DR3 (the 315 Gaia stars): table gaiadr3.astrophysical_parameters, column radius_flame (the FLAME
    module: radius from Gaia's own brightness, distance and temperature), with radius_gspphot when FLAME
    has none. DERIVED from photometry and parallax, not a measured disc. Gaia gives a radius for about
    half of these stars; the rest get none, and no disc is drawn for them.
  Interferometry (5 of the 11 bright stars Gaia does not measure): measured discs from papers, listed
    below with their source. Vega and Altair are left out on purpose: they spin fast and are not round,
    so one radius would misdescribe them.

Run:  python3 tools/build-star-radii.py     (needs the network; writes the file, prints a record line)
"""
import csv, io, json, sys, urllib.parse, urllib.request
from datetime import datetime, timezone

GAIA = 'https://gaia.ari.uni-heidelberg.de/tap/sync'

# measured with an interferometer; radius in solar radii, its stated error, and where it is published
BRIGHT = {
    'Sirius A':        (1.711, 0.013, 'Kervella et al. 2004 (VINCI/VLTI), arXiv:astro-ph/0309784'),
    'Procyon A':       (2.048, 0.025, 'Kervella et al. 2004 (VINCI/VLTI), arXiv:astro-ph/0309784'),
    'Fomalhaut':       (1.870, 0.032, 'Kervella et al. 2004 (VINCI/VLTI), arXiv:astro-ph/0309784'),
    'Rigel Kentaurus': (1.224, 0.003, 'Kervella et al. (VINCI/VLTI), arXiv:astro-ph/0312068; confirmed by PIONIER 2017'),
    'Toliman':         (0.863, 0.005, 'Kervella et al. (VINCI/VLTI), arXiv:astro-ph/0312068; confirmed by PIONIER 2017'),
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
         f'radius_gspphot_upper FROM gaiadr3.astrophysical_parameters WHERE source_id IN ({",".join(gaia_ids)})')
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
    named = {s['name']: s['id'] for s in stars}
    for name, (rr, err, src) in BRIGHT.items():
        if name not in named: sys.exit(f'bright star {name!r} is not in near-stars.json -- refusing to guess its id')
        radii[named[name]] = {'r_rsun': rr, 'err': err, 'source': src, 'tier': 'measured'}
    out = {'_source': {
        'what': 'Radius of each nearest star in solar radii (1 R_sun = 695,700 km, IAU 2015 nominal), keyed by the ids in near-stars.json.',
        'gaia': 'Gaia DR3 via ' + GAIA + '; table gaiadr3.astrophysical_parameters, radius_flame, else radius_gspphot (derived from photometry and parallax, not a measured disc)',
        'bright': 'interferometric radii from the papers named per star; Vega and Altair left out (fast rotators, not round)',
        'gaia_stars': len(gaia_ids), 'gaia_with_radius': sum(1 for k in radii if k.startswith('gaia:')),
        'bright_with_radius': len(BRIGHT), 'stars_total': len(stars),
        'built': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), 'built_by': 'tools/build-star-radii.py'},
        'radii': radii}
    json.dump(out, open('data/star-radii.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    print(f"RECORD: stars={len(stars)} gaia_asked={len(gaia_ids)} gaia_rows={len(rows)} gaia_with_radius={out['_source']['gaia_with_radius']} "
          f"bright_with_radius={len(BRIGHT)} written=data/star-radii.json")


if __name__ == '__main__':
    main()
