import { AlertTriangle } from 'lucide-react';

// Makes long study-guide paragraphs easy to read:
// - splits the text into short paragraphs of one or two sentences
// - pulls exam traps ("Trap:", "Trap two:", "Another trap:", "Traps: …") into a bulleted "Watch out" box

const ABBREVIATIONS = ['e.g.', 'i.e.', 'vs.', 'etc.', 'approx.', 'fig.', 'cf.', 'dr.', 'mr.', 'ms.', 'no.', 'st.'];

// Sentence split that works on older iPhones (no regex lookbehind) and keeps "e.g." / decimals together
export function splitSentences(text: string): string[] {
  const out: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch !== '.' && ch !== '!' && ch !== '?') continue;
    const next = text[i + 1];
    const after = text[i + 2];
    if (next !== ' ' || !after || !/[A-Z0-9"“(]/.test(after)) continue;
    const word = text.slice(text.lastIndexOf(' ', i - 1) + 1, i + 1).toLowerCase();
    if (ABBREVIATIONS.includes(word)) continue;
    out.push(text.slice(start, i + 1).trim());
    start = i + 2;
  }
  const rest = text.slice(start).trim();
  if (rest) out.push(rest);
  return out;
}

const TRAP_ONE = /^(?:trap(?: (?:one|two|three|four))?|another trap|exam trap|common trap)\s*:\s*/i;
const TRAP_MANY = /^traps\s*:\s*/i;
const TRAP_NEAR_START = /\b[Tt]raps?\b/; // not "TRAP" (twin reversed arterial perfusion)
// Leading words dropped from a trap bullet ("A common trap is assuming…" → "Assuming…")
const TRAP_LEAD = /^(?:(?:a|the|another|one)\s+)?(?:(?:common|classic|frequent|key|main|big|biggest|second|third|related|similar)\s+)?trap(?:\s+here)?(?:\s+is|\s*:)\s+/i;

const capitalize = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

export function splitTraps(text: string): { body: string[]; traps: string[] } {
  const body: string[] = [];
  const traps: string[] = [];
  let inTrapList = false;
  for (const sentence of splitSentences(text)) {
    if (TRAP_MANY.test(sentence)) {
      inTrapList = true;
      // "Traps: a; b." → two bullets
      sentence
        .replace(TRAP_MANY, '')
        .split(/;\s+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .forEach((t) => traps.push(capitalize(t.replace(/[.;]?$/, '.'))));
      continue;
    }
    if (TRAP_ONE.test(sentence)) {
      traps.push(capitalize(sentence.replace(TRAP_ONE, '')));
      continue;
    }
    // Other phrasings: "A trap is …", "The classic trap is …", "Common traps include …", "X is a classic trap"
    if (TRAP_NEAR_START.test(sentence.slice(0, 48)) && !/\btrapped\b/i.test(sentence.slice(0, 48))) {
      traps.push(capitalize(sentence.replace(TRAP_LEAD, '')));
      continue;
    }
    if (inTrapList) {
      traps.push(sentence);
      continue;
    }
    body.push(sentence);
  }
  return { body, traps };
}

function chunk(sentences: string[], size = 2): string[] {
  const out: string[] = [];
  for (let i = 0; i < sentences.length; i += size) out.push(sentences.slice(i, i + size).join(' '));
  return out;
}

export default function ReadableText({ text, className = '' }: { text: string; className?: string }) {
  const { body, traps } = splitTraps(text);
  return (
    <div className={className}>
      {chunk(body).map((p, i) => (
        <p key={i} className={`text-[16px] text-slate-700 leading-[1.7] ${i > 0 ? 'mt-3' : ''}`}>{p}</p>
      ))}
      {traps.length > 0 && (
        <div className={`rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3.5 ${body.length ? 'mt-4' : ''}`}>
          <p className="flex items-center gap-1.5 text-[12px] font-extrabold uppercase tracking-[0.08em] text-amber-700">
            <AlertTriangle size={14} strokeWidth={2.5} /> Watch out
          </p>
          <ul className="mt-2 space-y-2">
            {traps.map((t, i) => (
              <li key={i} className="flex gap-2.5 text-[15.5px] text-slate-800 leading-[1.6]">
                <span className="mt-[9px] w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
