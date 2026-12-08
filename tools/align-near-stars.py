#!/usr/bin/env python3
"""align-near-stars.py -- one date for every position, and one distance for Sirius A and B.

Runs on data/near-stars.json after tools/build-near-stars.py. Idempotent: a second run changes nothing.

1. ONE DATE. Gaia's 315 positions are for J2016.0; the 11 bright stars from SIMBAD were for J2000.0.
   Sirius moves 1.3 arcsec a year across the sky, so 16 years apart its two stars came out 46 AU apart
   at one distance, while the real pair is 8 to 31 AU apart. Each SIMBAD row is moved to J2016.0 with
   its own MEASURED proper motion from SIMBAD (fetched here, its bibcode kept). Linear motion on the
   sky; over 16 years the curvature term is far below anything drawn. The J2000.0 values are kept.
   Residual, stated: a measured proper motion averages over a star's own orbit around its companion.
2. ONE DISTANCE FOR SIRIUS (operator ruling 2026-12-07). Sirius B's Gaia DR3 parallax (374.49 +- 0.23
   mas) and Sirius A's Hipparcos one (379.21 +- 1.58, van Leeuwen 2007) put the two stars 6,856 AU
   apart. Both now use Sirius A's: an independent study of the system with HST (Bond et al. 2017,
   arXiv:1703.10625) gives 378.9 +- 1.4 mas. Sirius B keeps its own Gaia value in parallax_own_mas.

Not done here, and a known class: most close pairs in this file are thousands of AU apart in depth,
because a parallax error of 0.2 mas at 10 pc is ~4,000 AU along the line of sight. Only Sirius is
ruled on. Run:  python3 tools/align-near-stars.py   (needs the network for step 1)
"""
import csv, io, json, math, sys, urllib.parse, urllib.request

SIMBAD = 'https://simbad.idia.ac.za/simbad/sim-tap/sync'
FILE = 'data/near-stars.json'
TARGET_EPOCH, FROM_EPOCH = 2016.0, 2000.0
SHARED_PARALLAX = {   # member id -> (id whose parallax it takes, why)
    'gaia:2947050466531873024': ('simbad:8399845',
        "Sirius B takes Sirius A's Hipparcos parallax (van Leeuwen 2007): operator ruling 2026-12-07; "
        'Bond et al. 2017 (arXiv:1703.10625) give 378.9 +- 1.4 mas for the system'),
}


def tap(query):
    data = urllib.parse.urlencode({'REQUEST': 'doQuery', 'LANG': 'ADQL', 'FORMAT': 'csv', 'QUERY': query}).encode()
    with urllib.request.urlopen(SIMBAD, data, timeout=120) as r:
        body = r.read().decode('utf-8')
    if body.lstrip().lower().startswith(('<!doctype', '<html')):
        sys.exit('SIMBAD answered with a web page, not data -- refusing to build from it')
    return list(csv.DictReader(io.StringIO(body)))


def main():
    d = json.load(open(FILE, encoding='utf-8'))
    stars, by_id = d['stars'], {s['id']: s for s in d['stars']}
    todo = [s for s in stars if s['id'].startswith('simbad:') and 'ra_j2000_deg' not in s]
    moved = 0
    if todo:
        rows = {r['oid']: r for r in tap('SELECT oid, pmra, pmdec, pm_bibcode FROM basic WHERE oid IN (%s)' % ','.join(s['id'].split(':')[1] for s in todo))}
        for s in todo:
            r = rows.get(s['id'].split(':')[1])
            if not r or not r['pmra'] or not r['pmdec']:
                sys.exit(f"no proper motion for {s['name']} ({s['id']}) -- refusing to leave it at another date")
            pmra, pmdec, dt = float(r['pmra']), float(r['pmdec']), TARGET_EPOCH - FROM_EPOCH   # mas/yr; pmra includes cos(dec)
            s['ra_j2000_deg'], s['dec_j2000_deg'] = s['ra_deg'], s['dec_deg']
            s['dec_deg'] = round(s['dec_deg'] + pmdec * dt / 3.6e6, 7)
            s['ra_deg'] = round((s['ra_deg'] + pmra * dt / 3.6e6 / math.cos(math.radians(s['dec_j2000_deg']))) % 360, 7)
            s['pm_mas_yr'] = [pmra, pmdec]; s['pm_source'] = 'SIMBAD (proper motion: %s)' % r['pm_bibcode'].strip()
            s['epoch'] = 'J2016.0 (moved from J2000.0 by its proper motion)'
            moved += 1
    shared = 0
    for mid, (src, why) in SHARED_PARALLAX.items():
        m, a = by_id[mid], by_id[src]
        if 'parallax_own_mas' not in m:
            m['parallax_own_mas'], m['parallax_own_err_mas'] = m['parallax_mas'], m.get('parallax_err_mas')
        m['parallax_mas'], m['parallax_err_mas'], m['parallax_note'] = a['parallax_mas'], a.get('parallax_err_mas'), why
        shared += 1
    d['_source']['epoch_note'] = ('All positions are for J2016.0: Gaia\'s own, and the SIMBAD stars moved there from J2000.0 by '
                                  'their measured proper motions (tools/align-near-stars.py). Stars do not move in boundary-sky.')
    d['_source']['aligned_by'] = 'tools/align-near-stars.py'
    json.dump(d, open(FILE, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    print(f'RECORD: simbad_rows={sum(1 for s in stars if s["id"].startswith("simbad:"))} moved_now={moved} '
          f'at_J2016={sum(1 for s in stars if s.get("epoch", "").startswith("J2016"))} of {len(stars)} shared_parallax={shared}')


if __name__ == '__main__':
    main()
