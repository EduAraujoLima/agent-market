import { afterEach, describe, expect, it } from 'vitest';
import Dexie from 'dexie';
import { ShoppingRepository } from './shopping-repository';
import type { CatalogEntry, ListItem, Settings, ShoppingList, Template } from '../domain/model';

const NOW = '2026-01-01T00:00:00.000Z';
const mkList = (id: string, over: Partial<ShoppingList> = {}): ShoppingList => ({
  id, name: `Lista ${id}`, type: 'mercado', status: 'active',
  createdAt: NOW, updatedAt: NOW, lastUsedAt: NOW, ...over,
});
const mkItem = (id: string, listId: string): ListItem => ({
  id, listId, name: id, normalizedName: id, section: 'outros', checked: false,
  order: 0, createdAt: NOW, updatedAt: NOW,
});
const mkTemplate = (id: string): Template => ({
  id, name: id, type: 'mercado', items: [], builtIn: false, createdAt: NOW, updatedAt: NOW,
});
const mkCatalog = (id: string): CatalogEntry => ({
  id, name: id, section: 'outros', purchaseCounts: {}, dismissedFor: [], updatedAt: NOW,
});
const mkSettings = (): Settings => ({
  id: 'settings', firstUseAt: NOW, installHintDismissed: false, seeded: true,
  completedCounts: {}, updatedAt: NOW,
});

describe('ShoppingRepository', () => {
  let n = 0;
  const repos: ShoppingRepository[] = [];
  const create = () => {
    const r = new ShoppingRepository(`test-repo-${Date.now()}-${n++}`);
    repos.push(r);
    return r;
  };
  afterEach(async () => {
    for (const r of repos.splice(0)) {
      const name = r.dbName;
      r.close();
      await Dexie.delete(name);
    }
  });

  it('round-trips a list', async () => {
    const repo = create();
    const l = mkList('a');
    await repo.putList(l);
    expect(await repo.getList('a')).toEqual(l);
    expect(await repo.getLists()).toEqual([l]);
    expect(await repo.getList('zzz')).toBeUndefined();
  });

  it('deleteList removes its items only', async () => {
    const repo = create();
    await repo.putList(mkList('a'));
    await repo.putList(mkList('b'));
    await repo.putItems([mkItem('i1', 'a'), mkItem('i2', 'a'), mkItem('i3', 'b')]);
    await repo.deleteList('a');
    expect(await repo.getList('a')).toBeUndefined();
    expect((await repo.getAllItems()).map((i) => i.id)).toEqual(['i3']);
  });

  it('getItems filters by listId; deleteItems removes by ids', async () => {
    const repo = create();
    await repo.putItems([mkItem('i1', 'a'), mkItem('i2', 'b'), mkItem('i3', 'a')]);
    expect((await repo.getItems('a')).map((i) => i.id).sort()).toEqual(['i1', 'i3']);
    await repo.deleteItems(['i1']);
    expect((await repo.getItems('a')).map((i) => i.id)).toEqual(['i3']);
  });

  it('handles templates, catalog and settings', async () => {
    const repo = create();
    await repo.putTemplate(mkTemplate('t1'));
    expect(await repo.getTemplates()).toHaveLength(1);
    await repo.deleteTemplate('t1');
    expect(await repo.getTemplates()).toEqual([]);

    await repo.putCatalog([mkCatalog('arroz'), mkCatalog('feijao')]);
    expect(await repo.getCatalog()).toHaveLength(2);
    await repo.deleteCatalogEntry('arroz');
    expect((await repo.getCatalog()).map((c) => c.id)).toEqual(['feijao']);

    expect(await repo.getSettings()).toBeUndefined();
    await repo.putSettings(mkSettings());
    expect(await repo.getSettings()).toEqual(mkSettings());
  });

  describe('replaceAll', () => {
    const seedOld = async (repo: ShoppingRepository) => {
      await repo.putList(mkList('old'));
      await repo.putItems([mkItem('oi', 'old')]);
      await repo.putTemplate(mkTemplate('ot'));
      await repo.putCatalog([mkCatalog('oc')]);
      await repo.putSettings(mkSettings());
    };

    it('replaces everything on success', async () => {
      const repo = create();
      await seedOld(repo);
      const s = { ...mkSettings(), seeded: false };
      await repo.replaceAll({
        lists: [mkList('new')], items: [mkItem('ni', 'new')], templates: [mkTemplate('nt')],
        catalog: [mkCatalog('nc')], settings: s,
      });
      expect((await repo.getLists()).map((l) => l.id)).toEqual(['new']);
      expect((await repo.getAllItems()).map((i) => i.id)).toEqual(['ni']);
      expect((await repo.getTemplates()).map((t) => t.id)).toEqual(['nt']);
      expect((await repo.getCatalog()).map((c) => c.id)).toEqual(['nc']);
      expect(await repo.getSettings()).toEqual(s);
    });

    it('leaves previous data intact when a write fails', async () => {
      const repo = create();
      await seedOld(repo);
      const bad = { listId: 'new', name: 'sem id' } as unknown as ListItem; // lacks primary key
      await expect(
        repo.replaceAll({
          lists: [mkList('new')], items: [bad], templates: [mkTemplate('nt')],
          catalog: [mkCatalog('nc')], settings: mkSettings(),
        }),
      ).rejects.toBeDefined();
      expect((await repo.getLists()).map((l) => l.id)).toEqual(['old']);
      expect((await repo.getAllItems()).map((i) => i.id)).toEqual(['oi']);
      expect((await repo.getTemplates()).map((t) => t.id)).toEqual(['ot']);
      expect((await repo.getCatalog()).map((c) => c.id)).toEqual(['oc']);
      expect(await repo.getSettings()).toEqual(mkSettings());
    });
  });

  describe('transaction', () => {
    it('commits nested repository calls and returns the result', async () => {
      const repo = create();
      const r = await repo.transaction(async () => {
        await repo.putList(mkList('a'));
        await repo.putItems([mkItem('i', 'a')]);
        return 42;
      });
      expect(r).toBe(42);
      expect(await repo.getList('a')).toBeDefined();
      expect(await repo.getItems('a')).toHaveLength(1);
    });

    it('rolls back everything when fn throws', async () => {
      const repo = create();
      await expect(
        repo.transaction(async () => {
          await repo.putList(mkList('a'));
          await repo.putItems([mkItem('i', 'a')]);
          throw new Error('boom');
        }),
      ).rejects.toThrow('boom');
      expect(await repo.getLists()).toEqual([]);
      expect(await repo.getAllItems()).toEqual([]);
    });
  });
});
