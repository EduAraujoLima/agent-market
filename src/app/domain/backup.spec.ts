import { describe, expect, it } from 'vitest';
import {
  BACKUP_FORMAT_VERSION, backupFileName, buildBackup, needsBackupReminder, parseBackup,
} from './backup';
import { CatalogEntry, ListItem, Settings, ShoppingList, Template } from './model';

const INVALID = 'Arquivo inválido: não é um backup da Lista de Mercado.';
const NEWER = 'Este backup é de uma versão mais nova do app. Atualize o app e tente de novo.';

const list = (id: string): ShoppingList => ({
  id, name: 'Lista ' + id, type: 'mercado', status: 'active',
  createdAt: 't', updatedAt: 't', lastUsedAt: 't',
});
const item = (id: string, listId: string): ListItem => ({
  id, listId, name: 'Item ' + id, normalizedName: 'item ' + id, section: 'outros',
  checked: false, order: 0, createdAt: 't', updatedAt: 't',
});
const template: Template = {
  id: 't1', name: 'Base', type: 'mercado', items: [{ name: 'Arroz', section: 'mercearia' }],
  builtIn: false, createdAt: 't', updatedAt: 't',
};
const catalog: CatalogEntry = {
  id: 'arroz', name: 'Arroz', section: 'mercearia', purchaseCounts: { mercado: 2 },
  dismissedFor: [], updatedAt: 't',
};
const settings: Settings = {
  id: 'settings', firstUseAt: '2026-01-01T00:00:00.000Z', installHintDismissed: false,
  seeded: true, completedCounts: {}, updatedAt: 't',
};
const data = () => ({
  lists: [list('a'), list('b')],
  items: [item('i1', 'a'), item('i2', 'a'), item('i3', 'b')],
  templates: [template], catalog: [catalog], settings,
});
const valid = () => JSON.parse(JSON.stringify(buildBackup(data(), '2026-12-01T10:00:00.000Z')));
const parse = (o: unknown) => parseBackup(JSON.stringify(o));

