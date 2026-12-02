import { describe, expect, it } from 'vitest';
import { addItemToList } from './items';
import { CatalogEntry, ListItem, ShoppingList } from './model';

const list: ShoppingList = {
  id: 'l1', name: 'Compras', type: 'mercado', status: 'active',
  createdAt: 't', updatedAt: 't', lastUsedAt: 't',
};
const now = '2026-01-01T00:00:00.000Z';
const mk = (name: string, order: number, checked = false): ListItem => ({
  id: 'i' + order, listId: 'l1', name, normalizedName: name.toLowerCase(), section: 'mercearia',
  checked, order, createdAt: 't', updatedAt: 't',
});
const empty = new Map<string, CatalogEntry>();
const newId = () => 'new-id';

describe('addItemToList', () => {
  it('ignores blank names', () => {
    expect(addItemToList({ name: '   ' }, list, [], empty, now, newId)).toEqual({ kind: 'ignored' });
  });
  it('detects accent/case duplicates', () => {
    const existing = mk('acucar', 0);
    const r = addItemToList({ name: 'Açúcar' }, list, [existing], empty, now, newId);
    expect(r).toEqual({ kind: 'duplicate', existing });
  });
  it('checked items still count as duplicates', () => {
    const existing = mk('acucar', 0, true);
    const r = addItemToList({ name: ' AÇÚCAR ' }, list, [existing], empty, now, newId);
    expect(r.kind).toBe('duplicate');
  });
  it('adds with inferred section, order and trimmed name', () => {
    const r = addItemToList({ name: '  Detergente ', quantity: '2' }, list, [mk('x', 3), mk('y', 1)], empty, now, newId);
    expect(r.kind).toBe('added');
    if (r.kind === 'added') {
      expect(r.item).toMatchObject({
        id: 'new-id', listId: 'l1', name: 'Detergente', normalizedName: 'detergente', quantity: '2',
        section: 'limpeza', checked: false, order: 4, createdAt: now, updatedAt: now,
      });
    }
  });
  it('first item gets order 0', () => {
    const r = addItemToList({ name: 'Detergente' }, list, [], empty, now, newId);
    expect(r.kind === 'added' && r.item.order).toBe(0);
  });
  it('explicit section wins', () => {
    const r = addItemToList({ name: 'Detergente', section: 'pet' }, list, [], empty, now, newId);
    expect(r.kind === 'added' && r.item.section).toBe('pet');
  });
  it('uses catalog section when learned', () => {
    const cat = new Map<string, CatalogEntry>([['detergente', {
      id: 'detergente', name: 'Detergente', section: 'pet', purchaseCounts: {}, dismissedFor: [], updatedAt: 't',
    }]]);
    const r = addItemToList({ name: 'Detergente' }, list, [], cat, now, newId);
    expect(r.kind === 'added' && r.item.section).toBe('pet');
  });
});
