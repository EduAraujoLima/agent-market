import { CatalogEntry, ListType, ShoppingList } from './model';
import { lookupDictionary } from './dictionary';
import { normalizeName } from './normalize';

export type QuickAddTarget =
  | { list: ShoppingList }
  | { createDefault: { name: 'Compras'; type: 'mercado' } };

function mostRecentlyUsed(lists: readonly ShoppingList[]): ShoppingList | undefined {
  let best: ShoppingList | undefined;
  for (const l of lists) {
    if (!best || l.lastUsedAt > best.lastUsedAt) best = l;
  }
  return best;
}

/** The list type routing wants for a name: learned preference first, then the dictionary default. */
export function resolveQuickAddType(
  name: string,
  catalog: ReadonlyMap<string, CatalogEntry>,
): ListType | undefined {
  return catalog.get(normalizeName(name))?.preferredType ?? lookupDictionary(name)?.defaultType;
}

/** Picks the list a quick-added item should go to, or asks for the default list to be created. */
export function resolveQuickAddTarget(
  name: string,
  activeLists: readonly ShoppingList[],
  catalog: ReadonlyMap<string, CatalogEntry>,
): QuickAddTarget {
  const active = activeLists.filter((l) => l.status === 'active');
  const fallback = mostRecentlyUsed(active);
  if (!fallback) return { createDefault: { name: 'Compras', type: 'mercado' } };

  const type = resolveQuickAddType(name, catalog);
  const ofType = type ? mostRecentlyUsed(active.filter((l) => l.type === type)) : undefined;
  return { list: ofType ?? fallback };
}
