#!/usr/bin/env python3
"""align-near-stars.py -- one date for every position, no star twice, and one distance per star system.

Runs on data/near-stars.json after tools/build-near-stars.py. Idempotent: a second run changes nothing.

1. ONE DATE. Gaia's 315 positions are for J2016.0; the 11 bright stars from SIMBAD were for J2000.0.
   Sirius moves 1.3 arcsec a year across the sky, so 16 years apart its two stars came out 46 AU apart
   at one distance, while the real pair is 8 to 31 AU apart. Each SIMBAD row is moved to J2016.0 with
   its own MEASURED proper motion from SIMBAD (fetched here, its bibcode kept). Linear motion on the
   sky; over 16 years the curvature term is far below anything drawn. The J2000.0 values are kept.
   Residual, stated: a measured proper motion averages over a star's own orbit around its companion.
2. NO STAR TWICE (operator ruling 2026-12-08). A SIMBAD row within DUP_ARCSEC of a Gaia star and within
   DUP_MAG in brightness is the same star counted twice, and goes; Gaia's row stays. Found: "70 Oph"
   (2.3 arcsec from Gaia's "70 Oph A", 4.03 V vs 3.99 G). Removed rows are listed in _source.
3. ONE DISTANCE PER SYSTEM (operator rulings 2026-12-07 for Sirius, 2026-12-08 for all). A parallax
   error of 0.2 mas at 10 pc is ~4,000 AU along the line of sight, so companions came out thousands of AU
   apart in depth (Wolf 424 A and B: 1.1 arcsec on the sky, 30,515 AU in depth; Sirius A and B 6,856).
   Stars within SYSTEM_ARCSEC of each other form one system (chained: a triple is one system). With 326
   stars over the whole sky, about 0.03 pairs that close are expected by chance, so these are companions.
   Every member takes the BRIGHTEST member's parallax; its own stays in parallax_own_mas. For Sirius that
   is A's Hipparcos value (379.21 mas, van Leeuwen 2007); an independent HST study of the system (Bond et
   al. 2017, arXiv:1703.10625) gives 378.9 +- 1.4. A test of "do the parallaxes agree" was NOT used: the
   closest real pairs (Wolf 424, AT Mic, G 9-38) disagree by 8-11 sigma and would have been left apart.
   Residual: "brightest" compares Gaia G with SIMBAD V where a system mixes the two (Sirius and HD 156384 do).

Run:  python3 tools/align-near-stars.py   (needs the network for step 1)
"""
import csv, io, json, math, sys, urllib.parse, urllib.request

SIMBAD = 'https://simbad.idia.ac.za/simbad/sim-tap/sync'
FILE = 'data/near-stars.json'
TARGET_EPOCH, FROM_EPOCH = 2016.0, 2000.0
DUP_ARCSEC, DUP_MAG = 5.0, 0.5
SYSTEM_ARCSEC = 300.0


def sep_arcsec(a, b):
    v = lambda s: (math.cos(math.radians(s['dec_deg'])) * math.cos(math.radians(s['ra_deg'])),
                   math.cos(math.radians(s['dec_deg'])) * math.sin(math.radians(s['ra_deg'])), math.sin(math.radians(s['dec_deg'])))
    c = sum(x * y for x, y in zip(v(a), v(b)))
    return math.degrees(math.acos(max(-1.0, min(1.0, c)))) * 3600


def systems(stars):
    """Groups of stars within SYSTEM_ARCSEC of one another, chained (union-find). Singles left out."""
    parent = {s['id']: s['id'] for s in stars}
    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]; x = parent[x]
        return x
    for i, a in enumerate(stars):
        for b in stars[i + 1:]:
            if sep_arcsec(a, b) < SYSTEM_ARCSEC:
                parent[find(a['id'])] = find(b['id'])
    groups = {}
    for s in stars:
        groups.setdefault(find(s['id']), []).append(s)
    return [g for g in groups.values() if len(g) > 1]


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
    # 2. no star twice
    removed = []
    for sb in [s for s in stars if s['id'].startswith('simbad:')]:
        twin = next((g for g in stars if g['id'].startswith('gaia:') and sep_arcsec(sb, g) < DUP_ARCSEC
                     and sb.get('mag') is not None and g.get('mag') is not None and abs(sb['mag'] - g['mag']) < DUP_MAG), None)
        if twin:
            stars.remove(sb)
            removed.append({'name': sb['name'], 'id': sb['id'], 'same_as': twin['name'], 'same_as_id': twin['id'],
                            'arcsec': round(sep_arcsec(sb, twin), 2), 'mag': [sb['mag'], twin['mag']]})
    src = d['_source']
    if removed:
        src.setdefault('removed_duplicates', []).extend(removed)
        src['bright_added_from_simbad'] = [n for n in src['bright_added_from_simbad']
                                           if n not in {r['name'] for r in removed} and n not in {r['id'] for r in removed}]
    # 3. one distance per system: the brightest member's
    shared = 0
    groups = systems(stars)
    for g in groups:
        for m in g:                                     # idempotent: always start from each star's own value
            if 'parallax_own_mas' in m:
                m['parallax_mas'], m['parallax_err_mas'] = m['parallax_own_mas'], m.get('parallax_own_err_mas')
        top = min(g, key=lambda m: m['mag'] if m.get('mag') is not None else 99)
        for m in g:
            m['system'] = top['name']
            if m is top:
                continue
            m.setdefault('parallax_own_mas', m['parallax_mas']); m.setdefault('parallax_own_err_mas', m.get('parallax_err_mas'))
            m['parallax_mas'], m['parallax_err_mas'] = top['parallax_mas'], top.get('parallax_err_mas')
            m['parallax_note'] = (f"system of {len(g)} within {SYSTEM_ARCSEC:.0f} arcsec: takes its brightest member's parallax "
                                  f"({top['name']}, {top['source']}); operator rulings 2026-12-07 (Sirius) and 2026-12-08 (all)")
            shared += 1
    d['_source']['epoch_note'] = ('All positions are for J2016.0: Gaia\'s own, and the SIMBAD stars moved there from J2000.0 by '
                                  'their measured proper motions (tools/align-near-stars.py). Stars do not move in boundary-sky.')
    d['_source']['aligned_by'] = 'tools/align-near-stars.py'
    json.dump(d, open(FILE, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    d['_source']['systems_note'] = (f'{len(groups)} systems ({sum(len(g) for g in groups)} stars) within {SYSTEM_ARCSEC:.0f} arcsec; '
                                     'each member takes its brightest member\'s parallax (tools/align-near-stars.py)')
    print(f'RECORD: stars={len(stars)} simbad_rows={sum(1 for s in stars if s["id"].startswith("simbad:"))} moved_now={moved} '
          f'at_J2016={sum(1 for s in stars if s.get("epoch", "").startswith("J2016"))} removed_now={len(removed)} '
          f'systems={len(groups)} stars_in_systems={sum(len(g) for g in groups)} given_system_parallax={shared}')


if __name__ == '__main__':
    main()
