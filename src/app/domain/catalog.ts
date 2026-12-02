import { CatalogEntry, ListItem, ListType, SectionId } from './model';
import { normalizeName } from './normalize';

export function learnFromAdd(
  catalog: ReadonlyMap<string, CatalogEntry>,
  item: ListItem,
  listType: ListType,
  now: string,
  /** Only true when the user explicitly chose the destination; otherwise keep the previous preferredType. */
  learnType = true,
): CatalogEntry {
  const prev = catalog.get(item.normalizedName);
  return {
    purchaseCounts: {},
    dismissedFor: [],
    ...prev,
    id: item.normalizedName,
    name: item.name,
    section: item.section,
    ...(learnType ? { preferredType: listType } : {}),
    updatedAt: now,
  };
}

export function learnSectionChange(entry: CatalogEntry | undefined, item: ListItem, now: string): CatalogEntry {
  return {
    purchaseCounts: {},
    dismissedFor: [],
    ...entry,
    id: item.normalizedName,
    name: entry?.name ?? item.name,
    section: item.section,
    updatedAt: now,
  };
}

export function learnFromCompletion(
  catalog: ReadonlyMap<string, CatalogEntry>,
  checked: ListItem[],
  listType: ListType,
  now: string,
): CatalogEntry[] {
  const out = new Map<string, CatalogEntry>();
  for (const item of checked) {
    if (out.has(item.normalizedName)) continue; // one count per list per distinct name
    const prev = catalog.get(item.normalizedName);
    out.set(item.normalizedName, {
      dismissedFor: [],
      ...prev,
      id: item.normalizedName,
      name: prev?.name ?? item.name,
      section: prev?.section ?? item.section,
      purchaseCounts: { ...prev?.purchaseCounts, [listType]: (prev?.purchaseCounts?.[listType] ?? 0) + 1 },
      lastPurchasedAt: now,
      updatedAt: now,
    });
  }
  return [...out.values()];
}

export function dismissSuggestion(
  entry: CatalogEntry | undefined,
  name: string,
  section: SectionId,
  type: ListType,
  now: string,
): CatalogEntry {
  const base: CatalogEntry = entry ?? {
    id: normalizeName(name), name: name.trim(), section, purchaseCounts: {}, dismissedFor: [], updatedAt: now,
  };
  return {
    ...base,
    dismissedFor: base.dismissedFor.includes(type) ? [...base.dismissedFor] : [...base.dismissedFor, type],
    updatedAt: now,
  };
}
