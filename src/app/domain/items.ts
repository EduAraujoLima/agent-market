import { inferSection } from './dictionary';
import { CatalogEntry, ListItem, SectionId, ShoppingList } from './model';
import { normalizeName } from './normalize';

export type AddItemResult =
  | { kind: 'added'; item: ListItem }
  | { kind: 'duplicate'; existing: ListItem }
  | { kind: 'ignored' };

export function addItemToList(
  input: { name: string; quantity?: string; section?: SectionId },
  list: ShoppingList,
  existing: ListItem[],
  catalog: ReadonlyMap<string, CatalogEntry>,
  now: string,
  newId: () => string,
): AddItemResult {
  const name = input.name.trim();
  if (!name) return { kind: 'ignored' };
  const normalizedName = normalizeName(name);
  const dup = existing.find(i => i.normalizedName === normalizedName || normalizeName(i.name) === normalizedName);
  if (dup) return { kind: 'duplicate', existing: dup };
  const order = existing.reduce((m, i) => Math.max(m, i.order), -1) + 1;
  const quantity = input.quantity?.trim();
  const item: ListItem = {
    id: newId(),
    listId: list.id,
    name,
    normalizedName,
    ...(quantity ? { quantity } : {}),
    section: input.section ?? inferSection(name, catalog),
    checked: false,
    order,
    createdAt: now,
    updatedAt: now,
  };
  return { kind: 'added', item };
}
