#!/usr/bin/env python3
"""Cuts a demo to its voiceover. Usage: build_vo.py <rec.webm> <voice.mp3> <cap prefix> <out.mp4> <segments json> <ranges json>
segments: 7 [start,end] lines in the mp3. ranges: 6 raw [a,b] screen ranges (home, hint, answer, search, questions, mock)."""
import json, subprocess, sys
rec, voice, cap, out, segs, ranges = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], json.loads(sys.argv[5]), json.loads(sys.argv[6])
D = sys.argv[0].rsplit('/', 1)[0]
LEAD, GAP, PRE, TAIL = 0.25, 0.5, 0.15, 0.7
starts = []; t = LEAD
for a, b in segs:
    starts.append(t); t += (b - a) + GAP
end_total = starts[6] + (segs[6][1] - segs[6][0]) + TAIL
bounds = [0] + [s - PRE for s in starts[1:7]]          # scene i runs bounds[i]..bounds[i+1]; end card from bounds[6]
dur = [round(bounds[i + 1] - bounds[i], 3) for i in range(6)]
end_len = round(end_total - bounds[6], 3)
# 1. video: each raw range fitted to its scene length
parts = ''.join(f"[0:v]trim={a}:{b},setpts=(PTS-STARTPTS)/{round((b - a) / d, 4)}[s{i}];" for i, ((a, b), d) in enumerate(zip(ranges, dur)))
app = out.replace('.mp4', '-app.mp4')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', rec, '-filter_complex', parts + ''.join(f'[s{i}]' for i in range(6)) + 'concat=n=6:v=1:a=0,fps=30,scale=690:1493:flags=lanczos,format=rgb24[out]', '-map', '[out]', '-c:v', 'libx264', '-crf', '14', '-preset', 'slow', '-pix_fmt', 'yuv444p', app], check=True)
silent = out.replace('.mp4', '-silent.mp4')
subprocess.run([f'{D}/compose.sh', app, cap] + [str(round(x, 3)) for x in bounds[1:6]] + [silent, str(end_len)], check=True)
# 2. audio: each line placed at its start
f = ''.join(f"[0:a]atrim={a}:{min(b + 0.08, segs[i + 1][0] if i < 6 else b + 0.08)},asetpts=PTS-STARTPTS,adelay={int(s * 1000)}|{int(s * 1000)}[a{i}];" for i, ((a, b), s) in enumerate(zip(segs, starts)))
total = round(bounds[6] + end_len, 3)
wav = out.replace('.mp4', '.wav')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', voice, '-filter_complex', f + ''.join(f'[a{i}]' for i in range(7)) + f'amix=inputs=7:normalize=0,apad,atrim=0:{total},loudnorm=I=-14:TP=-1.5:LRA=11,aresample=44100[a]', '-map', '[a]', '-c:a', 'pcm_s16le', wav], check=True)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', silent, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ac', '2', '-shortest', '-movflags', '+faststart', out], check=True)
print('scenes', dur, 'end card', end_len, 'total', total, 'line starts', [round(s, 2) for s in starts])
