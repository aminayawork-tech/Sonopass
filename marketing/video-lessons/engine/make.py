#!/usr/bin/env python3
"""Builds a narrated video lesson from a spec: specs/<id>.json -> out/<id>.mp4

  python3 marketing/video-lessons/engine/make.py vasc-carotid-protocol [--voice XrExE9yKIg1WjnnlVkGX]

Needs network access to api.elevenlabs.io with the key supplied by the environment (network
secret on the `xi-api-key` header). Segments are cached by text, so re-running only regenerates
segments whose narration changed. Output: 1280x720 H.264 + AAC, loudness-normalized.
"""
import hashlib, json, os, re, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
VOICE = 'XrExE9yKIg1WjnnlVkGX'  # Matilda
MODEL = 'eleven_multilingual_v2'
GAP = 0.8
WORK = os.environ.get('VIDEO_WORK', os.path.join(tempfile.gettempdir(), 'video-lessons'))


def sh(*a, **k):
    return subprocess.run(a, check=True, capture_output=True, text=True, **k).stdout


# In narration, {spoken|shown} says `spoken` (a phonetic respelling) while captions show `shown`
SAY_RE = re.compile(r'\{([^|}]*)\|([^}]*)\}')


def spoken(text):
    return SAY_RE.sub(r'\1', text)


def tts(text, prev, nxt, out):
    text, prev, nxt = spoken(text), prev and spoken(prev), nxt and spoken(nxt)
    body = {'text': text, 'model_id': MODEL,
            'voice_settings': {'stability': 0.5, 'similarity_boost': 0.75, 'style': 0.05, 'use_speaker_boost': True, 'speed': 1.0}}
    if prev: body['previous_text'] = prev
    if nxt: body['next_text'] = nxt
    bf = out + '.json'
    json.dump(body, open(bf, 'w'))
    code = sh('curl', '-s', '-m', '180', '-X', 'POST', f'https://api.elevenlabs.io/v1/text-to-speech/{VOICE}?output_format=mp3_44100_128',
              '-H', 'Content-Type: application/json', '--data-binary', '@' + bf, '-o', out, '-w', '%{http_code}')
    if code != '200':
        raise SystemExit(f'ElevenLabs returned {code}: {open(out, errors="ignore").read()[:300]}')


def dur(f):
    return float(sh('ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f))


def main(lesson_id):
    spec_path = os.path.join(ROOT, 'specs', f'{lesson_id}.json')
    spec = json.load(open(spec_path))
    work = os.path.join(WORK, lesson_id)
    os.makedirs(work, exist_ok=True)
    says = [s['say'] for s in spec['segments']]
    wavs, durs = [], []
    for i, text in enumerate(says):
        h = hashlib.sha1(f'{VOICE}|{MODEL}|{text}'.encode()).hexdigest()[:12]
        mp3 = os.path.join(work, f'seg{i}-{h}.mp3')
        if not os.path.exists(mp3):
            tts(text, says[i - 1] if i else None, says[i + 1] if i + 1 < len(says) else None, mp3)
        wav = os.path.join(work, f'seg{i}.wav')
        sh('ffmpeg', '-y', '-loglevel', 'error', '-i', mp3, '-ar', '44100', '-ac', '1', wav)
        wavs.append(wav)
        durs.append(round(dur(wav) + GAP, 3))
    gap = os.path.join(work, 'gap.wav')
    sh('ffmpeg', '-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', str(GAP), gap)
    lst = os.path.join(work, 'list.txt')
    open(lst, 'w').write(''.join(f"file '{w}'\nfile '{gap}'\n" for w in wavs))
    voice = os.path.join(work, 'voice.wav')
    sh('ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', lst, voice)
    out_dir = os.path.join(ROOT, 'out')
    os.makedirs(out_dir, exist_ok=True)
    out = os.path.join(out_dir, f'{lesson_id}.mp4')
    # Frames stream from the renderer straight into ffmpeg (no frames on disk)
    render = subprocess.Popen(['node', os.path.join(HERE, 'render.js'), spec_path, '-', json.dumps(durs)], stdout=subprocess.PIPE)
    enc = subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '24', '-c:v', 'mjpeg', '-i', '-', '-i', voice,
       '-filter_complex', '[0:v]scale=1280:720:flags=lanczos[v];[1:a]adelay=300|300,apad,loudnorm=I=-16:TP=-1.5:LRA=11[a]',
       '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-pix_fmt', 'yuv420p',
       '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-shortest', '-movflags', '+faststart', out], stdin=render.stdout, capture_output=False)
    render.stdout.close()
    rc = render.wait()
    # ffmpeg can exit non-zero after writing a complete file (audio padding at the end); trust a
    # file that decodes and is as long as the narration, otherwise fail
    try:
        got = dur(out)
    except Exception:
        got = 0
    expected = sum(durs)
    if rc != 0 or got < expected - 1:
        raise SystemExit(f'render/encode failed for {lesson_id} (got {got:.1f}s, expected ~{expected:.1f}s)')
    json.dump(durs, open(os.path.join(out_dir, f'{lesson_id}.durs.json'), 'w'))
    for f in os.listdir(work):  # keep the cached MP3s, drop the large intermediate WAVs
        if f.endswith('.wav'):
            os.remove(os.path.join(work, f))
    print(lesson_id, f'{dur(out):.1f}s', f'{os.path.getsize(out) / 1e6:.1f} MB', sum(len(s) for s in says), 'characters')


if __name__ == '__main__':
    failed = []
    for a in sys.argv[1:]:
        try:
            main(a)
        except SystemExit as e:
            print(e)
            failed.append(a)
    if failed:
        print('FAILED:', ' '.join(failed))
