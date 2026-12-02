import { describe, expect, it } from 'vitest';
import { CatalogEntry, ListItem, ListType } from './model';
import { normalizeName } from './normalize';
import { DICTIONARY } from './dictionary';
import { computeSuggestions } from './suggestions';

const NOW = '2026-12-01T12:00:00.000Z';

function entry(name: string, count: number, lastPurchasedAt?: string, extra: Partial<CatalogEntry> = {}): CatalogEntry {
  return {
    id: normalizeName(name),
    name,
    section: 'mercearia',
    purchaseCounts: { mercado: count },
    lastPurchasedAt,
    dismissedFor: [],
    updatedAt: NOW,
    ...extra,
  };
}

function item(name: string, checked = false): ListItem {
  return {
    id: crypto.randomUUID(), listId: 'l1', name, normalizedName: normalizeName(name),
    section: 'mercearia', checked, order: 0, createdAt: NOW, updatedAt: NOW,
  };
}

describe('computeSuggestions', () => {
  it('orders frequent by count desc, then longest since last purchase first', () => {
    const catalog = [
      entry('Leite', 2, '2026-11-20T00:00:00.000Z'),
      entry('Arroz', 5, '2026-11-25T00:00:00.000Z'),
      entry('Feijão', 2, '2026-11-01T00:00:00.000Z'),
      entry('Sal', 1, '2026-10-01T00:00:00.000Z'),
    ];
    const r = computeSuggestions('mercado', [], catalog, 5, NOW);
    expect(r.map(s => s.name)).toEqual(['Arroz', 'Feijão', 'Leite']);
    expect(r.every(s => s.reason === 'frequent')).toBe(true);
  });

  it('sorts entries without lastPurchasedAt first among equal counts', () => {
    const catalog = [entry('Leite', 2, '2026-11-20T00:00:00.000Z'), entry('Feijão', 2)];
    const r = computeSuggestions('mercado', [], catalog, 5, NOW);
    expect(r.map(s => s.name)).toEqual(['Feijão', 'Leite']);
  });

  it('excludes items already in the list, even checked and accent/case variants', () => {
    const catalog = [entry('Açúcar', 4), entry('Arroz', 3)];
    const r = computeSuggestions('mercado', [item('ACUCAR ', true)], catalog, 5, NOW);
    expect(r.map(s => s.name)).toEqual(['Arroz']);
  });

  it('excludes dismissed items, including their dictionary basics', () => {
    const catalog = [
      entry('Arroz', 4, undefined, { dismissedFor: ['mercado'] }),
      entry('Leite', 3, undefined, { dismissedFor: ['farmacia'] }),
    ];
    const r = computeSuggestions('mercado', [], catalog, 0, NOW);
    const names = r.map(s => normalizeName(s.name));
    expect(names).not.toContain('arroz');
    expect(names).toContain('leite');
  });

  it('with completedCount 0 and empty catalog returns only basics of that type, at most 10', () => {
    const r = computeSuggestions('mercado', [], [], 0, NOW);
    expect(r.length).toBeGreaterThan(0);
    expect(r.length).toBeLessThanOrEqual(10);
    expect(r.every(s => s.reason === 'basic')).toBe(true);
    const allowed = new Set(DICTIONARY.filter(d => d.basic && d.defaultType === 'mercado').map(d => normalizeName(d.name)));
    expect(r.every(s => allowed.has(normalizeName(s.name)))).toBe(true);
  });

  it('returns no basics when completedCount is 3', () => {
    expect(computeSuggestions('mercado', [], [], 3, NOW)).toEqual([]);
  });

  it('does not duplicate a frequent item as a basic', () => {
    const r = computeSuggestions('mercado', [], [entry('Arroz', 3)], 0, NOW);
    expect(r.filter(s => normalizeName(s.name) === 'arroz').length).toBe(1);
    expect(r[0]).toMatchObject({ name: 'Arroz', reason: 'frequent' });
  });

  it('caps at 10 even with 15 frequent items', () => {
    const catalog = Array.from({ length: 15 }, (_, i) => entry(`Item ${i}`, 2 + i));
    expect(computeSuggestions('mercado', [], catalog, 5, NOW).length).toBe(10);
  });

  it('only counts purchases of the requested type', () => {
    const t: ListType = 'farmacia';
    expect(computeSuggestions(t, [], [entry('Arroz', 9)], 5, NOW)).toEqual([]);
  });
});
