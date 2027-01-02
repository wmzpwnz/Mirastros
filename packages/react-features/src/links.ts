import vocabulary from '../../../apps/backend/app/data/motifs.json';
export const motifs = vocabulary.map(
  ({ label, pattern }) => [label, new RegExp(pattern, 'iu')] as const
);

export type DreamEntry = {
  id: string;
  created_at: string;
  dream_description: string;
  reading_context?: { reading_id?: string | null } | null;
};
export type Ritual = {
  reading_id: string;
  timestamp: string;
  question: string | null;
  reflection?: string | null;
  cards: { name: string; reversed: boolean }[];
  natal_context?: { planet: string; sign: string; prompt: string } | null;
};
export function findLinks(dreams: DreamEntry[], readings: Ritual[]) {
  const pairs = [];
  for (const dream of dreams) {
    const found = motifs.filter(([, test]) =>
      test.test(dream.dream_description)
    );
    for (const reading of readings) {
      const selected = dream.reading_context?.reading_id === reading.reading_id;
      const topics = found
        .filter(
          ([, test]) =>
            test.test(reading.question || '') ||
            test.test(reading.reflection || '')
        )
        .map(([label]) => label);
      if (selected || topics.length)
        pairs.push({ dream, reading, selected, topics });
    }
  }
  return pairs.sort((a, b) => Number(b.selected) - Number(a.selected));
}

export type Entry = {
  reading?: string;
  natal?: { planet: string; sign: string };
  id: string;
  day: string;
  type: string;
  excerpt: string;
};
export type Week = {
  calendar?: Record<string, number>;
  start: string;
  end: string;
  timezone: string;
  counts: Record<string, number>;
  records: Entry[];
};
export function recurring(records: Entry[]) {
  return motifs
    .map(([label, pattern]) => ({
      label,
      entries: records.filter((entry) => pattern.test(entry.excerpt)),
    }))
    .filter((group) => new Set(group.entries.map((e) => e.type)).size > 1);
}

export function evidence(text: string, label?: string) {
  const item = vocabulary.find((v) => v.label === label);
  if (!item) return [{ text, hit: false }];
  const spans = [];
  let cursor = 0;
  for (const match of text.matchAll(new RegExp(item.pattern, 'giu'))) {
    // The vocabulary consumes one left delimiter for Safari compatibility.
    const word = match[0].replace(/^[^а-яё]/iu, '');
    const end = match.index! + match[0].length;
    const start = end - word.length;
    if (start > cursor)
      spans.push({ text: text.slice(cursor, start), hit: false });
    spans.push({ text: word, hit: true });
    cursor = end;
  }
  if (cursor < text.length)
    spans.push({ text: text.slice(cursor), hit: false });
  return spans;
}

export function reflectionFor(label?: string) {
  return vocabulary.find((v) => v.label === label)?.question;
}