describe('backup', () => {
  it('builds with version, exportedAt and embedded items', () => {
    const b = buildBackup(data(), 'now');
    expect(b.formatVersion).toBe(BACKUP_FORMAT_VERSION);
    expect(b.exportedAt).toBe('now');
    expect(b.lists[0].items.map(i => i.id)).toEqual(['i1', 'i2']);
    expect(b.lists[1].items.map(i => i.id)).toEqual(['i3']);
  });

  it('drops items whose list does not exist', () => {
    const d = data();
    d.items.push(item('orphan', 'gone'));
    const b = buildBackup(d, 'now');
    expect(JSON.stringify(b)).not.toContain('orphan');
  });

  it('round-trips and flattens items, without embedded items key', () => {
    const r = parseBackup(JSON.stringify(buildBackup(data(), 'now')));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data).toEqual(data());
      expect('items' in r.data.lists[0]).toBe(false);
      expect(r.summary).toEqual({ lists: 2, templates: 1, catalog: 1 });
    }
  });

  it('rejects non-JSON, {} and non-objects', () => {
    expect(parseBackup('not json')).toEqual({ ok: false, error: INVALID });
    expect(parse({})).toEqual({ ok: false, error: INVALID });
    expect(parse(null)).toEqual({ ok: false, error: INVALID });
    expect(parse([])).toEqual({ ok: false, error: INVALID });
  });

  it('rejects newer versions with the dedicated message', () => {
    expect(parse({ ...valid(), formatVersion: 2 })).toEqual({ ok: false, error: NEWER });
  });

  it('rejects bad formatVersion values as invalid', () => {
    for (const v of [0, -1, 1.5, '1', null, undefined, NaN])
      expect(parse({ ...valid(), formatVersion: v })).toEqual({ ok: false, error: INVALID });
  });

  it('rejects malformed top-level shapes', () => {
    for (const k of ['lists', 'templates', 'catalog'])
      expect(parse({ ...valid(), [k]: 'x' })).toEqual({ ok: false, error: INVALID });
    expect(parse({ ...valid(), settings: undefined })).toEqual({ ok: false, error: INVALID });
    expect(parse({ ...valid(), settings: [] })).toEqual({ ok: false, error: INVALID });
  });

  it('rejects entities missing id or name', () => {
    const a = valid(); delete a.lists[0].id;
    const b = valid(); b.lists[0].name = 5;
    const c = valid(); delete c.lists[0].items[0].id;
    const d = valid(); delete d.lists[0].items[0].name;
    const e = valid(); delete e.templates[0].id;
    const f = valid(); f.templates[0].name = 1;
    for (const x of [a, b, c, d, e, f]) expect(parse(x)).toEqual({ ok: false, error: INVALID });
  });

  it('rejects list without items array, null entries, and item listId mismatch', () => {
    const a = valid(); delete a.lists[0].items;
    const b = valid(); b.lists[0] = null;
    const c = valid(); c.lists[0].items[0].listId = 'b';
    const d = valid(); d.lists[0].items[1] = 3;
    for (const x of [a, b, c, d]) expect(parse(x)).toEqual({ ok: false, error: INVALID });
  });

  it('rejects settings without id "settings"', () => {
    const a = valid(); delete a.settings.id;
    const b = valid(); b.settings.id = 'other';
    const c = valid(); c.settings.id = 1;
    for (const x of [a, b, c]) expect(parse(x)).toEqual({ ok: false, error: INVALID });
  });

  it('rejects templates whose items are not an array of named, sectioned items', () => {
    const a = valid(); delete a.templates[0].items;
    const b = valid(); b.templates[0].items = 'x';
    const c = valid(); c.templates[0].items = [null];
    const d = valid(); d.templates[0].items = [{ name: 'Arroz' }];
    const e = valid(); e.templates[0].items = [{ section: 'outros' }];
    const f = valid(); f.templates[0].items = [{ name: 3, section: 'outros' }];
    for (const x of [a, b, c, d, e, f]) expect(parse(x)).toEqual({ ok: false, error: INVALID });
  });

  it('names the file with the local date', () => {
    expect(backupFileName(new Date(2026, 11, 1, 23, 59))).toBe('lista-mercado-backup-2026-12-01.json');
    expect(backupFileName(new Date(2026, 0, 5, 0, 1))).toBe('lista-mercado-backup-2026-01-05.json');
  });

  it('reminds only when strictly more than 14 days', () => {
    const now = new Date('2026-12-20T12:00:00.000Z');
    const ago = (d: number) => new Date(now.getTime() - d * 86400000).toISOString();
    expect(needsBackupReminder({ ...settings, lastBackupAt: ago(13) }, now)).toBe(false);
    expect(needsBackupReminder({ ...settings, lastBackupAt: ago(14) }, now)).toBe(false);
    expect(needsBackupReminder({ ...settings, lastBackupAt: ago(15) }, now)).toBe(true);
    expect(needsBackupReminder({ ...settings, firstUseAt: ago(13) }, now)).toBe(false);
    expect(needsBackupReminder({ ...settings, firstUseAt: ago(15) }, now)).toBe(true);
    expect(needsBackupReminder({ ...settings, firstUseAt: ago(100), lastBackupAt: ago(1) }, now)).toBe(false);
  });

  describe('catalog entry validation', () => {
    const withCatalog = (patch: Record<string, unknown>) => {
      const o = valid();
      o.catalog = [{ ...o.catalog[0], ...patch }];
      return o;
    };
    it.each([
      ['name not a string', { name: 5 }],
      ['section not a string', { section: undefined }],
      ['dismissedFor not an array', { dismissedFor: 'mercado' }],
      ['purchaseCounts missing', { purchaseCounts: undefined }],
      ['purchaseCounts an array', { purchaseCounts: [1] }],
      ['purchaseCounts null', { purchaseCounts: null }],
    ])('rejects a catalog entry with %s', (_label, patch) => {
      expect(parse(withCatalog(patch))).toEqual({ ok: false, error: INVALID });
    });
    it('accepts a well-formed catalog', () => {
      expect(parse(withCatalog({})).ok).toBe(true);
    });
  });

  describe('strict list, item and settings validation (invalid values are rejected, never defaulted)', () => {
    const mut = (fn: (o: any) => void) => { const o = valid(); fn(o); return o; };
    it.each([
      ['list status unknown', (o: any) => { o.lists[0].status = 'archived'; }],
      ['list status missing', (o: any) => { delete o.lists[0].status; }],
      ['list type unknown', (o: any) => { o.lists[0].type = 'pet'; }],
      ['list createdAt not a string', (o: any) => { o.lists[0].createdAt = 1; }],
      ['list updatedAt missing', (o: any) => { delete o.lists[0].updatedAt; }],
      ['list lastUsedAt not a string', (o: any) => { o.lists[0].lastUsedAt = null; }],
      ['item section unknown', (o: any) => { o.lists[0].items[0].section = 'bazar'; }],
      ['item checked not a boolean', (o: any) => { o.lists[0].items[0].checked = 'yes'; }],
      ['item order not finite', (o: any) => { o.lists[0].items[0].order = Infinity; }],
      ['item order a string', (o: any) => { o.lists[0].items[0].order = '1'; }],
      ['item normalizedName missing', (o: any) => { delete o.lists[0].items[0].normalizedName; }],
      ['settings completedCounts missing', (o: any) => { delete o.settings.completedCounts; }],
      ['settings completedCounts an array', (o: any) => { o.settings.completedCounts = []; }],
      ['settings seeded not a boolean', (o: any) => { o.settings.seeded = 1; }],
      ['settings installHintDismissed missing', (o: any) => { delete o.settings.installHintDismissed; }],
    ])('rejects %s', (_label, fn) => {
      expect(parse(mut(fn))).toEqual({ ok: false, error: INVALID });
    });
    it('accepts completed lists and every list type / section id', () => {
      const o = valid();
      o.lists[0].status = 'completed';
      o.lists[1].type = 'outro';
      o.lists[0].items[0].section = 'pet';
      o.lists[0].items[0].checked = true;
      expect(parse(o).ok).toBe(true);
    });
  });
});
