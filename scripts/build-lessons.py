#!/usr/bin/env python3
"""Builds the mini-lesson courses (public/lessons/<registry>.json) from the study-guide topics
(public/study-guides/<registry>/puzzle.json) and the question bank (src/data/<registry>/questions.json).

Each study-guide category becomes a module and each topic a lesson: 2-3 short reading cards,
"On the exam", "Exam traps", a pearl to remember, then a 3-question check picked from the bank
by key-term overlap (questions matching the module's topic score higher). Re-run after editing
either source: python3 scripts/build-lessons.py

A registry listed in PATHS is laid out as a study path: parts in the order they build on each
other, each ending in a checkpoint quiz of bank questions its lessons haven't used.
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

# Study paths. Within a body system: learn the vessels, then how blood flows, then find disease.
# (id, title, why it comes here, [(module id, step label, lesson order or None)])
PATHS = {
    'vascular': [
        ('doppler', 'Doppler basics', 'Every vascular test reads a Doppler signal, so start with how it works.', [
            ('vasc-physics', 'How Doppler works', None),
        ]),
        ('arteries', 'Arteries', 'Learn the vessels, then how blood moves through them. Disease makes sense after that.', [
            ('vasc-art-anatomy', 'Learn the vessels', None),
            ('vasc-hemo', 'How blood flows', ['vasc-energy-resistance', 'vasc-flow-patterns', 'vasc-resistance-beds',
                                             'vasc-waveform-phasicity', 'vasc-stenosis-flow', 'vasc-tardus-parvus']),
            ('vasc-art-disease', 'Tests and disease', None),
        ]),
        ('neck-brain', 'Neck and brain', 'The same flow rules, now in the arteries that feed the brain.', [
            ('vasc-cerebro', 'Vessels, tests and disease', None),
        ]),
        ('veins', 'Veins', 'Low pressure changes the rules: valves, muscle pumps and clots.', [
            ('vasc-ven-anatomy', 'Learn the vessels', None),
            ('vasc-ven-hemo', 'How blood flows', None),
            ('vasc-ven-disease', 'Tests and disease', None),
        ]),
        ('abdomen', 'Abdomen and dialysis', 'Puts arteries and veins together, so it comes after both.', [
            ('vasc-abdominal', 'Tests and disease', None),
        ]),
        ('review', 'Final review', 'The numbers and critical findings to know cold before exam day.', [
            ('vasc-quick-ref', 'Know the numbers', None),
        ]),
    ],
    # Physics builds in one line: the sound, the pulse, the probe, the picture, then motion and safety
    'spi': [
        ('sound', 'Sound', 'Everything in ultrasound is a sound wave, so start here.', [
            ('spi-sound', 'How sound works', None),
        ]),
        ('pulses', 'Pulses', 'Your probe sends short bursts, then listens. That is how it knows depth.', [
            ('spi-pulsed', 'How pulses work', None),
        ]),
        ('transducer', 'The transducer', 'Now see what makes the pulse, and what shapes the beam.', [
            ('spi-transducers', 'How the probe works', None),
        ]),
        ('image', 'The image', 'What the machine does with the echo, and which knob does what.', [
            ('spi-instrumentation', 'Make a better picture', None),
        ]),
        ('artifacts', 'What fools it', 'Once you know the rules, you can see when the picture breaks them.', [
            ('spi-artifacts', 'Spot the artifact', None),
        ]),
        ('doppler', 'Doppler', 'The same sound, now used to measure motion.', [
            ('spi-doppler', 'How Doppler works', None),
        ]),
        ('flow', 'Blood flow', 'What Doppler is measuring, and why blood speeds up or slows down.', [
            ('spi-hemodynamics', 'How blood flows', None),
        ]),
        ('safety', 'Safety and testing', 'Keep patients safe, and check that your machine tells the truth.', [
            ('spi-safety', 'Safe scanning', None),
        ]),
    ],
}
# Checkpoint questions chosen by hand, for registries whose bank categories are too broad to sort by.
# Where the bank is thin (SPI blood flow, artifacts, safety) some repeat a question from the lessons.
CHECKPOINTS = {
    'spi': {
        'sound': '''
            spi-mock23-104 spi-001 spi-010 spi-013 spi-2024-070 spi-mock23-019 spi-2024-010 spi-2024-044
            spi-x-035 spi-review-025 spi-review-022 spi-review-008 spi-review-079'''.split(),
        'pulses': '''
            spi-review-007 spi-x-034 spi-2024-062 spi-020 spi-2024-052 spi-mock23-023 spi-2024-055
            spi-2024-007 spi-review-077 spi-mock23-054 spi-mock23-077 spi-review-072 spi-2024-035
            spi-x-038'''.split(),
        'transducer': '''
            spi-002 spi-2024-038 spi-x-026 spi-x-027 spi-2024-071 spi-mock23-039b spi-2024-051 spi-x-029
            spi-mock23-038b spi-mock23-103 spi-mock23-014 spi-mock23-035 spi-mock23-041 spi-review-044
            spi-review-054 spi-review-063 spi-x-032 spi-012 spi-2024-053 spi-review-037'''.split(),
        'image': '''
            spi-mock23-058 spi-mock23-009 spi-mock23-010 spi-mock23-062 spi-mock23-086 spi-mock23-089
            spi-mock23-095 spi-mock23-096 spi-mock23-101 spi-review-039 spi-review-042 spi-review-052
            spi-review-019 spi-review-082 spi-x-002 spi-x-004 spi-x-005 spi-x-006 spi-x-012 spi-2024-060'''.split(),
        'artifacts': '''
            spi-2024-032 spi-018 spi-2024-057 spi-x-041 spi-mock23-034 spi-mock23-038 spi-mock23-080
            spi-mock23-083 spi-review-005 spi-review-036 spi-review-047 spi-2024-034 spi-2024-043
            spi-x-042 spi-art-007 spi-x-039'''.split(),
        'doppler': '''
            spi-009 spi-016 spi-017 spi-mock23-057 spi-2024-076 spi-2024-048 spi-review-066
            spi-review-023 spi-review-062 spi-review-070 spi-review-099 spi-x-015 spi-x-018
            spi-mock23-112 spi-2024-023 spi-2024-067 spi-2024-069 spi-review-006 spi-2024-020
            spi-mock23-098'''.split(),
        'flow': '''
            spi-x-020 spi-x-021 spi-x-023 spi-x-024 spi-x-025 spi-2024-077 spi-mock23-097 spi-review-046
            spi-mock23-052 spi-mock23-107 spi-mock23-113'''.split(),
        'safety': '''
            spi-mock23-004 spi-review-009 spi-x-045 spi-mock23-002 spi-mock23-018 spi-mock23-045
            spi-mock23-087 spi-review-028 spi-x-044 spi-x-046 spi-2024-037 spi-019 spi-2024-025
            spi-mock23-051 spi-2024-015 spi-review-029 spi-review-049 spi-mock23-094 spi-review-059
            spi-x-014'''.split(),
    },
}
CHECKPOINT_POOL = 20  # questions kept per part; each try draws CHECKPOINT_SIZE of them (src/lib/lessons.ts)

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


def lay_out_path(reg, modules, questions, qtext, used):
    """Reorder the modules into the registry's study path and pick each part's checkpoint pool."""
    by_id = {m['id']: m for m in modules}
    ordered, parts, taken = [], [], set()
    for pid, title, why, mods in PATHS[reg]:
        lessons, cats = [], set()
        for mid, step, order in mods:
            m = by_id.pop(mid)
            if order:
                pos = {l['id']: l for l in m['lessons']}
                assert set(order) == set(pos), f'{mid}: lesson order does not match'
                m['lessons'] = [pos[i] for i in order]
            m['step'] = step
            ordered.append(m)
            lessons += m['lessons']
            cats.update(CATEGORY_MAP.get(reg, {}).get(m['title'], [m['title']]))
        # Best matches for each lesson in turn, so the whole part is covered
        ranked = []
        for l in lessons:
            terms = {norm(k).strip() for k in l['keyTerms'] + [l['title']] if len(k) > 2}
            scored = []
            for q in questions:
                if q['id'] in used or q['id'] in taken or (cats and q['category'] not in cats):
                    continue
                hits = sum(1 for k in terms if k and f' {k} ' in f" {qtext[q['id']]} ")
                if hits:
                    scored.append((hits, q['id']))
            ranked.append([qid for _, qid in sorted(scored, key=lambda x: -x[0])])
        pool = []
        while len(pool) < CHECKPOINT_POOL and any(ranked):
            for r in ranked:
                while r and r[0] in pool:
                    r.pop(0)
                if r and len(pool) < CHECKPOINT_POOL:
                    pool.append(r.pop(0))
        if pid in CHECKPOINTS.get(reg, {}):
            pool = CHECKPOINTS[reg][pid]
            assert len(set(pool)) == len(pool) and set(pool) <= set(qtext), f'{reg} {pid}: bad checkpoint question'
        taken.update(pool)
        parts.append({'id': pid, 'title': title, 'why': why, 'modules': [m[0] for m in mods], 'quiz': pool})
    assert not by_id, f'{reg}: modules missing from the path: {list(by_id)}'
    return ordered, parts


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
    if reg in PATHS:
        course['modules'], course['parts'] = lay_out_path(reg, modules, questions, qtext, used)
    with open(f'{ROOT}/public/lessons/{reg}.json', 'w') as f:
        json.dump(course, f, ensure_ascii=False, separators=(',', ':'))
    n = sum(len(m['lessons']) for m in modules)
    short = sum(1 for m in modules for l in m['lessons'] if len(l['quiz']) < QUIZ_SIZE)
    mins = sum(l['minutes'] for m in modules for l in m['lessons'])
    print(f'{reg}: {len(modules)} modules, {n} lessons, ~{mins} min, lessons with <{QUIZ_SIZE} questions: {short}')


if __name__ == '__main__':
    for r in REGISTRIES:
        build(r)
