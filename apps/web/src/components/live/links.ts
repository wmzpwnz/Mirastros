export const motifs = [
  [
    'Вода',
    /(?:^|[^а-яё])(?:вод(?:а|ы|у|е|ой|ою)|мор(?:е|я|ю|ем)|рек(?:а|и|у|е|ой)|океан(?:а|у|ом|е|ы|ов|ам|ами|ах)?)(?![а-яё])/iu,
  ],
  ['Дом', /(?:^|[^а-яё])дом(?:а|е|у|ом|ов|ах|ам|ами)?(?![а-яё])/iu],
  ['Дорога', /(?:^|[^а-яё])дорог(?:а|и|у|е|ою|ам|ами|ах)(?![а-яё])/iu],
] as const;

export type DreamEntry = {
  id: string;
  created_at: string;
  dream_description: string;
  reading_context?: { reading_id: string } | null;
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

export type Entry = { id: string; day: string; type: string; excerpt: string };
export type Week = {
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
