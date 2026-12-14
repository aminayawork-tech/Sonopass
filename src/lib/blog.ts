// Blog posts live as Markdown files in src/content/blog/*.md (front matter + body + FAQ block).
// They are read at build time, so the blog is fully static (website and app builds).
import fs from 'fs';
import path from 'path';
import { marked } from 'marked';

export interface BlogFaq { q: string; a: string }
export interface QuizQuestion {
  id: string;
  question: string;
  options: { letter: string; text: string }[];
  correctAnswer: string;
  explanation: string;
  hint?: string;
  category?: string;
}
// A post body is HTML, with optional interactive quizzes in between
export type BlogPart = { type: 'html'; html: string } | { type: 'quiz'; questions: QuizQuestion[] };
export interface BlogPost {
  slug: string;
  title: string;
  metaTitle: string;
  description: string;
  keyword: string;
  date: string;
  readMinutes: number;
  html: string;
  parts: BlogPart[];
  faqs: BlogFaq[];
}

// Questions for ```quiz <registry> blocks come from the app's own question bank
const bankCache = new Map<string, Map<string, QuizQuestion>>();
function questionBank(registry: string): Map<string, QuizQuestion> {
  let bank = bankCache.get(registry);
  if (bank) return bank;
  bank = new Map();
  const file = path.join(process.cwd(), 'src/data', registry, 'questions.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, QuizQuestion[]>;
  for (const list of Object.values(data)) if (Array.isArray(list)) for (const q of list) bank.set(q.id, q);
  bankCache.set(registry, bank);
  return bank;
}

// ```quiz spi
// spi-mock23-015
// ```
function splitParts(markdown: string, file: string): BlogPart[] {
  const parts: BlogPart[] = [];
  const re = /```quiz\s+([a-z-]+)\n([\s\S]*?)```/g;
  let last = 0;
  let m: RegExpExecArray | null;
  const pushHtml = (md: string) => {
    if (md.trim()) parts.push({ type: 'html', html: marked.parse(md.trim(), { async: false }) as string });
  };
  while ((m = re.exec(markdown))) {
    pushHtml(markdown.slice(last, m.index));
    const bank = questionBank(m[1]);
    const questions = m[2].split('\n').map((l) => l.trim()).filter(Boolean).map((id) => {
      const q = bank.get(id);
      if (!q) throw new Error(`${file}: quiz question ${id} not found in ${m![1]}`);
      const { question, options, correctAnswer, explanation, hint, category } = q;
      return { id, question, options, correctAnswer, explanation, hint, category };
    });
    parts.push({ type: 'quiz', questions });
    last = m.index + m[0].length;
  }
  pushHtml(markdown.slice(last));
  return parts;
}

const DIR = path.join(process.cwd(), 'src/content/blog');

function parse(file: string): BlogPost {
  const raw = fs.readFileSync(path.join(DIR, file), 'utf8');
  const fm = /^---\n([\s\S]*?)\n---\n?/.exec(raw);
  if (!fm) throw new Error(`${file}: missing front matter`);
  const meta: Record<string, string> = {};
  for (const line of fm[1].split('\n')) {
    const i = line.indexOf(':');
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^["']|["']$/g, '');
  }
  const rest = raw.slice(fm[0].length);
  const [body, faqBlock = ''] = rest.split('<!-- FAQ -->');
  const faqs: BlogFaq[] = [];
  let current: BlogFaq | null = null;
  for (const line of faqBlock.split('\n')) {
    const t = line.trim();
    if (t.startsWith('Q:')) { current = { q: t.slice(2).trim(), a: '' }; faqs.push(current); }
    else if (t.startsWith('A:') && current) current.a = t.slice(2).trim();
    else if (t && current && current.a) current.a += ` ${t}`;
  }
  return {
    slug: meta.slug || file.replace(/\.md$/, ''),
    title: meta.title,
    metaTitle: meta.metaTitle || `${meta.title} | SonoBuddy`,
    description: meta.description,
    keyword: meta.keyword ?? '',
    date: meta.date,
    readMinutes: Number(meta.readMinutes) || 6,
    html: marked.parse(body.trim().replace(/```quiz[\s\S]*?```/g, ''), { async: false }) as string,
    parts: splitParts(body, file),
    faqs,
  };
}

export function getAllPosts(): BlogPost[] {
  if (!fs.existsSync(DIR)) return [];
  return fs.readdirSync(DIR).filter((f) => f.endsWith('.md')).map(parse).sort((a, b) => (a.date < b.date ? 1 : -1));
}

export function getPost(slug: string): BlogPost | undefined {
  return getAllPosts().find((p) => p.slug === slug);
}

export function formatPostDate(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}
