export type ObservationRow = {
  id: string;
  origin: string;
  at: string;
  theme: string;
  text: string;
  remind: boolean;
};

// A title is an explicit user label. Never infer a topic from private free text.
export function observationThemes(rows: ObservationRow[]) {
  const byTopic = new Map<string, { title: string; notes: ObservationRow[] }>();
  for (const note of rows) {
    const title = note.theme.normalize('NFC').trim().replace(/\s+/gu, ' ');
    const normalized = title.toLocaleLowerCase('ru');
    const key =
      !normalized || normalized === 'наблюдение'
        ? 'record:' + note.origin
        : 'topic:' + normalized;
    if (!byTopic.has(key))
      byTopic.set(key, { title: title || 'Наблюдение', notes: [] });
    byTopic.get(key)!.notes.push(note);
  }
  return Array.from(byTopic.values(), ({ title, notes }) => ({
    title,
    notes: notes.sort((l, r) => r.at.localeCompare(l.at)),
    sections: new Set(notes.map((row) => row.origin.split('/')[0])).size,
  })).sort(
    (l, r) =>
      r.sections - l.sections || r.notes[0].at.localeCompare(l.notes[0].at)
  );
}
