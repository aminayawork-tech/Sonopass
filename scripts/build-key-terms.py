#!/usr/bin/env python3
"""Builds public/glossary/<registry>/key-terms.json for the Study Guide search.

Input: a JSON array of {term, aliases, definition, category} per registry (written from the registry's
mock exam and study questions), passed as <registry>=<path>. Each term is checked against the
registry's questions (src/data/<registry>/questions.json): terms that appear in no question, option,
explanation or hint are dropped, and the matching question IDs are stored. For vascular and SPI, the
older glossary (public/glossary/<registry>/terms.json) is merged in so terms like "Syncope" stay.

Usage: python3 scripts/build-key-terms.py vascular=/path/vascular.json spi=/path/spi.json ...
"""
import json, re, sys, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAT = {'anatomy': 'Anatomy', 'doppler': 'Doppler', 'pathology': 'Pathology', 'technique': 'Technique'}

def norm(s):
    return re.sub(r'[^a-z0-9]+', ' ', s.lower()).strip()

def questions(reg):
    d = json.load(open(os.path.join(ROOT, 'src/data', reg, 'questions.json')))
    out = []
    for qs in d.values():
        if isinstance(qs, list):
            for q in qs:
                text = ' '.join([q.get('question', ''), q.get('explanation', ''), q.get('hint', '')] + [o['text'] for o in q.get('options', [])])
                out.append((q['id'], ' ' + norm(text) + ' '))
    return out

def names(t):
    ns = [t['term']] + list(t.get('aliases') or [])
    m = re.match(r'^(.*?)\s*\((.*)\)\s*$', t['term'])
    if m:
        ns += [m.group(1), m.group(2)]
    return [norm(n) for n in ns if len(norm(n)) >= 2]

def build(reg, path):
    qs = questions(reg)
    terms = json.load(open(path))
    out, seen, dropped = [], set(), []
    for t in terms:
        if not t.get('term') or not t.get('definition'):
            continue
        ids = [qid for qid, text in qs if any(f' {n} ' in text for n in names(t))]
        key = norm(t['term'])
        if not ids:
            dropped.append(t['term']); continue
        if key in seen:
            continue
        seen.add(key)
        out.append({'term': t['term'].strip(), 'aliases': [a for a in (t.get('aliases') or []) if a.strip()],
                    'definition': t['definition'].strip(), 'category': t.get('category') or '', 'questionIds': ids})
    old_path = os.path.join(ROOT, 'public/glossary', reg, 'terms.json')
    merged = 0
    if os.path.exists(old_path):
        old = json.load(open(old_path))
        old = old if isinstance(old, list) else next(v for v in old.values() if isinstance(v, list))
        for t in old:
            key = norm(t['term'])
            if key in seen or not t.get('definition'):
                continue
            seen.add(key)
            ids = [qid for qid, text in qs if any(f' {n} ' in text for n in names(t))]
            out.append({'term': t['term'], 'aliases': [], 'definition': t['definition'],
                        'category': CAT.get(t.get('category', ''), (t.get('category') or '').title()), 'questionIds': ids})
            merged += 1
    out.sort(key=lambda t: t['term'].lower())
    dest = os.path.join(ROOT, 'public/glossary', reg)
    os.makedirs(dest, exist_ok=True)
    with open(os.path.join(dest, 'key-terms.json'), 'w') as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print(f'{reg}: {len(out)} terms ({merged} from the older glossary), dropped {len(dropped)} not found in questions' + (f': {dropped[:8]}' if dropped else ''))

for arg in sys.argv[1:]:
    reg, path = arg.split('=', 1)
    build(reg, path)
