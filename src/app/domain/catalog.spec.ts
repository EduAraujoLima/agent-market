import { describe, expect, it } from 'vitest';
import { dismissSuggestion, learnFromAdd, learnFromCompletion, learnSectionChange } from './catalog';
import { CatalogEntry, ListItem } from './model';

const now = '2026-02-01T00:00:00.000Z';
const item = (name: string, normalizedName: string, section: ListItem['section'] = 'mercearia'): ListItem => ({
  id: 'i', listId: 'l', name, normalizedName, section, checked: true, order: 0, createdAt: 't', updatedAt: 't',
});
const entry = (over: Partial<CatalogEntry> = {}): CatalogEntry => ({
  id: 'acucar', name: 'acucar', section: 'mercearia', purchaseCounts: { mercado: 3 }, dismissedFor: [], updatedAt: 't', ...over,
});

describe('learnFromAdd', () => {
  it('creates entry with type, name, section', () => {
    const e = learnFromAdd(new Map(), item('Açúcar', 'acucar'), 'mercado', now);
    expect(e).toMatchObject({ id: 'acucar', name: 'Açúcar', section: 'mercearia', preferredType: 'mercado', purchaseCounts: {}, dismissedFor: [], updatedAt: now });
  });
  it('updates existing keeping counts', () => {
    const cat = new Map([['acucar', entry()]]);
    const e = learnFromAdd(cat, item('Açúcar', 'acucar', 'padaria'), 'casa', now);
    expect(e).toMatchObject({ name: 'Açúcar', section: 'padaria', preferredType: 'casa', purchaseCounts: { mercado: 3 } });
    expect(cat.get('acucar')?.name).toBe('acucar');
  });
  it('with learnType=false keeps the previous preferredType (or none)', () => {
    const fresh = learnFromAdd(new Map(), item('Açúcar', 'acucar'), 'mercado', now, false);
    expect(fresh.preferredType).toBeUndefined();
    const cat = new Map([['acucar', entry({ preferredType: 'casa' })]]);
    expect(learnFromAdd(cat, item('Açúcar', 'acucar'), 'mercado', now, false).preferredType).toBe('casa');
  });
});

describe('learnSectionChange', () => {
  it('creates when undefined', () => {
    expect(learnSectionChange(undefined, item('Açúcar', 'acucar', 'pet'), now)).toMatchObject({ id: 'acucar', section: 'pet', purchaseCounts: {} });
  });
  it('keeps counts', () => {
    const orig = entry();
    const e = learnSectionChange(orig, item('Açúcar', 'acucar', 'pet'), now);
    expect(e.section).toBe('pet');
    expect(e.purchaseCounts).toEqual({ mercado: 3 });
    expect(orig.section).toBe('mercearia');
  });
});

describe('learnFromCompletion', () => {
  it('increments and creates missing', () => {
    const cat = new Map([['acucar', entry()]]);
    const out = learnFromCompletion(cat, [item('Açúcar', 'acucar'), item('Leite', 'leite', 'frios')], 'mercado', now);
    expect(out).toHaveLength(2);
    const a = out.find(e => e.id === 'acucar')!;
    const l = out.find(e => e.id === 'leite')!;
    expect(a.purchaseCounts.mercado).toBe(4);
    expect(a.lastPurchasedAt).toBe(now);
    expect(l).toMatchObject({ section: 'frios', purchaseCounts: { mercado: 1 }, lastPurchasedAt: now });
  });
  it('counts a repeated name once per call', () => {
    const out = learnFromCompletion(new Map(), [item('Leite', 'leite'), item('leite', 'leite')], 'mercado', now);
    expect(out).toHaveLength(1);
    expect(out[0].purchaseCounts.mercado).toBe(1);
  });
  it('existing count 3 + duplicated pair -> 4', () => {
    const cat = new Map([['acucar', entry()]]);
    const out = learnFromCompletion(cat, [item('Açúcar', 'acucar'), item('acucar', 'acucar')], 'mercado', now);
    expect(out[0].purchaseCounts.mercado).toBe(4);
  });
  it('preserves other types counts and dismissedFor', () => {
    const cat = new Map([['acucar', entry({ purchaseCounts: { farmacia: 2 }, dismissedFor: ['casa'] })]]);
    const out = learnFromCompletion(cat, [item('Açúcar', 'acucar')], 'mercado', now);
    expect(out[0].purchaseCounts).toEqual({ farmacia: 2, mercado: 1 });
    expect(out[0].dismissedFor).toEqual(['casa']);
  });
});

describe('dismissSuggestion', () => {
  it('adds type once', () => {
    const e1 = dismissSuggestion(entry(), 'Açúcar', 'mercearia', 'mercado', now);
    const e2 = dismissSuggestion(e1, 'Açúcar', 'mercearia', 'mercado', now);
    expect(e2.dismissedFor).toEqual(['mercado']);
  });
  it('creates when missing', () => {
    expect(dismissSuggestion(undefined, 'Açúcar', 'mercearia', 'casa', now)).toMatchObject({
      id: 'acucar', name: 'Açúcar', section: 'mercearia', purchaseCounts: {}, dismissedFor: ['casa'],
    });
  });
});
