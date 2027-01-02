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
    # Organ by organ, in the order of a full abdominal exam, then the small parts and patient care
    'abdomen': [
        ('liver', 'Liver', 'The biggest organ, and your window to the rest. Start here.', [
            ('ab-liver', 'Learn it, then find disease', None),
        ]),
        ('gallbladder', 'Gallbladder and ducts', 'It hangs under the liver and drains it, so it comes next.', [
            ('ab-biliary-system', 'Learn it, then find disease', None),
        ]),
        ('pancreas', 'Pancreas', 'The bile duct runs right through its head. One often blocks the other.', [
            ('ab-pancreas', 'Learn it, then find disease', None),
        ]),
        ('spleen', 'Spleen', 'The tail of the pancreas points to it. A big one often starts with the liver.', [
            ('ab-spleen', 'Learn it, then find disease', None),
        ]),
        ('kidneys', 'Kidneys and bladder', 'Compare them to the liver and spleen, which you now know.', [
            ('ab-urinary-tract-adrenals', 'Learn it, then find disease', None),
        ]),
        ('vessels', 'Big vessels', 'The aorta and IVC feed and drain every organ so far.', [
            ('ab-abdominal-vasculature-retroperitoneum', 'Learn it, then find disease', None),
        ]),
        ('bowel', 'Bowel and belly wall', 'What fills the space around the organs, and what holds it in.', [
            ('ab-gi-tract-peritoneum-abdominal-wall', 'Learn it, then find disease', None),
        ]),
        ('small-parts', 'Small parts', 'Thyroid, neck, scrotum and prostate. They are on this exam too.', [
            ('ab-superficial-structures', 'Learn it, then find disease', None),
        ]),
        ('patient-care', 'Patient care', 'Prep, needles, measuring, and what to do in an emergency.', [
            ('ab-patient-care-procedures-contrast', 'Do it safely', None),
        ]),
    ],
    # The normal breast and how to scan it, then what you find, how it is graded, and what happens next
    'breast': [
        ('anatomy', 'Anatomy', 'You have to know normal before you can spot what is not. Start here.', [
            ('br-anatomy-physiology', 'Learn the breast', None),
        ]),
        ('scanning', 'Scanning', 'Now find your way around it, label it right, and set the machine.', [
            ('br-scanning-technique-instrumentation', 'Get a good picture', None),
        ]),
        ('benign', 'Harmless findings', 'Most lumps are harmless. Learn how those look first.', [
            ('br-benign-breast-disease', 'Know the harmless ones', None),
        ]),
        ('cancer', 'Cancer', 'Next to the harmless ones, the worrying signs stand out.', [
            ('br-malignant-breast-disease', 'Know the warning signs', None),
        ]),
        ('bi-rads', 'BI-RADS', 'Now put it all in the words and numbers every report uses.', [
            ('br-bi-rads-correlation', 'Describe it, then grade it', None),
        ]),
        ('armpit-implants', 'Armpit and implants', 'The nodes tell you if cancer has spread. Implants have their own rules.', [
            ('br-axilla-lymph-nodes-implants', 'Nodes, then implants', None),
        ]),
        ('procedures', 'Procedures', 'What happens after a worrying finding, and your part in it.', [
            ('br-interventional-procedures-patient-care', 'Do it safely', None),
        ]),
    ],
    # Know the heart and measure it, then valves, muscle, arteries, what surrounds it, and the tools
    'cardiac': [
        ('heart-basics', 'Heart basics', 'Know the rooms, the doors and the views first. Everything else builds on them.', [
            ('ae-anatomy-physiology', 'Learn the heart', None),
        ]),
        ('measuring', 'Measuring the heart', 'How big is it, how well does it pump, and what are the pressures?', [
            ('ae-measurements-hemodynamics', 'Get the numbers', None),
        ]),
        ('tight-valves', 'Tight valves', 'Now use those numbers on valves that will not open.', [
            ('ae-valvular-stenosis', 'Grade a tight valve', None),
        ]),
        ('leaking-valves', 'Leaking valves', 'Then valves that will not close, and the man-made ones.', [
            ('ae-valvular-regurgitation-prosthetic-valves', 'Grade a leak', None),
        ]),
        ('heart-muscle', 'Heart muscle', 'Too big, too thick or too stiff. Each one has its own look.', [
            ('ae-cardiomyopathies-ventricular-function', 'Know the muscle', None),
        ]),
        ('blocked-arteries', 'Blocked arteries', 'When an artery closes, the wall it feeds stops moving.', [
            ('ae-coronary-artery-disease', 'Match the wall to the artery', None),
        ]),
        ('fluid-lumps', 'Fluid and lumps', 'Fluid around the heart, lumps inside it, and what only looks like one.', [
            ('ae-pericardial-disease-masses', 'Real or not, and how bad', None),
        ]),
        ('holes-aorta', 'Holes and the aorta', 'Hearts that were built differently, and the big pipe that leaves them.', [
            ('ae-adult-congenital-aortic-disease', 'Follow the blood', None),
        ]),
        ('machine-tee', 'The machine and TEE', 'Last, the tools: Doppler, bubbles, and looking from behind.', [
            ('ae-instrumentation-tee-contrast', 'Pick the right tool', None),
        ]),
    ],
}
# Checkpoint questions chosen by hand, for registries whose bank categories are too broad to sort by.
# Where the bank is thin (SPI blood flow, artifacts, safety) some repeat a question from the lessons.
CHECKPOINTS = {
    'cardiac': {
        'heart-basics': '''
            ae-m1-010 ae-m1-013 ae-m1-014 ae-m1-015 ae-m2-035 ae-m2-017 ae-m2-003 ae-m2-020
            ae-m2-071 ae-m2-107 ae-m2-143 ae-m2-146 ae-x-001 ae-x-003 ae-m2-061 ae-m2-074
            ae-m2-063 ae-m2-038 ae-x-004 ae-m2-033'''.split(),
        'measuring': '''
            ae-m1-020 ae-m1-025 ae-m1-029 ae-m1-031 ae-m2-016 ae-m2-025 ae-m2-036 ae-m2-070
            ae-m2-073 ae-m2-076 ae-m2-095 ae-m2-112 ae-m2-129 ae-m2-133 ae-m2-141 ae-x-005
            ae-x-006 ae-x-007 ae-x-009 ae-m2-013'''.split(),
        'tight-valves': '''
            ae-m1-036 ae-m1-037 ae-m1-043 ae-m1-044 ae-m1-046 ae-m1-050 ae-m1-051 ae-m2-037
            ae-m2-042 ae-m2-045 ae-m2-047 ae-m2-050 ae-m2-051 ae-m2-072 ae-m2-078 ae-m2-085
            ae-m2-097 ae-m2-099 ae-m2-117 ae-m2-120'''.split(),
        'leaking-valves': '''
            ae-m1-065 ae-m1-067 ae-m2-002 ae-m2-043 ae-m2-056 ae-m2-058 ae-m2-066 ae-m2-096
            ae-m2-100 ae-m2-102 ae-m2-123 ae-m2-125 ae-m2-126 ae-m2-130 ae-m2-134 ae-m2-150
            ae-x-016 ae-x-017 ae-x-018 ae-x-019'''.split(),
        'heart-muscle': '''
            ae-m1-071 ae-m1-074 ae-m1-075 ae-m1-078 ae-m1-081 ae-m1-084 ae-m1-085 ae-m2-004
            ae-m2-009 ae-m2-024 ae-m2-031 ae-m2-077 ae-m2-079 ae-m2-119 ae-m2-127 ae-m2-131
            ae-m2-132 ae-x-020 ae-x-022 ae-x-023'''.split(),
        'blocked-arteries': '''
            ae-m1-096 ae-m1-100 ae-m1-101 ae-m1-102 ae-m2-005 ae-m2-006 ae-m2-007 ae-m2-014
            ae-m2-021 ae-m2-046 ae-m2-075 ae-m2-091 ae-m2-092 ae-m2-104 ae-m2-113 ae-m2-139
            ae-m2-144 ae-x-025 ae-x-026 ae-x-028'''.split(),
        'fluid-lumps': '''
            ae-m1-116 ae-m1-118 ae-m2-012 ae-m2-026 ae-m2-028 ae-m2-034 ae-m2-044 ae-m2-055
            ae-m2-067 ae-m2-084 ae-m2-087 ae-m2-098 ae-m2-105 ae-m2-137 ae-x-029 ae-x-030
            ae-x-031 ae-x-032'''.split(),
        'holes-aorta': '''
            ae-m1-121 ae-m1-134 ae-m2-018 ae-m2-019 ae-m2-023 ae-m2-027 ae-m2-039 ae-m2-041
            ae-m2-088 ae-m2-090 ae-m2-106 ae-m2-121 ae-m2-135 ae-x-033 ae-x-034 ae-x-035'''.split(),
        'machine-tee': '''
            ae-m1-138 ae-m1-147 ae-m1-150 ae-m2-029 ae-m2-053 ae-m2-054 ae-m2-057 ae-m2-060
            ae-m2-064 ae-m2-082 ae-m2-083 ae-m2-089 ae-m2-101 ae-m2-103 ae-m2-114 ae-m2-115
            ae-m2-122 ae-x-037 ae-x-038 ae-x-039'''.split(),
    },
    'breast': {
        'anatomy': '''
            br-m1-008 br-m1-043 br-m1-057 br-m1-078 br-m1-113 br-m1-120 br-m1-127 br-m1-134
            br-m1-141 br-m1-064 br-m1-092 br-x-003 br-m2-066 br-m2-088 br-m2-103 br-m2-114
            br-m2-140 br-m2-050 br-m2-135'''.split(),
        'scanning': '''
            br-m1-009 br-m1-051 br-m1-072 br-m1-114 br-m1-121 br-m1-128 br-m1-100 br-m2-018
            br-m2-029 br-m2-034 br-m2-040 br-m2-101 br-m2-111 br-m2-120 br-m2-122 br-m2-145
            br-m2-150 br-m2-087 br-x-012'''.split(),
        'benign': '''
            br-m1-038 br-m1-045 br-m1-087 br-m1-115 br-m1-136 br-m1-143 br-m2-105 br-m2-063
            br-m2-072 br-m2-100 br-m2-102 br-m2-131 br-m2-138 br-m2-142 br-m2-052'''.split(),
        'cancer': '''
            br-m1-018 br-m1-060 br-m1-067 br-m1-081 br-m1-109 br-m1-130 br-m1-137 br-m1-144
            br-m1-116 br-m2-035 br-m2-054 br-m2-073 br-m2-086 br-m2-092 br-m2-095 br-m2-110
            br-m2-116 br-m2-125 br-x-020 br-x-024'''.split(),
        'bi-rads': '''
            br-m1-019 br-m1-026 br-m1-040 br-m1-068 br-m1-089 br-m1-096 br-m1-138 br-m1-145
            br-x-026 br-x-028 br-m2-007 br-m2-021 br-m2-022 br-m2-026 br-m2-045 br-m2-056
            br-m1-075 br-m2-090 br-m2-112 br-m2-144'''.split(),
        'armpit-implants': '''
            br-m1-020 br-m1-027 br-m1-041 br-m1-048 br-m1-090 br-m1-104 br-m1-111 br-m1-118
            br-m1-125 br-m1-139 br-m1-146 br-x-032 br-x-033 br-m2-028 br-m2-062 br-m2-096
            br-m2-108 br-m2-117'''.split(),
        'procedures': '''
            br-m1-035 br-m1-070 br-m1-112 br-m1-126 br-x-037 br-x-038 br-x-040 br-m2-009
            br-m2-010 br-m2-016 br-m2-024 br-m2-033 br-m2-059 br-m2-068 br-m2-069 br-m2-091
            br-m2-094 br-m2-106 br-m2-113 br-m1-133'''.split(),
    },
    'abdomen': {
        'liver': '''
            ab-m1-001 ab-m1-004 ab-m1-006 ab-m2-017 ab-m1-011 ab-m2-016 ab-m1-012 ab-m1-015 ab-m2-003
            ab-x-005 ab-m2-004 ab-m2-006 ab-m2-009 ab-m2-010 ab-m2-011 ab-x-001 ab-x-004'''.split(),
        'gallbladder': '''
            ab-m1-019 ab-m2-018 ab-m1-030 ab-m2-027 ab-x-010 ab-m2-019 ab-m2-022 ab-m2-026 ab-m2-029
            ab-x-006 ab-m2-034 ab-m1-031 ab-m2-028 ab-x-007 ab-m2-025 ab-m2-023 ab-m2-033 ab-m2-031
            ab-m2-032 ab-x-008'''.split(),
        'pancreas': '''
            ab-m1-035 ab-m1-037 ab-m1-038 ab-m1-039 ab-m1-040 ab-m1-046 ab-m2-040 ab-m2-044 ab-m2-045
            ab-m2-048 ab-m2-051 ab-x-011 ab-x-014 ab-m2-039 ab-m2-047 ab-m1-041 ab-m2-038 ab-m2-042
            ab-m2-049 ab-x-013'''.split(),
        'spleen': '''
            ab-m1-051 ab-m1-052 ab-m1-058 ab-m1-059 ab-m1-060 ab-m1-061 ab-m1-062 ab-m1-065 ab-x-016
            ab-x-018 ab-m2-053 ab-m2-055 ab-m2-058 ab-m2-059 ab-m2-063 ab-m2-065 ab-m2-062 ab-m2-067
            ab-x-017 ab-m1-063'''.split(),
        'kidneys': '''
            ab-m1-070 ab-m1-072 ab-m1-082 ab-x-019 ab-m2-069 ab-m2-076 ab-m2-078 ab-m2-082 ab-m2-084
            ab-m2-083 ab-m2-079 ab-x-022 ab-m2-085'''.split(),
        'vessels': '''
            ab-m1-085 ab-m1-089 ab-m1-090 ab-m1-092 ab-m1-096 ab-x-024 ab-x-025 ab-x-026 ab-m2-089
            ab-m2-090 ab-m2-091 ab-m2-094 ab-m2-095 ab-m2-097 ab-m2-098 ab-m2-102'''.split(),
        'bowel': '''
            ab-m1-108 ab-m1-114 ab-m1-115 ab-m1-116 ab-x-029 ab-x-030 ab-x-031 ab-x-032 ab-m2-105
            ab-m2-108 ab-m2-109 ab-m2-110 ab-m2-111 ab-m2-112 ab-m2-115 ab-m2-116 ab-m2-117'''.split(),
        'small-parts': '''
            ab-m1-117 ab-m1-120 ab-m1-121 ab-m1-126 ab-m1-128 ab-m1-132 ab-x-034 ab-x-036 ab-m2-120
            ab-m2-121 ab-m2-122 ab-m2-123 ab-m2-124 ab-m2-125 ab-m2-126 ab-m2-128 ab-m2-130 ab-m2-133
            ab-x-033 ab-x-035'''.split(),
        'patient-care': '''
            ab-m1-134 ab-m1-137 ab-m1-138 ab-m1-140 ab-m1-141 ab-m1-142 ab-m1-143 ab-m1-144 ab-m1-146
            ab-m1-148 ab-m1-150 ab-x-038 ab-x-040 ab-m2-135 ab-m2-136 ab-m2-139 ab-m2-141 ab-m2-145
            ab-m2-148 ab-m2-150'''.split(),
    },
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
# Lesson quizzes chosen by hand, where matching by key term picked a question from another lesson
LESSON_QUIZ = {
    'ae-cardiac-chambers-valves': ['ae-m1-002', 'ae-m1-003', 'ae-m1-007'],
    'ae-coronary-artery-anatomy': ['ae-m1-001', 'ae-m2-069', 'ae-m1-012'],
    'ae-cardiac-cycle-ecg-timing': ['ae-m1-005', 'ae-m1-016', 'ae-m1-004'],
    'ae-normal-intracardiac-pressures': ['ae-m1-006', 'ae-m1-017', 'ae-x-002'],
    'ae-standard-tte-views-windows': ['ae-m1-008', 'ae-m1-009', 'ae-m1-011'],
    'ae-lv-size-ejection-fraction': ['ae-m1-024', 'ae-m1-026', 'ae-m1-033'],
    'ae-stroke-volume-cardiac-output': ['ae-m1-021', 'ae-m1-022', 'ae-m2-094'],
    'ae-bernoulli-equation-rvsp': ['ae-m1-018', 'ae-m1-019', 'ae-m2-065'],
    'ae-continuity-equation-pisa': ['ae-m1-023', 'ae-m1-027', 'ae-x-015'],
    'ae-diastolic-function': ['ae-m1-028', 'ae-m1-030', 'ae-m1-032'],
    'ae-aortic-stenosis-grading': ['ae-m1-035', 'ae-x-011', 'ae-x-010'],
    'ae-bicuspid-aortic-valve': ['ae-m1-038', 'ae-m1-039', 'ae-m2-136'],
    'ae-mitral-stenosis': ['ae-m1-040', 'ae-m1-042', 'ae-m1-041'],
    'ae-rheumatic-heart-disease': ['ae-m2-010', 'ae-m2-022', 'ae-m1-045'],
    'ae-pulmonic-tricuspid-stenosis': ['ae-m1-047', 'ae-m1-048', 'ae-m1-049'],
    'ae-mitral-regurgitation': ['ae-m1-052', 'ae-m1-057', 'ae-m1-056'],
    'ae-aortic-regurgitation': ['ae-m1-053', 'ae-m1-054', 'ae-m1-055'],
    'ae-tricuspid-pulmonic-regurgitation': ['ae-m1-058', 'ae-m1-068', 'ae-m2-032'],
    'ae-mitral-valve-prolapse': ['ae-m2-118', 'ae-m1-059', 'ae-m1-060'],
    'ae-infective-endocarditis': ['ae-m1-061', 'ae-m1-062', 'ae-m2-145'],
    'ae-prosthetic-valves': ['ae-m1-063', 'ae-m1-064', 'ae-m1-066'],
    'ae-dilated-cardiomyopathy-heart-failure': ['ae-m1-069', 'ae-m2-030', 'ae-m2-128'],
    'ae-hypertrophic-cardiomyopathy': ['ae-m1-070', 'ae-m1-072', 'ae-m1-073'],
    'ae-restrictive-cardiomyopathy-amyloidosis': ['ae-m1-076', 'ae-m1-077', 'ae-m2-068'],
    'ae-takotsubo-cardiomyopathy': ['ae-m1-079', 'ae-m2-049', 'ae-m2-108'],
    'ae-rv-function-pulmonary-hypertension': ['ae-m1-080', 'ae-m1-082', 'ae-m1-083'],
    'ae-17-segment-model-wall-motion-scoring': ['ae-m1-086', 'ae-m1-087', 'ae-m1-088'],
    'ae-coronary-territories': ['ae-m1-089', 'ae-m1-090', 'ae-m1-091'],
    'ae-mechanical-complications-of-mi': ['ae-m2-148', 'ae-m1-094', 'ae-m1-095'],
    'ae-lv-aneurysm-vs-pseudoaneurysm': ['ae-m1-092', 'ae-m1-093', 'ae-m2-015'],
    'ae-stress-echocardiography': ['ae-m1-097', 'ae-m1-098', 'ae-m1-099'],
    'ae-pericardial-vs-pleural-effusion': ['ae-m1-103', 'ae-m1-109', 'ae-m2-140'],
    'ae-cardiac-tamponade': ['ae-m1-104', 'ae-m1-105', 'ae-m1-106'],
    'ae-constrictive-pericarditis': ['ae-m2-124', 'ae-m1-107', 'ae-m1-108'],
    'ae-cardiac-myxoma': ['ae-m1-110', 'ae-m2-011', 'ae-m1-111'],
    'ae-thrombus-metastatic-tumors': ['ae-m1-115', 'ae-m1-112', 'ae-m2-059'],
    'ae-normal-variants-pseudomasses': ['ae-m1-113', 'ae-m1-114', 'ae-m1-117'],
    'ae-atrial-septal-defects': ['ae-m1-119', 'ae-m1-123', 'ae-m1-120'],
    'ae-vsd-pda': ['ae-m1-122', 'ae-m1-124', 'ae-m2-111'],
    'ae-coarctation-of-the-aorta': ['ae-m1-125', 'ae-m2-080', 'ae-x-036'],
    'ae-ebstein-anomaly': ['ae-m2-086', 'ae-m1-126', 'ae-m1-127'],
    'ae-repaired-tetralogy-of-fallot': ['ae-m1-128', 'ae-m1-129', 'ae-m2-147'],
    'ae-marfan-syndrome-aortic-root-dilation': ['ae-m1-130', 'ae-m1-131', 'ae-m2-109'],
    'ae-aortic-dissection': ['ae-m1-132', 'ae-m2-062', 'ae-m1-133'],
    'ae-doppler-modes-in-echo': ['ae-m1-135', 'ae-m1-136', 'ae-m1-137'],
    'ae-m-mode-tissue-doppler': ['ae-m1-139', 'ae-m1-140', 'ae-m2-048'],
    'ae-harmonics-artifacts-alara': ['ae-m1-148', 'ae-m1-149', 'ae-m1-141'],
    'ae-contrast-agitated-saline': ['ae-m1-142', 'ae-m1-143', 'ae-m1-144'],
    'ae-tee-indications-views': ['ae-m1-145', 'ae-m1-146', 'ae-x-040'],
    'br-cooper-ligaments': ['br-m1-015', 'br-m2-071', 'br-m1-107'],
    'br-terminal-ductal-lobular-unit': ['br-m1-022', 'br-m1-029', 'br-m2-003'],
    'br-lymphatic-drainage': ['br-m1-036', 'br-m2-047', 'br-m1-148'],
    'br-physiologic-changes-across-life': ['br-m1-099', 'br-m2-078', 'br-m1-071'],
    'br-normal-variants-and-mimics': ['br-m1-085', 'br-m2-128', 'br-x-004'],
    'br-patient-positioning': ['br-m1-002', 'br-m2-070', 'br-x-010'],
    'br-clock-face-labeling': ['br-m1-023', 'br-m2-057', 'br-m1-016'],
    'br-radial-and-antiradial-scanning': ['br-m1-030', 'br-m2-058', 'br-m1-135'],
    'br-transducer-and-focal-zone-optimization': ['br-m1-037', 'br-m1-044', 'br-x-011'],
    'br-spatial-compounding-and-harmonics': ['br-m1-058', 'br-m1-065', 'br-m2-037'],
    'br-breast-elastography': ['br-m1-079', 'br-m1-086', 'br-m1-093'],
    'br-breast-doppler-settings': ['br-m2-124', 'br-m1-142', 'br-m1-149'],
    'br-simple-cyst': ['br-m1-003', 'br-m2-030', 'br-x-009'],
    'br-complicated-and-complex-cystic-masses': ['br-m1-017', 'br-m1-010', 'br-m1-082'],
    'br-fibroadenoma': ['br-m1-024', 'br-m1-031', 'br-m2-130'],
    'br-fibrocystic-change': ['br-m1-129', 'br-m2-064', 'br-x-014'],
    'br-mastitis-abscess-and-galactocele': ['br-m1-066', 'br-m2-036', 'br-m1-080'],
    'br-fat-necrosis-and-lipoma': ['br-m1-094', 'br-m2-097', 'br-m1-101'],
    'br-suspicious-sonographic-features': ['br-m1-011', 'br-m1-032', 'br-m1-025'],
    'br-invasive-ductal-carcinoma': ['br-m1-004', 'br-m2-115', 'br-m1-123'],
    'br-invasive-lobular-carcinoma': ['br-m1-039', 'br-m2-098', 'br-m2-020'],
    'br-ductal-carcinoma-in-situ': ['br-m1-046', 'br-m1-102', 'br-m2-084'],
    'br-staging-basics': ['br-m1-095', 'br-m1-088', 'br-m2-089'],
    'br-bi-rads-mass-descriptors': ['br-m1-047', 'br-m1-054', 'br-m1-061'],
    'br-associated-features-and-special-cases': ['br-m2-118', 'br-m2-019', 'br-x-027'],
    'br-bi-rads-assessment-categories': ['br-m1-005', 'br-m1-033', 'br-x-030'],
    'br-mammographic-correlation': ['br-m2-049', 'br-m1-103', 'br-m1-110'],
    'br-mri-correlation-and-second-look-ultrasound': ['br-m1-117', 'br-m2-017', 'br-m1-076'],
    'br-reporting-and-follow-up': ['br-m1-012', 'br-x-029', 'br-m2-042'],
    'br-axillary-levels': ['br-m1-034', 'br-m2-025', 'br-m2-032'],
    'br-breast-implant-types': ['br-m1-055', 'br-m2-008', 'br-m1-097'],
    'br-intracapsular-rupture': ['br-m1-062', 'br-m2-015', 'br-m1-083'],
    'br-core-and-vacuum-assisted-biopsy': ['br-m1-014', 'br-m1-021', 'br-m1-007'],
    'br-fine-needle-aspiration': ['br-m1-028', 'br-m1-140', 'br-m2-082'],
    'br-cyst-aspiration': ['br-m1-077', 'br-m1-084', 'br-m2-074'],
    'br-clip-and-marker-placement': ['br-m1-049', 'br-m1-056', 'br-m2-075'],
    'br-informed-consent-and-communication': ['br-m1-098', 'br-m2-012', 'br-m2-104'],
    'ab-diffuse-liver-disease': ['ab-m1-007', 'ab-m1-005', 'ab-m2-012'],
    'ab-malignant-liver-lesions': ['ab-m1-014', 'ab-m2-007', 'ab-m1-013'],
    'ab-gallstones-and-sludge': ['ab-x-009', 'ab-m1-028', 'ab-m1-018'],
    'ab-chronic-pancreatitis-and-pseudocyst': ['ab-m1-042', 'ab-m1-043', 'ab-m2-037'],
    'ab-splenic-infarct-and-trauma': ['ab-m1-055', 'ab-m1-056', 'ab-m2-057'],
    'ab-focal-splenic-lesions': ['ab-m2-061', 'ab-m2-054', 'ab-m1-057'],
    'ab-prostate-basics': ['ab-m1-133', 'ab-m2-134', 'ab-x-020'],
    'ab-critical-findings-communication': ['ab-m1-147', 'ab-x-037', 'ab-x-039'],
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
            quiz = LESSON_QUIZ.get(t['id'], quiz)
            assert set(quiz) <= set(qtext), f"{t['id']}: bad quiz question"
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
