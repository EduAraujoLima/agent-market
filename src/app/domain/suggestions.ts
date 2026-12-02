import { DICTIONARY } from './dictionary';
import { CatalogEntry, ListItem, ListType, SectionId } from './model';
import { normalizeName } from './normalize';

export interface Suggestion {
  name: string;
  section: SectionId;
  reason: 'frequent' | 'basic';
}

const MAX_SUGGESTIONS = 10;
const FREQUENT_MIN_COUNT = 2;
const BASICS_UNTIL_COMPLETED = 3;

/** `now` is accepted for a stable signature; ordering uses only stored dates. */
export function computeSuggestions(
  type: ListType,
  listItems: ListItem[],
  catalog: CatalogEntry[],
  completedCount: number,
  _now: string,
): Suggestion[] {
  const excluded = new Set(listItems.map(i => normalizeName(i.name)));
  for (const c of catalog) {
    if (c.dismissedFor.includes(type)) excluded.add(normalizeName(c.name));
  }

  const result: Suggestion[] = [];
  const seen = new Set<string>();
  const push = (name: string, section: SectionId, reason: Suggestion['reason']) => {
    const key = normalizeName(name);
    if (excluded.has(key) || seen.has(key)) return;
    seen.add(key);
    result.push({ name, section, reason });
  };

  const frequent = catalog
    .filter(c => (c.purchaseCounts[type] ?? 0) >= FREQUENT_MIN_COUNT)
    .sort((a, b) =>
      (b.purchaseCounts[type] ?? 0) - (a.purchaseCounts[type] ?? 0) ||
      (a.lastPurchasedAt ?? '').localeCompare(b.lastPurchasedAt ?? ''));
  for (const c of frequent) push(c.name, c.section, 'frequent');

  if (completedCount < BASICS_UNTIL_COMPLETED) {
    for (const d of DICTIONARY) {
      if (d.basic && d.defaultType === type) push(d.name, d.section, 'basic');
    }
  }

  return result.slice(0, MAX_SUGGESTIONS);
}
