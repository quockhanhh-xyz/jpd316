"""Offline maintenance check. Never writes to the study data or bundled tables."""
import argparse
import csv
import gzip
import hashlib
import json
import unicodedata
import xml.etree.ElementTree as ET
from pathlib import Path

PIN = 'a2859dab8a5a10decce1ac185824683666783c9761474aa0c7ace934e3462a1b'
parser = argparse.ArgumentParser()
parser.add_argument('snapshot', type=Path, help='Local kanjidic2.xml.gz from EDRDG')
parser.add_argument('--compare', action='store_true', help='Compare a new dictionary against reviewed decisions')
args = parser.parse_args()
blob = args.snapshot.read_bytes()
digest = hashlib.sha256(blob).hexdigest()
if digest != PIN and not args.compare:
    parser.error('Snapshot differs from HV-01. Use --compare to review without updating the tables.')
root = ET.fromstring(gzip.decompress(blob))
entries = {t.findtext('literal'): t for t in root.findall('character')}
jis = {(v.get('cp_type'), v.text): char for char, t in entries.items()
       for v in t.findall('./codepoint/cp_value')}
issues = []
checked = 0
external = 0


def readings(entry, kind):
    path = ".//reading[@r_type='" + kind + "']"
    return list(dict.fromkeys(unicodedata.normalize('NFC', v.text) for v in entry.findall(path)
                              if kind == 'vietnam' or not v.get('r_status')))


with Path(__file__).with_name('glyphs.tsv').open(encoding='utf-8', newline='') as stream:
    for row in csv.DictReader(stream, delimiter='\t'):
        c, hv, source = row['glyph'], row['hv'], row['source']
        t = entries.get(c)
        if t is None:
            issues.append([c, 'missing character'])
            continue
        current = {
            'on': '、'.join(readings(t, 'ja_on')) or '-',
            'kun': '、'.join(readings(t, 'ja_kun')) or '-',
            'radical': t.findtext("./radical/rad_value[@rad_type='classical']"),
            'strokes': t.findtext('./misc/stroke_count'),
        }
        for name, text in current.items():
            if text != row[name]:
                issues.append([c, name])
        if not source.startswith('K'):
            external += 1
            continue
        checked += 1
        key = c
        if source.startswith('K:'):
            key = source[2:]
            variants = {jis.get((v.get('var_type'), v.text)) for v in t.findall('.//variant')}
            if key not in variants or key not in entries:
                issues.append([c, 'variant', key])
                continue
        if source == 'K-y':
            hv = hv.translate(str.maketrans('ýỷỹỳ', 'íỉĩì'))
        if hv not in [s.lower() for s in readings(entries[key], 'vietnam')]:
            issues.append([c, key, hv])
print(json.dumps({'snapshot': digest, 'metadata': {v.tag: v.text for v in root.find('header')},
                  'checkedReadings': checked, 'otherSources': external, 'differences': issues},
                 ensure_ascii=False, indent=2))
raise SystemExit(int(bool(issues)))
