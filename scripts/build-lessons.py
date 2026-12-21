#!/usr/bin/env python3
"""Builds the mini-lesson courses (public/lessons/<registry>.json) from the study-guide topics
(public/study-guides/<registry>/puzzle.json) and the question bank (src/data/<registry>/questions.json).

Each study-guide category becomes a module and each topic a lesson: 2-3 short reading cards,
"On the exam", "Exam traps", a pearl to remember, then a 3-question check picked from the bank
by key-term overlap (questions matching the module's topic score higher). Re-run after editing
either source: python3 scripts/build-lessons.py
"""
import json, re, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REGISTRIES = ['vascular', 'spi', 'abdomen', 'obgyn', 'cardiac', 'breast', 'pediatric', 'fetal-echo', 'msk']

# Study-guide categories whose names differ from the question bank's
CATEGORY_MAP = {
    'vascular': {
        'Arterial Disease and Physiologic Testing': ['Arterial Disease', 'Arterial Hemodynamics'],
        'Venous Testing and Disease': ['Venous Disease', 'Venous Hemodynamics', 'Venous Anatomy'],
        'Abdominal and Visceral Vascular': ['Clinical Applications', 'General & Other'],
        'Physics and Instrumentation': ['Physics & Instrumentation'],
        'Quick Reference and Critical Values': [],
    },
    'spi': {
        'Sound & Propagation': ['Ultrasound Physics'],
        'Pulsed Ultrasound': ['Ultrasound Physics', 'Transducers'],
        'Hemodynamics': ['Doppler'],
        'Bioeffects, Safety & QA': ['Bioeffects'],
    },
}

WORDS_PER_MIN = 180
QUIZ_SIZE = 3


def sentences(text):
    return [s.strip() for s in re.split(r'(?<=[.!?])\s+(?=[A-Z0-9(])', text.strip()) if s.strip()]


def chunk(text, target=430):
    """Split a passage into 2-3 readable cards on sentence boundaries."""
    out, cur = [], ''
    for s in sentences(text):
        if cur and len(cur) + len(s) > target:
            out.append(cur)
            cur = s
        else:
            cur = f'{cur} {s}'.strip()
    if cur:
        if out and len(cur) < 140:
            out[-1] = f'{out[-1]} {cur}'
        else:
            out.append(cur)
    return out


def norm(s):
    return re.sub(r'[^a-z0-9 ]+', ' ', s.lower())


def usable(q):
    return (q.get('type') != 'hotspot' and not q.get('imageUrl') and not q.get('image')
            and q.get('correctAnswer') and len(q.get('options') or []) >= 2 and q.get('explanation'))


def build(reg):
    guide = json.load(open(f'{ROOT}/public/study-guides/{reg}/puzzle.json'))
    bank = json.load(open(f'{ROOT}/src/data/{reg}/questions.json'))
    questions = [q for v in bank.values() if isinstance(v, list) for q in v if usable(q)]
    qtext = {q['id']: norm(q['question'] + ' ' + ' '.join(o['text'] for o in q['options']) + ' ' + (q.get('explanation') or '')) for q in questions}
    used = set()
    modules = []
    for cat in guide['categories']:
        qcats = CATEGORY_MAP.get(reg, {}).get(cat['title'], [cat['title']])
        lessons = []
        for t in cat['topics']:
            terms = [norm(k).strip() for k in t.get('keyTerms', []) + [t['title']] if len(k) > 2]
            scored = []
            for q in questions:
                txt = qtext[q['id']]
                hits = sum(1 for k in terms if k and f' {k} ' in f' {txt} ')
                if not hits:
                    continue
                score = hits * 2 + (3 if q['category'] in qcats else 0) - (5 if q['id'] in used else 0)
                scored.append((score, q['id']))
            scored.sort(key=lambda x: -x[0])
            quiz = [qid for _, qid in scored[:QUIZ_SIZE]]
            if len(quiz) < QUIZ_SIZE:  # top up from the module's own topic
                for q in questions:
                    if len(quiz) >= QUIZ_SIZE:
                        break
                    if q['category'] in qcats and q['id'] not in quiz and q['id'] not in used:
                        quiz.append(q['id'])
            used.update(quiz)
            cards = [{'kind': 'learn', 'text': c} for c in chunk(t['corePiece'])]
            if t.get('registryApplication'):
                cards.append({'kind': 'exam', 'text': t['registryApplication']})
            if t.get('whyLock'):
                cards.append({'kind': 'traps', 'text': t['whyLock']})
            words = sum(len(c['text'].split()) for c in cards)
            lessons.append({
                'id': t['id'],
                'title': t['title'],
                'hook': t.get('frontClue', ''),
                'minutes': max(2, round(words / WORDS_PER_MIN + len(quiz) * 0.5)),
                'cards': cards,
                'pearl': (t.get('checkpoint') or {}).get('pearl', ''),
                'think': (t.get('checkpoint') or {}).get('reflection', ''),
                'keyTerms': t.get('keyTerms', []),
                'quiz': quiz,
            })
        modules.append({'id': cat['id'], 'title': cat['title'], 'description': cat.get('description', ''), 'icon': cat.get('icon', ''), 'color': cat.get('color', 'blue'), 'lessons': lessons})
    course = {'registry': reg, 'modules': modules}
    with open(f'{ROOT}/public/lessons/{reg}.json', 'w') as f:
        json.dump(course, f, ensure_ascii=False, separators=(',', ':'))
    n = sum(len(m['lessons']) for m in modules)
    short = sum(1 for m in modules for l in m['lessons'] if len(l['quiz']) < QUIZ_SIZE)
    mins = sum(l['minutes'] for m in modules for l in m['lessons'])
    print(f'{reg}: {len(modules)} modules, {n} lessons, ~{mins} min, lessons with <{QUIZ_SIZE} questions: {short}')


if __name__ == '__main__':
    for r in REGISTRIES:
        build(r)
