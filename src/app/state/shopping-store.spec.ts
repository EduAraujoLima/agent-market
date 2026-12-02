import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Dexie from 'dexie';
import { DB_NAME, ShoppingRepository } from '../data/shopping-repository';
import { parseBackup } from '../domain/backup';
import { ShoppingStore } from './shopping-store';

describe('ShoppingStore', () => {
  let store: ShoppingStore;
  let repo: ShoppingRepository;
  let dbName: string;
  let n = 0;

  beforeEach(async () => {
    dbName = `store-test-${Date.now()}-${n++}`;
    TestBed.configureTestingModule({ providers: [{ provide: DB_NAME, useValue: dbName }] });
    store = TestBed.inject(ShoppingStore);
    repo = TestBed.inject(ShoppingRepository);
    await store.init();
  });
  afterEach(async () => {
    repo.close();
    await Dexie.delete(dbName);
  });

  it('seeds 2 factory templates once and sets settings', async () => {
    expect(store.templates().length).toBe(2);
    expect(store.settings().seeded).toBe(true);
    await store.init();
    expect(store.templates().length).toBe(2);
  });

  it('quickAdd with no lists creates Compras containing the item', async () => {
    expect(store.quickAddTarget('Arroz')).toBeNull();
    const { result, list } = await store.quickAdd('Arroz');
    expect(result.kind).toBe('added');
    expect(list!.name).toBe('Compras');
    expect(list!.type).toBe('mercado');
    expect(store.itemsFor(list!.id)().map(i => i.name)).toEqual(['Arroz']);
    expect(store.activeLists().length).toBe(1);
  });

  it('quickAdd Dipirona lands in the active Farmácia list', async () => {
    const farm = await store.createList({ name: 'Farmácia', type: 'farmacia' });
    const compras = await store.createList({ name: 'Compras', type: 'mercado' });
    await store.renameList(compras.id, 'Compras'); // most recently used
    const { list } = await store.quickAdd('Dipirona');
    expect(list!.id).toBe(farm.id);
    expect(store.quickAddTarget('Dipirona')?.id).toBe(farm.id);
  });

  it('overriding the target to a casa list sets preferredType=casa', async () => {
    const casa = await store.createList({ name: 'Casa', type: 'casa' });
    await store.createList({ name: 'Compras', type: 'mercado' }); // newer, resolved target
    expect(store.quickAddTarget('Arroz')?.type).toBe('mercado');
    await store.quickAdd('Arroz', casa.id);
    expect(store.catalog().get('arroz')?.preferredType).toBe('casa');
  });

  it('quickAdd fallback does not learn a type: Dipirona later routes to a Farmácia list created afterwards', async () => {
    await store.createList({ name: 'Compras', type: 'mercado' });
    const first = await store.quickAdd('Dipirona');
    expect(first.list!.type).toBe('mercado'); // only Compras exists: fallback
    expect(store.catalog().get('dipirona')?.preferredType).toBeUndefined();
    const farm = await store.createList({ name: 'Farmácia', type: 'farmacia' });
    expect(store.quickAddTarget('dipirona')?.id).toBe(farm.id);
  });

  it('quickAdd learns the type when the chosen list matches the resolved type', async () => {
    const farm = await store.createList({ name: 'Farmácia', type: 'farmacia' });
    await store.quickAdd('Dipirona');
    expect(store.catalog().get('dipirona')?.preferredType).toBe('farmacia');
    expect(store.quickAddTarget('dipirona')?.id).toBe(farm.id);
  });

  it('addItem inside a list learns that list type', async () => {
    const casa = await store.createList({ name: 'Casa', type: 'casa' });
    await store.addItem(casa.id, { name: 'Pilha' });
    expect(store.catalog().get('pilha')?.preferredType).toBe('casa');
  });

  it('two concurrent quickAdds with no lists create exactly one Compras', async () => {
    await Promise.all([store.quickAdd('Arroz'), store.quickAdd('Feijão')]);
    const compras = store.activeLists().filter(l => l.name === 'Compras');
    expect(compras.length).toBe(1);
    expect(store.itemsFor(compras[0].id)().map(i => i.name).sort()).toEqual(['Arroz', 'Feijão']);
  });

  it('completeList move: new active list, counts and catalog updated', async () => {
    const l = await store.createList({ name: 'Semana', type: 'mercado' });
    await store.addItem(l.id, { name: 'Arroz' });
    await store.addItem(l.id, { name: 'Feijão' });
    const arroz = store.itemsFor(l.id)().find(i => i.name === 'Arroz')!;
    await store.toggleItem(arroz.id);
    const { movedToListId } = await store.completeList(l.id, 'move');
    expect(movedToListId).toBeTruthy();
    expect(store.completedLists().map(x => x.id)).toEqual([l.id]);
    const moved = store.activeLists().find(x => x.id === movedToListId)!;
    expect(moved.name).toBe('Semana');
    expect(moved.type).toBe('mercado');
    const movedItems = store.itemsFor(moved.id)();
    expect(movedItems.map(i => i.name)).toEqual(['Feijão']);
    expect(movedItems[0].checked).toBe(false);
    expect(store.itemsFor(l.id)().map(i => i.name)).toEqual(['Arroz']);
    expect(store.settings().completedCounts.mercado).toBe(1);
    expect(store.catalog().get('arroz')?.purchaseCounts.mercado).toBe(1);
    expect(store.catalog().get('feijao')?.purchaseCounts.mercado ?? 0).toBe(0);
  });

  it('completeList keep leaves items; discard deletes them', async () => {
    const a = await store.createList({ name: 'A', type: 'mercado' });
    await store.addItem(a.id, { name: 'Sal' });
    expect(await store.completeList(a.id, 'keep')).toEqual({});
    expect(store.itemsFor(a.id)().length).toBe(1);
    const b = await store.createList({ name: 'B', type: 'mercado' });
    await store.addItem(b.id, { name: 'Sal' });
    await store.completeList(b.id, 'discard');
    expect(store.itemsFor(b.id)().length).toBe(0);
  });

  it('createList fromListId copies items unchecked with new ids', async () => {
    const l = await store.createList({ name: 'Orig', type: 'mercado' });
    await store.addItem(l.id, { name: 'Arroz', quantity: '5 kg' });
    await store.toggleItem(store.itemsFor(l.id)()[0].id);
    const copy = await store.createList({ name: 'Copia', type: 'mercado', fromListId: l.id });
    const items = store.itemsFor(copy.id)();
    expect(items.map(i => i.name)).toEqual(['Arroz']);
    expect(items[0].quantity).toBe('5 kg');
    expect(items[0].checked).toBe(false);
    expect(items[0].id).not.toBe(store.itemsFor(l.id)()[0].id);
  });

  it('createList fromTemplateId copies template items without aliasing', async () => {
    const t = store.templates()[1];
    const l = await store.createList({ name: 'Semana', type: 'mercado', fromTemplateId: t.id });
    expect(store.itemsFor(l.id)().length).toBe(t.items.length);
  });

  it('updateItem with a section change teaches the catalog', async () => {
    const l = await store.createList({ name: 'L', type: 'mercado' });
    await store.addItem(l.id, { name: 'Xyzzy' });
    const it = store.itemsFor(l.id)()[0];
    await store.updateItem({ ...it, section: 'pet' });
    expect(store.catalog().get('xyzzy')?.section).toBe('pet');
  });

  it('suggestionsFor and dismiss', async () => {
    const l = await store.createList({ name: 'Farm', type: 'farmacia' });
    const s = store.suggestionsFor(l.id);
    expect(s.length).toBeGreaterThan(0);
    await store.dismiss(l.id, s[0]);
    expect(store.suggestionsFor(l.id).some(x => x.name === s[0].name)).toBe(false);
  });

  it('saves a list as template and manages templates', async () => {
    const l = await store.createList({ name: 'L', type: 'mercado' });
    await store.addItem(l.id, { name: 'Arroz', quantity: '1' });
    const t = await store.saveListAsTemplate(l.id, 'Meu');
    expect(t.items).toEqual([{ name: 'Arroz', quantity: '1', section: 'mercearia' }]);
    expect(store.templates().length).toBe(3);
    await store.deleteTemplate(t.id);
    expect(store.templates().length).toBe(2);
  });

  it('catalog rename, section and delete', async () => {
    const l = await store.createList({ name: 'L', type: 'mercado' });
    await store.addItem(l.id, { name: 'Arroz' });
    await store.renameCatalogEntry('arroz', 'Arroz Integral');
    expect(store.catalog().get('arroz integral')?.name).toBe('Arroz Integral');
    expect(store.catalog().has('arroz')).toBe(false);
    await store.setCatalogSection('arroz integral', 'bebidas');
    expect(store.catalog().get('arroz integral')?.section).toBe('bebidas');
    await store.deleteCatalogEntry('arroz integral');
    expect(store.catalog().size).toBe(0);
  });

  it('renameList, deleteList', async () => {
    const l = await store.createList({ name: 'L', type: 'mercado' });
    await store.addItem(l.id, { name: 'Arroz' });
    await store.renameList(l.id, 'Novo');
    expect(store.lists()[0].name).toBe('Novo');
    await store.deleteList(l.id);
    expect(store.lists().length).toBe(0);
    expect(await repo.getAllItems()).toEqual([]);
  });

  it('exportBackup does not persist lastBackupAt; markBackupDone does and silences the reminder', async () => {
    expect(store.settings().lastBackupAt).toBeUndefined();
    const file = await store.exportBackup();
    expect(file.formatVersion).toBe(1);
    expect(file.settings.lastBackupAt).toBe(file.exportedAt);
    expect(store.settings().lastBackupAt).toBeUndefined();
    expect((await repo.getSettings())?.lastBackupAt).toBeUndefined();
    await store.markBackupDone();
    expect(store.settings().lastBackupAt).toBeDefined();
    expect((await repo.getSettings())?.lastBackupAt).toBe(store.settings().lastBackupAt);
    expect(store.showBackupReminder()).toBe(false);
  });

  it('importBackup replaces everything', async () => {
    await store.createList({ name: 'Antiga', type: 'mercado' });
    const file = await store.exportBackup();
    const edited = { ...file, lists: [{ ...file.lists[0], id: 'imp', name: 'Importada', items: [] }] };
    const parsed = parseBackup(JSON.stringify(edited));
    if (!parsed.ok) throw new Error('parse');
    await store.importBackup(parsed);
    expect(store.lists().map(l => l.name)).toEqual(['Importada']);
  });

  it('quickAdd with a blank name ignores and creates no list', async () => {
    const r = await store.quickAdd('   ');
    expect(r).toEqual({ result: { kind: 'ignored' }, list: null });
    expect(store.lists().length).toBe(0);
  });

  it('renaming a catalog entry onto an existing one merges them', async () => {
    const l = await store.createList({ name: 'L', type: 'mercado' });
    await store.addItem(l.id, { name: 'Arros' });
    await store.addItem(l.id, { name: 'Arroz' });
    await store.completeList(l.id, 'keep');
    const l2 = await store.createList({ name: 'L2', type: 'mercado' });
    await store.addItem(l2.id, { name: 'Arroz' });
    await store.toggleItem(store.itemsFor(l2.id)()[0].id);
    await store.completeList(l2.id, 'keep');
    await store.dismiss(l2.id, { name: 'Arros', section: 'mercearia', reason: 'basic' });
    await store.renameCatalogEntry('arros', 'Arroz');
    const e = store.catalog().get('arroz')!;
    expect(store.catalog().has('arros')).toBe(false);
    expect(e.name).toBe('Arroz');
    expect(e.purchaseCounts.mercado).toBe(1);
    expect(e.dismissedFor).toContain('mercado');
    expect(e.lastPurchasedAt).toBeTruthy();
  });

  it('completeList on a completed list is a no-op', async () => {
    const l = await store.createList({ name: 'L', type: 'mercado' });
    await store.completeList(l.id, 'keep');
    expect(await store.completeList(l.id, 'move')).toEqual({});
    expect(store.settings().completedCounts.mercado).toBe(1);
  });

  it('dismissInstallHint persists settings.installHintDismissed', async () => {
    expect(store.settings().installHintDismissed).toBe(false);
    await store.dismissInstallHint();
    expect(store.settings().installHintDismissed).toBe(true);
    expect((await repo.getSettings())?.installHintDismissed).toBe(true);
  });

  it('initSafely records initError instead of throwing when storage is unavailable', async () => {
    vi.spyOn(repo, 'transaction').mockRejectedValue(new Error('IndexedDB blocked'));
    expect(store.initError()).toBe(false);
    await expect(store.initSafely()).resolves.toBeUndefined();
    expect(store.initError()).toBe(true);
  });

  it('initSafely leaves initError false on success', async () => {
    await store.initSafely();
    expect(store.initError()).toBe(false);
  });
});
