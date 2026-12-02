import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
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
    expect(list.name).toBe('Compras');
    expect(list.type).toBe('mercado');
    expect(store.itemsFor(list.id)().map(i => i.name)).toEqual(['Arroz']);
    expect(store.activeLists().length).toBe(1);
  });

  it('quickAdd Dipirona lands in the active Farmácia list', async () => {
    await store.createList({ name: 'Compras', type: 'mercado' });
    const farm = await store.createList({ name: 'Farmácia', type: 'farmacia' });
    const { list } = await store.quickAdd('Dipirona');
    expect(list.id).toBe(farm.id);
    expect(store.quickAddTarget('Dipirona')?.id).toBe(farm.id);
  });

  it('overriding the target to a casa list sets preferredType=casa', async () => {
    await store.createList({ name: 'Compras', type: 'mercado' });
    const casa = await store.createList({ name: 'Casa', type: 'casa' });
    await store.quickAdd('Lâmpada', casa.id);
    expect(store.catalog().get('lampada')?.preferredType).toBe('casa');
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

  it('exportBackup sets lastBackupAt; reminder is off afterwards', async () => {
    expect(store.settings().lastBackupAt).toBeUndefined();
    const file = await store.exportBackup();
    expect(file.formatVersion).toBe(1);
    expect(store.settings().lastBackupAt).toBe(file.exportedAt);
    expect(file.settings.lastBackupAt).toBe(file.exportedAt);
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
});
