import { describe, expect, it } from 'vitest';
import { CatalogEntry, ListType, ShoppingList } from './model';
import { resolveQuickAddTarget } from './routing';

const list = (id: string, type: ListType, lastUsedAt: string, status: ShoppingList['status'] = 'active'): ShoppingList => ({
  id, name: id, type, status, createdAt: 't', updatedAt: 't', lastUsedAt,
});
const catalogOf = (...es: Partial<CatalogEntry>[]): Map<string, CatalogEntry> =>
  new Map(es.map((e) => [e.id!, { name: e.id!, section: 'outros', purchaseCounts: {}, dismissedFor: [], updatedAt: 't', ...e } as CatalogEntry]));

const mercado = list('m', 'mercado', '2026-02-02T00:00:00.000Z');
const farmacia = list('f', 'farmacia', '2026-02-01T00:00:00.000Z');

describe('resolveQuickAddTarget', () => {
  it('routes by dictionary default type even if another list is newer', () => {
    expect(resolveQuickAddTarget('dipirona', [mercado, farmacia], new Map())).toEqual({ list: farmacia });
  });
  it('catalog preferredType beats the dictionary', () => {
    const casa = list('c', 'casa', '2026-01-01T00:00:00.000Z');
    const cat = catalogOf({ id: 'dipirona', preferredType: 'casa' });
    expect(resolveQuickAddTarget('Dipirona', [mercado, farmacia, casa], cat)).toEqual({ list: casa });
  });
  it('unknown item goes to the most recently used list', () => {
    expect(resolveQuickAddTarget('xyzzy', [farmacia, mercado], new Map())).toEqual({ list: mercado });
  });
  it('known type without a list of that type falls back to most recently used', () => {
    expect(resolveQuickAddTarget('dipirona', [mercado], new Map())).toEqual({ list: mercado });
  });
  it('picks the most recently used among lists of the type', () => {
    const f2 = list('f2', 'farmacia', '2026-03-01T00:00:00.000Z');
    expect(resolveQuickAddTarget('dipirona', [farmacia, f2, mercado], new Map())).toEqual({ list: f2 });
  });
  it('no active lists creates the default Compras', () => {
    expect(resolveQuickAddTarget('leite', [], new Map())).toEqual({ createDefault: { name: 'Compras', type: 'mercado' } });
  });
  it('ignores completed lists defensively', () => {
    const done = list('d', 'farmacia', '2027-01-01T00:00:00.000Z', 'completed');
    expect(resolveQuickAddTarget('dipirona', [done, mercado], new Map())).toEqual({ list: mercado });
    expect(resolveQuickAddTarget('dipirona', [done], new Map())).toEqual({ createDefault: { name: 'Compras', type: 'mercado' } });
  });
  it('empty name uses the most recently used list', () => {
    expect(resolveQuickAddTarget('', [farmacia, mercado], new Map())).toEqual({ list: mercado });
    expect(resolveQuickAddTarget('   ', [farmacia, mercado], new Map())).toEqual({ list: mercado });
  });
});
