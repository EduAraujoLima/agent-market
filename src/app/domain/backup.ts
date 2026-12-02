import { CatalogEntry, LIST_TYPES, ListItem, SECTIONS, Settings, ShoppingList, Template } from './model';

export const BACKUP_FORMAT_VERSION = 1;

const REMINDER_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

const ERR_INVALID = 'Arquivo inválido: não é um backup da Lista de Mercado.';
const ERR_NEWER = 'Este backup é de uma versão mais nova do app. Atualize o app e tente de novo.';

export interface BackupData {
  lists: ShoppingList[];
  items: ListItem[];
  templates: Template[];
  catalog: CatalogEntry[];
  settings: Settings;
}

export interface BackupFile {
  formatVersion: 1;
  exportedAt: string;
  lists: (ShoppingList & { items: ListItem[] })[];
  templates: Template[];
  catalog: CatalogEntry[];
  settings: Settings;
}

export type ParseResult =
  | { ok: true; data: BackupData; summary: { lists: number; templates: number; catalog: number } }
  | { ok: false; error: string };

/**
 * Items are embedded in their list. Items whose listId matches no list are
 * dropped from the backup (they are unreachable in the app anyway).
 */
export function buildBackup(data: BackupData, now: string): BackupFile {
  return {
    formatVersion: 1,
    exportedAt: now,
    lists: data.lists.map(l => ({ ...l, items: data.items.filter(i => i.listId === l.id) })),
    templates: data.templates,
    catalog: data.catalog,
    settings: data.settings,
  };
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const hasIdAndName = (v: unknown): v is Record<string, unknown> =>
  isObject(v) && typeof v['id'] === 'string' && typeof v['name'] === 'string';

const hasValidTemplate = (t: unknown): boolean =>
  hasIdAndName(t) && Array.isArray(t['items']) &&
  t['items'].every(i => isObject(i) && typeof i['name'] === 'string' && typeof i['section'] === 'string');

const hasValidCatalogEntry = (c: unknown): boolean =>
  hasIdAndName(c) && typeof c['section'] === 'string' && Array.isArray(c['dismissedFor']) &&
  isObject(c['purchaseCounts']);

const isString = (v: unknown): v is string => typeof v === 'string';
const LIST_TYPE_IDS: readonly string[] = LIST_TYPES.map(t => t.id);
const SECTION_IDS: readonly string[] = SECTIONS.map(s => s.id);

/** Strict: anything not exactly what the app writes is rejected rather than defaulted. */
const hasValidListFields = (l: Record<string, unknown>): boolean =>
  (l['status'] === 'active' || l['status'] === 'completed') &&
  LIST_TYPE_IDS.includes(l['type'] as string) &&
  isString(l['createdAt']) && isString(l['updatedAt']) && isString(l['lastUsedAt']);

const hasValidItemFields = (i: Record<string, unknown>): boolean =>
  SECTION_IDS.includes(i['section'] as string) && typeof i['checked'] === 'boolean' &&
  typeof i['order'] === 'number' && Number.isFinite(i['order']) && isString(i['normalizedName']);

const hasValidSettings = (s: Record<string, unknown>): boolean =>
  s['id'] === 'settings' && isString(s['firstUseAt']) && typeof s['seeded'] === 'boolean' &&
  typeof s['installHintDismissed'] === 'boolean' && isObject(s['completedCounts']);

const invalid = (): ParseResult => ({ ok: false, error: ERR_INVALID });

export function parseBackup(text: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return invalid();
  }
  if (!isObject(raw)) return invalid();

  const v = raw['formatVersion'];
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) return invalid();
  if (v > BACKUP_FORMAT_VERSION) return { ok: false, error: ERR_NEWER };

  const { lists: rawLists, templates, catalog, settings } = raw;
  if (!Array.isArray(rawLists) || !Array.isArray(templates) || !Array.isArray(catalog)) return invalid();
  if (!isObject(settings) || !hasValidSettings(settings)) return invalid();
  if (!templates.every(hasValidTemplate)) return invalid();
  if (!catalog.every(hasValidCatalogEntry)) return invalid();

  const lists: ShoppingList[] = [];
  const items: ListItem[] = [];
  for (const entry of rawLists) {
    if (!hasIdAndName(entry) || !Array.isArray(entry['items']) || !hasValidListFields(entry)) return invalid();
    const { items: embedded, ...list } = entry;
    for (const it of embedded as unknown[]) {
      if (!hasIdAndName(it) || it['listId'] !== list['id'] || !hasValidItemFields(it)) return invalid();
      items.push(it as unknown as ListItem);
    }
    lists.push(list as unknown as ShoppingList);
  }

  return {
    ok: true,
    data: {
      lists, items,
      templates: templates as unknown as Template[],
      catalog: catalog as unknown as CatalogEntry[],
      settings: settings as unknown as Settings,
    },
    summary: { lists: lists.length, templates: templates.length, catalog: catalog.length },
  };
}

export function backupFileName(now: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `lista-mercado-backup-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.json`;
}

export function needsBackupReminder(settings: Settings, now: Date): boolean {
  const since = Date.parse(settings.lastBackupAt ?? settings.firstUseAt);
  if (Number.isNaN(since)) return true;
  return now.getTime() - since > REMINDER_DAYS * DAY_MS;
}
