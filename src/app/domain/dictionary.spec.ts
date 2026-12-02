import { describe, expect, it } from 'vitest';
import { DICTIONARY, inferSection, lookupDictionary } from './dictionary';
import { CatalogEntry, LIST_TYPES } from './model';
import { normalizeName } from './normalize';

describe('lookupDictionary', () => {
  it('finds farmacia default type', () => {
    expect(lookupDictionary('Dipirona')?.defaultType).toBe('farmacia');
  });
  it('finds sabonete', () => {
    const e = lookupDictionary('sabonete');
    expect(e?.section).toBe('higiene');
    expect(e?.defaultType).toBe('mercado');
  });
  it('falls back to singular for plurals', () => {
    expect(lookupDictionary('Tomates')?.name).toBe('Tomate');
  });
  it('returns undefined for unknown', () => {
    expect(lookupDictionary('xyzabc')).toBeUndefined();
  });
});

describe('inferSection', () => {
  it('prefers the catalog over the dictionary', () => {
    const catalog = new Map<string, CatalogEntry>([
      ['detergente', { id: 'detergente', name: 'Detergente', section: 'outros', purchaseCounts: {}, dismissedFor: [], updatedAt: '' }],
    ]);
    expect(inferSection('Detergente', catalog)).toBe('outros');
  });
  it('uses the dictionary when not in catalog', () => {
    expect(inferSection('detergente', new Map())).toBe('limpeza');
  });
  it('falls back to outros', () => {
    expect(inferSection('xyzabc', new Map())).toBe('outros');
  });
});

describe('DICTIONARY integrity', () => {
  it('has >= 8 basics for each type except outro', () => {
    for (const t of LIST_TYPES.filter((x) => x.id !== 'outro')) {
      const n = DICTIONARY.filter((d) => d.defaultType === t.id && d.basic).length;
      expect(n, t.id).toBeGreaterThanOrEqual(8);
    }
  });
  it('has no duplicate normalized names', () => {
    const names = DICTIONARY.map((d) => normalizeName(d.name));
    expect(new Set(names).size).toBe(names.length);
  });
});
