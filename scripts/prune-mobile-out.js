// Drops files the store apps never load, to keep the download small.
const fs = require('fs');
const path = require('path');

const out = path.join(__dirname, '..', 'out');
for (const p of ['mock-exams']) {            // source PDFs, not used by the app
  fs.rmSync(path.join(out, p), { recursive: true, force: true });
}
// Lesson videos stream from the website (src/lib/lessonVideos.ts); keep only the posters
const videos = path.join(out, 'lesson-videos');
if (fs.existsSync(videos)) {
  for (const f of fs.readdirSync(videos)) if (f.endsWith('.mp4')) fs.rmSync(path.join(videos, f));
}
console.log('✓ Pruned unused files from the app bundle');
