import type { components } from '@mirastros-universal/shared-core/api.generated';
import { motifs } from './links';

export type Entry = components['schemas']['PathEntry'];
export type Page = components['schemas']['PathPage'];
export const names: Record<Entry['kind'], string> = {
  dreams: 'Сновидения',
  event: 'Событие',
  question: 'Личный вопрос',
  tarot: 'Таро',
  natal: 'Натальная карта',
  numerology: 'Нумерология',
  iching: 'Ицзин',
  lenormand: 'Ленорман',
  synastry: 'Синастрия',
};

export function repeatedImages(entries: Entry[]) {
  const groups = new Map<string, Entry[]>();
  for (const entry of entries) {
    if (entry.kind !== 'dreams' && entry.kind !== 'tarot') continue;
    for (const [label, pattern] of motifs) {
      if (
        !pattern.test(entry.excerpt ?? '') &&
        !pattern.test(entry.observation ?? '')
      )
        continue;
      const group = groups.get(label) ?? [];
      group.push(entry);
      groups.set(label, group);
    }
  }
  return [...groups]
    .filter(([, items]) => items.length > 1)
    .sort((a, b) => b[1].length - a[1].length);
}

export function groupByDay(entries: Entry[]) {
  const days = new Map<string, Entry[]>();
  for (const entry of entries) {
    // The server already applied the account's historical offset.
    const day = entry.time.slice(0, 10);
    const group = days.get(day) ?? [];
    group.push(entry);
    days.set(day, group);
  }
  return [...days];
}
